"use client";

// "Play with party" on a game page: shown only to the leader of a party. It tells the server to launch this game for the party
// (the server picks a public server with room for everyone) and then starts the game for the leader; the other members get a
// Join button in their Party tab. See lib/partyStore.ts and backend/src/modules/parties.

import { useEffect, useState } from "react";
import { isMobileBrowser, onGameLaunched } from "@/lib/gameLaunch";
import { getPartyState, launchPartyGame, startParty, usePartyState } from "@/lib/partyStore";

interface PartyPlayButtonProps {
  game: { id: string; title: string; placeId?: string | number | null };
}

export default function PartyPlayButton({ game }: PartyPlayButtonProps) {
  const state = usePartyState();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean; joinUrl?: string | null } | null>(null);

  // The chat panel normally has started it already; this keeps the button working if it has not.
  useEffect(() => {
    startParty();
  }, []);

  const party = state.party;
  if (!state.loaded || !party || !party.isLeader || !game.placeId) return null;

  const launch = async () => {
    setBusy(true);
    setMessage(null);
    const failure = await launchPartyGame(game.id);
    setBusy(false);
    if (failure) {
      setMessage({ text: failure, error: true });
      return;
    }
    const launched = getPartyState().party?.launch;
    const joinUrl = launched?.joinUrl ?? null;
    const same = !!launched?.sameServer;
    setMessage({
      text: same
        ? "Your party has been told. Everyone who joins from their Party tab goes to the same server."
        : "Your party has been told. No server with room for everyone was found, so you may land in different servers.",
      joinUrl,
    });
    // Same as the Play button: the desktop app is opened straight away; on a phone the link below is used instead.
    if (joinUrl && !isMobileBrowser()) {
      onGameLaunched({ id: game.id, title: game.title });
      window.location.href = joinUrl;
    }
  };

  return (
    <div className="mb-4">
      <button
        onClick={launch}
        disabled={busy}
        className="w-full py-3 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-bold text-base rounded-lg transition-colors"
      >
        {busy ? "Starting..." : `Play with party (${party.members.length})`}
      </button>
      {message && (
        <div className={`mt-2 text-xs ${message.error ? "text-red-500" : "text-gray-600 dark:text-gray-400"}`}>
          <p>{message.text}</p>
          {message.joinUrl && (
            <a
              href={message.joinUrl}
              onClick={() => onGameLaunched({ id: game.id, title: game.title })}
              className="inline-block mt-1.5 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              Open the game for yourself
            </a>
          )}
        </div>
      )}
    </div>
  );
}

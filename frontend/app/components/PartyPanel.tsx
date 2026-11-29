"use client";

// The Party tab of the chat panel. Three states: no party (start one, or answer the invites waiting), invited (the invite
// cards sit on top), and in a party (members, inviting friends, the game the leader launched, and the party chat).
// The data and every action live in lib/partyStore.ts; this file is only the screen. The panel is always dark, like the chat.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Crown, Gamepad2, Send, UserPlus } from "lucide-react";
import UserAvatar from "./UserAvatar";
import { useRealtime } from "@/contexts/RealtimeContext";
import { isMobileBrowser, onGameLaunched } from "@/lib/gameLaunch";
import {
  acceptPartyInvite,
  cancelPartyInvite,
  clearPartyLaunch,
  createParty,
  declinePartyInvite,
  disbandParty,
  inviteToParty,
  kickFromParty,
  leaveParty,
  sendPartyMessage,
  setPartyViewing,
  usePartyState,
  type IncomingPartyInvite,
  type PartyData,
  type PartyMember,
} from "@/lib/partyStore";

export interface PartyFriend {
  id: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
  presence_status?: string;
}

const nameOf = (u: { displayName?: string | null; display_name?: string | null; username: string }) =>
  u.displayName || u.display_name || u.username;

/** "9 min", "40 s": time left until an invite runs out. */
const timeLeft = (expiresAt: string, now: number): string => {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "expired";
  if (ms < 60_000) return `${Math.ceil(ms / 1000)} s`;
  return `${Math.ceil(ms / 60_000)} min`;
};

/** A button that asks "Sure?" on the first press and acts on the second (no blocking dialogs on phones). */
function ConfirmButton({ label, onConfirm, className = "" }: { label: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
      className={`text-xs font-semibold px-2 py-1 rounded transition-colors ${armed ? "bg-red-600 text-white" : "text-gray-400 hover:text-white hover:bg-[#2a2a2a]"} ${className}`}
    >
      {armed ? "Sure?" : label}
    </button>
  );
}

export default function PartyPanel({ friends }: { friends: PartyFriend[] }) {
  const state = usePartyState();
  const { presenceMap } = useRealtime();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pickerOpen, setPickerOpen] = useState(false); // the "Invite friends" list; it gets more of the panel while open

  // While this tab is drawn, party messages arriving are read on arrival (see partyStore.setPartyViewing).
  useEffect(() => {
    setPartyViewing(true);
    return () => setPartyViewing(false);
  }, []);

  // Ticks only while something counts down.
  const hasCountdown = state.incoming.length > 0 || (state.party?.invites.length ?? 0) > 0;
  useEffect(() => {
    if (!hasCountdown) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasCountdown]);

  const run = async (key: string, action: () => Promise<string | null>) => {
    setBusy(key);
    setNotice(null);
    const error = await action();
    setBusy(null);
    if (error) setNotice(error);
  };

  const presenceOf = (userId: string) => presenceMap.get(userId)?.presenceStatus ?? "offline";

  if (!state.loaded) {
    return <div className="flex-1 flex items-center justify-center p-8 text-sm text-gray-500">Loading party...</div>;
  }

  const { party, incoming, limits } = state;
  const liveInvites = incoming.filter((i) => new Date(i.expiresAt).getTime() > now);

  const notices = (
    <>
      {state.error && !notice && <p className="px-3 py-2 text-xs text-yellow-400 bg-yellow-900/20 border-b border-[#2a2a2a]">{state.error}</p>}
      {notice && <p className="px-3 py-2 text-xs text-red-400 bg-red-900/20 border-b border-[#2a2a2a]">{notice}</p>}
    </>
  );

  const inviteCards = liveInvites.map((invite) => (
    <InviteCard
      key={invite.id}
      invite={invite}
      now={now}
      inParty={!!party}
      busy={busy}
      onAccept={() => run(`accept:${invite.id}`, () => acceptPartyInvite(invite.id))}
      onDecline={() => run(`decline:${invite.id}`, () => declinePartyInvite(invite.id))}
    />
  ));

  // ── No party ─────────────────────────────────────────────────────────
  if (!party) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        {notices}
        <div className="flex-1 overflow-y-auto">
          {inviteCards}
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <span className="text-4xl mb-2">🎮</span>
            <p className="text-sm font-semibold text-white">Play together</p>
            <p className="text-xs text-gray-400 mt-1 max-w-[260px]">
              Start a party, invite your friends, chat and jump into a game as a group. Up to {limits.maxMembers} people.
            </p>
            <button
              onClick={() => run("create", createParty)}
              disabled={busy === "create"}
              className="mt-4 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold rounded-lg transition-colors"
            >
              {busy === "create" ? "Starting..." : "Start a party"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── In a party ───────────────────────────────────────────────────────
  return (
    <div className="flex flex-col flex-1 min-h-0">
      {notices}
      <div className={`${pickerOpen ? "max-h-[78%]" : "max-h-[46%] sm:max-h-[50%]"} overflow-y-auto border-b border-[#2a2a2a] flex-shrink-0`}>
        {inviteCards}
        <PartyHeader party={party} max={limits.maxMembers} busy={busy} run={run} />
        {party.launch && <LaunchCard party={party} busy={busy} run={run} />}
        {party.members.map((member) => (
          <MemberRow
            key={member.userId}
            member={member}
            canKick={party.isLeader && member.userId !== party.leaderId}
            presence={presenceOf(member.userId)}
            busy={busy}
            onKick={() => run(`kick:${member.userId}`, () => kickFromParty(member.userId))}
          />
        ))}
        {party.isLeader &&
          party.invites.map((invite) => (
            <div key={invite.id} className="flex items-center gap-2.5 px-3 py-2 border-t border-[#2a2a2a] opacity-80">
              <UserAvatar userId={invite.userId} username={nameOf(invite)} size={28} headshot />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white truncate">{nameOf(invite)}</p>
                <p className="text-[11px] text-gray-500">Invited · {timeLeft(invite.expiresAt, now)} left</p>
              </div>
              <button
                onClick={() => run(`cancel:${invite.id}`, () => cancelPartyInvite(invite.id))}
                disabled={busy === `cancel:${invite.id}`}
                className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded hover:bg-[#2a2a2a]"
              >
                Cancel
              </button>
            </div>
          ))}
        {party.isLeader && (
          <FriendPicker
            open={pickerOpen}
            setOpen={setPickerOpen}
            friends={friends}
            party={party}
            max={limits.maxMembers}
            presenceOf={presenceOf}
            busy={busy}
            onInvite={(id) => run(`invite:${id}`, () => inviteToParty(id))}
          />
        )}
        {!party.launch && <PlayHint isLeader={party.isLeader} />}
      </div>
      <PartyChat />
    </div>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────

function InviteCard({
  invite, now, inParty, busy, onAccept, onDecline,
}: { invite: IncomingPartyInvite; now: number; inParty: boolean; busy: string | null; onAccept: () => void; onDecline: () => void }) {
  const who = nameOf(invite.inviter);
  return (
    <div className="p-3 bg-blue-900/20 border-b border-[#2a2a2a]">
      <div className="flex items-center gap-2.5">
        <UserAvatar userId={invite.inviter.userId} username={who} size={36} headshot />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white leading-snug">
            <span className="font-semibold">{who}</span> invited you to their party
          </p>
          <p className="text-[11px] text-gray-400">{invite.memberCount} in the party · {timeLeft(invite.expiresAt, now)} left</p>
        </div>
      </div>
      {inParty && <p className="text-[11px] text-yellow-400 mt-1.5">Leave your current party to accept.</p>}
      <div className="flex gap-2 mt-2.5">
        <button
          onClick={onAccept}
          disabled={inParty || busy === `accept:${invite.id}`}
          className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold rounded-lg transition-colors"
        >
          Accept
        </button>
        <button
          onClick={onDecline}
          disabled={busy === `decline:${invite.id}`}
          className="flex-1 py-2 bg-[#2a2a2a] hover:bg-[#333] disabled:opacity-50 text-gray-200 text-sm font-semibold rounded-lg transition-colors"
        >
          Decline
        </button>
      </div>
    </div>
  );
}

function PartyHeader({
  party, max, busy, run,
}: { party: PartyData; max: number; busy: string | null; run: (key: string, action: () => Promise<string | null>) => void }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-[#141414] sticky top-0 z-10">
      <p className="flex-1 text-sm font-bold text-white">
        Your party <span className="text-gray-500 font-normal">· {party.members.length}/{max}</span>
      </p>
      <ConfirmButton label="Leave" onConfirm={() => run("leave", leaveParty)} className={busy === "leave" ? "opacity-50" : ""} />
      {party.isLeader && <ConfirmButton label="Disband" onConfirm={() => run("disband", disbandParty)} className={busy === "disband" ? "opacity-50" : ""} />}
    </div>
  );
}

function MemberRow({
  member, canKick, presence, busy, onKick,
}: { member: PartyMember; canKick: boolean; presence: string; busy: string | null; onKick: () => void }) {
  const name = nameOf(member);
  const status = presence === "in-game" ? "Playing" : presence === "online" ? "Online" : "Offline";
  return (
    <div className="flex items-center gap-2.5 px-3 py-2 border-t border-[#2a2a2a]">
      <div className="relative flex-shrink-0">
        <UserAvatar userId={member.userId} username={name} size={32} headshot />
        {presence !== "offline" && <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 rounded-full border-2 border-[#1a1a1a]" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white truncate flex items-center gap-1">
          {member.canViewProfile ? (
            <Link href={`/profile/${encodeURIComponent(member.username)}`} className="truncate hover:underline">{name}</Link>
          ) : (
            <span className="truncate" title="Private profile">{name}</span>
          )}
          {member.isLeader && <Crown className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0" aria-label="Leader" />}
        </p>
        <p className="text-[11px] text-gray-500">{member.isLeader ? "Leader · " : ""}{status}</p>
      </div>
      {canKick && (
        <ConfirmButton label="Remove" onConfirm={onKick} className={busy === `kick:${member.userId}` ? "opacity-50" : ""} />
      )}
    </div>
  );
}

function FriendPicker({
  open, setOpen, friends, party, max, presenceOf, busy, onInvite,
}: {
  open: boolean; setOpen: (open: boolean) => void;
  friends: PartyFriend[]; party: PartyData; max: number; presenceOf: (id: string) => string; busy: string | null; onInvite: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const taken = useMemo(() => new Set(party.members.map((m) => m.userId)), [party.members]);
  const invited = useMemo(() => new Set(party.invites.map((i) => i.userId)), [party.invites]);
  const slotsLeft = max - party.members.length - party.invites.length;
  const q = query.trim().toLowerCase();
  const list = friends
    .filter((f) => !taken.has(f.id))
    .filter((f) => !q || f.username.toLowerCase().includes(q) || (f.display_name ?? "").toLowerCase().includes(q))
    .sort((a, b) => Number(presenceOf(b.id) !== "offline") - Number(presenceOf(a.id) !== "offline") || nameOf(a).localeCompare(nameOf(b)));

  return (
    <div className="border-t border-[#2a2a2a]">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-blue-400 hover:bg-[#242424] transition-colors"
      >
        <UserPlus className="w-4 h-4" />
        Invite friends
        <span className="ml-auto text-[11px] text-gray-500 font-normal">{slotsLeft > 0 ? `${slotsLeft} open` : "party is full"}</span>
      </button>
      {open && (
        <div className="px-3 pb-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search friends"
            className="w-full bg-[#0a0a0a] border border-[#2a2a2a] rounded px-3 py-1.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <div className="mt-2 max-h-56 overflow-y-auto rounded border border-[#2a2a2a] divide-y divide-[#2a2a2a]">
            {list.length === 0 ? (
              <p className="p-3 text-xs text-gray-500 text-center">{friends.length === 0 ? "Add friends to invite them." : "No friends match."}</p>
            ) : (
              list.map((f) => {
                const presence = presenceOf(f.id);
                const isInvited = invited.has(f.id);
                return (
                  <div key={f.id} className="flex items-center gap-2.5 px-2.5 py-2">
                    <div className="relative flex-shrink-0">
                      <UserAvatar userId={f.id} username={nameOf(f)} size={28} headshot />
                      {presence !== "offline" && <div className="absolute bottom-0 right-0 w-2 h-2 bg-green-500 rounded-full border border-[#1a1a1a]" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white truncate">{nameOf(f)}</p>
                      <p className="text-[11px] text-gray-500">{presence === "in-game" ? "Playing" : presence === "online" ? "Online" : "Offline"}</p>
                    </div>
                    <button
                      onClick={() => onInvite(f.id)}
                      disabled={isInvited || slotsLeft <= 0 || busy === `invite:${f.id}`}
                      className="px-3 py-1.5 text-xs font-bold rounded bg-blue-600 hover:bg-blue-700 disabled:bg-[#2a2a2a] disabled:text-gray-500 disabled:cursor-not-allowed text-white transition-colors"
                    >
                      {isInvited ? "Invited" : "Invite"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** What to do next while no game has been launched. */
function PlayHint({ isLeader }: { isLeader: boolean }) {
  return (
    <div className="px-3 py-3 border-t border-[#2a2a2a] flex items-start gap-2.5">
      <Gamepad2 className="w-5 h-5 text-gray-500 flex-shrink-0 mt-0.5" />
      {isLeader ? (
        <p className="text-xs text-gray-400">
          Ready to play? Open a game and press <span className="text-white font-semibold">Play with party</span>.{" "}
          <Link href="/games" className="text-blue-400 hover:underline">Browse games</Link>
        </p>
      ) : (
        <p className="text-xs text-gray-400">Waiting for the leader to start a game.</p>
      )}
    </div>
  );
}

/** The game the leader launched, with the Join button; sits right under the header so it is never scrolled out of sight. */
function LaunchCard({
  party, busy, run,
}: { party: PartyData; busy: string | null; run: (key: string, action: () => Promise<string | null>) => void }) {
  const launch = party.launch;
  if (!launch) return null;
  const title = launch.gameTitle || "a game";
  return (
    <div className="px-3 py-3 border-y border-[#2a2a2a] bg-green-900/15">
      <p className="text-sm text-white">
        <span className="font-semibold">{party.isLeader ? "You started" : "The leader started"}</span>{" "}
        <Link href={`/games/${launch.gameId}`} className="font-semibold text-green-400 hover:underline">{title}</Link>
      </p>
      <div className="flex items-center gap-2 mt-2">
        {launch.joinUrl && (
          <a
            href={launch.joinUrl}
            onClick={() => onGameLaunched({ id: launch.gameId, title })}
            className="flex-1 text-center py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-bold rounded-lg transition-colors"
          >
            Join game
          </a>
        )}
        {party.isLeader && (
          <button
            onClick={() => run("clear-launch", clearPartyLaunch)}
            disabled={busy === "clear-launch"}
            className="px-3 py-2 text-xs text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded-lg"
          >
            Dismiss
          </button>
        )}
      </div>
      <p className="text-[11px] text-gray-400 mt-2 leading-snug">
        {launch.sameServer
          ? "Everyone who joins from here goes to the same server, as long as it still has room."
          : "No server with room for the whole party was found, so Roblox may put you in different servers."}
        {isMobileBrowser() && " On a phone the link opens the Roblox app if it is installed."}
      </p>
    </div>
  );
}

function PartyChat() {
  const state = usePartyState();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const meId = useMemo(() => {
    try {
      const token = localStorage.getItem("accessToken");
      return token ? String(JSON.parse(atob(token.split(".")[1])).userId) : "";
    } catch {
      return "";
    }
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [state.messages.length]);

  const send = async () => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError("");
    const failure = await sendPartyMessage(content);
    setSending(false);
    if (failure) setError(failure);
    else setText("");
  };

  return (
    <>
      <div className="flex-1 min-h-[140px] overflow-y-auto p-3 space-y-2.5 bg-[#0a0a0a]">
        {state.messages.length === 0 ? (
          <p className="text-center text-xs text-gray-500 py-6">No messages yet. Say hi to your party!</p>
        ) : (
          state.messages.map((m) => {
            const mine = m.senderId === meId;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-lg px-3 py-1.5 ${mine ? "bg-blue-600 text-white" : "bg-[#2a2a2a] text-white"}`}>
                  {!mine && <p className="text-[11px] font-semibold text-blue-300 mb-0.5">{nameOf(m.sender)}</p>}
                  <p className="text-[15px] leading-snug break-words">{m.content}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>
      <div className="p-2.5 bg-[#1a1a1a] border-t border-[#2a2a2a] flex-shrink-0">
        {error && <p className="text-xs text-red-500 mb-1.5">{error}</p>}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={state.limits.messageMax}
            onChange={(e) => { setText(e.target.value); if (error) setError(""); }}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Message your party"
            className="flex-1 min-w-0 bg-[#0a0a0a] border border-[#2a2a2a] rounded px-3 py-2.5 text-[15px] text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <button
            onClick={send}
            disabled={sending || !text.trim()}
            aria-label="Send"
            className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
}

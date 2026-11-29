// The signed-in user's party, shared by the chat panel's Party tab, the badges on it and the "Play with party" button.
//
// The server is the truth (GET /parties/me); this store only mirrors it:
//   - the server nudges the user's own Realtime channel on every change (invite, join, leave, message, launch) and the store
//     re-reads; the nudges carry no party data, so nothing private travels on the channel
//   - it also polls (faster while the Party tab is open), so a missed nudge, or Realtime being down, only delays an update
//   - sound and unread behave like the direct-message chat (lib/chatUnread.ts): a new party message or invite rings once
//     (one tab only) and counts as unread unless the Party tab is open on screen with the browser tab in front, in which case
//     it is read on arrival. The unread count is kept by the server, so it survives reloads and other devices.

import { useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { storage } from "@/lib/api";
import { canPlayChatSound, initChatSound, playChatSound } from "@/lib/chatSound";
import { isTabActive } from "@/lib/chatViewing";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

export interface PartyMember {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  isLeader: boolean;
  joinedAt: string;
  /** false for a private profile of someone who is not the viewer or the viewer's friend: show the name, don't link it */
  canViewProfile: boolean;
}

export interface PartyInvite {
  id: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  expiresAt: string;
}

export interface PartyLaunch {
  gameId: string;
  gameTitle: string | null;
  placeId: string;
  serverId: string | null;
  /** true when a specific public server was picked: everyone who joins from the party lands in the same one */
  sameServer: boolean;
  launchedAt: string;
  seq: number;
  joinUrl: string | null;
}

export interface PartyData {
  id: string;
  leaderId: string;
  isLeader: boolean;
  members: PartyMember[];
  /** pending invites the leader has sent (empty for everybody else) */
  invites: PartyInvite[];
  launch: PartyLaunch | null;
  unread: number;
}

export interface IncomingPartyInvite {
  id: string;
  partyId: string;
  expiresAt: string;
  memberCount: number;
  inviter: { userId: string; username: string; displayName: string | null; avatarUrl: string | null };
}

export interface PartyMessage {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
  sender: { username: string; displayName: string | null; avatarUrl: string | null };
}

export interface PartyLimits {
  maxMembers: number;
  inviteTtlMs: number;
  messageMax: number;
}

export interface PartySnapshot {
  loaded: boolean;
  party: PartyData | null;
  incoming: IncomingPartyInvite[];
  messages: PartyMessage[];
  limits: PartyLimits;
  /** the last request failed (network or server): the panel shows it and keeps what it had */
  error: string | null;
}

const DEFAULT_LIMITS: PartyLimits = { maxMembers: 6, inviteTtlMs: 10 * 60 * 1000, messageMax: 500 };
const EMPTY: PartySnapshot = { loaded: false, party: null, incoming: [], messages: [], limits: DEFAULT_LIMITS, error: null };

const POLL_VIEWING_MS = 8_000; // the Party tab is open and in front
const POLL_ACTIVE_MS = 15_000; // in a party or invited
const POLL_IDLE_MS = 45_000; // nothing going on: only invites could arrive
const CLAIM_KEY = "ab_party_last_handled"; // lets only one browser tab ring for a given message / invite

let snapshot: PartySnapshot = EMPTY;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const setSnapshot = (next: Partial<PartySnapshot>) => {
  snapshot = { ...snapshot, ...next };
  emit();
};

let meId: string | null = null;
let channel: RealtimeChannel | null = null;
let channelName: string | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let teardownTabListeners: (() => void) | null = null;
let panelOpen = false; // the Party tab is drawn
let refreshing: Promise<void> | null = null;
let loadingMessages: Promise<void> | null = null;
let messagesFor: string | null = null; // party id the stored messages belong to
let messagesLoadedFor: string | null = null; // party id whose chat has been fetched at least once (the first fetch never rings)
const seenIds = new Set<string>(); // message / invite ids already counted (rung for), so a refetch never rings twice
let primed = false; // the first load only records what exists, it does not ring for it

const token = () => storage.getAccessToken();

const userIdFromToken = (): string | null => {
  try {
    const t = token();
    return t ? (JSON.parse(atob(t.split(".")[1])).userId ?? null) : null;
  } catch {
    return null;
  }
};

/** Being read right now: the Party tab is open and the browser tab is in front. */
const isViewing = () => panelOpen && isTabActive();

// ─── Server calls ────────────────────────────────────────────────────────

interface ApiResult<T> {
  ok: boolean;
  data?: T;
  message?: string;
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<ApiResult<T>> {
  const t = token();
  if (!t) return { ok: false, message: "You are signed out." };
  try {
    const res = await fetch(`${API_BASE}/parties${path}`, {
      method,
      headers: { Authorization: `Bearer ${t}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) return { ok: false, message: json?.message || "Something went wrong. Try again." };
    return { ok: true, data: json.data as T };
  } catch {
    return { ok: false, message: "Couldn't reach the server. Check your connection." };
  }
}

interface ServerState {
  channel: string;
  limits: PartyLimits;
  incoming: IncomingPartyInvite[];
  party: PartyData | null;
}

// ─── Sound ───────────────────────────────────────────────────────────────

const claim = (id: string): boolean => {
  try {
    if (localStorage.getItem(CLAIM_KEY) === id) return false;
    localStorage.setItem(CLAIM_KEY, id);
  } catch {
    // storage blocked: every tab rings, which is acceptable
  }
  return true;
};

/** Rings for something new that is not being read on screen (once per id, in one tab). */
const ringFor = (id: string) => {
  if (isViewing()) return;
  if (canPlayChatSound() && claim(id)) playChatSound();
};

// ─── Applying the server's picture ───────────────────────────────────────

function applyState(state: ServerState) {
  // new invites ring (never the first load: invites that were already waiting are just shown)
  for (const invite of state.incoming) {
    if (!seenIds.has(invite.id)) {
      seenIds.add(invite.id);
      if (primed) ringFor(invite.id);
    }
  }

  const partyId = state.party?.id ?? null;
  if (partyId !== messagesFor) {
    // a different party (or none): the stored chat belongs to the old one
    messagesFor = partyId;
    messagesLoadedFor = null;
    snapshot = { ...snapshot, messages: [] };
  }
  if (state.party && isViewing() && state.party.unread > 0) void markRead();

  setSnapshot({
    loaded: true,
    error: null,
    party: state.party && isViewing() ? { ...state.party, unread: 0 } : state.party,
    incoming: state.incoming,
    limits: state.limits ?? DEFAULT_LIMITS,
  });
  primed = true;

  ensureChannel(state.channel);
  // The chat is fetched the first time, whenever the server says something is unread, and on every poll while it is on screen,
  // so messages still arrive (a few seconds late) when the Realtime nudge does not.
  if (state.party && messagesFor === state.party.id && (snapshot.messages.length === 0 || state.party.unread > 0 || isViewing())) void loadMessages();
  schedulePoll();
}

/** Re-reads the party from the server. Concurrent calls share one request. */
export function refreshParty(): Promise<void> {
  if (!meId) return Promise.resolve();
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const result = await request<ServerState>("/me");
    if (result.ok && result.data) applyState(result.data);
    else if (!snapshot.loaded) setSnapshot({ loaded: true, error: result.message ?? null });
    else setSnapshot({ error: result.message ?? null });
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function loadMessages(): Promise<void> {
  if (!snapshot.party) return;
  if (loadingMessages) return loadingMessages;
  const partyId = snapshot.party.id;
  loadingMessages = (async () => {
    const result = await request<{ messages: PartyMessage[] }>("/me/messages?limit=50");
    if (!result.ok || !result.data || messagesFor !== partyId) return;
    const messages = result.data.messages;
    const firstLoad = messagesLoadedFor !== partyId;
    const fresh = messages.filter((m) => m.senderId !== meId && !seenIds.has(m.id));
    for (const m of messages) seenIds.add(m.id);
    messagesLoadedFor = partyId;
    setSnapshot({ messages });
    // The first fetch only shows the history (the server's unread count already covers it); later ones are new arrivals.
    if (!firstLoad && fresh.length > 0) {
      // (the unread number itself always comes from the server, see refreshParty)
      if (isViewing()) void markRead();
      else ringFor(fresh[fresh.length - 1].id);
    }
  })().finally(() => {
    loadingMessages = null;
  });
  return loadingMessages;
}

/** Tells the server the chat has been read and clears the badge at once. */
export async function markRead(): Promise<void> {
  const party = snapshot.party;
  if (party && party.unread > 0) setSnapshot({ party: { ...party, unread: 0 } });
  await request("/me/read", "POST");
}

/** The Party tab calls this when it is drawn / removed, so messages arriving meanwhile count as read (or not). */
export function setPartyViewing(open: boolean): void {
  panelOpen = open;
  if (open) {
    void markRead();
    void refreshParty();
  }
  schedulePoll();
}

// ─── Realtime + polling ──────────────────────────────────────────────────

function ensureChannel(name: string) {
  if (channel && channelName === name) return;
  dropChannel();
  channelName = name;
  void import("@/lib/supabase")
    .then(({ supabase }) => {
      if (channelName !== name || !meId) return; // changed or stopped while loading
      channel = supabase
        .channel(name)
        .on("broadcast", { event: "party" }, (event: { payload?: { k?: string } }) => {
          if (event.payload?.k === "msg") {
            void loadMessages();
            void refreshParty(); // the unread count
          } else void refreshParty();
        })
        .subscribe((status: string) => {
          if (status === "SUBSCRIBED") void refreshParty(); // first connect and every reconnect: catch up
        });
    })
    .catch(() => {
      // Realtime not available (missing keys, blocked): polling alone keeps the panel current
    });
}

function dropChannel() {
  if (channel) {
    const old = channel;
    channel = null;
    void import("@/lib/supabase").then(({ supabase }) => supabase.removeChannel(old)).catch(() => {});
  }
  channelName = null;
}

function schedulePoll() {
  if (pollTimer) clearTimeout(pollTimer);
  if (!meId) return;
  const quiet = !snapshot.party && snapshot.incoming.length === 0;
  const delay = isViewing() ? POLL_VIEWING_MS : quiet ? POLL_IDLE_MS : POLL_ACTIVE_MS;
  pollTimer = setTimeout(async () => {
    if (document.visibilityState === "visible") await refreshParty();
    schedulePoll();
  }, delay);
}

const attachTabListeners = () => {
  const onActive = () => {
    if (!isTabActive()) return;
    if (panelOpen) void markRead();
    void refreshParty();
    if (snapshot.party) void loadMessages();
  };
  window.addEventListener("focus", onActive);
  document.addEventListener("visibilitychange", onActive);
  return () => {
    window.removeEventListener("focus", onActive);
    document.removeEventListener("visibilitychange", onActive);
  };
};

/** Starts mirroring the signed-in user's party (safe to call again; it only restarts when the user changes). */
export function startParty(): void {
  const userId = userIdFromToken();
  if (!userId) return;
  if (meId === userId) return;
  if (meId) stopParty();
  meId = userId;
  initChatSound();
  teardownTabListeners = attachTabListeners();
  void refreshParty();
}

export function stopParty(): void {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
  teardownTabListeners?.();
  teardownTabListeners = null;
  dropChannel();
  meId = null;
  primed = false;
  messagesFor = null;
  messagesLoadedFor = null;
  seenIds.clear();
  snapshot = EMPTY;
  emit();
}

// ─── Actions (each returns an error message, or null on success; the screen updates from the server's answer) ────────────

async function act(path: string, method = "POST", body?: unknown): Promise<string | null> {
  const result = await request<ServerState>(path, method, body);
  if (result.ok && result.data) {
    applyState(result.data);
    return null;
  }
  void refreshParty(); // the picture may be stale (that is often why it failed)
  return result.message ?? "Something went wrong. Try again.";
}

export const createParty = () => act("", "POST");
export const inviteToParty = (userId: string) => act("/me/invite", "POST", { userId });
export const cancelPartyInvite = (inviteId: string) => act(`/me/invites/${encodeURIComponent(inviteId)}`, "DELETE");
export const acceptPartyInvite = (inviteId: string) => act(`/invites/${encodeURIComponent(inviteId)}/accept`);
export const declinePartyInvite = (inviteId: string) => act(`/invites/${encodeURIComponent(inviteId)}/decline`);
export const leaveParty = () => act("/me/leave");
export const kickFromParty = (userId: string) => act(`/me/kick/${encodeURIComponent(userId)}`);
export const disbandParty = () => act("/me/disband");
export const launchPartyGame = (gameId: string) => act("/me/launch", "POST", { gameId });
export const clearPartyLaunch = () => act("/me/launch", "DELETE");

/** Sends a chat message; resolves to an error message or null. The message itself arrives back through the server's filter. */
export async function sendPartyMessage(content: string): Promise<string | null> {
  const result = await request<{ message: PartyMessage }>("/me/messages", "POST", { content });
  if (!result.ok || !result.data) return result.message ?? "Failed to send message";
  const message = result.data.message;
  seenIds.add(message.id);
  if (!snapshot.messages.some((m) => m.id === message.id)) setSnapshot({ messages: [...snapshot.messages, message] });
  return null;
}

// ─── React ───────────────────────────────────────────────────────────────

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The party, the invites to the user, the chat and the limits: live. */
export const usePartyState = (): PartySnapshot =>
  useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => EMPTY
  );

/** Current state outside React. */
export const getPartyState = (): PartySnapshot => snapshot;

/** The number the tabs show: invites waiting plus unread party messages. */
export const partyBadgeCount = (s: PartySnapshot): number => s.incoming.length + (s.party?.unread ?? 0);

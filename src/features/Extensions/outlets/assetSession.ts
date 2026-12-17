import { getAccessToken } from "@/auth";

/**
 * One asset session per browser profile: an HttpOnly cookie, issued by `POST /ext-ui/_session` on the
 * APP origin (never VITE_API_URI, the cookie must be host-only on the host that serves `/ext-ui/`),
 * that authorizes extension bundle downloads. This module is the only place that creates, renews and
 * revokes it. The cookie is shared by every tab, unlike provider tokens, so tabs coordinate over a
 * BroadcastChannel: a tab whose account lost the cookie to another account pauses instead of fighting.
 */

export const ASSET_SESSION_PATH = "/ext-ui/_session";

const REQUEST_TIMEOUT_MS = 10_000;
/** A session with less lifetime left than this is renewed before a bundle is requested. */
const FRESH_MARGIN_MS = 30_000;
const RENEW_BEFORE_EXPIRY_MS = 120_000;
const MIN_RENEW_DELAY_MS = 15_000;
const MAX_BACKOFF_MS = 300_000;
const MAX_CONSECUTIVE_FAILURES = 6;
const CHANNEL_NAME = "sealman-extension-assets";

export type AssetSessionErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "network"
  | "server"
  | "other-account"
  | "superseded";

export class AssetSessionError extends Error {
  readonly code: AssetSessionErrorCode;

  constructor(code: AssetSessionErrorCode, message: string) {
    super(message);
    this.name = "AssetSessionError";
    this.code = code;
  }
}

type ChannelMessage = { type: "identity"; identity: string; from: string } | { type: "logout"; from: string };

type State = {
  identity: string | null;
  expiresAtMs: number | null;
  /** Another account in another tab owns the cookie; this tab must not renew until resumed. */
  blocked: boolean;
  leases: number;
  /** Bumped by every identity change and revocation; late completions of older work are discarded. */
  generation: number;
  inflight: Promise<void> | null;
  timer: ReturnType<typeof setTimeout> | undefined;
  failures: number;
};

const tabId = Math.random().toString(36).slice(2);
let channel: BroadcastChannel | undefined;

function createState(): State {
  return {
    identity: null,
    expiresAtMs: null,
    blocked: false,
    leases: 0,
    generation: 0,
    inflight: null,
    timer: undefined,
    failures: 0,
  };
}

let state = createState();

function post(message: ChannelMessage) {
  try {
    channel?.postMessage(message);
  } catch {
    // a closed channel only loses cross-tab coordination
  }
}

function openChannel() {
  if (channel || typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
    const message = event.data;
    if (!message || message.from === tabId) return;
    if (message.type === "identity" && state.identity && message.identity !== state.identity) {
      state.blocked = true;
      clearTimeout(state.timer);
      state.expiresAtMs = null;
    } else if (message.type === "logout") {
      state.expiresAtMs = null;
    }
  };
}

function clearWork() {
  clearTimeout(state.timer);
  state.timer = undefined;
  state.generation += 1;
  state.inflight = null;
  state.expiresAtMs = null;
  state.failures = 0;
}

function isFresh(): boolean {
  return state.expiresAtMs !== null && state.expiresAtMs - Date.now() > FRESH_MARGIN_MS;
}

function scheduleRenewal(delayMs: number) {
  clearTimeout(state.timer);
  state.timer = undefined;
  if (state.leases === 0 || state.blocked || !state.identity) return;
  state.timer = setTimeout(() => {
    ensureAssetSession({ force: true }).catch(() => {
      // failure bookkeeping and backoff already happened in establish()
    });
  }, delayMs);
}

function renewalDelay(ttlMs: number): number {
  return Math.max(MIN_RENEW_DELAY_MS, Math.min(ttlMs - RENEW_BEFORE_EXPIRY_MS, ttlMs * 0.5));
}

async function fetchWithTimeout(input: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function establish(generation: number): Promise<void> {
  try {
    let token: string;
    try {
      token = await getAccessToken();
    } catch {
      throw new AssetSessionError("unauthenticated", "Could not get an access token. Sign in again.");
    }
    let response: Response;
    try {
      response = await fetchWithTimeout(ASSET_SESSION_PATH, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      throw new AssetSessionError("network", "Could not reach the server to authorize extension content.");
    }
    if (generation !== state.generation) throw new AssetSessionError("superseded", "Account changed.");
    if (response.status === 401) throw new AssetSessionError("unauthenticated", "Your sign-in is no longer valid.");
    if (response.status === 403) throw new AssetSessionError("forbidden", "This browser origin is not allowed to load extension content.");
    if (!response.ok) throw new AssetSessionError("server", `Extension content authorization failed (HTTP ${response.status}).`);
    const body = (await response.json()) as { expires_at?: string; server_time?: string };
    if (generation !== state.generation) throw new AssetSessionError("superseded", "Account changed.");
    const ttlMs = Date.parse(body.expires_at ?? "") - Date.parse(body.server_time ?? "");
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new AssetSessionError("server", "Invalid extension session response.");
    // Server-relative lifetime: independent of clock skew between this browser and the server.
    state.expiresAtMs = Date.now() + ttlMs;
    state.failures = 0;
    if (state.identity) post({ type: "identity", identity: state.identity, from: tabId });
    scheduleRenewal(renewalDelay(ttlMs));
  } catch (error) {
    if (generation === state.generation) {
      state.failures += 1;
      state.expiresAtMs = null;
      if (state.failures < MAX_CONSECUTIVE_FAILURES) {
        scheduleRenewal(Math.min(MIN_RENEW_DELAY_MS * 2 ** (state.failures - 1), MAX_BACKOFF_MS));
      }
    }
    throw error;
  }
}

/**
 * Resolves once this tab's identity holds a session with usable lifetime. Concurrent callers share
 * one request. `force` renews even a fresh session (timer and expiry recovery).
 */
export function ensureAssetSession(options: { force?: boolean } = {}): Promise<void> {
  openChannel();
  if (!state.identity) {
    return Promise.reject(new AssetSessionError("unauthenticated", "Not signed in."));
  }
  if (state.blocked) {
    return Promise.reject(
      new AssetSessionError(
        "other-account",
        "Another account is signed in in a different tab of this browser. Extension content can only be loaded for one account at a time."
      )
    );
  }
  if (!options.force && isFresh()) return Promise.resolve();
  if (state.inflight) return state.inflight;
  const generation = state.generation;
  const request = establish(generation).finally(() => {
    if (state.inflight === request) state.inflight = null;
  });
  state.inflight = request;
  return request;
}

/** Keeps the session renewed while extension UI is mounted. Returns the release function. */
export function retainAssetSession(): () => void {
  openChannel();
  state.leases += 1;
  if (state.leases === 1 && state.expiresAtMs !== null) {
    scheduleRenewal(Math.max(MIN_RENEW_DELAY_MS, renewalDelay(state.expiresAtMs - Date.now())));
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    state.leases -= 1;
    if (state.leases === 0) {
      clearTimeout(state.timer);
      state.timer = undefined;
    }
  };
}

/** Called from the app root with the signed-in identity. Returns true when it changed. */
export function setAssetIdentity(identity: string | null): boolean {
  if (state.identity === identity) return false;
  clearWork();
  state.identity = identity;
  state.blocked = false;
  return true;
}

/** Explicit "use this account here" after another tab's account took over. */
export function resumeAssetSession(): Promise<void> {
  state.blocked = false;
  state.failures = 0;
  return ensureAssetSession({ force: true });
}

/**
 * Revokes the session (logout). In-flight establishment is awaited first, so a late bootstrap cannot
 * leave an active cookie behind. Never throws: logout must not be held hostage by this call.
 */
export async function revokeAssetSession(): Promise<void> {
  openChannel();
  const pending = state.inflight;
  clearWork();
  if (pending) await pending.catch(() => undefined);
  state.expiresAtMs = null;
  try {
    await fetchWithTimeout(ASSET_SESSION_PATH, { method: "DELETE", credentials: "same-origin", cache: "no-store" });
  } catch {
    // the server-side expiry still bounds the session
  }
  post({ type: "logout", from: tabId });
}

let listenersInstalled = false;

/** Rechecks the session when the tab regains focus, becomes visible or comes back online. */
export function installAssetSessionListeners(): void {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;
  const recheck = () => {
    if (state.leases === 0 || state.blocked || !state.identity) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    ensureAssetSession().catch(() => undefined);
  };
  window.addEventListener("focus", recheck);
  window.addEventListener("online", recheck);
  document.addEventListener("visibilitychange", recheck);
}

/** Test hook. */
export function resetAssetSessionForTests(): void {
  clearTimeout(state.timer);
  channel?.close();
  channel = undefined;
  state = createState();
}

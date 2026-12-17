import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getAccessTokenMock = vi.fn();
vi.mock("@/auth", () => ({ getAccessToken: () => getAccessTokenMock() }));

import {
  AssetSessionError,
  ASSET_SESSION_PATH,
  ensureAssetSession,
  resetAssetSessionForTests,
  resumeAssetSession,
  retainAssetSession,
  revokeAssetSession,
  setAssetIdentity,
} from "../assetSession";

const fetchMock = vi.fn();

function sessionResponse(ttlSeconds = 600) {
  const now = new Date("2026-01-01T00:00:00Z");
  return new Response(
    JSON.stringify({
      user_id: "u",
      issuer: "i",
      server_time: now.toISOString(),
      expires_at: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
    }),
    { status: 200 }
  );
}

describe("assetSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetAssetSessionForTests();
    fetchMock.mockReset().mockImplementation(async () => sessionResponse());
    getAccessTokenMock.mockReset().mockResolvedValue("jwt-1");
    vi.stubGlobal("fetch", fetchMock);
    setAssetIdentity("iss|user-1");
  });

  afterEach(() => {
    resetAssetSessionForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("posts to the app-origin path with the bearer token and same-origin credentials", async () => {
    await ensureAssetSession();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(ASSET_SESSION_PATH);
    expect(url).not.toMatch(/^https?:/);
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin" });
    expect(init.headers).toEqual({ Authorization: "Bearer jwt-1" });
  });

  it("coalesces concurrent establishment and reuses a fresh session", async () => {
    await Promise.all([ensureAssetSession(), ensureAssetSession(), ensureAssetSession()]);
    await ensureAssetSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("renews while retained, bounded by a minimum delay for short-lived sessions", async () => {
    fetchMock.mockImplementation(async () => sessionResponse(40));
    const release = retainAssetSession();
    await ensureAssetSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(14_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    release();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not renew without a lease", async () => {
    await ensureAssetSession();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("backs off after failures and gives up after a bounded number", async () => {
    fetchMock.mockImplementation(async () => new Response("", { status: 503 }));
    retainAssetSession();
    await expect(ensureAssetSession()).rejects.toMatchObject({ code: "server" });
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(6);
  });

  it.each([
    [401, "unauthenticated"],
    [403, "forbidden"],
  ])("maps HTTP %i to %s", async (status, code) => {
    fetchMock.mockResolvedValue(new Response("", { status }));
    await expect(ensureAssetSession()).rejects.toMatchObject({ code });
  });

  it("reports a missing token as unauthenticated without calling the server", async () => {
    getAccessTokenMock.mockRejectedValue(new Error("none"));
    await expect(ensureAssetSession()).rejects.toBeInstanceOf(AssetSessionError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("discards a late response after the identity changed", async () => {
    let resolveFetch: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (resolveFetch = resolve)));
    const stale = ensureAssetSession();
    const handled = expect(stale).rejects.toMatchObject({ code: "superseded" });
    await Promise.resolve();
    await Promise.resolve();
    setAssetIdentity("iss|user-2");
    resolveFetch(sessionResponse());
    await handled;
    await ensureAssetSession();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sequences revocation after an in-flight establishment", async () => {
    const order: string[] = [];
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      order.push(init.method as string);
      return init.method === "DELETE" ? new Response(null, { status: 204 }) : sessionResponse();
    });
    const pending = ensureAssetSession().catch(() => undefined);
    await revokeAssetSession();
    await pending;
    expect(order).toEqual(["POST", "DELETE"]);
  });

  it("never throws from revocation", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await expect(revokeAssetSession()).resolves.toBeUndefined();
  });

  it("rejects while signed out", async () => {
    setAssetIdentity(null);
    await expect(ensureAssetSession()).rejects.toMatchObject({ code: "unauthenticated" });
  });

  describe("other account in another tab", () => {
    it("pauses this tab until it explicitly resumes", async () => {
      const channels: FakeChannel[] = [];
      class FakeChannel {
        onmessage: ((e: MessageEvent) => void) | null = null;
        constructor() {
          channels.push(this);
        }
        postMessage() {}
        close() {}
      }
      vi.stubGlobal("BroadcastChannel", FakeChannel);
      resetAssetSessionForTests();
      setAssetIdentity("iss|user-1");
      await ensureAssetSession();
      channels.forEach((ch) => ch.onmessage?.({ data: { type: "identity", identity: "iss|user-2", from: "other-tab" } } as MessageEvent));
      await expect(ensureAssetSession()).rejects.toMatchObject({ code: "other-account" });
      await vi.advanceTimersByTimeAsync(600_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await resumeAssetSession();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});

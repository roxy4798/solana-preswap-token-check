// Unit tests for the 429/5xx backoff in the data layer.
// No network: global fetch is stubbed with scripted responses, and the
// backoff waits are injected as milliseconds. (The serialized queue's
// real 1.2s minimum gap still applies, so these tests take a few seconds.)
import { afterEach, describe, expect, it, vi } from "vitest";
import { rateLimitedFetch } from "./lib/rateLimit";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("rateLimitedFetch", () => {
  it("retries a 429 and returns the eventual success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("slow down", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const res = await rateLimitedFetch("https://example.test/token", {}, [1]);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns a 404 immediately, without retrying", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("nope", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await rateLimitedFetch(
      "https://example.test/token",
      {},
      [1, 1, 1],
    );
    expect(res.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up after the bounded retries and surfaces the real 429", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("slow down", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await rateLimitedFetch(
      "https://example.test/token",
      {},
      [1, 1],
    );
    expect(res.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 1 try + 2 retries
  });
});

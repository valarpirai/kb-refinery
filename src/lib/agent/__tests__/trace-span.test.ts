import { describe, expect, it, vi } from "vitest";

const span = { recordException: vi.fn(), setStatus: vi.fn(), end: vi.fn() };
const startActiveSpan = vi.fn((_name: string, _opts: unknown, fn: (s: typeof span) => Promise<unknown>) => fn(span));

vi.mock("@opentelemetry/api", () => ({
  SpanStatusCode: { ERROR: 2 },
  trace: { getTracer: () => ({ startActiveSpan }) },
}));

import { withSpan } from ".././trace-span";

describe("withSpan", () => {
  it("returns the result, passes name and attributes, and ends the span", async () => {
    const out = await withSpan("kb_refinery.embed", { a: 1 }, async () => "ok");
    expect(out).toBe("ok");
    expect(startActiveSpan.mock.calls.at(-1)?.[0]).toBe("kb_refinery.embed");
    expect(startActiveSpan.mock.calls.at(-1)?.[1]).toEqual({ attributes: { a: 1 } });
    expect(span.end).toHaveBeenCalled();
  });

  it("records the error, marks the span failed, ends it and re-throws", async () => {
    span.end.mockClear();
    await expect(withSpan("x", {}, async () => { throw new Error("fetch failed"); })).rejects.toThrow("fetch failed");
    expect(span.recordException).toHaveBeenCalled();
    expect(span.setStatus).toHaveBeenCalledWith({ code: 2, message: "fetch failed" });
    expect(span.end).toHaveBeenCalledTimes(1);
  });
});

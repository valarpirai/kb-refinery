import { SpanStatusCode, trace, type Span } from "@opentelemetry/api";

/**
 * Run work inside a named trace span. The span becomes a child of whatever span is active,
 * so a call made from a tool shows up under that tool. Errors are recorded and re-thrown.
 * @param name span name, such as `kb_refinery.embed`
 * @param attributes values to store on the span
 * @param fn the work. It gets the span so it can add result attributes.
 * @return whatever `fn` returns
 */
export async function withSpan<T>(name: string, attributes: Record<string, string | number | boolean>, fn: (span: Span) => Promise<T>): Promise<T> {
  return trace.getTracer("kb-refinery").startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await fn(span);
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: err instanceof Error ? err.message : String(err) });
      throw err;
    } finally {
      span.end();
    }
  });
}

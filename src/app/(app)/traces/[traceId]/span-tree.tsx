"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";

/** One span, ready to draw. Built on the server so this file holds no trace logic. */
export type SpanNode = {
  spanId: string;
  label: string;
  /** Raw span name, shown in the tooltip. */
  name: string;
  kindLabel: string;
  soft: string;
  border: string;
  solid: string;
  bad: boolean;
  /** Bar start and width, as percent of the whole trace. */
  offset: number;
  width: number;
  duration: string;
  /** Share of the whole trace, like "26.75%". */
  pct: string;
  detail: ReactNode;
  children: SpanNode[];
};

/** A mark on the time axis. `at` is percent of the whole trace. */
export type Tick = { at: number; label: string };

type Row = { node: SpanNode; depth: number };

const COLS = "grid grid-cols-[minmax(16rem,26rem)_minmax(24rem,1fr)]";

/** Collect the id of every span that has children. */
function parentIds(nodes: SpanNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.children.length > 0) out.push(n.spanId);
    parentIds(n.children, out);
  }
  return out;
}

/**
 * Flatten the tree into the rows that are visible.
 * @param nodes Spans at this level.
 * @param depth Nesting level of `nodes`.
 * @param closed Ids of spans whose children are hidden.
 * @param out Rows collected so far.
 * @return The visible rows, parents before children.
 */
function flatten(nodes: SpanNode[], depth: number, closed: Set<string>, out: Row[] = []): Row[] {
  for (const node of nodes) {
    out.push({ node, depth });
    if (!closed.has(node.spanId)) flatten(node.children, depth + 1, closed, out);
  }
  return out;
}

/** Find a span by id anywhere in the tree. */
function findNode(nodes: SpanNode[], id: string | null): SpanNode | null {
  if (!id) return null;
  for (const n of nodes) {
    if (n.spanId === id) return n;
    const hit = findNode(n.children, id);
    if (hit) return hit;
  }
  return null;
}

const btn = "rounded px-2 py-1 text-xs hover:bg-black/5 dark:hover:bg-white/10";

/**
 * Span tree with a waterfall. The arrow hides or shows a span's children.
 * Clicking a row shows its details in the pane on the right.
 * @param roots Top-level spans.
 * @param ticks Marks for the time axis.
 */
export function SpanTree({ roots, ticks }: { roots: SpanNode[]; ticks: Tick[] }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const all = useMemo(() => parentIds(roots), [roots]);
  const rows = useMemo(() => flatten(roots, 0, closed), [roots, closed]);
  const selected = useMemo(() => findNode(roots, selectedId), [roots, selectedId]);

  const flip = useCallback((set: Set<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  }, []);

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
    <div className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-black/10 dark:border-white/15">
      <div className="min-w-[44rem]">
        <div className={`${COLS} border-b border-black/10 text-xs dark:border-white/15`}>
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="font-semibold tracking-wide opacity-70">NAME</span>
            {all.length > 0 && (
              <span className="flex gap-1">
                <button type="button" className={btn} onClick={() => setClosed(new Set())}>Expand all</button>
                <button type="button" className={btn} onClick={() => setClosed(new Set(all))}>Collapse all</button>
              </span>
            )}
          </div>
          <div className="relative border-l border-black/10 dark:border-white/15" aria-hidden="true">
            <div className="relative mx-3 h-full min-h-9 tabular-nums opacity-70">
              {ticks.map((t, i) => (
                <span
                  key={t.at}
                  className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap"
                  style={i === ticks.length - 1 ? { right: 0 } : { left: `${t.at}%`, transform: i === 0 ? "translateY(-50%)" : "translate(-50%, -50%)" }}
                >
                  {t.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        <ul>
          {rows.map(({ node: n, depth }) => {
            const hasKids = n.children.length > 0;
            const open = !closed.has(n.spanId);
            const isSelected = n.spanId === selectedId;
            // The label needs about 28% of the lane. Put it on the side with room, else on top of the bar.
            const place = 100 - (n.offset + n.width) >= 28 ? "right" : n.offset >= 28 ? "left" : "inside";
            return (
              <li key={n.spanId} aria-current={isSelected} className={`border-b border-black/5 last:border-b-0 dark:border-white/10 ${isSelected ? "bg-blue-500/15" : "even:bg-black/[0.03] dark:even:bg-white/[0.04]"}`}>
                <div className={COLS}>
                  <div className="flex min-w-0 items-stretch">
                    {Array.from({ length: depth }, (_, i) => (
                      <span key={i} className="w-4 shrink-0 border-l border-black/15 first:ml-3 dark:border-white/20" aria-hidden="true" />
                    ))}
                    {hasKids ? (
                      <button
                        type="button"
                        onClick={() => setClosed((c) => flip(c, n.spanId))}
                        aria-expanded={open}
                        aria-label={`${open ? "Collapse" : "Expand"} ${n.label}, ${n.children.length} children`}
                        className={`flex w-6 shrink-0 items-center justify-center text-[0.6rem] hover:bg-black/10 dark:hover:bg-white/15 ${depth === 0 ? "ml-3" : ""}`}
                      >
                        <span aria-hidden="true" className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>▶</span>
                      </button>
                    ) : (
                      <span className={`w-6 shrink-0 ${depth === 0 ? "ml-3" : ""}`} aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedId(n.spanId)}
                      aria-pressed={isSelected}
                      title={n.name === n.label ? n.label : `${n.label}\n${n.name}`}
                      className={`flex min-w-0 flex-1 items-center gap-2 border-l-4 py-2 pl-2 pr-3 text-left text-sm ${n.border}`}
                    >
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${n.soft}`}>{n.kindLabel}</span>
                      <span className="truncate font-medium">{n.label}</span>
                      {hasKids && !open && <span className="shrink-0 text-xs opacity-60">+{n.children.length}</span>}
                      {n.bad && <span className="shrink-0 text-xs text-red-700 dark:text-red-300">⚠ error</span>}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(n.spanId)}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="relative border-l border-black/10 text-xs tabular-nums dark:border-white/15"
                  >
                    <span className="absolute inset-y-0 left-3 right-3">
                      <span
                        className={`absolute top-1/2 h-4 -translate-y-1/2 rounded-sm ${n.bad ? "bg-red-600" : n.solid}`}
                        style={{ left: `${n.offset}%`, width: `max(${n.width}%, 3px)` }}
                      />
                      <span
                        className={`absolute top-1/2 -translate-y-1/2 whitespace-nowrap ${place === "inside" ? "rounded bg-white/90 px-1 dark:bg-black/70" : ""}`}
                        style={place === "right" ? { left: `calc(${n.offset + n.width}% + 6px)` } : place === "left" ? { right: `calc(${100 - n.offset}% + 6px)` } : { right: "4px" }}
                      >
                        {n.duration} ({n.pct})
                      </span>
                    </span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
    <aside aria-label="Span details" className="rounded-lg border border-black/10 dark:border-white/15 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-[26rem] lg:shrink-0 lg:overflow-y-auto">
      {selected ? (
        <>
          <div className="flex items-start justify-between gap-2 border-b border-black/10 p-3 dark:border-white/15">
            <div className="min-w-0">
              <span className={`rounded px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${selected.soft}`}>{selected.kindLabel}</span>
              <p className="mt-1 truncate text-sm font-medium">{selected.label}</p>
              <p className="text-xs tabular-nums opacity-70">{selected.duration} ({selected.pct}){selected.bad ? " · error" : ""}</p>
            </div>
            <button type="button" className={btn} onClick={() => setSelectedId(null)} aria-label="Close details">✕</button>
          </div>
          {selected.detail}
        </>
      ) : (
        <p className="p-4 text-sm opacity-70">Select a span to see its details.</p>
      )}
    </aside>
    </div>
  );
}

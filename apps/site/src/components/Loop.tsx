"use client";

import { useEffect, useRef, useState } from "react";
import { DISPLAY, FlatIcon, INK, Lane, Packet, Slab, flatX, iso, pts, roundRect, type IconName, type Pt, type Tone } from "./iso";

type Kind = "code" | "llm" | "clef";

interface Step {
  name: string;
  icon: IconName;
  kind: Kind[]; // what does the work: the first is the main actor
  d?: string; // the Clef decisions taken in this step
}

interface Phase {
  name: string;
  steps: string;
  decisions: string;
  kind: Kind[];
  what: string;
  parts: Step[];
}

// The fixed plan (ADR 0001) in four phases; the sub-phases are the pipeline's actual steps, always in this order.
// Each step's kinds and decisions follow the decision templates' `stage` (packages/decisions/templates).
const PHASES: Phase[] = [
  {
    name: "Detect",
    steps: "ingest · triage · dedup",
    decisions: "D01 · D02",
    kind: ["code", "clef"],
    what: "A crash from Vitals or a rider's report from BugDrop comes in. Owner from CODEOWNERS, priority and severity, dedup against open issues, a ticket and a page.",
    parts: [
      { name: "Ingest", icon: "inbox", kind: ["code"] },
      { name: "Triage", icon: "sort", kind: ["clef"], d: "D01" },
      { name: "Dedup", icon: "copy", kind: ["clef"], d: "D02" },
    ],
  },
  {
    name: "Investigate",
    steps: "context · root cause · mitigate",
    decisions: "D03 – D11",
    kind: ["code", "llm", "clef"],
    what: "A deterministic evidence bundle from eleven MCP servers; an agent and its subagents explain the defect, every claim checked against its evidence; a flag rollback is proposed when the numbers say so.",
    parts: [
      { name: "Context", icon: "search", kind: ["code", "clef"], d: "D03 D04" },
      { name: "Root cause", icon: "target", kind: ["llm", "clef"], d: "D05–D10" },
      { name: "Mitigate", icon: "flag", kind: ["clef"], d: "D11" },
    ],
  },
  {
    name: "Fix",
    steps: "reproduce · fix · validate",
    decisions: "D12 – D15",
    kind: ["llm", "clef"],
    what: "A test that fails on the shipped release, the smallest fix that makes it pass, then proof: fails before, passes after, suite and CI green — or another attempt.",
    parts: [
      { name: "Reproduce", icon: "flask", kind: ["llm"] },
      { name: "Fix", icon: "wrench", kind: ["llm", "clef"], d: "D12 D13" },
      { name: "Validate", icon: "check", kind: ["code", "clef"], d: "D14 D15" },
    ],
  },
  {
    name: "Ship",
    steps: "ship gate · pull request · watch",
    decisions: "D16 · D17",
    kind: ["code", "clef"],
    what: "A pull request or a draft, decided by the evidence, linked from the ticket. After the deploy, watch the crash rate and resolve or reopen.",
    parts: [
      { name: "Ship gate", icon: "shield", kind: ["clef"], d: "D16" },
      { name: "Pull request", icon: "pr", kind: ["code"] },
      { name: "Watch", icon: "eye", kind: ["code", "clef"], d: "D17" },
    ],
  },
];

const KIND: Record<Kind, { label: string; color: string }> = {
  code: { label: "code", color: "#cfcfc9" },
  llm: { label: "LLM agents", color: "#8b7cf0" },
  clef: { label: "decisions", color: "#e0901b" },
};

// ── the drawing: one row per phase, its three steps along the row, one route through all twelve ──
const SIZE = 80;
const H = 20;
const LIFT = 12;
const RISE = 16; // how much higher the current phase floats
const PX = 134; // row to row
const PY = 166; // step to step
const X0 = 34;
const Y0 = 96;
const LX = X0 * 2 + 3 * PX + SIZE + 14;
const LY = Y0 + 2 * PY + SIZE + 56;
const FRONT = 46; // the route turns here, in front of the first step …
const BACK = Y0 + 2 * PY + SIZE + 34; // … and here, behind the last
const VIEW = { x: -14, y: -(LY / 2) - 14, w: (LX + LY) * 0.866 + 28, h: (LX + LY) / 2 + 34 };
const lane = (i: number) => X0 + i * PX + SIZE / 2;

/** From the last step of a row, round the back and down the gap, to the first step of the next. */
const turn = (i: number): Pt[] => {
  const gap = X0 + i * PX + SIZE + 11;
  return [iso(lane(i), BACK - 30), iso(lane(i), BACK), iso(gap, BACK), iso(gap, FRONT), iso(lane(i + 1), FRONT), iso(lane(i + 1), Y0 - 27)];
};

function Diagram({ active, onSelect }: { active: number; onSelect: (i: number) => void }) {
  const grid: Pt[][] = [];
  for (let x = 32; x < LX; x += 32) grid.push([iso(x, 0), iso(x, LY)]);
  for (let y = 32; y < LY; y += 32) grid.push([iso(0, y), iso(LX, y)]);
  const tone = (i: number): Tone => (i === active ? "mark" : i < active ? "ink" : "paper");
  const last = PHASES.length - 1;

  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y.toFixed(0)} ${VIEW.w.toFixed(0)} ${VIEW.h.toFixed(0)}`}
      className="block h-auto max-h-[70vh] w-full select-none overflow-visible"
      role="img"
      aria-label={`The DebugAssist pipeline in four phases: ${PHASES.map((p) => p.name).join(", ")}. Showing ${PHASES[active].name}: ${PHASES[active].parts.map((p) => p.name).join(", ")}.`}
    >
      <polygon points={roundRect(0, 0, LX, LY, 14)} fill="#fafaf8" />
      <g stroke="#d5d5ce" strokeWidth={0.8} opacity={0.45}>
        {grid.map((l, i) => (
          <polyline key={i} points={pts(l)} />
        ))}
      </g>
      <polygon points={roundRect(0, 0, LX, LY, 14)} fill="none" stroke="#a7a7a0" strokeWidth={1.1} />

      {/* the route between rows: solid once travelled */}
      {PHASES.slice(0, last).map((p, i) => {
        const done = i < active;
        return <polyline key={p.name} points={pts(turn(i))} fill="none" stroke={done ? INK : "#a7a7a0"} strokeWidth={done ? 1.6 : 1.3} strokeDasharray={done ? undefined : "5 5"} strokeLinejoin="round" />;
      })}
      <Lane x={lane(0)} from={FRONT} to={Y0 - 27} />
      <Lane x={lane(last)} from={BACK - 34} to={LY + 22} />

      {PHASES.map((ph, i) => {
        const on = i === active;
        const x = X0 + i * PX;
        const title = `${i + 1} ${ph.name}`;
        return (
          <g key={ph.name} onClick={() => onSelect(i)} className="cursor-pointer">
            <g className="max-sm:hidden">
              {on && <polygon points={roundRect(x - 9, 10, 32 + ph.name.length * 9.6, 26, 5)} fill="#fbff7a" />}
              <text transform={flatX(x, 17)} fontFamily={DISPLAY} fontSize={18.5} fontWeight={600} letterSpacing="-0.02em" fill={on ? INK : i < active ? "#55544e" : "#8a887f"}>
                {title}
              </text>
            </g>
            {[2, 1, 0].map((j) => {
              const st = ph.parts[j];
              const y = Y0 + j * PY;
              return (
                <g key={st.name}>
                  <polygon points={roundRect(x, y, SIZE, SIZE, 13)} fill={INK} opacity={0.08} />
                  <g style={{ transform: `translateY(${on ? -RISE : 0}px)`, transition: `transform 0.55s var(--ease-out) ${on ? j * 70 : 0}ms` }}>
                    <Slab x={x} y={y} w={SIZE} d={SIZE} h={H} z={LIFT} tone={tone(i)} />
                    <FlatIcon name={st.icon} x={x + SIZE / 2} y={y + SIZE / 2} z={LIFT + H} size={30} color={on ? INK : i < active ? "#6b6b66" : "#a7a7a0"} width={on ? 2 : 1.7} />
                    {st.kind.map((k, q) => (
                      <polygon key={k} points={roundRect(x + 13 + q * 12, y + 10, 9, 9, 2.5, LIFT + H)} fill={KIND[k].color} stroke={INK} strokeWidth={0.7} opacity={on || i < active ? 1 : 0.6} />
                    ))}
                  </g>
                  <text className="max-sm:hidden" textAnchor="middle" transform={flatX(x + SIZE / 2, y - 17)} fontFamily={DISPLAY} fontSize={16.5} fontWeight={500} letterSpacing="-0.01em" stroke="#fafaf8" strokeWidth={6} strokeLinejoin="round" paintOrder="stroke" fill={on ? INK : i < active ? "#55544e" : "#8a887f"}>
                    {st.name}
                  </text>
                  {j > 0 && <Lane x={lane(i)} from={y - PY + SIZE + 6} to={y - 27} />}
                  {on && j > 0 && <Packet key={`p${active}`} x={lane(i)} from={y - PY + SIZE - 8} to={y - 4} kind="signal" delay={(j - 1) * 0.9} z={LIFT + RISE + 4} period={6} />}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * The pipeline, told by scrolling: on wide screens the section pins and each stretch of scroll advances
 * one phase; on narrow screens (or with reduced motion) it auto-advances and the tabs select a phase.
 */
export function Loop() {
  const n = PHASES.length;
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(1);
  const [pinned, setPinned] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const update = () => setPinned(mq.matches && !still);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!pinned) {
      if (paused) return;
      const t = setInterval(() => setActive((a) => (a + 1) % n), 3600);
      return () => clearInterval(t);
    }
    let raf = 0;
    const frame = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = total > 0 ? Math.min(0.9999, Math.max(0, -r.top / total)) : 0;
      el.style.setProperty("--lp", p.toFixed(4));
      setActive(Math.floor(p * n));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [pinned, paused, n]);

  const select = (i: number) => {
    const el = ref.current;
    if (!pinned || !el) return setActive(i);
    const top = el.getBoundingClientRect().top + window.scrollY;
    const total = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + ((i + 0.5) / n) * total, behavior: "smooth" });
  };

  return (
    <div ref={ref} style={pinned ? { height: `${n * 85 + 60}vh` } : undefined}>
      <div
        className={pinned ? "sticky top-12 flex h-[calc(100vh-48px)] items-center" : ""}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="grid w-full gap-8 lg:mx-[calc((100%-min(1360px,100vw-48px))/2)] lg:w-auto lg:flex-1 lg:grid-cols-[1.75fr_1fr] lg:items-center lg:gap-12">
          <div className="isomap">
            <Diagram active={active} onSelect={select} />
            <div className="mt-3 text-[13px] text-t3">
              <span className="flex gap-5">
                {(Object.keys(KIND) as Kind[]).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-t1/70" style={{ background: KIND[k].color }} />
                    {KIND[k].label}
                  </span>
                ))}
              </span>
            </div>
          </div>

          <ol className="relative" role="tablist" aria-label="Pipeline phases">
            <span aria-hidden className="absolute bottom-3 left-[13px] top-3 w-px bg-line" />
            <span
              aria-hidden
              className="absolute left-[13px] top-3 w-px origin-top bg-t1 transition-[height] duration-500"
              style={{ height: `calc((100% - 24px) * ${active / (n - 1)})` }}
            />
            {PHASES.map((p, i) => {
              const on = i === active;
              return (
                <li key={p.name} className="relative pl-11">
                  <button
                    role="tab"
                    aria-selected={on}
                    onClick={() => select(i)}
                    className="group block w-full py-3 text-left"
                  >
                    <span
                      className={`absolute left-0 top-3 grid h-[27px] w-[27px] place-items-center border font-mono text-[11px] transition-colors duration-300 ${
                        i <= active ? "border-t1 bg-t1 text-surface" : "border-line bg-surface text-t3"
                      } ${on ? "!bg-mark !text-t1" : ""}`}
                    >
                      {i + 1}
                    </span>
                    <span className="flex items-baseline justify-between gap-3">
                      <span
                        className={`font-display text-[22px] font-medium tracking-[-0.02em] transition-colors duration-300 ${
                          on ? "text-t1" : "text-t4 group-hover:text-t2"
                        }`}
                      >
                        {p.name}
                      </span>
                      <span className={`font-mono text-[11px] transition-colors ${on ? "text-t3" : "text-t4"}`}>{p.decisions}</span>
                    </span>
                    <span className={`block text-[14px] transition-colors ${on ? "text-t3" : "text-t4"}`}>{p.steps}</span>
                    <span className={`grid transition-[grid-template-rows,opacity] duration-500 ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <span className="overflow-hidden">
                        <span className="block pt-2 text-[14.5px] leading-[1.55] text-t2">{p.what}</span>
                        <span className="mt-2.5 flex flex-wrap gap-3">
                          {p.kind.map((k) => (
                            <span key={k} className="inline-flex items-center gap-1.5 text-[13px] text-t3">
                              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-t1/70" style={{ background: KIND[k].color }} />
                              {KIND[k].label}
                            </span>
                          ))}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {pinned && (
              <li aria-hidden className="pl-11 pt-2 text-[13px] text-t3">
                {active < n - 1 ? "keep scrolling" : "that is the whole plan"}
              </li>
            )}
          </ol>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FlatIcon, Icon, INK, MONO, flatY, iso, pts, roundRect, type IconName, type Pt } from "./iso";

// The DebugAssist core pulled apart: one plate per layer, on the sandbox everything runs in. The open item on the
// left is wired to its plate, which slides out; its icon is on the cap.

interface Layer {
  name: string;
  icon: IconName;
  title: string;
  text: ReactNode;
  link: [string, string];
}

function layers(templates: number, gh: string): Layer[] {
  const file = (p: string) => `${gh}/blob/main/${p}`;
  return [
    {
      name: "Fixed plan",
      icon: "list",
      title: "Ten steps, always in this order",
      text: "The pipeline is a LangGraph graph written in code. It branches in three places: an early exit after the root cause, a retry after validation, and the ship gate. A model never picks the next step.",
      link: ["Why the plan is fixed", file("docs/adr/0001-fixed-plan.md")],
    },
    {
      name: "Decisions",
      icon: "split",
      title: `${templates} judgement calls, each with a probability`,
      text: "Every call is a typed template, and a policy turns its probability into act, escalate or a safe default. The templates are built for Clef; in the evaluation so far, the LLM fallback answered all of them.",
      link: ["Every decision", file("docs/decisions.md")],
    },
    {
      name: "Agents",
      icon: "prompt",
      title: "Models reason and write code",
      text: "LLM agents explain the defect, write the test and write the fix. They see the world only through evidence tools, and every claim in a root cause has to cite an evidence id.",
      link: ["The evidence tools", file("docs/mcp.md")],
    },
    {
      name: "Proof",
      icon: "check",
      title: "Fails before, passes after",
      text: "The new test has to fail on the shipped release and pass with the fix, with the rest of the suite green. If it doesn't, the agent tries again, three attempts at most.",
      link: ["How often it holds", "#results"],
    },
    {
      name: "Policy gate",
      icon: "shield",
      title: "One file lists every write",
      text: "Each side effect is live, needs approval, or is a dry run because the policy doesn't list it. Pushes go only to debugassist/* branches, never to main, a release branch or a tag.",
      link: ["Read the policy", file("configs/policies/writes.yaml")],
    },
    {
      name: "Sandbox",
      icon: "box",
      title: "A throwaway worktree, no network",
      text: "Each run gets its own git worktree. Commands run in a container with no network, no extra capabilities and a read-only .git; dependencies are installed before the agent starts.",
      link: ["Why the worktree is untrusted", file("docs/adr/0009-worktree-is-untrusted.md")],
    },
  ];
}

// ── the drawing ──
const W = 214;
const T = 10; // plate thickness
const GAP = 58; // plate to plate
const BASE = 60;
const R = 16;
const SLIDE = 26;
const LAST = 5; // the base
const zOf = (k: number) => (k === LAST ? 0 : BASE + 40 + (LAST - 1 - k) * GAP);
const CAP = zOf(0) + GAP + 6;
const VIEW = { x: -SLIDE - 6, y: -W / 2 - CAP - T - 8, w: 2 * W * 0.866 + SLIDE + 18, h: W + CAP + T + 34 };

const LINE = "#55544e";

/** What each plate carries, drawn on the strip along its left edge that the plate above leaves visible. */
function Pattern({ k, z, templates }: { k: number; z: number; templates: number }) {
  const y = 27;
  const x0 = 22;
  const x1 = W - 62;
  const spread = (n: number) => Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * i) / (n - 1));
  const s = { fill: "none", stroke: LINE, strokeWidth: 1.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (k === 0)
    // the ten steps, on one line
    return (
      <g {...s}>
        <polyline points={pts([iso(x0, y, z), iso(x1, y, z)])} />
        {spread(10).map((x) => (
          <polygon key={x} points={roundRect(x - 4.5, y - 4.5, 9, 9, 4.4, z)} fill="#fff" />
        ))}
      </g>
    );
  if (k === 1)
    // one mark per template, in two rows
    return (
      <g {...s}>
        {[0, 1].flatMap((r) =>
          spread(Math.ceil(templates / 2))
            .slice(0, r ? Math.floor(templates / 2) : undefined)
            .map((x) => {
              const c = y + 7 - r * 15;
              const p: Pt[] = [iso(x - 5, c, z), iso(x, c + 5, z), iso(x + 5, c, z), iso(x, c - 5, z)];
              return <polygon key={`${r}-${x}`} points={pts(p)} fill="#fff" />;
            }),
        )}
      </g>
    );
  if (k === 2)
    return (
      <g {...s}>
        {spread(6).map((x) => (
          <g key={x}>
            <polyline points={pts([iso(x - 6, y + 5, z), iso(x - 1, y, z), iso(x - 6, y - 5, z)])} />
            <polyline points={pts([iso(x + 2, y - 5, z), iso(x + 9, y - 5, z)])} />
          </g>
        ))}
      </g>
    );
  if (k === 3)
    // fails, then passes
    return (
      <g {...s}>
        {spread(4).map((x) => (
          <g key={x}>
            <polyline points={pts([iso(x - 12, y - 4, z), iso(x - 4, y + 4, z)])} />
            <polyline points={pts([iso(x - 12, y + 4, z), iso(x - 4, y - 4, z)])} />
            <polyline points={pts([iso(x + 3, y, z), iso(x + 6, y - 4, z), iso(x + 13, y + 5, z)])} strokeWidth={1.7} />
          </g>
        ))}
      </g>
    );
  return (
    <g {...s}>
      {spread(12).map((x, i) => (
        <polyline key={x} points={pts([iso(x, y - (i === 6 ? 2 : 9), z), iso(x, y + (i === 6 ? 2 : 9), z)])} strokeWidth={i === 6 ? 3 : 1.3} />
      ))}
    </g>
  );
}

function Plate({ z, h, on }: { z: number; h: number; on?: boolean }) {
  // the sides are the silhouette below the top face: draw the bottom outline, the band, then the top over it
  const [lx, ly] = iso(R * 0.29, R * 0.29, z + h);
  const [rx, ry] = iso(W - R * 0.29, W - R * 0.29, z + h);
  const [fx, fy] = iso(W - R * 0.29, R * 0.29, z + h);
  const side = on ? "#e8ec5c" : "#f1f1ec";
  return (
    <g strokeLinejoin="round">
      <polygon points={roundRect(0, 0, W, W, R, z)} fill={side} stroke={INK} strokeWidth={1.1} />
      <polygon points={pts([[lx, ly], [fx, fy], [rx, ry], [rx, ry + h], [fx, fy + h], [lx, ly + h]])} fill={side} />
      <path d={`M${lx.toFixed(1)} ${ly.toFixed(1)}v${h}M${rx.toFixed(1)} ${ry.toFixed(1)}v${h}M${fx.toFixed(1)} ${fy.toFixed(1)}v${h}`} stroke={INK} strokeWidth={1.1} />
      <polygon points={roundRect(0, 0, W, W, R, z + h)} fill={on ? "#fbff7a" : "#ffffff"} fillOpacity={on ? 1 : 0.94} stroke={INK} strokeWidth={1.1} />
    </g>
  );
}

/** A long slot on one of the base's sides. */
function BaseSlot({ side }: { side: "left" | "right" }) {
  const p = (u: number, v: number) => (side === "left" ? iso(u, 0, v) : iso(W, u, v));
  const ring = (inset: number) => {
    const r = 10 - inset;
    const cap = (cu: number, from: number) =>
      Array.from({ length: 9 }, (_, i) => {
        const a = ((from + 22.5 * i) * Math.PI) / 180;
        return p(cu + r * Math.cos(a), BASE / 2 + r * Math.sin(a));
      });
    return pts([...cap(W / 2 + 42, -90), ...cap(W / 2 - 42, 90)]);
  };
  return (
    <g stroke={INK} strokeWidth={1.1} fill="#fff">
      <polygon points={ring(0)} />
      <polygon points={ring(4)} />
    </g>
  );
}

function Stack({ active, items, templates, onSelect }: { active: number; items: Layer[]; templates: number; onSelect: (k: number) => void }) {
  const guide = (x: number, y: number) => <polyline points={pts([iso(x, y, BASE), iso(x, y, CAP)])} stroke={INK} strokeOpacity={0.35} strokeWidth={1} strokeDasharray="2 4" />;
  const e = R * 0.29;
  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w.toFixed(0)} ${VIEW.h}`}
      className="block h-auto w-full select-none"
      role="img"
      aria-label={`The core as a stack, top to bottom: ${items.map((l) => l.name).join(", ")}. ${items[active].name} is pulled out.`}
    >
      <polygon points={roundRect(-8, -8, W + 16, W + 16, R, -14)} fill={INK} opacity={0.07} />
      {guide(e, e)}
      {guide(W - e, W - e)}
      {[...items.keys()].reverse().map((k) => {
        const on = k === active;
        const z = zOf(k);
        const h = k === LAST ? BASE : T;
        return (
          <g
            key={k}
            className="cursor-pointer"
            style={{ transform: `translateX(${on && k !== LAST ? -SLIDE : 0}px)`, transition: "transform 0.5s var(--ease-out)" }}
            onClick={() => onSelect(k)}
          >
            <Plate z={z} h={h} on={on} />
            {k === LAST ? (
              <>
                <BaseSlot side="left" />
                <BaseSlot side="right" />
              </>
            ) : (
              <Pattern k={k} z={z + T} templates={templates} />
            )}
            <text transform={flatY(W - 21, 62, z + h)} fontFamily={MONO} fontSize={12.5} fill={INK}>
              {items[k].name.toLowerCase()}
            </text>
          </g>
        );
      })}
      <Plate z={CAP} h={T} />
      <g key={active} className="cap-icon">
        <FlatIcon name={items[active].icon} x={W / 2} y={W / 2} z={CAP + T} size={92} color={INK} width={1.5} />
      </g>
    </svg>
  );
}

export function CoreStack({ templates, gh }: { templates: number; gh: string }) {
  const items = layers(templates, gh);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const [wire, setWire] = useState("");
  const [end, setEnd] = useState<Pt | null>(null);
  const [feed, setFeed] = useState("");

  // The wire runs from the open item to its plate. Both move (the panels animate their height), so it is measured
  // again whenever the list changes size.
  useEffect(() => {
    const el = root.current;
    const st = stack.current;
    if (!el || !st) return;
    const draw = () => {
      const pill = el.querySelector<HTMLElement>(`[data-pill="${active}"]`);
      const s = st.getBoundingClientRect();
      if (!pill || !s.width) return;
      const o = el.getBoundingClientRect();
      const b = pill.getBoundingClientRect();
      const k = s.width / VIEW.w;
      const [px, py] = iso(R * 0.29, R * 0.29, zOf(active) + (active === LAST ? BASE : T) / 2);
      const x1 = b.right - o.left + 14;
      const y1 = b.top - o.top + b.height / 2;
      const x2 = s.left - o.left + (px - VIEW.x - (active === LAST ? 0 : SLIDE)) * k - 9;
      const y2 = s.top - o.top + (py - VIEW.y) * k;
      const dy = y2 - y1;
      const r = Math.min(14, Math.abs(dy) / 2);
      const turn = x2 - 30;
      const sg = Math.sign(dy);
      setWire(`M${x1} ${y1}H${turn - r}Q${turn} ${y1} ${turn} ${y1 + sg * r}V${y2 - sg * r}Q${turn} ${y2} ${turn + r} ${y2}H${x2}`);
      setEnd([x2, y2]);

      // and from the core on the map above, down to the cap
      const dot = document.querySelector("[data-core-exit]")?.getBoundingClientRect();
      if (!dot?.width) return setFeed("");
      const [cx, cy] = iso(R * 0.29, W - R * 0.29, CAP + T);
      const ax = dot.left - o.left + dot.width / 2;
      const ay = dot.bottom - o.top + 5;
      const bx = s.left - o.left + (cx - VIEW.x) * k;
      const by = s.top - o.top + (cy - VIEW.y) * k;
      const q = Math.min(14, Math.abs(bx - ax) / 2);
      const dir = Math.sign(bx - ax);
      const my = (ay + by) / 2;
      setFeed(`M${ax} ${ay}V${my - q}Q${ax} ${my} ${ax + dir * q} ${my}H${bx - dir * q}Q${bx} ${my} ${bx} ${my + q}V${by}`);
    };
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    ro.observe(st);
    el.querySelectorAll("[data-panel]").forEach((p) => ro.observe(p));
    return () => ro.disconnect();
  }, [active]);

  return (
    <div ref={root} className="relative grid items-start gap-y-8 lg:grid-cols-[1fr_400px] lg:grid-rows-[auto_1fr] lg:gap-x-24">
      {wire && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 z-10 hidden h-full w-full overflow-visible lg:block" fill="none" stroke={INK} strokeWidth={1.2}>
          <path d={wire} strokeOpacity={0.35} />
          <path d={wire} className="wire" strokeWidth={1.5} strokeDasharray="8 48" />
          {feed && (
            <>
              <path d={feed} strokeOpacity={0.35} />
              <path d={feed} className="wire" strokeWidth={1.5} strokeDasharray="8 48" />
            </>
          )}
          {end && <circle cx={end[0]} cy={end[1]} r={3.5} fill={INK} stroke="none" />}
        </svg>
      )}
      <h3 className="fx font-display text-[30px] font-medium leading-[1.05] tracking-[-0.03em] text-t1 sm:text-[40px]">
        The core, pulled apart
      </h3>
      <div className="order-3 lg:order-none lg:col-start-1 lg:row-start-2 lg:min-h-[590px]">
        {items.map((l, k) => {
          const on = k === active;
          return (
            <div key={l.name} className="py-1.5">
              <div className="flex items-center gap-4">
                <h4>
                  <button
                    id={`layer-${k}`}
                    data-pill={k}
                    aria-expanded={on}
                    aria-controls={`panel-${k}`}
                    onClick={() => setActive(k)}
                    className={`inline-flex h-11 items-center gap-2.5 whitespace-nowrap border px-4 text-[15.5px] transition-colors duration-300 ${
                      on ? "border-t1 bg-mark text-t1" : "border-transparent bg-surface-1 text-t3 hover:border-line-strong hover:text-t1"
                    }`}
                  >
                    <Icon name={l.icon} className="h-[18px] w-[18px]" />
                    {l.name}
                  </button>
                </h4>
                {!on && <span aria-hidden className="h-px flex-1 bg-line" />}
              </div>
              <div
                id={`panel-${k}`}
                data-panel
                role="region"
                aria-labelledby={`layer-${k}`}
                inert={!on}
                className={`grid transition-[grid-template-rows,opacity] duration-500 ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              >
                <div className="overflow-hidden">
                  <div className="pb-6 pt-5 sm:pl-[44px]">
                    <div className="max-w-[24ch] font-display text-[25px] font-medium leading-[1.15] tracking-[-0.025em] text-t1 sm:text-[29px]">{l.title}</div>
                    <p className="mt-3 max-w-[54ch] text-[15.5px] leading-[1.6] text-t3">{l.text}</p>
                    <a href={l.link[1]} className="mt-4 inline-block text-[14.5px] text-t1 underline decoration-line-dash underline-offset-4 hover:decoration-current">
                      {l.link[0]}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div ref={stack} className="order-2 mx-auto w-full max-w-[300px] lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:-mt-[120px] lg:max-w-none">
        <Stack active={active} items={items} templates={templates} onSelect={setActive} />
      </div>
    </div>
  );
}

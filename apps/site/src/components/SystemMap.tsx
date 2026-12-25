"use client";

import { useState } from "react";
import { DISPLAY, FlatIcon, INK, MONO, Slab, flatX, flatY, iso, pts, roundRect, type IconName, type Pt, type Tone } from "./iso";

// The whole system on one ground plane, placed in the order data moves: the app at the lower left, then signals,
// evidence, the DebugAssist core, the policy gate, and outcomes at the upper right. Rows of four and rows of three
// are staggered, so the three lanes run through the gaps and nothing hides what is behind it.

interface Part {
  id: string;
  name: string;
  sub: string;
  icon: IconName;
  text: string;
}
interface Stage {
  name: string;
  text: string;
  tone: Tone;
  parts: Part[];
}

function stages(servers: number, tools: number, templates: number): Stage[] {
  return [
    {
      name: "MiniRide",
      text: "The ride-hailing app the bugs live in.",
      tone: "ink",
      parts: [
        { id: "client", name: "client", sub: "React", icon: "phone", text: "The rider app: booking, notifications and live ETA. Crashes and bug reports start here." },
        { id: "gateway", name: "gateway", sub: "Node · GraphQL", icon: "share", text: "The rider API. It calls dispatch and payments, so many symptoms surface here first." },
        { id: "dispatch", name: "dispatch", sub: "Python", icon: "car", text: "Matching, ride lifecycle and ETAs, on Postgres." },
        { id: "payments", name: "payments", sub: "Go", icon: "card", text: "Per-city tariffs, surge pricing behind a flag, and authorization." },
      ],
    },
    {
      name: "Signals",
      text: "How a problem is noticed.",
      tone: "ink",
      parts: [
        { id: "vitals", name: "Vitals", sub: "crashes · perf", icon: "pulse", text: "Groups crashes by stack, tracks releases, and reopens an issue when it regresses." },
        { id: "bugdrop", name: "BugDrop", sub: "rider reports", icon: "bug", text: "A rider's own words, with a screenshot, logs and the state of the app attached." },
        { id: "telemetry", name: "Telemetry", sub: "OpenTelemetry", icon: "wave", text: "Traces in Jaeger, logs in Loki and metrics in Prometheus, from every service." },
      ],
    },
    {
      name: "Evidence",
      text: "The only way agents see the world.",
      tone: "ink",
      parts: [
        {
          id: "evidence",
          name: "Evidence",
          sub: `${servers} MCP servers · ${tools} tools`,
          icon: "search",
          text: `Crashes, code, git history, logs, traces, flags and tickets through ${servers} MCP servers. Each result has an id that claims must cite.`,
        },
      ],
    },
    {
      name: "DebugAssist",
      text: "Ten fixed steps, in code.",
      tone: "mark",
      parts: [
        { id: "plan", name: "Plan", sub: "LangGraph", icon: "list", text: "A fixed graph in code. No model chooses the next step." },
        { id: "clef", name: "Decisions", sub: "Clef", icon: "split", text: `${templates} typed judgement calls, each answered with a probability that policy turns into an action.` },
        { id: "agents", name: "Agents", sub: "LLM", icon: "prompt", text: "Explain the defect from evidence, write the failing test, then write the fix." },
        { id: "sandbox", name: "Sandbox", sub: "no network", icon: "box", text: "A throwaway git worktree. Tests run in a container without network access." },
      ],
    },
    {
      name: "Policy gate",
      text: "Every write passes here.",
      tone: "paper",
      parts: [
        { id: "gate", name: "Policy gate", sub: "writes.yaml", icon: "shield", text: "Each kind of write is live, needs approval, or is a dry run if the policy doesn't list it. All are audited." },
      ],
    },
    {
      name: "Outcomes",
      text: "What the on-call team gets.",
      tone: "ink",
      parts: [
        { id: "pr", name: "Pull request", sub: "GitHub", icon: "pr", text: "The fix with its proof, or a draft when the evidence is weaker. Pushed only to debugassist/* branches." },
        { id: "ticket", name: "Ticket", sub: "Jira", icon: "ticket", text: "The root cause and its evidence, routed to the owning team, even when the bug isn't ours to fix." },
        { id: "rollback", name: "Flag rollback", sub: "needs approval", icon: "flag", text: "Proposed when the crash numbers point at a feature flag. A person approves it." },
      ],
    },
  ];
}

// ── placement ──
const SIZE = 80;
const PITCH = 140;
const H = 22;
const LIFT = 24;
const X0 = 70;
const LX = 640;
const LY = 1098;
const LANES = [0, 1, 2].map((i) => X0 + SIZE + (PITCH - SIZE) / 2 + i * PITCH);
const ROW = { app: 98, signals: 292, evidence: 468, core: 666, gate: 828, out: 960 };
const EVIDENCE_D = 54;
const GATE_D = 34;
const ZONE = { x: 40, w: 560 };

interface Placed extends Part {
  x: number;
  y: number;
  w: number;
  d: number;
  tone: Tone;
  order: number;
}

function place(all: Stage[]): Placed[] {
  const [app, signals, evidence, core, gate, out] = all;
  const four = (s: Stage, y: number) => s.parts.map((p, i) => ({ ...p, x: X0 + i * PITCH, y, w: SIZE, d: SIZE, tone: s.tone }));
  const three = (s: Stage, y: number) => s.parts.map((p, i) => ({ ...p, x: LANES[i] - SIZE / 2, y, w: SIZE, d: SIZE, tone: s.tone }));
  const bar = (s: Stage, y: number, d: number) => s.parts.map((p) => ({ ...p, x: 92, y, w: 456, d, tone: s.tone }));
  return [
    ...four(app, ROW.app),
    ...three(signals, ROW.signals),
    ...bar(evidence, ROW.evidence, EVIDENCE_D),
    ...four(core, ROW.core),
    ...bar(gate, ROW.gate, GATE_D),
    ...three(out, ROW.out),
  ].map((p, order) => ({ ...p, order }));
}

// ── frame ──
const VIEW = { x: -16, y: -562, w: 1540, h: 898 };
const pctX = (x: number) => `${(((x - VIEW.x) / VIEW.w) * 100).toFixed(2)}%`;
const pctY = (y: number) => `${(((y - VIEW.y) / VIEW.h) * 100).toFixed(2)}%`;

const GREY = "#8a887f";
const PACKET = { signal: "#5a5953", evidence: "#fbff7a", action: "#7fbf8c" };

/** An arrow lying on the ground, along a lane. */
function Lane({ x, from, to }: { x: number; from: number; to: number }) {
  return (
    <g fill="none" stroke={GREY} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
      <polyline points={pts([iso(x, from), iso(x, to)])} />
      <polyline points={pts([iso(x - 6, to - 8), iso(x, to), iso(x + 6, to - 8)])} />
    </g>
  );
}

/** A small tile that travels along a lane and slips into the slot at its end. */
function Packet({ x, from, to, kind, delay }: { x: number; from: number; to: number; kind: keyof typeof PACKET; delay: number }) {
  const s = 24;
  const z = LIFT + 7;
  const a = iso(x - s / 2, from);
  const b = iso(x - s / 2, to - s + 6);
  return (
    <g
      className="packet"
      aria-hidden
      style={{
        ["--ax" as string]: `${a[0].toFixed(1)}px`,
        ["--ay" as string]: `${a[1].toFixed(1)}px`,
        ["--bx" as string]: `${b[0].toFixed(1)}px`,
        ["--by" as string]: `${b[1].toFixed(1)}px`,
        animationDelay: `${delay}s`,
      }}
    >
      <polygon points={roundRect(0, 0, s, s, 6)} fill={INK} opacity={0.08} />
      <polygon points={roundRect(0, 0, s, s, 6, z)} fill={INK} />
      <polygon points={roundRect(0, 0, s, s, 6, z + 5)} fill={PACKET[kind]} stroke={INK} strokeWidth={1} />
      <polyline points={pts([iso(7, 8, z + 5), iso(17, 8, z + 5)])} stroke={kind === "signal" ? "#fff" : INK} strokeWidth={1.3} />
      <polyline points={pts([iso(7, 14, z + 5), iso(13, 14, z + 5)])} stroke={kind === "signal" ? "#fff" : INK} strokeWidth={1.3} />
    </g>
  );
}

function Pill({ x, y, w, children }: { x: number; y: number; w: number; children: string }) {
  return (
    <g>
      <polygon points={roundRect(x, y, w, 22, 5)} fill="#f4f7a4" />
      <text transform={flatX(x + w / 2, y + 7)} fontFamily={DISPLAY} fontSize={13} fontWeight={500} fill={INK} textAnchor="middle">
        {children}
      </text>
    </g>
  );
}

function Title({ x, y, children, note }: { x: number; y: number; children: string; note?: string }) {
  return (
    <text transform={flatX(x, y)} fontFamily={DISPLAY} fontSize={21} fontWeight={600} letterSpacing="-0.02em" fill={INK}>
      {children}
      {note && (
        <tspan dx={9} fontSize={14.5} fontWeight={400} letterSpacing="0" fill="#6b6b66">
          {note}
        </tspan>
      )}
    </text>
  );
}

function Map({ all }: { all: Stage[] }) {
  const parts = place(all);
  const [active, setActive] = useState<string | null>(null);
  const tip = parts.find((p) => p.id === active);
  const tipAt = tip && iso(tip.x + (tip.w > 100 ? tip.w / 2 : 4), tip.y + tip.d - 4, LIFT + H + 6);

  // draw far to near: rows by falling y, then along x
  const device = (p: Placed) => {
    const on = active === p.id;
    const bar = p.w > 100;
    const single = p.d < 40;
    return (
      <g
        key={p.id}
        className="part"
        role="button"
        tabIndex={0}
        aria-label={`${p.name}, ${p.sub}. ${p.text}`}
        data-on={on || undefined}
        style={{ ["--i" as string]: p.order }}
        onMouseEnter={() => setActive(p.id)}
        onMouseLeave={() => setActive(null)}
        onFocus={() => setActive(p.id)}
        onBlur={() => setActive(null)}
        onClick={() => setActive(p.id)}
      >
        <polygon className="shade" points={roundRect(p.x, p.y, p.w, p.d, 13)} fill={INK} opacity={0.09} />
        <g className="body">
          <Slab
            x={p.x}
            y={p.y}
            w={p.w}
            d={p.d}
            h={H}
            z={LIFT}
            r={single ? 11 : 13}
            tone={p.tone}
            slots={bar ? LANES.map((l) => l - p.x - p.w / 2) : [0]}
            rightSlot={!bar}
            pad={!bar}
            bold={on}
            led={p.tone === "mark" ? p.order - 8 : undefined}
          />
          {!bar && (
            <FlatIcon name={p.icon} x={p.x + p.w / 2} y={p.y + p.d / 2} z={LIFT + H} size={30} color={p.tone === "mark" ? INK : "#77756d"} width={p.tone === "mark" ? 2 : 1.7} />
          )}
          {bar && (
            <>
              <FlatIcon name={p.icon} x={p.x + 34} y={p.y + p.d / 2} z={LIFT + H} size={single ? 17 : 24} color={INK} />
              <text transform={flatX(p.x + 56, p.y + p.d / 2 - (single ? 5 : 7), LIFT + H)} fontFamily={DISPLAY} fontSize={single ? 16 : 21} fontWeight={600} letterSpacing="-0.02em" fill={INK}>
                {p.name}
                <tspan dx={10} fontFamily={MONO} fontSize={single ? 12 : 14} fontWeight={400} letterSpacing="0" fill="#6b6b66">
                  {p.sub}
                </tspan>
              </text>
            </>
          )}
        </g>
        {!bar && (
          <g className="tag">
            <text transform={flatX(p.y === ROW.signals || p.y === ROW.out ? p.x + SIZE / 2 + 12 : p.x + 2, p.y - 22)} fontFamily={DISPLAY} fontSize={16.5} fontWeight={500} letterSpacing="-0.01em" fill={INK}>
              {p.name}
            </text>
            <text transform={flatX(p.y === ROW.signals || p.y === ROW.out ? p.x + SIZE / 2 + 12 : p.x + 2, p.y - 37)} fontFamily={MONO} fontSize={11.5} fill="#77756d">
              {p.sub}
            </text>
          </g>
        )}
      </g>
    );
  };
  const row = (y: number) => parts.filter((p) => p.y === y).map(device);

  const grid: Pt[][] = [];
  for (let x = 32; x < LX; x += 32) grid.push([iso(x, 0), iso(x, LY)]);
  for (let y = 32; y < LY; y += 32) grid.push([iso(0, y), iso(LX, y)]);

  const zone = (y0: number, y1: number, fill: string) => (
    <polygon points={roundRect(ZONE.x, y0, ZONE.w, y1 - y0, 10)} fill={fill} stroke={GREY} strokeWidth={1.2} strokeDasharray="6 5" />
  );
  const coreMid = ROW.core + SIZE / 2;
  const exit = iso(LX, coreMid); // where the core's close-up is wired off the plane

  return (
    <div className="isomap relative" onKeyDown={(e) => e.key === "Escape" && setActive(null)}>
      <svg
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        className="block h-auto w-full select-none overflow-visible"
        role="group"
        aria-label={`System map, in the order data moves: ${all.map((s) => s.name).join(", ")}.`}
      >
        <defs>
          <radialGradient id="gridfade" cx="50%" cy="50%" r="55%">
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.12" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.75" />
          </radialGradient>
          <mask id="gridmask" maskUnits="userSpaceOnUse" x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h}>
            <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill="url(#gridfade)" />
          </mask>
        </defs>

        {/* ground */}
        <polygon points={roundRect(0, 0, LX, LY, 14)} fill="#fafaf8" />
        <g mask="url(#gridmask)" stroke="#d5d5ce" strokeWidth={0.8}>
          {grid.map((l, i) => (
            <polyline key={i} points={pts(l)} />
          ))}
        </g>
        <polygon points={roundRect(0, 0, LX, LY, 14)} fill="none" stroke="#a7a7a0" strokeWidth={1.1} />

        {zone(48, 206, "none")}
        {zone(614, 774, "rgba(251,255,122,0.2)")}

        {/* the model APIs are the one thing that is not on the plane */}
        <g fill="none" stroke={GREY} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
          <polyline points={pts([iso(ZONE.x, coreMid), iso(-74, coreMid)])} />
          <polyline points={pts([iso(-66, coreMid - 6), iso(-74, coreMid), iso(-66, coreMid + 6)])} />
        </g>
        <polygon points={roundRect(-10, coreMid - 10, 20, 20, 5)} fill={INK} />
        <polyline points={pts([iso(-3, coreMid - 5), iso(-3, coreMid + 5)])} stroke="#fff" strokeWidth={1.3} />
        <polyline points={pts([iso(3, coreMid - 5), iso(3, coreMid + 5)])} stroke="#fff" strokeWidth={1.3} />
        <text transform={flatY(-112, coreMid)} fontFamily={DISPLAY} fontSize={21} fontWeight={600} letterSpacing="-0.02em" fill={INK} textAnchor="middle">
          Model APIs
        </text>
        <text transform={flatY(-93, coreMid)} fontFamily={MONO} fontSize={11.5} fill="#77756d" textAnchor="middle">
          LLM · Clef
        </text>

        {/* titles on the ground */}
        <Title x={ZONE.x} y={20} note="the app that breaks">
          MiniRide
        </Title>
        <Title x={528} y={ROW.signals + 30}>
          Signals
        </Title>
        <Title x={ZONE.x} y={586}>
          DebugAssist
        </Title>
        <Title x={528} y={ROW.out + 30}>
          Outcomes
        </Title>
        <Pill x={334} y={428} w={112}>
          read-only tools
        </Pill>
        <Pill x={329} y={798} w={122}>
          dry run by default
        </Pill>

        {/* lanes and rows, far to near */}
        {row(ROW.out)}
        {LANES.map((x, i) => (
          <g key={x}>
            <Lane x={x} from={ROW.gate + GATE_D + 6} to={ROW.out - 10} />
            <Packet x={x} from={ROW.gate + GATE_D} to={ROW.out} kind="action" delay={7.6 + i * 0.35} />
          </g>
        ))}
        {row(ROW.gate)}
        {LANES.map((x, i) => (
          <g key={x}>
            <Lane x={x} from={780} to={ROW.gate - 8} />
            <Packet x={x} from={ROW.core + SIZE} to={ROW.gate} kind="action" delay={6.4 + i * 0.35} />
          </g>
        ))}
        {row(ROW.core)}
        {LANES.map((x, i) => (
          <g key={x}>
            <Lane x={x} from={ROW.evidence + EVIDENCE_D + 6} to={609} />
            <Packet x={x} from={ROW.evidence + EVIDENCE_D} to={ROW.core - 4} kind="evidence" delay={3.2 + i * 0.35} />
          </g>
        ))}
        {row(ROW.evidence)}
        {LANES.map((x, i) => (
          <g key={x}>
            <Lane x={x} from={ROW.signals + SIZE + 6} to={ROW.evidence - 8} />
            <Packet x={x} from={ROW.signals + SIZE} to={ROW.evidence} kind="signal" delay={1.6 + i * 0.35} />
          </g>
        ))}
        {row(ROW.signals)}
        {LANES.map((x, i) => (
          <g key={x}>
            <Lane x={x} from={212} to={ROW.signals - 10} />
            <Packet x={x} from={ROW.app + SIZE} to={ROW.signals} kind="signal" delay={i * 0.35} />
          </g>
        ))}
        {row(ROW.app)}

        {/* the close-up of the core below is wired to this point (CoreStack draws the wire) */}
        <circle cx={exit[0].toFixed(1)} cy={exit[1].toFixed(1)} r={8} fill="#fbff7a" />
        <circle cx={exit[0].toFixed(1)} cy={exit[1].toFixed(1)} r={3.6} fill={INK} data-core-exit />
      </svg>

      {/* what travels on the lanes, in the free corner */}
      <div className="absolute bottom-[1%] left-0 text-[13px] text-t3">
        <ul className="space-y-1.5">
          {(
            [
              ["signal", "a signal"],
              ["evidence", "evidence"],
              ["action", "an approved write"],
            ] as const
          ).map(([k, t]) => (
            <li key={k} className="flex items-center gap-2.5">
              <svg viewBox="-1 -10 32 20" className="h-3 w-5" aria-hidden>
                <polygon points={roundRect(0, 0, 17, 17, 4)} fill={PACKET[k]} stroke={INK} strokeWidth={1.4} />
              </svg>
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-t2">Point at a part to see what it does.</p>
      </div>

      {tip && tipAt && (
        <div aria-hidden key={tip.id} className="tip pointer-events-none absolute z-20" style={{ left: pctX(tipAt[0]), top: pctY(tipAt[1]) }}>
          <span className="absolute bottom-0 left-0 h-[30px] w-px bg-t1" />
          <span className="absolute -bottom-[4px] -left-[4px] h-[9px] w-[9px] rounded-full border-2 border-white bg-t1" />
          <div className="absolute bottom-[30px] left-0 w-[290px] -translate-x-1/2 bg-code px-4 py-3 text-[#f3f1ea] shadow-[0_24px_40px_-20px_rgba(40,38,30,0.6)]">
            <div className="text-[14px] font-medium">{tip.name}</div>
            <p className="mt-1 text-[13.5px] leading-[1.5] text-[#cfcdc4]">{tip.text}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The same system as a list, for screens where the map's labels would be too small to read. */
function StageList({ all }: { all: Stage[] }) {
  return (
    <ol className="relative">
      <span aria-hidden className="absolute bottom-10 left-[31px] top-8 border-l border-dashed border-line-strong/40" />
      {all.map((s) => (
        <li key={s.name} className="fx relative pb-10 last:pb-0">
          <div className="flex items-center gap-4">
            <span className="w-[64px] shrink-0 bg-surface py-1">
              <svg viewBox="-3 -68 146 120" className="block w-full" aria-hidden>
                <polygon points={roundRect(0, 0, 80, 80, 13)} fill={INK} opacity={0.09} />
                <Slab x={0} y={0} w={80} d={80} h={22} z={4} tone={s.tone} />
                <FlatIcon name={s.name === "MiniRide" ? "phone" : s.parts[0].icon} x={40} y={40} z={26} size={32} color={INK} width={2} />
              </svg>
            </span>
            <div>
              <h3 className="font-display text-[21px] font-medium tracking-[-0.02em] text-t1">{s.name}</h3>
              <p className="text-[14.5px] text-t3">{s.text}</p>
            </div>
          </div>
          <dl className="mt-4 grid gap-x-8 gap-y-4 pl-[80px] sm:grid-cols-2">
            {s.parts.map((p) => (
              <div key={p.id}>
                <dt className="text-[14.5px] font-medium text-t1">
                  {p.name === s.name ? p.sub : p.name}
                  {p.name !== s.name && <span className="font-normal text-t3"> · {p.sub}</span>}
                </dt>
                <dd className="mt-0.5 text-[14px] leading-[1.55] text-t3">{p.text}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}

export function SystemMap({ servers, tools, templates }: { servers: number; tools: number; templates: number }) {
  const all = stages(servers, tools, templates);
  return (
    <>
      {/* wider than the text column where the window allows it */}
      <div className="hidden lg:mx-[calc((100%-min(1360px,100vw-48px))/2)] lg:block">
        <Map all={all} />
      </div>
      <div className="mt-10 lg:hidden">
        <StageList all={all} />
      </div>
    </>
  );
}

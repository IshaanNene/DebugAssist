"use client";

import { useState } from "react";
import { DISPLAY, FlatIcon, INK, MONO, Slab, flatX, iso, pts, roundRect, type IconName, type Pt, type Tone } from "./iso";

// Bring your own parts: six modules on one board. Choosing an option swaps the module and rewrites the settings
// next to it. Every option here works in the repo today; the settings are the ones the code reads:
//   .env    core/settings.py · shell   core/ablation.py, core/tracing.py, mcp_servers/* (read from the environment only)

type Where = ".env" | "shell" | "configs/deciders.yaml";
interface Option {
  name: string;
  icon: IconName;
  note: string;
  lines: [Where, string][];
  tone?: Tone;
}
interface Slot {
  name: string;
  options: Option[];
}

const SLOTS: Slot[] = [
  {
    name: "LLM",
    options: [
      {
        name: "OpenRouter",
        icon: "brain",
        note: "Pick a model from OpenRouter's catalog that supports tool calls. The results on this page used gpt-6-luna.",
        lines: [
          [".env", "LLM_PROVIDER=openrouter"],
          [".env", "LLM_MODEL=openai/gpt-6-luna"],
          [".env", "OPEN_ROUTER_API_KEY="],
        ],
      },
      {
        name: "GroqCloud",
        icon: "brain",
        note: "Runs gpt-oss-120b on the free plan. Slower, because the plan limits tokens per minute.",
        lines: [
          [".env", "LLM_PROVIDER=groq"],
          [".env", "LLM_MODEL=openai/gpt-oss-120b"],
          [".env", "GROQ_CLOUD_API="],
        ],
      },
      {
        name: "Gemini",
        icon: "brain",
        note: "Works with Google's API directly. Checked live with small calls; no full run yet. The free tier allows about five requests a minute.",
        lines: [
          [".env", "LLM_PROVIDER=gemini"],
          [".env", "LLM_MODEL=gemini-4-hydrogen"],
          [".env", "GEMINI_API_KEY="],
        ],
      },
    ],
  },
  {
    name: "Decider",
    options: [
      {
        name: "Clef",
        icon: "split",
        note: "Cloudflare's decision models on Workers AI. If a call fails, your LLM answers it instead, which is what happened throughout our evaluation.",
        lines: [
          [".env", "CLOUDFLARE_ACCOUNT_ID="],
          [".env", "CLOUDFLARE_API_KEY="],
        ],
      },
      {
        name: "Your LLM",
        icon: "brain",
        note: "No Clef and no Cloudflare account: the LLM you picked answers every decision.",
        lines: [["shell", "export DA_DECIDER=llm"]],
      },
      {
        name: "Rules",
        icon: "sort",
        note: "Fixed answers for the decisions you list, with no model call. Here priority and test tier are fixed, and Clef keeps the rest.",
        lines: [
          [".env", "CLOUDFLARE_ACCOUNT_ID="],
          [".env", "CLOUDFLARE_API_KEY="],
          ["configs/deciders.yaml", "templates: {D01: rules, D14: rules}"],
          ["configs/deciders.yaml", "rules:"],
          ["configs/deciders.yaml", "  D01: {priority: 2}"],
          ["configs/deciders.yaml", "  D14: {tier: unit}"],
        ],
      },
    ],
  },
  {
    name: "Repository",
    options: [
      {
        name: "MiniRide",
        icon: "car",
        note: "Our demo app, with bugs ready to trigger. Its backend is a private repository, so running it needs access from us.",
        lines: [],
      },
      {
        name: "Your repo",
        icon: "repo",
        note: "Install the GitHub App, add .DebugAssist/pipeline.yaml and label an issue. Tested against a mock; it has not run on a live repository yet.",
        lines: [
          [".env", "GITHUB_APP_ID="],
          [".env", "GITHUB_APP_PRIVATE_KEY_PATH="],
        ],
      },
    ],
  },
  {
    name: "Telemetry",
    options: [
      {
        name: "Bundled",
        icon: "wave",
        note: "make up starts Loki, Jaeger and Prometheus in Docker next to the demo app. Nothing to set.",
        lines: [],
      },
      {
        name: "Your own",
        icon: "wave",
        note: "Point the evidence tools at a Loki, Jaeger and Prometheus you already run.",
        lines: [
          ["shell", "export LOKI_URL=http://loki:3100"],
          ["shell", "export JAEGER_URL=http://jaeger:16686"],
          ["shell", "export PROMETHEUS_URL=http://prometheus:9090"],
        ],
      },
    ],
  },
  {
    name: "Tickets and chat",
    options: [
      {
        name: "Local inbox",
        icon: "inbox",
        note: "No accounts needed. Tickets and messages are kept on your machine.",
        lines: [
          [".env", "DA_MODE_JIRA=mock"],
          [".env", "DA_MODE_CHAT=mock"],
        ],
      },
      {
        name: "Jira, Discord",
        icon: "ticket",
        note: "Tickets go to Jira Cloud and messages to a Discord channel. Either works without the other.",
        lines: [
          [".env", "JIRA_BASE_URL="],
          [".env", "JIRA_EMAIL="],
          [".env", "JIRA_API_KEY="],
          [".env", "DISCORD_WEBHOOK_URL="],
        ],
      },
    ],
  },
  {
    name: "Run traces",
    options: [
      {
        name: "Phoenix",
        icon: "pulse",
        note: "Every model call, tool call and decision of a run as one trace, on your machine.",
        lines: [["shell", "export DA_TRACING=phoenix"]],
      },
      {
        name: "Langfuse",
        icon: "pulse",
        note: "The same traces in Langfuse, self-hosted or cloud.",
        lines: [
          ["shell", "export DA_TRACING=langfuse"],
          ["shell", "export LANGFUSE_HOST="],
          ["shell", "export LANGFUSE_PUBLIC_KEY="],
          ["shell", "export LANGFUSE_SECRET_KEY="],
        ],
      },
      { name: "Off", icon: "off", tone: "paper", note: "No tracing. Runs still keep their own record on disk.", lines: [["shell", "export DA_TRACING=0"]] },
    ],
  },
];

const FILES: { where: Where; title: string }[] = [
  { where: ".env", title: ".env" },
  { where: "shell", title: "In your shell" },
  { where: "configs/deciders.yaml", title: "configs/deciders.yaml" },
];

// ── the board ──
const M = 118; // module side
const GX = 42;
const GY = 56;
const PAD = 34;
const BX = 3 * M + 2 * GX + 2 * PAD;
const BY = 2 * M + GY + 2 * PAD + 22;
const BH = 30;
const EDGE = 40; // ground around the board
const VIEW = { x: -EDGE * 1.732 - 6, y: -BY / 2 - BH - 62, w: (BX + BY) * 0.866 + EDGE * 3.464 + 12, h: (BX + BY) / 2 + BH + EDGE + 76 };
// the LLM, decider and repository sit in the back row; the rest in front
const spot = (i: number): Pt => [PAD + (i % 3) * (M + GX), PAD + 22 + (i < 3 ? M + GY : 0)];

function Board({ picks, active, onPick }: { picks: number[]; active: number; onPick: (slot: number) => void }) {
  const grid: Pt[][] = [];
  for (let x = -EDGE + 32; x < BX + EDGE; x += 32) grid.push([iso(x, -EDGE), iso(x, BY + EDGE)]);
  for (let y = -EDGE + 32; y < BY + EDGE; y += 32) grid.push([iso(-EDGE, y), iso(BX + EDGE, y)]);
  return (
    <svg
      viewBox={`${VIEW.x.toFixed(0)} ${VIEW.y.toFixed(0)} ${VIEW.w.toFixed(0)} ${VIEW.h.toFixed(0)}`}
      className="block h-auto w-full select-none overflow-visible"
      role="img"
      aria-label={`A board with six modules plugged in: ${SLOTS.map((s, i) => `${s.name}, ${s.options[picks[i]].name}`).join("; ")}.`}
    >
      <polygon points={roundRect(-EDGE, -EDGE, BX + 2 * EDGE, BY + 2 * EDGE, 14)} fill="#fafaf8" />
      <g stroke="#d5d5ce" strokeWidth={0.8} opacity={0.45}>
        {grid.map((l, i) => (
          <polyline key={i} points={pts(l)} />
        ))}
      </g>
      <polygon points={roundRect(-EDGE, -EDGE, BX + 2 * EDGE, BY + 2 * EDGE, 14)} fill="none" stroke="#a7a7a0" strokeWidth={1.1} />
      <polygon points={roundRect(6, -8, BX + 2, BY + 2, 18)} fill={INK} opacity={0.08} />
      <Slab x={0} y={0} w={BX} d={BY} h={BH} r={18} tone="mark" pad={false} slots={[0, 1, 2].map((i) => spot(i)[0] + M / 2 - BX / 2)} />
      {SLOTS.map((s, i) => {
        const [x, y] = spot(i);
        const o = s.options[picks[i]];
        const on = i === active;
        return (
          <g key={s.name} className="cursor-pointer" onClick={() => onPick(i)}>
            {/* the socket */}
            <polygon points={roundRect(x - 5, y - 5, M + 10, M + 10, 15, BH)} fill={INK} opacity={0.92} />
            <polygon points={roundRect(x + 4, y + 4, M - 8, M - 8, 10, BH)} fill="#55544e" />
            <text transform={flatX(x - 2, y - 24, BH)} fontFamily={DISPLAY} fontSize={16.5} fontWeight={600} letterSpacing="-0.01em" fill={INK}>
              {s.name}
            </text>
            <g key={o.name} className="plug">
              <g style={{ transform: `translateY(${on ? -9 : 0}px)`, transition: "transform 0.35s var(--ease-out)" }}>
                <Slab x={x} y={y} w={M} d={M} h={22} z={BH + 3} tone={o.tone ?? "ink"} pad={false} bold={on} />
                <FlatIcon name={o.icon} x={x + M / 2} y={y + M / 2 + 14} z={BH + 25} size={32} color={INK} />
                <text transform={flatX(x + M / 2, y + 20, BH + 25)} fontFamily={DISPLAY} fontSize={15.5} fontWeight={500} letterSpacing="-0.01em" fill={INK} textAnchor="middle">
                  {o.name}
                </text>
              </g>
            </g>
          </g>
        );
      })}
      <text transform={flatX(-EDGE + 14, -EDGE + 12)} fontFamily={MONO} fontSize={12.5} fill="#77756d">
        plan, proof and policy gate stay the same
      </text>
    </svg>
  );
}

export function Bring() {
  const [picks, setPicks] = useState<number[]>(SLOTS.map(() => 0));
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);

  const pick = (slot: number, option: number) => {
    setPicks((p) => p.map((v, i) => (i === slot ? option : v)));
    setActive(slot);
    setCopied(false);
  };
  // clicking a module on the board plugs in the next option
  const next = (slot: number) => (slot === active ? pick(slot, (picks[slot] + 1) % SLOTS[slot].options.length) : setActive(slot));

  const files = FILES.map((f) => ({
    ...f,
    lines: SLOTS.flatMap((s, i) => s.options[picks[i]].lines.filter(([w]) => w === f.where).map(([, text]) => ({ text, slot: i }))),
  })).filter((f) => f.lines.length > 0);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(files.map((f) => `# ${f.title}\n${f.lines.map((l) => l.text).join("\n")}`).join("\n\n"));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="lg:mx-[calc((100%-min(1360px,100vw-48px))/2)]">
      <div className="grid gap-10 lg:grid-cols-[1.45fr_1fr] lg:gap-14">
        <div className="isomap lg:sticky lg:top-20 lg:self-start">
          <Board picks={picks} active={active} onPick={next} />
        </div>
        <div>
          {SLOTS.map((s, i) => {
            const on = i === active;
            return (
              <fieldset key={s.name} className="border-b border-line py-3 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <legend className={`float-left w-full sm:w-[128px] text-[14.5px] transition-colors ${on ? "font-medium text-t1" : "text-t3"}`}>{s.name}</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {s.options.map((o, k) => {
                      const sel = picks[i] === k;
                      return (
                        <label
                          key={o.name}
                          className={`inline-flex h-9 cursor-pointer items-center border px-3 text-[14px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-t1 ${
                            sel ? "border-t1 bg-mark text-t1" : "border-line text-t2 hover:border-line-strong"
                          }`}
                        >
                          <input type="radio" name={`slot-${i}`} className="sr-only" checked={sel} onChange={() => pick(i, k)} onClick={() => setActive(i)} />
                          {o.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!on}>
                  <p className="overflow-hidden text-[14px] leading-[1.55] text-t3">
                    <span className="block pt-2.5">{s.options[picks[i]].note}</span>
                  </p>
                </div>
              </fieldset>
            );
          })}
        <div className="mt-6 bg-code text-[#f3f1ea]">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3">
            <span className="text-[14px] text-[#cfcdc4]">Settings for this setup</span>
            <button onClick={copy} className="h-8 border border-white/25 px-3 text-[13.5px] transition-colors hover:border-white/60">
              <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <div className="grid gap-y-5 px-5 py-4">
            {files.map((f) => (
              <div key={f.where} className="min-w-0">
                <div className="mb-1 text-[13.5px] text-[#a9a79e]">{f.title}</div>
                <pre className="overflow-x-auto font-mono text-[13px] leading-[1.65]">
                  {f.lines.map((l) => (
                    <div key={l.text} className={`transition-colors duration-300 ${l.slot === active ? "text-mark" : "text-[#dedcd3]"}`}>
                      {l.text}
                    </div>
                  ))}
                </pre>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

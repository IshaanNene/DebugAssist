"use client";

import { useState } from "react";

// A month's bill as a receipt. The per-run averages come from the evaluation reports; only the run count is yours.

const STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500];
const usd = (n: number) => `$${n.toFixed(2)}`;

export function Receipt({ agents, decisions }: { agents: number; decisions: number }) {
  const [i, setI] = useState(3);
  const runs = STEPS[i];
  const rows: [string, string, string][] = [
    ["DebugAssist", "MIT license", usd(0)],
    ["Agents", `${runs.toLocaleString("en-US")} × $${agents.toFixed(4)}`, usd(runs * agents)],
    ["Decisions", `${runs.toLocaleString("en-US")} × $${decisions.toFixed(4)}`, usd(runs * decisions)],
  ];
  return (
    <div className="fx mx-auto w-full max-w-[440px]" style={{ ["--i" as string]: 2 }}>
      <div className="receipt bg-white px-6 pb-10 pt-7 sm:px-8">
        <label htmlFor="runs" className="flex items-baseline justify-between gap-4 text-[15px] text-t2">
          Bugs investigated a month
          <span className="font-display text-[26px] font-medium tabular-nums tracking-[-0.02em] text-t1">{runs.toLocaleString("en-US")}</span>
        </label>
        <input
          id="runs"
          type="range"
          min={0}
          max={STEPS.length - 1}
          step={1}
          value={i}
          onChange={(e) => setI(Number(e.target.value))}
          aria-valuetext={`${runs} runs a month`}
          className="mt-3 h-6 w-full cursor-pointer accent-[#222220]"
        />
        <dl className="mt-5 border-t border-dashed border-line-dash pt-2">
          {rows.map(([name, how, cost]) => (
            <div key={name} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt>
                <span className="block text-[15px] text-t1">{name}</span>
                <span className="block text-[13.5px] tabular-nums text-t3">{how}</span>
              </dt>
              <dd className="text-[15px] tabular-nums text-t1">{cost}</dd>
            </div>
          ))}
          <div className="mt-2 flex items-end justify-between gap-4 border-t border-dashed border-line-dash pt-5">
            <dt className="text-[15px] text-t2">About, a month</dt>
            <dd className="font-display text-[46px] font-medium leading-none tabular-nums tracking-[-0.04em] text-t1" aria-live="polite">
              {usd(runs * (agents + decisions))}
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-[13.5px] leading-[1.55] text-t3">
          Paid to your model provider, not to us. An estimate from our average run on small demo services; a larger
          codebase will likely cost more. The machine it runs on is extra.
        </p>
      </div>
    </div>
  );
}

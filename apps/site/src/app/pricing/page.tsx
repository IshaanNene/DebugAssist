import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BASE, SiteFooter, SiteHeader } from "@/components/Chrome";
import { Motion, Shortcuts } from "@/components/client";
import { Receipt } from "@/components/Receipt";
import { GH, H2, Lead, Mark, doc } from "@/components/ui";
import { budgets, results } from "@/lib/data";

export const metadata: Metadata = {
  title: "Pricing — DebugAssist",
  description: "DebugAssist is free and open source. You pay your model provider for each run; here is what our runs cost.",
};

const COL = "mx-auto w-full max-w-[1200px] px-4 sm:px-8";
const LINK = "text-t1 underline decoration-line-dash underline-offset-4 hover:decoration-current";
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function Pricing() {
  const { costs: c, model, report: date } = results();
  const cap = budgets();
  const report = doc(`evals/reports/${date}/report.md`);
  const usd = (n: number) => `$${n.toFixed(3)}`;

  const spread: [string, string][] = [
    ["cheapest run", usd(c.min)],
    ["median run", usd(c.median)],
    ["9 in 10 cost this or less", usd(c.p90)],
    ["most expensive run", usd(c.max)],
  ];

  const ways: { name: string; price: string; unit: string; text: string; points: string[]; cta: [string, string] }[] = [
    {
      name: "Demo",
      price: "$0",
      unit: "no keys, no accounts",
      text: "The whole pipeline on the bundled app, with a scripted model and mocked integrations.",
      points: ["Shows every step", "Doesn't investigate new bugs"],
      cta: ["Run the demo", `${BASE}/#start`],
    },
    {
      name: "Free model plan",
      price: "$0",
      unit: "within GroqCloud's limits",
      text: "A real model, gpt-oss-120b, on GroqCloud's free plan. You need a GroqCloud key.",
      points: ["About one large model call a minute", "Not what our results were measured on"],
      cta: ["See the settings", `${BASE}/#bring`],
    },
    {
      name: "Pay per use",
      price: usd(c.mean),
      unit: "average per run, paid to OpenRouter",
      text: `The setup behind our results: ${model} through OpenRouter. You need an OpenRouter key with credit.`,
      points: ["No per-minute wait", "Any tool-calling model in the catalog"],
      cta: ["See the results", `${BASE}/#results`],
    },
  ];

  const faq: [string, ReactNode][] = [
    ["Is there a hosted version or a paid plan?", "No. You run DebugAssist yourself, and every feature is in the open-source repository."],
    [
      "What do I need besides a model?",
      "A machine with Docker. GitHub, Jira, Discord and Cloudflare are optional, and each bills you under its own plan if you use it.",
    ],
    [
      "What does Clef cost?",
      "We don't have a measured figure. Clef never answered in our evaluation, so your LLM made every decision and the decision line on the receipt is LLM spend. With Clef working, Cloudflare bills those calls instead.",
    ],
    [
      "Do I pay for runs that don't end in a fix?",
      `Yes, the provider charges for the tokens either way. Across our code bugs, total spend came to ${usd(c.perFix)} for each fix that passed validation, failed runs included.`,
    ],
  ];

  return (
    <>
      <Motion />
      <Shortcuts map={{ g: GH }} />
      <SiteHeader current="/pricing/" />
      <main>
        <section className={`${COL} grid items-center gap-14 pt-16 md:pt-24 lg:grid-cols-[1.15fr_1fr]`}>
          <div>
            <h1 className="fx font-display text-[44px] font-medium leading-[1] tracking-[-0.035em] text-t1 sm:text-[64px] lg:text-[60px]">
              DebugAssist is free. <Mark>The model isn&apos;t.</Mark>
            </h1>
            <Lead className="mt-6 max-w-[46ch] text-[17px]">
              It&apos;s open source and runs on your machine. The only thing metered is the LLM, and you pay the
              provider directly. Our median run cost {usd(c.median)}.
            </Lead>
            <div className="fx mt-8 flex flex-wrap gap-2.5" style={{ ["--i" as string]: 2 }}>
              <a href={`${BASE}/#start`} className="inline-flex h-11 items-center border border-t1 bg-t1 px-5 text-[15px] text-surface transition-colors hover:bg-t2">
                Get started
              </a>
              <a href={doc("LICENSE")} className="inline-flex h-11 items-center border border-line px-5 text-[15px] text-t1 transition-colors hover:border-line-strong">
                Read the license
              </a>
            </div>
          </div>
          <Receipt agents={c.meanAgents} decisions={c.meanDecisions} />
        </section>

        <section className={`${COL} pt-[120px]`}>
          <H2>Three ways to run it</H2>
          <div className="fx mt-12 grid gap-px border border-line bg-line lg:grid-cols-3">
            {ways.map((w) => (
              <div key={w.name} className="flex flex-col bg-surface p-7 sm:p-8">
                <h3 className="font-display text-[22px] font-medium tracking-[-0.02em] text-t1">{w.name}</h3>
                <div className="mt-6 font-display text-[52px] font-medium leading-none tracking-[-0.04em] text-t1">{w.price}</div>
                <div className="mt-2 text-[14.5px] text-t3">{w.unit}</div>
                <p className="mt-6 text-[15.5px] leading-[1.6] text-t2">{w.text}</p>
                <ul className="mb-8 mt-5 space-y-2 text-[15px] text-t3">
                  {w.points.map((p) => (
                    <li key={p} className="flex gap-3">
                      <span aria-hidden className="mt-[0.6em] h-[5px] w-[5px] shrink-0 bg-t1" />
                      {p}
                    </li>
                  ))}
                </ul>
                <a href={w.cta[1]} className={`mt-auto self-start text-[15px] ${LINK}`}>
                  {w.cta[0]}
                </a>
              </div>
            ))}
          </div>
        </section>

        <section className={`${COL} grid gap-12 pt-[120px] lg:grid-cols-[1fr_1.15fr] lg:gap-20`}>
          <div>
            <H2>What our runs cost</H2>
            <Lead className="mt-5">
              The latest runs of each of our {c.bugs} evaluated catalog bugs, {c.runs} in all, with {model} between {day(c.from)} and {day(c.to)}. Agents and
              decisions are both included.{" "}
              <a className={LINK} href={report}>
                Read the report
              </a>
            </Lead>
          </div>
          <dl className="border-t border-line">
            {spread.map(([label, value], i) => (
              <div key={label} className="fx flex items-baseline justify-between gap-6 border-b border-line py-4" style={{ ["--i" as string]: i }}>
                <dt className="text-[16px] text-t3">{label}</dt>
                <dd className="font-display text-[30px] font-medium tabular-nums tracking-[-0.03em] text-t1">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={`${COL} grid gap-12 pt-[120px] lg:grid-cols-[1fr_1.15fr] lg:gap-20`}>
          <H2>
            A run can&apos;t <Mark>run away.</Mark>
          </H2>
          <div className="fx space-y-5 text-[17px] leading-[1.65] text-t2">
            <p>
              Each run has a budget of ${cap.run} by default. Once it&apos;s spent, no further agent step starts, and each
              agent&apos;s own limit shrinks to what is left.
            </p>
            <p>
              A repository can set a lower budget in its <code className="font-mono text-[0.9em]">pipeline.yaml</code>, and nothing goes past $
              {cap.hardCap} unless you raise the global cap yourself.{" "}
              <a className={LINK} href={doc("docs/github-app.md")}>
                How to set it
              </a>
            </p>
          </div>
        </section>

        <section className={`${COL} grid gap-10 pt-[120px] md:grid-cols-[1fr_1.7fr]`}>
          <H2>Billing questions</H2>
          <div className="border-t border-dashed border-line-dash">
            {faq.map(([q, a], i) => (
              <details key={q} className="fx group border-b border-dashed border-line-dash" style={{ ["--i" as string]: i }}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[17px] font-medium text-t1 transition-colors hover:text-t2">
                  {q}
                  <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center border border-line text-t3 transition-transform duration-300 group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="max-w-[64ch] pb-5 text-[15.5px] leading-[1.65] text-t3">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter report={report} />
    </>
  );
}

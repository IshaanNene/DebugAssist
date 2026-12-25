import { FlatIcon, INK, Slab, roundRect, type IconName, type Tone } from "./iso";

// The principle: three actors and what each one may do. Same colours as the pipeline below.

const ACTORS: { name: string; does: string; text: string; tone: Tone; icon: IconName; swap?: string }[] = [
  {
    name: "Code",
    does: "runs the plan",
    text: "The same steps in the same order, every run. Only code writes anything outside the sandbox: the pull request, the ticket, the flag.",
    tone: "code",
    icon: "list",
  },
  {
    name: "A decider",
    does: "makes the calls",
    text: "Is this a duplicate? Is the fix ready to ship? Each answer is a probability, and a policy file turns it into an action.",
    tone: "clef",
    icon: "split",
    swap: "Clef, your LLM, or rules",
  },
  {
    name: "Agents",
    does: "do the thinking",
    text: "They read the evidence, explain the defect, and write the test and the fix. They never choose the next step.",
    tone: "llm",
    icon: "prompt",
    swap: "OpenRouter, GroqCloud or Gemini",
  },
];

export function Actors() {
  return (
    <ol className="relative">
      {/* one line through the three: code hands work out and takes it back */}
      <span aria-hidden className="absolute bottom-20 left-[46px] top-16 border-l border-dashed border-line-strong/40 sm:left-[56px]" />
      {ACTORS.map((a, i) => (
        <li key={a.name} className="group fx relative flex gap-5 pb-10 last:pb-0 sm:gap-8" style={{ ["--i" as string]: i }}>
          <span className="w-[92px] shrink-0 self-start bg-surface group-last:self-stretch pb-2 sm:w-[112px]">
            <svg viewBox="-2 -72 143 126" className="block w-full" aria-hidden>
              <polygon points={roundRect(0, 0, 80, 80, 13)} fill={INK} opacity={0.09} />
              <Slab x={0} y={0} w={80} d={80} h={24} z={6} tone={a.tone} />
              <FlatIcon name={a.icon} x={40} y={40} z={30} size={31} color={INK} width={1.9} />
            </svg>
          </span>
          <div className="pt-2 sm:pt-3">
            <h3 className="font-display text-[22px] font-medium leading-tight tracking-[-0.02em] text-t1 sm:text-[26px]">
              {a.name} <span className="text-t3">{a.does}</span>
            </h3>
            <p className="mt-2 max-w-[48ch] text-[15.5px] leading-[1.6] text-t3">{a.text}</p>
            {a.swap && (
              <a href="#bring" className="mt-2.5 inline-block text-[14.5px] text-t1 underline decoration-line-dash underline-offset-4 hover:decoration-current">
                Swappable: {a.swap}
              </a>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

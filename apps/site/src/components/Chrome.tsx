import { Button, GH, doc } from "./ui";

// The header and footer every page shares. Section links carry the home page's path, so they work from any page.

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const COL = "mx-auto w-full max-w-[1200px] px-4 sm:px-8";

const NAV: [string, string][] = [
  ["/#how", "How it works"],
  ["/#architecture", "Architecture"],
  ["/#bring", "Bring your own"],
  ["/#features", "Features"],
  ["/#results", "Results"],
  ["/pricing/", "Pricing"],
  ["/#faq", "FAQ"],
];

export function SiteHeader({ current }: { current?: string }) {
  return (
    <header className="site-header sticky top-0 z-30 border-b border-line bg-surface/80 backdrop-blur-md">
      <div className={`${COL} flex h-12 items-center justify-between`}>
        <a href={`${BASE}/`} className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-[-0.02em]">
          <span className="grid h-5 w-5 place-items-center border border-t1 bg-mark font-mono text-[10px]">D</span>
          DebugAssist
        </a>
        <nav className="hidden gap-6 text-[13px] text-t3 md:flex">
          {NAV.map(([h, t]) => (
            <a key={h} className="relative py-1 transition-colors hover:text-t1 aria-[current=page]:text-t1" href={`${BASE}${h}`} aria-current={current === h ? "page" : undefined}>
              {t}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          <a className="py-2 text-[14px] text-t2 md:hidden" href={`${BASE}/pricing/`} aria-current={current === "/pricing/" ? "page" : undefined}>
            Pricing
          </a>
          <Button href={GH} hint="G">
            GitHub
          </Button>
        </div>
      </div>
      <div aria-hidden className="progress absolute inset-x-0 -bottom-px h-[2px] bg-t1" />
    </header>
  );
}

export function SiteFooter({ report }: { report: string }) {
  return (
    <footer className="mt-[140px] overflow-hidden border-t border-line">
      <div className={`${COL} grid gap-8 py-12 text-[12.5px] sm:grid-cols-4`}>
        <div className="sm:col-span-1">
          <div className="flex items-center gap-2 font-display text-[14px] font-semibold">
            <span className="grid h-4 w-4 place-items-center border border-t1 bg-mark font-mono text-[9px]">D</span>
            DebugAssist
          </div>
          <p className="mt-2 text-t3">MIT licensed, independent open-source project.</p>
        </div>
        <FooterCol title="Project" links={[["GitHub", GH], ["Pricing", `${BASE}/pricing/`], ["README", doc("README.md")], ["Latest report", report]]} />
        <FooterCol title="Docs" links={[["Lessons learned", doc("docs/LESSONS.md")], ["Roadmap", doc("docs/ROADMAP.md")], ["MCP servers", doc("docs/mcp.md")]]} />
        <FooterCol title="Process" links={[["Architecture", doc("docs/ARCHITECTURE.md")], ["Decisions", `${GH}/tree/main/docs/adr`], ["Progress", doc("docs/PROGRESS.md")]]} />
      </div>
      <div className="border-t border-line">
        <div className={`${COL} py-4 text-[11.5px] text-t4`}>
          Not affiliated with Uber, Cloudflare, OpenAI, OpenRouter, Groq or any company named here; names indicate
          integrations only.
        </div>
      </div>
      {/* the wordmark rises out of the page edge as you reach the bottom */}
      <div aria-hidden className="h-[13vw] max-h-[190px] select-none overflow-hidden" data-scrub="1,1">
        <div className="rise">
          <div className="wordmark mx-auto w-max pt-[1vw] font-display font-semibold tracking-[-0.05em]">DebugAssist</div>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <div className="font-mono text-[10.5px] uppercase tracking-[0.05em] text-t4">{title}</div>
      <ul className="mt-2 space-y-1.5">
        {links.map(([t, h]) => (
          <li key={t}>
            <a className="text-t3 hover:text-t1" href={h}>
              {t}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

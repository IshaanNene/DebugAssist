import type { ReactNode } from "react";

// A small isometric drawing kit. Ground axes: x runs down-right (towards the viewer), y runs up-right (away from
// the viewer), z is height. Numbers are rounded before they reach the DOM so server and client render the same.

const C = 0.866;
const S = 0.5;
export type Pt = [number, number];

export const iso = (x: number, y: number, z = 0): Pt => [(x + y) * C, (x - y) * S - z];
export const pts = (p: Pt[]) => p.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");
const at = (x: number, y: number, z = 0) =>
  iso(x, y, z)
    .map((n) => n.toFixed(1))
    .join(" ");

/** Lies on a horizontal face, reading along +x (down-right). */
export const flatX = (x: number, y: number, z = 0) => `matrix(${C} ${S} ${-C} ${S} ${at(x, y, z)})`;
/** Lies on a horizontal face, reading along +y (up-right). */
export const flatY = (x: number, y: number, z = 0) => `matrix(${C} ${-S} ${C} ${S} ${at(x, y, z)})`;

export const INK = "#2f2e2a";
export const MONO = "var(--font-geist-mono), ui-monospace, monospace";
export const DISPLAY = "var(--font-geist), var(--font-inter), sans-serif";

const N = 8; // points per rounded corner; even, so each corner has a midpoint where the two faces meet

function corner(cx: number, cy: number, r: number, from: number): Pt[] {
  return Array.from({ length: N + 1 }, (_, i) => {
    const a = ((from + (90 * i) / N) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/** The four corners of a rounded rectangle on the ground: left, front, right, back (as seen on screen). */
function corners(x: number, y: number, w: number, d: number, r: number) {
  return {
    left: corner(x + r, y + r, r, 180),
    front: corner(x + w - r, y + r, r, 270),
    right: corner(x + w - r, y + d - r, r, 0),
    back: corner(x + r, y + d - r, r, 90),
  };
}

const lift = (p: Pt[], z: number) => p.map(([a, b]) => iso(a, b, z));

export function roundRect(x: number, y: number, w: number, d: number, r: number, z = 0) {
  const c = corners(x, y, w, d, r);
  return pts(lift([...c.left, ...c.front, ...c.right, ...c.back], z));
}

/** A pill-shaped slot on one of the two visible faces: `u` runs along the face, `v` is height. */
function slot(face: "left" | "right", x: number, y: number, w: number, d: number, z: number, h: number, len: number, t: number) {
  const mid = (face === "left" ? w : d) / 2;
  const r = t / 2;
  const cap = (cu: number, from: number): Pt[] =>
    Array.from({ length: 9 }, (_, i) => {
      const a = ((from + (180 * i) / 8) * Math.PI) / 180;
      return [cu + r * Math.cos(a), z + h / 2 + r * Math.sin(a)];
    });
  const ring = [...cap(mid + len / 2 - r, -90), ...cap(mid - len / 2 + r, 90)];
  return pts(ring.map(([u, v]) => (face === "left" ? iso(x + u, y, v) : iso(x + w, y + u, v))));
}

export type Tone = "ink" | "mark" | "paper" | "code" | "llm" | "clef";
const TONE: Record<Tone, { left: string; right: string; rim: string; top: string; pad: string; line: string; ring: string; hole: string }> = {
  ink: { left: "#3a3934", right: "#22211e", rim: "#e2e2dc", top: "#ffffff", pad: "#efefea", line: "#22211e", ring: "#f6f6f3", hole: "#f6f6f3" },
  mark: { left: "#eff254", right: "#d3d73a", rim: "#fbff7a", top: "#ffffff", pad: "#fdfed6", line: "#55561a", ring: "#55561a", hole: "#fffff0" },
  // who does the work: code, the LLM, the decider
  code: { left: "#cfcfc9", right: "#b3b3ab", rim: "#e5e5e1", top: "#ffffff", pad: "#efefea", line: "#55544e", ring: "#55544e", hole: "#ffffff" },
  llm: { left: "#8b7cf0", right: "#6c5cd6", rim: "#b3a9f7", top: "#ffffff", pad: "#efecfe", line: "#3d3190", ring: "#ffffff", hole: "#ffffff" },
  clef: { left: "#e0901b", right: "#b87311", rim: "#f0b45c", top: "#ffffff", pad: "#fdf1dd", line: "#6e4405", ring: "#ffffff", hole: "#ffffff" },
  paper: { left: "#f1f1ec", right: "#e2e2db", rim: "#ffffff", top: "#ffffff", pad: "#ffffff", line: "#6f6d66", ring: "#8a887f", hole: "#ffffff" },
};

export interface SlabProps {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  z?: number;
  r?: number;
  tone?: Tone;
  /** where slots sit along the left face, as offsets from its middle */
  slots?: number[];
  rightSlot?: boolean;
  pad?: boolean;
  bold?: boolean;
  led?: number;
}

/** A rounded block with a rimmed top and slots in its sides. */
export function Slab({ x, y, w, d, h, z = 0, r = 13, tone = "ink", slots = [0], rightSlot = true, pad = true, bold, led }: SlabProps) {
  const t = TONE[tone];
  const c = corners(x, y, w, d, r);
  const m = N / 2;
  const leftChain = [...c.left.slice(m), ...c.front.slice(0, m + 1)];
  const rightChain = [...c.front.slice(m), ...c.right.slice(0, m + 1)];
  const backChain = [...c.right.slice(m), ...c.back, ...c.left.slice(0, m + 1)];
  const face = (chain: Pt[]) => pts([...lift(chain, z + h), ...lift([...chain].reverse(), z)]);
  const rim = 6;
  const holeLen = 45;
  const holeT = h * 0.46;
  return (
    <g strokeLinejoin="round">
      <polygon points={face(leftChain)} fill={t.left} />
      <polygon points={face(rightChain)} fill={t.right} />
      {slots.map((o) => (
        <g key={o}>
          <polygon points={slot("left", x + o, y, w, d, z, h, holeLen, holeT)} fill="none" stroke={t.ring} strokeWidth={1.2} />
          <polygon points={slot("left", x + o, y, w, d, z, h, holeLen - 7, holeT - 5)} fill={t.hole} />
          {led !== undefined && (
            <polygon className="led" style={{ ["--i" as string]: led }} points={slot("left", x + o, y, w, d, z, h, holeLen - 7, holeT - 5)} fill={INK} />
          )}
        </g>
      ))}
      {rightSlot && (
        <>
          <polygon points={slot("right", x, y, w, d, z, h, holeLen, holeT)} fill="none" stroke={t.ring} strokeWidth={1.2} />
          <polygon points={slot("right", x, y, w, d, z, h, holeLen - 7, holeT - 5)} fill={t.hole} />
        </>
      )}
      <polygon points={roundRect(x, y, w, d, r, z + h)} fill={t.rim} />
      <polygon points={roundRect(x + rim, y + rim, w - 2 * rim, d - 2 * rim, r - 4, z + h)} fill={t.top} />
      {pad && <polygon points={roundRect(x + w * 0.23, y + d * 0.23, w * 0.54, d * 0.54, 7, z + h)} fill={t.pad} />}
      <polygon
        points={pts([...lift([...c.left.slice(m), ...c.front, ...c.right.slice(0, m + 1)], z), ...lift(backChain, z + h)])}
        fill="none"
        stroke={bold ? INK : t.line}
        strokeWidth={bold ? 2.4 : 1.1}
      />
    </g>
  );
}

export type IconName =
  | "phone" | "share" | "car" | "card" | "pulse" | "bug" | "wave" | "list" | "split" | "prompt" | "box" | "pr" | "ticket" | "flag" | "shield" | "check" | "search"
  | "inbox" | "sort" | "copy" | "target" | "flask" | "wrench" | "eye" | "brain" | "repo" | "off" | "plus";

// 24 × 24 line icons
const ICONS: Record<IconName, ReactNode> = {
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></>,
  share: <><circle cx="5" cy="12" r="2.5" /><circle cx="18.5" cy="5.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /><path d="M7.3 10.9l8.9-4.3M7.3 13.1l8.9 4.3" /></>,
  car: <><path d="M3 16.5v-4l2.2-5.2A2 2 0 0 1 7 6h10a2 2 0 0 1 1.8 1.3L21 12.5v4zM3 12.5h18" /><circle cx="7.5" cy="17" r="2" /><circle cx="16.5" cy="17" r="2" /></>,
  card: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6 15h4" /></>,
  pulse: <path d="M2.5 12h4.2l3-8 4.6 16 3-8h4.2" />,
  bug: <><path d="M7.5 10a4.5 4.5 0 0 1 9 0v5a4.5 4.5 0 0 1-9 0zM12 10v9.5M7.5 12.5h-4M20.5 12.5h-4M7.8 8L4.5 5.500M16.2 8l3.3-2.500M8 16.500l-3.5 3M16 16.500l3.5 3" /></>,
  wave: <path d="M4 14v-4M8 17V7M12 20.500v-17M16 17V7M20 14v-4" />,
  list: <><circle cx="5" cy="5.5" r="2" /><circle cx="5" cy="12" r="2" /><circle cx="5" cy="18.5" r="2" /><path d="M5 7.500v2.500M5 14v2.500M10.5 5.500h10M10.5 12h10M10.5 18.500h10" /></>,
  split: <path d="M12 21.500V13L4.5 5.500M12 13l7.5-7.500M4.5 10.500v-5h5M19.5 10.500v-5h-5" />,
  prompt: <><rect x="2.5" y="4" width="19" height="16" rx="2.5" /><path d="M6.5 9l3 3-3 3M12.5 15h5" /></>,
  box: <path d="M12 2.500l8.5 4.700v9.600L12 21.500l-8.5-4.700V7.200zM3.5 7.200L12 12l8.5-4.800M12 12v9.5" />,
  pr: <><circle cx="6" cy="5.5" r="2.5" /><circle cx="6" cy="18.5" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="M6 8v8M18 16V9a3 3 0 0 0-3-3h-3.500M14 3l-3 3 3 3" /></>,
  ticket: <><path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14.5 6v2.500M14.5 11v2M14.5 15.500V18" /></>,
  flag: <path d="M5 21.500V3.500M5 4.500c5-3 8 3 14 0v9.500c-6 3-9-3-14 0" />,
  shield: <path d="M12 2.500l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6zM8.5 12l2.5 2.5 4.5-5" />,
  check: <><circle cx="12" cy="12" r="9.5" /><path d="M7.5 12.300l3 3 6-6.5" /></>,
  inbox: <><path d="M3 13l3-8.500h12L21 13v6H3zM3 13h5l1.5 3h5L16 13h5" /></>,
  sort: <path d="M4 6h16M4 12h11M4 18h6" />,
  copy: <><rect x="8.5" y="8.5" width="12" height="12" rx="2.5" /><path d="M15.5 5.500v-2h-12v12h2" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 1.500v4M12 18.500v4M1.5 12h4M18.5 12h4" /></>,
  flask: <path d="M9 3h6M10 3v6.500L4.5 19a1.7 1.7 0 0 0 1.5 2.500h12a1.7 1.7 0 0 0 1.5-2.500L14 9.500V3M7.5 15h9" />,
  wrench: <path d="M20.5 7.500a5.5 5.5 0 0 1-7.3 5.200L6 20a2.1 2.1 0 0 1-3-3l7.3-7.200a5.5 5.5 0 0 1 6.7-7.100L13.8 6l.7 3.5 3.5.7z" />,
  eye: <><path d="M2 12c2.5-4.7 6-7 10-7s7.5 2.3 10 7c-2.5 4.7-6 7-10 7s-7.5-2.3-10-7z" /><circle cx="12" cy="12" r="3" /></>,
  brain: <><rect x="6" y="6" width="12" height="12" rx="2.5" /><path d="M10 2.500V6M14 2.500V6M10 18v3.500M14 18v3.500M2.5 10H6M2.5 14H6M18 10h3.500M18 14h3.5" /></>,
  repo: <><path d="M5 19V5a2.5 2.5 0 0 1 2.5-2.500H19v19H7.500A2.5 2.5 0 0 1 5 19zM5 19a2.5 2.5 0 0 1 2.5-2.500H19M9.5 7h5" /></>,
  off: <><circle cx="12" cy="12" r="9" /><path d="M5.7 5.700l12.6 12.6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="10.5" cy="10.5" r="7" /><path d="M15.7 15.700l5.3 5.3" /></>,
};

/** An icon lying flat on a top face, centred on (x, y, z). */
export function FlatIcon({ name, x, y, z, size, color = "#77756d", width = 1.7 }: { name: IconName; x: number; y: number; z: number; size: number; color?: string; width?: number }) {
  return (
    <g transform={flatX(x, y, z)}>
      <g
        transform={`scale(${(size / 24).toFixed(3)}) translate(-12 -12)`}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {ICONS[name]}
      </g>
    </g>
  );
}

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

export const PACKET = { signal: "#5a5953", evidence: "#fbff7a", action: "#7fbf8c" };

/** An arrow lying on the ground, along a lane. */
export function Lane({ x, from, to }: { x: number; from: number; to: number }) {
  return (
    <g fill="none" stroke="#8a887f" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
      <polyline points={pts([iso(x, from), iso(x, to)])} />
      <polyline points={pts([iso(x - 6, to - 8), iso(x, to), iso(x + 6, to - 8)])} />
    </g>
  );
}

/** A small tile that travels along a lane and slips into the slot at its end. */
export function Packet({ x, from, to, kind, delay, z = 31, period }: { x: number; from: number; to: number; kind: keyof typeof PACKET; delay: number; z?: number; period?: number }) {
  const s = 24;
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
        ...(period && { animationDuration: `${period}s` }),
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

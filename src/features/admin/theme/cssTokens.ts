import { readFileSync } from "node:fs";

/**
 * Test helpers: read the colour tokens out of globals.css, resolve `var()` chains, and compute
 * WCAG contrast. They read the real stylesheet, so the numbers reported are the shipped ones.
 */
export type TokenMap = Record<string, string>;

const CSS = readFileSync("src/app/globals.css", "utf8");

/** The text inside the braces that follow `start` (balanced). */
export function blockAfter(start: string, from = 0): { body: string; end: number } {
  const open = CSS.indexOf("{", CSS.indexOf(start, from));
  let depth = 0;
  for (let i = open; i < CSS.length; i++) {
    if (CSS[i] === "{") depth++;
    if (CSS[i] === "}" && --depth === 0) return { body: CSS.slice(open + 1, i), end: i };
  }
  throw new Error(`unbalanced block after ${start}`);
}

/** Every `--name: value;` declaration directly in a block (nested rules are ignored). */
export function declarations(body: string): TokenMap {
  const flat = body.replace(/\/\*[\s\S]*?\*\//g, "");
  const map: TokenMap = {};
  let depth = 0;
  let current = "";
  for (const char of flat) {
    if (char === "{") depth++;
    else if (char === "}") depth--;
    else if (depth === 0) current += char;
    if (depth === 0 && char === ";") {
      const match = /^\s*(--[\w-]+)\s*:\s*([\s\S]+);$/.exec(current);
      if (match) map[match[1]] = match[2].trim();
      current = "";
    }
  }
  return map;
}

/** Tailwind's own palette (the admin still uses a few of its colours), as the light theme has it. */
const TAILWIND_PALETTE: TokenMap = declarations(
  readFileSync("node_modules/tailwindcss/theme.css", "utf8").slice(
    readFileSync("node_modules/tailwindcss/theme.css", "utf8").indexOf("--color-red-50"),
  ),
);

export const LIGHT: TokenMap = {
  ...TAILWIND_PALETTE,
  ...declarations(blockAfter("@theme {").body),
  ...declarations(blockAfter("@theme inline {").body),
  ...declarations(blockAfter("\n:root {").body),
};
export const DARK: TokenMap = declarations(blockAfter(":root.dark {").body);
const SYSTEM_START = CSS.indexOf("@media (prefers-color-scheme: dark) {\n  :root[data-theme");
export const DARK_SYSTEM: TokenMap = declarations(
  blockAfter(':root[data-theme="system"] {', SYSTEM_START).body,
);
export const LIGHT_SCOPE: TokenMap = declarations(blockAfter(".admin-light {").body);

/** A variable's final value in a theme, following `var(--x)` references. */
export function resolve(name: string, theme: "light" | "dark"): string {
  const map = theme === "dark" ? { ...LIGHT, ...DARK } : LIGHT;
  let value = map[name];
  if (value === undefined) throw new Error(`no token ${name}`);
  for (let guard = 0; guard < 10; guard++) {
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    if (!ref) break;
    const next = map[ref[1]];
    if (next === undefined) throw new Error(`${name} -> missing ${ref[1]}`);
    value = next;
  }
  return value;
}

type Rgb = [number, number, number];

function oklchToRgb(l: number, c: number, hue: number): Rgb {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return linear.map((v) => {
    const clamped = Math.min(1, Math.max(0, v));
    const encoded = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return encoded * 255;
  }) as Rgb;
}

export function toRgb(value: string): Rgb {
  const v = value.trim().toLowerCase();
  if (v === "white") return [255, 255, 255];
  const hex = /^#([0-9a-f]{6})$/.exec(v);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  const ok = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(v);
  if (ok) return oklchToRgb(Number(ok[1]) / 100, Number(ok[2]), Number(ok[3]));
  throw new Error(`cannot read colour ${value}`);
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** One checked pair: what it is, the two tokens, and the WCAG minimum it must reach. */
export interface Pair {
  name: string;
  fg: string;
  bg: string;
  min: number;
  /** Themes it applies to (a hint colour is only AA-checked where it is used as text). */
  themes?: ("light" | "dark")[];
}

export const PAIRS: Pair[] = [
  { name: "Strong text on card", fg: "--color-ink-950", bg: "--color-card", min: 4.5 },
  { name: "Strong text on page", fg: "--color-ink-950", bg: "--color-ink-50", min: 4.5 },
  { name: "Body text on card", fg: "--color-ink-600", bg: "--color-card", min: 4.5 },
  { name: "Body text on page", fg: "--color-ink-600", bg: "--color-ink-50", min: 4.5 },
  { name: "Muted text on card", fg: "--color-muted-foreground", bg: "--color-card", min: 4.5 },
  { name: "Muted text on page", fg: "--color-muted-foreground", bg: "--color-ink-50", min: 4.5 },
  {
    name: "Muted text on popover",
    fg: "--color-muted-foreground",
    bg: "--color-popover",
    min: 4.5,
  },
  { name: "Text on popover", fg: "--color-ink-950", bg: "--color-popover", min: 4.5 },
  {
    name: "Hint / placeholder text on card",
    fg: "--color-ink-400",
    bg: "--color-card",
    min: 4.5,
    themes: ["dark"],
  },
  { name: "Field border on card (UI 3:1)", fg: "--color-input", bg: "--color-card", min: 3 },
  { name: "Link brand-800 on card", fg: "--color-brand-800", bg: "--color-card", min: 4.5 },
  { name: "Link brand-600 on card", fg: "--color-brand-600", bg: "--color-card", min: 4.5 },
  { name: "Link brand-800 on page", fg: "--color-brand-800", bg: "--color-ink-50", min: 4.5 },
  { name: "Accent text on accent fill", fg: "--color-brand-800", bg: "--color-brand-50", min: 4.5 },
  {
    name: "Info alert text on info fill",
    fg: "--color-brand-900",
    bg: "--color-info-bg",
    min: 4.5,
  },
  { name: "Focus ring on card (UI 3:1)", fg: "--color-ring", bg: "--color-card", min: 3 },
  { name: "Focus ring on page (UI 3:1)", fg: "--color-ring", bg: "--color-ink-50", min: 3 },
  {
    name: "Primary button label (white on primary)",
    fg: "--color-primary-foreground",
    bg: "--color-primary",
    min: 4.5,
  },
  { name: "Primary button edge on card (UI 3:1)", fg: "--ui-edge", bg: "--color-card", min: 3 },
  {
    name: "Success text on success fill",
    fg: "--color-success",
    bg: "--color-success-bg",
    min: 4.5,
  },
  {
    name: "Warning text on warning fill",
    fg: "--color-warning",
    bg: "--color-warning-bg",
    min: 4.5,
  },
  { name: "Danger text on danger fill", fg: "--color-danger", bg: "--color-danger-bg", min: 4.5 },
  { name: "Danger text on card", fg: "--color-danger", bg: "--color-card", min: 4.5 },
  { name: "Info text on info fill", fg: "--color-info", bg: "--color-info-bg", min: 4.5 },
  {
    name: "Neutral pill text",
    fg: "--color-neutral-pill-foreground",
    bg: "--color-neutral-pill",
    min: 4.5,
  },
  {
    name: "Attention card text (amber)",
    fg: "--color-amber-950",
    bg: "--color-amber-50",
    min: 4.5,
  },
  {
    name: "Attention card border on card (UI 3:1)",
    fg: "--color-amber-400",
    bg: "--color-card",
    min: 3,
    themes: ["dark"],
  },
  { name: "Discount badge: used up", fg: "--color-amber-900", bg: "--color-amber-100", min: 4.5 },
  {
    name: "Discount badge: active",
    fg: "--color-emerald-900",
    bg: "--color-emerald-100",
    min: 4.5,
  },
  { name: "Discount badge: scheduled", fg: "--color-sky-900", bg: "--color-sky-100", min: 4.5 },
  { name: "Error text (red-700) on card", fg: "--color-red-700", bg: "--color-card", min: 4.5 },
  {
    name: "Erase button label (white on destructive)",
    fg: "--color-destructive-foreground",
    bg: "--color-destructive",
    min: 4.5,
  },
  { name: "Erase button on card (UI 3:1)", fg: "--color-destructive", bg: "--color-card", min: 3 },
  { name: "Tooltip text", fg: "--color-tooltip-foreground", bg: "--color-tooltip", min: 4.5 },
  { name: "Progress bar on top bar (UI 3:1)", fg: "--color-brand-600", bg: "--color-card", min: 3 },
];

/** A pair's two colours in a theme (the edge is the primary's border: brand-400 in dark, the fill itself in light). */
export function pairColours(pair: Pair, theme: "light" | "dark"): [string, string] {
  const fg =
    pair.fg === "--ui-edge"
      ? resolve(theme === "dark" ? "--color-brand-400" : "--color-primary", theme)
      : resolve(pair.fg, theme);
  return [fg, resolve(pair.bg, theme)];
}

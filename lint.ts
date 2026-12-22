// The rules every icon file has to keep, as code.
// checkIcon returns a list of problems; an empty list means the file is fine.

export const ANIMATABLE = new Set(["transform", "opacity", "stroke-dashoffset"]);
const PAINT_VALUES = new Set(["none", "currentColor"]);
const NAMED_COLORS = /\b(black|white|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|cyan|magenta|silver|gold|navy|teal)\b/i;
const COLOR_FUNCTION = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const LOADS_SOMETHING = /url\(|@import|@font-face|\bhref\s*=|\bsrc\s*=|<image\b|<use\b|<script\b|<foreignObject\b|<iframe\b|<link\b|https?:\/\/(?!www\.w3\.org\/2000\/svg")/i;
const SCRIPTED_ANIMATION = /<(animate|animateTransform|animateMotion|set)\b/;

export type Rule = { prelude: string; declarations: [property: string, value: string][]; children: Rule[] };

/** Parses the small CSS subset the icons use: nested rules and declarations, no strings containing braces. */
export function parseCss(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let position = 0;
  const block = (): Pick<Rule, "declarations" | "children"> => {
    const declarations: Rule["declarations"] = [];
    const children: Rule[] = [];
    let start = position;
    while (position < text.length) {
      const character = text[position];
      if (character === "{") {
        const prelude = text.slice(start, position).trim();
        position++;
        children.push({ prelude, ...block() });
        start = position;
      } else if (character === ";" || character === "}") {
        const chunk = text.slice(start, position).trim();
        const colon = chunk.indexOf(":");
        if (colon > 0) declarations.push([chunk.slice(0, colon).trim().toLowerCase(), chunk.slice(colon + 1).trim()]);
        position++;
        start = position;
        if (character === "}") break;
      } else {
        position++;
      }
    }
    return { declarations, children };
  };
  return block().children;
}

/** Splits on a separator that is not inside parentheses, so `calc(1ms / var(--x, 1))` stays whole. */
export function splitOutsideParentheses(value: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of value) {
    if (character === "(") depth++;
    if (character === ")") depth--;
    if (character === separator && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

const walk = (rules: Rule[], visit: (rule: Rule, ancestors: Rule[]) => void, ancestors: Rule[] = []) => {
  for (const rule of rules) {
    visit(rule, ancestors);
    walk(rule.children, visit, [...ancestors, rule]);
  }
};

export function checkIcon(name: string, source: string): string[] {
  const problems: string[] = [];
  const fail = (message: string) => problems.push(`${name}: ${message}`);

  if (!/^<!-- [a-z-]+ \| gesture: [^|]+( \| state: [^|]+ → [^|]+)? -->\n<svg /.test(source)) fail("first line must be `<!-- name | gesture: … [| state: a → b] -->` followed by <svg");
  if (!source.startsWith(`<!-- ${name} |`)) fail("the name in the first line must match the file name");
  if (!new RegExp(`<svg [^>]*class="di di-${name}"`).test(source)) fail(`root needs class="di di-${name}"`);
  if (!/<svg [^>]*viewBox="0 0 24 24"/.test(source)) fail("root needs the 24 by 24 grid: viewBox=\"0 0 24 24\"");
  if (LOADS_SOMETHING.test(source)) fail(`loads or links something: ${source.match(LOADS_SOMETHING)![0]}`);
  if (SCRIPTED_ANIMATION.test(source)) fail("uses a SMIL animation element; motion belongs in the CSS");

  for (const [, attribute, value] of source.matchAll(/\s(fill|stroke|color|stop-color|flood-color)="([^"]*)"/g)) {
    if (!PAINT_VALUES.has(value)) fail(`hard-coded color in ${attribute}="${value}"`);
  }

  const style = source.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if (style === undefined) return [...problems, `${name}: no <style> block`];
  if (source.split("<style>").length > 2) fail("more than one <style> block");
  if (style.includes("&") || style.includes("<")) fail("`&` and `<` in the CSS break the file as standalone XML");

  const rules = parseCss(style);
  const scope = `.di-${name}`;
  let reducedMotion = false;

  walk(rules, (rule, ancestors) => {
    const insideKeyframes = ancestors.some((ancestor) => ancestor.prelude.startsWith("@keyframes"));
    if (rule.prelude.startsWith("@keyframes")) {
      if (!rule.prelude.startsWith(`@keyframes di-${name}-`)) fail(`keyframes must be named di-${name}-…, found "${rule.prelude}"`);
    } else if (rule.prelude.startsWith("@media")) {
      if (/prefers-reduced-motion:\s*reduce/.test(rule.prelude)) {
        reducedMotion = rule.children.some(
          (child) =>
            child.prelude === `${scope} *` &&
            child.declarations.some(([property, value]) => property === "animation" && /^none\s*!important$/.test(value)) &&
            child.declarations.some(([property, value]) => property === "transition" && /^none\s*!important$/.test(value)),
        );
      }
    } else if (rule.prelude.startsWith("@")) {
      fail(`unexpected at-rule "${rule.prelude}"`);
    } else if (ancestors.length === 0 && !splitOutsideParentheses(rule.prelude, ",").every((selector) => selector.includes(scope))) {
      fail(`selector "${rule.prelude}" is not scoped to ${scope}`);
    }

    for (const [property, value] of rule.declarations) {
      if (COLOR_FUNCTION.test(value) || ((property === "fill" || property === "stroke" || property === "color") && NAMED_COLORS.test(value))) {
        fail(`hard-coded color in "${property}: ${value}"`);
      }
      if (insideKeyframes && !ANIMATABLE.has(property)) fail(`keyframes animate "${property}"; only ${[...ANIMATABLE].join(", ")} are allowed`);
      if (property === "transition" && !/^none\b/.test(value)) {
        for (const item of splitOutsideParentheses(value, ",")) {
          const target = item.split(/\s+/)[0];
          if (!ANIMATABLE.has(target)) fail(`transition animates "${target}"; name one of ${[...ANIMATABLE].join(", ")}`);
          if (!item.includes("var(--di-t)")) fail(`transition "${item}" ignores --di-speed`);
        }
      }
      if (property === "transition-property" || property === "transition-duration" || property === "animation-duration" || property === "animation-name") {
        fail(`use the "${property.split("-")[0]}" shorthand so the rule can be checked`);
      }
      if (property === "animation" && !/^none\b/.test(value)) {
        if (!new RegExp(`^di-${name}-[a-z-]+ `).test(value)) fail(`animation "${value}" must start with a di-${name}-… keyframes name`);
        if (!value.includes("var(--di-t)")) fail(`animation "${value}" ignores --di-speed`);
        if (/\binfinite\b/.test(value)) fail("a gesture plays once; no infinite animations");
      }
    }
  });

  if (!reducedMotion) fail(`missing "@media (prefers-reduced-motion: reduce) { ${scope} * { animation: none !important; transition: none !important; } }"`);
  for (const variable of ["--di-size", "--di-stroke", "--di-speed"]) {
    if (!style.includes(`var(${variable},`)) fail(`does not read ${variable}`);
  }
  return problems;
}

/** The gallery page must work from a file:// URL with the network unplugged. */
export function checkPage(html: string): string[] {
  const problems: string[] = [];
  const loaders = /url\(|@import|@font-face|<link\b|<img\b|<iframe\b|<script[^>]*\bsrc\s*=|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|import\(/gi;
  for (const match of html.matchAll(loaders)) problems.push(`page: can load something over the network: ${match[0]}`);
  return problems;
}

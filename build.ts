// Generates index.html from icons/*.svg and gallery.html with `bun build.ts`; the icon files are the only source of truth and the page is never edited by hand.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = import.meta.dir;

export type Icon = { name: string; gesture: string; state: [off: string, on: string] | null; svg: string };

export function readIcons(): Icon[] {
  return readdirSync(join(root, "icons"))
    .filter((file) => file.endsWith(".svg"))
    .sort()
    .map((file) => {
      const source = readFileSync(join(root, "icons", file), "utf8");
      const header = source.match(/^<!-- ([a-z-]+) \| gesture: ([^|]+?)(?: \| state: ([^|]+?) → ([^|]+?))? -->\n/);
      if (!header) throw new Error(`${file}: missing the header comment`);
      const [whole, name, gesture, off, on] = header;
      return { name, gesture, state: off ? [off, on] : null, svg: source.slice(whole.length).trim() };
    });
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const withoutStyle = (svg: string) => svg.replace(/<style>[\s\S]*?<\/style>\n?/, "");

function plate(icon: Icon, index: number, copyIcon: string): string {
  const number = String(index + 1).padStart(2, "0");
  const pressed = icon.state ? ` aria-pressed="false"` : "";
  const action = icon.state ? `switch between ${icon.state[0]} and ${icon.state[1]}` : "play the gesture";
  const state = icon.state
    ? `<p class="state"><span>${escapeHtml(icon.state[0])}</span><span>${escapeHtml(icon.state[1])}</span></p>`
    : `<p class="state none">one state</p>`;
  return `<li class="plate" data-name="${icon.name}">
<button class="stage" type="button"${pressed} aria-label="${icon.name}: ${action}">${icon.svg}</button>
<div class="caption">
<span class="number">${number}</span>
<h2>${icon.name}</h2>
<button class="copy" type="button" aria-label="Copy the ${icon.name} icon" title="Copy SVG">${copyIcon}</button>
<p class="gesture">${escapeHtml(icon.gesture)}.</p>
${state}
</div>
</li>`;
}

export function render(): string {
  const icons = readIcons();
  const find = (name: string) => {
    const icon = icons.find((candidate) => candidate.name === name);
    if (!icon) throw new Error(`the gallery needs the ${name} icon`);
    return withoutStyle(icon.svg);
  };
  const example = icons.find((icon) => icon.name === "lock")!;
  const values: Record<string, string> = {
    count: String(icons.length),
    stateful: String(icons.filter((icon) => icon.state).length),
    plates: icons.map((icon, index) => plate(icon, index, find("copy"))).join("\n"),
    "sun-icon": find("sun"),
    "play-icon": find("play"),
    "example-source": escapeHtml(example.svg),
    // `<` is escaped so an icon can never close the script element it is stored in.
    sources: JSON.stringify(Object.fromEntries(icons.map((icon) => [icon.name, icon.svg]))).replace(/</g, "\\u003c"),
  };
  return readFileSync(join(root, "gallery.html"), "utf8").replace(/\{\{([a-z-]+)\}\}/g, (_, key: string) => {
    if (!(key in values)) throw new Error(`gallery.html uses an unknown placeholder {{${key}}}`);
    return values[key];
  });
}

if (import.meta.main) {
  const html = render();
  writeFileSync(join(root, "index.html"), html);
  console.log(`index.html: ${readIcons().length} icons, ${(html.length / 1024).toFixed(1)} kB`);
}

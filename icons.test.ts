import { expect, test, describe } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkIcon, checkPage, parseCss, splitOutsideParentheses } from "./lint";
import { readIcons, render } from "./build";

const root = import.meta.dir;
const files = readdirSync(join(root, "icons")).filter((file) => file.endsWith(".svg")).sort();
const read = (name: string) => readFileSync(join(root, "icons", `${name}.svg`), "utf8");

describe("every icon file keeps the rules", () => {
  test("there are icons to check", () => {
    expect(files.length).toBeGreaterThanOrEqual(24);
  });
  for (const file of files) {
    const name = file.replace(".svg", "");
    test(name, () => {
      expect(checkIcon(name, read(name))).toEqual([]);
    });
  }
  test("no two icons share a keyframes name or a class scope", () => {
    const names = files.flatMap((file) => [...read(file.replace(".svg", "")).matchAll(/@keyframes ([\w-]+)/g)].map((match) => match[1]));
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("the gallery page", () => {
  test("index.html is what build.ts produces from the icon files", () => {
    expect(readFileSync(join(root, "index.html"), "utf8")).toBe(render());
  });
  test("cannot reach the network", () => {
    expect(checkPage(render())).toEqual([]);
  });
  test("shows every icon and stores its exact source for the copy button", () => {
    const page = render();
    const stored = JSON.parse(page.match(/<script type="application\/json" id="sources">(.*?)<\/script>/s)![1]);
    for (const icon of readIcons()) {
      expect(page).toContain(`data-name="${icon.name}"`);
      expect(stored[icon.name]).toBe(icon.svg);
    }
  });
});

// The checker is only worth trusting if it rejects a broken file, so each rule gets one.
describe("the checker rejects a broken icon", () => {
  const good = read("lock");
  const broken = (change: (source: string) => string) => checkIcon("lock", change(good)).join("\n");

  test("the unchanged file passes", () => {
    expect(checkIcon("lock", good)).toEqual([]);
  });
  test("keyframes that animate geometry", () => {
    expect(broken((s) => s.replace("{ transform: translateY(-1.25px); }", "{ stroke-width: 3; }"))).toContain('keyframes animate "stroke-width"');
  });
  test("a transition on anything but transform, opacity or stroke-dashoffset", () => {
    expect(broken((s) => s.replace("transition: transform", "transition: d"))).toContain('transition animates "d"');
    expect(broken((s) => s.replace("transition: transform", "transition: all"))).toContain('transition animates "all"');
  });
  test("a duration with no property named, which means all", () => {
    expect(broken((s) => s.replace("transition: transform calc", "transition: calc"))).toContain("transition animates");
  });
  test("a SMIL animation", () => {
    expect(broken((s) => s.replace("<rect", '<animate attributeName="r" dur="1s"/><rect'))).toContain("SMIL");
  });
  test("a hard-coded color in an attribute", () => {
    expect(broken((s) => s.replace('stroke="currentColor"', 'stroke="#111"'))).toContain('hard-coded color in stroke="#111"');
  });
  test("a hard-coded color in the CSS", () => {
    expect(broken((s) => s.replace("overflow: visible;", "overflow: visible; stroke: rgb(0 0 0);"))).toContain("hard-coded color");
    expect(broken((s) => s.replace("overflow: visible;", "overflow: visible; fill: red;"))).toContain("hard-coded color");
  });
  test("no reduced-motion rule", () => {
    expect(broken((s) => s.replace(/@media \(prefers-reduced-motion[^\n]*\n/, ""))).toContain("prefers-reduced-motion");
  });
  test("a reduced-motion rule that leaves transitions running", () => {
    expect(broken((s) => s.replace(" transition: none !important;", ""))).toContain("prefers-reduced-motion");
  });
  test("anything fetched: an image, a font, an import, an outside reference", () => {
    expect(broken((s) => s.replace("<rect", '<image href="https://example.com/a.png"/><rect'))).toContain("loads or links");
    expect(broken((s) => s.replace("<style>", '<style>@import "https://example.com/a.css";'))).toContain("loads or links");
    expect(broken((s) => s.replace("overflow: visible;", "overflow: visible; background: url(a.png);"))).toContain("loads or links");
    expect(broken((s) => s.replace("<rect", '<use href="other.svg#a"/><rect'))).toContain("loads or links");
  });
  test("a selector or keyframes name that would leak into the host page", () => {
    expect(broken((s) => s.replace(".di-lock .shackle {", ".shackle {"))).toContain("not scoped");
    expect(broken((s) => s.replaceAll("di-lock-tug", "tug"))).toContain("keyframes must be named");
  });
  test("an animation that ignores the speed variable or never stops", () => {
    expect(broken((s) => s.replace("di-lock-tug calc(600 * var(--di-t))", "di-lock-tug 600ms"))).toContain("ignores --di-speed");
    expect(broken((s) => s.replace("ease-in-out; }", "ease-in-out infinite; }"))).toContain("no infinite");
  });
  test("the page checker sees a network call", () => {
    expect(checkPage('<link rel="stylesheet" href="a.css">')).not.toEqual([]);
    expect(checkPage('<script src="a.js"></script>')).not.toEqual([]);
    expect(checkPage("<style>a { background: url(a.png) }</style>")).not.toEqual([]);
    expect(checkPage('<script>fetch("/a")</script>')).not.toEqual([]);
  });
});

describe("the small CSS parser", () => {
  test("reads nested rules and declarations", () => {
    const [rule] = parseCss(".a:is(.b, .c) { color: x; .d { opacity: 0; transform: none } }");
    expect(rule.prelude).toBe(".a:is(.b, .c)");
    expect(rule.declarations).toEqual([["color", "x"]]);
    expect(rule.children[0]).toEqual({ prelude: ".d", declarations: [["opacity", "0"], ["transform", "none"]], children: [] });
  });
  test("handles empty input and comments", () => {
    expect(parseCss("")).toEqual([]);
    expect(parseCss("/* { */ .a { /* x: y; */ }")).toEqual([{ prelude: ".a", declarations: [], children: [] }]);
  });
  test("splits a list without cutting through calc() or var()", () => {
    expect(splitOutsideParentheses("transform calc(1ms / var(--s, 1)) ease, opacity 1s", ",")).toEqual(["transform calc(1ms / var(--s, 1)) ease", "opacity 1s"]);
    expect(splitOutsideParentheses("", ",")).toEqual([]);
  });
});

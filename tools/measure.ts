// Counts what the browser has to redo while every gesture and every state change plays at once.
// Not part of the build or the tests: it needs Playwright with its Chromium (`bun add --no-save playwright && bunx playwright install chromium`), then `bun tools/measure.ts`.
import { chromium } from "playwright";
import { join } from "node:path";

const pageFile = process.env.ICONS_PAGE ?? join(import.meta.dir, "..", "index.html");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 4000 } });
const requests: string[] = [];
page.on("request", (request) => requests.push(request.url()));
await page.goto(`file://${pageFile}`);
const session = await page.context().newCDPSession(page);
await session.send("Performance.enable");

const counters = async () => {
  const { metrics } = await session.send("Performance.getMetrics");
  const read = (name: string) => metrics.find((metric) => metric.name === name)!.value;
  return { layouts: read("LayoutCount"), layoutSeconds: read("LayoutDuration"), styles: read("RecalcStyleCount"), styleSeconds: read("RecalcStyleDuration") };
};
const countFrames = () =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = () => {
          frames++;
          if (performance.now() - start < 1500) requestAnimationFrame(tick);
          else resolve(frames);
        };
        requestAnimationFrame(tick);
      }),
  );
const during = async (label: string, action: () => Promise<unknown>) => {
  await page.waitForTimeout(300);
  const before = await counters();
  await action();
  const frames = await countFrames();
  const after = await counters();
  const milliseconds = (seconds: number) => (seconds * 1000).toFixed(1);
  console.log(
    `${label}: ${frames} frames, layouts +${after.layouts - before.layouts} (${milliseconds(after.layoutSeconds - before.layoutSeconds)} ms), ` +
      `style recalculations +${after.styles - before.styles} (${milliseconds(after.styleSeconds - before.styleSeconds)} ms)`,
  );
};

await during("idle for 1.5 s", async () => {});
await during("all gestures at once", () =>
  page.evaluate(() => {
    for (const icon of document.querySelectorAll(".stage svg")) icon.classList.add("di-run");
    return document.getAnimations().length;
  }).then((count) => console.log(`  animations started: ${count}`)),
);
await during("all state changes at once", () =>
  page.evaluate(() => {
    for (const stage of document.querySelectorAll(".stage[aria-pressed]")) stage.setAttribute("aria-pressed", "true");
    return document.getAnimations().length;
  }).then((count) => console.log(`  transitions started: ${count}`)),
);
// Two controls, so the counters are known to move when they should and to stay still when they can.
await during("control, one HTML box animating its transform", () =>
  page.evaluate(() => {
    const box = document.createElement("div");
    box.style.cssText = "position: fixed; width: 10px; height: 10px";
    document.body.prepend(box);
    box.animate([{ transform: "none" }, { transform: "translateX(100px)" }], { duration: 1000 });
  }),
);
await during("control, one HTML box animating its width", () =>
  page.evaluate(() => {
    const box = document.createElement("div");
    box.style.cssText = "height: 10px";
    document.body.prepend(box);
    box.animate([{ width: "10px" }, { width: "200px" }], { duration: 1000 });
  }),
);

console.log(`requests: ${requests.length} (${requests.filter((url) => !url.startsWith("file://")).length} over the network)`);
await browser.close();

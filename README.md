# icons

24 original SVG icons that move: each one has a gesture on hover and on keyboard focus, eight of them switch to a second drawing (copy to copied, play to pause, sun to moon, locked to unlocked), and all of them take their color, size, stroke and speed from CSS. One file per icon, plain SVG and CSS, no dependencies and no JavaScript.

![The gallery page: the title "icons that move", the controls for size, stroke, speed and theme, and the first rows of icons](assets/preview.png)

Open `index.html` to try them: hover, click the ones with a second state, drag the sliders, switch between light and dark, and copy any icon with one click. The page is a single file and makes no network requests, so it works straight from disk.

## Use one icon in two steps

**1. Paste the icon into your HTML.** Copy the contents of a file in [`icons/`](icons), or press the copy button on its plate in the gallery. The icon's CSS is inside the SVG, so there is nothing else to include.

```html
<button aria-label="Notifications">
  <svg class="di di-bell" viewBox="0 0 24 24" …>…</svg>
</button>
```

**2. There is no step 2 unless you want to change how it looks.** The icon is 24 px, takes the color of the surrounding text, and plays its gesture when the pointer is over it. Inside an `<a>`, `<button>`, `<summary>`, `<label>` or an element with `role="button"`, the gesture also plays when that element is hovered or reached with the keyboard.

Two things to know:

- The icon must be inline in the page. An SVG loaded through `<img src>` shows the resting drawing correctly, but the browser gives it no hover, no state and no access to your CSS variables.
- Pasting the same icon twice repeats its `<style>` block. That is harmless; if it bothers you, keep the `<style>` in the first copy only or move it to your stylesheet.

The icons are decorative by default (`aria-hidden="true"`), so give the button or link around them a text label or an `aria-label`.

## Theming

Everything is set from CSS, on the icon or on any ancestor.

| What | How | Default |
|---|---|---|
| Color | `color` (the icons draw with `currentColor`) | the text color |
| Size | `--di-size` | `24px` |
| Stroke | `--di-stroke`, in grid units: the grid is 24 units wide, so at 24 px one unit is one pixel | `1.75` |
| Speed | `--di-speed`, a multiplier: `2` is twice as fast, `0.5` half as fast | `1` |

```css
.toolbar {
  color: rebeccapurple;
  --di-size: 20px;
  --di-stroke: 1.5;
  --di-speed: 1.5;
}
```

Visitors who ask their system for reduced motion get no movement at all: gestures do not play, and a state change shows its end drawing at once.

## States

Eight icons carry a second drawing: `copy` (copied), `eye` (hidden), `heart` (filled), `lock` (unlocked), `menu` (close), `play` (pause), `star` (filled) and `sun` (moon). You switch it with one attribute or class, so it works the same in plain HTML and in any framework.

On the **parent** of the icon, any of these turns it on, which means a correctly labelled toggle button needs nothing extra:

```html
<button aria-pressed="true" aria-label="Mute">…icon…</button>
```

`aria-pressed="true"`, `aria-expanded="true"`, `aria-checked="true"`, `data-state="on"` and the class `di-on` are all accepted. On the **icon itself**, use `data-state="on"` or the class `di-on`.

```js
button.addEventListener("click", () => {
  button.setAttribute("aria-pressed", button.getAttribute("aria-pressed") !== "true");
});
```

To play a gesture from code (after a save, when something scrolls into view), add the class `di-run` to the icon or to its button. Remove it and add it again on a fresh element to replay.

## The set

`bell` `bolt` `branch` `calendar` `chart` `check` `clock` `code` `copy` `download` `external` `eye` `folder` `heart` `lock` `menu` `play` `search` `star` `sun` `sync` `terminal` `trash` `warning`

They are drawn from scratch for this repository, on one set of rules:

- a 24 by 24 grid, with the centre line of every stroke at least 2.5 units from the edge at rest;
- one stroke, 1.75 units, with round caps and round joins everywhere;
- rounded corners, 2.5 units on full-size frames and smaller on narrow parts;
- parts never touch. Where two parts would meet (a handle and its lens, a lid and its bin, a shackle and its lock) there is a gap of about 2.75 units between their centre lines, which leaves about one unit of air. This is the look of the set, a stencil cut, and it is also what makes the motion possible: a part that touches nothing can move without tearing the drawing.

## Add an icon

1. Copy an existing file in `icons/`, for example `icons/trash.svg`, to `icons/<name>.svg`, and replace every `trash` in it with your name. The first line is a comment the gallery reads: `<!-- name | gesture: what it does | state: first → second -->` (leave the state part out if there is none).
2. Draw the parts on the grid with the rules above. Every part that moves is its own element with a class.
3. Write the gesture as `@keyframes di-<name>-…` and attach it inside the hover block. If the icon has a second drawing, describe it inside the state block and give the parts a `transition`.
4. Run `bun test`. It tells you, by name, when a file animates something other than `transform`, `opacity` or `stroke-dashoffset`, uses a color other than `currentColor`, has no reduced-motion rule, could load anything from the network, uses a selector or keyframes name that could leak into the host page, or ignores `--di-speed`.
5. Run `bun build.ts` to regenerate `index.html`, and look at the result at 24 px and at 96 px, in both themes.

`index.html` is generated from `icons/*.svg` and `gallery.html`. Never edit it by hand; the tests fail when it is out of date.

## How the motion is built

**The icon is complete in every frame.** A gesture never assembles the drawing from nothing. It moves, turns or dims parts that are already there, so a glance at any moment shows a whole icon. The one place a line is drawn in (`stroke-dashoffset`) is the tick that appears when `copy` becomes copied, and that line belongs to the second drawing, not to the resting one.

**One part moves, not the whole icon.** Scaling the whole picture reads as a button press. Here the clapper lags behind the bell, the lid lifts off the bin, the arrow leaves its frame. That is why each part is a separate element.

**Only `transform` and `opacity` change.** Nothing animates geometry (`d`, `r`, `width`, `stroke-width`). A part slides with `translate`, never by rewriting its coordinates.

**Every part pivots on its own box.** By default a CSS transform on an SVG element turns around the top-left corner of the whole drawing, which throws the part across the canvas. Each file sets `transform-box: fill-box; transform-origin: center` on its parts, so "center" means the centre of that part. Where the pivot is a point of the drawing instead (the hands of the clock, the glint circling the lens), the file uses `transform-box: view-box` and gives the point in grid units.

**Gesture and state never fight over one element.** A running keyframe animation replaces the element's `transform`. When a part needs both a state transform and a gesture, the state goes on an outer `<g>` and the gesture on an inner one, as in `lock.svg`.

**A gesture plays once and returns to rest.** No loops. Some gestures end on a rotation that lands on an identical picture (`sync` half a turn, `star` a fifth, the sun's rays an eighth), so there is no snap back.

**Each file stands alone.** Its selectors all start with `.di-<name>` and its keyframes with `di-<name>-`, so icons cannot collide with each other or with the page. The CSS uses nesting without the `&` character, which keeps every file valid as a standalone SVG document.

## Make a Mac app icon

`tools/app-icon.swift` puts any one-colour SVG on a rounded tile and writes an `.icns` file with all ten sizes, from 16 to 1024 pixels. It needs macOS and Apple's Command Line Tools, nothing else.

```sh
swift tools/app-icon.swift icons/bell.svg Bell.icns
swift tools/app-icon.swift icons/lock.svg Lock.icns 2b8a6b 12403a ffffff
```

The three optional colours are the top of the tile, the bottom of the tile and the icon. The drawing is used as a stencil, so a multicolour SVG comes out in one colour.

## What it costs, measured

Measured with `tools/measure.ts` in headless Chromium 159 on an Apple silicon laptop, reading the browser's own counters (`Performance.getMetrics` over the DevTools protocol) while the gallery page plays things, two runs with the same counts:

| While this plays for 1.5 s | Layouts | Layout time | Style recalculations | Style time |
|---|---|---|---|---|
| nothing (page idle) | 0 | 0 ms | 0 | 0 ms |
| all 24 gestures at once (46 animations) | 56 | 20 ms | 56 | 8 ms |
| all 8 state changes at once (28 transitions) | 24 | 5 ms | 24 | 2 ms |
| control: one HTML box animating `transform` | 1 | 0 ms | 62 | 2 ms |
| control: one HTML box animating `width` | 61 | 2 ms | 61 | 2 ms |

Read honestly, this says two things. First, the cost is small: with every icon on the page moving at the same time, a frame costs about half a millisecond of layout and style work, out of a budget of 16.7 ms. Second, it is not free the way a transform on an HTML element is: in Chromium, moving a part inside an SVG still makes the browser redo that SVG's layout once per frame, so these animations are not handed to the compositor. Nothing is measured here for Firefox or Safari, and paint time was not measured.

Size, counted with `wc -c`: the icon files are between 1.1 and 2.0 kB each, 35.6 kB for all 24, CSS included. `lock.svg` is 1.5 kB, 748 bytes after `gzip`.

## Development

```sh
bun test        # the rules, as tests; no install step, there are no dependencies
bun build.ts    # regenerate index.html
```

`lint.ts` holds the rules, `build.ts` generates the page, `gallery.html` is the page template. `tools/measure.ts` needs Playwright installed, and only to repeat the measurements above. The app icon test runs on macOS and is skipped elsewhere.

## License

[MIT](LICENSE), © 2026 Noël Ruault.

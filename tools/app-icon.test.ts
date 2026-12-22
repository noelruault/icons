import { expect, test, describe } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const run = (...command: string[]) => Bun.spawnSync(command, { cwd: root });
const make = (...args: string[]) => run("swift", "tools/app-icon.swift", ...args);

describe.skipIf(process.platform !== "darwin")("the app icon tool", () => {
  test("writes all ten sizes and uses the colours it is given", () => {
    const folder = mkdtempSync(join(tmpdir(), "app-icon-"));
    try {
      const unpack = (name: string, ...colors: string[]) => {
        expect(make("icons/bell.svg", join(folder, `${name}.icns`), ...colors).exitCode).toBe(0);
        expect(run("iconutil", "-c", "iconset", join(folder, `${name}.icns`), "-o", join(folder, `${name}.iconset`)).exitCode).toBe(0);
        return join(folder, `${name}.iconset`);
      };
      const plain = unpack("plain");
      expect(readdirSync(plain)).toHaveLength(10);
      const large = "icon_512x512@2x.png";
      expect(readFileSync(join(plain, large)).readUInt32BE(16)).toBe(1024);

      // With one colour for everything the bell must vanish, which proves that it was drawn and tinted.
      const hidden = unpack("hidden", "336699", "336699", "336699");
      const visible = unpack("visible", "336699", "336699", "ffffff");
      expect(readFileSync(join(hidden, large)).equals(readFileSync(join(visible, large)))).toBe(false);
    } finally {
      rmSync(folder, { recursive: true });
    }
  }, 60_000);

  test("refuses a missing file and a colour that is not one", () => {
    expect(make("icons/nope.svg", "unused.icns").exitCode).toBe(1);
    expect(make("icons/bell.svg", "unused.icns", "red").exitCode).toBe(1);
  }, 60_000);
});

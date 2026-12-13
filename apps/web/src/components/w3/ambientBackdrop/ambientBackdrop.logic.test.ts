import { describe, expect, it } from "vite-plus/test";

import {
  ambientPalette,
  createSnowflakes,
  createStars,
  DEFAULT_AMBIENT_BACKDROP_MODE,
  parseAmbientBackdropMode,
  particleCountForViewport,
  shootingStarOpacity,
  spawnShootingStar,
  starOpacityAt,
  stepShootingStar,
  stepSnowflakes,
  stepStars,
} from "./ambientBackdrop.logic";

function seededRng(seed = 42): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("ambientBackdrop.logic", () => {
  it("parses valid modes and falls back to snow by default", () => {
    expect(DEFAULT_AMBIENT_BACKDROP_MODE).toBe("snow");
    expect(parseAmbientBackdropMode("off")).toBe("off");
    expect(parseAmbientBackdropMode("snow")).toBe("snow");
    expect(parseAmbientBackdropMode("stars")).toBe("stars");
    expect(parseAmbientBackdropMode("invalid")).toBe("snow");
    expect(parseAmbientBackdropMode(null)).toBe("snow");
  });

  it("caps particle counts smoothly across small and 4K viewports", () => {
    expect(particleCountForViewport(320, 480, 4.2, 22, 56)).toBe(22);
    expect(particleCountForViewport(3840, 2160, 4.2, 22, 56)).toBe(56);
  });

  it("moves snowflakes downward and wraps them back at viewport edges", () => {
    const flakes = createSnowflakes(1000, 600, seededRng(7));
    expect(flakes.length).toBeGreaterThanOrEqual(22);
    const first = flakes[0]!;
    first.y = 600 + first.radius * 2;
    first.x = 1000 + first.radius * 2;

    stepSnowflakes(flakes, 1000, 600, 0.1);
    expect(first.y).toBeLessThan(0);
    expect(first.x).toBeLessThan(0);
  });

  it("twinkles stars within bounded opacity and retires expired shooting stars", () => {
    const stars = createStars(1280, 800, seededRng(99));
    expect(stars.length).toBeGreaterThanOrEqual(28);
    stepStars(stars, 0.05);
    for (const star of stars) {
      const opacity = starOpacityAt(star);
      expect(opacity).toBeGreaterThanOrEqual(0.06);
      expect(opacity).toBeLessThanOrEqual(0.85);
    }

    const meteor = spawnShootingStar(1280, 800, seededRng(3));
    const mid = stepShootingStar(meteor, 0.1);
    expect(mid).not.toBeNull();
    expect(shootingStarOpacity(mid!)).toBeGreaterThan(0);

    let current = mid;
    for (let i = 0; i < 20; i += 1) {
      current = stepShootingStar(current, 0.1);
    }
    expect(current).toBeNull();
  });

  it("provides distinct readable palettes for light and dark themes", () => {
    const dark = ambientPalette("dark");
    const light = ambientPalette("light");
    expect(dark.snowFill).not.toBe(light.snowFill);
    expect(dark.starTints).toHaveLength(3);
    expect(light.starTints).toHaveLength(3);
  });
});

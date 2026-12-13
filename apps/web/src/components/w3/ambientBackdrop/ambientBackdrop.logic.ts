export type AmbientBackdropMode = "off" | "snow" | "stars";
export type AmbientBackdropTheme = "light" | "dark";

export const DEFAULT_AMBIENT_BACKDROP_MODE: AmbientBackdropMode = "snow";
export const AMBIENT_FRAME_INTERVAL_MS = 1000 / 24;
export const MAX_AMBIENT_DPR = 2;

export interface Snowflake {
  x: number;
  y: number;
  readonly radius: number;
  readonly speedY: number;
  readonly driftX: number;
  readonly swayAmplitude: number;
  readonly swaySpeed: number;
  phase: number;
  rotation: number;
  readonly spinSpeed: number;
  readonly opacity: number;
  readonly depth: number;
}

export interface TwinkleStar {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly baseOpacity: number;
  readonly twinkleAmplitude: number;
  readonly twinkleSpeed: number;
  phase: number;
  readonly tintIndex: 0 | 1 | 2;
  readonly sparkle: boolean;
}

export interface ShootingStar {
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  readonly length: number;
  age: number;
  readonly lifetime: number;
}

export interface AmbientPalette {
  readonly snowFill: string;
  readonly snowHighlight: string;
  readonly starTints: readonly [string, string, string];
  readonly meteorHead: string;
  readonly meteorTail: string;
}

export function parseAmbientBackdropMode(raw: unknown): AmbientBackdropMode {
  if (raw === "off" || raw === "snow" || raw === "stars") return raw;
  return DEFAULT_AMBIENT_BACKDROP_MODE;
}

/** Scales particle count smoothly with viewport area while staying lightweight on 4K displays. */
export function particleCountForViewport(
  width: number,
  height: number,
  densityPer100kPx: number,
  minCount: number,
  maxCount: number,
): number {
  const area = Math.max(0, width) * Math.max(0, height);
  const raw = Math.round((area / 100_000) * densityPer100kPx);
  return Math.max(minCount, Math.min(maxCount, raw));
}

export function createSnowflakes(
  width: number,
  height: number,
  rng: () => number = Math.random,
): Snowflake[] {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const count = particleCountForViewport(safeW, safeH, 4.2, 22, 56);
  const flakes: Snowflake[] = [];
  for (let i = 0; i < count; i += 1) {
    const depth = rng();
    flakes.push({
      x: rng() * safeW,
      y: rng() * safeH,
      radius: 1.1 + depth * 2.1,
      speedY: 16 + depth * 26,
      driftX: 4 + depth * 8,
      swayAmplitude: 6 + depth * 12,
      swaySpeed: 0.65 + rng() * 0.75,
      phase: rng() * Math.PI * 2,
      rotation: rng() * Math.PI * 2,
      spinSpeed: (rng() - 0.5) * 0.7,
      opacity: 0.24 + depth * 0.44,
      depth,
    });
  }
  return flakes;
}

export function stepSnowflakes(
  flakes: readonly Snowflake[],
  width: number,
  height: number,
  dtSeconds: number,
): void {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const dt = Math.max(0, Math.min(dtSeconds, 0.1));
  for (const flake of flakes) {
    flake.phase += flake.swaySpeed * dt;
    flake.rotation += flake.spinSpeed * dt;
    flake.y += flake.speedY * dt;
    flake.x += (flake.driftX + Math.sin(flake.phase) * flake.swayAmplitude) * dt;
    if (flake.y > safeH + flake.radius * 2) {
      flake.y = -flake.radius * 2;
    }
    if (flake.x > safeW + flake.radius * 2) {
      flake.x = -flake.radius * 2;
    } else if (flake.x < -flake.radius * 2) {
      flake.x = safeW + flake.radius * 2;
    }
  }
}

export function createStars(
  width: number,
  height: number,
  rng: () => number = Math.random,
): TwinkleStar[] {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const count = particleCountForViewport(safeW, safeH, 5.4, 28, 72);
  const stars: TwinkleStar[] = [];
  for (let i = 0; i < count; i += 1) {
    const pick = rng();
    const tintIndex: 0 | 1 | 2 = pick < 0.62 ? 0 : pick < 0.85 ? 1 : 2;
    const sparkle = rng() < 0.14;
    const baseOpacity = sparkle ? 0.34 + rng() * 0.28 : 0.18 + rng() * 0.32;
    stars.push({
      x: rng() * safeW,
      y: rng() * safeH,
      radius: sparkle ? 1.35 + rng() * 0.75 : 0.75 + rng() * 0.95,
      baseOpacity,
      twinkleAmplitude: 0.12 + rng() * 0.24,
      twinkleSpeed: 0.6 + rng() * 1.15,
      phase: rng() * Math.PI * 2,
      tintIndex,
      sparkle,
    });
  }
  return stars;
}

export function stepStars(stars: readonly TwinkleStar[], dtSeconds: number): void {
  const dt = Math.max(0, Math.min(dtSeconds, 0.1));
  for (const star of stars) {
    star.phase += star.twinkleSpeed * dt;
  }
}

export function starOpacityAt(star: TwinkleStar): number {
  const value = star.baseOpacity + Math.sin(star.phase) * star.twinkleAmplitude;
  return Math.max(0.06, Math.min(0.85, value));
}

export function spawnShootingStar(
  width: number,
  height: number,
  rng: () => number = Math.random,
): ShootingStar {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const speed = 340 + rng() * 160;
  const angle = Math.PI * (0.16 + rng() * 0.12);
  return {
    x: safeW * (0.12 + rng() * 0.65),
    y: safeH * (0.04 + rng() * 0.3),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    length: 58 + rng() * 42,
    age: 0,
    lifetime: 0.75 + rng() * 0.45,
  };
}

export function stepShootingStar(
  star: ShootingStar | null,
  dtSeconds: number,
): ShootingStar | null {
  if (star === null) return null;
  const dt = Math.max(0, Math.min(dtSeconds, 0.1));
  star.age += dt;
  if (star.age >= star.lifetime) return null;
  star.x += star.vx * dt;
  star.y += star.vy * dt;
  return star;
}

export function shootingStarOpacity(star: ShootingStar): number {
  const progress = star.age / star.lifetime;
  if (progress <= 0 || progress >= 1) return 0;
  return Math.sin(progress * Math.PI) * 0.65;
}

export function ambientPalette(theme: AmbientBackdropTheme): AmbientPalette {
  if (theme === "dark") {
    return {
      snowFill: "238, 246, 255",
      snowHighlight: "255, 255, 255",
      starTints: ["240, 246, 255", "180, 212, 255", "255, 232, 196"],
      meteorHead: "242, 248, 255",
      meteorTail: "172, 208, 255",
    };
  }
  return {
    snowFill: "112, 168, 232",
    snowHighlight: "152, 198, 246",
    starTints: ["92, 146, 224", "146, 122, 214", "212, 158, 72"],
    meteorHead: "88, 142, 220",
    meteorTail: "154, 196, 246",
  };
}

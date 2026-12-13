import { useEffect, useRef } from "react";

import { useTheme } from "../../../hooks/useTheme";
import { useOwnerWindow } from "../../../lib/ownerWindow";
import {
  AMBIENT_FRAME_INTERVAL_MS,
  type AmbientBackdropMode,
  type AmbientBackdropTheme,
  ambientPalette,
  createSnowflakes,
  createStars,
  MAX_AMBIENT_DPR,
  type ShootingStar,
  shootingStarOpacity,
  type Snowflake,
  spawnShootingStar,
  starOpacityAt,
  stepShootingStar,
  stepSnowflakes,
  stepStars,
  type TwinkleStar,
} from "./ambientBackdrop.logic";
import { useAmbientBackdropStore } from "./ambientBackdropStore";

const METEOR_MIN_COOLDOWN_SEC = 6;
const METEOR_MAX_COOLDOWN_SEC = 13;

function drawSnowCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotation: number,
  rgb: string,
  alpha: number,
): void {
  const branchAt = size * 0.58;
  const branchLen = size * 0.34;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = Math.max(0.75, size * 0.14);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * size, sin * size);
    const bx = cos * branchAt;
    const by = sin * branchAt;
    const leftAngle = angle + Math.PI / 4;
    const rightAngle = angle - Math.PI / 4;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(leftAngle) * branchLen, by + Math.sin(leftAngle) * branchLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(rightAngle) * branchLen, by + Math.sin(rightAngle) * branchLen);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  rgb: string,
  alpha: number,
): void {
  const waist = arm * 0.16;
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(x, y - arm);
  ctx.quadraticCurveTo(x + waist, y - waist, x + arm, y);
  ctx.quadraticCurveTo(x + waist, y + waist, x, y + arm);
  ctx.quadraticCurveTo(x - waist, y + waist, x - arm, y);
  ctx.quadraticCurveTo(x - waist, y - waist, x, y - arm);
  ctx.closePath();
  ctx.fill();
}

function drawSnowFrame(
  ctx: CanvasRenderingContext2D,
  flakes: readonly Snowflake[],
  theme: AmbientBackdropTheme,
  width: number,
  height: number,
): void {
  const palette = ambientPalette(theme);
  ctx.clearRect(0, 0, width, height);
  for (const flake of flakes) {
    if (theme === "light" && flake.depth > 0.32) {
      // Crisp 6-pointed ice crystals read clearly as snow on bright white surfaces without looking like gray dust.
      const crystalSize = 2.8 + flake.depth * 3.4;
      const haloRadius = crystalSize * 1.35;
      const halo = ctx.createRadialGradient(flake.x, flake.y, 0, flake.x, flake.y, haloRadius);
      halo.addColorStop(0, `rgba(${palette.snowHighlight}, ${(flake.opacity * 0.24).toFixed(3)})`);
      halo.addColorStop(1, `rgba(${palette.snowHighlight}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      drawSnowCrystal(
        ctx,
        flake.x,
        flake.y,
        crystalSize,
        flake.rotation,
        palette.snowFill,
        flake.opacity * 0.78,
      );
      continue;
    }

    // Radial feathering gives distant flakes and dark-mode snow soft depth-of-field bokeh without shadowBlur cost.
    const outerRadius = flake.radius * 2.2;
    const gradient = ctx.createRadialGradient(flake.x, flake.y, 0, flake.x, flake.y, outerRadius);
    const alpha = theme === "light" ? flake.opacity * 0.62 : flake.opacity;
    gradient.addColorStop(0, `rgba(${palette.snowHighlight}, ${alpha.toFixed(3)})`);
    gradient.addColorStop(0.45, `rgba(${palette.snowFill}, ${(alpha * 0.52).toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${palette.snowFill}, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(flake.x, flake.y, outerRadius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStarsFrame(
  ctx: CanvasRenderingContext2D,
  stars: readonly TwinkleStar[],
  meteor: ShootingStar | null,
  theme: AmbientBackdropTheme,
  width: number,
  height: number,
): void {
  const palette = ambientPalette(theme);
  ctx.clearRect(0, 0, width, height);

  for (const star of stars) {
    const alpha = starOpacityAt(star);
    const rgb = palette.starTints[star.tintIndex];

    if (star.sparkle || (theme === "light" && star.radius > 1.25)) {
      const arm = star.radius * (theme === "light" ? 4.2 : 3.6);
      drawFourPointSparkle(
        ctx,
        star.x,
        star.y,
        arm,
        rgb,
        theme === "light" ? alpha * 0.72 : alpha * 0.85,
      );
      continue;
    }

    ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.22).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(${rgb}, ${(theme === "light" ? alpha * 0.72 : alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius * (theme === "light" ? 0.85 : 1), 0, Math.PI * 2);
    ctx.fill();
  }

  if (meteor !== null) {
    const alpha = shootingStarOpacity(meteor);
    if (alpha > 0.01) {
      const speed = Math.hypot(meteor.vx, meteor.vy) || 1;
      const tailX = meteor.x - (meteor.vx / speed) * meteor.length;
      const tailY = meteor.y - (meteor.vy / speed) * meteor.length;
      const gradient = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
      gradient.addColorStop(0, `rgba(${palette.meteorHead}, ${alpha.toFixed(3)})`);
      gradient.addColorStop(0.35, `rgba(${palette.meteorTail}, ${(alpha * 0.45).toFixed(3)})`);
      gradient.addColorStop(1, `rgba(${palette.meteorTail}, 0)`);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(meteor.x, meteor.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
    }
  }
}

function mountAmbientCanvas(
  canvas: HTMLCanvasElement,
  ownerWindow: Window,
  mode: Exclude<AmbientBackdropMode, "off">,
  theme: AmbientBackdropTheme,
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;

  const ownerDoc = ownerWindow.document;
  const reducedMotion =
    typeof ownerWindow.matchMedia === "function" &&
    ownerWindow.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let width = Math.max(1, ownerWindow.innerWidth);
  let height = Math.max(1, ownerWindow.innerHeight);
  let flakes: Snowflake[] = [];
  let stars: TwinkleStar[] = [];
  let meteor: ShootingStar | null = null;
  let nextMeteorCooldown =
    METEOR_MIN_COOLDOWN_SEC + Math.random() * (METEOR_MAX_COOLDOWN_SEC - METEOR_MIN_COOLDOWN_SEC);

  const resize = () => {
    width = Math.max(1, ownerWindow.innerWidth);
    height = Math.max(1, ownerWindow.innerHeight);
    const dpr = Math.min(ownerWindow.devicePixelRatio || 1, MAX_AMBIENT_DPR);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === "snow") {
      flakes = createSnowflakes(width, height);
      drawSnowFrame(ctx, flakes, theme, width, height);
    } else {
      stars = createStars(width, height);
      meteor = null;
      drawStarsFrame(ctx, stars, meteor, theme, width, height);
    }
  };

  resize();
  ownerWindow.addEventListener("resize", resize);
  if (reducedMotion) {
    return () => {
      ownerWindow.removeEventListener("resize", resize);
      ctx.clearRect(0, 0, width, height);
    };
  }

  let frameId: number | null = null;
  let lastFrameAt = 0;

  const stop = () => {
    if (frameId !== null) {
      ownerWindow.cancelAnimationFrame(frameId);
      frameId = null;
    }
  };

  const tick = (now: number) => {
    frameId = ownerWindow.requestAnimationFrame(tick);
    if (lastFrameAt === 0) {
      lastFrameAt = now;
      return;
    }
    const elapsedMs = now - lastFrameAt;
    if (elapsedMs < AMBIENT_FRAME_INTERVAL_MS) return;
    lastFrameAt = now;
    const dtSeconds = elapsedMs / 1000;

    if (mode === "snow") {
      stepSnowflakes(flakes, width, height, dtSeconds);
      drawSnowFrame(ctx, flakes, theme, width, height);
      return;
    }

    stepStars(stars, dtSeconds);
    if (meteor !== null) {
      meteor = stepShootingStar(meteor, dtSeconds);
    } else {
      nextMeteorCooldown -= dtSeconds;
      if (nextMeteorCooldown <= 0) {
        meteor = spawnShootingStar(width, height);
        nextMeteorCooldown =
          METEOR_MIN_COOLDOWN_SEC +
          Math.random() * (METEOR_MAX_COOLDOWN_SEC - METEOR_MIN_COOLDOWN_SEC);
      }
    }
    drawStarsFrame(ctx, stars, meteor, theme, width, height);
  };

  const start = () => {
    if (frameId !== null || ownerDoc.hidden) return;
    lastFrameAt = 0;
    frameId = ownerWindow.requestAnimationFrame(tick);
  };

  const handleVisibility = () => {
    if (ownerDoc.hidden) stop();
    else start();
  };

  ownerDoc.addEventListener("visibilitychange", handleVisibility);
  start();

  return () => {
    stop();
    ownerWindow.removeEventListener("resize", resize);
    ownerDoc.removeEventListener("visibilitychange", handleVisibility);
    ctx.clearRect(0, 0, width, height);
  };
}

/** Soft, 24fps-capped full-window ambient snow or stars overlay below popovers and dialogs. */
export function AmbientBackdrop() {
  const mode = useAmbientBackdropStore((state) => state.mode);
  const { resolvedTheme } = useTheme();
  const ownerWindow = useOwnerWindow();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the imperative 2D canvas animation loop and pauses when hidden
  useEffect(() => {
    if (mode === "off") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    return mountAmbientCanvas(canvas, ownerWindow, mode, resolvedTheme);
  }, [mode, ownerWindow, resolvedTheme]);

  if (mode === "off") return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-w3-ambient-backdrop={mode}
      className="pointer-events-none fixed inset-0 z-30 h-full w-full select-none"
    />
  );
}

"use client";

import { useEffect, useRef } from "react";

export interface BubbleSpawnDetail {
  count?: number;
  color?: string;
  speedMultiplier?: number;
}

interface Bubble {
  x: number;
  y: number;
  radius: number;
  vy: number;
  wobbleAmp: number;
  wobbleFreq: number;
  wobblePhase: number;
  alpha: number;
  color?: string;
  reactive: boolean;
}

const MAX_BUBBLES = 85;

function createAmbientBubble(width: number, height: number, randomY: boolean): Bubble {
  const radius = 10 + Math.random() * 28;
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : height + radius + Math.random() * 40,
    radius,
    vy: 18 + Math.random() * 34,
    wobbleAmp: 8 + Math.random() * 18,
    wobbleFreq: 0.6 + Math.random() * 1.1,
    wobblePhase: Math.random() * Math.PI * 2,
    alpha: 0.18 + Math.random() * 0.28,
    reactive: false,
  };
}

function createReactiveBubble(
  width: number,
  height: number,
  color?: string,
  speedMultiplier = 1
): Bubble {
  const radius = 7 + Math.random() * 16;
  return {
    x: width * (0.12 + Math.random() * 0.76),
    y: height * (0.72 + Math.random() * 0.25),
    radius,
    vy: (48 + Math.random() * 55) * Math.max(0.4, Math.min(speedMultiplier, 3)),
    wobbleAmp: 10 + Math.random() * 20,
    wobbleFreq: 1.2 + Math.random() * 1.5,
    wobblePhase: Math.random() * Math.PI * 2,
    alpha: 0.35 + Math.random() * 0.3,
    color,
    reactive: true,
  };
}

function readBubbleTint(): string {
  if (typeof window === "undefined") return "rgba(255, 255, 255, 0.45)";
  const val = getComputedStyle(document.documentElement)
    .getPropertyValue("--bubble-tint")
    .trim();
  return val || "rgba(255, 255, 255, 0.45)";
}

export function BubbleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let tintColor = readBubbleTint();
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const ambientCount = () => Math.max(12, Math.min(26, Math.floor(width / 65)));
    let bubbles: Bubble[] = Array.from({ length: ambientCount() }, () =>
      createAmbientBubble(width, height, true)
    );

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const drawBubble = (b: Bubble, timeSec: number) => {
      const wobbleOffset =
        Math.sin(timeSec * b.wobbleFreq + b.wobblePhase) * b.wobbleAmp;
      const drawX = b.x + wobbleOffset;
      const drawY = b.y;
      const r = b.radius;

      ctx.save();
      ctx.globalAlpha = b.alpha;

      const fill = ctx.createRadialGradient(
        drawX - r * 0.32,
        drawY - r * 0.32,
        r * 0.08,
        drawX,
        drawY,
        r
      );
      fill.addColorStop(0, "rgba(255, 255, 255, 0.72)");
      fill.addColorStop(0.45, b.color || tintColor);
      fill.addColorStop(1, "rgba(255, 255, 255, 0.06)");

      ctx.beginPath();
      ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.stroke();

      // Subtle specular highlight
      ctx.beginPath();
      ctx.arc(drawX - r * 0.34, drawY - r * 0.34, Math.max(1.5, r * 0.16), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.fill();

      ctx.restore();
    };

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      for (const b of bubbles) {
        drawBubble(b, 0);
      }
    };

    const handleResize = () => {
      resize();
      if (reducedMotion) {
        drawStaticFrame();
      }
    };

    let rafId: number | null = null;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (document.hidden || reducedMotion) {
        rafId = null;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const timeSec = now / 1000;

      ctx.clearRect(0, 0, width, height);

      const nextBubbles: Bubble[] = [];
      for (const b of bubbles) {
        b.y -= b.vy * dt;

        if (b.y + b.radius < -20) {
          if (!b.reactive) {
            nextBubbles.push(createAmbientBubble(width, height, false));
          }
          continue;
        }

        drawBubble(b, timeSec);
        nextBubbles.push(b);
      }

      const targetAmbient = ambientCount();
      const currentAmbient = nextBubbles.filter((b) => !b.reactive).length;
      for (let i = currentAmbient; i < targetAmbient; i++) {
        nextBubbles.push(createAmbientBubble(width, height, false));
      }

      bubbles = nextBubbles;
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotion) {
        drawStaticFrame();
        return;
      }
      if (rafId === null && !document.hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        drawStaticFrame();
      } else {
        startLoop();
      }
    };

    const handleThemeChange = () => {
      tintColor = readBubbleTint();
      if (reducedMotion) {
        drawStaticFrame();
      }
    };

    const handleSpawn = (event: Event) => {
      if (reducedMotion || document.hidden) return;
      const detail = (event as CustomEvent<BubbleSpawnDetail>).detail ?? {};
      const count = Math.max(1, Math.min(detail.count ?? 3, 12));
      const available = MAX_BUBBLES - bubbles.length;
      const toAdd = Math.min(count, Math.max(0, available));
      for (let i = 0; i < toAdd; i++) {
        bubbles.push(
          createReactiveBubble(width, height, detail.color, detail.speedMultiplier)
        );
      }
    };

    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);
    window.addEventListener("theme:change", handleThemeChange);
    window.addEventListener("bubble:spawn", handleSpawn);

    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
      window.removeEventListener("theme:change", handleThemeChange);
      window.removeEventListener("bubble:spawn", handleSpawn);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}

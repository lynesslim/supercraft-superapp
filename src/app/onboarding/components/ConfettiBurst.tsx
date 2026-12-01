"use client";

import { useEffect, useRef } from "react";

interface ConfettiBurstProps {
  variant?: "milestone" | "celebration";
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  opacity: number;
  shape: "rect" | "circle";
}

const COLORS = ["#a3b840", "#c8db5a", "#f3f4ec", "#facc15", "#4ade80", "#ffffff"];

export default function ConfettiBurst({ variant = "celebration" }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId = 0;
    const dpr = window.devicePixelRatio || 1;

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: Particle[] = [];

    const spawnBurst = (originX: number, originY: number, count: number, spread = 1) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4 * spread;
        const speed = (4 + Math.random() * 9) * (variant === "celebration" ? 1.15 : 0.85);
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (variant === "celebration" ? 2 : 1),
          size: 5 + Math.random() * 6,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.22,
          opacity: 1,
          shape: Math.random() > 0.35 ? "rect" : "circle",
        });
      }
    };

    const w = window.innerWidth;
    const h = window.innerHeight;

    if (variant === "milestone") {
      spawnBurst(w / 2, h * 0.38, 42, 1.1);
    } else {
      // Multi-burst celebration on final screen
      spawnBurst(w * 0.5, h * 0.42, 75, 1.3);
      const t1 = window.setTimeout(() => spawnBurst(w * 0.25, h * 0.5, 45, 1.1), 260);
      const t2 = window.setTimeout(() => spawnBurst(w * 0.75, h * 0.5, 45, 1.1), 460);
      const cleanupTimers = () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
      canvas.dataset.cleanup = "true";
      void cleanupTimers;
    }

    const gravity = 0.22;
    const drag = 0.985;

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vx *= drag;
        p.vy = p.vy * drag + gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.opacity -= variant === "celebration" ? 0.0055 : 0.009;

        if (p.opacity <= 0 || p.y > window.innerHeight + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.opacity);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "rect") {
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        animationFrameId = window.requestAnimationFrame(tick);
      }
    };

    animationFrameId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [variant]);

  return (
    <canvas
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
      ref={canvasRef}
    />
  );
}

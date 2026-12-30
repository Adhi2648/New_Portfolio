import React, { useEffect, useRef } from "react";
import { cn } from "../lib/utils";

interface ParticlesProps {
  className?: string;
  quantity?: number;
  color?: string;
  staticity?: number;
  ease?: number;
}

interface Circle {
  x: number;
  y: number;
  size: number;
  alpha: number;
  targetAlpha: number;
  dx: number;
  dy: number;
}

const remapValue = (
  value: number,
  start1: number,
  end1: number,
  start2: number,
  end2: number,
): number => {
  const remapped =
    ((value - start1) * (end2 - start2)) / (end1 - start1) + start2;
  return remapped > 0 ? remapped : 0;
};

/**
 * Optimized ambient particle canvas.
 * - Preserves exact visual appearance.
 * - Pauses automatically when scrolled offscreen or when the tab is hidden.
 * - Avoids per-particle transform resets and rgba string allocations.
 * - Ignores mobile address-bar jitter via ResizeObserver width/height guards.
 */
export const Particles: React.FC<ParticlesProps> = React.memo(
  ({ className = "", quantity = 70, color = "#10b981" }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      let width = 0;
      let height = 0;
      let rafId = 0;
      let isInView = true;
      let isTabVisible = !document.hidden;
      let circles: Circle[] = [];

      const createCircle = (): Circle => ({
        x: Math.floor(Math.random() * width),
        y: Math.floor(Math.random() * height),
        size: Math.floor(Math.random() * 2) + 0.1,
        alpha: 0,
        targetAlpha: Math.random() * 0.8 + 0.2,
        dx: (Math.random() - 0.5) * 0.2,
        dy: (Math.random() - 0.5) * 0.2,
      });

      const resetCircle = (circle: Circle) => {
        circle.x = Math.floor(Math.random() * width);
        circle.y = Math.floor(Math.random() * height);
        circle.size = Math.floor(Math.random() * 2) + 0.1;
        circle.alpha = 0;
        circle.targetAlpha = Math.random() * 0.8 + 0.2;
        circle.dx = (Math.random() - 0.5) * 0.2;
        circle.dy = (Math.random() - 0.5) * 0.2;
      };

      const resize = (nextW: number, nextH: number) => {
        if (nextW === 0 || nextH === 0) return;
        if (nextW === width && nextH === height) return;
        width = nextW;
        height = nextH;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = color;
        circles = Array.from({ length: quantity }, createCircle);
      };

      const tick = () => {
        rafId = 0;
        if (!isInView || !isTabVisible) return;

        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = color;

        for (let i = 0; i < circles.length; i++) {
          const c = circles[i];
          const closestEdge = Math.min(
            c.x - c.size,
            width - c.x - c.size,
            c.y - c.size,
            height - c.y - c.size,
          );
          const edgeFactor = remapValue(closestEdge, 0, 20, 0, 1);

          if (edgeFactor > 1) {
            c.alpha = Math.min(c.alpha + 0.02, c.targetAlpha);
          } else {
            c.alpha = c.targetAlpha * edgeFactor;
          }

          c.x += c.dx;
          c.y += c.dy;

          if (
            c.x < -c.size ||
            c.x > width + c.size ||
            c.y < -c.size ||
            c.y > height + c.size
          ) {
            resetCircle(c);
            continue;
          }

          ctx.globalAlpha = c.alpha;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        rafId = window.requestAnimationFrame(tick);
      };

      const startLoop = () => {
        if (!rafId && isInView && isTabVisible && width > 0 && height > 0) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const stopLoop = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      let idleHandle: number | undefined;
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

      const init = () => {
        resize(container.offsetWidth, container.offsetHeight);
        startLoop();
      };

      if ("requestIdleCallback" in window) {
        idleHandle = (window as Window & {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
        }).requestIdleCallback(init, { timeout: 1500 });
      } else {
        timeoutHandle = setTimeout(init, 500);
      }

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextW = Math.round(entry.contentRect.width);
        const nextH = Math.round(entry.contentRect.height);
        if (Math.abs(nextW - width) > 1 || Math.abs(nextH - height) > 1) {
          resize(nextW, nextH);
        }
      });
      resizeObserver.observe(container);

      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          isInView = Boolean(entries[0]?.isIntersecting);
          if (isInView) {
            startLoop();
          } else {
            stopLoop();
          }
        },
        { threshold: 0 },
      );
      intersectionObserver.observe(container);

      const onVisibilityChange = () => {
        isTabVisible = !document.hidden;
        if (isTabVisible) {
          startLoop();
        } else {
          stopLoop();
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);

      return () => {
        stopLoop();
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        document.removeEventListener("visibilitychange", onVisibilityChange);
        if (idleHandle !== undefined && "cancelIdleCallback" in window) {
          (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(
            idleHandle,
          );
        }
        if (timeoutHandle !== undefined) {
          clearTimeout(timeoutHandle);
        }
      };
    }, [color, quantity]);

    return (
      <div
        className={cn("pointer-events-none", className)}
        ref={containerRef}
        aria-hidden="true"
      >
        <canvas ref={canvasRef} />
      </div>
    );
  },
);

Particles.displayName = "Particles";

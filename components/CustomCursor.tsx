import React, { useEffect, useRef } from "react";

const INTERACTIVE_SELECTOR = "a, button, input, textarea, [role='button']";

/**
 * Zero-GSAP GPU-composited custom cursor.
 * Skips all listeners on touch/coarse-pointer devices, < 1024px viewports,
 * and when prefers-reduced-motion is enabled.
 */
export const CustomCursor: React.FC = React.memo(() => {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor) return;

    const eligible = window.matchMedia(
      "(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    if (!eligible.matches) return;

    let rafId = 0;
    let pointerX = -100;
    let pointerY = -100;
    let hasMoved = false;
    let pressTimer = 0;

    const flush = () => {
      rafId = 0;
      cursor.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0) translate(-50%, -50%)`;
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (!hasMoved) {
        hasMoved = true;
        cursor.style.opacity = "1";
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const onPointerOver = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const hovering = Boolean(target?.closest(INTERACTIVE_SELECTOR));
      cursor.dataset.hover = hovering ? "true" : "false";
    };

    const onPointerDown = () => {
      cursor.dataset.press = "true";
    };

    const onPointerUp = (e: PointerEvent) => {
      window.clearTimeout(pressTimer);
      pressTimer = window.setTimeout(() => {
        cursor.dataset.press = "false";
        const target = e.target as HTMLElement | null;
        if (!target?.isConnected || !target.closest(INTERACTIVE_SELECTOR)) {
          cursor.dataset.hover = "false";
        }
      }, 60);
    };

    const onLeaveDocument = () => {
      cursor.style.opacity = "0";
      hasMoved = false;
    };

    const onEnterDocument = () => {
      if (hasMoved) cursor.style.opacity = "1";
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerover", onPointerOver, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeaveDocument);
    document.documentElement.addEventListener("mouseenter", onEnterDocument);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(pressTimer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerover", onPointerOver);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.documentElement.removeEventListener("mouseleave", onLeaveDocument);
      document.documentElement.removeEventListener("mouseenter", onEnterDocument);
    };
  }, []);

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="custom-cursor-dot fixed top-0 left-0 w-3 h-3 pointer-events-none z-[10000] hidden lg:block mix-blend-difference"
    />
  );
});

CustomCursor.displayName = "CustomCursor";

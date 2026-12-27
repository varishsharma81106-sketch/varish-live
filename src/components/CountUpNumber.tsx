"use client";

import { useEffect, useState } from "react";

interface CountUpNumberProps {
  value: number;
  durationMs?: number;
  delayMs?: number;
  className?: string;
}

/**
 * Counts from 0 to `value` on mount and lands exactly on `value`. Reduced
 * motion shows the final number immediately.
 */
export function CountUpNumber({
  value,
  durationMs = 900,
  delayMs = 0,
  className,
}: CountUpNumberProps) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const safeValue = Number.isFinite(value)
      ? Math.max(0, Math.round(value))
      : 0;
    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId: number | null = null;
    let timerId: number | null = null;
    let cancelled = false;

    const scheduleFrame = (callback: FrameRequestCallback) => {
      if (typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(callback);
      } else {
        timerId = window.setTimeout(() => callback(performance.now()), 0);
      }
    };

    const clearScheduled = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    if (prefersReducedMotion || safeValue === 0 || durationMs <= 0) {
      scheduleFrame(() => {
        if (!cancelled) {
          setDisplay(safeValue);
        }
      });
      return () => {
        cancelled = true;
        clearScheduled();
      };
    }

    const start = performance.now();
    const tick = (now: number) => {
      if (cancelled) {
        return;
      }
      const progress = Math.min(1, Math.max(0, (now - start) / durationMs));
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(safeValue * eased));
      if (progress < 1) {
        scheduleFrame(tick);
      } else {
        setDisplay(safeValue);
      }
    };

    if (delayMs > 0) {
      timerId = window.setTimeout(() => {
        timerId = null;
        scheduleFrame(tick);
      }, delayMs);
    } else {
      scheduleFrame(tick);
    }

    return () => {
      cancelled = true;
      clearScheduled();
    };
  }, [value, durationMs, delayMs]);

  return <span className={className}>{display}</span>;
}

"use client";

import { useEffect, useRef, useState } from "react";

import { formatCurrency } from "@/utils/format";

import { cn } from "./kit";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * Counts up to `value` (from 0 on first render, from the previous value after).
 * Pass `format` for non-currency numbers, e.g. format={Math.round}.
 */
export function AnimatedNumber({ value, format = formatCurrency, duration = 900 }) {
  const target = Number(value || 0);
  const [display, setDisplay] = useState(0);
  const currentRef = useRef(0);

  useEffect(() => {
    const from = currentRef.current;
    const length = prefersReducedMotion() || from === target ? 0 : duration;
    const start = performance.now();
    let frame;

    const tick = (now) => {
      const progress = length === 0 ? 1 : Math.min(1, (now - start) / length);
      const next = progress === 1 ? target : from + (target - from) * easeOutCubic(progress);

      currentRef.current = next;
      setDisplay(next);

      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return format(display);
}

/**
 * A bar fill that grows from 0 to `percent` (and glides between values).
 * Renders a block <span>; size it with className/style like a normal fill.
 */
export function GrowBar({ percent, className, style, delay = 0 }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    // Two frames: let the 0% width paint first so the transition runs.
    let inner;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(Math.max(0, Math.min(100, percent))));
    });

    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [percent]);

  return (
    <span
      className={cn(
        "block h-full transition-[width] duration-700 ease-out motion-reduce:transition-none",
        className,
      )}
      style={{ ...style, width: `${shown}%`, transitionDelay: `${delay}ms` }}
    />
  );
}

/** Inline style for staggered "rise in" entries (pair with className="animate-rise"). */
export const riseDelay = (index, step = 60) => ({ animationDelay: `${index * step}ms` });

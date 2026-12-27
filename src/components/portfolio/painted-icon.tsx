"use client";

import { useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useScrollReveal } from "../forest/use-scroll-reveal";
import type { LucideIcon } from "lucide-react";

/**
 * A hand-painted icon — springs in like a dab of impasto and its
 * strokes draw themselves, one by one, as though being inked in.
 */
export function PaintedIcon({
  icon: Icon,
  iconClassName = "h-5 w-5",
  className = "",
  delay = 0,
}: {
  icon: LucideIcon;
  iconClassName?: string;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const state = useScrollReveal(ref);
  const inView = state !== "hidden";

  return (
    <motion.span
      ref={ref}
      aria-hidden="true"
      initial={false}
      animate={
        inView || reduce
          ? { scale: 1, rotate: 0, opacity: 1 }
          : { scale: 0.4, rotate: -14, opacity: 0 }
      }
      transition={
        reduce || !inView
          ? { duration: 0 }
          : { duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.15 + Math.min(delay, 0.2) }
      }
      className={`icon-draw inline-grid place-items-center ${
        inView ? "icon-draw-run" : ""
      } ${className}`}
    >
      <Icon className={iconClassName} />
    </motion.span>
  );
}

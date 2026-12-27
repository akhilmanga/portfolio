"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { useScrollReveal } from "../forest/use-scroll-reveal";

export function Counter({
  value,
  prefix = "",
  suffix = "",
  className,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const state = useScrollReveal(ref);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const write = (n: number) => {
      el.textContent = `${prefix}${Math.round(n).toLocaleString("en-US")}${suffix}`;
    };
    if (reduce) {
      write(value);
      return;
    }
    if (state === "hidden") {
      write(0);
      return;
    }
    if (state === "visible") {
      const controls = animate(0, value, {
        duration: 1,
        delay: 0.15,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: write,
      });
      return () => controls.stop();
    }
  }, [state, value, prefix, suffix, reduce]);

  return (
    <span ref={ref} className={className}>
      {prefix}0{suffix}
    </span>
  );
}

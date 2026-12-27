"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { observeScrollReveal } from "../forest/use-scroll-reveal";

export function Reveal({
  children,
  delay = 0,
  y = 28,
  className,
  once = false,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  once?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: Animation | null = null;
    let completed = false;

    const clear = () => {
      animation?.cancel();
      animation = null;
      el.style.removeProperty("opacity");
      el.style.removeProperty("transform");
    };

    const stop = observeScrollReveal(el, (state, immediate) => {
      if (media.matches || immediate && state === "visible") {
        clear();
        if (state === "visible") completed = true;
        return;
      }

      if (state === "hidden") {
        if (once && completed) return;
        clear();
        el.style.opacity = "0";
        return;
      }

      if (once && completed) return;
      clear();
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      const section = el.closest("section");
      const heading = section?.querySelector<HTMLElement>("[data-section-heading]");
      let wait = Math.min(delay, mobile ? 0.12 : 0.24);

      // Let the section heading lead when it and the content enter together.
      if (heading) {
        const started = Number(heading.dataset.revealStarted || 0);
        const elapsed = started ? (performance.now() - started) / 1000 : Infinity;
        if (elapsed < 0.2) wait += 0.2 - elapsed;
      }

      animation = el.animate(
        [
          { opacity: 0, transform: `translateY(${mobile ? Math.min(y, 18) : y}px)` },
          { opacity: 1, transform: "translateY(0)" },
        ],
        {
          duration: mobile ? 550 : 700,
          delay: wait * 1000,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        }
      );
      completed = true;
    });

    const onChange = () => {
      if (media.matches) clear();
    };
    media.addEventListener("change", onChange);

    return () => {
      stop();
      media.removeEventListener("change", onChange);
      clear();
    };
  }, [delay, y, once]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

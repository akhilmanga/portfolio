"use client";

import { useEffect, useState, type RefObject } from "react";

export type RevealState = "initial" | "hidden" | "visible";

/**
 * Reveal content once it enters the lower part of the viewport.
 * Reset only after it has completely left, so returning to a section
 * replays its sequence without flickering near the trigger point.
 */
export function observeScrollReveal(
  el: HTMLElement,
  onChange: (state: "hidden" | "visible", immediate: boolean) => void
) {
  const mobile = window.matchMedia("(max-width: 767px)").matches;
  let visible = false;

  const enter = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      if (!visible) {
        visible = true;
        onChange("visible", false);
      }
    },
    {
      rootMargin: mobile ? "0px 0px -8% 0px" : "0px 0px -12% 0px",
      threshold: 0,
    }
  );

  const viewport = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) {
        const rect = el.getBoundingClientRect();
        if (rect.top >= window.innerHeight || rect.bottom <= 0) {
          if (visible || el.dataset.revealInitialized !== "true") {
            visible = false;
            onChange("hidden", true);
          }
        }
      }
      el.dataset.revealInitialized = "true";
    },
    { threshold: 0 }
  );

  const showFocused = () => {
    visible = true;
    onChange("visible", true);
  };
  el.addEventListener("focusin", showFocused);

  // The final content may sit close to the bottom of the page.
  const checkBottom = () => {
    const atBottom =
      window.innerHeight + window.scrollY >=
      document.documentElement.scrollHeight - 4;
    if (!atBottom || visible) return;
    const rect = el.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < window.innerHeight) {
      visible = true;
      onChange("visible", false);
    }
  };
  window.addEventListener("scroll", checkBottom, { passive: true });

  viewport.observe(el);
  enter.observe(el);
  checkBottom();

  return () => {
    enter.disconnect();
    viewport.disconnect();
    el.removeEventListener("focusin", showFocused);
    window.removeEventListener("scroll", checkBottom);
    delete el.dataset.revealInitialized;
  };
}

export function useScrollReveal(ref: RefObject<HTMLElement | null>) {
  const [state, setState] = useState<RevealState>("initial");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observeScrollReveal(el, (next) => setState(next));
  }, [ref]);
  return state;
}

"use client";

import { useEffect } from "react";

export function ForestScrollMotion() {
  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
      ([{ gsap }, { ScrollTrigger }]) => {
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);
        const mm = gsap.matchMedia();

        mm.add("(prefers-reduced-motion: no-preference)", () => {
          gsap.utils.toArray<HTMLElement>("[data-forest-parallax]").forEach((el) => {
            const amount = Number(el.dataset.forestParallax || 30);
            gsap.fromTo(
              el,
              { y: -amount },
              {
                y: amount,
                ease: "none",
                scrollTrigger: {
                  trigger: el.parentElement,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.8,
                },
              }
            );
          });

          const timeline = document.querySelector<HTMLElement>(".experience-progress");
          if (timeline) {
            gsap.fromTo(
              timeline,
              { scaleY: 0 },
              {
                scaleY: 1,
                transformOrigin: "top center",
                ease: "none",
                scrollTrigger: {
                  trigger: timeline.parentElement,
                  start: "top 75%",
                  end: "bottom 65%",
                  scrub: 0.6,
                },
              }
            );
          }

          gsap.utils.toArray<HTMLElement>(".forest-divider").forEach((el) => {
            gsap.fromTo(
              el.querySelectorAll(".forest-divider-line"),
              { scaleX: 0 },
              {
                scaleX: 1,
                duration: 1.3,
                ease: "power3.out",
                scrollTrigger: { trigger: el, start: "top 95%", once: true },
              }
            );
          });

          const refresh = () => ScrollTrigger.refresh();
          window.addEventListener("load", refresh, { once: true });
          return () => window.removeEventListener("load", refresh);
        });

        cleanup = () => mm.revert();
      }
    );

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return null;
}

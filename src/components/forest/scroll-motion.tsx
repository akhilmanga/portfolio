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
          const mobile = window.matchMedia("(max-width: 767px)").matches;
          const intensity = mobile ? 0.5 : 1;

          gsap.utils.toArray<HTMLElement>("[data-forest-parallax]").forEach((el) => {
            const amount = Number(el.dataset.forestParallax || 30) * intensity;
            gsap.fromTo(
              el,
              { y: -amount },
              {
                y: amount,
                ease: "none",
                scrollTrigger: {
                  trigger: el.closest("section") ?? el.parentElement,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.25,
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
                  start: "top 80%",
                  end: "bottom 65%",
                  scrub: 0.2,
                },
              }
            );
          }

          gsap.utils.toArray<HTMLElement>(".forest-divider").forEach((el) => {
            const lines = el.querySelectorAll(".forest-divider-line");
            const leaf = el.querySelector(".forest-divider-center");
            const tl = gsap.timeline({
              scrollTrigger: {
                trigger: el,
                start: "top 98%",
                end: "center 55%",
                scrub: 0.2,
              },
            });
            tl.fromTo(lines, { scaleX: 0 }, { scaleX: 1, ease: "none" }, 0);
            if (leaf) {
              tl.fromTo(leaf, { opacity: 0.25 }, { opacity: 1, ease: "none" }, 0);
            }
          });

          const refresh = () => ScrollTrigger.refresh();
          window.addEventListener("load", refresh, { once: true });
          void document.fonts.ready.then(() => {
            if (!cancelled) refresh();
          });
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

"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Reveal({
  children,
  delay = 0,
  y = 28,
  className,
  once = true,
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
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import("gsap").then(({ gsap }) => {
      if (cancelled) return;
      let tween: ReturnType<typeof gsap.fromTo> | null = null;

      const show = () => {
        tween?.kill();
        if (media.matches) {
          gsap.set(el, { clearProps: "opacity,transform" });
          return;
        }
        tween = gsap.fromTo(
          el,
          { opacity: 0, y, rotateX: 4, transformPerspective: 1000 },
          {
            opacity: 1,
            y: 0,
            rotateX: 0,
            duration: 0.8,
            delay: Math.min(delay, 0.3),
            ease: "power3.out",
            clearProps: "opacity,transform",
          }
        );
      };

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            show();
            if (once) observer.disconnect();
          }
        },
        { rootMargin: "0px 0px -40px 0px" }
      );
      observer.observe(el);

      const onChange = () => {
        if (media.matches) {
          tween?.kill();
          gsap.set(el, { clearProps: "opacity,transform" });
        }
      };
      media.addEventListener("change", onChange);
      cleanup = () => {
        observer.disconnect();
        media.removeEventListener("change", onChange);
        tween?.kill();
        gsap.set(el, { clearProps: "opacity,transform" });
      };
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [delay, y, once]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

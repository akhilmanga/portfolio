"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { FileText, ChevronDown } from "lucide-react";
import { profile } from "@/lib/data";
import { PaintButton } from "./paint-button";
import { useResumeViewer } from "./resume-viewer";
import { ForestScene } from "../forest/forest-scene";
import { ForestImage } from "../forest/forest-image";

export function Hero() {
  const { openResume } = useResumeViewer();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  const contentY = useTransform(scrollYProgress, [0, 0.8], [0, -90]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.12, 0.72], [1, 1, 0]);
  const cueOpacity = useTransform(scrollYProgress, [0, 0.18], [1, 0]);
  const leftX = useTransform(scrollYProgress, [0, 1], ["0%", "-22%"]);
  const rightX = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const foliageY = useTransform(scrollYProgress, [0, 1], [0, 70]);

  return (
    <section
      ref={ref}
      id="top"
      aria-label="Introduction"
      className="forest-hero relative flex min-h-svh flex-col overflow-hidden"
    >
      <ForestScene kind="hero" />
      <div aria-hidden="true" className="forest-hero-shade pointer-events-none absolute inset-0 z-[1]" />

      <motion.div
        aria-hidden="true"
        className="forest-hero-foliage forest-hero-foliage-left"
        style={reduce ? undefined : { x: leftX, y: foliageY }}
      >
        <ForestImage name="foliage-left" sizes="(max-width: 767px) 45vw, 25vw" />
      </motion.div>
      <motion.div
        aria-hidden="true"
        className="forest-hero-foliage forest-hero-foliage-right"
        style={reduce ? undefined : { x: rightX, y: foliageY }}
      >
        <ForestImage name="foliage-right" sizes="(max-width: 767px) 45vw, 25vw" />
      </motion.div>

      <motion.div
        className="hero-copy relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center px-5 pb-28 pt-32 text-center sm:px-8"
        style={reduce ? undefined : { y: contentY, opacity: contentOpacity }}
      >
        <p className="hero-enter hero-enter-0 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.3em] text-haze">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 rounded-[60%_40%_55%_45%] bg-rust/90"
          />
          {profile.availability}
        </p>

        <h1 className="forest-title mt-6 w-full font-display text-[17vw] font-medium leading-[0.95] tracking-tight text-cream sm:text-7xl md:text-8xl lg:text-[7.5rem]">
          <span className="inline-block overflow-hidden pb-3 align-bottom">
            <span className="hero-title-enter hero-enter-1 inline-block">
              Akhil&nbsp;
            </span>
          </span>
          <span className="inline-block overflow-hidden pb-3 align-bottom">
            <span className="hero-title-enter hero-enter-2 inline-block font-medium italic text-haze">
              Manga
            </span>
          </span>
        </h1>

        <p className="hero-enter hero-enter-3 mt-6 max-w-2xl font-display text-xl italic leading-snug text-haze sm:text-2xl">
          {profile.heroLine}
        </p>

        <p className="hero-enter hero-enter-4 mt-5 max-w-xl text-[15px] leading-relaxed text-ink sm:text-base">
          {profile.heroSub}
        </p>

        <div className="hero-enter hero-enter-5 mt-10">
          <PaintButton
            onClick={openResume}
            className="group px-9 py-4 text-base"
            ariaLabel="Open resume"
          >
            <FileText
              className="h-4.5 w-4.5 transition-transform duration-300 group-hover:-rotate-6"
              aria-hidden="true"
            />
            Resume
          </PaintButton>
        </div>
      </motion.div>

      <motion.a
        href="#about"
        aria-label="Scroll to the About section"
        className="absolute bottom-7 left-1/2 z-10 -translate-x-1/2 text-haze transition-colors hover:text-cream"
        style={reduce ? undefined : { opacity: cueOpacity }}
      >
        <span className="scroll-cue-dot block">
          <ChevronDown className="h-6 w-6" aria-hidden="true" />
        </span>
      </motion.a>
    </section>
  );
}

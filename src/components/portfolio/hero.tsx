"use client";

import { motion, useReducedMotion } from "framer-motion";
import { FileText, ChevronDown } from "lucide-react";
import { profile } from "@/lib/data";
import { PaintButton } from "./paint-button";
import { useResumeViewer } from "./resume-viewer";
import { ForestScene } from "../forest/forest-scene";
import { ForestImage } from "../forest/forest-image";

const easeOut = [0.21, 0.65, 0.16, 1] as const;

export function Hero() {
  const { openResume } = useResumeViewer();
  const reduce = useReducedMotion();

  return (
    <section
      id="top"
      aria-label="Introduction"
      className="forest-hero relative flex min-h-svh flex-col overflow-hidden"
    >
      <ForestScene kind="hero" />
      <div aria-hidden="true" className="forest-hero-shade pointer-events-none absolute inset-0 z-[1]" />

      <div aria-hidden="true" className="forest-hero-foliage forest-hero-foliage-left">
        <ForestImage name="foliage-left" sizes="(max-width: 767px) 45vw, 25vw" />
      </div>
      <div aria-hidden="true" className="forest-hero-foliage forest-hero-foliage-right">
        <ForestImage name="foliage-right" sizes="(max-width: 767px) 45vw, 25vw" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center px-5 pb-28 pt-32 text-center sm:px-8">
        <motion.p
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: easeOut }}
          className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.3em] text-haze"
        >
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 rounded-[60%_40%_55%_45%] bg-rust/90"
          />
          {profile.availability}
        </motion.p>

        <h1 className="forest-title mt-6 w-full font-display text-[17vw] font-medium leading-[0.95] tracking-tight text-cream sm:text-7xl md:text-8xl lg:text-[7.5rem]">
          <span className="inline-block overflow-hidden pb-3 align-bottom">
            <motion.span
              className="inline-block"
              initial={false}
              animate={reduce ? { y: 0 } : { y: ["18%", "0%"] }}
              transition={{ duration: 0.8, ease: easeOut }}
            >
              Akhil&nbsp;
            </motion.span>
          </span>
          <span className="inline-block overflow-hidden pb-3 align-bottom">
            <motion.span
              className="inline-block font-medium italic text-haze"
              initial={false}
              animate={reduce ? { y: 0 } : { y: ["18%", "0%"] }}
              transition={{ duration: 0.8, delay: 0.08, ease: easeOut }}
            >
              Manga
            </motion.span>
          </span>
        </h1>

        <motion.p
          initial={false}
          className="mt-6 max-w-2xl font-display text-xl italic leading-snug text-haze sm:text-2xl"
        >
          {profile.heroLine}
        </motion.p>

        <motion.p
          initial={false}
          className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink sm:text-base"
        >
          {profile.heroSub}
        </motion.p>

        <motion.div initial={false} className="mt-10">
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
        </motion.div>
      </div>

      <a
        href="#about"
        aria-label="Scroll to the About section"
        className="absolute bottom-7 left-1/2 z-10 -translate-x-1/2 text-haze transition-colors hover:text-cream"
      >
        <span className="scroll-cue-dot block">
          <ChevronDown className="h-6 w-6" aria-hidden="true" />
        </span>
      </a>
    </section>
  );
}

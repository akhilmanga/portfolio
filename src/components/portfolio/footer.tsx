"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ForestEdges } from "../forest/decorations";
import { ForestImage } from "../forest/forest-image";

export function Footer() {
  const [pulse, setPulse] = useState(0);
  const reduce = useReducedMotion();

  return (
    <footer className="footer-ground relative z-[2] mt-auto overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 opacity-45">
        <ForestImage name="rainforest" className="forest-background forest-grade-rainforest" />
      </div>
      <div aria-hidden="true" className="forest-footer-shade" />
      <ForestEdges variant="canopy" />

      <div className="relative z-10 mx-auto flex min-h-[52vh] w-full max-w-6xl flex-col items-center justify-center px-6 py-14 sm:min-h-[80vh] sm:px-8 sm:py-28">
        <motion.button
          type="button"
          aria-label="Akhil Manga"
          onClick={() => setPulse((v) => v + 1)}
          className="forest-footer-name w-full cursor-pointer rounded-2xl font-display text-[12vw] font-medium leading-none tracking-tight text-cream lg:text-[8.5rem]"
          initial={false}
          whileInView={reduce ? undefined : { y: [24, 0] }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: [0.21, 0.65, 0.16, 1] }}
        >
          AKHIL <span className="ml-[0.18em] italic text-haze">MANGA</span>
          {pulse > 0 && !reduce && (
            <motion.span
              key={pulse}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[50%] border border-moss/60"
              initial={{ opacity: 0.8, scale: 0.65 }}
              animate={{ opacity: 0, scale: 1.2 }}
              transition={{ duration: 1.2, ease: "easeOut" }}
            />
          )}
        </motion.button>
      </div>
    </footer>
  );
}

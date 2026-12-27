"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

export function ForestMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

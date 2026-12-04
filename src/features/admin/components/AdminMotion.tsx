"use client";

import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Loads the features after first paint, as a chunk of their own. */
const loadFeatures = () => import("./motionFeatures").then((module) => module.default);

/**
 * The admin's one motion setup (D51, part 5). `LazyMotion` with `strict` means only the small `m`
 * components can be used, and the features arrive asynchronously, so they cost nothing at first
 * paint. `reducedMotion="user"` follows the visitor's setting: movement and layout animation are
 * off for someone who asked for less motion.
 *
 * Admin only: it is mounted by `AdminShell`, which no public page imports.
 */
export function AdminMotion({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: "easeOut" }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

type MotionProvidersProps = {
  children: ReactNode;
};

export function MotionProviders({ children }: MotionProvidersProps) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

"use client";

import { inView } from "motion";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { cn } from "@/components/utils/cn";

export interface RevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

export function Reveal({ children, delay = 0, y = 24, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    // Never hide content that was already visible before hydration.
    if (!element || !motion.matches || element.getBoundingClientRect().top < window.innerHeight)
      return;

    const animation = element.animate(
      [
        { opacity: 0, transform: `translateY(${y}px)` },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: 600,
        delay: delay * 1000,
        easing: "cubic-bezier(0.21, 0.47, 0.32, 0.98)",
        fill: "backwards",
      },
    );
    animation.pause();
    const stop = inView(element, () => animation.play());
    function cancel() {
      stop();
      animation.cancel();
    }
    motion.addEventListener("change", cancel);
    element.addEventListener("focusin", cancel);
    return () => {
      motion.removeEventListener("change", cancel);
      element.removeEventListener("focusin", cancel);
      cancel();
    };
  }, [delay, y]);

  return (
    <div ref={ref} className={className ? cn(className) : undefined}>
      {children}
    </div>
  );
}

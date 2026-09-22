"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function StaggerChildren({
  children,
  className,
  stagger = 0.08,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // "idle" renders visible (no JS / already on screen); only below-fold
  // content is hidden ("pending") until it scrolls into view.
  const [phase, setPhase] = useState<"idle" | "pending" | "in">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    setPhase("pending");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPhase("in");
          io.disconnect();
        }
      },
      { rootMargin: "-60px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || phase !== "in") return;
    const items = el.children;
    for (let i = 0; i < items.length; i++) {
      (items[i] as HTMLElement).style.transitionDelay = `${i * stagger}s`;
    }
  }, [phase, stagger]);

  return (
    <div ref={ref} className={className} data-stagger={phase}>
      {children}
    </div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

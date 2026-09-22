"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type As = "div" | "section" | "article";

export function FadeIn({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: As;
}) {
  const ref = useRef<HTMLElement | null>(null);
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
      { rootMargin: "-80px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const Tag = as;
  return (
    <Tag
      ref={ref as never}
      className={className}
      data-reveal={phase}
      style={delay ? ({ ["--reveal-delay"]: `${delay * 1000}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}

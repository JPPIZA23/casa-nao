"use client";

import { useEffect, useRef, useState } from "react";
import { prefersDataSaving, usePrefersReducedMotion } from "./preferences";

type Props = { src: string; poster: string };

/**
 * Attaches the hero clip only after load, on portrait viewports, without
 * reduced-motion or data-saving preferences. Pauses when offscreen or hidden
 * and exposes a pause control (autoplay longer than 5 s).
 */
export function HeroVideoEnhancement({ src, poster }: Props) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced) {
      setEnabled(false);
      return;
    }
    const portrait = window.matchMedia("(orientation: portrait)").matches;
    if (!portrait || prefersDataSaving()) return;
    const start = () => setEnabled(true);
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, [reduced]);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const sync = (inView: boolean) => {
      if (inView && !document.hidden && !paused) void el.play().catch(() => undefined);
      else el.pause();
    };
    let inView = true;
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync(inView);
    });
    io.observe(el);
    const onVis = () => sync(inView);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, paused]);

  if (!enabled) return null;

  return (
    <>
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden
        onPlaying={() => setVisible(true)}
        onError={() => setEnabled(false)}
        className={
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-700 " +
          (visible ? "opacity-100" : "opacity-0")
        }
      />
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        className="absolute bottom-6 right-6 z-10 h-11 min-w-11 rounded-full border border-bg/50 bg-ink/30 px-3 text-bg text-xs tracking-label backdrop-blur-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
      >
        {paused ? "Reproducir video" : "Pausar video"}
      </button>
    </>
  );
}

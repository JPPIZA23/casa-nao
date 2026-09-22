"use client";

import { useEffect, useRef, useState } from "react";

type Props = { src: string };

/** Load immediately on every viewport; pause only while offscreen or hidden. */
export function HeroVideoEnhancement({ src }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [needsPlay, setNeedsPlay] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let active = true;
    let inView = true;
    el.muted = true;
    const sync = () => {
      if (inView && !document.hidden) {
        void el.play().catch((error: unknown) => {
          if (active && inView && !document.hidden &&
              !(error instanceof DOMException && error.name === "AbortError")) {
            setNeedsPlay(true);
          }
        });
      } else {
        el.pause();
      }
    };
    sync();
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [src]);

  const play = () => {
    const el = ref.current;
    if (!el) return;
    if (el.error) el.load();
    void el.play().catch(() => setNeedsPlay(true));
  };

  return (
    <>
      <video
        ref={ref}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden
        onPlaying={() => setNeedsPlay(false)}
        onError={() => setNeedsPlay(true)}
        className="absolute inset-0 h-full w-full bg-ink object-cover"
      />
      {needsPlay && (
        <button
          type="button"
          onClick={play}
          className="absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-full border border-bg/70 bg-ink/60 px-5 py-3 font-sans text-xs text-bg tracking-label"
        >
          Reproducir video
        </button>
      )}
    </>
  );
}

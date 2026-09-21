"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/media/preferences";

type Props = {
  image: { src: string; alt: string };
  video?: { src: string; poster: string; title: string };
  view: string;
  name: string;
  detail: string;
  sizes?: string;
};

/**
 * The still is always visible. Video is mounted only on intent: hover on
 * precise pointers (unless reduced motion) or the explicit play button,
 * which works for touch and keyboard.
 */
export function RoomCard({
  image,
  video,
  view,
  name,
  detail,
  sizes = "(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw",
}: Props) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  const [mounted, setMounted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !mounted) return;
    if (playing) void el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [mounted, playing]);

  const start = () => {
    setMounted(true);
    setPlaying(true);
  };

  const hoverCapable = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  return (
    <div
      className="group relative aspect-[4/5] overflow-hidden rounded-2xl bg-sand"
      onMouseEnter={() => {
        if (video && !reduced && hoverCapable()) start();
      }}
      onMouseLeave={() => {
        if (video && hoverCapable()) setPlaying(false);
      }}
    >
      <Image
        src={image.src}
        alt={image.alt}
        fill
        sizes={sizes}
        quality={70}
        className="object-cover"
      />
      {video && mounted ? (
        <video
          ref={ref}
          src={video.src}
          poster={video.poster}
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden
          onPlaying={() => setShowVideo(true)}
          className={
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-500 " +
            (showVideo && playing ? "opacity-100" : "opacity-0")
          }
        />
      ) : null}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 p-5 text-bg">
        <p className="tracking-label text-[10px] text-bg/80">{view || "Habitación"}</p>
        <h3 className="font-display text-2xl mt-1">{name}</h3>
        <p className="text-sm text-bg/80 mt-1">{detail}</p>
      </div>
      {video ? (
        <button
          type="button"
          onClick={() => (playing ? setPlaying(false) : start())}
          aria-pressed={playing}
          aria-label={`${playing ? "Pausar" : "Reproducir"} video: ${video.title}`}
          className="absolute top-4 right-4 h-11 w-11 rounded-full border border-bg/50 bg-ink/35 text-bg backdrop-blur-sm flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
        >
          <span aria-hidden className="text-sm">
            {playing ? "❚❚" : "▶"}
          </span>
        </button>
      ) : null}
    </div>
  );
}

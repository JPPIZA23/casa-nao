"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

type NightSlide = { src: string; alt: string };

/**
 * Mounts only the current slide; neighbors are mounted after the first
 * interaction so a passive visit downloads a single image.
 */
export function NightCarousel({ slides }: { slides: NightSlide[] }) {
  const [active, setActive] = useState(0);
  const [interacted, setInteracted] = useState(false);
  const count = slides.length;

  const go = (index: number) => {
    setInteracted(true);
    setActive((index + count) % count);
  };

  const mounted = new Set([active]);
  if (interacted) {
    mounted.add((active + 1) % count);
    mounted.add((active - 1 + count) % count);
  }

  return (
    <div
      className="relative w-full h-[70svh] min-h-[460px] md:min-h-[620px] overflow-hidden"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Fotos de la casa de noche"
    >
      {slides.map((slide, index) =>
        mounted.has(index) ? (
          <div
            key={slide.src}
            className={cn(
              "absolute inset-0 transition-opacity duration-500",
              index === active ? "opacity-100" : "opacity-0 pointer-events-none",
            )}
            aria-hidden={index !== active}
          >
            <Image
              src={slide.src}
              alt={slide.alt}
              fill
              sizes="100vw"
              quality={70}
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-ink/10 to-transparent" />
          </div>
        ) : null,
      )}

      <p className="sr-only" aria-live="polite">
        Imagen {active + 1} de {count}: {slides[active]?.alt}
      </p>

      <button
        type="button"
        onClick={() => go(active - 1)}
        className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full border border-bg/35 bg-ink/30 text-bg text-2xl backdrop-blur-sm hover:bg-ink/45 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
        aria-label="Imagen anterior"
      >
        ‹
      </button>
      <button
        type="button"
        onClick={() => go(active + 1)}
        className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full border border-bg/35 bg-ink/30 text-bg text-2xl backdrop-blur-sm hover:bg-ink/45 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
        aria-label="Siguiente imagen"
      >
        ›
      </button>

      <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-1 px-6">
        {slides.map((slide, index) => (
          <button
            key={slide.src}
            type="button"
            onClick={() => go(index)}
            className="h-11 px-1 flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
            aria-label={`Ir a imagen ${index + 1}`}
            aria-current={index === active || undefined}
          >
            <span
              className={cn(
                "block h-1.5 rounded-full transition-all",
                index === active ? "w-9 bg-bg" : "w-4 bg-bg/45 hover:bg-bg/65",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";

type Tour = { id: string; label: string; description: string; src: string; poster: string };

/**
 * Portrait player (the footage is 1080×1920) with the description beside it.
 * Only the selected clip is mounted and it downloads after the visitor
 * presses play (`preload="none"`).
 */
export function TourVirtualClient({ tours }: { tours: Tour[] }) {
  const [activeId, setActiveId] = useState(tours[0]?.id ?? "");
  const active = tours.find((t) => t.id === activeId) ?? tours[0];
  if (!active) return null;

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,360px)_1fr] md:items-start">
      <div className="mx-auto w-full max-w-[360px] aspect-[9/16] max-h-[80svh] rounded-2xl overflow-hidden bg-ink border border-bg/10">
        <video
          key={active.id}
          src={active.src}
          poster={active.poster}
          controls
          playsInline
          preload="none"
          aria-label={`Video: ${active.label}`}
          className="h-full w-full object-contain bg-ink"
        />
      </div>
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Elegir ambiente">
          {tours.map((tour) => (
            <button
              key={tour.id}
              type="button"
              onClick={() => setActiveId(tour.id)}
              aria-pressed={tour.id === active.id}
              className={
                "min-h-11 tracking-label text-xs rounded-full px-4 py-2 border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg " +
                (tour.id === active.id
                  ? "bg-bg text-ink border-bg"
                  : "border-bg/30 text-bg/80 hover:border-bg/70")
              }
            >
              {tour.label}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <h2 className="font-display text-2xl">{active.label}</h2>
          <p className="mt-2 text-bg/70 max-w-prose">{active.description}</p>
        </div>
      </div>
    </div>
  );
}

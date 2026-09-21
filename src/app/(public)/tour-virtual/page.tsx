import type { Metadata } from "next";
import { tours, videos } from "@/content/media";
import { posterUrl } from "@/components/media/poster";
import { TourVirtualClient } from "./TourVirtualClient";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Recorrido en video",
  description:
    "Recorre en video el exterior, el balcón y la habitación principal de CASA NAO en El Ñuro, Piura.",
  alternates: { canonical: "/tour-virtual" },
};

const items = tours.map((t) => ({
  id: t.id,
  label: t.label,
  description: t.description,
  src: videos[t.video].src,
  poster: posterUrl(videos[t.video].posterId, 420),
}));

export default function TourVirtualPage() {
  return (
    <div className="pt-24 pb-24 bg-ink text-bg">
      <div className="mx-auto max-w-6xl px-6">
        <header className="mb-10">
          <p className="tracking-label text-xs text-bg/60 mb-3">Recorrido en video</p>
          <h1 className="text-4xl md:text-5xl font-display">Explora cada ambiente.</h1>
        </header>
        <TourVirtualClient tours={items} />
      </div>
    </div>
  );
}

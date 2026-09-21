import type { Metadata } from "next";
import { Lightbox } from "@/components/media/Lightbox";
import { galleryGroups, imagesByCategory } from "@/content/media";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Galería",
  description:
    "Fotografías de CASA NAO en El Ñuro, Piura: exterior y piscina, habitaciones, espacios sociales y la casa de noche.",
  alternates: { canonical: "/galeria" },
};

const groups = galleryGroups.map((g) => ({
  title: g.title,
  items: imagesByCategory(g.category).map(({ src, alt, width, height }) => ({
    src,
    alt,
    width,
    height,
  })),
}));

export default function GaleriaPage() {
  return (
    <div className="pt-24 pb-24">
      <div className="mx-auto max-w-7xl px-6">
        <header className="mb-10">
          <p className="tracking-label text-xs text-ink/60 mb-3">Galería</p>
          <h1 className="text-4xl md:text-5xl font-display">La casa, en imágenes.</h1>
        </header>
        <Lightbox groups={groups} />
      </div>
    </div>
  );
}

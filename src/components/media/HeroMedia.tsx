import Image from "next/image";
import { images, videos } from "@/content/media";
import { HeroVideoEnhancement } from "./HeroVideoEnhancement";
import { posterUrl } from "./poster";

/**
 * Still-first hero: the photo is the LCP element and renders without JS.
 * The portrait ocean clip is an optional enhancement on portrait screens only.
 */
export function HeroMedia() {
  const still = images[videos.hero.posterId];
  return (
    <>
      <Image
        src={still.src}
        alt={still.alt}
        fill
        priority
        sizes="100vw"
        quality={70}
        className="object-cover"
        style={{ objectPosition: still.focal ?? "center" }}
      />
      <HeroVideoEnhancement src={videos.hero.src} poster={posterUrl(videos.hero.posterId, 640)} />
    </>
  );
}

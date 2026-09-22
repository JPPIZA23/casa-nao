import { videos } from "@/content/media";
import { HeroVideoEnhancement } from "./HeroVideoEnhancement";

export function HeroMedia() {
  return <HeroVideoEnhancement src={videos.hero.src} />;
}

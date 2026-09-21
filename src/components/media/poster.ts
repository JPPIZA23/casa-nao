import { getImageProps } from "next/image";
import { images, type ImageId } from "@/content/media";

/**
 * Optimized still URL for raw <video poster> attributes, which bypass the
 * Next Image pipeline. Width ~ displayed CSS width; 2x is returned.
 */
export function posterUrl(id: ImageId, width = 480): string {
  const img = images[id];
  const { props } = getImageProps({
    src: img.src,
    alt: "",
    width,
    height: Math.round((width * img.height) / img.width),
    quality: 70,
  });
  return props.src;
}

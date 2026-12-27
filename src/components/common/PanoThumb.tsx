import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ausschnitt eines Panoramas. Ein ganzes 2:1-Panorama wirkt klein verzerrt;
 * die vergrößerte Bildmitte sieht dagegen aus wie ein normales Foto.
 */
export function PanoThumb({
  src,
  sizes,
  className,
}: {
  src: string | null | undefined;
  sizes: string;
  className?: string;
}) {
  return (
    <span className={cn("relative block overflow-hidden bg-secondary", className)}>
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          quality={60}
          draggable={false}
          className="scale-[1.7] object-cover"
        />
      ) : (
        <span className="grid h-full place-items-center">
          <ImageIcon className="size-5 text-muted-foreground" />
        </span>
      )}
    </span>
  );
}

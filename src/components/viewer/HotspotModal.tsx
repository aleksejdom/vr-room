"use client";

import { ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getVideoEmbedUrl, safeHttpUrl, safeImageUrl } from "@/lib/url";
import { cn } from "@/lib/utils";
import type { Hotspot } from "@/types/tour";

/** Inhalt eines Hotspots. Übergänge und Raumschilder öffnen kein Fenster. */
export function HotspotModal({ hotspot, onClose }: { hotspot: Hotspot | null; onClose: () => void }) {
  return (
    <Dialog open={!!hotspot} onOpenChange={(open) => !open && onClose()}>
      {hotspot && (
        <DialogContent
          className={cn(
            "max-h-[calc(100dvh-2rem)] overflow-y-auto",
            hotspot.type === "video" || hotspot.type === "image" ? "sm:max-w-3xl" : "sm:max-w-lg"
          )}
        >
          <HotspotContent hotspot={hotspot} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Title({ children }: { children: string }) {
  return (
    <DialogHeader>
      <DialogTitle className="pr-8 text-pretty">{children}</DialogTitle>
    </DialogHeader>
  );
}

function HotspotContent({ hotspot }: { hotspot: Hotspot }) {
  switch (hotspot.type) {
    case "info_text": {
      const { title, description, imageUrl } = hotspot.content;
      const src = safeImageUrl(imageUrl);
      return (
        <>
          <Title>{title || hotspot.label || "Info"}</Title>
          {src && (
            // eslint-disable-next-line @next/next/no-img-element -- auch fremde Bild-URLs
            <img src={src} alt="" className="max-h-80 w-full rounded-lg object-cover" />
          )}
          {description && (
            <DialogDescription className="text-base leading-relaxed whitespace-pre-wrap text-foreground">
              {description}
            </DialogDescription>
          )}
        </>
      );
    }

    case "url_link": {
      const href = safeHttpUrl(hotspot.content.url);
      return (
        <>
          <Title>{hotspot.label || "Weitere Informationen"}</Title>
          {href ? (
            <>
              <DialogDescription className="break-all">{new URL(href).hostname}</DialogDescription>
              <a
                href={href}
                target={hotspot.content.openInNewTab === false ? "_top" : "_blank"}
                rel="noopener noreferrer"
                className={buttonVariants()}
              >
                <ExternalLink />
                Website öffnen
              </a>
            </>
          ) : (
            <DialogDescription>Dieser Link ist noch nicht eingerichtet.</DialogDescription>
          )}
        </>
      );
    }

    case "video": {
      const { videoUrl, autoplay } = hotspot.content;
      const embedUrl = getVideoEmbedUrl(videoUrl, autoplay);
      const src = safeHttpUrl(videoUrl);
      return (
        <>
          <Title>{hotspot.label || "Video"}</Title>
          {embedUrl ? (
            <iframe
              src={embedUrl}
              title={hotspot.label || "Video"}
              className="aspect-video w-full rounded-lg"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : src ? (
            <video src={src} controls autoPlay={autoplay} className="w-full rounded-lg" />
          ) : (
            <DialogDescription>Dieses Video ist noch nicht eingerichtet.</DialogDescription>
          )}
        </>
      );
    }

    case "image":
      return (
        <>
          <Title>{hotspot.label || "Bilder"}</Title>
          {hotspot.content.images.length === 0 && (
            <DialogDescription>Hier sind noch keine Bilder hinterlegt.</DialogDescription>
          )}
          <div className="grid gap-4">
            {hotspot.content.images.map((img, i) => (
              <figure key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element -- auch fremde Bild-URLs */}
                <img
                  src={safeImageUrl(img.url) ?? undefined}
                  alt={img.caption ?? ""}
                  className="max-h-[70dvh] w-full rounded-lg object-contain"
                />
                {img.caption && (
                  <figcaption className="mt-2 text-sm text-muted-foreground">{img.caption}</figcaption>
                )}
              </figure>
            ))}
          </div>
        </>
      );

    default:
      return null;
  }
}

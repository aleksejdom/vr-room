"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PanoThumb } from "@/components/common/PanoThumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteTour } from "@/lib/actions/tours";
import { copyText } from "@/lib/clipboard";
import type { TourOverview } from "@/lib/server/tours";
import { cn, pluralize } from "@/lib/utils";

export function TourCard({ tour }: { tour: TourOverview }) {
  const [confirming, setConfirming] = useState(false);
  const path = `/tour/${tour.slug}`;

  const handleDelete = async () => {
    const result = await deleteTour(tour.id).catch(() => ({ error: "Verbindung unterbrochen." }));
    if ("error" in result) toast.error("Tour nicht gelöscht", { description: result.error });
    else toast.success(`„${tour.name}“ gelöscht`);
  };

  return (
    <article className="relative overflow-hidden rounded-xl bg-card has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50">
      <PanoThumb
        src={tour.coverUrl}
        sizes="(min-width: 1024px) 640px, 100vw"
        className="aspect-[16/9]"
      />
      <span
        className={cn(
          "absolute top-3 left-3 rounded-md px-2.5 py-1 text-sm font-medium",
          tour.isPublished ? "bg-level text-ink" : "bg-card text-ink"
        )}
      >
        {tour.isPublished ? "Öffentlich" : "Entwurf"}
      </span>

      <div className="flex items-center gap-1 py-3 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            {/* Der Link füllt die ganze Karte */}
            <Link href={`/tours/${tour.id}`} className="outline-none after:absolute after:inset-0">
              {tour.name}
            </Link>
          </h3>
          <p className="truncate text-sm text-muted-foreground">
            {pluralize(tour.sceneCount, "Szene", "Szenen")}
            {tour.isPublished && `, ${pluralize(tour.views, "Besuch", "Besuche")} in 30 Tagen`}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Aktionen für ${tour.name}`}
            className="relative z-10 grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <MoreVertical className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => window.open(path, "_blank", "noopener")}>
              <ExternalLink />
              {tour.isPublished ? "Rundgang ansehen" : "Vorschau öffnen"}
            </DropdownMenuItem>
            {tour.isPublished && (
              <DropdownMenuItem
                onClick={() => copyText(`${window.location.origin}${path}`, "Link kopiert")}
              >
                <Copy />
                Link kopieren
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
              <Trash2 />
              Löschen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`„${tour.name}“ löschen?`}
        description="Alle Szenen, Hotspots und Besuchszahlen gehen verloren. Verschickte Links und Einbettungen funktionieren dann nicht mehr."
        confirmLabel="Tour löschen"
        onConfirm={handleDelete}
      />
    </article>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CloudOff,
  Copy,
  EyeOff,
  Loader2,
  MoreVertical,
  Play,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setTourPublished, updateTourName } from "@/lib/actions/tours";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/store/editorStore";

export function EditorToolbar({ flush }: { flush: () => Promise<void> }) {
  const tour = useEditorStore((s) => s.tour)!;
  const { patchTour, setPanel } = useEditorStore.getState();
  const [publishing, setPublishing] = useState(false);
  const isPublished = tour.status === "published";

  const rename = async (input: HTMLInputElement) => {
    const name = input.value.trim();
    if (!name || name === tour.name) {
      input.value = tour.name;
      return;
    }
    const previous = tour.name;
    patchTour({ name });
    const result = await updateTourName(tour.id, name).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    if ("error" in result) {
      patchTour({ name: previous });
      input.value = previous;
      toast.error("Name nicht gespeichert", { description: result.error });
    } else {
      patchTour({ slug: result.slug });
    }
  };

  const setPublished = async (published: boolean) => {
    setPublishing(true);
    try {
      await flush();
      const result = await setTourPublished(tour.id, published);
      if ("error" in result) {
        toast.error(published ? "Noch nicht veröffentlicht" : "Nicht zurückgezogen", {
          description: result.error,
        });
        return;
      }
      patchTour({ status: published ? "published" : "draft" });
      if (published) {
        setPanel("share");
        toast.success("Tour veröffentlicht", {
          action: { label: "Link kopieren", onClick: copyLink },
        });
      } else {
        toast.success("Tour zurückgezogen. Link und Einbettung zeigen sie nicht mehr.");
      }
    } catch {
      toast.error("Verbindung unterbrochen. Bitte versuche es noch einmal.");
    } finally {
      setPublishing(false);
    }
  };

  const copyLink = () => copyText(`${window.location.origin}/tour/${tour.slug}`, "Link kopiert");

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b bg-card px-2 sm:gap-2 sm:px-3">
      <Link
        href="/dashboard"
        aria-label="Zurück zu den Projekten"
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        <ArrowLeft />
      </Link>

      <input
        key={tour.name}
        defaultValue={tour.name}
        aria-label="Name der Tour"
        maxLength={100}
        onBlur={(e) => rename(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = tour.name;
            e.currentTarget.blur();
          }
        }}
        className="h-9 min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 text-base font-semibold outline-none hover:border-input focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:max-w-80"
      />
      <SaveIndicator onRetry={flush} />
      <div className="hidden flex-1 sm:block" />

      <a
        href={`/tour/${tour.slug}`}
        target="_blank"
        rel="noopener"
        onClick={() => void flush()}
        className={cn(buttonVariants({ variant: "outline" }), "max-sm:size-10 max-sm:px-0")}
      >
        <Play />
        <span className="max-sm:sr-only">{isPublished ? "Ansehen" : "Vorschau"}</span>
      </a>

      {isPublished ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={publishing}
            className={cn(buttonVariants({ variant: "secondary" }), "max-sm:px-2.5")}
          >
            {publishing ? (
              <Loader2 className="animate-spin" />
            ) : (
              <span className="size-2.5 rounded-full border border-ink/50 bg-level" />
            )}
            <span className="max-sm:sr-only">Öffentlich</span>
            <MoreVertical className="text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={copyLink}>
              <Copy />
              Link kopieren
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setPublished(false)}>
              <EyeOff />
              Zurückziehen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button onClick={() => setPublished(true)} disabled={publishing} className="max-sm:px-3">
          {publishing && <Loader2 className="animate-spin" />}
          Veröffentlichen
        </Button>
      )}
    </header>
  );
}

function SaveIndicator({ onRetry }: { onRetry: () => void }) {
  const status = useEditorStore((s) => s.saveStatus);
  const isDirty = useEditorStore((s) => Object.keys(s.dirtyScenes).length > 0);

  if (status === "error") {
    return (
      <Button variant="destructive" size="sm" onClick={onRetry}>
        <CloudOff />
        <span className="max-sm:sr-only">Nicht gespeichert.</span> Wiederholen
      </Button>
    );
  }
  const saving = status === "saving" || isDirty;
  return (
    <span role="status" className="flex items-center gap-1.5 px-1 text-sm text-muted-foreground">
      {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
      <span className="max-md:sr-only">{saving ? "Speichert" : "Gespeichert"}</span>
    </span>
  );
}

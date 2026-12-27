"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateEmbedSettings } from "@/lib/actions/tours";
import { copyText } from "@/lib/clipboard";
import { getEmbedCode } from "@/lib/utils";
import { embedSettingsSchema } from "@/lib/validation";
import { useEditorStore } from "@/store/editorStore";
import type { EmbedSettings } from "@/types/tour";

export function SharePanel() {
  const tour = useEditorStore((s) => s.tour)!;
  const setEmbedSettings = useEditorStore((s) => s.setEmbedSettings);
  const [settings, setSettings] = useState(tour.embedSettings);
  const [invalid, setInvalid] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<EmbedSettings | null>(null);

  const save = async () => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    const result = await updateEmbedSettings(tour.id, next).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    if ("error" in result) {
      toast.error("Einbettung nicht gespeichert", { description: result.error });
    }
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  // Tab gewechselt, bevor die Verzögerung ablief: trotzdem speichern
  useEffect(() => () => void saveRef.current(), []);

  const change = (patch: Partial<EmbedSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    const valid = embedSettingsSchema.safeParse(next).success;
    setInvalid(!valid);
    clearTimeout(timer.current);
    if (!valid) {
      pending.current = null;
      return;
    }
    setEmbedSettings(next);
    pending.current = next;
    timer.current = setTimeout(() => void saveRef.current(), 600);
  };

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const shareUrl = `${origin}/tour/${tour.slug}`;
  const embedCode = getEmbedCode(
    tour.slug,
    tour.name,
    tour.embedSettings.defaultWidth,
    tour.embedSettings.defaultHeight,
    origin
  );

  return (
    <div className="space-y-6 p-4">
      {tour.status !== "published" && (
        <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">
          Die Tour ist noch ein Entwurf. Link und Einbettung funktionieren, sobald du sie
          veröffentlichst.
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="share-link">Link zum Rundgang</Label>
        <Input
          id="share-link"
          value={shareUrl}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => copyText(shareUrl, "Link kopiert")}>
            <Copy />
            Link kopieren
          </Button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener"
            aria-label="Rundgang in neuem Tab öffnen"
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <ExternalLink />
          </a>
        </div>
      </div>

      <div className="space-y-4 border-t pt-5">
        <h3 className="font-semibold">Auf deiner Website einbetten</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="embed-width">Breite</Label>
            <Input
              id="embed-width"
              value={settings.defaultWidth}
              aria-invalid={invalid || undefined}
              onChange={(e) => change({ defaultWidth: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="embed-height">Höhe</Label>
            <Input
              id="embed-height"
              value={settings.defaultHeight}
              aria-invalid={invalid || undefined}
              onChange={(e) => change({ defaultHeight: e.target.value })}
            />
          </div>
        </div>
        {invalid && (
          <p className="text-sm text-destructive">
            Gib Zahl und Einheit an, zum Beispiel 100% oder 600px.
          </p>
        )}

        <div className="space-y-1">
          <Option checked={settings.showTitle} onChange={(showTitle) => change({ showTitle })}>
            Titel anzeigen
          </Option>
          <Option
            checked={settings.showControls}
            onChange={(showControls) => change({ showControls })}
          >
            Szenenleiste und Zoom anzeigen
          </Option>
          <Option
            checked={settings.showFullscreen}
            onChange={(showFullscreen) => change({ showFullscreen })}
          >
            Vollbild erlauben
          </Option>
          <Option checked={settings.autoRotate} onChange={(autoRotate) => change({ autoRotate })}>
            Langsam drehen lassen
          </Option>
        </div>

        <div className="space-y-2">
          <Label htmlFor="embed-code">Code</Label>
          <textarea
            id="embed-code"
            readOnly
            value={embedCode}
            onFocus={(e) => e.currentTarget.select()}
            className="h-28 w-full resize-none rounded-lg border border-input bg-secondary/50 p-3 font-mono text-xs break-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <Button
            variant="outline"
            className="w-full"
            onClick={() => copyText(embedCode, "Code kopiert")}
          >
            <Copy />
            Code kopieren
          </Button>
        </div>
      </div>
    </div>
  );
}

function Option({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 accent-primary"
      />
      {children}
    </label>
  );
}

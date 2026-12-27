"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ImagePlus, Loader2, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { HOTSPOT_ICONS } from "@/lib/hotspot-icons";
import { HOTSPOT_TYPES, hotspotProblem, hotspotTitle } from "@/lib/hotspot-types";
import { uploadHotspotImage } from "@/lib/upload";
import { getVideoEmbedUrl, safeHttpUrl, safeImageUrl } from "@/lib/url";
import { cn } from "@/lib/utils";
import { useActiveScene, useEditorStore, useSelectedHotspot } from "@/store/editorStore";
import type { Hotspot, HotspotType } from "@/types/tour";

const COLORS = [
  { value: "#ffffff", label: "Weiß" },
  { value: "#c6e234", label: "Gelbgrün" },
  { value: "#7cc4ff", label: "Hellblau" },
  { value: "#ffc24b", label: "Gelb" },
  { value: "#ff8f7a", label: "Koralle" },
];

export function HotspotPanel({ onFocus }: { onFocus: (hotspot: Hotspot) => void }) {
  const scene = useActiveScene();
  const selected = useSelectedHotspot();
  const scenes = useEditorStore((s) => s.tour?.scenes) ?? [];
  const placingType = useEditorStore((s) => s.placingType);
  const { startPlacing, cancelPlacing, selectHotspot } = useEditorStore.getState();

  if (!scene?.panoramaImage) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground text-pretty">
        Lade ein Panorama hoch, dann kannst du hier Übergänge und Infos hineinsetzen.
      </p>
    );
  }
  if (selected) return <HotspotEditor key={selected.id} hotspot={selected} />;

  return (
    <div className="space-y-5 p-4">
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold">Hotspot setzen</h3>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(HOTSPOT_TYPES) as HotspotType[]).map((type) => {
            const { label, icon: Icon } = HOTSPOT_TYPES[type];
            const active = placingType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => (active ? cancelPlacing() : startPlacing(type))}
                className={cn(
                  "flex h-18 flex-col items-center justify-center gap-1.5 rounded-lg border text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "border-ink bg-level" : "bg-card hover:border-primary hover:bg-accent"
                )}
              >
                <Icon className="size-5" strokeWidth={1.75} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold">In dieser Szene</h3>
        {scene.hotspots.length === 0 ? (
          <p className="text-sm text-muted-foreground text-pretty">
            Noch keine Hotspots. Setze einen Übergang, damit Besucher in den nächsten Raum kommen.
          </p>
        ) : (
          <ul className="-mx-2">
            {scene.hotspots.map((h) => {
              const { label, icon: Icon } = HOTSPOT_TYPES[h.type];
              const problem = hotspotProblem(h, scenes);
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => {
                      selectHotspot(h.id);
                      onFocus(h);
                    }}
                    className="flex min-h-13 w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none hover:bg-secondary/70 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {hotspotTitle(h, scenes)}
                      </span>
                      <span
                        className={cn(
                          "flex items-center gap-1 text-xs",
                          problem ? "text-destructive" : "text-muted-foreground"
                        )}
                      >
                        {problem && <TriangleAlert className="size-3" />}
                        {problem ?? label}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function HotspotEditor({ hotspot }: { hotspot: Hotspot }) {
  const scenes = useEditorStore((s) => s.tour?.scenes) ?? [];
  const { updateHotspot, deleteHotspot, addHotspot, selectHotspot } = useEditorStore.getState();
  const update = (patch: Partial<Hotspot>) => updateHotspot(hotspot.sceneId, hotspot.id, patch);
  // Immer vom aktuellen Stand ausgehen: ein Bild-Upload kann fertig werden,
  // nachdem der Hotspot weiterbearbeitet wurde.
  const latest = () =>
    useEditorStore
      .getState()
      .tour?.scenes.find((s) => s.id === hotspot.sceneId)
      ?.hotspots.find((h) => h.id === hotspot.id) ?? hotspot;
  const setContent = (patch: object) =>
    update({ content: { ...latest().content, ...patch } } as Partial<Hotspot>);

  const remove = () => {
    const index = scenes
      .find((s) => s.id === hotspot.sceneId)
      ?.hotspots.findIndex((h) => h.id === hotspot.id);
    deleteHotspot(hotspot.sceneId, hotspot.id);
    toast("Hotspot gelöscht", {
      action: { label: "Rückgängig", onClick: () => addHotspot(hotspot, index) },
    });
  };

  return (
    <div className="space-y-5 p-4">
      <div className="-mx-2 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => selectHotspot(null)}>
          <ArrowLeft />
          Alle Hotspots
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={remove} aria-label="Hotspot löschen">
          <Trash2 />
        </Button>
      </div>
      <h3 className="font-semibold">{HOTSPOT_TYPES[hotspot.type].label}</h3>

      {hotspot.type === "scene_link" && (
        <TargetScene
          hotspot={hotspot}
          scenes={scenes}
          onChange={(targetSceneId) => setContent({ targetSceneId })}
        />
      )}

      {hotspot.type === "room_label" ? (
        <Field id="hs-text" label="Text auf dem Schild">
          <Input
            id="hs-text"
            value={hotspot.content.text}
            maxLength={100}
            placeholder="Wohnzimmer"
            onChange={(e) => setContent({ text: e.target.value })}
          />
        </Field>
      ) : (
        <Field id="hs-label" label="Beschriftung beim Überfahren">
          <Input
            id="hs-label"
            value={hotspot.label ?? ""}
            maxLength={200}
            placeholder={hotspot.type === "scene_link" ? "Zur Küche" : "Optional"}
            onChange={(e) => update({ label: e.target.value })}
          />
        </Field>
      )}

      {hotspot.type === "info_text" && (
        <>
          <Field id="hs-title" label="Überschrift">
            <Input
              id="hs-title"
              value={hotspot.content.title}
              maxLength={200}
              onChange={(e) => setContent({ title: e.target.value })}
            />
          </Field>
          <Field id="hs-desc" label="Text">
            <Textarea
              id="hs-desc"
              value={hotspot.content.description ?? ""}
              maxLength={5000}
              rows={4}
              onChange={(e) => setContent({ description: e.target.value })}
            />
          </Field>
          <ImagePicker
            label="Bild"
            images={hotspot.content.imageUrl ? [{ url: hotspot.content.imageUrl }] : []}
            max={1}
            sceneId={hotspot.sceneId}
            onAdd={([url]) => setContent({ imageUrl: url })}
            onRemove={() => setContent({ imageUrl: "" })}
          />
        </>
      )}

      {hotspot.type === "image" && (
        <ImagePicker
          label="Bilder"
          images={hotspot.content.images}
          max={20}
          sceneId={hotspot.sceneId}
          onAdd={(urls) => {
            const current = latest();
            if (current.type !== "image") return;
            setContent({ images: [...current.content.images, ...urls.map((url) => ({ url }))] });
          }}
          onRemove={(i) =>
            setContent({ images: hotspot.content.images.filter((_, index) => index !== i) })
          }
          onCaption={(i, caption) =>
            setContent({
              images: hotspot.content.images.map((img, index) =>
                index === i ? { ...img, caption } : img
              ),
            })
          }
        />
      )}

      {hotspot.type === "url_link" && (
        <Field
          id="hs-url"
          label="Webadresse"
          error={
            hotspot.content.url && hotspot.content.url !== "https://" && !safeHttpUrl(hotspot.content.url)
              ? "Das ist keine gültige Webadresse."
              : null
          }
        >
          <Input
            id="hs-url"
            type="url"
            inputMode="url"
            value={hotspot.content.url}
            maxLength={2000}
            placeholder="www.beispiel.de"
            onChange={(e) => setContent({ url: e.target.value })}
          />
        </Field>
      )}

      {hotspot.type === "video" && (
        <Field
          id="hs-video"
          label="Video-Adresse"
          hint={
            getVideoEmbedUrl(hotspot.content.videoUrl)
              ? "Video erkannt."
              : "Link von YouTube oder Vimeo oder direkt zu einer MP4-Datei."
          }
          error={
            hotspot.content.videoUrl && !safeHttpUrl(hotspot.content.videoUrl)
              ? "Das ist keine gültige Webadresse."
              : null
          }
        >
          <Input
            id="hs-video"
            type="url"
            inputMode="url"
            value={hotspot.content.videoUrl}
            maxLength={2000}
            onChange={(e) => setContent({ videoUrl: e.target.value })}
          />
        </Field>
      )}

      {hotspot.type !== "room_label" && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Symbol</legend>
          <div className="grid grid-cols-6 gap-1.5">
            {HOTSPOT_ICONS.map((icon) => (
              <button
                key={icon.id}
                type="button"
                title={icon.label}
                aria-label={icon.label}
                aria-pressed={hotspot.iconType === icon.id}
                onClick={() => update({ iconType: icon.id })}
                className={cn(
                  "grid h-11 place-items-center rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  hotspot.iconType === icon.id
                    ? "border-ink bg-ink text-white"
                    : "hover:border-primary hover:bg-accent"
                )}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: icon.svg }}
                />
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Farbe</legend>
        <div className="flex items-center gap-2">
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.label}
              aria-label={c.label}
              aria-pressed={hotspot.iconColor === c.value}
              onClick={() => update({ iconColor: c.value })}
              className={cn(
                "size-9 rounded-full border border-ink/25 outline-offset-2 outline-ink",
                hotspot.iconColor === c.value && "outline-3"
              )}
              style={{ backgroundColor: c.value }}
            />
          ))}
          <input
            type="color"
            aria-label="Eigene Farbe"
            title="Eigene Farbe"
            value={hotspot.iconColor}
            onChange={(e) => update({ iconColor: e.target.value })}
            className="ml-auto h-9 w-12 cursor-pointer rounded-md border border-input bg-card p-1"
          />
        </div>
      </fieldset>

      <p className="border-t pt-4 text-sm text-muted-foreground max-lg:hidden">
        Zum Verschieben den Hotspot im Bild ziehen.
      </p>
    </div>
  );
}

function TargetScene({
  hotspot,
  scenes,
  onChange,
}: {
  hotspot: Extract<Hotspot, { type: "scene_link" }>;
  scenes: { id: string; name: string }[];
  onChange: (sceneId: string) => void;
}) {
  const options = scenes.filter((s) => s.id !== hotspot.sceneId);
  const target = options.find((s) => s.id === hotspot.content.targetSceneId);

  if (options.length === 0) {
    return (
      <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">
        Für einen Übergang brauchst du eine zweite Szene. Füge zuerst ein weiteres Panorama hinzu.
      </p>
    );
  }
  return (
    <Field
      id="hs-target"
      label="Führt nach"
      error={target ? null : "Wähle aus, wohin der Übergang führt."}
    >
      <Select value={target?.id ?? null} onValueChange={(v) => v && onChange(v)}>
        <SelectTrigger id="hs-target" className="w-full">
          <SelectValue>{() => target?.name ?? "Szene wählen"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function ImagePicker({
  label,
  images,
  max,
  sceneId,
  onAdd,
  onRemove,
  onCaption,
}: {
  label: string;
  images: { url: string; caption?: string }[];
  max: number;
  sceneId: string;
  onAdd: (urls: string[]) => void;
  onRemove: (index: number) => void;
  onCaption?: (index: number, caption: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (files: File[]) => {
    setUploading(true);
    const results = await Promise.allSettled(
      files.slice(0, max - images.length).map((file) => uploadHotspotImage(file, sceneId))
    );
    setUploading(false);
    const urls = results.flatMap((r) => (r.status === "fulfilled" ? [r.value.url] : []));
    const failed = results.find((r) => r.status === "rejected");
    if (urls.length > 0) onAdd(urls);
    if (failed) {
      toast.error("Bild nicht hochgeladen", { description: (failed.reason as Error).message });
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {images.map((img, i) => (
        <div key={`${img.url}-${i}`} className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- auch fremde Bild-URLs */}
          <img
            src={safeImageUrl(img.url) ?? undefined}
            alt=""
            className="h-12 w-16 shrink-0 rounded-md bg-secondary object-cover"
          />
          {onCaption ? (
            <Input
              value={img.caption ?? ""}
              aria-label={`Bildunterschrift ${i + 1}`}
              placeholder="Bildunterschrift"
              maxLength={300}
              onChange={(e) => onCaption(i, e.target.value)}
            />
          ) : (
            <span className="flex-1" />
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onRemove(i)}
            aria-label={`Bild ${i + 1} entfernen`}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      {images.length < max && (
        <Button
          variant="outline"
          className="w-full"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          {uploading ? "Lädt hoch" : "Bild hinzufügen"}
        </Button>
      )}
      <input
        ref={inputRef}
        type="file"
        hidden
        multiple={max > 1}
        accept="image/jpeg,image/png,image/webp"
        aria-label={`${label} hochladen`}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length > 0) void upload(files);
        }}
      />
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {(error || hint) && (
        <p className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

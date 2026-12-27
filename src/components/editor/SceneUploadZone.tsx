"use client";

import { useDropzone } from "react-dropzone";
import { ImageUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { SceneUpload } from "@/hooks/useSceneUploads";
import { MAX_UPLOAD_BYTES, PANORAMA_ACCEPT } from "@/lib/upload";
import { cn } from "@/lib/utils";

export function rejectToast() {
  toast.error("Datei nicht übernommen", {
    description: "Möglich sind JPG, PNG und WebP bis 30 MB.",
  });
}

/** Große Ablagefläche, solange eine Szene noch kein Panorama hat. */
export function SceneUploadZone({
  title,
  upload,
  onFiles,
  onRetry,
}: {
  title: string;
  upload?: SceneUpload;
  onFiles: (files: File[]) => void;
  onRetry: () => void;
}) {
  const busy = !!upload && !upload.error;
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDropAccepted: onFiles,
    onDropRejected: rejectToast,
    accept: PANORAMA_ACCEPT,
    maxSize: MAX_UPLOAD_BYTES,
    disabled: busy,
    noClick: true,
    noKeyboard: true,
  });

  return (
    <div
      {...getRootProps()}
      className={cn("absolute inset-0 grid place-items-center p-4 text-white sm:p-8", isDragActive && "bg-white/10")}
    >
      <input {...getInputProps()} />
      <div
        className={cn(
          "w-full max-w-lg rounded-2xl border-2 border-dashed border-white/35 px-6 py-8 text-center sm:py-12",
          isDragActive && "border-level"
        )}
      >
        {busy ? (
          <div className="space-y-3" role="status">
            <p className="font-semibold">
              {upload.progress < 100 ? `Lädt hoch, ${upload.progress} %` : "Bild wird aufbereitet"}
            </p>
            <div className="mx-auto h-1.5 max-w-xs overflow-hidden rounded-full bg-white/20">
              <div
                className={cn("h-full bg-level transition-[width]", upload.progress >= 100 && "animate-pulse")}
                style={{ width: `${Math.max(3, upload.progress)}%` }}
              />
            </div>
            <p className="truncate text-sm text-white/75">{upload.file.name}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <ImageUp className="mx-auto size-8 text-white/80" strokeWidth={1.5} />
            <div className="space-y-1.5">
              <p className="text-lg font-semibold text-balance">{title}</p>
              <p className="text-sm text-white/75 text-pretty">
                {upload?.error ??
                  "Zieh 360°-Fotos hierher. Aus jedem Bild wird eine Szene. JPG, PNG oder WebP bis 30 MB, am besten im Format 2:1."}
              </p>
            </div>
            <div className="flex justify-center gap-2">
              {upload?.error && (
                <Button onClick={onRetry} className="bg-white text-ink hover:bg-white/90">
                  Erneut versuchen
                </Button>
              )}
              <Button
                onClick={open}
                className={cn(upload?.error ? "bg-white/15 hover:bg-white/25" : "bg-white text-ink hover:bg-white/90")}
              >
                Dateien auswählen
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

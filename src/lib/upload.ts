export const PANORAMA_ACCEPT = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};
export const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

export interface UploadedImage {
  key: string;
  url: string;
  width: number;
  height: number;
  fileSize: number;
}
export interface UploadedPanorama extends UploadedImage {
  thumbnailKey: string;
  thumbnailUrl: string;
}

/** Lädt per XHR hoch, weil fetch() keinen Upload-Fortschritt meldet. */
function send<T>(
  file: File,
  sceneId: string,
  kind: "panorama" | "image",
  onProgress?: (percent: number) => void
): Promise<T> {
  if (file.size > MAX_UPLOAD_BYTES) {
    return Promise.reject(new Error("Die Datei ist größer als 30 MB."));
  }
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("sceneId", sceneId);
    body.append("kind", kind);

    const xhr = new XMLHttpRequest();
    xhr.responseType = "json";
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response) resolve(xhr.response as T);
      else reject(new Error(xhr.response?.error ?? `Upload fehlgeschlagen (${xhr.status}).`));
    });
    xhr.addEventListener("error", () =>
      reject(new Error("Verbindung unterbrochen. Bitte versuche es noch einmal."))
    );
    xhr.open("POST", "/api/upload");
    xhr.send(body);
  });
}

export const uploadPanorama = (file: File, sceneId: string, onProgress?: (p: number) => void) =>
  send<UploadedPanorama>(file, sceneId, "panorama", onProgress);

export const uploadHotspotImage = (file: File, sceneId: string) =>
  send<UploadedImage>(file, sceneId, "image");

/** "IMG_wohn-zimmer.jpg" → "IMG wohn zimmer" als Vorschlag für den Szenennamen */
export function sceneNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

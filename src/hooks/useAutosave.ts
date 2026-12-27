"use client";

import { useEffect, useState } from "react";
import { saveHotspots } from "@/lib/actions/tours";
import { useEditorStore } from "@/store/editorStore";

const DEBOUNCE_MS = 800;
const RETRY_MS = 5000;

const isDirty = () => Object.keys(useEditorStore.getState().dirtyScenes).length > 0;

/**
 * Speichert geänderte Hotspots. Es läuft immer nur eine Anfrage; was
 * währenddessen dazukommt, wird direkt danach gespeichert.
 */
function createAutosaver() {
  let running: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  async function save() {
    const { tour, dirtyScenes: snapshot, setSaveStatus, markSaved } = useEditorStore.getState();
    if (!tour) return;
    // Der Editor kann inzwischen eine andere Tour zeigen
    const isCurrent = () => useEditorStore.getState().tour?.id === tour.id;

    setSaveStatus("saving");
    try {
      const result = await saveHotspots(
        tour.id,
        tour.scenes
          .filter((s) => s.id in snapshot)
          .map((s) => ({ sceneId: s.id, hotspots: s.hotspots }))
      );
      if (!isCurrent()) return;
      if ("error" in result) throw new Error(result.error);
      markSaved(snapshot);
    } catch (err) {
      console.error("[autosave]", err);
      if (!isCurrent()) return;
      setSaveStatus("error");
      retryTimer = setTimeout(() => void flush(), RETRY_MS);
    }
  }

  async function flush(): Promise<void> {
    clearTimeout(retryTimer);
    if (running) await running;
    if (running || !isDirty()) return;
    running = save();
    await running;
    running = null;
  }

  return { flush, cancelRetry: () => clearTimeout(retryTimer) };
}

/** Speichert kurz nach der letzten Eingabe und beim Verlassen des Editors. */
export function useAutosave() {
  const [autosaver] = useState(createAutosaver);
  const dirtyScenes = useEditorStore((s) => s.dirtyScenes);

  useEffect(() => {
    if (Object.keys(dirtyScenes).length === 0) return;
    const timer = setTimeout(() => void autosaver.flush(), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [dirtyScenes, autosaver]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      void autosaver.flush();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      void autosaver.flush();
      autosaver.cancelRetry();
    };
  }, [autosaver]);

  return autosaver.flush;
}

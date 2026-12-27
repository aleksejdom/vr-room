"use client";

import { useEffect, useRef, useState } from "react";
import { useEditorStore } from "@/store/editorStore";
import { alignSceneHorizon, updateSceneLevel } from "@/lib/actions/tours";
import { toast } from "sonner";
import { Loader2, RotateCcw, Wand2, X } from "lucide-react";
import type { Scene } from "@/types/tour";

const D2R = Math.PI / 180;
const clamp = (v: number) => Math.max(-45, Math.min(45, v));
const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;

interface LevelCorrectionPanelProps {
  scene: Scene;
  /** Aktuelle Kamera-Blickrichtung (Yaw in Grad) aus dem Viewer */
  getYawDeg: () => number | null;
  onClose: () => void;
}

/**
 * Manuelle Horizont-Korrektur im Kuula-Stil: ein Regler, der das Panorama
 * relativ zur aktuellen Blickrichtung kippt. Man dreht die Ansicht zur
 * schiefen Stelle und zieht, bis die Szene zum Wasserwaagen-Gitter passt.
 *
 * Mathematik: Die Korrektur (tilt, roll) ist ein Vektor in der X/Z-Achsen-
 * Ebene. Der Regler bearbeitet die Komponente entlang der Kipp-Achse der
 * aktuellen Blickrichtung u∥ = (cosθ, sinθ); die dazu senkrechte Komponente
 * bleibt erhalten. So lassen sich Korrekturen aus verschiedenen Richtungen
 * nacheinander kombinieren.
 */
export function LevelCorrectionPanel({ scene, getYawDeg, onClose }: LevelCorrectionPanelProps) {
  const patchScene = useEditorStore((s) => s.patchScene);
  const [busy, setBusy] = useState(false);

  // Jede Änderung wirkt sofort im Bild und wird kurz danach gespeichert —
  // auch dann, wenn das Panel vorher geschlossen wird.
  const unsaved = useRef<{ tilt: number; roll: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sceneId = scene.id;
  const save = useRef(async () => {
    clearTimeout(timer.current);
    const level = unsaved.current;
    if (!level) return;
    unsaved.current = null;
    const result = await updateSceneLevel(sceneId, level.tilt, level.roll).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    if ("error" in result) {
      toast.error("Korrektur nicht gespeichert", { description: result.error });
    }
  });
  useEffect(() => {
    const flush = save.current;
    return () => void flush();
  }, []);

  const setLevel = (tilt: number, roll: number) => {
    patchScene(sceneId, { horizonTilt: tilt, horizonRoll: roll });
    unsaved.current = { tilt, roll };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save.current(), 600);
  };

  // Kipp-Basis: Blickrichtung beim Anfassen des Reglers + erhaltene
  // Querkomponente. Wird beim Öffnen initialisiert (die Komponente wird pro
  // Szene per key neu gemountet) und bei jedem Regler-Grab neu erfasst.
  const computeBasis = (tilt: number, roll: number) => {
    const theta = (getYawDeg() ?? 0) * D2R;
    return {
      theta,
      perp: -tilt * Math.sin(theta) + roll * Math.cos(theta),
      parallel: -(tilt * Math.cos(theta) + roll * Math.sin(theta)),
    };
  };
  const basisRef = useRef<{ theta: number; perp: number } | null>(null);
  if (basisRef.current === null) {
    const b = computeBasis(scene.horizonTilt, scene.horizonRoll);
    basisRef.current = { theta: b.theta, perp: b.perp };
  }
  const [value, setValue] = useState(() =>
    round1(computeBasis(scene.horizonTilt, scene.horizonRoll).parallel)
  );

  const captureBasis = (tilt: number, roll: number) => {
    const b = computeBasis(tilt, roll);
    basisRef.current = { theta: b.theta, perp: b.perp };
    setValue(round1(b.parallel));
  };

  const applyValue = (v: number) => {
    setValue(v);
    const { theta, perp } = basisRef.current!;
    const tilt = -v * Math.cos(theta) - perp * Math.sin(theta);
    const roll = -v * Math.sin(theta) + perp * Math.cos(theta);
    setLevel(round2(clamp(tilt)), round2(clamp(roll)));
  };

  const handleAuto = async () => {
    clearTimeout(timer.current);
    unsaved.current = null;
    setBusy(true);
    const result = await alignSceneHorizon(scene.id).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    setBusy(false);
    if ("error" in result) {
      toast.error("Nicht automatisch begradigt", { description: result.error });
      return;
    }
    patchScene(scene.id, {
      initialPitch: result.pitch,
      horizonTilt: result.tilt,
      horizonRoll: result.roll,
    });
    captureBasis(result.tilt, result.roll);
    toast.success("Horizont begradigt");
  };

  const handleReset = () => {
    setLevel(0, 0);
    basisRef.current = { theta: (getYawDeg() ?? 0) * D2R, perp: 0 };
    setValue(0);
  };

  return (
    <div className="on-pano absolute top-14 right-2 z-10 w-[min(20rem,calc(100%-1rem))] space-y-3 rounded-xl p-4 shadow-xl">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Horizont begradigen</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="-my-2 -mr-2 grid size-9 place-items-center rounded-md hover:bg-white/15"
        >
          <X className="size-4" />
        </button>
      </div>

      <p className="text-sm text-white/80 text-pretty max-lg:hidden">
        Dreh die Ansicht zu einer schiefen Kante und zieh den Regler, bis sie parallel zur gelben
        Linie liegt.
      </p>

      <div>
        <div className="flex items-center justify-between text-sm">
          <label htmlFor="level-range">Neigung in Blickrichtung</label>
          <output htmlFor="level-range" className="tabular-nums">
            {value.toLocaleString("de-DE", { minimumFractionDigits: 1 })}°
          </output>
        </div>
        <input
          id="level-range"
          type="range"
          min={-45}
          max={45}
          step={0.2}
          value={value}
          disabled={busy}
          // Beim Anfassen die aktuelle Blickrichtung als Kipp-Achse übernehmen
          onPointerDown={() => captureBasis(scene.horizonTilt, scene.horizonRoll)}
          onChange={(e) => applyValue(parseFloat(e.target.value))}
          className="h-8 w-full cursor-ew-resize accent-level"
        />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleAuto}
          disabled={busy}
          className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-level text-sm font-medium text-ink disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          Automatisch
        </button>
        <button
          type="button"
          onClick={handleReset}
          disabled={busy}
          className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-white/15 text-sm font-medium hover:bg-white/25 disabled:opacity-60"
        >
          <RotateCcw className="size-4" />
          Zurücksetzen
        </button>
      </div>
    </div>
  );
}

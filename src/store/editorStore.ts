"use client";

import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import type { EmbedSettings, Hotspot, HotspotType, PanoramaImage, Scene, Tour } from "@/types/tour";

export type SaveStatus = "saved" | "saving" | "error";
export type EditorPanel = "scenes" | "hotspots" | "scene" | "share";

interface EditorState {
  tour: Tour | null;
  activeSceneId: string | null;
  selectedHotspotId: string | null;
  /** Typ des Hotspots, der mit dem nächsten Klick ins Panorama gesetzt wird */
  placingType: HotspotType | null;
  panel: EditorPanel;
  isLevelPanelOpen: boolean;
  /**
   * Szenen mit ungespeicherten Hotspots. Der Zähler steigt mit jeder Änderung,
   * so erkennt das Autospeichern, ob während des Speicherns weiter editiert wurde.
   */
  dirtyScenes: Record<string, number>;
  saveStatus: SaveStatus;

  setTour: (tour: Tour) => void;
  patchTour: (patch: Partial<Omit<Tour, "scenes" | "embedSettings">>) => void;
  setEmbedSettings: (settings: EmbedSettings) => void;
  setPanel: (panel: EditorPanel) => void;
  setLevelPanelOpen: (open: boolean) => void;

  setActiveScene: (sceneId: string) => void;
  addScene: (scene: Scene, activate?: boolean) => void;
  removeScene: (sceneId: string) => void;
  reorderScenes: (sceneIds: string[]) => void;
  /** Für Werte, die eine eigene Server-Action sofort speichert */
  patchScene: (sceneId: string, patch: Partial<Omit<Scene, "id" | "hotspots">>) => void;
  setScenePanorama: (sceneId: string, panorama: Omit<PanoramaImage, "id" | "sceneId">) => void;

  selectHotspot: (hotspotId: string | null) => void;
  startPlacing: (type: HotspotType) => void;
  cancelPlacing: () => void;
  addHotspot: (hotspot: Hotspot, index?: number) => void;
  updateHotspot: (sceneId: string, hotspotId: string, patch: Partial<Hotspot>) => void;
  deleteHotspot: (sceneId: string, hotspotId: string) => void;

  setSaveStatus: (status: SaveStatus) => void;
  markSaved: (saved: Record<string, number>) => void;
}

const findScene = (state: { tour: Tour | null }, id: string) =>
  state.tour?.scenes.find((s) => s.id === id);

export const useEditorStore = create<EditorState>()(
  immer((set) => {
    const markDirty = (state: EditorState, sceneId: string) => {
      state.dirtyScenes[sceneId] = (state.dirtyScenes[sceneId] ?? 0) + 1;
    };

    return {
      tour: null,
      activeSceneId: null,
      selectedHotspotId: null,
      placingType: null,
      panel: "hotspots",
      isLevelPanelOpen: false,
      dirtyScenes: {},
      saveStatus: "saved",

      setTour: (tour) =>
        set((state) => {
          state.tour = tour;
          state.activeSceneId = tour.scenes.some((s) => s.id === tour.startSceneId)
            ? tour.startSceneId
            : (tour.scenes[0]?.id ?? null);
          state.selectedHotspotId = null;
          state.placingType = null;
          state.isLevelPanelOpen = false;
          state.panel = "hotspots";
          state.dirtyScenes = {};
          state.saveStatus = "saved";
        }),

      patchTour: (patch) =>
        set((state) => {
          if (state.tour) Object.assign(state.tour, patch);
        }),

      setEmbedSettings: (settings) =>
        set((state) => {
          if (state.tour) state.tour.embedSettings = settings;
        }),

      setPanel: (panel) =>
        set((state) => {
          state.panel = panel;
        }),

      setLevelPanelOpen: (open) =>
        set((state) => {
          state.isLevelPanelOpen = open;
          if (open) state.placingType = null;
        }),

      setActiveScene: (sceneId) =>
        set((state) => {
          if (state.activeSceneId === sceneId) return;
          state.activeSceneId = sceneId;
          state.selectedHotspotId = null;
          state.placingType = null;
        }),

      addScene: (scene, activate = true) =>
        set((state) => {
          if (!state.tour) return;
          state.tour.scenes.push(scene);
          if (!activate) return;
          state.activeSceneId = scene.id;
          state.selectedHotspotId = null;
          state.placingType = null;
        }),

      // Spiegelt deleteScene(): Links auf die Szene verlieren ihr Ziel
      removeScene: (sceneId) =>
        set((state) => {
          if (!state.tour) return;
          const index = state.tour.scenes.findIndex((s) => s.id === sceneId);
          if (index === -1) return;
          state.tour.scenes.splice(index, 1);
          delete state.dirtyScenes[sceneId];
          if (state.tour.startSceneId === sceneId) state.tour.startSceneId = null;
          for (const scene of state.tour.scenes) {
            for (const h of scene.hotspots) {
              if (h.type === "scene_link" && h.content.targetSceneId === sceneId) {
                h.content.targetSceneId = "";
              }
            }
          }
          if (state.activeSceneId === sceneId) {
            const next = state.tour.scenes[index] ?? state.tour.scenes[index - 1];
            state.activeSceneId = next?.id ?? null;
            state.selectedHotspotId = null;
            state.isLevelPanelOpen = false;
          }
        }),

      reorderScenes: (sceneIds) =>
        set((state) => {
          if (!state.tour) return;
          const position = new Map(sceneIds.map((id, i) => [id, i]));
          state.tour.scenes.sort(
            (a, b) => (position.get(a.id) ?? Infinity) - (position.get(b.id) ?? Infinity)
          );
          state.tour.scenes.forEach((s, i) => {
            s.order = i;
          });
        }),

      patchScene: (sceneId, patch) =>
        set((state) => {
          const scene = findScene(state, sceneId);
          if (scene) Object.assign(scene, patch);
        }),

      setScenePanorama: (sceneId, panorama) =>
        set((state) => {
          const scene = findScene(state, sceneId);
          if (scene) scene.panoramaImage = { id: "", sceneId, ...panorama };
        }),

      selectHotspot: (hotspotId) =>
        set((state) => {
          state.selectedHotspotId = hotspotId;
          if (hotspotId) state.panel = "hotspots";
        }),

      startPlacing: (type) =>
        set((state) => {
          state.placingType = type;
          state.selectedHotspotId = null;
          state.isLevelPanelOpen = false;
        }),

      cancelPlacing: () =>
        set((state) => {
          state.placingType = null;
        }),

      addHotspot: (hotspot, index) =>
        set((state) => {
          const scene = findScene(state, hotspot.sceneId);
          if (!scene) return;
          scene.hotspots.splice(index ?? scene.hotspots.length, 0, hotspot);
          markDirty(state, scene.id);
          state.placingType = null;
          if (state.activeSceneId === scene.id) {
            state.selectedHotspotId = hotspot.id;
            state.panel = "hotspots";
          }
        }),

      updateHotspot: (sceneId, hotspotId, patch) =>
        set((state) => {
          const hotspot = findScene(state, sceneId)?.hotspots.find((h) => h.id === hotspotId);
          if (!hotspot) return;
          Object.assign(hotspot, patch);
          markDirty(state, sceneId);
        }),

      deleteHotspot: (sceneId, hotspotId) =>
        set((state) => {
          const scene = findScene(state, sceneId);
          if (!scene) return;
          scene.hotspots = scene.hotspots.filter((h) => h.id !== hotspotId);
          markDirty(state, sceneId);
          if (state.selectedHotspotId === hotspotId) state.selectedHotspotId = null;
        }),

      setSaveStatus: (status) =>
        set((state) => {
          state.saveStatus = status;
        }),

      markSaved: (saved) =>
        set((state) => {
          for (const [id, revision] of Object.entries(saved)) {
            if (state.dirtyScenes[id] === revision) delete state.dirtyScenes[id];
          }
          state.saveStatus = "saved";
        }),
    };
  })
);

export const useActiveScene = () =>
  useEditorStore((s) => s.tour?.scenes.find((sc) => sc.id === s.activeSceneId));

export const useSelectedHotspot = () =>
  useEditorStore((s) =>
    s.tour?.scenes
      .find((sc) => sc.id === s.activeSceneId)
      ?.hotspots.find((h) => h.id === s.selectedHotspotId)
  );

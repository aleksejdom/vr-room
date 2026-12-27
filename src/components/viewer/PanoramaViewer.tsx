"use client";

import { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from "react";
import { RotateCw } from "lucide-react";
import type { Hotspot } from "@/types/tour";
import { getHotspotIcon } from "@/lib/hotspot-icons";
import { cn } from "@/lib/utils";

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export interface PanoramaViewerRef {
  getPosition: () => { yaw: number; pitch: number; zoom: number } | null;
  animateTo: (yaw: number, pitch: number) => Promise<void>;
  /** Schwenkt hin, ohne den Zoom zu ändern */
  lookAt: (yaw: number, pitch: number) => void;
  zoomBy: (delta: number) => void;
}

interface PanoramaViewerProps {
  imageUrl: string;
  /** Kleines Vorschaubild, das unscharf steht, bis das Panorama geladen ist */
  previewUrl?: string;
  hotspots?: Hotspot[];
  selectedHotspotId?: string | null;
  initialYaw?: number;
  initialPitch?: number;
  initialZoom?: number;
  /** Begradigung aus der Horizont-Ausrichtung (Grad, sphereCorrection) */
  horizonTilt?: number;
  horizonRoll?: number;
  /** Wasserwaagen-Gitter einblenden (Level-Korrektur-Panel im Editor) */
  showLevelGrid?: boolean;
  onHotspotClick?: (hotspot: Hotspot) => void;
  onSphereClick?: (pitch: number, yaw: number) => void;
  onHotspotMove?: (id: string, pitch: number, yaw: number) => void;
  onReady?: () => void;
  /** Automatische Drehung in Umdrehungen pro Minute, 0 = aus */
  autoRotateSpeed?: number;
  /**
   * "page": der Viewer steckt in einer scrollbaren Seite — Mausrad scrollt
   * weiter, auf Touch-Geräten dreht erst ein zweiter Finger das Panorama.
   */
  embedding?: "fullscreen" | "page";
  isEditorMode?: boolean;
  isPlacingHotspot?: boolean;
}

export const PanoramaViewer = forwardRef<PanoramaViewerRef, PanoramaViewerProps>(
  function PanoramaViewer(
    {
      imageUrl,
      previewUrl,
      hotspots = [],
      selectedHotspotId = null,
      initialYaw = 0,
      initialPitch = 0,
      initialZoom = 50,
      horizonTilt = 0,
      horizonRoll = 0,
      showLevelGrid = false,
      onHotspotClick,
      onSphereClick,
      onHotspotMove,
      onReady,
      autoRotateSpeed = 0,
      embedding = "fullscreen",
      isEditorMode = false,
      isPlacingHotspot = false,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const viewerRef        = useRef<any>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const autorotateRef    = useRef<any>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const markersPluginRef = useRef<any>(null);
    // Wendet die Horizont-Korrektur auf den Viewer an (Grad) — wird bei der
    // Viewer-Erstellung gesetzt, sobald THREE geladen ist
    const applyCorrectionRef = useRef<(tiltDeg: number, rollDeg: number) => void>(() => {});

    const [status, setStatus]     = useState<"loading" | "ready" | "error">("loading");
    const [hasImage, setHasImage] = useState(false);
    const [progress, setProgress] = useState(0);
    const [attempt, setAttempt]   = useState(0);

    const ignoreNextSelectRef  = useRef(false);
    const transitioningRef     = useRef(false);
    const isFirstImageRender   = useRef(true);

    // Prop refs — always hold the latest value so async PSV callbacks stay fresh
    const imageUrlRef          = useRef(imageUrl);
    const hotspotsRef          = useRef(hotspots);
    const selectedHotspotIdRef = useRef(selectedHotspotId);
    const initialYawRef        = useRef(initialYaw);
    const initialPitchRef      = useRef(initialPitch);
    const initialZoomRef       = useRef(initialZoom);
    const horizonTiltRef       = useRef(horizonTilt);
    const horizonRollRef       = useRef(horizonRoll);
    const onHotspotClickRef    = useRef(onHotspotClick);
    const onSphereClickRef     = useRef(onSphereClick);
    const onHotspotMoveRef     = useRef(onHotspotMove);
    const isPlacingHotspotRef  = useRef(isPlacingHotspot);
    const onReadyRef           = useRef(onReady);
    const autoRotateSpeedRef   = useRef(autoRotateSpeed);

    useEffect(() => { imageUrlRef.current         = imageUrl;         }, [imageUrl]);
    useEffect(() => { hotspotsRef.current         = hotspots;         }, [hotspots]);
    useEffect(() => { selectedHotspotIdRef.current= selectedHotspotId;}, [selectedHotspotId]);
    useEffect(() => { initialYawRef.current       = initialYaw;       }, [initialYaw]);
    useEffect(() => { initialPitchRef.current     = initialPitch;     }, [initialPitch]);
    useEffect(() => { initialZoomRef.current      = initialZoom;      }, [initialZoom]);
    useEffect(() => { horizonTiltRef.current      = horizonTilt;      }, [horizonTilt]);
    useEffect(() => { horizonRollRef.current      = horizonRoll;      }, [horizonRoll]);
    useEffect(() => { onHotspotClickRef.current   = onHotspotClick;   }, [onHotspotClick]);
    useEffect(() => { onSphereClickRef.current    = onSphereClick;    }, [onSphereClick]);
    useEffect(() => { onHotspotMoveRef.current    = onHotspotMove;    }, [onHotspotMove]);
    useEffect(() => { isPlacingHotspotRef.current = isPlacingHotspot; }, [isPlacingHotspot]);
    useEffect(() => { onReadyRef.current          = onReady;          }, [onReady]);

    const buildMarkers = useCallback(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (hs: Hotspot[], selId: string | null): any[] =>
        hs.map((h) => ({
          id: h.id,
          position: { yaw: `${h.yaw}deg`, pitch: `${h.pitch}deg` },
          html: buildHotspotHtml(h, h.id === selId),
          // Raum-Schilder passen sich dem Text an, Icon-Marker sind fix 44px
          size: h.type === "room_label" ? undefined : { width: 44, height: 44 },
          anchor: "center center",
          data: h,
          tooltip:
            h.label && h.type !== "room_label"
              ? { content: escapeHtml(h.label), position: "top center" }
              : undefined,
        })),
      []
    );

    const rebuildMarkers = useCallback(() => {
      const plugin = markersPluginRef.current;
      if (!plugin) return;
      try {
        plugin.clearMarkers();
        buildMarkers(hotspotsRef.current, selectedHotspotIdRef.current)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .forEach((m: any) => plugin.addMarker(m));
      } catch { /* plugin not ready */ }
    }, [buildMarkers]);

    // Expose methods to parent (editor viewport save + public viewer pan-to-hotspot)
    useImperativeHandle(ref, () => ({
      getPosition: () => {
        const v = viewerRef.current;
        if (!v) return null;
        const pos = v.getPosition();
        return {
          yaw:   pos.yaw   * RAD_TO_DEG,
          pitch: pos.pitch * RAD_TO_DEG,
          zoom:  v.getZoomLevel(),
        };
      },
      animateTo: (yaw, pitch) => {
        const v = viewerRef.current;
        if (!v) return Promise.resolve();
        return (v.animate({
          yaw:   yaw   * DEG_TO_RAD,
          pitch: pitch * DEG_TO_RAD,
          zoom:  60,
          speed: "8rpm",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        }) as any).then?.(() => {}) ?? Promise.resolve();
      },
      lookAt: (yaw, pitch) => {
        viewerRef.current?.animate({
          yaw:   yaw   * DEG_TO_RAD,
          pitch: pitch * DEG_TO_RAD,
          speed: 500,
        });
      },
      zoomBy: (delta) => {
        const v = viewerRef.current;
        if (!v) return;
        const zoom = Math.max(0, Math.min(100, v.getZoomLevel() + delta));
        v.animate({ zoom, speed: 250 });
      },
    }));

    const startAutorotate = useCallback(() => {
      const plugin = autorotateRef.current;
      if (!plugin) return;
      plugin.setOptions({
        autorotateSpeed: `${autoRotateSpeedRef.current}rpm`,
        // Auf Augenhöhe der aktuellen Ansicht bleiben, statt den Blick zu kippen
        autorotatePitch: viewerRef.current?.getPosition().pitch,
      });
      plugin.start();
    }, []);

    useEffect(() => {
      autoRotateSpeedRef.current = autoRotateSpeed;
      if (autoRotateSpeed > 0) startAutorotate();
      else autorotateRef.current?.stop();
    }, [autoRotateSpeed, startAutorotate]);

    // ── Create viewer ONCE on mount ────────────────────────────────────────
    useEffect(() => {
      if (!containerRef.current) return;
      isFirstImageRender.current = true; // reset for StrictMode safety

      let destroyed = false;
      let removeDragListeners: (() => void) | null = null;

      (async () => {
        const [{ Viewer }, { MarkersPlugin }, { AutorotatePlugin }, THREE] = await Promise.all([
          import("@photo-sphere-viewer/core"),
          import("@photo-sphere-viewer/markers-plugin"),
          import("@photo-sphere-viewer/autorotate-plugin"),
          import("three"),
        ]);
        await Promise.all([
          import("@photo-sphere-viewer/core/index.css"),
          import("@photo-sphere-viewer/markers-plugin/index.css"),
        ]);

        if (destroyed || !containerRef.current) return;

        const viewer = new Viewer({
          container:       containerRef.current,
          panorama:        imageUrlRef.current,
          defaultYaw:      `${initialYawRef.current}deg`,
          defaultPitch:    `${initialPitchRef.current}deg`,
          defaultZoomLvl:  initialZoomRef.current,
          sphereCorrection: {
            tilt: horizonTiltRef.current * DEG_TO_RAD,
            roll: horizonRollRef.current * DEG_TO_RAD,
          },
          navbar:          false,
          touchmoveTwoFingers: embedding === "page",
          mousewheel:          embedding !== "page",
          mousewheelCtrlKey:   false,
          loadingTxt:      "",
          lang: {
            twoFingers: "Mit zwei Fingern umsehen",
            loadError:  "Das Panorama konnte nicht geladen werden",
          },
          plugins: [
            [MarkersPlugin, {
              markers: buildMarkers(hotspotsRef.current, selectedHotspotIdRef.current),
            }],
            [AutorotatePlugin, { autostartDelay: undefined, autostartOnIdle: false }],
          ],
        });

        viewerRef.current = viewer;
        if (process.env.NODE_ENV === "development") {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).__psv = viewer;
        }

        // ── Horizont-Korrektur ────────────────────────────────────────────
        // PSVs Equirect-Adapter rendert über einen Raycasting-Shader, der die
        // Textur aus der Blickrichtung berechnet — die Mesh-Rotation von
        // sphereCorrection ist dort wirkungslos. Deshalb injizieren wir eine
        // Korrektur-Matrix direkt in den Fragment-Shader (Semantik identisch
        // zu sphereCorrection: Content erscheint um Rx(tilt)·Rz(roll) gedreht).
        // Fällt bei anderen Adaptern/Versionen auf sphereCorrection zurück.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const patchMaterial = (material: any): boolean => {
          if (!material?.fragmentShader?.includes("vec3 rayDir = vWorldPos - cameraPosition")) {
            return false;
          }
          if (!material.uniforms.correctionMatrix) {
            material.uniforms.correctionMatrix = { value: new THREE.Matrix3() };
            material.fragmentShader = material.fragmentShader
              .replace(
                "uniform float radius;",
                "uniform float radius;\nuniform mat3 correctionMatrix;"
              )
              .replace(
                "float u = atan(-dir.x, dir.z)",
                "dir = correctionMatrix * dir;\n    float u = atan(-dir.x, dir.z)"
              );
            material.needsUpdate = true;
          }
          return true;
        };
        applyCorrectionRef.current = (tiltDeg: number, rollDeg: number) => {
          if (!viewerRef.current) return;
          const t = tiltDeg * DEG_TO_RAD;
          const r = rollDeg * DEG_TO_RAD;
          // Abtastrichtung mit R⁻¹ = Rz(−roll)·Rx(−tilt) drehen
          const m4 = new THREE.Matrix4()
            .makeRotationZ(-r)
            .multiply(new THREE.Matrix4().makeRotationX(-t));
          try {
            // Während einer Crossfade-Transition existieren kurzzeitig zwei
            // Meshes gleichzeitig in der Szene (altes + neues, noch
            // unsichtbares Panorama) — deshalb die ganze Szene durchsuchen
            // statt nur renderer.mesh zu patchen. Sonst trägt das neue Mesh
            // die Korrektur nicht und der Horizont "springt" sichtbar in
            // Position, sobald der Crossfade endet und PSV es einblendet.
            let patchedAny = false;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (viewer as any).renderer?.scene?.traverse((obj: any) => {
              if (patchMaterial(obj.material)) {
                obj.material.uniforms.correctionMatrix.value.setFromMatrix4(m4);
                patchedAny = true;
              }
            });
            if (!patchedAny) {
              viewer.setOption("sphereCorrection", { tilt: t, roll: r });
            }
            viewer.needsUpdate();
          } catch { /* viewer not ready */ }
        };
        viewer.addEventListener(
          "ready",
          () => {
            applyCorrectionRef.current(horizonTiltRef.current, horizonRollRef.current);
            if (autoRotateSpeedRef.current > 0) startAutorotate();
            onReadyRef.current?.();
          },
          { once: true }
        );
        viewer.addEventListener("load-progress", ({ progress: p }) => setProgress(p));
        viewer.addEventListener("panorama-loaded", () => {
          setStatus("ready");
          setHasImage(true);
        });
        // Statt der englischen PSV-Fehlermeldung zeigen wir die eigene Anzeige
        viewer.addEventListener("panorama-error", () => {
          viewer.hideError();
          setStatus("error");
        });

        // setPanorama() erzeugt für den Crossfade intern ein zweites,
        // zunächst unsichtbares Mesh (renderer.transition() in
        // @photo-sphere-viewer/core). Ohne diesen Hook bekäme es die
        // Horizont-Korrektur erst im .then()-Handler nach Transitionsende —
        // der Horizont würde im letzten Frame sichtbar springen. Wir patchen
        // das neue Mesh daher synchron direkt bei seiner Erzeugung, noch
        // bevor der erste Crossfade-Frame gerendert wird.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rendererSvc = (viewer as any).renderer;
        if (rendererSvc && typeof rendererSvc.transition === "function") {
          const originalTransition = rendererSvc.transition.bind(rendererSvc);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rendererSvc.transition = (...args: any[]) => {
            const animation = originalTransition(...args);
            applyCorrectionRef.current(horizonTiltRef.current, horizonRollRef.current);
            return animation;
          };
        }

        autorotateRef.current = viewer.getPlugin(AutorotatePlugin);
        const markersPlugin = viewer.getPlugin(MarkersPlugin);
        markersPluginRef.current = markersPlugin;

        markersPlugin.addEventListener(
          "select-marker",
          ({ marker }: { marker: { data: Hotspot } }) => {
            if (ignoreNextSelectRef.current) {
              ignoreNextSelectRef.current = false;
              return;
            }
            if (!isEditorMode || !isPlacingHotspotRef.current) {
              onHotspotClickRef.current?.(marker.data);
            }
          }
        );

        viewer.addEventListener(
          "click",
          ({ data }: { data: { pitch: number; yaw: number } }) => {
            if (isEditorMode) {
              onSphereClickRef.current?.(data.pitch, data.yaw);
            }
          }
        );

        // ── Drag-to-reposition markers (editor only) ──────────────────────
        if (isEditorMode) {
          const container = viewer.container;

          type DragState = {
            id: string; active: boolean;
            startX: number; startY: number;
            lastPos: { pitch: number; yaw: number } | null;
          };
          let drag: DragState | null = null;

          const onCaptureMove = (ev: MouseEvent) => {
            if (!drag) return;
            const dx = ev.clientX - drag.startX;
            const dy = ev.clientY - drag.startY;
            if (!drag.active && Math.hypot(dx, dy) < 6) return;
            drag.active = true;
            ev.stopPropagation();
            const rect = container.getBoundingClientRect();
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const pos = (viewer as any).dataHelper.viewerCoordsToSphericalCoords({
              x: ev.clientX - rect.left,
              y: ev.clientY - rect.top,
            });
            drag.lastPos = pos;
            try {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (markersPlugin as any).updateMarker({
                id: drag.id,
                position: { yaw: pos.yaw, pitch: pos.pitch },
              });
            } catch { /* not ready */ }
          };

          const onMouseDown = (ev: MouseEvent) => {
            if (ev.button !== 0) return;
            const el = (ev.target as HTMLElement).closest(
              '[id^="psv-marker-"]'
            ) as HTMLElement | null;
            if (!el) return;
            drag = {
              id: el.id.slice("psv-marker-".length),
              active: false,
              startX: ev.clientX,
              startY: ev.clientY,
              lastPos: null,
            };
          };

          const onMouseUp = () => {
            if (!drag) return;
            if (drag.active && drag.lastPos) {
              ignoreNextSelectRef.current = true;
              onHotspotMoveRef.current?.(
                drag.id,
                drag.lastPos.pitch * RAD_TO_DEG,
                drag.lastPos.yaw  * RAD_TO_DEG,
              );
            }
            drag = null;
          };

          container.addEventListener("mousedown", onMouseDown);
          container.addEventListener("mousemove", onCaptureMove, { capture: true });
          document.addEventListener("mouseup", onMouseUp);

          removeDragListeners = () => {
            container.removeEventListener("mousedown", onMouseDown);
            container.removeEventListener("mousemove", onCaptureMove, { capture: true });
            document.removeEventListener("mouseup", onMouseUp);
          };
        }
      })();

      return () => {
        destroyed = true;
        removeDragListeners?.();
        viewerRef.current?.destroy();
        viewerRef.current       = null;
        markersPluginRef.current = null;
        autorotateRef.current    = null;
      };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Kuula-style scene transition: crossfade dissolve between panoramas ──
    useEffect(() => {
      if (isFirstImageRender.current) {
        isFirstImageRender.current = false;
        return;
      }
      const v = viewerRef.current;
      if (!v) return;

      transitioningRef.current = true;
      setStatus("loading");
      setProgress(0);

      // PSV crossfade: old panorama dissolves into new one simultaneously,
      // new scene starts at the saved viewport position immediately.
      // NB: `transition` must be an object — a bare number silently falls
      // through to PSV's 1500ms/rotate-camera default (see
      // getTransitionOptions in @photo-sphere-viewer/core), which is what
      // caused the visible "jump" once the horizon correction below is
      // reapplied only at the very end of that longer transition.
      (v.setPanorama(imageUrl, {
        transition: { speed: 400, rotation: false, effect: "fade" },
        showLoader:  false,
        position: {
          yaw:   initialYawRef.current   * DEG_TO_RAD,
          pitch: initialPitchRef.current * DEG_TO_RAD,
        },
        zoom: initialZoomRef.current,
        sphereCorrection: {
          tilt: horizonTiltRef.current * DEG_TO_RAD,
          roll: horizonRollRef.current * DEG_TO_RAD,
        },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any) as Promise<boolean>)
        .then((completed) => {
          // false: von einem neueren Szenenwechsel abgelöst, der selbst aufräumt
          if (!viewerRef.current || completed === false) return;
          transitioningRef.current = false;
          // setPanorama erzeugt ein neues Mesh → Shader-Korrektur neu anwenden
          applyCorrectionRef.current(horizonTiltRef.current, horizonRollRef.current);
          rebuildMarkers();
          if (autoRotateSpeedRef.current > 0) startAutorotate();
        })
        .catch(() => {
          transitioningRef.current = false;
        });
    }, [imageUrl, attempt, rebuildMarkers, startAutorotate]);

    // ── Horizont-Korrektur live anwenden ───────────────────────────────────
    // Greift bei Auto-Ausrichtung und beim Ziehen des Level-Reglers der
    // aktiven Szene. Bei Szenenwechseln ist transitioningRef gesetzt (Effekt
    // oben läuft zuerst) und setPanorama übernimmt die Korrektur selbst.
    useEffect(() => {
      if (!viewerRef.current || transitioningRef.current) return;
      applyCorrectionRef.current(horizonTilt, horizonRoll);
    }, [horizonTilt, horizonRoll]);

    // ── Wasserwaagen-Gitter (Level-Korrektur-Panel) ────────────────────────
    // Weltfestes Lat/Long-Gitter als Nivellier-Referenz: es bleibt gerade,
    // während das Panorama darunter per sphereCorrection gedreht wird.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const levelGridRef = useRef<any>(null);
    useEffect(() => {
      let cancelled = false;
      const v = viewerRef.current;
      if (showLevelGrid) {
        if (!v || levelGridRef.current) return;
        (async () => {
          const THREE = await import("three");
          const viewer = viewerRef.current;
          if (cancelled || !viewer || levelGridRef.current) return;

          const group = new THREE.Group();
          const mat = new THREE.LineBasicMaterial({
            color: 0xc6e234, transparent: true, opacity: 0.3, depthTest: false,
          });
          const equatorMat = new THREE.LineBasicMaterial({
            color: 0xc6e234, transparent: true, opacity: 0.9, depthTest: false,
          });
          const R = 8;
          const SEG = 72;

          // Breitengrade (Äquator hervorgehoben = Ziel-Horizont)
          for (let lat = -75; lat <= 75; lat += 15) {
            const phi = lat * DEG_TO_RAD;
            const pts = [];
            for (let i = 0; i <= SEG; i++) {
              const t = (i / SEG) * Math.PI * 2;
              pts.push(new THREE.Vector3(
                R * Math.cos(phi) * Math.cos(t),
                R * Math.sin(phi),
                R * Math.cos(phi) * Math.sin(t)
              ));
            }
            const line = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(pts),
              lat === 0 ? equatorMat : mat
            );
            line.renderOrder = 10;
            group.add(line);
          }
          // Längengrade (senkrechte Referenzlinien)
          for (let lon = 0; lon < 360; lon += 15) {
            const th = lon * DEG_TO_RAD;
            const pts = [];
            for (let i = 0; i <= SEG / 2; i++) {
              const p = -Math.PI / 2 + (i / (SEG / 2)) * Math.PI;
              pts.push(new THREE.Vector3(
                R * Math.cos(p) * Math.cos(th),
                R * Math.sin(p),
                R * Math.cos(p) * Math.sin(th)
              ));
            }
            const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
            line.renderOrder = 10;
            group.add(line);
          }

          levelGridRef.current = group;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (viewer as any).renderer.addObject(group);
          viewer.needsUpdate();
        })();
      } else if (levelGridRef.current && v) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (v as any).renderer.removeObject(levelGridRef.current);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        levelGridRef.current.traverse((obj: any) => obj.geometry?.dispose?.());
        levelGridRef.current = null;
        v.needsUpdate();
      }
      return () => { cancelled = true; };
    }, [showLevelGrid]);

    // ── Rebuild markers when hotspots / selection changes (not during transition) ──
    useEffect(() => {
      if (transitioningRef.current) return;
      rebuildMarkers();
    }, [hotspots, selectedHotspotId, rebuildMarkers]);

    return (
      <div className="relative h-full w-full overflow-hidden bg-ink">
        <div
          ref={containerRef}
          className="h-full w-full"
          style={{ cursor: isPlacingHotspot ? "crosshair" : undefined }}
        />

        {previewUrl && (
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500",
              hasImage && "opacity-0"
            )}
          >
            <div
              className="absolute -inset-8 bg-cover bg-center blur-lg"
              style={{ backgroundImage: `url("${previewUrl}")`, backgroundSize: "auto 180%" }}
            />
          </div>
        )}

        {status === "loading" && (
          <div
            role="progressbar"
            aria-label="Panorama lädt"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 bg-black/20"
          >
            <div
              className="h-full bg-level transition-[width] duration-200"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
        )}

        {status === "error" && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-ink/80 p-6 text-center text-white">
            <div className="space-y-3">
              <p className="text-sm">
                Das Panorama konnte nicht geladen werden. Prüfe deine Internetverbindung.
              </p>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-ink hover:bg-white/90"
              >
                <RotateCw className="size-4" />
                Erneut laden
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
);

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Der Wert landet in HTML, deshalb nur echte Hex-Farben durchlassen
function safeColor(color: string | null | undefined): string {
  return color && /^#[0-9a-f]{3,8}$/i.test(color) ? color : "#ffffff";
}

// Styles der Marker: „Panorama-Marker“ in globals.css
function buildHotspotHtml(h: Hotspot, selected: boolean): string {
  const state = selected ? " is-selected" : "";
  const style = `color:${safeColor(h.iconColor)}`;

  // Räumlichkeit: Text direkt als lesbares Schild rendern statt Icon
  if (h.type === "room_label") {
    const text = escapeHtml(h.content?.text || h.label || "Raum");
    return `<div class="pano-label${state}" style="${style}">${text}</div>`;
  }
  return `
    <div class="pano-marker${state}" style="${style}">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        ${getHotspotIcon(h.iconType).svg}
      </svg>
    </div>`;
}

# VR-Rooms

360°-Rundgänge aus Panoramafotos bauen, per Link teilen und auf Websites einbetten.
Next.js (App Router), PostgreSQL mit Drizzle, S3-kompatibler Speicher, Photo Sphere Viewer.

## Lokal starten

```bash
npm ci
cp .env.example .env.local   # Werte eintragen
npm run db:push              # Tabellen anlegen
npm run dev                  # http://localhost:3000
```

Vor einem Commit: `npm run typecheck && npm run lint && npm run build`

## Aufbau

| Ort | Inhalt |
| --- | --- |
| `src/app/(editor)` | Editor einer Tour, bildschirmfüllend |
| `src/app/(dashboard)` | Projekte und Touren |
| `src/app/(public)` | Rundgang (`/tour/[slug]`) und Einbettung (`/embed/[slug]`) |
| `src/lib/actions` | Server-Actions, alle Schreibzugriffe |
| `src/lib/server` | Zugriffsprüfung (`access.ts`) und Lesezugriffe (`tours.ts`) |
| `src/lib/validation.ts` | Zod-Schemas für alles, was vom Client kommt |
| `src/store/editorStore.ts` | Zustand des Editors |

## Gut zu wissen

- **Speichern im Editor:** Hotspots sichert `useAutosave` kurz nach der letzten Eingabe. Alles andere
  (Namen, Reihenfolge, Startansicht, Horizont) speichert sofort über eine eigene Server-Action. Der
  Editor lädt die Tour nur einmal; spätere Server-Renderings überschreiben seinen Stand nicht.
- **Neue Server-Action?** Besitz immer über `findOwnedTour` oder `findOwnedScene` prüfen.
- **Photo Sphere Viewer** ist auf eine exakte Version festgelegt. `PanoramaViewer` ergänzt dessen
  Shader um die Horizont-Korrektur, das kann bei einem Update brechen.
- **Tour-Adressen** bleiben nach der ersten Veröffentlichung gleich, auch wenn die Tour umbenannt wird.

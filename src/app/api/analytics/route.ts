import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { analyticsEvents, tours } from "@/lib/db/schema";

const eventSchema = z.object({
  tourId: z.uuid(),
  sceneId: z.uuid().nullish(),
  hotspotId: z.uuid().nullish(),
  eventType: z.enum(["tour_view", "scene_view", "hotspot_click", "tour_complete"]),
  sessionId: z.string().max(64).nullish(),
});

export async function POST(req: Request) {
  const parsed = eventSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  const event = parsed.data;

  const tour = await db.query.tours.findFirst({
    where: and(eq(tours.id, event.tourId), eq(tours.status, "published")),
    columns: { id: true },
  });
  if (!tour) return NextResponse.json({ error: "Unknown tour" }, { status: 404 });

  const ua = req.headers.get("user-agent") ?? "";
  try {
    await db.insert(analyticsEvents).values({
      ...event,
      deviceType: /mobile|android|iphone|ipad/i.test(ua) ? "mobile" : "desktop",
      referrer: req.headers.get("referer")?.slice(0, 500) ?? null,
    });
  } catch {
    // Szene oder Hotspot existiert nicht (mehr) — für Besucher unerheblich
    return NextResponse.json({ error: "Invalid reference" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

import { PutObjectCommand } from "@aws-sdk/client-s3";
import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { r2 } from "@/lib/r2";
import { findOwnedScene, getUserId } from "@/lib/server/access";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 30 * 1024 * 1024;

// Panoramen werden fürs Web neu kodiert, wenn sie eine dieser Grenzen reißen.
// 8192px reicht für scharfe Darstellung im Viewer, Qualität 80 ist visuell
// praktisch verlustfrei — aus 15–20 MB Originalen werden typisch 3–5 MB.
const MAX_WIDTH = 8192;
const RECOMPRESS_THRESHOLD = 6 * 1024 * 1024;
const JPEG_QUALITY = 80;
// 30-MB-Uploads sind auth-geschützt; großzügiges Limit statt Default (268 MP)
const MAX_INPUT_PIXELS = 512 * 1024 * 1024;

const THUMBNAIL_WIDTH = 1600;
const HOTSPOT_IMAGE_WIDTH = 2000;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function store(key: string, body: Buffer) {
  await r2.send(
    new PutObjectCommand({
      Bucket: process.env.MINIO_BUCKET_NAME!,
      Key: key,
      Body: body,
      ContentType: "image/jpeg",
      ContentLength: body.length,
    })
  );
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) return fail("Bitte melde dich erneut an.", 401);

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  const sceneId = formData?.get("sceneId");
  const kind = formData?.get("kind") === "image" ? "image" : "panorama";

  if (!(file instanceof File) || typeof sceneId !== "string") return fail("Fehlende Angaben.");
  if (!ALLOWED_TYPES.includes(file.type)) return fail("Bitte ein JPG, PNG oder WebP wählen.");
  if (file.size > MAX_SIZE) return fail("Die Datei ist größer als 30 MB.");
  if (!(await findOwnedScene(sceneId, userId))) return fail("Szene nicht gefunden.", 404);

  const input = Buffer.from(await file.arrayBuffer());
  const image = () => sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  const resized = (width: number, quality: number) =>
    image().resize({ width, withoutEnlargement: true }).jpeg({ quality, mozjpeg: true });
  const prefix = `panoramas/${userId}/${sceneId}`;

  try {
    if (kind === "image") {
      const { data, info } = await resized(HOTSPOT_IMAGE_WIDTH, JPEG_QUALITY).toBuffer({
        resolveWithObject: true,
      });
      const key = `${prefix}/img-${nanoid()}.jpg`;
      await store(key, data);
      return NextResponse.json({
        key,
        url: `/api/media/${key}`,
        width: info.width,
        height: info.height,
        fileSize: data.length,
      });
    }

    const meta = await image().metadata();
    const needsRecompress =
      (meta.width ?? 0) > MAX_WIDTH ||
      (meta.orientation ?? 1) !== 1 ||
      file.type !== "image/jpeg" ||
      meta.format !== "jpeg" ||
      file.size > RECOMPRESS_THRESHOLD;

    let panorama = input;
    let { width, height } = meta;
    if (needsRecompress) {
      const out = await image()
        .resize({ width: MAX_WIDTH, withoutEnlargement: true })
        // XMP-/GPano-Daten erhalten — PSV braucht sie für Teilpanoramen
        .keepMetadata()
        .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      panorama = out.data;
      ({ width, height } = out.info);
    }

    // Kleine Vorschau für Listen und als Platzhalter, während das Original lädt
    const thumbnail = await resized(THUMBNAIL_WIDTH, 70).toBuffer();
    const id = nanoid();
    const key = `${prefix}/${id}.jpg`;
    const thumbnailKey = `${prefix}/${id}-thumb.jpg`;
    await Promise.all([store(key, panorama), store(thumbnailKey, thumbnail)]);

    return NextResponse.json({
      key,
      thumbnailKey,
      url: `/api/media/${key}`,
      thumbnailUrl: `/api/media/${thumbnailKey}`,
      width: width ?? 0,
      height: height ?? 0,
      fileSize: panorama.length,
    });
  } catch (err) {
    console.error("[upload] failed:", err);
    const unreadable = err instanceof Error && /unsupported|corrupt|premature|Input|VipsJpeg/i.test(err.message);
    return unreadable
      ? fail("Das Bild lässt sich nicht lesen. Exportiere es neu als JPG und versuche es noch einmal.")
      : fail("Speichern fehlgeschlagen. Bitte versuche es gleich noch einmal.", 502);
  }
}

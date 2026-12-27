import { GetObjectCommand, NoSuchKey } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { r2 } from "@/lib/r2";

const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const key = (await params).key.join("/");
  // Öffentliche Route: nur Panoramen ausliefern, nicht den ganzen Bucket
  if (!key.startsWith("panoramas/")) return notFound();

  try {
    const object = await r2.send(
      new GetObjectCommand({ Bucket: process.env.MINIO_BUCKET_NAME!, Key: key })
    );
    if (!object.Body) return notFound();

    const headers = new Headers({
      "Content-Type": object.ContentType ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
    if (object.ContentLength) headers.set("Content-Length", String(object.ContentLength));
    return new Response(object.Body.transformToWebStream(), { headers });
  } catch (err) {
    if (err instanceof NoSuchKey) return notFound();
    console.error("[media] storage error:", err);
    return NextResponse.json({ error: "Storage unavailable" }, { status: 502 });
  }
}

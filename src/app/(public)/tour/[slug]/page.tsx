import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import { PublicTourViewer } from "@/components/viewer/PublicTourViewer";
import { getPublicTour } from "@/lib/server/tours";
import { pluralize } from "@/lib/utils";

// Immer frisch rendern: DB-Queries sind für den Router unsichtbar, sonst
// würde die Seite in Produktion gecacht und gespeicherte Startansichten,
// Hotspots etc. erst nach einem Redeploy sichtbar.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/tour/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicTour(slug);
  if (!result) return { title: "Rundgang nicht gefunden" };

  const { tour, isPreview } = result;
  if (isPreview) return { title: `Vorschau: ${tour.name}`, robots: { index: false } };

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const protocol = h.get("x-forwarded-proto") ?? "http";
  const start = tour.scenes.find((s) => s.id === tour.startSceneId);
  const description = `360°-Rundgang mit ${pluralize(tour.scenes.length, "Szene", "Szenen")}. Im Browser umsehen, ohne App.`;
  return {
    metadataBase: new URL(`${protocol}://${host}`),
    title: tour.name,
    description,
    openGraph: {
      title: tour.name,
      description,
      type: "website",
      locale: "de_DE",
      siteName: "VR-Rooms",
      images: start ? [start.panoramaImage.thumbnailUrl] : [],
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function PublicTourPage({ params }: PageProps<"/tour/[slug]">) {
  const { slug } = await params;
  const result = await getPublicTour(slug);
  if (!result) notFound();

  const { tour, isPreview } = result;
  // Startpanorama schon mit dem HTML anstoßen, statt erst nach Hydration.
  // PSV lädt per fetch() → as:"fetch" + crossOrigin, damit der Preload matcht.
  const start = tour.scenes.find((s) => s.id === tour.startSceneId);
  if (start) preload(start.panoramaImage.url, { as: "fetch", crossOrigin: "anonymous" });

  return (
    <main className="h-dvh w-full">
      <PublicTourViewer tour={tour} isPreview={isPreview} />
    </main>
  );
}

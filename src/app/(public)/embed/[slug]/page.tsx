import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import { PublicTourViewer } from "@/components/viewer/PublicTourViewer";
import { getPublicTour } from "@/lib/server/tours";

// Immer frisch rendern — siehe tour/[slug]/page.tsx
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Rundgang", robots: { index: false } };

function isAllowedReferrer(referrer: string | null, allowedDomains: string[]) {
  if (allowedDomains.length === 0 || !referrer) return true;
  try {
    const host = new URL(referrer).hostname;
    return allowedDomains.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export default async function EmbedPage({ params }: PageProps<"/embed/[slug]">) {
  const { slug } = await params;
  const result = await getPublicTour(slug);
  if (!result) notFound();
  const { tour, isPreview, embedSettings, allowedDomains } = result;

  if (!isAllowedReferrer((await headers()).get("referer"), allowedDomains)) {
    return (
      <main className="grid h-dvh place-items-center bg-ink p-6 text-center text-white">
        Dieser Rundgang darf auf dieser Website nicht eingebettet werden.
      </main>
    );
  }

  const start = tour.scenes.find((s) => s.id === tour.startSceneId);
  if (start) preload(start.panoramaImage.url, { as: "fetch", crossOrigin: "anonymous" });

  return (
    <main className="h-dvh w-full overflow-hidden">
      <PublicTourViewer
        tour={tour}
        isPreview={isPreview}
        options={{ ...embedSettings, showBranding: false, showShare: false }}
      />
    </main>
  );
}

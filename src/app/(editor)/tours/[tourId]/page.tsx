import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TourEditor } from "@/components/editor/TourEditor";
import { requireUserId } from "@/lib/server/access";
import { getEditorTour } from "@/lib/server/tours";

export const metadata: Metadata = { title: "Tour bearbeiten" };

export default async function TourEditorPage({ params }: PageProps<"/tours/[tourId]">) {
  const { tourId } = await params;
  const tour = await getEditorTour(tourId, await requireUserId());
  if (!tour) notFound();
  return <TourEditor key={tour.id} initialTour={tour} />;
}

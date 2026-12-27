import type { Metadata } from "next";
import { ProjectsClient } from "@/components/projects/ProjectsClient";
import { requireUserId } from "@/lib/server/access";
import { getProjectOverview } from "@/lib/server/tours";

export const metadata: Metadata = { title: "Projekte" };

export default async function DashboardPage() {
  const projects = await getProjectOverview(await requireUserId());
  return <ProjectsClient projects={projects} />;
}

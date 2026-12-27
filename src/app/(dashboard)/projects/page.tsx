import { redirect } from "next/navigation";

// Übersicht und Projektliste sind eine Seite; alte Lesezeichen funktionieren weiter
export default function ProjectsPage() {
  redirect("/dashboard");
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/common/Logo";
import { DemoTour } from "@/components/landing/DemoTour";
import { buttonVariants } from "@/components/ui/button";
import { getUserId } from "@/lib/server/access";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    title: "Panoramen hochladen",
    text: "Zieh die 360°-Fotos deiner Kamera in den Editor. Aus jedem Bild wird ein Raum. Schiefe Aufnahmen richtet VR-Rooms am Horizont aus.",
  },
  {
    title: "Räume verbinden",
    text: "Setz Übergänge direkt ins Bild und ergänze Infos, Fotos, Videos oder Links dort, wo Besucher danach suchen.",
  },
  {
    title: "Rundgang teilen",
    text: "Verschick einen Link oder bette den Rundgang auf deiner Website ein. Er läuft im Browser, auf dem Handy wie am Rechner.",
  },
];

export default async function HomePage() {
  if (await getUserId()) redirect("/dashboard");

  return (
    <div className="bg-card">
      <div className="flex min-h-dvh flex-col">
        <header className="mx-auto flex h-18 w-full max-w-7xl shrink-0 items-center justify-between px-5 sm:px-8">
          <Logo />
          <Link href="/sign-in" className={buttonVariants({ variant: "ghost" })}>
            Anmelden
          </Link>
        </header>

        <div className="mx-auto grid w-full max-w-7xl items-end gap-x-12 gap-y-6 px-5 pt-6 pb-8 sm:px-8 lg:grid-cols-[3fr_2fr] lg:pt-10 lg:pb-12">
          <h1 className="font-wide text-[clamp(2.25rem,5.2vw,4.5rem)] leading-[1.02]">
            Räume zeigen, bevor jemand kommt
          </h1>
          <div className="space-y-5">
            <p className="max-w-prose text-lg text-muted-foreground text-pretty">
              VR-Rooms macht aus 360°-Fotos einen Rundgang für Immobilien, Hotels und Praxen. Du
              baust ihn im Browser und teilst ihn per Link.
            </p>
            <Link href="/sign-up" className={buttonVariants({ size: "lg" })}>
              Ersten Rundgang bauen
            </Link>
          </div>
        </div>

        <section aria-label="Beispiel-Rundgang" className="relative min-h-[26rem] flex-1">
          <div className="absolute inset-0">
            <DemoTour />
          </div>
        </section>
      </div>

      <main className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <h2 className="font-wide max-w-2xl text-3xl sm:text-4xl">Vom Foto zum Rundgang</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-12">
          {STEPS.map((step, i) => (
            <li key={step.title} className="border-t-2 border-ink pt-5">
              <h3 className="flex gap-3 text-xl font-semibold">
                <span className="tabular-nums">{i + 1}.</span>
                {step.title}
              </h3>
              <p className="mt-3 text-muted-foreground text-pretty">{step.text}</p>
            </li>
          ))}
        </ol>
      </main>

      <footer className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-12 sm:px-8">
          <p className="font-wide text-2xl">Hast du schon Panoramen?</p>
          <Link
            href="/sign-up"
            className={cn(buttonVariants({ size: "lg" }), "bg-level text-ink hover:bg-level/90")}
          >
            Konto erstellen
          </Link>
        </div>
      </footer>
    </div>
  );
}

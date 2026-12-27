import Link from "next/link";
import { Logo } from "@/components/common/Logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md space-y-6">
        <Logo />
        <h1 className="font-wide text-3xl">Diese Seite gibt es nicht</h1>
        <p className="text-lg text-muted-foreground text-pretty">
          Vielleicht wurde der Rundgang zurückgezogen oder der Link ist unvollständig. Frag am besten
          bei der Person nach, von der du ihn hast.
        </p>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          Zur Startseite
        </Link>
      </div>
    </main>
  );
}

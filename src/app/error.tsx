"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md space-y-6">
        <h1 className="font-wide text-3xl">Die Seite konnte nicht geladen werden</h1>
        <p className="text-lg text-muted-foreground text-pretty">
          Meist hilft ein zweiter Versuch. Bleibt der Fehler, ist der Server gerade nicht erreichbar.
          {error.digest && ` Fehlernummer ${error.digest}.`}
        </p>
        <Button size="lg" onClick={retry}>
          Noch einmal laden
        </Button>
      </div>
    </main>
  );
}

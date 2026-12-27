import { Loader2 } from "lucide-react";

export default function EditorLoading() {
  return (
    <div className="grid h-dvh place-items-center" role="status">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
      <span className="sr-only">Editor lädt</span>
    </div>
  );
}

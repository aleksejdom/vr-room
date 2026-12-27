import { toast } from "sonner";

export async function copyText(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
  } catch {
    toast.error("Kopieren hat nicht geklappt", {
      description: "Markiere den Text und kopiere ihn von Hand.",
    });
  }
}

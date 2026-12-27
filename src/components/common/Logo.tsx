import { cn } from "@/lib/utils";

/** Bildmarke: die Libelle einer Wasserwaage, eingespielt auf Mitte. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 24" className={cn("h-5 w-auto", className)} aria-hidden="true">
      <rect x="1" y="3" width="38" height="18" rx="9" fill="var(--level)" />
      <circle cx="20" cy="12" r="6" fill="#fff" />
      <path d="M12 3v18M28 3v18" stroke="var(--ink)" strokeWidth="1.6" />
      <rect x="1" y="3" width="38" height="18" rx="9" fill="none" stroke="var(--ink)" strokeWidth="2" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 whitespace-nowrap", className)}>
      <LogoMark />
      <span className="font-wide text-lg leading-none">VR-Rooms</span>
      <span className="hidden text-sm leading-none text-muted-foreground sm:inline">by Domowets</span>
    </span>
  );
}

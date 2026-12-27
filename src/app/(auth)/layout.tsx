import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/common/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-card lg:grid-cols-[minmax(26rem,2fr)_3fr]">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <Link href="/" aria-label="VR-Rooms, zur Startseite" className="w-fit">
          <Logo />
        </Link>
        <main className="my-auto w-full max-w-sm py-10 max-lg:mx-auto">{children}</main>
      </div>
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <Image
          src="/demo/kueche.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="scale-[1.6] object-cover object-[52%_50%]"
        />
      </div>
    </div>
  );
}

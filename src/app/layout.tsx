import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  // Breitenachse für die breit laufenden Überschriften (font-wide)
  axes: ["wdth"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "VR-Rooms: 360°-Rundgänge aus deinen Panoramen", template: "%s | VR-Rooms" },
  description:
    "Mach aus 360°-Fotos einen Rundgang für Immobilien, Hotels und Praxen. Teilen per Link oder auf der eigenen Website einbetten.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <Toaster position="bottom-center" theme="light" />
      </body>
    </html>
  );
}

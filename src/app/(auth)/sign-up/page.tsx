import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = { title: "Konto erstellen" };

export default function Page() {
  return <AuthForm mode="sign-up" />;
}

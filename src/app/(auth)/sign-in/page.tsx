import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = { title: "Anmelden" };

export default function Page() {
  return <AuthForm mode="sign-in" />;
}

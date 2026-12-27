"use server";

import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

export type AuthFormState = { error?: string; name?: string; email?: string };

const registerSchema = z.object({
  name: z.string().trim().min(2, "Der Name braucht mindestens 2 Zeichen."),
  email: z.string().trim().toLowerCase().pipe(z.email("Diese E-Mail-Adresse ist ungültig.")),
  password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen."),
});

export async function registerUser(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const entered = { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? "") };
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ...entered, error: parsed.error.issues[0].message };

  const { name, email, password } = parsed.data;
  const taken = { ...entered, error: "Diese E-Mail-Adresse ist bereits registriert." };

  const existing = await db.query.users.findFirst({
    where: eq(sql`lower(${users.email})`, email),
    columns: { id: true },
  });
  if (existing) return taken;

  const passwordHash = await bcrypt.hash(password, 12);
  const created = await db
    .insert(users)
    .values({ name, email, passwordHash, plan: "free" })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (created.length === 0) return taken;

  await signIn("credentials", { email, password, redirectTo: "/dashboard" });
  return {};
}

export async function loginUser(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  try {
    await signIn("credentials", {
      email,
      password: formData.get("password"),
      redirectTo: "/dashboard",
    });
    return {};
  } catch (err) {
    // signIn() leitet per geworfenem Redirect weiter — nur echte Fehler abfangen
    if (!(err instanceof AuthError)) throw err;
    return {
      email,
      error:
        err.type === "CredentialsSignin"
          ? "E-Mail oder Passwort stimmt nicht."
          : "Anmeldung gerade nicht möglich. Bitte versuche es gleich noch einmal.",
    };
  }
}

export async function logoutUser() {
  await signOut({ redirectTo: "/sign-in" });
}

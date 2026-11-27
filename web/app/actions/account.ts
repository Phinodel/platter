"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/server/auth";
import { db } from "@/lib/db";
import { families, householdMembers, profiles } from "@/lib/db/schema";
import { claimGuestData, requireUser } from "@/lib/server/session";
import { allow, clientIp, TOO_MANY } from "@/lib/server/rate-limit";
import { deleteAccountData } from "@/lib/server/account-ops";
import { createToken, revokeToken } from "@/lib/server/api-auth";
import { headers } from "next/headers";
import { expireLibraryFromAction } from "@/lib/server/library-cache";

export type FormResult = { error: string } | { notice: string } | void;

const safeNext = (v: FormDataEntryValue | null): string => {
  const n = String(v ?? "/");
  return n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : "/";
};

const credentials = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(128) });

export async function signIn(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const creds = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!creds.success) return { error: "Enter your email address and password." };
  // Per address as well as per person: guessing one account's password from many places still runs into a wall.
  if (!(await allow(`signin:${await clientIp()}`, 10, 900)) || !(await allow(`signin-email:${creds.data.email}`, 15, 900))) return { error: TOO_MANY };
  const { error } = await auth.signIn.email(creds.data);
  if (error) {
    // An account that never confirmed its email gets a fresh code and the page to enter it. Only reached with the right password.
    if ((error as { code?: string }).code === "EMAIL_NOT_VERIFIED" || /verif/i.test(error.message ?? "")) {
      const email = creds.data.email;
      if (await allow(`otp-email:${email}`, 5, 3600)) await auth.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
      redirect(`/verify?email=${encodeURIComponent(email)}&next=${encodeURIComponent(safeNext(formData.get("next")))}`);
    }
    return { error: error.message ?? "That didn’t work. Check your email and password." };
  }
  await claimGuestData();
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!(await allow(`signup:${await clientIp()}`, 5, 3600))) return { error: TOO_MANY };
  const name = z.string().trim().min(1).max(80).safeParse(formData.get("name"));
  if (!name.success) return { error: "What should we call you?" };
  const creds = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(8).max(128) }).safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!creds.success) return { error: "Use a valid email address and a password of at least 8 characters." };
  const { error } = await auth.signUp.email({ ...creds.data, name: name.data });
  if (error) return { error: error.message ?? "We couldn’t create the account. Try a different email?" };
  // With "require email verification" switched on in Neon Auth there is no session yet.
  if (!(await auth.getSession()).data?.user) {
    redirect(`/verify?email=${encodeURIComponent(creds.data.email)}&next=${encodeURIComponent(safeNext(formData.get("next")))}`);
  }
  await claimGuestData();
  redirect(safeNext(formData.get("next")));
}

export async function signOut() {
  await auth.signOut();
  redirect("/login");
}

export async function saveAccount(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  const name = z.string().trim().min(1).max(80).safeParse(formData.get("name"));
  if (!name.success) return { error: "Check the name." };
  await db.update(profiles).set({ displayName: name.data }).where(eq(profiles.id, viewer.userId));
  revalidatePath("/", "layout");
}

export async function setTheme(formData: FormData) {
  const theme = z.enum(["light", "dark", "system"]).parse(formData.get("theme"));
  const jar = await cookies();
  jar.set("theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function saveFamilyCountry(formData: FormData) {
  const viewer = await requireUser();
  const country = z.enum(["FR", "BE", "GB"]).parse(formData.get("country"));
  await db.update(families).set({ countryCode: country }).where(eq(families.id, viewer.familyId));
  revalidatePath("/", "layout");
}

export async function saveWeekStart(formData: FormData) {
  const viewer = await requireUser();
  const day = z.coerce.number().int().min(0).max(6).parse(formData.get("weekStartDay"));
  await db.update(families).set({ weekStartDay: day }).where(eq(families.id, viewer.familyId));
  revalidatePath("/", "layout");
}

export async function removeMember(memberId: string) {
  const viewer = await requireUser();
  await db.delete(householdMembers).where(and(eq(householdMembers.id, memberId), eq(householdMembers.familyId, viewer.familyId)));
  revalidatePath("/family");
}

// Where reset links point. Never trust the Host header in production (it would let anyone aim a reset email at their own site).
const originOf = async (): Promise<string> => {
  const fixed = process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null);
  if (fixed) return fixed.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("SITE_URL is not set");
  const host = (await headers()).get("host") ?? "localhost:3000";
  return `http://${host}`;
};

export async function forgotPassword(_prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!(await allow(`forgot:${await clientIp()}`, 5, 3600))) return { error: TOO_MANY };
  const email = z.string().trim().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  await auth.requestPasswordReset({ email: email.data, redirectTo: `${await originOf()}/reset-password` });
  return { notice: "If that address has an account, a reset link is on its way." }; // same answer either way
}

export async function resetPassword(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const token = z.string().min(10).max(500).safeParse(formData.get("token"));
  const password = z.string().min(8).max(128).safeParse(formData.get("password"));
  if (!token.success) return { error: "This reset link is not valid. Ask for a new one." };
  if (!password.success) return { error: "Use at least 8 characters." };
  const { error } = await auth.resetPassword({ newPassword: password.data, token: token.data });
  if (error) return { error: error.message ?? "This reset link has expired. Ask for a new one." };
  redirect("/login?reset=1");
}

export async function changePassword(_prev: FormResult, formData: FormData): Promise<FormResult> {
  await requireUser();
  const current = z.string().min(1).max(128).safeParse(formData.get("current"));
  const next = z.string().min(8).max(128).safeParse(formData.get("next"));
  if (!current.success || !next.success) return { error: "Enter your current password and a new one of 8+ characters." };
  const { error } = await auth.changePassword({ currentPassword: current.data, newPassword: next.data, revokeOtherSessions: true });
  return error ? { error: error.message ?? "Could not change the password." } : { notice: "Password changed." };
}

export async function deleteAccount(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  if (formData.get("confirm") !== "DELETE") return { error: "Type DELETE to confirm." };
  const password = z.string().min(1).max(128).safeParse(formData.get("password"));
  if (!password.success) return { error: "Enter your password." };
  if (!(await allow(`delete:${viewer.userId}`, 5, 3600))) return { error: TOO_MANY };
  const { error } = await auth.deleteUser({ password: password.data });
  if (error) return { error: error.message ?? "Could not verify your password." };
  // The login is gone for good now, so clearing the data must not give up on one hiccup: try again once, then say so.
  try {
    await deleteAccountData(viewer.userId, viewer.familyId);
  } catch {
    try {
      await deleteAccountData(viewer.userId, viewer.familyId);
    } catch (e) {
      console.error("deleteAccountData failed after the login was deleted", viewer.userId, e);
      return { error: "Your login is deleted, but we couldn’t clear everything else. Please write to us so we can finish the job." };
    }
  }
  expireLibraryFromAction();
  redirect("/login?deleted=1");
}

export async function makeToken(_prev: FormResult | { token: string }, formData: FormData): Promise<FormResult | { token: string }> {
  const viewer = await requireUser();
  const name = z.string().trim().min(1).max(60).safeParse(formData.get("name"));
  if (!name.success) return { error: "Give the token a name, like “Claude”." };
  try {
    const token = await createToken(viewer.userId, name.data);
    revalidatePath("/settings");
    return { token };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not create the token." };
  }
}

export async function revokeTokenAction(id: string) {
  const viewer = await requireUser();
  await revokeToken(viewer.userId, z.string().uuid().parse(id));
  revalidatePath("/settings");
}

const emailField = z.string().trim().email();

export async function verifyEmailCode(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const email = emailField.safeParse(formData.get("email"));
  const otp = String(formData.get("otp") ?? "").replace(/\D/g, ""); // the email shows "4 3 7 9 5 4"
  if (!email.success) return { error: "Enter the email address you signed up with." };
  if (otp.length !== 6) return { error: "The code has 6 digits." };
  // A code has only a million possibilities: also cap guesses per address, however many places they come from.
  if (!(await allow(`verify:${await clientIp()}:${email.data}`, 10, 900)) || !(await allow(`verify-email:${email.data}`, 20, 900))) return { error: TOO_MANY };
  const { error } = await auth.emailOtp.verifyEmail({ email: email.data, otp });
  if (error) return { error: "That code did not work, or it has expired. Ask for a new one." };
  const next = safeNext(formData.get("next"));
  if ((await auth.getSession()).data?.user) {
    await claimGuestData();
    redirect(next);
  }
  redirect(`/login?verified=1&next=${encodeURIComponent(next)}`);
}

export async function resendEmailCode(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const email = emailField.safeParse(formData.get("email"));
  if (!email.success) return { error: "Enter the email address you signed up with." };
  if (!(await allow(`resend:${await clientIp()}:${email.data}`, 5, 3600)) || !(await allow(`otp-email:${email.data}`, 5, 3600))) return { error: TOO_MANY };
  await auth.emailOtp.sendVerificationOtp({ email: email.data, type: "email-verification" });
  return { notice: "A new code is on its way. It stays valid for 10 minutes." };
}

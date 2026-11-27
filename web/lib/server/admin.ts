import "server-only";
import { notFound } from "next/navigation";
import { currentUserOrNull } from "@/lib/server/session";

// Admins are listed by email in ADMIN_EMAILS (comma separated). Everyone else gets a plain "not found".
const admins = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export const isAdminEmail = (email: string | null | undefined): boolean => !!email && admins().includes(email.toLowerCase());

export const requireAdmin = async () => {
  const user = await currentUserOrNull();
  if (!user || !isAdminEmail(user.email)) notFound();
  return user;
};

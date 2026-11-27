import { auth } from "@/lib/server/auth";
import { allow, clientIp } from "@/lib/server/rate-limit";

const handler = auth.handler();
type Ctx = Parameters<typeof handler.POST>[1];

// Anything that can guess a password, a code or an email address is limited per address, because this endpoint is
// public: it can be called directly, skipping our own forms and their limits.
const SENSITIVE = /sign-in|sign-up|email-otp|forget-password|request-password-reset|reset-password|verify|send-verification|change-password|delete-user/;

export const GET = handler.GET;

export async function POST(request: Request, ctx: Ctx) {
  const path = new URL(request.url).pathname;
  const ip = await clientIp();
  const limited = SENSITIVE.test(path) ? !(await allow(`auth-sensitive:${ip}`, 20, 900)) : !(await allow(`auth:${ip}`, 120, 900));
  if (limited) return Response.json({ message: "Too many attempts. Give it a few minutes." }, { status: 429, headers: { "retry-after": "300" } });
  return handler.POST(request as Parameters<typeof handler.POST>[0], ctx);
}

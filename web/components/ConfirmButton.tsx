"use client";
import { Submit } from "@/components/Submit";

export function ConfirmButton({ message, label, className }: { message: string; label: string; className: string }) {
  return <Submit className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>{label}</Submit>;
}

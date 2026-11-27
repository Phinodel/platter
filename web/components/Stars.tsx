import { Star } from "lucide-react";

export function Stars({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={`inline-flex items-center ${className}`} role="img" aria-label={`${count} ${count === 1 ? "star" : "stars"} for sharing recipes`}>
      {Array.from({ length: count }, (_, i) => <Star key={i} className="size-3.5 fill-dot-orange text-dot-orange" aria-hidden />)}
    </span>
  );
}

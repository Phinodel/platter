export function Loader() {
  return (
    <div role="status" aria-label="Loading" className="grid min-h-[60vh] place-items-center">
      <span className="flex gap-2.5" aria-hidden>
        <span className="loader-dot size-4 rounded-full bg-dot-orange" />
        <span className="loader-dot size-4 rounded-full bg-dot-blue [animation-delay:150ms]" />
        <span className="loader-dot size-4 rounded-full bg-dot-sage [animation-delay:300ms]" />
      </span>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

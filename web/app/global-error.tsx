"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f6f6f4", color: "#1f1d1b", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <div style={{ maxWidth: 420, padding: 24 }} role="alert">
          <h1>Platter is having a moment</h1>
          <p>Something tripped on our side. Nothing was lost.</p>
          <button onClick={reset} style={{ minHeight: 44, padding: "0 20px", borderRadius: 999, border: 0, background: "#5f6e35", color: "#fff", fontSize: 14 }}>Try again</button>
        </div>
      </body>
    </html>
  );
}

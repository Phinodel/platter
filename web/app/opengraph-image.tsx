import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

export const alt = `${SITE_NAME}: ${SITE_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Share card for the home page and the default for every page without its own. Colours match the app's tokens (an image cannot read CSS variables).
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 88, background: "#f6f6f4", color: "#1f1d1b", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", gap: 16, marginBottom: 40 }}>
          <div style={{ width: 44, height: 44, borderRadius: 22, background: "#f4a261" }} />
          <div style={{ width: 44, height: 44, borderRadius: 22, background: "#92aec6" }} />
          <div style={{ width: 44, height: 44, borderRadius: 22, background: "#97c1c0" }} />
        </div>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: -3 }}>{SITE_NAME}</div>
        <div style={{ fontSize: 48, marginTop: 16, color: "#6b6864" }}>Plan the week in five minutes.</div>
        <div style={{ fontSize: 36, marginTop: 12, color: "#5f6e35" }}>Cook ahead, keep it fresh. One tidy shopping list.</div>
      </div>
    ),
    size,
  );
}

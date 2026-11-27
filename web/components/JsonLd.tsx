import { jsonLdText } from "@/lib/domain/json-ld";

// The one place the app writes raw text into the page: structured data for search engines.
// It is built from our own objects and escaped by jsonLdText (no "<" survives), so recipe text cannot break out of the tag.
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}

// JSON-LD goes into a <script> tag as raw text, so anything that could close the tag or break the line has to be escaped.
export const jsonLdText = (data: unknown): string =>
  JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

// ISO 8601 duration for schema.org ("PT45M", "PT1H30M").
export const isoDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `PT${h ? `${h}H` : ""}${m || !h ? `${m}M` : ""}`;
};

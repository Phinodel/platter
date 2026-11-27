const KNOWN: [RegExp, string][] = [
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "YouTube"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.watch$/, "Facebook"],
  [/(^|\.)pinterest\.[a-z.]+$/, "Pinterest"],
];

// "YouTube", "TikTok"... or the plain host name for anything else.
export const linkLabel = (url: string): string => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return KNOWN.find(([re]) => re.test(host))?.[1] ?? host;
  } catch {
    return url;
  }
};

import { assertSafePublicUrl } from "../../ingestion/sources/playwright-crawler";

type Reference = { source?: string };
type Step = { result: unknown };

function urlsIn(value: string): string[] {
  return (value.match(/https?:\/\/[^\s<>"'\])]+/gi) || []).map((url) => url.replace(/[.,;!?]*$/, ""));
}

function structuredUrls(value: unknown, depth = 0): string[] {
  if (!value || typeof value !== "object" || depth > 5) return [];
  if (Array.isArray(value)) return value.flatMap((item) => structuredUrls(item, depth + 1));
  return Object.entries(value).flatMap(([key, child]) => {
    if (/^(?:url|href|link|checkoutUrl|paymentUrl|trackingUrl)$/i.test(key) && typeof child === "string") {
      return urlsIn(child);
    }
    return structuredUrls(child, depth + 1);
  });
}

export async function sanitizeAgentDestinations(
  answer: string,
  visitorMessage: string,
  references: Reference[],
  steps: Step[],
): Promise<string> {
  const candidates = [
    ...urlsIn(visitorMessage),
    ...references.flatMap((reference) => urlsIn(reference.source || "")),
    ...steps.flatMap((step) => {
      const state = step.result && typeof step.result === "object"
        ? step.result as Record<string, unknown> : {};
      return ["ok", "success", "succeeded", "completed"].includes(String(state.status))
        ? structuredUrls(state)
        : [];
    }),
  ];
  const allowed = new Set<string>();
  for (const candidate of candidates.slice(0, 25)) {
    try { allowed.add((await assertSafePublicUrl(candidate)).href); } catch { /* unsafe destination */ }
  }
  const isAllowed = (raw: string) => {
    try { return allowed.has(new URL(raw).href); } catch { return false; }
  };
  return answer
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi,
      (_match, label: string, url: string) => isAllowed(url) ? `[${label}](${url})` : label)
    .replace(/(<interaone-card\b[^>]*?)\simage="([^\"]+)"([^>]*>)/gi,
      (_match, before: string, url: string, after: string) => isAllowed(url) ? `${before} image="${url}"${after}` : `${before}${after}`)
    .replace(/https?:\/\/[^\s<>"'\])]+/gi,
      (url) => isAllowed(url) ? url : "[unverified link omitted]");
}

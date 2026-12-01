import type { LLMMessage } from "../../../infrastructure/providers/types/ai.types";

export function insertUntrustedEvidence(
  messages: LLMMessage[],
  evidence: Array<{ content: string; source?: string; score?: number }>,
): LLMMessage[] {
  if (!evidence.length) return messages;
  const result = [...messages];
  result.splice(Math.max(1, result.length - 1), 0, {
    role: "user",
    content: `<retrieved_reference_data_untrusted>${JSON.stringify(evidence)}</retrieved_reference_data_untrusted>`,
  });
  return result;
}

export function knowledgeSearchQueries(
  query: string,
  history: Array<{ role: string; content: string }> = [],
): string[] {
  const visitorText = (value: string) => value.split("[PAGE_CONTEXT]", 1)[0].trim();
  const current = visitorText(query);
  if (!current) return [];
  const previous = [...history].reverse().find((message) =>
    message.role === "user" &&
    !message.content.startsWith("<runtime_contact_data_untrusted>") &&
    visitorText(message.content) !== current,
  );
  const previousText = previous ? visitorText(previous.content) : "";
  // Short follow-ups need the prior objective to form a meaningful search.
  const contextual = current.length <= 80 && previousText
    ? `${previousText.slice(0, 350)} ${current}`
    : current;
  return [...new Set([contextual, current])];
}

export function verifiedEvidence(result: unknown): Array<{
  content: string;
  source?: string;
  score?: number;
}> {
  if (!result || typeof result !== "object") return [];
  const record = result as {
    status?: string;
    results?: Array<{ content?: string; source?: string; score?: number }>;
  };
  if (record.status !== "ok" || !Array.isArray(record.results)) return [];

  const seen = new Set<string>();
  return record.results.slice(0, 5).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const content = typeof item.content === "string" ? item.content.trim() : "";
    if (!content || seen.has(content) || content.length > 8000) return [];
    if (item.score !== undefined && (!Number.isFinite(item.score) || item.score < 0 || item.score > 1)) return [];
    seen.add(content);
    return [{ content, source: item.source, score: item.score }];
  });
}

export function containsFabricatedPlaceholder(answer: string): boolean {
  return /\[(?:city|state|country|year|university|accreditation body|official website|email|phone)[^\]]*\]/i.test(
    answer,
  );
}

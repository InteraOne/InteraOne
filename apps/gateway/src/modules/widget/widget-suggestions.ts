import { Types } from "mongoose";
import { Knowledge } from "@shared/models";

type Suggestion = { text: string; showOutside: boolean; faqId?: string | null };

export async function indexedFaqSuggestions(
  organizationId: unknown,
  suggestions: Suggestion[] | undefined,
): Promise<Suggestion[]> {
  const linked = (suggestions || []).filter((item) =>
    item?.text?.trim() && item.faqId && Types.ObjectId.isValid(item.faqId),
  );
  if (!linked.length) return [];

  const faqs = await Knowledge.find({
    organizationId,
    _id: { $in: linked.map((item) => item.faqId) },
    source: "faq",
  }).select("_id title").lean();
  const available = new Map(faqs.map((item) => [String(item._id), item.title]));
  return linked.flatMap((item) => {
    const title = available.get(String(item.faqId));
    return title
      ? [{ text: title, showOutside: item.showOutside !== false, faqId: item.faqId }]
      : [];
  }).slice(0, 3);
}

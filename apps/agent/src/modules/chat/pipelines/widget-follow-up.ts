const BUTTON = /<interaone-button\s+action="[^"]+">[\s\S]+?<\/interaone-button>/i;

/** Preserve model-written choices; provide a safe conversational option if omitted. */
export function ensureWidgetFollowUp(answer: string, channel?: string): string {
  if (channel !== "widget" || !answer.trim() || BUTTON.test(answer)) return answer;
  return `${answer.trimEnd()}\n\n<interaone-button action="I need more help">I need more help</interaone-button>`;
}

export function storedWidgetMessage(content: string): string {
  const submitted = content.split("[PAGE_CONTEXT]", 1)[0]
    .replace(/(?:\\[nr]|\s)+$/g, "").trim();
  return /^(?:\d{6}|(?:code|otp|verification code):\s*\d{6})$/i.test(submitted)
    ? "[verification code redacted]"
    : content;
}

export type ThreadEmailEvent =
  | "reply"
  | "status"
  | "handoff"
  | "roadmap"
  | "solution"
  | "release";

export type ThreadEmailBranding = {
  portalName: string;
  accent?: string;
  logoUrl?: string;
};

export type BuiltThreadEmail = {
  subject: string;
  html: string;
  text: string;
};

const DEFAULT_ACCENT = "#f46d50";
const BRAND_INK = "#191b20";
const BRAND_MUTED = "#5a5c66";
const BRAND_BG = "#f6f5f4";
const BRAND_CARD = "#ffffff";
const BRAND_BORDER = "#e5e3e1";
const BRAND_PANEL = "#faf9f8";

const CATEGORY_LABELS: Record<string, string> = {
  support: "Private support",
  question: "Question",
  discussion: "Discussion",
  bug: "Bug report",
  feature: "Feature request",
};

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  resolved: "Resolved",
  closed: "Closed",
  under_review: "Under review",
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function safeAccent(accent?: string): string {
  return typeof accent === "string" && /^#[0-9a-f]{6}$/i.test(accent.trim())
    ? accent.trim()
    : DEFAULT_ACCENT;
}

function safeImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return undefined;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local")
    ) {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

function formatReference(threadId: string): string {
  const clean = String(threadId || "").trim();
  return clean ? `#THR-${clean.slice(-3).toUpperCase()}` : "";
}

type LayoutOptions = {
  portalName: string;
  accent: string;
  logoUrl?: string;
  preheader: string;
  eyebrow: string;
  eyebrowBg: string;
  eyebrowColor: string;
  title: string;
  intro: string;
  bodyHtml: string;
  cta?: { href: string; label: string };
  footerNote?: string;
  unsubscribeUrl?: string;
};

function renderThreadEmailLayout(opts: LayoutOptions): string {
  const safePortal = escapeHtml(opts.portalName);
  const safePreheader = escapeHtml(opts.preheader);
  const safeEyebrow = escapeHtml(opts.eyebrow);
  const safeTitle = escapeHtml(opts.title);
  const safeIntro = escapeHtml(opts.intro);
  const safeFooterNote = escapeHtml(
    opts.footerNote ||
      `You are receiving this email because of your activity on ${opts.portalName}.`,
  );
  const year = new Date().getFullYear();
  const initial = escapeHtml(opts.portalName.trim().slice(0, 1).toUpperCase() || "T");
  const validLogo = safeImageUrl(opts.logoUrl);

  const brandMark = validLogo
    ? `<img src="${escapeHtml(validLogo)}" width="32" height="32" alt="${safePortal}" style="display:block;width:32px;height:32px;border-radius:8px;object-fit:contain;border:1px solid ${BRAND_BORDER};background:#ffffff;">`
    : `<div style="width:32px;height:32px;border-radius:8px;background:${opts.accent};color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;line-height:32px;text-align:center;">${initial}</div>`;

  const ctaMarkup = opts.cta
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 0;border-collapse:collapse;">
        <tr>
          <td align="left" style="border-radius:8px;background:${opts.accent};">
            <a href="${escapeHtml(opts.cta.href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px;">
              ${escapeHtml(opts.cta.label)}
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${BRAND_MUTED};word-break:break-all;">
        Or open directly: <a href="${escapeHtml(opts.cta.href)}" target="_blank" rel="noopener noreferrer" style="color:${opts.accent};text-decoration:underline;">${escapeHtml(opts.cta.href)}</a>
      </p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:${BRAND_BG};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background-color:${BRAND_BG};border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:580px;margin:0 auto;border-collapse:collapse;">
          <tr>
            <td style="padding:0 4px 18px;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
                <tr>
                  <td style="vertical-align:middle;">${brandMark}</td>
                  <td width="10" style="width:10px;font-size:0;line-height:0;">&nbsp;</td>
                  <td style="vertical-align:middle;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:${BRAND_INK};">
                    ${safePortal}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:${BRAND_CARD};border:1px solid ${BRAND_BORDER};border-radius:14px;overflow:hidden;">
              <div style="height:4px;line-height:4px;font-size:4px;background-color:${opts.accent};">&nbsp;</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
                <tr>
                  <td style="padding:28px 32px 32px;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${opts.eyebrowBg};color:${opts.eyebrowColor};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
                      ${safeEyebrow}
                    </span>
                    <h1 style="margin:14px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:30px;font-weight:700;letter-spacing:-0.02em;color:${BRAND_INK};">
                      ${safeTitle}
                    </h1>
                    <p style="margin:10px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:${BRAND_MUTED};">
                      ${safeIntro}
                    </p>
                    ${opts.bodyHtml}
                    ${ctaMarkup}
                    <div style="height:1px;background-color:${BRAND_BORDER};margin:26px 0 18px;font-size:1px;line-height:1px;">&nbsp;</div>
                    <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:19px;color:${BRAND_MUTED};">
                      ${safeFooterNote}${
                        opts.unsubscribeUrl
                          ? ` &middot; <a href="${escapeHtml(opts.unsubscribeUrl)}" style="color:${BRAND_MUTED};text-decoration:underline;">Unsubscribe from this thread</a>`
                          : ""
                      }
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:18px 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${BRAND_MUTED};">
              &copy; ${year} ${safePortal} &middot; Powered by InteraOne
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildThreadSignInCodeEmail(params: {
  portalName: string;
  code: string;
  accent?: string;
  logoUrl?: string;
  unsubscribeUrl?: string;
}): BuiltThreadEmail {
  const cleanPortal = sanitizeHeaderValue(params.portalName || "Community");
  const accent = safeAccent(params.accent);
  const safeCode = escapeHtml(params.code);

  const bodyHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:22px 0 0;border-collapse:collapse;">
      <tr>
        <td align="center" style="padding:20px 16px;background-color:${BRAND_PANEL};border:1px solid ${BRAND_BORDER};border-radius:12px;">
          <p style="margin:0 0 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND_MUTED};">
            Verification code
          </p>
          <p style="margin:0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;line-height:40px;font-weight:700;letter-spacing:0.22em;color:${BRAND_INK};">
            <strong>${safeCode}</strong>
          </p>
          <p style="margin:10px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${BRAND_MUTED};">
            Expires in 10 minutes
          </p>
        </td>
      </tr>
    </table>`;

  return {
    subject: `Your ${cleanPortal} sign-in code`,
    html: renderThreadEmailLayout({
      portalName: cleanPortal,
      accent,
      logoUrl: params.logoUrl,
      preheader: `Your ${cleanPortal} sign-in code is ${params.code}. It expires in 10 minutes.`,
      eyebrow: "Sign-in code",
      eyebrowBg: "#f3f1ef",
      eyebrowColor: BRAND_INK,
      title: `Sign in to ${cleanPortal}`,
      intro:
        "Enter the 6-digit verification code below to access your community threads, replies, and private support requests.",
      bodyHtml,
      footerNote:
        "If you did not request this sign-in code, you can safely ignore this email.",
    }),
    text: `Sign in to ${cleanPortal}\n\nYour sign-in code is ${params.code}. It expires in 10 minutes.\n\nIf you did not request this code, you can safely ignore this email.`,
  };
}

const EVENT_COPY: Record<
  ThreadEmailEvent,
  {
    eyebrow: string;
    eyebrowBg: string;
    eyebrowColor: string;
    title: string;
    intro: string;
    ctaLabel: string;
    subjectSuffix: string;
  }
> = {
  reply: {
    eyebrow: "New reply",
    eyebrowBg: "#eff6ff",
    eyebrowColor: "#1d4ed8",
    title: "New reply on your thread",
    intro: "There’s a new reply to your thread. Open the conversation to read it and respond.",
    ctaLabel: "View reply",
    subjectSuffix: "New reply on your thread",
  },
  status: {
    eyebrow: "Status update",
    eyebrowBg: "#fef3c7",
    eyebrowColor: "#b45309",
    title: "Thread status updated",
    intro: "The status of your thread has changed.",
    ctaLabel: "Open thread",
    subjectSuffix: "Thread status updated",
  },
  handoff: {
    eyebrow: "Support team",
    eyebrowBg: "#fef3c7",
    eyebrowColor: "#b45309",
    title: "With the support team",
    intro:
      "Your thread is with the support team. A team member has been notified and will follow up here.",
    ctaLabel: "Open thread",
    subjectSuffix: "Your thread is with the support team",
  },
  roadmap: {
    eyebrow: "Roadmap update",
    eyebrowBg: "#f3e8ff",
    eyebrowColor: "#6d28d9",
    title: "Roadmap status changed",
    intro: "The roadmap status of a feature request you follow has been updated.",
    ctaLabel: "View on roadmap",
    subjectSuffix: "Roadmap update",
  },
  solution: {
    eyebrow: "Accepted solution",
    eyebrowBg: "#ecfdf5",
    eyebrowColor: "#047857",
    title: "An answer was accepted",
    intro: "An answer was marked as the accepted solution in a thread you follow.",
    ctaLabel: "View solution",
    subjectSuffix: "Answer accepted",
  },
  release: {
    eyebrow: "Released",
    eyebrowBg: "#ecfdf5",
    eyebrowColor: "#047857",
    title: "A feature you follow has shipped",
    intro: "A feature request you follow has been included in a new release.",
    ctaLabel: "View release",
    subjectSuffix: "Feature released",
  },
};

export function buildThreadUpdateEmail(params: {
  event: ThreadEmailEvent;
  portalName: string;
  threadId: string;
  threadUrl: string;
  threadTitle?: string;
  category?: string;
  status?: string;
  progress?: string;
  accent?: string;
  logoUrl?: string;
  unsubscribeUrl?: string;
}): BuiltThreadEmail {
  const cleanPortal = sanitizeHeaderValue(params.portalName || "Community");
  const accent = safeAccent(params.accent);
  const copy = EVENT_COPY[params.event];
  const ref = formatReference(params.threadId);
  const cleanThreadTitle = params.threadTitle
    ? sanitizeHeaderValue(params.threadTitle)
    : "";
  const categoryLabel = params.category
    ? CATEGORY_LABELS[params.category] || params.category
    : "";
  const statusValue =
    params.event === "roadmap" && params.progress
      ? STATUS_LABELS[params.progress] || params.progress
      : params.status
        ? STATUS_LABELS[params.status] || params.status
        : "";

  const metaParts = [ref, categoryLabel, statusValue].filter(Boolean);

  const detailCardHtml =
    cleanThreadTitle || metaParts.length > 0
      ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:22px 0 0;border-collapse:collapse;">
        <tr>
          <td style="padding:16px 18px;background-color:${BRAND_PANEL};border:1px solid ${BRAND_BORDER};border-radius:10px;">
            ${
              cleanThreadTitle
                ? `<p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;font-weight:600;color:${BRAND_INK};">${escapeHtml(cleanThreadTitle)}</p>`
                : ""
            }
            ${
              metaParts.length > 0
                ? `<p style="margin:${cleanThreadTitle ? "6px" : "0"} 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${BRAND_MUTED};">${metaParts.map(escapeHtml).join(" &middot; ")}</p>`
                : ""
            }
          </td>
        </tr>
      </table>`
      : "";

  const subject = cleanThreadTitle
    ? `[${cleanPortal}] ${copy.subjectSuffix}: ${cleanThreadTitle}`
    : `${cleanPortal} — ${copy.subjectSuffix}`;

  const textLines = [
    `${copy.title} (${cleanPortal})`,
    "",
    copy.intro,
    ...(cleanThreadTitle ? ["", `Thread: ${cleanThreadTitle}`] : []),
    ...(metaParts.length ? [`Details: ${metaParts.join(" · ")}`] : []),
    "",
    `Open thread: ${params.threadUrl}`,
    ...(params.unsubscribeUrl
      ? [`Mute email updates for this thread: ${params.unsubscribeUrl}`]
      : []),
  ];

  return {
    subject,
    html: renderThreadEmailLayout({
      portalName: cleanPortal,
      accent,
      logoUrl: params.logoUrl,
      preheader: cleanThreadTitle
        ? `${copy.intro} ${cleanThreadTitle}`
        : copy.intro,
      eyebrow: copy.eyebrow,
      eyebrowBg: copy.eyebrowBg,
      eyebrowColor: copy.eyebrowColor,
      title: copy.title,
      intro: copy.intro,
      bodyHtml: detailCardHtml,
      cta: {
        href: params.threadUrl,
        label: copy.ctaLabel,
      },
      unsubscribeUrl: params.unsubscribeUrl,
    }),
    text: textLines.join("\n"),
  };
}

export function renderThreadUnsubscribePage(ok: boolean): string {
  const title = ok ? "Notifications muted" : "Invalid unsubscribe link";
  const description = ok
    ? "You will no longer receive email updates for this thread. You can re-follow the thread anytime from the portal."
    : "This unsubscribe link is invalid or malformed.";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(title)} — Thread notifications</title>
</head>
<body style="margin:0;padding:40px 16px;background-color:${BRAND_BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${BRAND_INK};">
  <div style="max-width:460px;margin:48px auto;background-color:${BRAND_CARD};border:1px solid ${BRAND_BORDER};border-radius:14px;padding:32px;box-shadow:0 1px 2px rgba(25,27,32,0.04);">
    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${ok ? "#ecfdf5" : "#fef2f2"};color:${ok ? "#065f46" : "#991b1b"};font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
      ${ok ? "Unsubscribed" : "Error"}
    </span>
    <h1 style="margin:14px 0 0;font-size:21px;line-height:28px;font-weight:700;letter-spacing:-0.02em;color:${BRAND_INK};">
      ${escapeHtml(title)}
    </h1>
    <p style="margin:10px 0 0;font-size:14px;line-height:22px;color:${BRAND_MUTED};">
      ${escapeHtml(description)}
    </p>
  </div>
</body>
</html>`;
}

import nodemailer from "nodemailer";
import type { SmartNewsArticle } from "@/lib/smartNewsFeed";
import {
  formatDeliveryTime,
  type EmailDeliveryMode,
  type SmartNewsPreferences,
} from "@/types/smartNews";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getSmtpConfig(): {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
} | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  const port = Number.parseInt(process.env.SMTP_PORT?.trim() ?? "587", 10);
  const resolvedPort = Number.isNaN(port) ? 587 : port;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === "true" || secureEnv === "1" || resolvedPort === 465;
  const fromName = process.env.SMTP_FROM_NAME?.trim();
  const from =
    process.env.SMTP_FROM?.trim() ||
    (fromName ? `${fromName} <${user}>` : `PressDesk Smart News <${user}>`);

  return { host, port: resolvedPort, secure, user, pass, from };
}

function buildArticleRowsHtml(articles: SmartNewsArticle[]): string {
  return articles
    .map(
      (article) => `
      <tr>
        <td style="padding:16px 0;border-bottom:1px solid #e5dfd3;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b9382c;margin-bottom:6px;">
            ${escapeHtml(article.category)} &middot; ${escapeHtml(article.paperName)} (${escapeHtml(article.language)}, p.${article.pageNumber})
          </div>
          <div style="font-family:Georgia,serif;font-size:18px;font-weight:700;line-height:1.35;color:#141b24;margin-bottom:6px;">
            ${escapeHtml(article.headlineEn)}
          </div>
          ${
            article.originalHeadline && article.originalHeadline !== article.headlineEn
              ? `<div style="font-size:12px;color:#6c7582;font-style:italic;margin-bottom:6px;">${escapeHtml(article.originalHeadline)}</div>`
              : ""
          }
          <div style="font-size:14px;line-height:1.55;color:#3d4652;">
            ${escapeHtml(article.summaryEn)}
          </div>
        </td>
      </tr>`
    )
    .join("");
}

function wrapEmailLayout(
  heading: string,
  subtitle: string,
  footerText: string,
  bodyHtml: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:#f6f3ed;font-family:Inter,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f3ed;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border:1px solid #dcd5c8;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:#14202e;color:#f6f3ed;padding:24px 28px;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#d9c7a7;">PressDesk Smart News</div>
              <h1 style="margin:8px 0 4px;font-family:Georgia,serif;font-size:24px;line-height:1.25;">${escapeHtml(heading)}</h1>
              <div style="font-size:12px;color:#cfd6df;">${escapeHtml(subtitle)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${bodyHtml || '<tr><td style="padding:20px 0;font-size:14px;color:#4e5662;">No matching stories found for this selection today.</td></tr>'}
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#eeeae1;padding:16px 28px;font-size:11px;color:#4e5662;text-align:center;">
              ${escapeHtml(footerText)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildTextBody(
  title: string,
  subtitle: string,
  articles: SmartNewsArticle[]
): string {
  const header = `${title}\n${subtitle}\n\n`;
  if (articles.length === 0) {
    return `${header}No matching stories found today.`;
  }
  const body = articles
    .map(
      (a, idx) =>
        `${idx + 1}. [${a.category}] ${a.headlineEn}\n   Source: ${a.paperName} (${a.language}, p.${a.pageNumber})\n   ${a.summaryEn}`
    )
    .join("\n\n");
  return `${header}${body}`;
}

export async function sendSmartNewsEmails(
  preferences: SmartNewsPreferences,
  articles: SmartNewsArticle[],
  modeOverride?: EmailDeliveryMode
): Promise<
  | {
      ok: true;
      mode: EmailDeliveryMode;
      emailsSent: number;
      sentCategories: string[];
      totalStoriesIncluded: number;
      messageIds: string[];
    }
  | { ok: false; configured: boolean; error: string }
> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    return {
      ok: false,
      configured: false,
      error: "Email delivery is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables.",
    };
  }

  const mode: EmailDeliveryMode =
    modeOverride ?? preferences.emailDeliveryMode ?? "both";

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });

  const messageIds: string[] = [];
  const sentCategories: string[] = [];
  let emailsSent = 0;

  try {
    // 1. Entire Combined Daily Digest Email
    if (mode === "digest" || mode === "both") {
      const digestArticles = articles.slice(0, 50);
      const subtitle = `${todayLabel} · ${digestArticles.length} stories · Scheduled ${formatDeliveryTime(preferences.deliveryTime)}`;
      const footer = `Full Digest · Categories: ${preferences.categories.join(", ")}`;
      const info = await transporter.sendMail({
        from: smtp.from,
        to: preferences.email,
        subject: `PressDesk Daily Smart News Digest — ${digestArticles.length} Stories (${todayLabel})`,
        text: buildTextBody("PressDesk Daily Smart News Digest", subtitle, digestArticles),
        html: wrapEmailLayout(
          "Your Entire Daily News Digest",
          subtitle,
          footer,
          buildArticleRowsHtml(digestArticles)
        ),
      });
      messageIds.push(info.messageId);
      emailsSent += 1;
    }

    // 2. Separate Focused Email per Category
    if (mode === "separate" || mode === "both") {
      const grouped = new Map<string, SmartNewsArticle[]>();
      for (const article of articles) {
        const list = grouped.get(article.category) ?? [];
        list.push(article);
        grouped.set(article.category, list);
      }

      for (const [category, catArticles] of grouped.entries()) {
        const subset = catArticles.slice(0, 25);
        const subtitle = `${todayLabel} · ${subset.length} ${category} stories`;
        const footer = `Category Edition: ${category} · PressDesk Smart News`;
        const info = await transporter.sendMail({
          from: smtp.from,
          to: preferences.email,
          subject: `[${category}] PressDesk Smart News — ${subset.length} Stories (${todayLabel})`,
          text: buildTextBody(`${category} — Smart News`, subtitle, subset),
          html: wrapEmailLayout(
            `${category} Briefing`,
            subtitle,
            footer,
            buildArticleRowsHtml(subset)
          ),
        });
        messageIds.push(info.messageId);
        sentCategories.push(category);
        emailsSent += 1;
      }
    }

    return {
      ok: true,
      mode,
      emailsSent,
      sentCategories,
      totalStoriesIncluded: articles.length,
      messageIds,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : "Failed to send email digest.",
    };
  }
}

export async function sendSingleArticleEmail(
  preferences: SmartNewsPreferences,
  article: SmartNewsArticle
): Promise<
  | { ok: true; messageId: string }
  | { ok: false; configured: boolean; error: string }
> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    return {
      ok: false,
      configured: false,
      error: "Email delivery is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables.",
    };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });

  const subtitle = `${article.category} · ${article.paperName} (${article.language}, Page ${article.pageNumber}) · ${article.editionDate}`;
  const footer = "Shared individually from PressDesk Smart News";

  const bodyHtml = `
    <tr>
      <td style="padding:18px 0;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b9382c;margin-bottom:8px;">
          ${escapeHtml(article.category)} &middot; ${escapeHtml(article.paperName)} (${escapeHtml(article.language)}, p.${article.pageNumber})
        </div>
        <div style="font-family:Georgia,serif;font-size:21px;font-weight:700;line-height:1.35;color:#141b24;margin-bottom:8px;">
          ${escapeHtml(article.headlineEn)}
        </div>
        ${
          article.originalHeadline && article.originalHeadline !== article.headlineEn
            ? `<div style="font-size:12px;color:#6c7582;font-style:italic;margin-bottom:10px;">${escapeHtml(article.originalHeadline)}</div>`
            : ""
        }
        <div style="font-size:14px;line-height:1.6;color:#141b24;background:#f6f3ed;border:1px solid #e5dfd3;border-radius:10px;padding:12px 14px;margin-bottom:14px;">
          <strong>Summary:</strong> ${escapeHtml(article.summaryEn)}
        </div>
        <div style="font-size:14px;line-height:1.65;color:#3d4652;white-space:pre-line;">
          ${escapeHtml(article.fullTextEn || article.summaryEn)}
        </div>
      </td>
    </tr>`;

  try {
    const info = await transporter.sendMail({
      from: smtp.from,
      to: preferences.email,
      subject: `[${article.category}] ${article.headlineEn}`,
      text: buildTextBody(article.headlineEn, subtitle, [article]),
      html: wrapEmailLayout(article.headlineEn, subtitle, footer, bodyHtml),
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : "Failed to send article email.",
    };
  }
}

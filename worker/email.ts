import { SMTPClient } from "emailjs";
import { getDictionary, isLocale } from "@/lib/i18n";
import type { DonationOutcome, GitHubToken } from "@/lib/types";

const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);
}

export async function sendEmail(donation: GitHubToken, outcome: DonationOutcome) {
  try {
    const client = new SMTPClient({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 1025),
      ssl: process.env.SMTP_AUTH === "true",
      user: process.env.SMTP_USER || undefined,
      password: process.env.SMTP_PASSWORD || undefined,
    });

    // Emails go to the admins, so they use ADMIN_LOCALE instead of the donor's language
    const adminLocale = process.env.ADMIN_LOCALE;
    const t = getDictionary(isLocale(adminLocale) ? adminLocale : "pt-BR").email;
    const { user } = donation;
    const scopes = (donation.scopes || []).join(", ") || "-";

    await client.sendAsync({
      from: `GitHub Token Donation <${process.env.SMTP_USER || "no-reply@gittrends.local"}>`,
      to: [`${process.env.ADMIN_EMAIL_SECRET}`],
      subject: `[${process.env.NODE_ENV || "development"}] ${outcome === "updated" ? t.subjectUpdated(user.login) : t.subject(user.login)}`,
      text: `${t.heading(String(user.id), user.login, user.name ?? "")}\n${t.scopes}: ${scopes}`,
      attachment: [
        {
          data:
            `<div><h1>${t.heading(escapeHtml(user.id), escapeHtml(user.login), escapeHtml(user.name))}</h1>` +
            `<p>${t.scopes}: ${escapeHtml(scopes)}</p>` +
            `<code>${escapeHtml(donation.access_token)}</code></div>`,
          alternative: true,
        },
      ],
    });
  } catch {
    // Email notifications are best-effort; the donation is already stored
  }
}

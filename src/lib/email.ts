import nodemailer, { type Transporter } from "nodemailer";
import { env, isEmailConfigured } from "@/lib/env";

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;

  if (!isEmailConfigured()) {
    transporter = null;
    return transporter;
  }

  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth:
      env.smtpUser && env.smtpPassword
        ? { user: env.smtpUser, pass: env.smtpPassword }
        : undefined,
  });

  return transporter;
}

export type EmailResult = {
  status: "SENT" | "SKIPPED" | "FAILED";
  error?: string;
};

function wrapHtml(title: string, body: string): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${title}</title></head>
<body style="margin:0;background:#f4f7f5;font-family:Arial,Helvetica,sans-serif;color:#0a1628;">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px;">
    <div style="background:#0a1628;border-radius:16px 16px 0 0;padding:22px 28px;color:#fff;font-size:20px;font-weight:700;">
      Play<span style="color:#22c55e;">Zone</span>
    </div>
    <div style="background:#fff;border-radius:0 0 16px 16px;padding:28px;line-height:1.6;">
      ${body}
      <p style="margin-top:28px;font-size:12px;color:#64748b;">PlayZone — plateforme de réservation de terrains de sport. Les établissements de démonstration sont fictifs.</p>
    </div>
  </div>
</body></html>`;
}

/**
 * Sends an email when SMTP is configured. Otherwise the message is logged and
 * reported as SKIPPED — we never pretend an email was delivered.
 */
export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  title?: string;
}): Promise<EmailResult> {
  const transport = getTransporter();

  if (!transport) {
    console.info(
      `[email:skipped] SMTP not configured — would send "${input.subject}" to ${input.to}`,
    );
    return { status: "SKIPPED" };
  }

  try {
    await transport.sendMail({
      from: env.smtpFrom,
      to: input.to,
      subject: input.subject,
      html: wrapHtml(input.title ?? input.subject, input.html),
      text: input.text ?? input.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    });
    return { status: "SENT" };
  } catch (error) {
    console.error("[email:failed]", error);
    return { status: "FAILED", error: error instanceof Error ? error.message : "Unknown" };
  }
}

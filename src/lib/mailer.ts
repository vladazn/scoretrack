import { appUrl } from "./config";

type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

/**
 * MAIL_TRANSPORT=console prints the message (including any link) to the server
 * log, which is what local development and the demo use. Set it to "smtp" with
 * SMTP_* credentials to actually send. On GCP, point it at an SMTP relay or
 * swap this one function for a provider SDK.
 */
async function send(mail: Mail): Promise<void> {
  const transport = process.env.MAIL_TRANSPORT ?? "console";

  if (transport !== "smtp") {
    console.log(
      [
        "",
        "──────── ScoreTrack mail (console transport) ────────",
        `To:      ${mail.to}`,
        `Subject: ${mail.subject}`,
        "",
        mail.text,
        "────────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
    return;
  }

  const nodemailer = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM ?? "ScoreTrack <no-reply@example.com>",
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}

function wrap(title: string, body: string, cta: { label: string; url: string }): string {
  return `<!doctype html><html><body style="margin:0;background:#FFF8E7;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1F2430">
  <div style="max-width:480px;margin:0 auto;padding:32px 24px">
    <h1 style="font-size:24px;margin:0 0 16px">${title}</h1>
    <p style="font-size:16px;line-height:1.5;margin:0 0 24px">${body}</p>
    <p style="margin:0 0 24px">
      <a href="${cta.url}" style="display:inline-block;background:#FF6B6B;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">${cta.label}</a>
    </p>
    <p style="font-size:13px;color:#6b6f7d;margin:0;word-break:break-all">Or paste this into your browser:<br>${cta.url}</p>
  </div></body></html>`;
}

export async function sendMagicLink(email: string, token: string): Promise<void> {
  const url = `${appUrl()}/auth/verify?token=${encodeURIComponent(token)}`;
  await send({
    to: email,
    subject: "Your ScoreTrack sign-in link",
    text: `Tap to sign in to ScoreTrack:\n\n${url}\n\nThe link works once and expires in 20 minutes.`,
    html: wrap(
      "Sign in to ScoreTrack",
      "Tap the button to sign in. The link works once and expires in 20 minutes.",
      { label: "Sign me in", url },
    ),
  });
}

export async function sendBoardInvite(args: {
  email: string;
  token: string;
  boardName: string;
  inviterName: string;
}): Promise<void> {
  const url = `${appUrl()}/invite/${encodeURIComponent(args.token)}`;
  await send({
    to: args.email,
    subject: `${args.inviterName} invited you to "${args.boardName}"`,
    text: `${args.inviterName} wants to keep score with you on "${args.boardName}".\n\nAccept here:\n${url}`,
    html: wrap(
      `Join "${args.boardName}"`,
      `<strong>${args.inviterName}</strong> wants to keep score with you.`,
      { label: "Accept invite", url },
    ),
  });
}

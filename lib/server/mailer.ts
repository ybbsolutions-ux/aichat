import nodemailer from "nodemailer";

const {
  SES_SMTP_HOST,
  SES_SMTP_PORT,
  SES_SMTP_USER,
  SES_SMTP_PASS,
  EMAIL_FROM,
} = process.env;

export function assertMailerConfig() {
  const missing = [];
  if (!SES_SMTP_HOST) missing.push("SES_SMTP_HOST");
  if (!SES_SMTP_PORT) missing.push("SES_SMTP_PORT");
  if (!SES_SMTP_USER) missing.push("SES_SMTP_USER");
  if (!SES_SMTP_PASS) missing.push("SES_SMTP_PASS");
  if (!EMAIL_FROM) missing.push("EMAIL_FROM");
  if (missing.length) throw new Error(`Missing email env vars: ${missing.join(", ")}`);
}

export function createTransport() {
  assertMailerConfig();

  return nodemailer.createTransport({
    host: SES_SMTP_HOST!,
    port: Number(SES_SMTP_PORT!),
    secure: false, // for 587 STARTTLS
    auth: {
      user: SES_SMTP_USER!,
      pass: SES_SMTP_PASS!,
    },
  });
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}) {
  const transport = createTransport();

  // Optional: verify transport in dev
  // await transport.verify();

  const info = await transport.sendMail({
    from: EMAIL_FROM!,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
  });

  console.log("Email sent:", info);
  return info;
}

// lib/server/billing-email.ts
import { prisma } from "@/lib/server/db";
import { sendMail } from "@/lib/server/mailer"; // your SES nodemailer sender
import fs from "node:fs/promises";
import path from "node:path";

type Kind =
  | "TRIAL_STARTED"
  | "PLAN_CHANGE_SCHEDULED"
  | "CANCEL_SCHEDULED"
  | "RESUMED"
  | "PAYMENT_SUCCEEDED"
  | "PAYMENT_FAILED"
  | "SUB_UPDATED"
  | "SUB_ENDED";

function fmtDate(d: Date) {
  return d.toLocaleDateString("en-IE", { year: "numeric", month: "short", day: "2-digit" });
}

function fmtMoney(amountMinor: number | null, currency: string | null) {
  if (!amountMinor || !currency) return "";
  const amount = amountMinor / 100;
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: currency.toUpperCase() }).format(amount);
}

async function loadTemplate(filename: string) {
  const p = path.join(process.cwd(), "public", "email-templates", filename);
  return await fs.readFile(p, "utf8");
}

function inject(html: string, vars: Record<string, string>) {
  let out = html;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, v ?? "");
  }
  return out;
}

export async function sendBillingEmail(opts: {
  userId: string;
  kind: Kind;
  subscriptionId: string;
  pending?: { plan: "MONTHLY" | "QUARTERLY"; startsAt: Date };
  invoice?: { id: string; hostedInvoiceUrl: string | null; amountPaid: number | null; currency: string | null };
}) {
  const user = await prisma.user.findUnique({ where: { id: opts.userId }, select: { email: true } });
  if (!user?.email) return;

  const sub = await prisma.subscription.findUnique({
    where: { id: opts.subscriptionId },
    select: { plan: true, status: true, currentPeriodEnd: true, trialEnd: true, cancelAtPeriodEnd: true },
  });
  if (!sub) return;

  const APP_NAME = "AI Multi-Chat";
  const LOGO_URL = "https://agoraai.chat/_next/image?url=%2Flogo%2Fai_multichat_light_logo.png&w=1920&q=75";
  const SUPPORT_EMAIL = "support@agoraai.chat";
  const MANAGE_URL = "https://agoraai.chat/pricing";

  let subject = `${APP_NAME} Billing Update`;
  let html = "";

  if (opts.kind === "PLAN_CHANGE_SCHEDULED") {
    subject = `${APP_NAME}: Plan change scheduled`;
    html = await loadTemplate("billing-plan-change-scheduled.html");
    html = inject(html, {
      APP_NAME,
      LOGO_URL,
      SUPPORT_EMAIL,
      MANAGE_URL,
      EMAIL: user.email,
      NEW_PLAN: opts.pending?.plan === "MONTHLY" ? "Monthly" : "Quarterly",
      EFFECTIVE_DATE: opts.pending?.startsAt ? fmtDate(opts.pending.startsAt) : fmtDate(sub.currentPeriodEnd),
    });
  } else if (opts.kind === "CANCEL_SCHEDULED") {
    subject = `${APP_NAME}: Subscription canceled`;
    html = await loadTemplate("billing-cancel-scheduled.html");
    html = inject(html, {
      APP_NAME,
      LOGO_URL,
      SUPPORT_EMAIL,
      MANAGE_URL,
      EMAIL: user.email,
      ACCESS_END_DATE: fmtDate(sub.currentPeriodEnd),
    });
  } else if (opts.kind === "TRIAL_STARTED") {
    subject = `${APP_NAME}: Your trial is active 🎉`;
    html = await loadTemplate("billing-trial-started.html");
    html = inject(html, {
      APP_NAME,
      LOGO_URL,
      SUPPORT_EMAIL,
      MANAGE_URL,
      EMAIL: user.email,
      TRIAL_END_DATE: sub.trialEnd ? fmtDate(sub.trialEnd) : fmtDate(sub.currentPeriodEnd),
    });
  } else if (opts.kind === "PAYMENT_SUCCEEDED") {
    subject = `${APP_NAME}: Payment received`;
    html = await loadTemplate("billing-payment-succeeded.html");
    const receiptLine = opts.invoice?.hostedInvoiceUrl
      ? `<br/><br/>Receipt: <a href="${opts.invoice.hostedInvoiceUrl}" target="_blank">View invoice</a>`
      : "";
    html = inject(html, {
      APP_NAME,
      LOGO_URL,
      SUPPORT_EMAIL,
      MANAGE_URL,
      EMAIL: user.email,
      AMOUNT: fmtMoney(opts.invoice?.amountPaid ?? null, opts.invoice?.currency ?? null) || "Payment received",
      NEXT_END_DATE: fmtDate(sub.currentPeriodEnd),
      RECEIPT_LINE: receiptLine,
    });
  } else if (opts.kind === "PAYMENT_FAILED") {
    subject = `${APP_NAME}: Payment failed`;
    html = await loadTemplate("billing-payment-failed.html");
    html = inject(html, {
      APP_NAME,
      LOGO_URL,
      SUPPORT_EMAIL,
      MANAGE_URL,
      EMAIL: user.email,
    });
  } else if (opts.kind === "RESUMED") {
    subject = `${APP_NAME}: Subscription resumed`;
    // You can reuse a simple template or just send a short HTML
    html = `<p>Your subscription has been resumed. Manage billing: <a href="${MANAGE_URL}">${MANAGE_URL}</a></p>`;
  } else if (opts.kind === "SUB_ENDED") {
    subject = `${APP_NAME}: Subscription ended`;
    html = `<p>Your subscription has ended. You can resubscribe here: <a href="${MANAGE_URL}">${MANAGE_URL}</a></p>`;
  } else {
    // SUB_UPDATED: keep quiet or send only if you want
    return;
  }

  await sendMail({
    to: user.email,
    subject,
    html,
  });
}

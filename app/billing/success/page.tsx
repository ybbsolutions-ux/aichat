// app/billing/success/page.tsx
"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function BillingSuccessPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/chat");
  }, [router]);
  return <div className="p-6 text-textPrimary">Redirecting…</div>;
}

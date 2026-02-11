// app/billing/cancel/page.tsx
"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function BillingCancelPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/chat");
  }, [router]);
  return <div className="p-6 text-textPrimary">Checkout canceled.</div>;
}

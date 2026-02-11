// app/admin/layout.tsx
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/server/auth-admin";
import AdminLayoutClient from "@/components/admin/AdminLayoutClient";

export const metadata = { title: "Admin | AI Multi-chat Platform" };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin("/admin"); // ensures from=/admin

  return (
    <AdminLayoutClient
      admin={{
        id: admin.id,
        email: admin.email,
        name: admin.name,
        preferredLanguage: admin.preferredLanguage,
      }}
    >
      {children}
    </AdminLayoutClient>
  );
}
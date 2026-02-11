// components/admin/AdminLayoutClient.tsx
"use client";

import { useState, type ReactNode } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { FiMenu } from "react-icons/fi";

type AdminLayoutClientProps = {
  admin: {
    id: string;
    email: string;
    name: string | null;
    preferredLanguage: string;
  };
  children: ReactNode;
};

export default function AdminLayoutClient({ admin, children }: AdminLayoutClientProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen bg-[var(--bg-primary)] text-textPrimary">
      <AdminSidebar
        admin={admin}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />
      
      <main className="flex-1 overflow-hidden">
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            {/* Mobile menu button */}
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-textSecondary hover:bg-white/5 md:hidden"
            >
              <FiMenu className="h-5 w-5" />
            </button>

            <h1 className="text-[15px] font-semibold px-4">Admin Panel</h1>
            
            <span className="text-xs text-right text-textSecondary px-3">
              Signed in as {admin.email}
            </span>
          </header>
          
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <div className="mx-auto w-full max-w-5xl">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
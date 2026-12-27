"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/auth-provider";
import { AppHeader } from "@/components/layout/app-header";
import { CommandPalette } from "@/components/layout/command-palette";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarInset, SidebarProvider } from "@/components/layout/sidebar-shell";
import { Skeleton } from "@heroui/react";

/** İstemci tarafı oturum koruması (statik export: middleware yok). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace("/login/");
  }, [loading, session, router]);

  if (loading || !session) {
    return (
      <div className="flex h-svh items-center justify-center">
        <Skeleton className="h-6 w-40" />
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <AppHeader />
        <main className="flex-1 min-w-0 p-4 md:p-6 pb-20 md:pb-6">{children}</main>
        <MobileNav />
        <CommandPalette />
      </SidebarInset>
    </SidebarProvider>
  );
}

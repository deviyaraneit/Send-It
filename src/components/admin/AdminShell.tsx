"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  DatabaseZap,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Settings,
  UserPlus,
  UserMinus,
  Users,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/campaigns", label: "Campaigns", icon: CalendarDays },
  { href: "/admin/import", label: "Import", icon: FileSpreadsheet },
  { href: "/admin/add-voters", label: "Add voters", icon: FileSpreadsheet },
  { href: "/admin/main-database", label: "Main database", icon: DatabaseZap },
  { href: "/admin/members", label: "Members", icon: Users },
  { href: "/admin/voter-form", label: "Voter form", icon: ClipboardList },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  { href: "/admin/join", label: "Join form", icon: UserPlus },
  { href: "/admin/opt-outs", label: "Opt-outs", icon: UserMinus },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell({
  appName,
  title,
  subtitle,
  actions,
  children,
}: {
  appName: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#F1F5F3] text-[#0E2A26]">
      <header className="bg-[#0B3D36] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                href="/admin"
                className="text-lg font-bold tracking-tight text-white"
              >
                {appName}
              </Link>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-[#8FE3B5]">
                Admin
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/20 px-4 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>

          <nav
            aria-label="Admin navigation"
            className="-mx-2 flex items-center gap-1.5 overflow-x-auto pb-3 pt-1 snap-x"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[44px] shrink-0 snap-start items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[#8FE3B5] text-[#0B3D36]"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#0E2A26]">{title}</h1>
            {subtitle && (
              <p className="mt-1 text-sm text-[#55706A]">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>

        {children}
      </main>
    </div>
  );
}

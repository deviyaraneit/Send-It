import Link from "next/link";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const settings = await getAppSettings();

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E8DDD6] p-8 text-center">
        <div className="inline-flex items-center justify-center rounded-full bg-[#FFEDD5] px-4 py-1.5 text-sm font-semibold text-[#9A3412] mb-4">
          {settings.app_name}
        </div>
        <h1 className="text-2xl font-bold text-[#1F140E] mb-3">
          Daily Outreach Tracker
        </h1>
        <p className="text-[#6B5A50] mb-8">
          Members open their personal outreach link directly on their phone.
          Coordinators can manage campaigns and reports from the admin panel.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/m"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#F47216] px-7 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90"
          >
            Member Sign In
          </Link>
          <Link
            href="/admin"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#7C2D12] px-7 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90"
          >
            Admin Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

"use client";

import { Download } from "lucide-react";
import { AdminShell } from "./AdminShell";

export function VoterFormAdmin({ appName, totals }: { appName: string; totals: Array<[string, number]> }) {
  return (
    <AdminShell
      appName={appName}
      title="Voter form"
      subtitle="What members have filled in about their voters."
      actions={
        <a
          href="/api/admin/voter-checks/export"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B3D36] px-5 text-sm font-semibold text-white hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Download all answers
        </a>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {totals.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-[#D3DED9] bg-white p-4">
            <div className="text-2xl font-bold">{value.toLocaleString("en-IN")}</div>
            <div className="text-sm text-[#55706A]">{label}</div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-[#55706A]">
        To see one member&apos;s answers, open that member from the Members page.
      </p>
    </AdminShell>
  );
}

"use client";

import { useState } from "react";
import { Loader2, LogOut, MonitorX } from "lucide-react";

/** Shown inside the Electron Desktop Administrator Console when a non-administrator account is signed in. */
export default function DesktopAdminOnly({ institute }: { institute: string }) {
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.href = `/login?institute=${encodeURIComponent(institute)}&desktop=admin`;
  };
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6 dark:bg-[#0F1117]">
      <div className="max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-[#141721]">
        <MonitorX className="mx-auto h-10 w-10 text-amber-500" aria-hidden />
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Administrator access only</h1>
        <p className="text-sm text-slate-500 dark:text-[#8B92A5]">
          The Desktop Administrator Console is for administrator accounts. Students and instructors can use the web portal or the mobile app.
        </p>
        <button
          type="button"
          onClick={signOut}
          disabled={busy}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogOut className="h-4 w-4" aria-hidden />}
          Sign out and use an administrator account
        </button>
      </div>
    </main>
  );
}

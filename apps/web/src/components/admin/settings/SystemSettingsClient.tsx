"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, History, Loader2, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import { toast } from "@/components/common/Toast";
import { isReadableError } from '@/lib/readable-error';

type Value = boolean | number | string;

export interface SettingField {
  key: string;
  group: string;
  label: string;
  help: string;
  kind: "boolean" | "number" | "select" | "text";
  min?: number;
  max?: number;
  maxLength?: number;
  options?: { value: number; label: string }[];
}

interface Loaded {
  values: Record<string, Value>;
  defaults: Record<string, Value>;
  updated: Record<string, { at: string; by: string | null }>;
  history: { id: string; at: string; by: string; changes: { key: string; label: string; before: Value; after: Value }[] }[];
}

const fmtDate = (d: string) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

function display(field: SettingField | undefined, v: Value | undefined): string {
  if (v === undefined) return "—";
  if (typeof v === "boolean") return v ? "On" : "Off";
  if (field?.kind === "select") return field.options?.find((o) => o.value === v)?.label ?? String(v);
  if (typeof v === "string") return v.trim() === "" ? "(empty)" : `“${v}”`;
  return String(v);
}

const inputCls =
  "w-full rounded-xl border border-slate-200 dark:border-[#3D4460] bg-white dark:bg-[#1E2132] px-3 py-2 text-sm text-slate-900 dark:text-[#F0F2F8] outline-none focus-visible:ring-2";

export default function SystemSettingsClient({ theme, institute, fields }: { theme: InstituteTheme; institute: string; fields: SettingField[] }) {
  const primary = theme.colors.primary;
  const [data, setData] = useState<Loaded | null>(null);
  const [draft, setDraft] = useState<Record<string, Value>>({});
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [applying, setApplying] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.message ?? "Could not load settings.");
      setData(body);
      setDraft(body.values);
    } catch (e) {
      setError(isReadableError(e) ? e.message : "Could not load settings.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const changes = useMemo(
    () => (data ? fields.filter((f) => draft[f.key] !== data.values[f.key]).map((f) => ({ field: f, before: data.values[f.key], after: draft[f.key] })) : []),
    [data, draft, fields],
  );
  const invalid = useMemo(
    () =>
      changes.some(({ field, after }) =>
        field.kind === "number" ? !Number.isInteger(after) || (after as number) < (field.min ?? -Infinity) || (after as number) > (field.max ?? Infinity) : false,
      ),
    [changes],
  );
  const groups = useMemo(() => [...new Set(fields.map((f) => f.group))], [fields]);

  const apply = async () => {
    setApplying(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes: Object.fromEntries(changes.map((c) => [c.field.key, c.after])) }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.message ?? "Settings were not saved.");
      toast.success("Settings applied", body.message);
      setReviewing(false);
      await load();
    } catch (e) {
      toast.error("Not applied", isReadableError(e) ? e.message : "Settings were not saved.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 page-enter">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-[#F0F2F8]">
            <SlidersHorizontal className="h-6 w-6" style={{ color: primary }} aria-hidden />
            System Settings
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B92A5]">
            Change institute configuration, review every change side by side, then apply. Each change is recorded in the audit log.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => data && setDraft(data.values)}
            disabled={changes.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F0F2F8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Discard
          </button>
          <button
            type="button"
            onClick={() => setReviewing(true)}
            disabled={changes.length === 0 || invalid}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
            style={{ backgroundColor: primary }}
          >
            Review {changes.length > 0 ? `${changes.length} change${changes.length === 1 ? "" : "s"}` : "changes"}
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle className="h-4 w-4" aria-hidden /> {error}
          <button type="button" onClick={load} className="ml-auto cursor-pointer text-xs font-semibold underline">
            Try again
          </button>
        </div>
      ) : !data ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
          ))}
        </div>
      ) : (
        groups.map((group) => (
          <section key={group} className="rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] shadow-xs">
            <h3 className="border-b border-slate-100 dark:border-white/5 px-5 py-3 text-sm font-bold text-slate-900 dark:text-[#F0F2F8]">{group}</h3>
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {fields
                .filter((f) => f.group === group)
                .map((f) => {
                  const changed = draft[f.key] !== data.values[f.key];
                  const updated = data.updated[f.key];
                  const id = `setting-${f.key}`;
                  return (
                    <div key={f.key} className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_280px] md:items-center">
                      <div>
                        <label htmlFor={id} className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#F0F2F8]">
                          {f.label}
                          {changed && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">Edited</span>}
                        </label>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8B92A5]">{f.help}</p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          Default: {display(f, data.defaults[f.key])}
                          {updated && ` · Last changed ${fmtDate(updated.at)}${updated.by ? ` by ${updated.by}` : ""}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {f.kind === "boolean" ? (
                          <button
                            id={id}
                            type="button"
                            role="switch"
                            aria-checked={draft[f.key] === true}
                            onClick={() => setDraft((d) => ({ ...d, [f.key]: !(d[f.key] === true) }))}
                            className="relative h-6 w-11 cursor-pointer rounded-full transition-colors"
                            style={{ backgroundColor: draft[f.key] === true ? primary : "#CBD5E1" }}
                          >
                            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${draft[f.key] === true ? "translate-x-5" : "translate-x-0.5"}`} />
                            <span className="sr-only">{draft[f.key] === true ? "On" : "Off"}</span>
                          </button>
                        ) : f.kind === "select" ? (
                          <select id={id} className={inputCls} value={String(draft[f.key])} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: Number(e.target.value) }))}>
                            {f.options?.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        ) : f.kind === "number" ? (
                          <input
                            id={id}
                            type="number"
                            min={f.min}
                            max={f.max}
                            step={1}
                            className={inputCls}
                            value={Number.isFinite(draft[f.key] as number) ? String(draft[f.key]) : ""}
                            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value === "" ? NaN : Number(e.target.value) }))}
                            aria-describedby={`${id}-range`}
                          />
                        ) : (
                          <input id={id} type="text" maxLength={f.maxLength} className={inputCls} value={String(draft[f.key] ?? "")} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
                        )}
                        {changed && (
                          <button type="button" onClick={() => setDraft((d) => ({ ...d, [f.key]: data.values[f.key] }))} aria-label={`Undo change to ${f.label}`} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5">
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {f.kind === "number" && (
                        <p id={`${id}-range`} className="text-[11px] text-slate-400 md:col-start-2">
                          Allowed: {f.min}–{f.max}
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        ))
      )}

      {/* Related configuration */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-[#F0F2F8]">Other configuration areas</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {[
            { href: `/${institute}/admin/onboarding`, label: "Academic terms & roster import", hint: "School terms, invitations and bulk accounts" },
            { href: `/${institute}/security`, label: "Security policies", hint: "Sessions, locked accounts and security events" },
            { href: `/${institute}/accounts/permissions`, label: "Role permissions", hint: "What each role can access" },
            { href: `/${institute}/admin/database?tab=backups`, label: "Backups & recovery", hint: "Backup history, download and restore" },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="group flex items-center justify-between rounded-xl border border-slate-100 dark:border-white/5 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.03]">
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-[#F0F2F8]">{l.label}</span>
                <span className="block text-xs text-slate-500 dark:text-[#8B92A5]">{l.hint}</span>
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ))}
        </div>
      </section>

      {/* History */}
      {data && data.history.length > 0 && (
        <section className="rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F0F2F8]">
            <History className="h-4 w-4" aria-hidden /> Recent changes
          </h3>
          <ul className="mt-3 space-y-3 text-xs">
            {data.history.map((h) => (
              <li key={h.id} className="rounded-xl bg-slate-50 dark:bg-white/[0.02] px-3 py-2">
                <p className="text-slate-500 dark:text-[#8B92A5]">
                  {fmtDate(h.at)} · {h.by}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {h.changes.map((c) => (
                    <li key={c.key} className="text-slate-700 dark:text-[#D5D9E4]">
                      <span className="font-semibold">{c.label}</span>: {display(byKey.get(c.key), c.before)} → {display(byKey.get(c.key), c.after)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Review dialog */}
      {reviewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="review-title">
          <div className="w-full max-w-xl space-y-4 rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141721] p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 id="review-title" className="text-lg font-bold text-slate-900 dark:text-[#F0F2F8]">
                  Review changes before applying
                </h3>
                <p className="mt-1 text-xs text-slate-500">These settings take effect for everyone in this institute as soon as you apply them.</p>
              </div>
              <button type="button" onClick={() => setReviewing(false)} aria-label="Close" className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-2">Setting</th>
                  <th className="py-2">Current</th>
                  <th className="py-2">New</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {changes.map((c) => (
                  <tr key={c.field.key}>
                    <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-[#F0F2F8]">{c.field.label}</td>
                    <td className="py-2 pr-3 text-slate-500 line-through decoration-slate-300">{display(c.field, c.before)}</td>
                    <td className="py-2 font-semibold" style={{ color: primary }}>
                      {display(c.field, c.after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewing(false)} className="cursor-pointer rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-semibold">
                Keep editing
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={applying}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: primary }}
              >
                {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
                Apply changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

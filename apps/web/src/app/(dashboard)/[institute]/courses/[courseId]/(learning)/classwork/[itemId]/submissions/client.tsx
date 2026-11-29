"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, CheckCircle2, Clock, FileText, Star, Download, Shield, ShieldAlert, type LucideIcon } from "lucide-react";
import GradeEvaluationModal from "@/components/courses/GradeEvaluationModal";
import IntegrityReviewPanel from "@/components/courses/IntegrityReviewPanel";
import type { IntegrityEventItem } from "@/lib/integrity-scoring";

interface SubmissionAttachment {
  id: string;
  type: string;
  url: string;
  fileName: string;
}

interface SubmissionRow {
  id: string;
  status: string;
  grade: number | null;
  isReturned: boolean;
  submittedAt: Date | null;
  student: { id: string; name: string; email: string };
  attachments: SubmissionAttachment[];
}

interface SubmissionsClientProps {
  submissions: SubmissionRow[];
  allStudents: Array<{ id: string; name: string; email: string }>;
  integrityEvents?: IntegrityEventItem[];
  enableIntegrityMonitoring?: boolean;
  itemType?: string;
  maxPoints: number | null;
  itemTitle: string;
  instituteCode: string;
  courseId: string;
  itemId: string;
}

const STATUS_STYLES: Record<string, { label: string; classes: string; Icon: LucideIcon }> = {
  SUBMITTED: { label: "Submitted", classes: "bg-emerald-50 text-emerald-700", Icon: CheckCircle2 },
  RETURNED: { label: "Returned", classes: "bg-purple-50 text-purple-700", Icon: CheckCircle2 },
  GRADED: { label: "Graded", classes: "bg-blue-50 text-blue-700", Icon: CheckCircle2 },
  DRAFT: { label: "In progress", classes: "bg-gray-100 text-gray-500", Icon: Clock },
  MISSING: { label: "Missing", classes: "bg-red-50 text-red-700", Icon: FileText },
};

export default function SubmissionsClient({
  submissions,
  allStudents,
  integrityEvents = [],
  enableIntegrityMonitoring = false,
  itemType,
  maxPoints,
  itemTitle,
  instituteCode,
  courseId,
  itemId,
}: SubmissionsClientProps) {
  const isIte = instituteCode?.toLowerCase() === "ite";
  const [activeTab, setActiveTab] = useState<"SUBMISSIONS" | "INTEGRITY">("SUBMISSIONS");
  const [gradingSubmission, setGradingSubmission] = useState<SubmissionRow | null>(null);
  const [localGrades, setLocalGrades] = useState<Record<string, number>>({});

  const studentFlagsMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of integrityEvents) {
      counts.set(ev.studentId, (counts.get(ev.studentId) || 0) + 1);
    }
    return counts;
  }, [integrityEvents]);

  // Build combined student+submission list
  const submissionMap = new Map(submissions.map((s) => [s.student.id, s]));
  const rows = allStudents.map((student) => {
    const sub = submissionMap.get(student.id);
    return sub ?? {
      id: `missing-${student.id}`,
      status: "MISSING" as const,
      grade: null,
      isReturned: false,
      submittedAt: null,
      student,
      attachments: [],
    };
  });

  const submittedCount = submissions.filter((s) => s.status !== "DRAFT").length;
  const gradedCount = submissions.filter((s) => s.isReturned).length;

  function handleGraded(submissionId: string, grade: number) {
    setLocalGrades((prev) => ({ ...prev, [submissionId]: grade }));
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-white dark:bg-[#141721] border border-slate-200/80 dark:border-white/5 px-3 py-3 shadow-xs sm:px-6 sm:py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              href={`/${instituteCode}/courses/${courseId}/classwork/${itemId}`}
              className="flex min-w-0 max-w-full items-center gap-1.5 text-sm text-slate-500 dark:text-[#8B92A5] hover:text-slate-900 dark:hover:text-[#F0F2F8] transition-colors"
            >
              <ArrowLeft className="size-4 shrink-0" />
              <span className="wrap-anywhere">{itemTitle}</span>
            </Link>
            <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600" />
            <span className="text-sm font-semibold text-slate-900 dark:text-[#F0F2F8]">
              {activeTab === "INTEGRITY" ? "Integrity & Proctoring" : "Submissions"}
            </span>
          </div>

          {enableIntegrityMonitoring && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
              isIte
                ? "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20"
                : "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20"
            }`}>
              <Shield className={`w-3.5 h-3.5 ${isIte ? "text-blue-500" : "text-orange-500"}`} />
              Monitoring Active
            </span>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-200/80 pb-3 sm:flex dark:border-white/10">
          <button
            type="button"
            aria-pressed={activeTab === "SUBMISSIONS"}
            onClick={() => setActiveTab("SUBMISSIONS")}
            className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition-all sm:gap-2 sm:px-4 ${
              activeTab === "SUBMISSIONS"
                ? isIte ? "bg-blue-600 text-white shadow-xs" : "bg-orange-700 text-white shadow-xs"
                : "text-slate-600 dark:text-[#8B92A5] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <FileText className="hidden size-4 shrink-0 sm:block" />
            <span>Submissions<span className="max-sm:sr-only"> &amp; Grading</span></span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === "SUBMISSIONS"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300"
              }`}
            >
              {rows.length}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "INTEGRITY"}
            onClick={() => setActiveTab("INTEGRITY")}
            className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition-all sm:gap-2 sm:px-4 ${
              activeTab === "INTEGRITY"
                ? isIte ? "bg-blue-600 text-white shadow-xs" : "bg-orange-700 text-white shadow-xs"
                : "text-slate-600 dark:text-[#8B92A5] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
            }`}
          >

            <Shield className="hidden size-4 shrink-0 sm:block" />
            <span>Integrity<span className="max-sm:sr-only"> &amp; Proctoring</span></span>
            {integrityEvents.length > 0 ? (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === "INTEGRITY"
                    ? "bg-white/20 text-white"
                    : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                }`}
              >
                {integrityEvents.length}
              </span>
            ) : (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === "INTEGRITY"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                }`}
              >
                Clean
              </span>
            )}
          </button>
        </div>

        {activeTab === "INTEGRITY" ? (
          <IntegrityReviewPanel
            students={allStudents}
            events={integrityEvents}
            itemTitle={itemTitle}
          />
        ) : (
          <>
            {/* Stats */}
            <div className="grid grid-cols-3 max-sm:divide-x max-sm:divide-slate-200 max-sm:rounded-xl max-sm:border max-sm:border-slate-200 max-sm:bg-white sm:gap-4 dark:max-sm:divide-white/10 dark:max-sm:border-white/10 dark:max-sm:bg-[#141721]">
              {[
                { label: "Assigned", value: allStudents.length, color: "text-slate-800 dark:text-[#F0F2F8]", bg: "bg-white dark:bg-[#141721]" },
                { label: "Submitted", value: submittedCount, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10" },
                { label: "Graded", value: gradedCount, color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-500/10" },
              ].map(({ label, value, color, bg }) => (
                <div key={label} className={`px-1 py-2 text-center max-sm:bg-transparent sm:rounded-2xl sm:border sm:border-slate-200/80 sm:p-5 sm:shadow-xs dark:sm:border-white/5 ${bg}`}>
                  <p className={`text-lg font-bold tabular-nums sm:text-3xl ${color}`}>{value}</p>
                  <p className="text-xs font-semibold text-slate-500 sm:mt-1 sm:uppercase sm:tracking-wider dark:text-[#8B92A5]">{label}</p>
                </div>
              ))}
            </div>

        {/* Export button */}
        <div className="flex justify-end [html[data-native-feature=true]_&]:hidden">
          <a
            href={`/api/courses/${courseId}/gradebook/export`}
            className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#141721] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 transition-all shadow-xs"
          >
            <Download className={`h-4 w-4 ${isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"}`} />
            Export grades (CSV)
          </a>
        </div>

        {/* Submissions table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-white/5 dark:bg-[#141721]">
          <table role="table" aria-label="Student submissions" className="w-full max-md:block">
            <thead className="max-md:sr-only">
              <tr className="border-b border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-[#181B26]">
                <th className="text-left px-5 py-3 text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider">Student</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider">Status</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider">Submitted</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider">Files</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider">Grade</th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-slate-100 max-md:block dark:divide-white/5">
              {rows.map((row) => {
                const statusDef = STATUS_STYLES[row.status] ?? STATUS_STYLES.MISSING;
                const Icon = statusDef.Icon;
                const displayGrade = localGrades[row.id] ?? row.grade;
                const hasSubmission = !row.id.startsWith("missing-");
                const flagCount = studentFlagsMap.get(row.student.id) ?? 0;
                const fileCount = row.attachments.length;
                const submittedDate = row.submittedAt
                  ? new Date(row.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                  : null;
                const score = displayGrade === null ? null : `${displayGrade}${maxPoints ? `/${maxPoints}` : ""}`;
                const flagsButton = flagCount > 0 && (
                  <button
                    type="button"
                    onClick={event => { event.stopPropagation(); setActiveTab("INTEGRITY"); }}
                    className="inline-flex cursor-pointer items-center rounded-md focus-visible:outline-2 focus-visible:outline-amber-600 max-md:-my-2.5 max-md:min-h-11"
                    title="View integrity flags for this student"
                  >
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-1 text-[11px] leading-none font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldAlert className="size-3 shrink-0" aria-hidden="true" />
                      {flagCount} {flagCount === 1 ? "flag" : "flags"}
                    </span>
                  </button>
                );
                const gradeButton = hasSubmission && (
                  <button
                    type="button"
                    onClick={event => { event.stopPropagation(); setGradingSubmission(row); }}
                    className={`inline-flex min-h-11 cursor-pointer items-center rounded-md px-2 text-xs font-semibold hover:underline focus-visible:outline-2 ${
                      isIte ? "text-blue-700 dark:text-blue-400" : "text-orange-700 dark:text-orange-300"
                    }`}
                  >
                    {row.isReturned ? "Update grade" : "Grade"}
                  </button>
                );

                return (
                  <tr
                    key={row.student.id}
                    role="row"
                    className={`transition-colors max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-start max-md:gap-x-2 max-md:px-3 max-md:py-2.5 ${hasSubmission ? "cursor-pointer hover:bg-slate-50/50 dark:hover:bg-white/[0.02]" : ""}`}
                    onClick={() => { if (hasSubmission) setGradingSubmission(row); }}
                  >
                    <td role="cell" className="min-w-0 md:px-5 md:py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold wrap-anywhere text-slate-900 dark:text-[#F0F2F8]">{row.student.name}</p>
                        <span className="hidden md:contents">{flagsButton}</span>
                      </div>
                      <p className="text-xs wrap-anywhere text-slate-500 max-md:line-clamp-2 dark:text-[#8B92A5]" title={row.student.email}>{row.student.email}</p>
                      {(flagCount > 0 || submittedDate || fileCount > 0 || score !== null) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 md:hidden dark:text-[#8B92A5]">
                          {flagsButton}
                          {submittedDate && <span>Submitted {submittedDate}</span>}
                          {fileCount > 0 && <span>{fileCount} {fileCount === 1 ? "file" : "files"}</span>}
                          {score !== null && <span className="font-semibold text-amber-800 dark:text-amber-300">Grade {score}</span>}
                        </div>
                      )}
                    </td>
                    <td role="cell" className="justify-self-end max-md:flex max-md:flex-col max-md:items-end md:px-5 md:py-4">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium md:gap-1.5 md:px-2.5 ${statusDef.classes}`}>
                        <Icon className="size-3.5 shrink-0" />
                        {statusDef.label}
                      </span>
                      {hasSubmission && <div className="-mb-1 md:hidden">{gradeButton}</div>}
                    </td>
                    <td role="cell" className="hidden px-5 py-4 text-xs text-slate-500 md:table-cell dark:text-[#8B92A5]">
                      {submittedDate ?? "—"}
                    </td>
                    <td role="cell" className="hidden px-5 py-4 text-xs text-slate-500 md:table-cell dark:text-[#8B92A5]">
                      {fileCount > 0 ? (
                        <span className={`flex items-center gap-1 ${isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"}`}>
                          <FileText className="h-3.5 w-3.5" />
                          {fileCount}
                        </span>
                      ) : "—"}
                    </td>
                    <td role="cell" className="hidden px-5 py-4 md:table-cell">
                      {score !== null ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-amber-500 dark:text-amber-400">
                          <Star className="h-3.5 w-3.5" />
                          {score}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>
                    <td role="cell" className="hidden px-5 py-4 text-right md:table-cell">
                      {gradeButton}
                    </td>
                  </tr>
                );

              })}
            </tbody>
          </table>
        </div>
      </>
    )}
  </div>

      {/* Grade evaluation modal */}
      {gradingSubmission && (
        <GradeEvaluationModal
          submission={gradingSubmission}
          maxPoints={maxPoints}
          instituteCode={instituteCode}
          courseId={courseId}
          itemId={itemId}
          onClose={() => setGradingSubmission(null)}
          onGraded={handleGraded}
        />
      )}
    </div>
  );
}

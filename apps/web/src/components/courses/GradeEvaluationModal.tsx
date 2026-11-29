"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { X, Star, CheckCircle2, FileText, Link2, Send, ExternalLink } from "lucide-react";
import { returnGrade } from "@/app/(dashboard)/[institute]/courses/[courseId]/(learning)/classwork/[itemId]/actions";

interface SubmissionAttachment {
  id: string;
  type: string;
  url: string;
  fileName: string;
}

interface Submission {
  id: string;
  status: string;
  grade: number | null;
  isReturned: boolean;
  submittedAt: Date | null;
  student: { id: string; name: string; email: string };
  attachments: SubmissionAttachment[];
}

interface GradeEvaluationModalProps {
  submission: Submission;
  maxPoints: number | null;
  instituteCode: string;
  courseId: string;
  itemId: string;
  showSubmissionsLink?: boolean;
  onClose: () => void;
  onGraded: (submissionId: string, grade: number) => void;
}

export default function GradeEvaluationModal({
  submission,
  maxPoints,
  instituteCode,
  courseId,
  itemId,
  showSubmissionsLink = false,
  onClose,
  onGraded,
}: GradeEvaluationModalProps) {
  const isIte = instituteCode?.toLowerCase() === "ite";
  const [grade, setGrade] = useState(submission.grade?.toString() ?? "");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleGradeChange(val: string) {
    if (maxPoints !== null && val !== "") {
      const num = parseFloat(val);
      if (!isNaN(num) && num > maxPoints) {
        setGrade(maxPoints.toString());
        setError(`Score clamped to maximum of ${maxPoints} points.`);
        return;
      }
    }
    setGrade(val);
    setError("");
  }

  async function handleReturn() {
    const gradeNum = parseFloat(grade);
    if (isNaN(gradeNum) || gradeNum < 0) {
      setError("Enter a valid grade.");
      return;
    }
    if (maxPoints !== null && gradeNum > maxPoints) {
      setError(`Grade cannot exceed ${maxPoints} points.`);
      return;
    }

    startTransition(async () => {
      const result = await returnGrade(
        submission.id,
        gradeNum,
        undefined,
        instituteCode,
        courseId,
        itemId
      );
      if (!result.success) {
        setError(result.error ?? "Failed to return grade.");
      } else {
        onGraded(submission.id, gradeNum);
        onClose();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div role="dialog" aria-modal="true" aria-label="Grade Submission" className="relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl sm:max-h-[90dvh] dark:border-white/10 dark:bg-[#141721]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/50 px-4 py-2.5 sm:px-6 sm:py-4 dark:border-white/10 dark:bg-[#181B26]">
          <div className="min-w-0 wrap-anywhere">
            <h2 className="text-lg font-bold text-slate-900 dark:text-[#F0F2F8]">Grade Submission</h2>
            <p className="text-xs text-slate-500 dark:text-[#8B92A5] mt-0.5">{submission.student.name}</p>
          </div>
          <button
            aria-label="Close grading"
            onClick={onClose}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/5 dark:hover:text-[#F0F2F8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain divide-y divide-slate-200/80 md:grid-cols-[minmax(0,1fr)_260px] md:divide-x md:divide-y-0 dark:divide-white/10">
          {/* Left: Student's submitted work */}
          <div className="min-w-0 p-4 sm:p-6">
            <h3 className="text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider mb-3">
              Submitted Files & Links
            </h3>

            {submission.attachments.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                No files or links submitted
              </div>
            ) : (
              <div className="space-y-2">
                {submission.attachments.map((att) => {
                  const Icon = att.type === "LINK" ? Link2 : FileText;
                  return (
                    <a
                      key={att.id}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-white/5 bg-slate-50/50 dark:bg-[#1A1D27] p-3 transition-all group ${
                        isIte ? "hover:border-blue-500/30" : "hover:border-orange-500/30"
                      }`}
                    >
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                        isIte ? "bg-blue-500/10" : "bg-orange-500/10"
                      }`}>
                        <Icon className={`h-4 w-4 ${isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold wrap-anywhere text-slate-800 dark:text-[#F0F2F8]">
                          {att.fileName || att.url}
                        </p>
                        <p className={`text-[11px] ${isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"}`}>
                          {att.type === "LINK" ? "Open link" : "View file"} →
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>
            )}

            {/* Submission timestamp */}
            {submission.submittedAt && (
              <p className="mt-4 text-[11px] text-slate-400 dark:text-[#8B92A5]">
                Submitted{" "}
                {new Date(submission.submittedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            )}

            {showSubmissionsLink && <div className="mt-3 border-t border-slate-100 pt-1 sm:mt-5 sm:pt-3 dark:border-white/5">
              <Link
                href={`/${instituteCode}/courses/${courseId}/classwork/${itemId}/submissions`}
                onClick={onClose}
                className={`inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold hover:underline ${
                  isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"
                }`}
              >
                <span>View all class submissions</span>
                <ExternalLink className="size-3.5 shrink-0" />
              </Link>
            </div>}
          </div>

          {/* Right: Grading panel */}
          <div className="flex min-w-0 flex-col gap-3 bg-slate-50/30 p-4 sm:gap-4 sm:p-6 dark:bg-white/[0.01]">
            <div>
              <h3 className="text-xs font-bold text-slate-500 dark:text-[#8B92A5] uppercase tracking-wider mb-3">
                Grade
              </h3>
              <div className="relative">
                <Star className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-500" />
                <input
                  type="number"
                  aria-label="Grade"
                  min={0}
                  max={maxPoints ?? undefined}
                  step={0.5}
                  placeholder={`/ ${maxPoints ?? "∞"}`}
                  value={grade}
                  onChange={(e) => handleGradeChange(e.target.value)}
                  className={`min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-base text-slate-900 outline-none md:text-sm dark:border-[#3D4460] dark:bg-[#1E2132] dark:text-[#F0F2F8] ${
                    isIte ? "focus:border-blue-600" : "focus:border-orange-500"
                  }`}
                />
              </div>
              {maxPoints !== null && (
                <p className="text-xs text-slate-400 dark:text-[#8B92A5] mt-1 text-right">out of {maxPoints} pts</p>
              )}
            </div>

            {/* Current grade badge */}
            {submission.isReturned && submission.grade !== null && (
              <div className={`flex items-center gap-2 rounded-xl px-3 py-2 ${
                isIte
                  ? "bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300"
                  : "bg-purple-500/10 border border-purple-500/20 text-purple-700 dark:text-purple-300"
              }`}>
                <CheckCircle2 className={`h-4 w-4 ${
                  isIte ? "text-blue-600 dark:text-blue-400" : "text-purple-600 dark:text-purple-400"
                }`} />
                <span className="text-xs font-medium">
                  Previously graded: {submission.grade}
                </span>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-500 dark:text-red-400">{error}</p>
            )}

            <button
              onClick={handleReturn}
              disabled={isPending || !grade}
              className={`mt-auto flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50 ${
                isIte
                  ? "bg-blue-600 hover:bg-blue-700"
                  : "bg-orange-700 hover:bg-orange-800"
              }`}
            >
              <Send className="h-4 w-4" />
              {isPending ? "Returning..." : "Return grade"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

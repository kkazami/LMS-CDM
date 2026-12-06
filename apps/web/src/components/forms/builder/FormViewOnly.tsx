"use client";

import Link from "next/link";
import { ArrowLeft, Check, Monitor } from "lucide-react";
import type { FormData, FormQuestionData, QuestionType } from "@/types/forms";

const TYPE_LABELS: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: "Multiple choice",
  CHECKBOXES: "Checkboxes",
  SHORT_ANSWER: "Short answer",
  PARAGRAPH: "Paragraph",
  DROPDOWN: "Dropdown",
  LINEAR_SCALE: "Linear scale",
  STAR_RATING: "Star rating",
  DATE: "Date",
  FILE_UPLOAD: "File upload",
  MATRIX: "Grid",
  RANKING: "Ranking",
  IMAGE_CHOICE: "Image choice",
  CODE_ANSWER: "Code",
  SECTION_HEADER: "Section",
};

const sentence = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");

function when(value?: Date | string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

/** Phone layout for an existing assessment: everything readable, nothing editable. */
export default function FormViewOnly({ form, questions, backHref }: { form: FormData; questions: FormQuestionData[]; backHref: string }) {
  const sorted = [...questions].sort((a, b) => a.position - b.position);
  const graded = sorted.filter((q) => q.questionType !== "SECTION_HEADER");
  const totalPoints = graded.reduce((sum, q) => sum + (q.points || 0), 0);
  const facts = [
    ["Questions", String(graded.length)],
    ["Total points", String(form.totalPoints ?? totalPoints)],
    form.passingScore != null ? ["Passing score", String(form.passingScore)] : null,
    ["Time limit", form.timeLimitMins ? `${form.timeLimitMins} min` : "None"],
    ["Attempts", form.maxAttempts > 0 ? String(form.maxAttempts) : "Unlimited"],
    when(form.opensAt) ? ["Opens", when(form.opensAt)!] : null,
    when(form.closesAt) ? ["Closes", when(form.closesAt)!] : null,
  ].filter(Boolean) as [string, string][];
  let number = 0;

  return (
    <div data-form-view-only className="min-h-screen bg-slate-50 px-4 pb-10 pt-3 text-slate-900 dark:bg-[#0B0E17] dark:text-white">
      <Link href={backHref} className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-primary [html[data-native-feature=true]_&]:hidden">
        <ArrowLeft className="size-4" /> Classwork
      </Link>

      <p className="mb-4 flex items-center gap-2 rounded-xl bg-slate-200/60 px-3 py-2.5 text-[13px] text-slate-600 dark:bg-white/5 dark:text-slate-400">
        <Monitor className="size-4 shrink-0" /> View only on a phone. Open it on a computer to edit.
      </p>

      <h1 className="text-[22px] font-bold leading-tight">{form.title || "Untitled assessment"}</h1>
      <p className="mt-1 text-[15px] text-slate-500 dark:text-slate-400">
        {sentence(form.formType)} · {sentence(form.status)}
      </p>
      {form.description && <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">{form.description}</p>}

      <dl className="mt-5 divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white dark:divide-white/10 dark:bg-[#151924]">
        {facts.map(([label, value]) => (
          <div key={label} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-[15px]">
            <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mb-2 mt-7 text-lg font-bold">Questions</h2>
      {sorted.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-[15px] text-slate-500 dark:bg-[#151924]">No questions yet.</p>}
      <ol className="space-y-3">
        {sorted.map((q) => {
          if (q.questionType === "SECTION_HEADER") {
            return (
              <li key={q.id} className="pt-3">
                <p className="text-base font-bold">{q.prompt || "Section"}</p>
                {q.description && <p className="mt-0.5 text-[14px] text-slate-500 dark:text-slate-400">{q.description}</p>}
              </li>
            );
          }
          number += 1;
          const options = q.config?.options ?? [];
          const accepted = q.config?.shortAnswer?.correctAnswers?.filter(Boolean) ?? [];
          return (
            <li key={q.id} className="rounded-2xl bg-white p-4 dark:bg-[#151924]">
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                {number}. {TYPE_LABELS[q.questionType] ?? sentence(q.questionType)} · {q.points} {q.points === 1 ? "pt" : "pts"}{q.isRequired ? " · Required" : ""}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-base font-semibold leading-snug">{q.prompt || "Untitled question"}</p>
              {q.description && <p className="mt-1 whitespace-pre-wrap text-[14px] text-slate-500 dark:text-slate-400">{q.description}</p>}
              {q.mediaUrl && q.mediaType?.startsWith("image") !== false && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={q.mediaUrl} alt="" className="mt-3 max-h-56 w-full rounded-xl object-contain" />
              )}

              {options.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {options.map((o) => (
                    <li key={o.id} className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[15px] ${o.isCorrect ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : "bg-slate-100 dark:bg-white/5"}`}>
                      <span className="mt-0.5 grid size-4 shrink-0 place-items-center">{o.isCorrect && <Check className="size-4" aria-label="Correct answer" />}</span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">{o.text || "Untitled option"}</span>
                    </li>
                  ))}
                </ul>
              )}
              {accepted.length > 0 && (
                <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-400">Accepted: <span className="font-medium text-slate-900 dark:text-white">{accepted.join(", ")}</span></p>
              )}
              {q.config?.linearScale && (
                <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-400">
                  Scale {q.config.linearScale.min}–{q.config.linearScale.max}
                  {(q.config.linearScale.minLabel || q.config.linearScale.maxLabel) && ` (${q.config.linearScale.minLabel ?? ""} – ${q.config.linearScale.maxLabel ?? ""})`}
                </p>
              )}
              {q.config?.starRating && <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-400">Up to {q.config.starRating.maxStars} stars</p>}
              {q.config?.matrix && (
                <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-400">
                  Rows: {q.config.matrix.rows.join(", ")}<br />Columns: {q.config.matrix.columns.join(", ")}
                </p>
              )}
              {q.config?.ranking && (
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-[15px]">
                  {q.config.ranking.items.map((item) => <li key={item.id}>{item.text}</li>)}
                </ol>
              )}
              {q.config?.codeAnswer && (
                <div className="mt-3 space-y-2 text-[14px] text-slate-600 dark:text-slate-400">
                  <p>Language: {q.config.codeAnswer.language}</p>
                  {q.config.codeAnswer.starterCode && <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-[13px] text-slate-100">{q.config.codeAnswer.starterCode}</pre>}
                  {q.config.codeAnswer.correctOutput && <p>Expected output: <span className="font-mono text-slate-900 dark:text-white">{q.config.codeAnswer.correctOutput}</span></p>}
                </div>
              )}
              {q.config?.fileUpload && (
                <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-400">
                  {q.config.fileUpload.allowedTypes?.length ? `Accepts ${q.config.fileUpload.allowedTypes.join(", ")}` : "Any file"}
                  {q.config.fileUpload.maxMb ? ` · up to ${q.config.fileUpload.maxMb} MB` : ""}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

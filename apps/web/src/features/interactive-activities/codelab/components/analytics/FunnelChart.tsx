"use client";

import { useMemo, useState } from "react";
import AnimatedBar from "./AnimatedBar";
import { LANGUAGE_LABELS } from "../../problems/types";
import type { InstructorSubmissionRecord } from "../CodeLabInstructorClient";

const LANGUAGES = [
  "python",
  "cpp",
  "csharp",
  "java",
  "javascript",
  "sql",
  "html",
  "css",
] as const;

interface FunnelChartProps {
  submissions: InstructorSubmissionRecord[];
}

export default function FunnelChart({ submissions }: FunnelChartProps) {
  const [activeLang, setActiveLang] = useState<string>("python");

  // Count unique students who have reached each level (at least 1 submission)
  const funnelData = useMemo(() => {
    const langSubs = submissions.filter((s) => s.language === activeLang);

    // For each level 1–30, count unique students with a submission at that level
    const levels: Array<{
      level: number;
      uniqueStudents: number;
      avgScore: number;
      isChokepoint: boolean;
    }> = [];

    for (let level = 1; level <= 30; level++) {
      const levelSubs = langSubs.filter((s) => {
        if (s.level === level) return true;
        return s.templateId === `${activeLang}-level-${level}` || s.templateId === `${activeLang}-${level}`;
      });

      const uniqueStudents = new Set(levelSubs.map((s) => s.studentId)).size;
      const avgScore =
        levelSubs.length > 0
          ? Math.round(levelSubs.reduce((sum, s) => sum + s.score, 0) / levelSubs.length)
          : 0;

      levels.push({ level, uniqueStudents, avgScore, isChokepoint: false });
    }

    // Mark chokepoints: levels where unique students drops >30% vs previous level
    const maxStudents = Math.max(...levels.map((l) => l.uniqueStudents), 1);
    for (let i = 1; i < levels.length; i++) {
      const prev = levels[i - 1].uniqueStudents;
      const cur = levels[i].uniqueStudents;
      if (prev > 0 && (prev - cur) / prev > 0.3) {
        levels[i].isChokepoint = true;
      }
    }

    return { levels, maxStudents };
  }, [submissions, activeLang]);

  // Hide the empty tail: show levels up to the furthest one anyone reached.
  const lastReached = funnelData.levels.reduce((last, l) => (l.uniqueStudents > 0 ? l.level : last), 0);
  const visibleLevels = funnelData.levels.slice(0, Math.max(lastReached, 1));
  const hasDrops = visibleLevels.some((l) => l.isChokepoint);

  return (
    <div className="p-5 sm:p-6 bg-white dark:bg-[#1A1D27] border border-[#E4E6EF] dark:border-[rgba(255,255,255,0.07)] max-sm:border-transparent max-sm:shadow-none rounded-2xl space-y-4 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-slate-900 dark:text-[#F0F2F8]">
          Students at each level
        </h3>
        <select
          value={activeLang}
          onChange={(e) => setActiveLang(e.target.value)}
          aria-label="Language"
          className="bg-slate-100 dark:bg-white/5 rounded-lg px-2.5 py-1 text-sm font-medium text-slate-700 dark:text-[#F0F2F8] cursor-pointer focus:outline-none"
        >
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_LABELS[l]}
            </option>
          ))}
        </select>
      </div>

      {lastReached === 0 ? (
        <p className="text-sm text-slate-500 dark:text-[#8B92A5] py-6 text-center">
          No submissions in {LANGUAGE_LABELS[activeLang as (typeof LANGUAGES)[number]]} yet.
        </p>
      ) : (
        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {visibleLevels.map(({ level, uniqueStudents, isChokepoint }) => {
            const pct =
              funnelData.maxStudents > 0
                ? Math.round((uniqueStudents / funnelData.maxStudents) * 100)
                : 0;

            return (
              <div
                key={level}
                className="flex items-center gap-3 text-sm"
                aria-label={`Level ${level}: ${uniqueStudents} student${uniqueStudents === 1 ? "" : "s"}${isChokepoint ? ", big drop" : ""}`}
              >
                <span className="w-7 text-right tabular-nums text-slate-500 dark:text-[#8B92A5] shrink-0">
                  {level}
                </span>
                <div className="flex-1">
                  <AnimatedBar
                    percent={pct}
                    colorClass={isChokepoint ? "bg-rose-400" : "bg-[var(--institute-accent,#FF7517)]"}
                    heightClass="h-2"
                  />
                </div>
                <span className="w-8 text-right tabular-nums font-medium text-slate-700 dark:text-[#F0F2F8] shrink-0">
                  {uniqueStudents}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {hasDrops && (
        <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8B92A5]">
          <span className="inline-block w-3 h-2 rounded-full bg-rose-400" aria-hidden />
          Over 30% fewer students than the level before
        </p>
      )}
    </div>
  );
}

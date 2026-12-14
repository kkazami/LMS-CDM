"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Trophy,
  Flame,
  Search,
  Sparkles,
  BookOpen,
} from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import UserAvatar from "@/components/common/UserAvatar";
import LevelBadge from "@/components/common/LevelBadge";
import CountUpNumber from "@/features/interactive-activities/codelab/components/analytics/CountUpNumber";
import LeaderboardPodium, { type PodiumStudent } from "@/features/gamification/components/LeaderboardPodium";
import { toast } from "@/components/common/Toast";
import UserMiniCard from "@/components/common/UserMiniCard";
import type { LeaderboardVisibility } from "@/lib/leaderboard-privacy";
import { isReadableError } from '@/lib/readable-error';

interface EnrolledCourse {
  id: string;
  title: string;
  code: string;
}

interface LeaderboardActivity {
  id: string;
  title: string;
  type: string;
  maxPoints: number | null;
  courseId: string;
  course: { code: string; title: string };
  leaderboardRewards: { placement: number; rewardLabel: string; bonusExp: number }[];
}

interface LeaderboardsClientProps {
  rankings: PodiumStudent[];
  enrolledCourses: EnrolledCourse[];
  leaderboardActivities: LeaderboardActivity[];
  instituteCode: string;
  theme: InstituteTheme;
  initialVisibility: LeaderboardVisibility | null;
  initialCourseId?: string;
  initialActivityId?: string;
}

type TabType = "global" | "course";
type ActivityRanking = PodiumStudent & { score: number | null; maxPoints: number | null };

function withOwnVisibility<T extends PodiumStudent>(student: T, visibility: LeaderboardVisibility | null): T {
  if (!student.isSelf || !visibility) return student;
  return {
    ...student,
    isAnonymized: visibility === 'anonymous',
    avatarUrl: visibility === 'photo' ? student.avatarUrl : null,
  };
}

export default function LeaderboardsClient({
  rankings,
  enrolledCourses,
  leaderboardActivities,
  instituteCode,
  theme,
  initialVisibility,
  initialCourseId,
  initialActivityId,
}: LeaderboardsClientProps) {
  const isIte = instituteCode?.toLowerCase() === "ite";
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>(initialCourseId || initialActivityId ? "course" : "global");
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialCourseId || leaderboardActivities[0]?.courseId || enrolledCourses[0]?.id || ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [visibility, setVisibility] = useState(initialVisibility);
  const [togglingPrivacy, setTogglingPrivacy] = useState(false);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(initialActivityId ?? null);
  const [activityRankings, setActivityRankings] = useState<ActivityRanking[]>([]);
  const [activityMeta, setActivityMeta] = useState<{ title: string; maxPoints: number | null; course: { code: string; title: string } } | null>(null);
  const [activityRewards, setActivityRewards] = useState<{ placement: number; rewardLabel: string; bonusExp: number }[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(Boolean(initialActivityId));
  const [activityError, setActivityError] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ studentId: string; anchor: HTMLButtonElement } | null>(null);

  const filteredActivities = useMemo(() => {
    return leaderboardActivities.filter(a => a.courseId === selectedCourseId);
  }, [leaderboardActivities, selectedCourseId]);

  const displayedActivityRankings = activityRankings
    .filter(student => student.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    .map(student => withOwnVisibility(student, visibility));

  useEffect(() => {
    const controller = new AbortController();
    setActivityRankings([]);
    setActivityMeta(null);
    setActivityRewards([]);
    setActivityError(null);
    setLoadingActivity(Boolean(selectedActivityId));
    if (!selectedActivityId) return;
    async function load() {
      try {
        const res = await fetch(`/api/leaderboard/activity?syllabusItemId=${encodeURIComponent(selectedActivityId!)}`, { signal: controller.signal, cache: "no-store" });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) throw new Error(data.message || "Could not load this leaderboard.");
        setActivityRankings(data.rankings);
        setActivityMeta(data.item);
        setActivityRewards(data.rewards || []);
      } catch (error) {
        if (!controller.signal.aborted) setActivityError(isReadableError(error) ? error.message : "Could not load this leaderboard.");
      } finally {
        if (!controller.signal.aborted) setLoadingActivity(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [selectedActivityId, visibility]);

  function openProfile(student: PodiumStudent, anchor: HTMLButtonElement) {
    if (student.isAnonymized) return;
    setProfile(current => current?.anchor === anchor ? null : { studentId: student.studentId, anchor });
  }

  async function saveVisibility(nextVisibility: LeaderboardVisibility) {
    try {
      setTogglingPrivacy(true);
      const res = await fetch("/api/gamification/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: nextVisibility }),
      });
      if (!res.ok) throw new Error('Could not save leaderboard visibility.');
      setVisibility(nextVisibility);
      setProfile(null);
      router.refresh();
      toast.success('Leaderboard visibility saved.');
    } catch {
      toast.error('Could not save leaderboard visibility. Try again.');
    } finally {
      setTogglingPrivacy(false);
    }
  }

  // Filter rankings based on search
  const displayedRankings = useMemo(() => {
    return rankings.filter((item) => {
      if (!searchQuery.trim()) return true;
      const query = searchQuery.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(query) ||
        item.department.toLowerCase().includes(query)
      );
    }).map(student => withOwnVisibility(student, visibility));
  }, [rankings, searchQuery, visibility]);

  const top3 = useMemo(() => {
    return displayedRankings.filter(student => student.rank <= 3);
  }, [displayedRankings]);

  const restRankings = useMemo(() => {
    return displayedRankings.filter(student => student.rank > 3);
  }, [displayedRankings]);

  const selfRecord = useMemo(() => {
    return rankings.find((r) => r.isSelf);
  }, [rankings]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-theme pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-primary-theme sm:text-3xl">
            Leaderboard
          </h1>
          <p className="mt-1 text-sm/6 text-secondary-theme">
            See who's leading across the institute and your courses.
          </p>
        </div>

        {visibility && (
          <div className="grid w-full gap-1.5 sm:w-auto">
            <label htmlFor="leaderboard-visibility" className="text-sm font-semibold text-primary-theme">Leaderboard visibility</label>
            <select
              id="leaderboard-visibility"
              value={visibility}
              onChange={event => void saveVisibility(event.target.value as LeaderboardVisibility)}
              disabled={togglingPrivacy}
              aria-describedby="leaderboard-visibility-help"
              className="min-h-11 rounded-xl border border-theme bg-surface px-3 text-sm text-primary-theme disabled:opacity-60"
            >
              <option value="name">Name only</option>
              <option value="photo">Name and photo</option>
              <option value="anonymous">Anonymous</option>
            </select>
            <p id="leaderboard-visibility-help" className="text-xs text-secondary-theme">
              {visibility === 'photo' ? 'Uses your profile photo. A square headshot fits best.' : 'Anonymous hides your name and photo from others.'}
            </p>
          </div>
        )}
      </header>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => { setActiveTab("global"); setSelectedActivityId(null); }}
            className={`flex-1 sm:flex-initial min-h-10 sm:min-h-0 px-4 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-bold transition-all cursor-pointer ${
              activeTab === "global"
                ? "bg-white dark:bg-[#1E2235] text-slate-900 dark:text-[#F0F2F8] shadow-xs"
                : "text-slate-500 dark:text-[#8B92A5] hover:text-slate-900 dark:hover:text-[#F0F2F8]"
            }`}
          >
            <span className="flex items-center justify-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              EXP
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("course")}
            className={`flex-1 sm:flex-initial min-h-10 sm:min-h-0 px-4 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-bold transition-all cursor-pointer ${
              activeTab === "course"
                ? "bg-white dark:bg-[#1E2235] text-slate-900 dark:text-[#F0F2F8] shadow-xs"
                : "text-slate-500 dark:text-[#8B92A5] hover:text-slate-900 dark:hover:text-[#F0F2F8]"
            }`}
          >
            <span className="flex items-center justify-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-blue-500" />
              Course
            </span>
          </button>
        </div>

        {/* Course Select (if course tab) */}
        {activeTab === "course" && enrolledCourses.length > 0 && (
          <select
            value={selectedCourseId}
            onChange={(e) => { setSelectedCourseId(e.target.value); setSelectedActivityId(null); setSearchQuery(""); }}
            aria-label="Class"
            className="w-full min-h-11 sm:min-h-0 cursor-pointer rounded-2xl border border-theme bg-surface px-3 py-2 text-[15px] sm:text-xs font-semibold sm:font-bold text-primary-theme sm:w-56"
          >
            {enrolledCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.title}
              </option>
            ))}
          </select>
        )}

        {/* Search */}
        {(activeTab === "global" || selectedActivityId) && <div className="relative w-full sm:w-60">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search students..."
            className={`w-full min-h-11 sm:min-h-0 pl-9 pr-3 py-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141721] text-[15px] sm:text-xs text-slate-900 dark:text-[#F0F2F8] placeholder:text-slate-400 outline-none transition-colors ${
              isIte ? "focus:border-blue-600" : "focus:border-[#F97316]"
            }`}
          />
        </div>}
      </div>

      {/* Your Rank Floating Snapshot Card (if logged in user has rank) */}
      {activeTab === "global" && selfRecord && (
        <div className={`p-4 rounded-3xl border flex flex-row items-center justify-between gap-4 ${
          isIte
            ? "border-blue-500/30 bg-blue-500/5 dark:bg-blue-950/20"
            : "border-orange-500/30 bg-orange-500/5 dark:bg-orange-950/20"
        }`}>
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center w-10 h-10 rounded-2xl text-white font-black text-sm ${
              isIte ? "bg-blue-600" : "bg-[#F97316]"
            }`}>
              #{selfRecord.rank}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-slate-900 dark:text-[#F0F2F8]">
                  Your Ranking
                </span>
                <LevelBadge exp={selfRecord.exp} size="sm" />
              </div>
              <p className="text-xs text-slate-500 dark:text-[#8B92A5]">
                {selfRecord.streak}-day streak • {selfRecord.badgeCount} badges earned
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <span className="text-xs text-slate-500 dark:text-[#8B92A5] block whitespace-nowrap">Total Points</span>
            <span className={`text-base font-black tabular-nums whitespace-nowrap ${
              isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"
            }`}>
              <CountUpNumber value={selfRecord.exp} /> EXP
            </span>
          </div>
        </div>
      )}


      {/* Global Tab Content */}
      {activeTab === "global" && (
        <>
          {/* Top 3 Podium */}
          {top3.length > 0 && (
            <LeaderboardPodium top3={top3} onSelectStudent={openProfile} profileOpen={profile !== null} />
          )}

          {/* Ranks 4–50 Table */}
          {(restRankings.length > 0 || displayedRankings.length === 0) && <div className="overflow-hidden rounded-xl border border-theme bg-surface">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-white/5 flex items-center justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8B92A5]">
                Rankings
              </h2>
              <span className="text-xs text-slate-400 dark:text-[#555C72] tabular-nums">
                {displayedRankings.length} <span className="sm:hidden">students</span><span className="hidden sm:inline">Students Listed</span>
              </span>
            </div>

            {displayedRankings.length === 0 ? (
              <div className="p-12 text-center">
                <Trophy className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-xs text-slate-500 dark:text-[#8B92A5]">
                  No students found matching your search.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {restRankings.map((student) => {
                  return (
                    <div
                      key={student.studentId}
                      className={`flex items-center justify-between gap-2 px-3 py-3.5 sm:px-6 ${student.isSelf ? "bg-canvas font-bold" : ""}`}
                    >
                      {/* Left: Rank + Avatar + Name + Level Badge */}
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 sm:w-6 shrink-0 text-center text-xs font-black tabular-nums text-slate-400 dark:text-[#555C72]">
                          #{student.rank}
                        </span>

                        <UserAvatar
                          name={student.name}
                          avatarUrl={student.avatarUrl}
                          size="sm"
                          color={theme.colors.primary}
                          onClick={student.isAnonymized ? undefined : event => openProfile(student, event.currentTarget)}
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[15px] sm:text-xs font-semibold sm:font-bold text-slate-900 dark:text-[#F0F2F8] truncate">
                              {student.name}
                            </span>
                            {student.isSelf && (
                              <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold ${
                                isIte
                                  ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                                  : "bg-orange-500/15 text-orange-600 dark:text-orange-400"
                              }`}>
                                You
                              </span>
                            )}
                            <LevelBadge exp={student.exp} size="sm" />
                          </div>
                          <span className="text-xs sm:text-[10px] text-slate-400 dark:text-[#555C72]">
                            {student.department}
                          </span>
                        </div>
                      </div>

                      {/* Right: Streak + Badges + EXP */}
                      <div className="flex items-center gap-4 text-right">
                        <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500 dark:text-[#8B92A5]">
                          <span className="flex items-center gap-1">
                            <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                            {student.streak}d
                          </span>
                          <span className="flex items-center gap-1">
                            <Trophy className="w-3.5 h-3.5 text-amber-500" />
                            {student.badgeCount}
                          </span>
                        </div>

                        <div className={`shrink-0 whitespace-nowrap text-sm sm:text-xs font-bold sm:font-black tabular-nums sm:min-w-[70px] ${
                          isIte ? "text-blue-600 dark:text-blue-400" : "text-[#F97316]"
                        }`}>
                          <CountUpNumber value={student.exp} duration={800} /> EXP
                        </div>
                      </div>
                    </div>

                  );
                })}
              </div>
            )}
          </div>}
        </>
      )}

      {/* Course Tab Content */}
      {activeTab === "course" && (
        <div className="space-y-6">
          {!selectedActivityId ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredActivities.length === 0 ? (
                <div className="col-span-2 text-center p-12 text-slate-500 dark:text-[#8B92A5] border border-dashed border-slate-200 dark:border-white/10 rounded-3xl">
                  No leaderboard activities available for this course yet.
                </div>
              ) : (
                filteredActivities.map(activity => (
                  <button
                    key={activity.id}
                    onClick={() => { setLoadingActivity(true); setSelectedActivityId(activity.id); }}
                    className={`cursor-pointer text-left p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#141721] transition-colors shadow-xs ${
                      isIte ? "hover:border-blue-600/50" : "hover:border-[#F97316]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-[#555C72] tracking-wider">
                        {activity.type.replace('_', ' ')}
                      </span>
                      {activity.maxPoints && (
                        <span className="text-[10px] tabular-nums text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                          {activity.maxPoints} pts
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold sm:font-bold text-slate-900 dark:text-[#F0F2F8] text-base sm:text-sm leading-snug mb-2 line-clamp-2 sm:line-clamp-none">
                      {activity.title}
                    </h3>
                    {activity.leaderboardRewards && activity.leaderboardRewards.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {activity.leaderboardRewards.map((r, i) => (
                          <span key={i} className="text-[10px] px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold border border-amber-500/20">
                            Top {r.placement}: {r.rewardLabel ? (r.bonusExp > 0 ? `${r.rewardLabel} (+${r.bonusExp} EXP)` : r.rewardLabel) : `+${r.bonusExp} EXP`}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className={`flex items-center gap-1.5 text-xs font-bold ${
                      isIte ? "text-blue-600 dark:text-blue-400" : "text-orange-500"
                    }`}>
                      <Trophy className="w-3.5 h-3.5" />
                      View Rankings
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <button
                onClick={() => {
                  setSelectedActivityId(null);
                  setActivityRankings([]);
                  setActivityMeta(null);
                  setActivityRewards([]);
                  setSearchQuery("");
                }}
                className="min-h-11 sm:min-h-0 text-sm sm:text-xs font-semibold sm:font-bold text-slate-500 dark:text-[#8B92A5] hover:text-slate-900 dark:hover:text-[#F0F2F8] flex items-center gap-1.5 cursor-pointer"
              >
                ← Back to Activities
              </button>
              
              {loadingActivity ? (
                <div className="p-12 text-center text-xs text-slate-500">Loading rankings...</div>
              ) : activityError ? (
                <p role="alert" className="p-6 text-sm text-red-600">{activityError}</p>
              ) : (
                <div className="rounded-3xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] overflow-hidden shadow-xs">
                  <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base sm:text-sm font-bold sm:font-black leading-snug text-slate-900 dark:text-[#F0F2F8] line-clamp-2 sm:line-clamp-none">
                        {activityMeta?.title}
                      </h2>
                      <p className="text-xs sm:text-[10px] text-slate-500 dark:text-[#8B92A5]">
                        {activityMeta?.course.code} • {activityRankings.length} ranked students {activityMeta?.maxPoints != null ? `• Out of ${activityMeta.maxPoints} points` : ''}
                      </p>
                    </div>
                    {activityRewards.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {activityRewards.map(r => (
                          <div key={r.placement} className="text-[10px] px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1.5 border border-amber-500/20">
                            <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                            <span>Top {r.placement}:</span>
                            <span>{r.rewardLabel ? (r.bonusExp > 0 ? `${r.rewardLabel} (+${r.bonusExp} EXP)` : r.rewardLabel) : `+${r.bonusExp} EXP`}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-white/5">
                    {activityRankings.length === 0 ? (
                      <div className="p-12 text-center text-xs text-slate-500">No released scores yet. Scores appear here after the instructor grades and returns the work or releases the quiz results.</div>
                    ) : (
                      displayedActivityRankings.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500">No students match your search.</p>
                      ) : displayedActivityRankings.map(student => (
                        <div
                          key={student.studentId}
                          className={`flex items-center justify-between gap-2 px-3 py-3.5 sm:px-6 ${student.isSelf ? "bg-canvas font-bold" : ""}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 sm:w-6 shrink-0 text-center text-xs font-black tabular-nums text-slate-400 dark:text-[#555C72]">
                              #{student.rank}
                            </span>
                            <UserAvatar
                              name={student.name}
                              avatarUrl={student.avatarUrl}
                              size="sm"
                              color={theme.colors.primary}
                              onClick={student.isAnonymized ? undefined : event => openProfile(student, event.currentTarget)}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[15px] sm:text-xs font-semibold sm:font-bold text-slate-900 dark:text-[#F0F2F8] truncate">{student.name}</span>
                                {student.isSelf && (
                                  <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold ${
                                    isIte ? "bg-blue-500/15 text-blue-600 dark:text-blue-400" : "bg-orange-500/15 text-orange-600"
                                  }`}>
                                    You
                                  </span>
                                )}

                                {(() => {
                                  const matchingReward = activityRewards
                                    .filter(r => student.rank <= r.placement)
                                    .sort((a, b) => a.placement - b.placement)[0];
                                  if (!matchingReward) return null;
                                  return (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/20">
                                      🏆 {matchingReward.rewardLabel || `+${matchingReward.bonusExp} EXP`}
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-right">
                            {student.score !== null && (
                              <div className="whitespace-nowrap text-sm sm:text-xs font-bold tabular-nums text-slate-600 dark:text-[#8B92A5]">
                                {student.score} {activityMeta?.maxPoints != null ? `/ ${activityMeta.maxPoints}` : 'pts'}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {profile && (
        <UserMiniCard
          key={profile.studentId}
          userId={profile.studentId}
          instituteCode={instituteCode}
          fromLeaderboard
          anchorElement={profile.anchor}
          onClose={() => setProfile(null)}
          theme={theme}
        />
      )}
    </div>
  );
}

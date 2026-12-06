import { requireLegacyActor } from '@/lib/super-user-v1/legacy-entry-guard';
import { redirect } from "next/navigation";
import Link from "next/link";
import { getInstituteTheme } from "@/lib/get-institute-theme";
import { db } from "@/lib/db";
import { databaseTables } from "@/lib/admin-database";
import {
  Users,
  GraduationCap,
  Library,
  FileText,
  ShieldCheck,
  HardDrive,
  Sparkles,
  ArrowRight,
  UserCheck,
  Layers,
  LifeBuoy,
  BarChart3,
  SlidersHorizontal,
} from "lucide-react";
import { TypingBanner } from "@/components/motion/TypingBanner";
import { StatPill } from "@/components/dashboard/StatPill";
import { getDashboardGreeting } from "@/lib/dashboard-greeting";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{
    institute: string;
  }>;
};

export default async function AdminDashboardPage({ params }: PageProps) {
  const user = await requireLegacyActor("apps/web/src/app/(dashboard)/[institute]/admin/page.tsx", await params);

  const { institute } = await params;

  if (user.role.toUpperCase() !== "ADMIN") {
    redirect(`/${institute}`);
  }

  const theme = getInstituteTheme(institute);

  const instituteRecord = user.institute;
  if (instituteRecord.code.toLowerCase() !== institute.toLowerCase()) {
    redirect(`/login?institute=${institute}`);
  }

  // Fetch KPI statistics
  const [totalStudents, totalInstructors, totalCourses, pendingEnrollments] = await Promise.all([
    db.user.count({
      where: {
        instituteId: instituteRecord.id,
        role: "STUDENT",
      },
    }),
    db.user.count({
      where: {
        instituteId: instituteRecord.id,
        role: { in: ["PROFESSOR", "TEACHER", "INSTRUCTOR"] },
      },
    }),
    db.course.count({
      where: {
        instituteId: instituteRecord.id,
        isArchived: false,
      },
    }),
    db.enrollment.count({
      where: {
        course: { instituteId: instituteRecord.id },
        status: "PENDING",
      },
    }),
  ]);

  const quickActions = [
    {
      title: "Course Management",
      description: "Create, assign instructors, and manage course offerings",
      href: `/${institute}/admin/courses`,
      icon: Library,
      color: "#3B82F6",
      count: `${totalCourses} Courses`,
    },
    {
      title: "Account Management",
      description: "Directory of students, instructors, and bulk user imports",
      href: `/${institute}/accounts`,
      icon: Users,
      color: "#10B981",
      count: `${totalStudents + totalInstructors} Accounts`,
    },
    ...(institute === 'ics' ? [{
      title: 'Faculty & Program Heads',
      description: 'Assign BSIT and BSCpE faculty and Program Heads',
      href: '/ics/admin/faculty', icon: Users, color: '#8B5CF6', count: 'ICS Programs',
    }] : []),
    {
      title: "Reports & Analytics",
      description: "Generate, review, and export administrative reports as PDF or CSV",
      href: `/${institute}/reports`,
      icon: BarChart3,
      color: "#0EA5E9",
      count: "7 Reports",
    },
    {
      title: "Audit Logs",
      description: "Trace system operations, logins, and security events",
      href: `/${institute}/logs`,
      icon: FileText,
      color: "#F59E0B",
      count: "System Activity",
    },
    {
      title: "Security Tools",
      description: "Review sessions, locked accounts, and security events",
      href: `/${institute}/security`,
      icon: ShieldCheck,
      color: "#EF4444",
      count: "Account Security",
    },
    {
      title: "Database Management",
      description: "Categorized schema explorer, live row inspection, and backups",
      href: `/${institute}/admin/database`,
      icon: HardDrive,
      color: "#EC4899",
      count: `${Object.keys(databaseTables).length} Tables`,
    },
    {
      title: "System Settings",
      description: "Review and apply institute configuration with a change preview",
      href: `/${institute}/admin/settings`,
      icon: SlidersHorizontal,
      color: "#64748B",
      count: "Configuration",
    },
    {
      title: "Support Tickets",
      description: "Review reported problems and reply to support requests",
      href: `/${institute}/admin/support-tickets`,
      icon: LifeBuoy,
      color: "#EF4444",
      count: "Support Queue",
    },
  ];

  const typingSessionKey = `cdm_typed_${user.id.slice(0, 8)}`;

  return (
    <div className="space-y-8 max-w-7xl mx-auto page-enter">
      {/* ─── 1. Anti-Slop Administrator Hero Banner ─── */}
      <div
        className="hero-noise relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-6 sm:p-8 shadow-xs transition-colors"
        style={{
          borderLeft: `4px solid ${theme.colors.primary}`,
          background: `radial-gradient(ellipse at 25% 45%, ${theme.colors.primary}15 0%, transparent 70%), var(--bg-surface, #FFFFFF)`,
        }}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
              style={{
                backgroundColor: `${theme.colors.primary}1A`,
                color: theme.colors.primary,
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{instituteRecord.name} • Administrator Console</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-[#F0F2F8]">
              <TypingBanner
                text={getDashboardGreeting(user.name, new Date(), user.id)}
                cursorColor={theme.colors.primary}
                keepCursor={false}
                speed={28}
                sessionKey={typingSessionKey}
              />
            </h1>
            <p className="text-sm font-medium text-slate-500 dark:text-[#8B92A5] leading-relaxed">
              Centralized governance and management hub for all academic entities, courses, and security controls.
            </p>
          </div>

          {/* Admin StatPills row (no ExpRing) */}
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            <StatPill
              icon={GraduationCap}
              label={`${totalStudents} Students`}
              color={theme.colors.primary}
            />
            <StatPill
              icon={Users}
              label={`${totalInstructors} Faculty`}
              color="#10B981"
            />
            <StatPill
              icon={Library}
              label={`${totalCourses} Courses`}
              color="#8B5CF6"
            />
            <StatPill
              icon={UserCheck}
              label={`${pendingEnrollments} Requests`}
              color={pendingEnrollments > 0 ? "#F59E0B" : "#64748B"}
            />
          </div>
        </div>
      </div>

      {/* ─── 2. KPI Metrics Grid ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Students */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs flex items-center justify-between transition-all hover:shadow-md">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              Active Students
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-[#F1F5F9] mt-1 font-mono tabular-nums">
              {totalStudents}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <GraduationCap className="h-6 w-6" />
          </div>
        </div>

        {/* Total Instructors */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs flex items-center justify-between transition-all hover:shadow-md">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              Instructors
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-[#F1F5F9] mt-1 font-mono tabular-nums">
              {totalInstructors}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Users className="h-6 w-6" />
          </div>
        </div>

        {/* Active Courses */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs flex items-center justify-between transition-all hover:shadow-md">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              Active Courses
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-[#F1F5F9] mt-1 font-mono tabular-nums">
              {totalCourses}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Library className="h-6 w-6" />
          </div>
        </div>

        {/* Pending Requests */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs flex items-center justify-between transition-all hover:shadow-md">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              Pending Requests
            </p>
            <p className="text-2xl font-black text-amber-500 mt-1 font-mono tabular-nums">
              {pendingEnrollments}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-500">
            <UserCheck className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* ─── 3. Quick Administrative Actions Grid ─── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5">
          <div
            className="p-2 rounded-xl"
            style={{
              backgroundColor: `${theme.colors.primary}1A`,
              color: theme.colors.primary,
            }}
          >
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-[#F1F5F9]">
              Administrative Modules
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Manage courses, user credentials, security controls, and infrastructure
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickActions.map((action, idx) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#141721] p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md hover:border-slate-300 dark:hover:border-white/15 active:scale-[0.98]"
                style={{
                  animation: `staggerFadeIn 0.2s ease-out both`,
                  animationDelay: `${idx * 40}ms`,
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className="p-3 rounded-2xl"
                      style={{
                        backgroundColor: `${action.color}18`,
                        color: action.color,
                      }}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-[#94A3B8]">
                      {action.count}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-[#F1F5F9] transition-colors">
                      {action.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 line-clamp-2">
                      {action.description}
                    </p>
                  </div>
                </div>

                <div
                  className="mt-5 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs font-semibold"
                  style={{ color: theme.colors.primary }}
                >
                  <span>Access Module</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

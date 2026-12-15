"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { Calendar, ChevronRight } from "lucide-react";
import type { CalendarEvent } from "@/lib/lms-types";
import type { ClassSchedule } from "@/lib/student-calendar";
import type { InstituteTheme } from "@/lib/theme";
import {
  canShowIteParticipationDrawer,
  formatCalendarMonthSubtitle,
  reduceActiveHangingBoard,
  type IteHangingBoardId,
} from "@/lib/ite-participation-drawer";
import StudentCalendar from "@/components/calendar/StudentCalendar";
import IteHangingBoard from "@/components/institute/ite/IteHangingBoard";
import IteParticipationDrawer from "@/components/institute/ite/IteParticipationDrawer";

interface IteDashboardRibbonsProps {
  theme: InstituteTheme;
  instituteCode: string;
  userRole?: string;
  userId: string;
  today: string;
  calendar: { events: CalendarEvent[]; schedules: ClassSchedule[] };
}

/**
 * Coordinates the ITE student dashboard hanging ribbons (Participation + Calendar)
 * so only one board is open at a time, switching slides both cleanly without a flash.
 */
export default function IteDashboardRibbons({
  theme,
  instituteCode,
  userRole = "STUDENT",
  userId,
  today,
  calendar,
}: IteDashboardRibbonsProps) {
  const isAllowed = canShowIteParticipationDrawer(instituteCode, userRole);
  const [activeBoard, setActiveBoard] = useState<IteHangingBoardId | null>(null);

  const toggleBoard = useCallback((id: IteHangingBoardId) => {
    setActiveBoard((curr) => reduceActiveHangingBoard(curr, { type: "toggle", id }));
  }, []);

  const closeBoard = useCallback((id: IteHangingBoardId) => {
    setActiveBoard((curr) => reduceActiveHangingBoard(curr, { type: "close", id }));
  }, []);

  if (!isAllowed) {
    return null;
  }

  const calendarSubtitle = formatCalendarMonthSubtitle(today);

  return (
    <>
      {/* Slot 0 (rightmost): Participation Tracker */}
      <IteParticipationDrawer
        theme={theme}
        instituteCode={instituteCode}
        userRole={userRole}
        isOpen={activeBoard === "participation"}
        onToggle={() => toggleBoard("participation")}
        onClose={() => closeBoard("participation")}
        suppressFocusReturn={activeBoard !== null}
      />

      {/* Slot 1 (to the left of Participation): Student Calendar */}
      <IteHangingBoard
        boardId="ite-calendar-board"
        ribbonId="ite-calendar-board-tab"
        title="Calendar"
        subtitle={calendarSubtitle}
        icon={<Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />}
        openLabel="Open calendar"
        closeLabel="Close calendar"
        theme={theme}
        slotIndex={1}
        boardWidthCapPx={420}
        maxHeightCapPx={600}
        maxHeightVhRatio={0.78}
        isOpen={activeBoard === "calendar"}
        onToggle={() => toggleBoard("calendar")}
        onClose={() => closeBoard("calendar")}
        suppressFocusReturn={activeBoard !== null}
      >
        <div id="calendar" className="min-w-0">
          <Link
            href={`/${instituteCode}/tasks`}
            className="mb-3 inline-flex min-h-9 items-center text-sm font-semibold text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 transition-colors"
          >
            Open full calendar <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
          <StudentCalendar
            {...calendar}
            compact
            userId={userId}
            instituteCode={instituteCode}
            theme={theme}
            today={today}
          />
        </div>
      </IteHangingBoard>
    </>
  );
}

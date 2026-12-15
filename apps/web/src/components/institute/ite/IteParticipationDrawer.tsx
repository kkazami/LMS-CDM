"use client";

import { useState, useEffect, useCallback } from "react";
import { Activity } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import {
  canShowIteParticipationDrawer,
  countAtRiskParticipationCourses,
} from "@/lib/ite-participation-drawer";
import {
  StudentParticipationContent,
  type CourseParticipation,
} from "@/components/institute/ite/StudentParticipationCard";
import IteHangingBoard from "@/components/institute/ite/IteHangingBoard";

interface IteParticipationDrawerProps {
  theme: InstituteTheme;
  instituteCode: string;
  userRole?: string;
  /** Optional controlled open state when coordinated with sibling hanging boards. */
  isOpen?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
  suppressFocusReturn?: boolean;
}

export default function IteParticipationDrawer({
  theme,
  instituteCode,
  userRole = "STUDENT",
  isOpen: controlledOpen,
  onToggle: controlledToggle,
  onClose: controlledClose,
  suppressFocusReturn = false,
}: IteParticipationDrawerProps) {
  const isAllowed = canShowIteParticipationDrawer(instituteCode, userRole);

  const [internalOpen, setInternalOpen] = useState(false);
  const [courses, setCourses] = useState<CourseParticipation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const handleToggle = useCallback(() => {
    if (controlledToggle) {
      controlledToggle();
    } else {
      setInternalOpen((prev) => !prev);
    }
  }, [controlledToggle]);

  const handleClose = useCallback(() => {
    if (controlledClose) {
      controlledClose();
    } else {
      setInternalOpen(false);
    }
  }, [controlledClose]);

  // Single fetch shared between ribbon badge and slide-down board content
  useEffect(() => {
    if (!isAllowed) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch("/api/ite/students/my-participation", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (!cancelled) {
          setCourses(data.courses ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load participation data.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAllowed]);

  if (!isAllowed) {
    return null;
  }

  const atRiskCount = countAtRiskParticipationCourses(courses);
  const openLabel =
    atRiskCount > 0
      ? `Open participation tracker (${atRiskCount} ${atRiskCount === 1 ? "course needs" : "courses need"} attention)`
      : "Open participation tracker";
  const subtitle =
    atRiskCount > 0
      ? `${atRiskCount} ${atRiskCount === 1 ? "course needs" : "courses need"} attention`
      : null;

  return (
    <IteHangingBoard
      boardId="ite-participation-drawer"
      ribbonId="ite-participation-drawer-tab"
      title="My Participation"
      subtitle={subtitle}
      icon={<Activity className="h-4 w-4 shrink-0" aria-hidden="true" />}
      openLabel={openLabel}
      closeLabel="Close participation tracker"
      badgeCount={atRiskCount}
      badgeReady={!loading}
      theme={theme}
      slotIndex={0}
      boardWidthCapPx={400}
      maxHeightCapPx={560}
      maxHeightVhRatio={0.7}
      isOpen={isOpen}
      onToggle={handleToggle}
      onClose={handleClose}
      suppressFocusReturn={suppressFocusReturn}
      contentKey={`${loading ? "1" : "0"}-${courses.length}`}
    >
      <StudentParticipationContent
        theme={theme}
        instituteCode={instituteCode}
        courses={courses}
        loading={loading}
        error={error}
        emptyMessage="No course participation data yet."
      />
    </IteHangingBoard>
  );
}

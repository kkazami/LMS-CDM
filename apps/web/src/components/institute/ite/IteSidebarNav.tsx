"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  applyActiveSectionAutoOpen,
  buildIteSidebarStorageKey,
  findActiveIteSidebarSectionId,
  groupIteSidebarLinks,
  readIteSidebarCollapsed,
  writeIteSidebarCollapsed,
  type IteSidebarCollapsedMap,
  type IteSidebarLinkLike,
} from "@/lib/ite-sidebar";
import styles from "./IteSidebarNav.module.css";

const COLLAPSE_DURATION_MS = 200;

interface IteSidebarSectionBlockProps<T extends IteSidebarLinkLike> {
  sectionId: string;
  title: string;
  items: T[];
  isSectionCollapsed: boolean;
  onToggle: (sectionId: string) => void;
  renderLink: (item: T) => ReactNode;
}

function IteSidebarSectionBlock<T extends IteSidebarLinkLike>({
  sectionId,
  title,
  items,
  isSectionCollapsed,
  onToggle,
  renderLink,
}: IteSidebarSectionBlockProps<T>) {
  const panelId = `ite-sidebar-section-${sectionId}`;
  // Manage inert cleanly: remove BEFORE expand starts, apply AFTER collapse finishes so rapid clicks never stick.
  const [isInert, setIsInert] = useState(isSectionCollapsed);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!isSectionCollapsed) {
      setIsInert(false);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) {
      setIsInert(true);
      return;
    }

    timerRef.current = window.setTimeout(() => {
      setIsInert(true);
      timerRef.current = null;
    }, COLLAPSE_DURATION_MS);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isSectionCollapsed]);

  return (
    <div className={styles.section} role="group" aria-label={title}>
      <button
        type="button"
        className={styles.sectionHeader}
        aria-expanded={!isSectionCollapsed}
        aria-controls={panelId}
        onClick={() => onToggle(sectionId)}
      >
        <span>{title}</span>
        <ChevronDown
          aria-hidden="true"
          className={`${styles.chevron} ${isSectionCollapsed ? styles.chevronCollapsed : ""}`}
        />
      </button>

      <div
        id={panelId}
        className={`${styles.panel} ${isSectionCollapsed ? styles.panelCollapsed : ""}`}
        inert={isInert}
        aria-hidden={isInert ? true : undefined}
      >
        <div className={styles.panelInner}>
          <div className={styles.itemsList}>{items.map(renderLink)}</div>
        </div>
      </div>
    </div>
  );
}

export interface IteSidebarNavProps<T extends IteSidebarLinkLike> {
  links: T[];
  programToolLinks: T[];
  userRole: string;
  sessionInstituteCode: string;
  instituteCode: string;
  userId?: string;
  pathname: string;
  activeHref?: string;
  isSidebarCollapsed: boolean;
  renderLink: (item: T) => ReactNode;
}

export default function IteSidebarNav<T extends IteSidebarLinkLike>({
  links,
  programToolLinks,
  userRole,
  sessionInstituteCode,
  instituteCode,
  userId,
  pathname,
  activeHref,
  isSidebarCollapsed,
  renderLink,
}: IteSidebarNavProps<T>) {
  const { dashboard, sections } = useMemo(
    () => groupIteSidebarLinks(links, programToolLinks, userRole),
    [links, programToolLinks, userRole]
  );

  const activeSectionId = useMemo(
    () => findActiveIteSidebarSectionId(sections, activeHref, pathname, instituteCode),
    [sections, activeHref, pathname, instituteCode]
  );

  const storageKey = useMemo(
    () => buildIteSidebarStorageKey(userId, sessionInstituteCode),
    [userId, sessionInstituteCode]
  );

  // Default: all sections expanded on SSR and first render (no hydration mismatch).
  const [collapsedMap, setCollapsedMap] = useState<IteSidebarCollapsedMap>({});
  const hydratedRef = useRef(false);

  // Hydrate persisted state from localStorage in an effect, then auto-open the active section if needed.
  useEffect(() => {
    const stored = readIteSidebarCollapsed(storageKey);
    const next = applyActiveSectionAutoOpen(stored, activeSectionId);
    setCollapsedMap(next);
    hydratedRef.current = true;
    // Only re-hydrate when the user/institute storage key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Auto-open the section containing the active route whenever navigation enters a new section.
  useEffect(() => {
    if (!hydratedRef.current || !activeSectionId) return;
    setCollapsedMap((prev) => {
      const next = applyActiveSectionAutoOpen(prev, activeSectionId);
      if (next !== prev) {
        writeIteSidebarCollapsed(storageKey, next);
      }
      return next;
    });
  }, [activeSectionId, storageKey]);

  const handleToggleSection = (sectionId: string) => {
    setCollapsedMap((prev) => {
      const next: IteSidebarCollapsedMap = {
        ...prev,
        [sectionId]: !prev[sectionId],
      };
      writeIteSidebarCollapsed(storageKey, next);
      return next;
    });
  };

  return (
    <nav aria-label="LMS navigation" className={styles.nav}>
      {/* Dashboard sits alone at the very top with no section heading */}
      {dashboard && renderLink(dashboard)}

      {isSidebarCollapsed
        ? sections.map((section) => (
            <div
              key={section.id}
              role="group"
              aria-label={section.title}
              className={styles.sectionCollapsedSidebar}
            >
              {section.items.map(renderLink)}
            </div>
          ))
        : sections.map((section) => (
            <IteSidebarSectionBlock
              key={section.id}
              sectionId={section.id}
              title={section.title}
              items={section.items}
              isSectionCollapsed={Boolean(collapsedMap[section.id])}
              onToggle={handleToggleSection}
              renderLink={renderLink}
            />
          ))}
    </nav>
  );
}

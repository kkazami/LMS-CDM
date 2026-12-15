/**
 * Pure helpers for the ITE collapsible grouped sidebar.
 *
 * IMPORTANT: Always gate using the logged-in session user's own institute
 * (`session.user.institute.code`), never the URL route segment.
 */

export interface IteSidebarLinkLike {
  label: string;
  href: string;
  section?: string;
  key?: string;
}

export interface IteSidebarSection<T extends IteSidebarLinkLike> {
  id: string;
  title: string;
  items: T[];
}

export interface GroupedIteSidebar<T extends IteSidebarLinkLike> {
  dashboard: T | null;
  sections: IteSidebarSection<T>[];
}

export type IteSidebarCollapsedMap = Record<string, boolean>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Only ITE session users receive the ITE collapsible grouped sidebar.
 * ICS, IBE, and all other institutes keep their existing sidebar path unchanged.
 */
export function shouldUseIteGroupedSidebar(
  sessionInstituteCode: string | null | undefined
): boolean {
  if (!sessionInstituteCode) return false;
  return sessionInstituteCode.trim().toLowerCase() === "ite";
}

interface SectionSpec {
  id: string;
  title: string;
  match: (item: IteSidebarLinkLike) => boolean;
}

function getHrefSuffix(href: string): string {
  // Strip leading `/{institute}` segment, e.g. `/ite/courses/archived` -> `/courses/archived`
  const cleaned = href.replace(/^\/[^/]+/, "");
  return cleaned || "/";
}

const STUDENT_SECTIONS: SectionSpec[] = [
  {
    id: "learning",
    title: "Learning",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return (
        item.key === "my-courses" ||
        s === "/courses" ||
        s === "/learning-materials" ||
        s === "/lecture-videos" ||
        s === "/meetings" ||
        s === "/practicum"
      );
    },
  },
  {
    id: "study-progress",
    title: "Study & progress",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return s === "/tasks" || s === "/flashcards" || s === "/grades";
    },
  },
  {
    id: "campus",
    title: "Campus",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return s === "/announcements" || s === "/leaderboards";
    },
  },
];

const STUDENT_LEARNING_ORDER = [
  "/courses",
  "/learning-materials",
  "/lecture-videos",
  "/meetings",
  "/practicum",
];
const STUDENT_STUDY_ORDER = ["/tasks", "/flashcards", "/grades"];
const STUDENT_CAMPUS_ORDER = ["/announcements", "/leaderboards"];

const PROFESSOR_SECTIONS: SectionSpec[] = [
  {
    id: "teaching",
    title: "Teaching",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return (
        item.key === "my-courses" ||
        s === "/courses" ||
        s === "/gradebooks" ||
        s === "/courses/archived" ||
        s === "/meetings" ||
        s === "/lecture-videos" ||
        s === "/practicum"
      );
    },
  },
  {
    id: "insights-planning",
    title: "Insights & planning",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return s === "/tasks" || s === "/analytics";
    },
  },
  {
    id: "campus",
    title: "Campus",
    match: (item) => getHrefSuffix(item.href) === "/manage-leaderboard",
  },
];

const PROFESSOR_TEACHING_ORDER = [
  "/courses",
  "/gradebooks",
  "/courses/archived",
  "/meetings",
  "/lecture-videos",
  "/practicum",
];
const PROFESSOR_INSIGHTS_ORDER = ["/tasks", "/analytics"];

const ADMIN_SECTIONS: SectionSpec[] = [
  {
    id: "management",
    title: "Management",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return s === "/admin/courses" || s === "/accounts";
    },
  },
  {
    id: "insights",
    title: "Insights",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return s === "/reports" || s === "/logs";
    },
  },
  {
    id: "system",
    title: "System",
    match: (item) => {
      const s = getHrefSuffix(item.href);
      return (
        s === "/security" ||
        s === "/admin/database" ||
        s === "/admin/settings" ||
        s === "/admin/support-tickets"
      );
    },
  },
];

const ADMIN_MANAGEMENT_ORDER = ["/admin/courses", "/accounts"];
const ADMIN_INSIGHTS_ORDER = ["/reports", "/logs"];
const ADMIN_SYSTEM_ORDER = [
  "/security",
  "/admin/database",
  "/admin/settings",
  "/admin/support-tickets",
];

const SECTION_ITEM_ORDERS: Record<string, string[]> = {
  learning: STUDENT_LEARNING_ORDER,
  "study-progress": STUDENT_STUDY_ORDER,
  campus: STUDENT_CAMPUS_ORDER,
  teaching: PROFESSOR_TEACHING_ORDER,
  "insights-planning": PROFESSOR_INSIGHTS_ORDER,
  management: ADMIN_MANAGEMENT_ORDER,
  insights: ADMIN_INSIGHTS_ORDER,
  system: ADMIN_SYSTEM_ORDER,
};

function sortSectionItems<T extends IteSidebarLinkLike>(
  sectionId: string,
  items: T[]
): T[] {
  const order = SECTION_ITEM_ORDERS[sectionId];
  if (!order) return items;
  return [...items].sort((a, b) => {
    const ia = order.indexOf(getHrefSuffix(a.href));
    const ib = order.indexOf(getHrefSuffix(b.href));
    const ra = ia === -1 ? Number.MAX_SAFE_INTEGER : ia;
    const rb = ib === -1 ? Number.MAX_SAFE_INTEGER : ib;
    return ra - rb;
  });
}

function isDashboardLink(item: IteSidebarLinkLike): boolean {
  const s = getHrefSuffix(item.href);
  return (
    item.label.toLowerCase() === "dashboard" ||
    s === "/students" ||
    s === "/teachers" ||
    s === "/admin"
  );
}

/**
 * Groups ITE sidebar links into collapsible sections for STUDENT, TEACHER/PROFESSOR, or ADMIN.
 * - Places `Dashboard` ungrouped at the top.
 * - Guarantees every link in `links` and `programToolLinks` appears exactly once (none dropped, none duplicated).
 * - Hides the `Program tools` section completely when `programToolLinks` is empty.
 */
export function groupIteSidebarLinks<T extends IteSidebarLinkLike>(
  links: T[],
  programToolLinks: T[],
  userRole: string
): GroupedIteSidebar<T> {
  const role = userRole.trim().toUpperCase();
  const specs =
    role === "PROFESSOR" || role === "TEACHER"
      ? PROFESSOR_SECTIONS
      : role === "ADMIN"
        ? ADMIN_SECTIONS
        : STUDENT_SECTIONS;

  let dashboard: T | null = null;
  const buckets = new Map<string, T[]>(specs.map((spec) => [spec.id, []]));
  const unmatched: T[] = [];
  const seenHrefs = new Set<string>();

  for (const item of links) {
    if (seenHrefs.has(item.href)) continue;
    seenHrefs.add(item.href);

    if (!dashboard && isDashboardLink(item)) {
      dashboard = item;
      continue;
    }

    const matchedSpec = specs.find((spec) => spec.match(item));
    if (matchedSpec) {
      buckets.get(matchedSpec.id)!.push(item);
    } else {
      unmatched.push(item);
    }
  }

  // Never drop an unexpected real item: place any unmatched link in the last section
  if (unmatched.length > 0) {
    const fallbackId = specs[specs.length - 1].id;
    buckets.get(fallbackId)!.push(...unmatched);
  }

  const sections: IteSidebarSection<T>[] = [];
  for (const spec of specs) {
    const rawItems = buckets.get(spec.id) ?? [];
    if (rawItems.length === 0) continue;
    sections.push({
      id: spec.id,
      title: spec.title,
      items: sortSectionItems(spec.id, rawItems),
    });
  }

  // Program tools section (students only; hidden completely when empty)
  const uniqueProgramTools: T[] = [];
  for (const tool of programToolLinks) {
    if (seenHrefs.has(tool.href)) continue;
    seenHrefs.add(tool.href);
    uniqueProgramTools.push(tool);
  }
  if (uniqueProgramTools.length > 0) {
    sections.push({
      id: "program-tools",
      title: "Program tools",
      items: uniqueProgramTools,
    });
  }

  return { dashboard, sections };
}

/**
 * Finds the section id that contains the currently active route so it can auto-open on navigation.
 * Also recognizes student sub-routes under `My Courses` (e.g. `/${instituteCode}/assignments`).
 */
export function findActiveIteSidebarSectionId<T extends IteSidebarLinkLike>(
  sections: IteSidebarSection<T>[],
  activeHref: string | undefined,
  pathname: string,
  instituteCode: string
): string | null {
  if (activeHref) {
    const direct = sections.find((sec) =>
      sec.items.some((item) => item.href === activeHref)
    );
    if (direct) return direct.id;
  }

  const normalizedPath = pathname.toLowerCase();
  const code = instituteCode.trim().toLowerCase();
  const isTodoRoute =
    normalizedPath === `/${code}/assignments` ||
    normalizedPath.startsWith(`/${code}/assignments/`);

  if (isTodoRoute) {
    const coursesSection = sections.find((sec) =>
      sec.items.some(
        (item) =>
          item.key === "my-courses" || getHrefSuffix(item.href) === "/courses"
      )
    );
    if (coursesSection) return coursesSection.id;
  }

  return null;
}

export function buildIteSidebarStorageKey(
  userId: string | null | undefined,
  sessionInstituteCode: string | null | undefined
): string {
  const inst = (sessionInstituteCode || "ite").trim().toLowerCase();
  const uid = (userId || "anon").trim();
  return `ite-sidebar-sections:${inst}:${uid}`;
}

export function readIteSidebarCollapsed(
  storageKey: string,
  storage?: StorageLike | null
): IteSidebarCollapsedMap {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!target) return {};
    const raw = target.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: IteSidebarCollapsedMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "boolean") {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function writeIteSidebarCollapsed(
  storageKey: string,
  collapsedMap: IteSidebarCollapsedMap,
  storage?: StorageLike | null
): boolean {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!target) return false;
    target.setItem(storageKey, JSON.stringify(collapsedMap));
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensures the section containing the active route is expanded when navigating into it.
 */
export function applyActiveSectionAutoOpen(
  collapsedMap: IteSidebarCollapsedMap,
  activeSectionId: string | null
): IteSidebarCollapsedMap {
  if (!activeSectionId || !collapsedMap[activeSectionId]) {
    return collapsedMap;
  }
  return {
    ...collapsedMap,
    [activeSectionId]: false,
  };
}

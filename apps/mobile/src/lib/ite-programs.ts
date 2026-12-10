import { isIteUser } from './ite-eligibility';

export const ITE_STUDENT_PROGRAM_CODES = [
  'BECEd',
  'BEEd',
  'BTLEd ICT',
  'BSEd SCIENCE',
] as const;

export type IteStudentProgramCode = (typeof ITE_STUDENT_PROGRAM_CODES)[number];

export type IteProgramFeatureIcon =
  | 'Music'
  | 'BookOpen'
  | 'Cpu'
  | 'FlaskConical'
  | 'FileText';

export type IteMenuIconName =
  | IteProgramFeatureIcon
  | 'Archive'
  | 'Award'
  | 'BarChart2'
  | 'CheckSquare'
  | 'ClipboardList'
  | 'FileCheck'
  | 'Film'
  | 'FolderDown'
  | 'GraduationCap'
  | 'Layers'
  | 'NotebookPen'
  | 'Table'
  | 'Trophy'
  | 'Video';

export interface IteUniqueProgramFeature {
  id: string;
  programCode: IteStudentProgramCode;
  title: string;
  description: string;
  /** Subpath passed to `IteMoreMenu.handleOpenWeb`, which prepends `${baseUrl}/ite`. */
  webSubPath: string;
  /** Canonical institute-prefixed web route path. */
  webPath: string;
  /** Native Expo Router path when implemented natively in the mobile app. */
  nativeRoute?: string;
  icon: IteProgramFeatureIcon;
}

export interface IteProgramToolEntry {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  webSubPath: string;
  webPath: string;
  nativeRoute?: string;
  icon: IteProgramFeatureIcon;
}

export interface IteMoreMenuItem {
  id: string;
  icon: IteMenuIconName;
  title: string;
  subtitle?: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  route?: string;
  webSubPath?: string;
}

export interface IteMoreMenuSection {
  title: string;
  items: IteMoreMenuItem[];
  isWebSection?: boolean;
}

export interface IteProgramUserLike {
  role?: string | null;
  department?: string | null;
  institute?: { code?: string | null } | null;
}

function normalizeProgramString(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, ' ');
}

/**
 * Mirrors `isBtledIctProgram` from `apps/web/src/lib/ict-lab/rules.ts`.
 */
function isBtledIctProgram(raw: string | null | undefined): boolean {
  const n = normalizeProgramString(raw);
  if (!n) return false;
  if (
    n === 'BTLED ICT' ||
    n === 'BTLED-ICT' ||
    n === 'BTLED' ||
    n === 'BTLED MAJOR IN ICT' ||
    n.startsWith('BTLED ICT ') ||
    n.startsWith('BTLED ')
  ) {
    return true;
  }
  if (
    n.includes('TECHNOLOGY AND LIVELIHOOD EDUCATION') &&
    (n.includes('ICT') || n.includes('INFORMATION AND COMMUNICATION'))
  ) {
    return true;
  }
  return false;
}

/**
 * Mirrors `isBecedProgram` from `apps/web/src/lib/ict-lab/rules.ts`.
 */
function isBecedProgram(raw: string | null | undefined): boolean {
  const n = normalizeProgramString(raw);
  if (!n) return false;
  return (
    n === 'BECED' ||
    n.startsWith('BECED ') ||
    n.includes('EARLY CHILDHOOD EDUCATION')
  );
}

/**
 * Mirrors `isBeedProgram` from `apps/web/src/lib/ict-lab/rules.ts`.
 */
function isBeedProgram(raw: string | null | undefined): boolean {
  const n = normalizeProgramString(raw);
  if (!n) return false;
  return (
    n === 'BEED' ||
    n.startsWith('BEED ') ||
    n.includes('ELEMENTARY EDUCATION')
  );
}

/**
 * Mirrors `isBsedScienceProgram` from `apps/web/src/lib/ict-lab/rules.ts`.
 */
function isBsedScienceProgram(raw: string | null | undefined): boolean {
  const n = normalizeProgramString(raw);
  if (!n) return false;
  return (
    n === 'BSED SCIENCE' ||
    n === 'BSED SCI' ||
    n === 'BSED MAJOR IN SCIENCE' ||
    n.startsWith('BSED SCIENCE ') ||
    n.startsWith('BSED SCI ') ||
    (n.includes('SECONDARY EDUCATION') && n.includes('SCIENCE'))
  );
}

/**
 * Classifies a raw `user.department` value into one of the 4 eligible ITE student
 * degree program codes. Returns `null` for `GENERAL EDUCATION`, empty, or unknown values.
 */
export function classifyIteStudentProgramCode(
  raw: string | null | undefined
): IteStudentProgramCode | null {
  if (isBtledIctProgram(raw)) return 'BTLEd ICT';
  if (isBecedProgram(raw)) return 'BECEd';
  if (isBeedProgram(raw)) return 'BEEd';
  if (isBsedScienceProgram(raw)) return 'BSEd SCIENCE';
  return null;
}

/**
 * Authoritative 1-to-1 unique feature map for the 4 ITE student programs,
 * matching `apps/web/src/lib/ite-programs/features.ts`.
 */
export const ITE_UNIQUE_PROGRAM_FEATURES: Readonly<
  Record<IteStudentProgramCode, IteUniqueProgramFeature>
> = {
  BECEd: {
    id: 'nursery-songs-youtube-categories',
    programCode: 'BECEd',
    title: 'Nursery Song & Educational Media Library',
    description:
      'Curated early childhood songs, action rhymes, and classroom video categories for young learners.',
    webSubPath: '/nursery-library',
    webPath: '/ite/nursery-library',
    nativeRoute: '/student/nursery-library',
    icon: 'Music',
  },
  BEEd: {
    id: 'matatag-curriculum-guide',
    programCode: 'BEEd',
    title: 'MATATAG Curriculum Reference Hub',
    description:
      'Elementary generalist learning competencies, standards, and teaching references under the MATATAG curriculum.',
    webSubPath: '/matatag',
    webPath: '/ite/matatag',
    nativeRoute: '/student/matatag',
    icon: 'BookOpen',
  },
  'BTLEd ICT': {
    id: 'ict-lab',
    programCode: 'BTLEd ICT',
    title: 'ICT Lab',
    description: 'Code Playground, Hardware Explorer, LAN Cable Guide',
    webSubPath: '/ict-lab',
    webPath: '/ite/ict-lab',
    nativeRoute: '/student/ict-lab',
    icon: 'Cpu',
  },
  'BSEd SCIENCE': {
    id: 'interactive-educational-charts',
    programCode: 'BSEd SCIENCE',
    title: 'Interactive Visual Learning Kit',
    description:
      'Interactive 2D anatomical models, biological systems, and physical processes for BSEd Science pre-service educators.',
    webSubPath: '/visual-kit',
    webPath: '/ite/visual-kit',
    nativeRoute: '/student/visual-kit',
    icon: 'FlaskConical',
  },
};

/**
 * Shared Lesson Plan Builder tool available on web to students in all 4 eligible
 * ITE degree programs (`apps/web/src/lib/ite-programs/features.ts`).
 */
export const ITE_LESSON_PLAN_BUILDER_TOOL: Readonly<IteProgramToolEntry> = {
  id: 'lesson-plan-builder',
  title: 'Lesson Plan Builder',
  subtitle: 'DepEd ILAW, 4A\u2019s, 5E\u2019s & 6E\u2019s',
  description:
    'Interactive lesson planner with DepEd ILAW, 4A\u2019s, 5E\u2019s, and 6E\u2019s frameworks.',
  webSubPath: '/lesson-plans',
  webPath: '/ite/lesson-plans',
  nativeRoute: '/student/lesson-plans',
  icon: 'FileText',
};

/**
 * Resolves the single unique ITE program feature for the given user.
 *
 * Strictly returns `null` for:
 * - non-ITE users (ICS, IBE, unknown, missing institute)
 * - teachers / professors / admins (and whenever `menuRole !== 'STUDENT'`)
 * - `GENERAL EDUCATION`, null, empty, or unknown `user.department`
 */
export function getIteUniqueProgramFeatureForUser(
  user: IteProgramUserLike | null | undefined,
  menuRole?: 'STUDENT' | 'TEACHER'
): IteUniqueProgramFeature | null {
  if (!user) return null;
  if (!isIteUser({ institute: { code: user.institute?.code ?? undefined } })) {
    return null;
  }
  if (menuRole && menuRole !== 'STUDENT') return null;

  const userRole = (user.role ?? '').trim().toUpperCase();
  if (userRole && userRole !== 'STUDENT') return null;
  if (!menuRole && !userRole) return null;

  const programCode = classifyIteStudentProgramCode(user.department);
  if (!programCode) return null;
  return ITE_UNIQUE_PROGRAM_FEATURES[programCode];
}

/**
 * Returns the program-scoped web tools for an eligible ITE student:
 * their program's 1 unique tool plus the shared Lesson Plan Builder.
 * Returns `[]` for non-ITE users, teachers, GENERAL EDUCATION, or unresolved programs.
 */
export function getIteProgramToolsForUser(
  user: IteProgramUserLike | null | undefined,
  menuRole?: 'STUDENT' | 'TEACHER'
): IteProgramToolEntry[] {
  const uniqueFeature = getIteUniqueProgramFeatureForUser(user, menuRole);
  if (!uniqueFeature) return [];
  return [
    {
      id: uniqueFeature.id,
      title: uniqueFeature.title,
      subtitle: uniqueFeature.programCode,
      description: uniqueFeature.description,
      webSubPath: uniqueFeature.webSubPath,
      webPath: uniqueFeature.webPath,
      nativeRoute: uniqueFeature.nativeRoute,
      icon: uniqueFeature.icon,
    },
    ITE_LESSON_PLAN_BUILDER_TOOL,
  ];
}

/**
 * Builds the final web URL the same way `IteMoreMenu.handleOpenWeb` does:
 * `${baseUrl}/${instituteCode}${subPath}`.
 */
export function buildIteWebUrl(
  baseUrl: string,
  subPath: string,
  instituteCode?: string | null
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const code = (instituteCode?.trim() || 'ite').toLowerCase();
  const normalizedSubPath = subPath.startsWith('/') ? subPath : `/${subPath}`;
  return `${normalizedBase}/${code}${normalizedSubPath}`;
}

function matchesExpectedRole(
  user: IteProgramUserLike | null | undefined,
  menuRole: 'STUDENT' | 'TEACHER'
): boolean {
  const rawRole = (user?.role ?? '').trim().toUpperCase();
  if (!rawRole) return true;
  if (menuRole === 'STUDENT') return rawRole === 'STUDENT';
  return rawRole === 'TEACHER' || rawRole === 'PROFESSOR';
}

/**
 * Returns the exact titled sections rendered by `IteMoreMenu` for the given user and role.
 * Strictly returns `[]` for non-ITE users (ICS, IBE, missing institute) or role mismatches.
 */
export function getIteMoreMenuSections(
  user: IteProgramUserLike | null | undefined,
  menuRole: 'STUDENT' | 'TEACHER'
): IteMoreMenuSection[] {
  if (!user || !isIteUser({ institute: { code: user.institute?.code ?? undefined } })) {
    return [];
  }
  if (!matchesExpectedRole(user, menuRole)) {
    return [];
  }

  if (menuRole === 'TEACHER') {
    return [
      {
        title: 'Classes',
        items: [
          {
            id: 'teacher-meetings',
            icon: 'Video',
            title: 'Class Meetings',
            accessibilityLabel: 'Class Meetings',
            route: '/teacher/meetings',
          },
          {
            id: 'teacher-lecture-videos',
            icon: 'Film',
            title: 'Lecture Videos',
            accessibilityLabel: 'Lecture Videos',
            route: '/teacher/lecture-videos',
          },
          {
            id: 'teacher-syllabus',
            icon: 'FolderDown',
            title: 'Syllabus & Materials',
            accessibilityLabel: 'Syllabus & Materials',
            route: '/teacher/(tabs)/courses',
          },
          {
            id: 'teacher-grading-queue',
            icon: 'FileCheck',
            title: 'Grading Queue',
            accessibilityLabel: 'Grading Queue',
            route: '/teacher/(tabs)/courses',
          },
          {
            id: 'teacher-gradebooks',
            icon: 'Table',
            title: 'Gradebooks',
            accessibilityLabel: 'Gradebooks',
            route: '/teacher/gradebooks',
          },
          {
            id: 'teacher-tasks',
            icon: 'CheckSquare',
            title: 'Tasks & Calendar',
            accessibilityLabel: 'Tasks & Calendar',
            route: '/teacher/tasks',
          },
        ],
      },
      {
        title: 'Teaching tools',
        items: [
          {
            id: 'teacher-analytics',
            icon: 'BarChart2',
            title: 'Student Analytics',
            accessibilityLabel: 'Student Analytics',
            route: '/teacher/(tabs)/analytics',
          },
          {
            id: 'teacher-notes',
            icon: 'NotebookPen',
            title: 'My Notes',
            accessibilityLabel: 'My Notes',
            route: '/teacher/notes',
          },
        ],
      },
      {
        title: 'More on the web',
        isWebSection: true,
        items: [
          {
            id: 'teacher-form-builder-web',
            icon: 'FileText',
            title: 'Quiz & Form Builder',
            accessibilityLabel: 'Quiz & Form Builder on web',
            webSubPath: '/assignments',
          },
          {
            id: 'teacher-season-exp-web',
            icon: 'Trophy',
            title: 'Season EXP Manager',
            accessibilityLabel: 'Leaderboard Season Manager on web',
            webSubPath: '/manage-leaderboard',
          },
          {
            id: 'teacher-archived-classes-web',
            icon: 'Archive',
            title: 'Archived Classes',
            accessibilityLabel: 'Archived Classes on web',
            webSubPath: '/courses/archived',
          },
        ],
      },
    ];
  }

  const programTools = getIteProgramToolsForUser(user, 'STUDENT');

  return [
    {
      title: 'Classes',
      items: [
        {
          id: 'student-learning-materials',
          icon: 'BookOpen',
          title: 'Learning Materials',
          accessibilityLabel: 'Learning Materials',
          route: '/student/learning-materials',
        },
        {
          id: 'student-grades',
          icon: 'GraduationCap',
          title: 'Grades',
          accessibilityLabel: 'Grades',
          route: '/student/(tabs)/grades',
        },
        {
          id: 'student-assignments',
          icon: 'ClipboardList',
          title: 'Assignments & Quizzes',
          accessibilityLabel: 'Assignments and Quizzes',
          route: '/student/assignments',
        },
        {
          id: 'student-tasks',
          icon: 'CheckSquare',
          title: 'Tasks & Calendar',
          accessibilityLabel: 'Tasks & Calendar',
          route: '/student/tasks',
        },
        {
          id: 'student-meetings',
          icon: 'Video',
          title: 'Class Meetings',
          accessibilityLabel: 'Class Meetings',
          route: '/student/meetings',
        },
        {
          id: 'student-lecture-videos',
          icon: 'Film',
          title: 'Lecture Videos',
          accessibilityLabel: 'Lecture Videos',
          route: '/student/lecture-videos',
        },
      ],
    },
    {
      title: 'Study tools',
      items: [
        {
          id: 'student-notes',
          icon: 'NotebookPen',
          title: 'My Notes',
          accessibilityLabel: 'My Notes',
          route: '/student/notes',
        },
        {
          id: 'student-flashcards',
          icon: 'Layers',
          title: 'Flashcards',
          accessibilityLabel: 'Flashcards',
          route: '/student/flashcards',
        },
        {
          id: 'student-leaderboards',
          icon: 'Trophy',
          title: 'Leaderboards',
          accessibilityLabel: 'Leaderboards',
          route: '/student/leaderboard',
        },
        {
          id: 'student-achievements',
          icon: 'Award',
          title: 'Badges & Rewards',
          accessibilityLabel: 'Badges and Rewards',
          route: '/student/achievements',
        },
      ],
    },
    ...(programTools.length > 0
      ? [
          {
            title: 'Program tools',
            items: programTools.map((tool) =>
              tool.nativeRoute
                ? {
                    id: tool.id,
                    icon: tool.icon,
                    title: tool.title,
                    subtitle: tool.subtitle,
                    accessibilityLabel: tool.title,
                    accessibilityHint: tool.description,
                    route: tool.nativeRoute,
                  }
                : {
                    id: tool.id,
                    icon: tool.icon,
                    title: tool.title,
                    subtitle: tool.subtitle,
                    accessibilityLabel: `${tool.title} on web`,
                    accessibilityHint: tool.description,
                    webSubPath: tool.webSubPath,
                  }
            ),
          },
        ]
      : []),
    {
      title: 'More on the web',
      isWebSection: true,
      items: [],
    },
  ];
}

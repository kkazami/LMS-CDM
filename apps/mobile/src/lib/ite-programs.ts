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
  | 'FlaskConical';

export interface IteUniqueProgramFeature {
  id: string;
  programCode: IteStudentProgramCode;
  title: string;
  description: string;
  /** Subpath passed to `IteMoreMenu.handleOpenWeb`, which prepends `${baseUrl}/ite`. */
  webSubPath: string;
  /** Canonical institute-prefixed web route path. */
  webPath: string;
  icon: IteProgramFeatureIcon;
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
    icon: 'BookOpen',
  },
  'BTLEd ICT': {
    id: 'ict-lab',
    programCode: 'BTLEd ICT',
    title: 'ICT Lab',
    description: 'Code Playground, Hardware Explorer, LAN Cable Guide',
    webSubPath: '/ict-lab',
    webPath: '/ite/ict-lab',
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
    icon: 'FlaskConical',
  },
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

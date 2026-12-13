import {
  classifyIteStudentProgramCode,
  getIteUniqueProgramFeatureForUser,
  type IteProgramUserLike,
  type IteStudentProgramCode,
} from './ite-programs';

export type IteProgramToolRequirement = 'ALL_ITE_PROGRAMS' | IteStudentProgramCode;

export interface IteProgramToolAccessResult {
  allowed: boolean;
  programCode: IteStudentProgramCode | null;
}

/**
 * Pure route guard for native ITE Program Tool screens.
 *
 * Uses the exact same eligibility rules as `getIteProgramToolsForUser`:
 * - Must be an authenticated ITE user (`institute.code === 'ite'`)
 * - Must have role `STUDENT`
 * - Must resolve to one of the 4 eligible ITE degree programs
 *   (`BECEd`, `BEEd`, `BTLEd ICT`, `BSEd SCIENCE`)
 * - If `requiredProgram` is a specific program code, the user's program must match it.
 */
export function evaluateIteProgramToolAccess(
  user: IteProgramUserLike | null | undefined,
  requiredProgram: IteProgramToolRequirement
): IteProgramToolAccessResult {
  const uniqueFeature = getIteUniqueProgramFeatureForUser(user, 'STUDENT');
  if (!uniqueFeature) {
    return { allowed: false, programCode: null };
  }

  const programCode = classifyIteStudentProgramCode(user?.department);
  if (!programCode) {
    return { allowed: false, programCode: null };
  }

  if (requiredProgram !== 'ALL_ITE_PROGRAMS' && programCode !== requiredProgram) {
    return { allowed: false, programCode };
  }

  return { allowed: true, programCode };
}

export function canAccessIteProgramTool(
  user: IteProgramUserLike | null | undefined,
  requiredProgram: IteProgramToolRequirement
): boolean {
  return evaluateIteProgramToolAccess(user, requiredProgram).allowed;
}

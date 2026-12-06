/**
 * Mirrors apps/web/src/lib/grading/periods.ts (calculatePeriodGrades) so the mobile
 * gradebook shows the same Midterm, Finals and Final grade as the web gradebook.
 */
export type GradingPeriod = 'MIDTERM' | 'FINALS';
export type ItemPeriod = GradingPeriod | 'UNASSIGNED';
export type CategoryAllocation = { category: string; weightPercentage: number };
export type PeriodPolicy = { midtermWeightPercentage: number; finalsWeightPercentage: number; categoryWeights: Partial<Record<GradingPeriod, CategoryAllocation[]>> };
export type PeriodResult = { percentage: number | null; graded: number; total: number; reason: string | null };
type GradableItem = { id: string; type: string; maxPoints: number | null; gradingPeriod?: ItemPeriod };

export const defaultPeriodPolicy: PeriodPolicy = { midtermWeightPercentage: 40, finalsWeightPercentage: 60, categoryWeights: {} };
const near = (a: number, b: number) => Math.abs(a - b) < 0.000001;

export function resolveItemPeriod(type: string, explicit?: string | null): ItemPeriod {
  if (explicit === 'MIDTERM' || explicit === 'FINALS' || explicit === 'UNASSIGNED') return explicit;
  return type === 'MIDTERM_EXAM' ? 'MIDTERM' : type === 'FINAL_EXAM' ? 'FINALS' : 'UNASSIGNED';
}

function validPolicy(policy: PeriodPolicy) {
  const pct = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;
  if (!pct(policy.midtermWeightPercentage) || !pct(policy.finalsWeightPercentage)) return false;
  if (!near(policy.midtermWeightPercentage + policy.finalsWeightPercentage, 100)) return false;
  return (['MIDTERM', 'FINALS'] as const).every(period => {
    const rows = policy.categoryWeights?.[period];
    return !rows?.length || (rows.every(row => pct(row.weightPercentage)) && near(rows.reduce((sum, row) => sum + row.weightPercentage, 0), 100));
  });
}

export function calculatePeriodGrades(items: GradableItem[], score: (itemId: string) => number | null | undefined, policy: PeriodPolicy, legacyWeights: CategoryAllocation[] = []) {
  const periods = {} as Record<GradingPeriod, PeriodResult>;
  for (const period of ['MIDTERM', 'FINALS'] as const) {
    const relevant = items.filter(item => (item.gradingPeriod ?? resolveItemPeriod(item.type)) === period);
    const graded = relevant.filter(item => { const value = score(item.id); return typeof value === 'number' && Number.isFinite(value) && value >= 0 && item.maxPoints != null && value <= item.maxPoints; }).length;
    const result: PeriodResult = { percentage: null, graded, total: relevant.length, reason: null };
    if (!relevant.length) result.reason = 'No classwork in this period.';
    else if (graded !== relevant.length) result.reason = `${relevant.length - graded} of ${relevant.length} still ungraded`;
    else if (relevant.some(item => !item.maxPoints || item.maxPoints <= 0)) result.reason = 'An item has no maximum score.';
    else {
      const weights = policy.categoryWeights?.[period] ?? legacyWeights;
      if (!weights.length) {
        result.percentage = relevant.reduce((sum, item) => sum + score(item.id)!, 0) / relevant.reduce((sum, item) => sum + item.maxPoints!, 0) * 100;
      } else if (!near(weights.reduce((sum, row) => sum + row.weightPercentage, 0), 100) || relevant.some(item => !weights.some(row => row.category === item.type))) {
        result.reason = 'Category weights need updating on the web.';
      } else {
        let earned = 0, applicable = 0;
        for (const weight of weights) {
          const category = relevant.filter(item => item.type === weight.category);
          if (!category.length || weight.weightPercentage === 0) continue;
          earned += category.reduce((sum, item) => sum + score(item.id)!, 0) / category.reduce((sum, item) => sum + item.maxPoints!, 0) * weight.weightPercentage;
          applicable += weight.weightPercentage;
        }
        if (applicable) result.percentage = earned / applicable * 100;
        else result.reason = 'Category weights need updating on the web.';
      }
    }
    periods[period] = result;
  }
  const unassigned = items.filter(item => (item.gradingPeriod ?? resolveItemPeriod(item.type)) === 'UNASSIGNED').length;
  const midterm = periods.MIDTERM.percentage, finals = periods.FINALS.percentage;
  const finalGrade = !unassigned && validPolicy(policy) && (policy.midtermWeightPercentage === 0 || midterm != null) && (policy.finalsWeightPercentage === 0 || finals != null)
    ? (midterm ?? 0) * policy.midtermWeightPercentage / 100 + (finals ?? 0) * policy.finalsWeightPercentage / 100 : null;
  return { ...periods, finalGrade, unassigned };
}

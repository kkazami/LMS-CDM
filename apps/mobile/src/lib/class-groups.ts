import type { Course } from '@lms/types';

export const yearLevelLabel = (year: number) => `${year}${year === 1 ? 'st' : year === 2 ? 'nd' : year === 3 ? 'rd' : 'th'} year`;

/** "BSIT · 3rd year", "BSCPE", "2nd year" or '' when the class has neither. */
export function classCategory(course: Pick<Course, 'programCode' | 'yearLevel'>) {
  return [course.programCode, course.yearLevel ? yearLevelLabel(course.yearLevel) : null].filter(Boolean).join(' · ');
}

export type ClassFilter = { program: string | 'ALL'; year: number | 'ALL' };

/** Programs and year levels present in a class list, for filter chips. */
export function classFilterOptions(courses: Pick<Course, 'programCode' | 'yearLevel'>[]) {
  const programs = [...new Set(courses.map(course => course.programCode).filter((code): code is string => !!code))].sort();
  const years = [...new Set(courses.map(course => course.yearLevel).filter((year): year is number => !!year))].sort((a, b) => a - b);
  return { programs, years };
}

export function filterClasses<T extends Pick<Course, 'programCode' | 'yearLevel'>>(courses: T[], filter: ClassFilter) {
  return courses.filter(course => (filter.program === 'ALL' || course.programCode === filter.program)
    && (filter.year === 'ALL' || course.yearLevel === filter.year));
}

/**
 * Groups classes by program and year level ("BSIT · 3rd year"), keeping the
 * saved order inside each group. Classes with neither go last, under "Other classes".
 */
export function groupClasses<T extends Pick<Course, 'programCode' | 'yearLevel'>>(courses: T[]) {
  const groups = new Map<string, { title: string; program: string; year: number; data: T[] }>();
  for (const course of courses) {
    const title = classCategory(course) || 'Other classes';
    const group = groups.get(title) ?? { title, program: course.programCode || '\uffff', year: course.yearLevel || 99, data: [] };
    group.data.push(course);
    groups.set(title, group);
  }
  return [...groups.values()].sort((a, b) => a.program.localeCompare(b.program) || a.year - b.year);
}

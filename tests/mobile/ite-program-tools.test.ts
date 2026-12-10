import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ITE_STUDENT_PROGRAM_CODES,
  getIteMoreMenuSections,
  getIteProgramToolsForUser,
} from '../../apps/mobile/src/lib/ite-programs';
import {
  canAccessIteProgramTool,
  evaluateIteProgramToolAccess,
} from '../../apps/mobile/src/lib/ite-program-guard';
import {
  LESSON_PLAN_FRAMEWORKS,
  getFrameworkById,
} from '../../apps/mobile/src/data/ite-lesson-plans/frameworks';
import {
  MAX_FIELD_LENGTH,
  buildPlanText,
  deserializeDraft,
  generateFilenameSlug,
  isDraftNonEmpty,
  parseLessonFramework,
  serializeDraft,
  validatePlan,
} from '../../apps/mobile/src/data/ite-lesson-plans/rules';

const iteStudent = (department: string | null | undefined) => ({
  role: 'STUDENT',
  department,
  institute: { code: 'ite' },
});

test('route guard allows only matching ITE student programs and rejects all others', () => {
  for (const program of ITE_STUDENT_PROGRAM_CODES) {
    // Shared tool (Lesson Plan Builder) allows all 4 ITE student programs
    const allAccess = evaluateIteProgramToolAccess(iteStudent(program), 'ALL_ITE_PROGRAMS');
    assert.equal(allAccess.allowed, true);
    assert.equal(allAccess.programCode, program);

    // Program-specific tool allows ONLY its own program
    for (const targetProgram of ITE_STUDENT_PROGRAM_CODES) {
      const expected = program === targetProgram;
      assert.equal(
        canAccessIteProgramTool(iteStudent(program), targetProgram),
        expected,
        `Expected ${program} -> ${targetProgram} to be ${expected}`
      );
    }
  }

  // Reject teachers, professors, admins, GENERAL EDUCATION, unknown, ICS, IBE, and null
  const deniedUsers = [
    null,
    undefined,
    { role: 'TEACHER', department: 'BEEd', institute: { code: 'ite' } },
    { role: 'PROFESSOR', department: 'BTLEd ICT', institute: { code: 'ite' } },
    { role: 'ADMIN', department: 'BECEd', institute: { code: 'ite' } },
    { role: 'STUDENT', department: 'GENERAL EDUCATION', institute: { code: 'ite' } },
    { role: 'STUDENT', department: '', institute: { code: 'ite' } },
    { role: 'STUDENT', department: null, institute: { code: 'ite' } },
    { role: 'STUDENT', department: 'Unknown Major', institute: { code: 'ite' } },
    { role: 'STUDENT', department: 'BEEd', institute: { code: 'ics' } },
    { role: 'STUDENT', department: 'BEEd', institute: { code: 'ibe' } },
    { role: 'STUDENT', department: 'BSCS', institute: { code: 'ics' } },
  ];

  for (const u of deniedUsers) {
    assert.equal(canAccessIteProgramTool(u, 'ALL_ITE_PROGRAMS'), false);
    for (const targetProgram of ITE_STUDENT_PROGRAM_CODES) {
      assert.equal(canAccessIteProgramTool(u, targetProgram), false);
    }
  }
});

test('Lesson Plan Builder resolves to native /student/lesson-plans route for all 4 ITE student programs', () => {
  for (const program of ITE_STUDENT_PROGRAM_CODES) {
    const tools = getIteProgramToolsForUser(iteStudent(program), 'STUDENT');
    const lpTool = tools.find((t) => t.id === 'lesson-plan-builder');
    assert.ok(lpTool);
    assert.equal(lpTool.nativeRoute, '/student/lesson-plans');

    const sections = getIteMoreMenuSections(iteStudent(program), 'STUDENT');
    const programSection = sections.find((s) => s.title === 'Program tools');
    assert.ok(programSection);
    const lpItem = programSection.items.find((i) => i.id === 'lesson-plan-builder');
    assert.ok(lpItem);
    assert.equal(lpItem.route, '/student/lesson-plans');
    assert.equal(lpItem.webSubPath, undefined);
  }
});

test('Lesson Plan Builder pure helpers validate fields, serialize drafts, and build export text', () => {
  assert.equal(LESSON_PLAN_FRAMEWORKS.length, 4);
  const ilaw = getFrameworkById('ilaw');
  assert.ok(ilaw);
  assert.equal(parseLessonFramework(' 5ES '), '5es');
  assert.equal(parseLessonFramework('invalid'), null);

  const draft = {
    frameworkId: 'ilaw' as const,
    headers: {
      subject: 'Science',
      gradeLevel: 'Grade 4',
      topic: 'States of Matter',
      learningCompetency: 'Classify materials as solid, liquid, or gas.',
      learningObjectives: 'Identify properties of solids, liquids, and gases.',
      materials: 'Ice cubes, water, balloon',
      date: '2026-12-11',
      preparedBy: 'Juan Dela Cruz',
    },
    stages: {
      intentions: 'Review properties of matter.',
    },
  };

  assert.equal(isDraftNonEmpty(draft), true);
  const validRes = validatePlan(draft);
  assert.equal(validRes.valid, true);

  const oversized = {
    ...draft,
    stages: { intentions: 'x'.repeat(MAX_FIELD_LENGTH + 1) },
  };
  const invalidRes = validatePlan(oversized);
  assert.equal(invalidRes.valid, false);
  assert.ok(invalidRes.errors.stage_intentions);

  const serialized = serializeDraft(draft);
  const restored = deserializeDraft(serialized, 'ilaw');
  assert.deepEqual(restored, draft);
  assert.equal(deserializeDraft(serialized, '4as'), null);

  const text = buildPlanText(ilaw, draft);
  assert.ok(text.includes('# LESSON PLAN: States of Matter'));
  assert.ok(text.includes('ILAW Framework'));
  assert.equal(
    generateFilenameSlug('States of Matter / Lab #1', 'ilaw', 'md'),
    'lesson-plan-ilaw-states-of-matter-lab-1.md'
  );
});

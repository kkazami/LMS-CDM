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
import { getMatatagData } from '../../apps/mobile/src/data/ite-matatag/data';
import {
  filterGuides,
  formatSecondaryGradesNote,
  getGradeOptions,
  isAllowedMirrorUrl,
  isOfficialDepedUrl,
} from '../../apps/mobile/src/data/ite-matatag/rules';
import { getNurseryLibraryData } from '../../apps/mobile/src/data/ite-nursery-library/data';
import {
  addToPlaylist,
  createPlaylist,
  filterItems,
  moveInPlaylist,
} from '../../apps/mobile/src/data/ite-nursery-library/rules';
import { parseYouTubeUrl } from '../../apps/mobile/src/data/ite-nursery-library/youtube';
import { VISUAL_KIT_DIAGRAMS } from '../../apps/mobile/src/data/ite-visual-kit/data';
import {
  deserializeBestScores,
  scoreLabelingAnswers,
  serializeBestScores,
  shufflePartNames,
} from '../../apps/mobile/src/data/ite-visual-kit/rules';
import { getHardwarePartsData, getLanCableData } from '../../apps/mobile/src/data/ite-ict-lab/data';
import {
  buildMobilePlaygroundHtml,
  computeProjectByteSize,
  generateHardwareQuizQuestions,
  parsePlaygroundConsoleMessage,
  simulateCableTester,
} from '../../apps/mobile/src/data/ite-ict-lab/rules';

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

test('BEEd MATATAG Curriculum Reference Hub resolves to native /student/matatag route and filters guides strictly', () => {
  const sections = getIteMoreMenuSections(iteStudent('BEEd'), 'STUDENT');
  const programSection = sections.find((s) => s.title === 'Program tools');
  assert.ok(programSection);
  const matatagItem = programSection.items.find((i) => i.id === 'matatag-curriculum-guide');
  assert.ok(matatagItem);
  assert.equal(matatagItem.route, '/student/matatag');
  assert.equal(matatagItem.webSubPath, undefined);

  // Other programs must NOT see MATATAG
  for (const other of ['BECEd', 'BTLEd ICT', 'BSEd SCIENCE'] as const) {
    const otherTools = getIteProgramToolsForUser(iteStudent(other), 'STUDENT');
    assert.equal(otherTools.some((t) => t.id === 'matatag-curriculum-guide'), false);
  }

  // Pure MATATAG rules verification
  const data = getMatatagData();
  assert.ok(data.documents.length > 0);
  const grades = getGradeOptions(data);
  assert.equal(grades.length, 7); // Kindergarten + Grades 1..6 only
  const mathG4 = filterGuides(data.documents, '4', 'Mathematics', null);
  assert.equal(mathG4.length, 1);
  assert.equal(mathG4[0]?.sourceType, 'official'); // Deduplicates mirror when official exists
  assert.equal(formatSecondaryGradesNote([1, 4, 7]), 'This PDF also covers Grade 7');
  assert.equal(isOfficialDepedUrl('https://www.deped.gov.ph/matatagcurriculumk147/'), true);
  assert.equal(isOfficialDepedUrl('https://evil.deped.gov.ph.example.com/a.pdf'), false);
  assert.equal(
    isAllowedMirrorUrl('https://matatagcurriculum.com/wp-content/uploads/2024/11/MATATAG-Curriculum-Guide-Kindergarten.pdf'),
    true
  );
  assert.equal(isAllowedMirrorUrl('javascript:alert(1)'), false);
});

test('BECEd Nursery Song Library resolves to native /student/nursery-library route and validates YouTube & playlists', () => {
  const sections = getIteMoreMenuSections(iteStudent('BECEd'), 'STUDENT');
  const programSection = sections.find((s) => s.title === 'Program tools');
  assert.ok(programSection);
  const nurseryItem = programSection.items.find((i) => i.id === 'nursery-songs-youtube-categories');
  assert.ok(nurseryItem);
  assert.equal(nurseryItem.route, '/student/nursery-library');
  assert.equal(nurseryItem.webSubPath, undefined);

  // Other programs must NOT see Nursery Library
  for (const other of ['BEEd', 'BTLEd ICT', 'BSEd SCIENCE'] as const) {
    const otherTools = getIteProgramToolsForUser(iteStudent(other), 'STUDENT');
    assert.equal(otherTools.some((t) => t.id === 'nursery-songs-youtube-categories'), false);
  }

  // Pure Nursery rules & YouTube parser verification
  const lib = getNurseryLibraryData();
  assert.equal(lib.categories.length, 8);
  assert.ok(lib.items.length > 0);
  const folk = filterItems(lib.items, { categoryId: 'filipino-folk-songs' }, lib.categories);
  assert.ok(folk.length > 0 && folk.every((i) => i.categoryId === 'filipino-folk-songs'));

  const parsedYt = parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ?t=45');
  assert.ok(parsedYt && parsedYt.kind === 'video');
  assert.equal(parsedYt.videoId, 'dQw4w9WgXcQ');
  assert.equal(parsedYt.startSeconds, 45);
  assert.equal(parseYouTubeUrl('javascript:alert(1)'), null);
  assert.equal(parseYouTubeUrl('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);

  const created = createPlaylist('Morning Circle', []);
  assert.equal(created.ok, true);
  if (created.ok) {
    let pls = [created.playlist];
    pls = addToPlaylist(created.playlist.id, 'bahay-kubo', pls);
    pls = addToPlaylist(created.playlist.id, 'leron-leron-sinta', pls);
    pls = moveInPlaylist(created.playlist.id, 'leron-leron-sinta', 'up', pls);
    assert.deepEqual(pls[0]?.itemIds, ['leron-leron-sinta', 'bahay-kubo']);
  }
});

test('BSEd SCIENCE Visual Learning Kit resolves to native /student/visual-kit route and scores quizzes accurately', () => {
  const sections = getIteMoreMenuSections(iteStudent('BSEd SCIENCE'), 'STUDENT');
  const programSection = sections.find((s) => s.title === 'Program tools');
  assert.ok(programSection);
  const vkItem = programSection.items.find((i) => i.id === 'interactive-educational-charts');
  assert.ok(vkItem);
  assert.equal(vkItem.route, '/student/visual-kit');
  assert.equal(vkItem.webSubPath, undefined);

  // Other programs must NOT see Visual Kit
  for (const other of ['BECEd', 'BEEd', 'BTLEd ICT'] as const) {
    const otherTools = getIteProgramToolsForUser(iteStudent(other), 'STUDENT');
    assert.equal(otherTools.some((t) => t.id === 'interactive-educational-charts'), false);
  }

  // Pure Visual Kit rules verification
  assert.equal(VISUAL_KIT_DIAGRAMS.length, 6);
  const heart = VISUAL_KIT_DIAGRAMS.find((d) => d.id === 'human-heart');
  assert.ok(heart);
  const normalBank = shufflePartNames(heart.parts, { hardMode: false, rng: () => 0.5 });
  assert.equal(normalBank.length, heart.parts.length);
  const hardBank = shufflePartNames(heart.parts, {
    hardMode: true,
    area: heart.area,
    rng: () => 0.5,
  });
  assert.equal(hardBank.length, heart.parts.length + 2);

  const answers: Record<string, string | null> = {};
  for (const p of heart.parts) answers[p.id] = p.name;
  const perfect = scoreLabelingAnswers(answers, heart.parts);
  assert.equal(perfect.score, heart.parts.length);
  assert.equal(perfect.percentage, 100);
  assert.equal(perfect.isComplete, true);

  const raw = serializeBestScores({
    version: 1,
    scores: {
      'human-heart': {
        score: heart.parts.length,
        total: heart.parts.length,
        percentage: 100,
        completedAt: '2026-12-11T00:00:00.000Z',
      },
    },
  });
  assert.equal(deserializeBestScores(raw).scores['human-heart']?.percentage, 100);
});

test('BTLEd ICT Lab resolves to native /student/ict-lab route and runs playground, quiz, and cable tester helpers', () => {
  const sections = getIteMoreMenuSections(iteStudent('BTLEd ICT'), 'STUDENT');
  const programSection = sections.find((s) => s.title === 'Program tools');
  assert.ok(programSection);
  const ictItem = programSection.items.find((i) => i.id === 'ict-lab');
  assert.ok(ictItem);
  assert.equal(ictItem.route, '/student/ict-lab');
  assert.equal(ictItem.webSubPath, undefined);

  // Other programs must NOT see ICT Lab
  for (const other of ['BECEd', 'BEEd', 'BSEd SCIENCE'] as const) {
    const otherTools = getIteProgramToolsForUser(iteStudent(other), 'STUDENT');
    assert.equal(otherTools.some((t) => t.id === 'ict-lab'), false);
  }

  // All 4 programs now resolve ALL Program Tools to native routes (zero browser webSubPath)
  for (const program of ITE_STUDENT_PROGRAM_CODES) {
    const secs = getIteMoreMenuSections(iteStudent(program), 'STUDENT');
    const progSec = secs.find((s) => s.title === 'Program tools');
    assert.ok(progSec);
    assert.equal(progSec.items.length, 2);
    for (const item of progSec.items) {
      assert.ok(item.route?.startsWith('/student/'), `Expected native route for ${item.id}`);
      assert.equal(item.webSubPath, undefined, `Expected no webSubPath for ${item.id}`);
    }
  }

  // Pure ICT Lab helpers verification
  const htmlDoc = buildMobilePlaygroundHtml('<h1>Hi</h1>', 'h1{color:blue}', 'console.log(1)', 1);
  assert.ok(htmlDoc.includes('Content-Security-Policy'));
  assert.ok(computeProjectByteSize('<h1>Hi</h1>', '', '') > 0);
  const parsedMsg = parsePlaygroundConsoleMessage(
    JSON.stringify({ source: 'cdm-ict-playground', level: 'log', args: ['hello', 42], timestamp: 123 })
  );
  assert.deepEqual(parsedMsg, { level: 'log', text: 'hello 42', timestamp: 123 });
  assert.equal(parsePlaygroundConsoleMessage('{"source":"other"}'), null);

  const hw = getHardwarePartsData();
  const qs = generateHardwareQuizQuestions(hw.parts, 'NAME_THE_PART', 10, () => 0.4);
  assert.equal(qs.length, 10);
  assert.ok(qs.every((q) => q.options.length === 4 && q.options.includes(q.partName)));

  const lan = getLanCableData();
  const t568a = lan.standards.find((s) => s.id === 'T568A')!.pins.map((p) => p.wire);
  const t568b = lan.standards.find((s) => s.id === 'T568B')!.pins.map((p) => p.wire);
  assert.equal(
    simulateCableTester({
      endAPins: t568b,
      endBPins: t568b,
      cableTypes: lan.cableTypes,
      faults: lan.faults,
    }).classification,
    'straight-through'
  );
  assert.equal(
    simulateCableTester({
      endAPins: t568a,
      endBPins: t568b,
      cableTypes: lan.cableTypes,
      faults: lan.faults,
    }).classification,
    'crossover'
  );
  assert.equal(
    simulateCableTester({
      endAPins: t568b,
      endBPins: t568b,
      openPins: [3],
      cableTypes: lan.cableTypes,
      faults: lan.faults,
    }).classification,
    'open'
  );
  assert.equal(
    simulateCableTester({
      endAPins: t568b,
      endBPins: t568b,
      shortedPinPair: [4, 5],
      cableTypes: lan.cableTypes,
      faults: lan.faults,
    }).classification,
    'short'
  );
});

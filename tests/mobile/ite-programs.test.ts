import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ITE_LESSON_PLAN_BUILDER_TOOL,
  ITE_STUDENT_PROGRAM_CODES,
  ITE_UNIQUE_PROGRAM_FEATURES,
  buildIteWebUrl,
  classifyIteStudentProgramCode,
  getIteMoreMenuSections,
  getIteProgramToolsForUser,
  getIteUniqueProgramFeatureForUser,
} from '../../apps/mobile/src/lib/ite-programs';

const iteStudent = (department: string | null | undefined) => ({
  role: 'STUDENT',
  department,
  institute: { code: 'ite' },
});

test('each of the 4 ITE student programs maps strictly to its single unique feature and exact web route', () => {
  const baseUrl = 'https://lms.example.edu';
  const expected = [
    {
      program: 'BECEd',
      id: 'nursery-songs-youtube-categories',
      title: 'Nursery Song & Educational Media Library',
      webSubPath: '/nursery-library',
      webPath: '/ite/nursery-library',
      icon: 'Music',
    },
    {
      program: 'BEEd',
      id: 'matatag-curriculum-guide',
      title: 'MATATAG Curriculum Reference Hub',
      webSubPath: '/matatag',
      webPath: '/ite/matatag',
      icon: 'BookOpen',
    },
    {
      program: 'BTLEd ICT',
      id: 'ict-lab',
      title: 'ICT Lab',
      webSubPath: '/ict-lab',
      webPath: '/ite/ict-lab',
      icon: 'Cpu',
    },
    {
      program: 'BSEd SCIENCE',
      id: 'interactive-educational-charts',
      title: 'Interactive Visual Learning Kit',
      webSubPath: '/visual-kit',
      webPath: '/ite/visual-kit',
      icon: 'FlaskConical',
    },
  ] as const;

  assert.equal(ITE_STUDENT_PROGRAM_CODES.length, 4);
  assert.equal(Object.keys(ITE_UNIQUE_PROGRAM_FEATURES).length, 4);

  for (const entry of expected) {
    const feature = getIteUniqueProgramFeatureForUser(iteStudent(entry.program), 'STUDENT');
    assert.ok(feature, `Expected a unique feature for ${entry.program}`);
    assert.equal(feature.programCode, entry.program);
    assert.equal(feature.id, entry.id);
    assert.equal(feature.title, entry.title);
    assert.equal(feature.webSubPath, entry.webSubPath);
    assert.equal(feature.webPath, entry.webPath);
    assert.equal(feature.icon, entry.icon);
    assert.notEqual(feature.id, 'lesson-plan-builder');

    assert.equal(
      buildIteWebUrl(baseUrl, feature.webSubPath, 'ite'),
      `${baseUrl}${entry.webPath}`
    );
    assert.equal(
      buildIteWebUrl(`${baseUrl}/`, feature.webSubPath, 'ITE'),
      `${baseUrl}${entry.webPath}`
    );
  }
});

test('case, spacing, punctuation, and full-name variants resolve identically to web rules', () => {
  const variants: Array<[string, (typeof ITE_STUDENT_PROGRAM_CODES)[number]]> = [
    ['  beced  ', 'BECEd'],
    ['BECEd 3A', 'BECEd'],
    ['Bachelor of Early Childhood Education', 'BECEd'],
    ['beed', 'BEEd'],
    ['BEEd-2B', 'BEEd'],
    ['Bachelor of Elementary Education', 'BEEd'],
    ['btled_ict', 'BTLEd ICT'],
    ['BTLEd-ICT', 'BTLEd ICT'],
    ['  btled   major   in   ict ', 'BTLEd ICT'],
    ['BTLEd', 'BTLEd ICT'],
    ['BTLEd 4A', 'BTLEd ICT'],
    ['Bachelor of Technology and Livelihood Education Major in ICT', 'BTLEd ICT'],
    ['bsed_science', 'BSEd SCIENCE'],
    ['BSED-SCI', 'BSEd SCIENCE'],
    ['BSEd Major in Science', 'BSEd SCIENCE'],
    ['BSEd Science 1A', 'BSEd SCIENCE'],
    ['Bachelor of Secondary Education Major in Science', 'BSEd SCIENCE'],
  ];

  for (const [raw, expectedProgram] of variants) {
    assert.equal(classifyIteStudentProgramCode(raw), expectedProgram, `Variant failed: ${raw}`);
    const feature = getIteUniqueProgramFeatureForUser(iteStudent(raw), 'STUDENT');
    assert.equal(feature?.programCode, expectedProgram, `User resolver failed: ${raw}`);
  }
});

test('null, empty, unknown, and GENERAL EDUCATION values return null', () => {
  const nonEligible = [
    null,
    undefined,
    '',
    '   ',
    'GENERAL EDUCATION',
    'general_education',
    'General-Education',
    'BSCS',
    'BSIT',
    'BSBA HRM',
    'BS Entrep',
    'BSEd English',
    'Unknown Program',
  ];

  for (const raw of nonEligible) {
    assert.equal(classifyIteStudentProgramCode(raw), null, `Expected null for ${String(raw)}`);
    assert.equal(
      getIteUniqueProgramFeatureForUser(iteStudent(raw), 'STUDENT'),
      null,
      `Expected null feature for ${String(raw)}`
    );
  }
});

test('ITE teachers, professors, and admins never receive student program features', () => {
  for (const program of ITE_STUDENT_PROGRAM_CODES) {
    assert.equal(
      getIteUniqueProgramFeatureForUser(
        { role: 'TEACHER', department: program, institute: { code: 'ite' } },
        'TEACHER'
      ),
      null
    );
    assert.equal(
      getIteUniqueProgramFeatureForUser(
        { role: 'PROFESSOR', department: program, institute: { code: 'ite' } },
        'TEACHER'
      ),
      null
    );
    assert.equal(
      getIteUniqueProgramFeatureForUser(
        { role: 'PROFESSOR', department: program, institute: { code: 'ite' } },
        'STUDENT'
      ),
      null
    );
    assert.equal(
      getIteUniqueProgramFeatureForUser(
        { role: 'ADMIN', department: program, institute: { code: 'ite' } },
        'STUDENT'
      ),
      null
    );
    assert.equal(
      getIteUniqueProgramFeatureForUser(iteStudent(program), 'TEACHER'),
      null
    );
  }
});

test('ICS, IBE, and non-ITE users never receive ITE program features', () => {
  for (const instituteCode of ['ics', 'ICS', 'ibe', 'IBE', '', null, undefined]) {
    for (const program of ITE_STUDENT_PROGRAM_CODES) {
      assert.equal(
        getIteUniqueProgramFeatureForUser(
          { role: 'STUDENT', department: program, institute: { code: instituteCode } },
          'STUDENT'
        ),
        null,
        `Expected null for institute=${String(instituteCode)}, department=${program}`
      );
    }
  }
  assert.equal(getIteUniqueProgramFeatureForUser(null, 'STUDENT'), null);
  assert.equal(getIteUniqueProgramFeatureForUser(undefined, 'STUDENT'), null);
});

test('program features are strictly disjoint across the 4 ITE programs', () => {
  const ids = new Set<string>();
  const subPaths = new Set<string>();
  const webPaths = new Set<string>();

  for (const program of ITE_STUDENT_PROGRAM_CODES) {
    const feature = getIteUniqueProgramFeatureForUser(iteStudent(program), 'STUDENT');
    assert.ok(feature);
    assert.ok(!ids.has(feature.id), `Duplicate feature id: ${feature.id}`);
    assert.ok(!subPaths.has(feature.webSubPath), `Duplicate webSubPath: ${feature.webSubPath}`);
    assert.ok(!webPaths.has(feature.webPath), `Duplicate webPath: ${feature.webPath}`);
    ids.add(feature.id);
    subPaths.add(feature.webSubPath);
    webPaths.add(feature.webPath);
  }
});

test('getIteProgramToolsForUser includes Lesson Plan Builder only for the 4 resolved ITE student programs', () => {
  for (const program of ITE_STUDENT_PROGRAM_CODES) {
    const tools = getIteProgramToolsForUser(iteStudent(program), 'STUDENT');
    assert.equal(tools.length, 2);
    assert.equal(tools[0].id, ITE_UNIQUE_PROGRAM_FEATURES[program].id);
    assert.equal(tools[1].id, ITE_LESSON_PLAN_BUILDER_TOOL.id);
    assert.equal(tools[1].webPath, '/ite/lesson-plans');
  }

  for (const invalid of [null, undefined, '', 'GENERAL EDUCATION', 'BSCS']) {
    assert.deepEqual(getIteProgramToolsForUser(iteStudent(invalid), 'STUDENT'), []);
  }
  assert.deepEqual(
    getIteProgramToolsForUser({ role: 'PROFESSOR', department: 'BECEd', institute: { code: 'ite' } }, 'TEACHER'),
    []
  );
  assert.deepEqual(
    getIteProgramToolsForUser({ role: 'STUDENT', department: 'BECEd', institute: { code: 'ics' } }, 'STUDENT'),
    []
  );
  assert.deepEqual(
    getIteProgramToolsForUser({ role: 'STUDENT', department: 'BECEd', institute: { code: 'ibe' } }, 'STUDENT'),
    []
  );
});

test('getIteMoreMenuSections enforces strict role and institute gating for Leaderboards and menu items', () => {
  const studentSections = getIteMoreMenuSections(iteStudent('BTLEd ICT'), 'STUDENT');
  const studentItems = studentSections.flatMap((s) => s.items);
  const studyTools = studentSections.find((s) => s.title === 'Study tools');
  assert.ok(studyTools?.items.some((i) => i.title === 'Leaderboards' && i.route === '/student/leaderboard'));
  assert.ok(studentItems.every((i) => !i.route?.startsWith('/teacher/')));

  const teacherSections = getIteMoreMenuSections(
    { role: 'PROFESSOR', department: null, institute: { code: 'ite' } },
    'TEACHER'
  );
  const teacherItems = teacherSections.flatMap((s) => s.items);
  assert.ok(!teacherItems.some((i) => i.route === '/student/leaderboard'));
  assert.ok(teacherItems.every((i) => !i.route?.startsWith('/student/')));
  assert.ok(teacherItems.some((i) => i.title === 'Archived Classes' && i.webSubPath === '/courses/archived'));

  // ICS, IBE, and mismatched roles receive no ITE menu sections
  assert.deepEqual(
    getIteMoreMenuSections({ role: 'STUDENT', department: 'BSCS', institute: { code: 'ics' } }, 'STUDENT'),
    []
  );
  assert.deepEqual(
    getIteMoreMenuSections({ role: 'STUDENT', department: 'BSBA HRM', institute: { code: 'ibe' } }, 'STUDENT'),
    []
  );
  assert.deepEqual(
    getIteMoreMenuSections({ role: 'PROFESSOR', department: null, institute: { code: 'ics' } }, 'TEACHER'),
    []
  );
  assert.deepEqual(
    getIteMoreMenuSections({ role: 'PROFESSOR', department: null, institute: { code: 'ibe' } }, 'TEACHER'),
    []
  );
  assert.deepEqual(getIteMoreMenuSections(iteStudent('BEEd'), 'TEACHER'), []);
  assert.deepEqual(
    getIteMoreMenuSections({ role: 'PROFESSOR', department: null, institute: { code: 'ite' } }, 'STUDENT'),
    []
  );
});

test('student Grades and Assignments open native screens instead of browser links', () => {
  const studentSections = getIteMoreMenuSections(iteStudent('BEEd'), 'STUDENT');
  const classes = studentSections.find((s) => s.title === 'Classes');
  const allStudentItems = studentSections.flatMap((s) => s.items);

  assert.ok(classes?.items.some((i) => i.title === 'Grades' && i.route === '/student/(tabs)/grades'));
  assert.ok(
    classes?.items.some((i) => i.title === 'Assignments & Quizzes' && i.route === '/student/assignments')
  );
  assert.ok(!allStudentItems.some((i) => i.webSubPath === '/grades' || i.webSubPath === '/assignments'));

  const teacherItems = getIteMoreMenuSections(
    { role: 'TEACHER', department: null, institute: { code: 'ite' } },
    'TEACHER'
  ).flatMap((s) => s.items);
  assert.ok(!teacherItems.some((i) => i.route === '/student/(tabs)/grades' || i.route === '/student/assignments'));
});

test('teacher Analytics and Gradebooks open native screens while keeping web-only teacher tools', () => {
  const teacherSections = getIteMoreMenuSections(
    { role: 'PROFESSOR', department: null, institute: { code: 'ite' } },
    'TEACHER'
  );
  const classes = teacherSections.find((s) => s.title === 'Classes');
  const teachingTools = teacherSections.find((s) => s.title === 'Teaching tools');
  const moreWeb = teacherSections.find((s) => s.title === 'More on the web');
  const allTeacherItems = teacherSections.flatMap((s) => s.items);

  assert.ok(classes?.items.some((i) => i.title === 'Gradebooks' && i.route === '/teacher/gradebooks'));
  assert.ok(
    teachingTools?.items.some((i) => i.title === 'Student Analytics' && i.route === '/teacher/(tabs)/analytics')
  );
  assert.ok(!allTeacherItems.some((i) => i.webSubPath === '/analytics' || i.webSubPath === '/courses'));
  assert.ok(moreWeb?.items.some((i) => i.title === 'Quiz & Form Builder' && i.webSubPath === '/assignments'));
  assert.ok(moreWeb?.items.some((i) => i.title === 'Season EXP Manager' && i.webSubPath === '/manage-leaderboard'));
  assert.ok(moreWeb?.items.some((i) => i.title === 'Archived Classes' && i.webSubPath === '/courses/archived'));

  const studentItems = getIteMoreMenuSections(iteStudent('BTLEd ICT'), 'STUDENT').flatMap((s) => s.items);
  assert.ok(!studentItems.some((i) => i.route === '/teacher/gradebooks' || i.route === '/teacher/(tabs)/analytics'));
});

test('teacher Tasks & Calendar opens /teacher/tasks natively and stays isolated from students and other institutes', () => {
  const teacherSections = getIteMoreMenuSections(
    { role: 'TEACHER', department: null, institute: { code: 'ite' } },
    'TEACHER'
  );
  const teacherClasses = teacherSections.find((s) => s.title === 'Classes');
  assert.ok(
    teacherClasses?.items.some((i) => i.title === 'Tasks & Calendar' && i.route === '/teacher/tasks')
  );
  assert.ok(
    !teacherSections.flatMap((s) => s.items).some((i) => i.route === '/student/tasks')
  );

  const studentItems = getIteMoreMenuSections(iteStudent(null), 'STUDENT').flatMap((s) => s.items);
  assert.ok(studentItems.some((i) => i.title === 'Tasks & Calendar' && i.route === '/student/tasks'));
  assert.ok(!studentItems.some((i) => i.route === '/teacher/tasks'));

  assert.deepEqual(
    getIteMoreMenuSections({ role: 'TEACHER', department: null, institute: { code: 'ics' } }, 'TEACHER'),
    []
  );
  assert.deepEqual(
    getIteMoreMenuSections({ role: 'TEACHER', department: null, institute: { code: 'ibe' } }, 'TEACHER'),
    []
  );
});

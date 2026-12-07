// Shared synthetic client fixtures. Never connects to a database or production.
function createMobileFixture() {
  const requests = [];
  let imageUploads = 0;
  const user = { id: 'fixture-student', instituteId: 'fixture-ics', name: 'Jamie Student', email: 'student@example.invalid', role: 'STUDENT', requiresEnrollment: false, institute: { code: 'ics', name: 'Institute of Computing Studies' } };
  const course = { id: 'course-1', coverImage: '/course-banners/programming.svg', code: 'ICS101', courseCode: 'ICS101', title: 'Programming Fundamentals and Problem Solving', section: 'A', subject: 'Programming', room: 'Lab', isArchived: false, instructorName: 'Sample Instructor', description: 'Synthetic course', enrolledCount: 9, pendingWorkCount: 5, pendingCount: 2 };
  course.mobileCoverImage = null;
  const secondCourse = { ...course, id: 'course-2', title: 'Introduction to System Administration', code: 'SYSADMIN', courseCode: 'SYSADMIN', pendingWorkCount: 0, pendingCount: 0 };
  let courses = [course, secondCourse];
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const deadline = { id: 'syllabus_work-1', title: 'Programming practice due', description: 'Synthetic assignment', eventDate: new Date(Date.now() - 86400000).toISOString(), source: 'classwork', courseId: course.id, courseTitle: course.title, courseCode: course.code, deepLink: '/ics/courses/course-1/classwork/work-1' };
  const calendar = { events: [], schedules: [{ ...course, scheduleDays: [0, 1, 2, 3, 4, 5, 6], scheduleStart: '09:00', scheduleEnd: '10:30', scheduleStartDate: `${today.slice(0, 7)}-01`, scheduleEndDate: `${today.slice(0, 4)}-12-31`, createdAt: '2026-01-01T00:00:00Z' }] };
  const items = Array.from({ length: 45 }, (_, index) => ({ id: `work-${index}`, title: `Practice ${index + 1}`, type: index === 0 ? 'QUIZ' : 'ASSIGNMENT', formId: index === 0 ? 'form-1' : null, description: 'Synthetic instructions for this activity.', orderIndex: index, attachments: [], submission: null }));
  const decks = [];
  const notes = [];
  const announcements = [
    { id: 'fixture-announcement', title: 'Lab schedule update', content: 'The next lab starts at 10 AM.\nBring your laptop.\nMeet here: https://meet.google.com/abc-defg-hij\nThe worksheet will be posted afterward.', authorName: course.instructorName, courseId: course.id, courseName: course.title, courseCode: course.code, createdAt: '2026-11-01T04:00:00Z' },
    { id: 'fixture-plain-announcement', title: 'Bring your lab notebook', content: 'Your notebook is needed next week. https://meet.google.com.example.invalid/abc-defg-hij', authorName: secondCourse.instructorName, courseId: secondCourse.id, courseName: secondCourse.title, courseCode: secondCourse.code, createdAt: '2026-11-01T03:00:00Z' },
  ];
  let notifications = [{ id: 'fixture-notification', userId: user.id, type: 'COURSE', title: 'New class announcement', message: 'Read the latest lab notice.', link: '/ics/announcements', isRead: false, createdAt: '2026-11-01T04:00:00Z' }];
  const tasks = [{ id: 'fixture-task', title: 'Reading practice', description: 'Read chapter one', priority: 'low', dueDate: null, completed: false }];
  const student = { id: 'fixture-student', name: 'Jamie Student', email: 'student@example.invalid', studentNumber: 'SYNTHETIC-001' };
  const enrollments = ['approve', 'reject'].map(id => ({ id: 'enrollment-' + id, status: 'PENDING', student: { ...student, id: 'applicant-' + id, name: 'Applicant ' + id } }));
  const grades = { [student.id]: { 'work-1': { submissionId: 'submission-1', grade: null, status: 'SUBMITTED', isReturned: false, submittedAt: '2026-11-01T04:00:00Z', attachments: [] } } };
  const receipts = new Map();
  for (const item of items) Object.assign(item, { maxPoints: 100, dueDate: '2026-12-01T08:00:00Z' });
  // ICS companion + assistant (synthetic).
  const companion = {
    role: 'STUDENT', level: 6, exp: 1290, progressPercent: 45, expToNextLevel: 210, selectedId: 'pompom',
    unlockedIds: ['pompom', 'mochino', 'sproutty'], nextUnlock: { id: 'nyanko', name: 'Nyanko', level: 7 }, newlyUnlocked: [], hidden: false,
    nudges: [{ id: 'due-work-1', text: 'Programming practice is due soon. Want to take a look?', action: { kind: 'assignment', label: 'Open Programming practice', courseId: course.id, itemId: 'work-1' } }],
  };
  const conversations = [];

  function handle(method, pathname, payload = {}, headers = {}) {
    const url = new URL(pathname, 'http://synthetic.invalid');
    const request = { method: () => method, postDataJSON: () => payload };
    const route = { fulfill: value => value };
      requests.push(`${request.method()} ${url.pathname}`);
      let body = {};
      const response = value => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(value) });
      if (url.pathname === '/api/upload') return response(payload.kind === 'cover-image' ? { url: `/api/assets/fixture-cover-upload-${++imageUploads}`, fileName: 'square.png', fileSize: 69 } : { url: '/__fixture/answer.txt', fileName: 'synthetic-answer.txt', fileSize: 24 });
      if (url.pathname.endsWith('/submissions/grade') && method === 'POST') {
        Object.assign(grades[student.id]['work-1'], { grade: payload.grade, isReturned: true, feedback: payload.feedback });
        return response({ success: true, submission: grades[student.id]['work-1'] });
      }
      if (url.pathname.endsWith('/gradebook')) return response({ course, students: [student], assignments: [{ id: 'work-1', title: 'Practice 2', maxPoints: 100, type: 'ASSIGNMENT' }], grades });
      if (/^\/api\/courses\/[^/]+\/people\/[^/]+$/.test(url.pathname)) {
        return response({ phone: null, department: 'Computer Science', coverColor: null, progress: { level: 3, tier: 'Bronze', icon: '🔥', currentLevelProgress: 40, expToNextLevel: 100, progressPercent: 40, streak: 2, badgeCount: 1 } });
      }
      if (url.pathname.endsWith('/people')) {
        const students = user.role === 'PROFESSOR' && url.pathname === `/api/courses/${course.id}/people` ? [
          { ...student, enrollmentId: 'fixture-enrollment-1' },
          { id: 'fixture-student-2', enrollmentId: 'fixture-enrollment-2', name: 'Morgan Learner', email: 'morgan@example.invalid', studentNumber: 'N/A' },
        ] : [];
        return response({ instructor: { id: 'fixture-teacher', name: 'Jamie Professor', email: 'teacher@example.invalid' }, students, totalEnrolled: students.length });
      }
      if (url.pathname.endsWith('/stream')) {
        const author = { id: 'fixture-teacher', name: 'Sample Instructor', email: 'teacher@example.invalid' };
        const courseId = url.pathname.split('/')[3];
        const recent = courseId === course.id ? [
          { id: 'fixture-meet-post', content: 'Join class\nhttps://meet.google.com/abc-defg-hij', createdAt: '2026-10-19T01:00:00Z', author },
          { id: 'fixture-plain-post', content: 'Bring your notes to class.', createdAt: '2026-10-18T01:00:00Z', author },
          ...Array.from({ length: 28 }, (_, index) => ({ id: `other-post-${index}`, content: `Course update ${index + 1}`, createdAt: '2026-10-17T01:00:00Z', author })),
        ] : [];
        const selected = announcements.find(post => post.id === url.searchParams.get('announcementId') && post.courseId === courseId);
        if (selected) recent.push({ id: selected.id, content: selected.content, createdAt: selected.createdAt, author });
        return response({ announcements: recent, broadcasts: [] });
      }
      if (url.pathname.endsWith('/enrollments')) {
        if (method === 'PATCH') { const enrollment = enrollments.find(e => e.id === payload.enrollmentId); if (enrollment) enrollment.status = payload.action === 'APPROVE' ? 'APPROVED' : 'REJECTED'; return response({ success: true, enrollment }); }
        return response({ enrollments: enrollments.filter(e => e.status === 'PENDING'), totalCount: enrollments.filter(e => e.status === 'PENDING').length });
      }
      if (url.pathname.endsWith('/submissions') && method === 'POST') {
        const key = headers['idempotency-key'];
        if (key && receipts.has(key)) return response(receipts.get(key));
        const item = items.find(item => item.id === payload.syllabusItemId);
        const submission = { id: 'submission-1', status: payload.status, submittedAt: new Date().toISOString(), isReturned: false, grade: null, attachments: payload.attachments || [] };
        if (item) item.submission = submission;
        const result = { success: true, submission }; if (key) receipts.set(key, result);
        return response(result);
      }
      if (url.pathname === '/api/auth/logout') return route.fulfill({ status: 200, body: JSON.stringify({ success: true }) });
      if (url.pathname.endsWith('/auth/login')) {
        const teacher = /teacher|professor/.test(String(payload.identifier || ''));
        const institute = ['ics', 'ibe', 'ite'].includes(payload.instituteCode) ? payload.instituteCode : 'ics';
        Object.assign(user, { id: teacher ? 'fixture-teacher' : 'fixture-student', name: teacher ? 'Jamie Professor' : 'Jamie Student', role: teacher ? 'PROFESSOR' : 'STUDENT', instituteId: 'fixture-' + institute, institute: { code: institute, name: institute.toUpperCase() } });
      }

      if (url.pathname.endsWith('/auth/login')) body = { token: 'synthetic_session_token_1234567890', user, mobileCapabilities: { studentReceipts: 1, hybridDrafts: 1, agenda: 1 } };
      else if (url.pathname.endsWith('/auth/me')) body = { user, mobileCapabilities: { studentReceipts: 1, hybridDrafts: 1, agenda: 1 } };
      else if (url.pathname === '/api/mobile/dashboard') {
        if (request.method() === 'PATCH') {
          courses = request.postDataJSON().courseIds.map(id => courses.find(course => course.id === id));
          body = { success: true };
        } else body = { courses, calendar, overdue: 1, dueSoon: 0, pendingAssignments: user.role === 'STUDENT' ? [deadline] : [] };
      }
      else if (url.pathname === '/api/student/join-class') body = { courseId: course.id, redirectTo: '/ics/students' };
      else if (url.pathname === '/api/flashcards/decks') {
        if (request.method() === 'POST') {
          body = { ...request.postDataJSON(), id: 'fixture-deck', courseId: null, courseTitle: null, creatorId: user.id, instituteId: user.instituteId, isArchived: false, cardCount: 0, correctCount: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          decks.unshift(body);
        } else body = decks;
      }
      else if (url.pathname === '/api/flashcards/cards') body = [{ id: 'study-card-1', front: 'Why use active recall?', back: 'Retrieving information strengthens memory.', hint: 'Think about retrieval.', attachments: [] }, { id: 'study-card-2', front: 'What comes next?', back: 'Review again over time.', attachments: [] }];
      else if (url.pathname === '/api/flashcards/progress') body = { correct: true };
      else if (url.pathname === '/api/flashcards/complete-session') body = { success: true, grantedExp: 0 };
      else if (url.pathname === '/api/workspace/tasks') {
        if (request.method() === 'PATCH') { Object.assign(tasks[0], request.postDataJSON()); body = tasks[0]; }
        else body = tasks;
      }
      else if (url.pathname === '/api/workspace/notes') {
        if (method === 'POST') {
          const now = new Date().toISOString();
          const note = { id: `fixture-note-${notes.length + 1}`, creatorId: user.id, pinned: false, color: null, category: null, createdAt: now, updatedAt: now, ...payload };
          notes.unshift(note);
          return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(note) });
        }
        body = notes.filter(note => note.creatorId === user.id);
      }
      else if (url.pathname === '/api/analytics/at-risk') {
        const selected = url.searchParams.get('courseId');
        const page = Number(url.searchParams.get('page') || 1);
        const pageSize = Number(url.searchParams.get('pageSize') || 50);
        const total = selected ? 3 : 43;
        const start = (page - 1) * pageSize;
        const atRiskStudents = Array.from({ length: Math.min(pageSize, total - start) }, (_, index) => {
          const number = String(start + index + 1).padStart(2, '0');
          return {
            id: `roster-${number}-${course.id}`, studentId: `roster-${number}`,
            studentName: `${selected ? 'Class' : 'Roster'} Student ${number}`, email: `roster-${number}@example.invalid`,
            riskLevel: 'LOW', riskScore: 0, reasons: [], courseCode: course.code,
            details: { gradeAverage: index ? 81 : null, gradedSubmissions: [], missedAssignments: [] },
          };
        });
        if (!selected && atRiskStudents.length) atRiskStudents.push({ ...atRiskStudents[0], id: `roster-duplicate-${page}`, courseCode: secondCourse.code });
        body = { atRiskStudents, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
      }
      else if (url.pathname === '/api/courses') body = { courses: [course] };
      else if (url.pathname === '/api/courses/course-1' && method === 'PATCH') {
        const updates = {};
        for (const [field, value] of Object.entries(payload)) {
          const preset = (field === 'coverImage' ? /^\/course-banners\/(programming|database|networking|webdev|cybersecurity)\.svg$/ : /^\/course-banners\/mobile\/(programming|database|networking|webdev|cybersecurity)\.svg$/).test(value || '');
          const image = /^\/api\/assets\/fixture-cover-[a-z0-9-]+$/.test(value || '');
          if (!['coverImage', 'mobileCoverImage'].includes(field) || (value !== null && !preset && !image)) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Choose a class banner or upload an image.' }) });
          updates[field] = field === 'coverImage' ? value || '' : value;
        }
        Object.assign(course, updates); body = { ...payload };
      }
      else if (url.pathname === '/api/courses/course-1') body = { course };
      else if (url.pathname === '/api/courses/course-2') body = { course: secondCourse };
      else if (url.pathname.endsWith('/classwork')) body = { items, categories: [] };
      else if (url.pathname.includes('/workspace/events')) body = { events: [{ id: 'event-1', title: 'Programming practice due', eventDate: '2026-12-01T08:00:00Z', source: 'classwork', courseId: 'course-1', courseTitle: course.title, deepLink: '/ics/courses/course-1/classwork/work-1' }] };
      else if (url.pathname === '/api/announcements') body = { announcements };
      else if (url.pathname === '/api/notifications') {
        if (method === 'PATCH') {
          for (const notification of notifications) {
            if (payload.action === 'markAllRead' || notification.id === payload.id) notification.isRead = true;
          }
          body = { success: true };
        } else if (method === 'DELETE') {
          notifications = url.searchParams.get('all') === 'true' ? [] : notifications.filter(item => item.id !== url.searchParams.get('id'));
          body = { success: true };
        } else body = { notifications, unreadCount: notifications.filter(item => !item.isRead).length };
      }
      else if (url.pathname === '/api/companion') {
        if (method === 'PATCH') {
          if (typeof payload.companionId === 'string') {
            if (!companion.unlockedIds.includes(payload.companionId)) return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 'forbidden', message: 'Locked' } }) });
            companion.selectedId = payload.companionId;
          }
          if (typeof payload.hidden === 'boolean') companion.hidden = payload.hidden;
        }
        body = companion;
      }
      else if (url.pathname === '/api/companion/seen') { companion.newlyUnlocked = []; body = { ok: true }; }
      else if (url.pathname === '/api/assistant/conversations') {
        if (method === 'DELETE') conversations.length = 0;
        body = method === 'DELETE' ? { ok: true } : { conversations: conversations.map(({ messages, ...c }) => ({ ...c, preview: messages[messages.length - 1]?.content.slice(0, 90) ?? '' })) };
      }
      else if (url.pathname.startsWith('/api/assistant/conversations/')) {
        const id = decodeURIComponent(url.pathname.split('/').pop());
        const found = conversations.find(c => c.id === id);
        if (!found) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: { code: 'not_found', message: 'Conversation not found.' } }) });
        if (method === 'DELETE') { conversations.splice(conversations.indexOf(found), 1); body = { ok: true }; }
        else body = found;
      }
      else if (url.pathname === '/api/assistant/chat' && method === 'POST') {
        let conversation = conversations.find(c => c.id === payload.conversationId);
        if (!conversation) { conversation = { id: `conv-${conversations.length + 1}`, title: String(payload.message).slice(0, 60), updatedAt: '2026-12-07T04:00:00Z', messages: [] }; conversations.unshift(conversation); }
        const reply = `Here's what's coming up:

- **Programming practice** is due soon in ${course.code}.
- You're **210 XP** from level 7, where **Nyanko** unlocks.

Want a quick plan for tonight?`;
        const actions = [{ kind: 'assignment', label: 'Open Programming practice', courseId: course.id, itemId: 'work-1' }, { kind: 'companions', label: 'See companions' }];
        conversation.messages.push({ id: `m-${Date.now()}-u`, role: 'user', content: payload.message, createdAt: '2026-12-07T04:00:00Z' });
        conversation.messages.push({ id: `m-${Date.now()}-a`, role: 'assistant', content: reply, createdAt: '2026-12-07T04:00:01Z', meta: { sources: ['deadlines', 'level'], actions } });
        const events = [
          { type: 'start', conversationId: conversation.id, userMessageId: 'u1' },
          { type: 'sources', sources: ['deadlines', 'level'] },
          ...reply.match(/[\s\S]{1,24}/g).map(text => ({ type: 'delta', text })),
          { type: 'actions', actions },
          { type: 'done', messageId: 'a1', title: conversation.title },
        ];
        return route.fulfill({ status: 200, contentType: 'text/event-stream', body: events.map(e => `data: ${JSON.stringify(e)}

`).join('') });
      }
      else if (url.pathname.includes('/knowledge-exchange/posts')) body = { posts: [] };
      else if (url.pathname.endsWith('/profile')) body = { user, mobileCapabilities: { studentReceipts: 1, hybridDrafts: 1, agenda: 1 } };
      else return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'No synthetic fixture for this route' }) });
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) });

  }
  return { user, course, secondCourse, deadline, items, tasks, requests, handle, companion, conversations, get courses() { return courses; } };
}
module.exports = { createMobileFixture };

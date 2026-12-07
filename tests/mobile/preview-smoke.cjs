// Run after `expo export --platform all --output-dir ../../tmp/mobile-ics-release`.
// This exercises Expo Web with synthetic API responses; it is not a device test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

async function main() {
  const v2 = process.env.MOBILE_PREVIEW_V2 === 'true';
  const studentGreeting = /^Good (morning|afternoon|evening), Jamie\.$/;
  const root = path.resolve(process.env.MOBILE_PREVIEW_ROOT || 'tmp/mobile-ics-release');
  const output = path.resolve(process.env.MOBILE_PREVIEW_OUTPUT || 'tmp/mobile-ics-review');
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.ttf') ? 'font/ttf' : 'text/html');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try { browser = await chromium.launch({ channel: 'msedge', headless: true }); }
  catch (error) { await new Promise(resolve => server.close(resolve)); throw error; }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [], requests = [];
  // App defects found by the smoke test: recorded so the remaining flow still runs, then fail the run at the end.
  const appIssues = [];
  function softCheck(ok, message) { if (!ok) { appIssues.push(message); process.stderr.write(`APP ISSUE: ${message}\n`); } }
  page.on('pageerror', error => errors.push(error.message));
  const fixture = require('./fixtures/ics-fixture.cjs').createMobileFixture();
  const { user, course, secondCourse, deadline, items } = fixture;
  async function dragNotes(handle, distance) {
    const bounds = await handle.boundingBox();
    assert.ok(bounds);
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    try {
      await page.mouse.move(x + distance, y, { steps: 10 });
      assert.ok(await handle.evaluate(async (element, start) => {
        await new Promise(resolve => requestAnimationFrame(resolve));
        return Math.abs(element.getBoundingClientRect().left - start) > 12;
      }, bounds.x), 'The binding should follow the pointer before release');
    } finally {
      await page.mouse.up();
    }
  }
  async function longPress(target) {
    const bounds = await target.boundingBox();
    assert.ok(bounds);
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
  }
  async function checkReferenceCourseCard() {
    const open = page.getByRole('button', { name: `Open course ${course.title}`, exact: true });
    assert.equal(await open.evaluate(element => getComputedStyle(element.parentElement).borderRadius), '22px');
    await open.locator('img').first().evaluate(img => img.decode());
    const image = await open.locator('img').first().boundingBox();
    const title = await open.getByText(course.title, { exact: true }).boundingBox();
    assert.ok(image && title && Math.abs(image.width - 58) < 0.1 && Math.abs(image.height - 64) < 0.1, 'Course image must stay in the original small thumbnail');
    assert.ok(title.x >= image.x + image.width + 10, 'Course title must stay to the right of its image');
  }
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname === '/api/assets/fixture-reference') {
      assert.match(request.headers().authorization || '', /^Bearer /);
      return route.fulfill({ contentType: 'application/pdf', headers: { 'Access-Control-Allow-Origin': '*' }, body: '%PDF-1.7\n%%EOF\n' });
    }
    if (/^\/course-banners\/[a-z]+\.svg$/.test(url.pathname)) return route.fulfill({ contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.resolve('apps/web/public', '.' + url.pathname)) });
    if (/^\/api\/assets\/fixture-cover-/.test(url.pathname)) return route.fulfill({ contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.resolve('apps/mobile/assets/cdm-logo.png')) });
    if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
    requests.push(`${request.method()} ${url.pathname}`);
    const body = url.pathname === '/api/upload' && /multipart\/form-data/.test(request.headers()['content-type'] || '') ? { kind: 'cover-image' } : request.postData() ? request.postDataJSON() : {};
    return route.fulfill(fixture.handle(request.method(), url.pathname + url.search, body));
  });
  try {
    await page.goto(origin);
    await page.getByLabel('Email or Student ID').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword1');
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click();
    await page.getByText('Agree to the Terms and Conditions and acknowledge the Privacy Policy to continue with Google.', { exact: true }).waitFor();
    await page.getByRole('checkbox').click();
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByText('Your next chapter', { exact: true }).scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Login overflows at ${width}`);
      await page.screenshot({ path: path.join(output, `login-${width}.png`) });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.mouse.move(0, 0);
    await page.getByText(studentGreeting, { exact: true }).waitFor();
    await page.getByText(course.title, { exact: true }).first().waitFor();
    await page.getByText('Signed in as Jamie Student', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('tab').count(), 5);
    for (const label of ['Dashboard', 'Courses', 'Grades', 'Notifications', 'More']) assert.equal(await page.getByRole('tab', { name: `${label} tab`, exact: true }).count(), 1);
    await page.getByRole('tab', { name: 'Notifications tab', exact: true }).click();
    await page.getByRole('heading', { name: 'Notifications', exact: true }).waitFor();
    const alert = page.getByText('New class announcement', { exact: true });
    await alert.waitFor();
    await page.setViewportSize({ width: 320, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Notifications should fit on a narrow phone');
    await page.screenshot({ path: path.join(output, 'notifications-inbox-320.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    const inboxTab = page.getByRole('tab', { name: 'Inbox', exact: true });
    const announcementsTab = page.getByRole('tab', { name: 'Announcements', exact: true });
    const announcement = page.getByText('Lab schedule update', { exact: true });
    await announcementsTab.click();
    await announcement.waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Notifications', exact: true }).count(), 1);
    await page.screenshot({ path: path.join(output, 'notifications-announcements-390.png') });
    assert.equal(await page.getByRole('button', { name: 'Clear all notifications', exact: true }).count(), 0);
    const announcementsSearch = page.getByPlaceholder('Search by keyword, instructor, or subject...');
    await announcementsSearch.fill('unmatched search');
    await announcement.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Clear search', exact: true }).click();
    await announcement.waitFor();
    const meetOnBoard = page.getByRole('button', { name: 'Join Google Meet', exact: true });
    assert.equal(await meetOnBoard.count(), 1, 'Only the announcement with a valid Meet URL has a Join button');
    await page.evaluate(() => {
      window.fixtureOpenedMeetUrls = [];
      window.fixtureOriginalOpen = window.open;
      window.open = url => { window.fixtureOpenedMeetUrls.push(String(url)); return null; };
    });
    await meetOnBoard.click();
    await page.waitForFunction(() => window.fixtureOpenedMeetUrls.length === 1);
    assert.equal(new URL(page.url()).pathname, '/student/alerts', 'Joining from the list should leave Announcements open');

    await announcementsSearch.fill('Lab schedule');
    await page.getByRole('button', { name: 'Open Lab schedule update', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/student/courses/course-1'
      && url.searchParams.get('tab') === 'STREAM' && url.searchParams.get('announcementId') === 'fixture-announcement');
    const selectedPost = page.getByTestId('course-announcement-fixture-announcement');
    await page.getByRole('heading', { name: course.title, exact: true }).first().waitFor();
    await selectedPost.getByText(/The worksheet will be posted afterward/).waitFor();
    await page.getByText('Page 2 of 2 · 31 items', { exact: true }).waitFor();
    await page.waitForFunction(() => {
      const element = document.querySelector('[data-testid="course-announcement-fixture-announcement"]');
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }, undefined, { timeout: 5000 });
    await page.screenshot({ path: path.join(output, 'announcement-in-stream-390.png') });
    await selectedPost.getByRole('button', { name: 'Join Google Meet', exact: true }).click();
    await page.waitForFunction(() => window.fixtureOpenedMeetUrls.length === 2);
    assert.deepEqual(await page.evaluate(() => window.fixtureOpenedMeetUrls), [
      'https://meet.google.com/abc-defg-hij',
      'https://meet.google.com/abc-defg-hij',
    ]);
    await page.evaluate(() => { window.open = window.fixtureOriginalOpen; });
    await page.goBack();
    await announcementsSearch.waitFor();
    assert.equal(await announcementsSearch.inputValue(), 'Lab schedule');
    await page.getByRole('button', { name: 'Clear search', exact: true }).click();
    await page.getByRole('button', { name: 'Open Bring your lab notebook', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/student/courses/course-2' && url.searchParams.get('announcementId') === 'fixture-plain-announcement');
    const otherPost = page.getByTestId('course-announcement-fixture-plain-announcement');
    await otherPost.getByText(/Your notebook is needed next week/).waitFor();
    assert.equal(await otherPost.getByRole('button', { name: 'Join Google Meet', exact: true }).count(), 0);
    await page.goBack();
    await inboxTab.click();
    await page.getByRole('button', { name: 'Unread Notifications', exact: true }).click();
    const [markRead] = await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === '/api/notifications' && request.method() === 'PATCH'),
      alert.click(),
    ]);
    assert.deepEqual(markRead.postDataJSON(), { id: 'fixture-notification' });
    await page.waitForURL(url => url.pathname === '/student/alerts' && url.searchParams.get('section') === 'announcements');
    await announcement.waitFor();
    await inboxTab.click();
    await page.getByText('No Unread Notifications', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'All Notifications', exact: true }).click();
    if (v2) {
      // Calm rows open on tap; delete lives in the long-press action sheet.
      const row = page.getByRole('button', { name: 'New class announcement', exact: true });
      await longPress(row);
    }
    await page.getByRole('button', { name: 'Delete notification', exact: true }).click();
    await page.getByText('No Notifications Yet', { exact: true }).waitFor();
    await announcementsTab.click();
    await announcement.waitFor();
    await page.goto(origin + '/student/announcements');
    await page.waitForURL(url => url.pathname === '/student/alerts' && url.searchParams.get('section') === 'announcements');
    await announcement.waitFor();
    await page.getByRole('tab', { name: 'Dashboard tab', exact: true }).click();
    await page.getByText(studentGreeting, { exact: true }).waitFor();
    const openNotes = page.getByRole('button', { name: 'Open quick notes', exact: true });
    const pushNotes = page.getByRole('button', { name: 'Push quick notes closed', exact: true });
    const note = page.getByRole('textbox', { name: 'Note body', exact: true });
    const greeting = page.getByText(studentGreeting, { exact: true });
    const originalGreeting = await greeting.boundingBox();
    const closedBinding = await openNotes.boundingBox();
    assert.ok(closedBinding);
    const edgeTab = page.getByTestId('quick-notes-binding');
    const tabBounds = await edgeTab.boundingBox();
    assert.ok(tabBounds);
    assert.ok(tabBounds.width === 27 && tabBounds.height === 224, 'The closed tab should match the web binding');
    assert.ok(Math.abs(page.viewportSize().width - tabBounds.x - tabBounds.width - 8) < 1, 'The tab should sit near the right edge');
    if (v2) {
      // The calm home has no "Study tasks" tile; its right-edge control beside the tab is "Edit order".
      const editOrder = await page.getByRole('button', { name: 'Edit course order', exact: true }).boundingBox();
      const overlaps = editOrder && editOrder.x + editOrder.width > tabBounds.x
        && editOrder.y < tabBounds.y + tabBounds.height && editOrder.y + editOrder.height > tabBounds.y;
      softCheck(!overlaps, 'The closed quick-notes tab covers the dashboard "Edit order" control');
    } else {
      const taskLabelRight = await page.getByText('Study tasks', { exact: true }).evaluate(element => {
        const text = document.createRange();
        text.selectNodeContents(element);
        return text.getBoundingClientRect().right;
      });
      assert.ok(tabBounds.x >= taskLabelRight, 'The closed tab should clear the dashboard labels');
    }
    assert.equal(await edgeTab.textContent(), 'Notes');
    await page.screenshot({ path: path.join(output, 'quick-notes-closed-390.png') });
    await dragNotes(openNotes, -38);
    await page.waitForFunction(x => {
      const binding = document.querySelector('[aria-label="Open quick notes"]');
      return binding && Math.abs(binding.getBoundingClientRect().left - x) < 1;
    }, closedBinding.x);
    assert.equal(await note.count(), 0);
    await dragNotes(openNotes, -156);
    await note.waitFor();
    assert.ok((await edgeTab.boundingBox()).x < tabBounds.x - 100, 'The binding should move with the open panel');
    assert.deepEqual(await greeting.boundingBox(), originalGreeting);
    await note.fill('Review A & B\nCheck x < y');
    await dragNotes(pushNotes, 156);
    await note.waitFor({ state: 'hidden' });
    await openNotes.click();
    assert.equal(await note.inputValue(), 'Review A & B\nCheck x < y');
    const saveNote = page.getByRole('button', { name: 'Save note', exact: true });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const control of [note, saveNote]) {
        assert.ok(await control.evaluate(element => {
          const rect = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 4));
        }), `Quick note control is clipped at ${width}px`);
      }
    }
    await page.screenshot({ path: path.join(output, 'quick-notes-390.png') });
    const [noteRequest] = await Promise.all([
      page.waitForRequest(req => req.url().endsWith('/api/workspace/notes') && req.method() === 'POST'),
      saveNote.click(),
    ]);
    assert.deepEqual(noteRequest.postDataJSON(), { title: '', content: '<p>Review A &amp; B<br>Check x &lt; y</p>' });
    await page.getByText('Saved to Notes.', { exact: true }).waitFor();
    assert.equal(await note.inputValue(), '');
    await page.getByRole('button', { name: 'Open Notes board', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/student/notes');
    const savedQuickNote = page.getByRole('button', { name: 'Open note Untitled note', exact: true });
    await savedQuickNote.waitFor();
    assert.equal((await savedQuickNote.getByText(/Review A & B/).textContent()).trim(), 'Review A & B\nCheck x < y');
    // V2 keeps a permanent "Quick Notes" row; its subtitle says whether the side tab is hidden.
    const showQuickNotes = page.getByRole('button', { name: v2 ? 'Quick Notes' : 'Show Quick Notes', exact: true });
    const quickNotesHiddenHint = page.getByText('Bring back the side tab', { exact: true });
    if (v2) {
      await showQuickNotes.waitFor();
      assert.equal(await quickNotesHiddenHint.count(), 0);
    } else assert.equal(await showQuickNotes.count(), 0);
    await page.goBack();
    // The calm home dropped the Leaderboards tile; it lives under Community in the tools sheet.
    if (v2) await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.getByRole('button', { name: 'Leaderboards', exact: true }).click();
    await page.waitForURL('**/student/leaderboard');
    await page.getByRole('button', { name: 'Open Leaderboards', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Open Achievements', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Open quick notes', exact: true }).click();
    const hideNotes = page.getByRole('button', { name: 'Hide quick notes', exact: true });
    await hideNotes.click();
    await note.waitFor({ state: 'hidden' });
    await edgeTab.waitFor({ state: 'detached' });
    await page.goBack();
    await greeting.waitFor();
    assert.equal(await edgeTab.count(), 0);
    await page.reload();
    await greeting.waitFor();
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    const more = page.getByRole('dialog');
    if (v2) {
      assert.deepEqual(await more.getByRole('heading').allTextContents(), ['Your learning space', 'Classes', 'Study tools', 'Community', 'Help']);
      // The only toggle in the sheet is the appearance switch beside the profile row.
      assert.equal(await more.getByRole('switch').count(), 1);
      assert.equal(await more.getByRole('switch', { name: 'Dark appearance', exact: true }).count(), 1);
      for (const label of ['Calendar', 'Notes', 'Report a problem', 'Help center']) {
        await more.getByRole('button', { name: label, exact: true }).waitFor({ state: 'attached' });
      }
    }
    for (const label of ['Dashboard', 'My Courses', 'Grades', 'Announcements']) assert.equal(await more.getByRole('button', { name: label, exact: true }).count(), 0);
    await more.getByRole('button', { name: 'Notes', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/student/notes');
    await savedQuickNote.waitFor();
    if (v2) {
      await quickNotesHiddenHint.waitFor();
      // Restoring from the row also opens the dock so the student can write straight away.
      await showQuickNotes.click();
      await note.waitFor();
      await quickNotesHiddenHint.waitFor({ state: 'hidden' });
    } else {
      await showQuickNotes.click();
      await showQuickNotes.waitFor({ state: 'hidden' });
    }
    await page.goBack();
    await openNotes.waitFor();
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await more.getByRole('button', { name: 'Learning Materials', exact: true }).click();
    await page.waitForURL('**/student/learning-materials');
    await page.getByRole('button', { name: 'Open interactive materials workspace', exact: true }).waitFor();
    await page.goBack();
    await page.getByText(studentGreeting, { exact: true }).waitFor();
    const calendarClass = page.getByRole('button', { name: 'ICS101 Class', exact: true }).first();
    await calendarClass.scrollIntoViewIfNeeded(); await calendarClass.click();
    await page.getByText('Event details', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close event details', exact: true }).click();
    for (const mode of ['Day', 'Week', 'Month']) { const button = page.getByRole('button', { name: `${mode} view`, exact: true }); await button.scrollIntoViewIfNeeded(); await button.click(); }
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.getByRole('button', { name: 'Knowledge Exchange', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Switch account', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Ohmward', exact: true }).last().click();
    await page.getByRole('button', { name: 'Open Ohmward', exact: true }).waitFor();
    assert.ok(page.url().includes('/student/ohmward'));
    await page.goto(origin + '/student/dashboard');
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.screenshot({ path: path.join(output, 'student-more-390.png') });
    await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
    await page.getByLabel('Full Name *', { exact: true }).fill('Unsaved profile edit');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByLabel('Full Name *', { exact: true }).waitFor({ state: 'hidden' });
    if (v2) await page.getByTestId('ics-tools-sheet-v2').getByRole('button', { name: 'Close tools menu', exact: true }).click();
    await page.getByRole('tab', { name: 'Dashboard tab', exact: true }).click();
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByText(studentGreeting, { exact: true }).scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Home overflows at ${width}`);
      const tab = await page.getByRole('tab', { name: 'More tab', exact: true }).boundingBox();
      assert.ok(tab && tab.y >= 0 && tab.y + tab.height <= 844, 'Bottom navigation must be reachable');
      for (const target of await page.getByRole('tab').all()) {
        const bounds = await target.boundingBox();
        assert.ok(bounds && bounds.width >= 48 && bounds.height >= 48, 'Each tab needs a 48 px touch target');
      }
      await page.screenshot({ path: path.join(output, `home-${width}.png`) });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Join Class', exact: true }).first().click();
    await page.getByLabel('Class code', { exact: true }).fill('SYNTHETIC');
    await page.getByRole('button', { name: 'Join Class', exact: true }).last().click();
    await page.getByLabel('Class code', { exact: true }).waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Assignments', exact: true }).click();
    items[1].attachments = [{ id: 'reference', type: 'FILE', url: '/api/assets/fixture-reference', fileName: 'Reference.pdf' }];
    await page.getByRole('button', { name: `Open assignment ${deadline.title}`, exact: true }).click();
    await page.evaluate(() => {
      const originalOpen = window.open;
      window.open = url => {
        window.open = originalOpen;
        window.lastOpenedAttachment = url;
        return null;
      };
    });
    await page.getByRole('link', { name: 'Open Reference.pdf in browser', exact: true }).click();
    await page.waitForFunction(() => window.lastOpenedAttachment);
    const browserUrl = new URL(await page.evaluate(() => window.lastOpenedAttachment));
    assert.equal(browserUrl.pathname + browserUrl.search, '/attachment-preview/fixture-reference?institute=ics');
    const pdf = page.getByRole('button', { name: 'Reference.pdf, PDF file', exact: true });
    const [download] = await Promise.all([page.waitForEvent('download'), pdf.click()]);
    assert.equal(download.suggestedFilename(), 'Reference.pdf');
    await page.goBack();
    await page.goBack();
    await page.getByText(studentGreeting, { exact: true }).waitFor();
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Flashcards', exact: true }).click();
    await page.getByRole('button', { name: 'Create flashcard deck', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Select accent color #FF7517', exact: true }).count(), 1);
    await page.getByLabel('Deck Title', { exact: true }).fill('Synthetic saved deck');
    await page.getByRole('button', { name: 'Create Study Deck', exact: true }).click();
    // A new deck is empty, so the app opens its card editor straight away.
    await page.waitForURL(url => url.pathname.startsWith('/student/flashcards/manage/'));
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/student/flashcards');
    await page.reload();
    await page.getByText('Synthetic saved deck', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'flashcards-created-390.png') });
    await page.getByText('Synthetic saved deck', { exact: true }).click();
    const reveal = page.getByRole('button', { name: 'Show answer', exact: true });
    await reveal.waitFor();
    const studyBounds = await reveal.boundingBox();
    assert.ok(studyBounds && studyBounds.height > 400, 'Study card must fill the available screen');
    assert.ok(await page.getByRole('button', { name: 'Mark correct and confident', exact: true }).isDisabled(), 'Reveal the answer before rating');
    await page.screenshot({ path: path.join(output, 'study-question-390.png') });
    await reveal.click();
    await page.getByRole('button', { name: 'Show question', exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'study-answer-390.png') });
    await page.getByRole('button', { name: 'Mark correct and confident', exact: true }).click();
    // Durable review storage is native-only; the browser must not silently advance.
    await page.getByText('This review could not save on this device. Reconnect to verify your sign-in, then tap your answer again.', { exact: true }).waitFor();
    await page.getByText('Card 1 of 2', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close flashcard session', exact: true }).click();
    await page.goBack();
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Study tasks', exact: true }).click();
    await page.getByRole('button', { name: 'Open task Reading practice', exact: true }).click();
    await page.getByLabel('Task Title', { exact: true }).fill('Updated study plan');
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await page.getByRole('button', { name: 'Open task Updated study plan', exact: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Open task Updated study plan', exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'planner-edited-390.png') });
    await page.goBack();
    if (v2) {
      // The More tab has no page of its own; appearance is a switch in the tools sheet.
      await page.getByRole('tab', { name: 'More tab', exact: true }).click();
      const darkSwitch = page.getByTestId('ics-tools-sheet-v2').getByRole('switch', { name: 'Dark appearance', exact: true });
      assert.equal(await darkSwitch.isChecked(), false);
      await darkSwitch.click();
      await page.waitForFunction(() => document.querySelector('[data-testid="ics-tools-sheet-v2"] [role="switch"]')?.checked === true);
      await page.getByTestId('ics-tools-sheet-v2').getByRole('button', { name: 'Close tools menu', exact: true }).click();
      await page.getByTestId('ics-tools-sheet-v2').waitFor({ state: 'detached' });
    } else await page.getByRole('button', { name: 'Use dark appearance', exact: true }).click();
    await page.getByRole('tab', { name: 'Dashboard tab', exact: true }).click();
    await page.screenshot({ path: path.join(output, 'home-dark-390.png') });
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Flashcards', exact: true }).click();
    await page.getByText('Synthetic saved deck', { exact: true }).click();
    await page.getByRole('button', { name: 'Show answer', exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'study-question-dark-390.png') });
    await page.getByRole('button', { name: 'Show answer', exact: true }).click();
    await page.getByRole('button', { name: 'Show question', exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'study-answer-dark-390.png') });
    await page.getByRole('button', { name: 'Close flashcard session', exact: true }).click();
    await page.goBack();
    await page.getByRole('tab', { name: 'Courses tab', exact: true }).click();
    await page.goto(origin + '/student/courses');
    await checkReferenceCourseCard();
    const moveDown = page.getByRole('button', { name: `Move ${course.title} down`, exact: true });
    // V2 hides the reorder arrows until "Edit order" is pressed.
    if (v2) {
      assert.equal(await moveDown.count(), 0);
      await page.getByRole('button', { name: 'Edit course order', exact: true }).click();
    }
    await Promise.all([
      page.waitForResponse(response => response.url().includes('/api/mobile/dashboard') && response.request().method() === 'PATCH'),
      moveDown.click({ timeout: 10000 }),
    ]);
    assert.equal(fixture.courses[1].id, course.id);
    await page.screenshot({ path: path.join(output, 'student-courses-390.png') });
    if (v2) {
      await page.getByRole('button', { name: 'Done reordering', exact: true }).click();
      await moveDown.waitFor({ state: 'detached' });
    }
    await page.getByRole('button', { name: `Open course ${course.title}`, exact: true }).click();
    await page.getByRole('button', { name: 'Join Google Meet', exact: true }).waitFor();
    await page.goto(origin + '/student/courses/course-1?tab=PEOPLE');
    await page.getByRole('button', { name: 'Message instructor', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/student/feature'
      && url.searchParams.get('feature') === 'instructor-message'
      && url.searchParams.get('courseId') === course.id);
    await page.getByRole('button', { name: 'Open Message instructor', exact: true }).waitFor();
    await page.goBack();
    await page.getByRole('tab', { name: 'Classwork tab', exact: true }).click();
    await page.getByRole('button', { name: 'Classwork item Practice 1, QUIZ', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /^Classwork item / }).count(), 20);
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: /^Classwork item / }).count(), 20);
    await page.getByRole('button', { name: 'Previous page', exact: true }).click();
    // Capture an actual initial viewport; scrolling the horizontal tab into view
    // can scroll the browser document away from the native screen's heading.
    await page.goto(origin + '/student/courses/course-1?tab=CLASSWORK');
    await page.getByRole('button', { name: 'Classwork item Practice 1, QUIZ', exact: true }).waitFor();
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach(element => { if (element.scrollTop) element.scrollTop = 0; }); });
    const firstClasswork = await page.getByRole('button', { name: 'Classwork item Practice 1, QUIZ', exact: true }).boundingBox();
    assert.ok(firstClasswork && firstClasswork.y >= 0 && firstClasswork.y < 800, 'Original course navigation must leave classwork visible in the initial viewport');
    await page.screenshot({ path: path.join(output, 'course-390.png') });
    // V2 replaces the filter pills with one SegmentedControl ("Filter classwork" tablist).
    if (v2) await page.getByRole('tablist', { name: 'Filter classwork', exact: true }).getByRole('tab', { name: 'Materials', exact: true }).click();
    else await page.getByRole('button', { name: 'Filter Materials', exact: true }).click();
    const classworkEmptyTitle = page.getByText('No Classwork Found', { exact: true });
    await classworkEmptyTitle.waitFor();
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await classworkEmptyTitle.evaluate(title => {
        const content = title.parentElement;
        const card = content.parentElement.getBoundingClientRect();
        const centerX = (card.left + card.right) / 2;
        return Array.from(content.children).every(child => {
          const rect = child.getBoundingClientRect();
          return Math.abs((rect.left + rect.right) / 2 - centerX) < 1;
        });
      }), `Classwork empty state is not centered at ${width}px`);
    }
    await page.screenshot({ path: path.join(output, 'classwork-empty-390.png') });
    await page.goto(origin + '/student/courses/course-1?tab=STREAM');
    const meet = page.getByRole('button', { name: 'Join Google Meet', exact: true });
    await meet.waitFor();
    assert.equal(await meet.count(), 1, 'Plain announcements must not invent meeting actions');
    assert.equal(await page.getByRole('button', { name: 'Practical Labs', exact: true }).count(), 0);
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => localStorage.setItem('lumina_theme_pref', value), theme);
      await page.reload(); await meet.waitFor();
      for (const width of [320, 390, 768]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach(element => { if (element.scrollTop) element.scrollTop = 0; }); });
        const header = await page.getByTestId('course-page-header').boundingBox();
        assert.ok(header && header.height < 245, `Course header is too tall at ${width}`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.screenshot({ path: path.join(output, `course-stream-${theme}-${width}.png`) });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { window.__openedMeeting = ''; window.open = url => { window.__openedMeeting = String(url); return null; }; });
    await meet.click();
    await page.waitForFunction(() => window.__openedMeeting === 'https://meet.google.com/abc-defg-hij');
    await page.goto(origin + '/student/courses/course-1?tab=CLASSWORK');
    await page.getByRole('button', { name: 'Classwork item Practice 1, QUIZ', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Classwork item Practice 1, QUIZ', exact: true }).click();
    await page.getByRole('button', { name: 'Open Assessment', exact: true }).waitFor();
    assert.ok(page.url().includes('assessment'));
    await page.evaluate(() => localStorage.clear());
    Object.assign(user, { id: 'fixture-teacher', name: 'Professor Smith', role: 'PROFESSOR', email: 'professor@example.invalid' });
    await page.goto(origin);
    await page.getByLabel('Email or Student ID').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword1');
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.mouse.move(0, 0);
    await page.getByText(/^Signed in as /).waitFor({ state: 'hidden' });
    const facultyGreeting = page.getByText(/^Good (morning|afternoon|evening), Professor\.$/);
    await facultyGreeting.waitFor();
    await page.getByRole('button', { name: `Open course ${course.title}`, exact: true }).waitFor();
    assert.equal(await page.getByRole('tab').count(), 5);
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 }); await facultyGreeting.scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: path.join(output, `teacher-home-${width}.png`) });
    }
    await page.setViewportSize({ width: 320, height: 844 });
    await page.getByRole('tab', { name: 'Analytics tab', exact: true }).click();
    const roster = page.getByTestId('analytics-student-roster');
    const rows = roster.getByTestId('analytics-student-row');
    const nextStudents = roster.getByRole('button', { name: 'Next page', exact: true });
    await roster.getByText('1–20 of 43 students', { exact: true }).waitFor();
    assert.equal(await rows.count(), 20);
    assert.equal(await roster.getByText('Roster Student 01', { exact: true }).count(), 1);
    assert.equal(await roster.getByText('2 courses', { exact: true }).count(), 1);
    await nextStudents.click();
    await roster.getByText('21–40 of 43 students', { exact: true }).waitFor();
    assert.equal(await rows.count(), 20);
    await nextStudents.click();
    await roster.getByText('41–43 of 43 students', { exact: true }).waitFor();
    assert.equal(await rows.count(), 3);
    assert.equal(await nextStudents.isDisabled(), true);
    await page.getByRole('button', { name: `Show analytics for ${course.code}`, exact: true }).click();
    await roster.getByText('Class Student 01', { exact: true }).waitFor();
    assert.equal(await rows.count(), 3);
    assert.equal(await roster.getByText('Ungraded', { exact: true }).count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await roster.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, 'teacher-analytics-students-320.png') });
    await page.getByRole('tab', { name: 'Dashboard tab', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'To Grade', exact: true }).first().click();
    await page.getByRole('button', { name: `Open classwork for ${course.title}`, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close modal', exact: true }).last().click();
    await page.getByRole('button', { name: 'Requests', exact: true }).first().click();
    await page.getByRole('button', { name: `Open enrollment requests for ${course.title}`, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close modal', exact: true }).last().click();
    await page.getByRole('tab', { name: 'Classes tab', exact: true }).click();
    await page.goto(origin + '/teacher/courses');
    await checkReferenceCourseCard();
    await page.screenshot({ path: path.join(output, 'teacher-courses-390.png') });
    const editCover = page.getByRole('button', { name: `Customize cover for ${course.title}`, exact: true });
    // V2 shows card edit controls (cover, reorder) only after "Edit order"; that state resets on reload.
    async function revealCoverEditor() {
      if (!v2) return editCover.waitFor();
      await page.getByRole('button', { name: /^(Edit course order|Done reordering)$/ }).waitFor();
      if (await page.getByRole('button', { name: 'Edit course order', exact: true }).count()) await page.getByRole('button', { name: 'Edit course order', exact: true }).click();
      await editCover.waitFor();
    }
    await revealCoverEditor();
    await editCover.scrollIntoViewIfNeeded(); await editCover.click();
    await page.getByRole('tab', { name: 'Mobile thumbnail', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Save changes', exact: true }).isDisabled(), true);
    await page.screenshot({ path: path.join(output, 'teacher-mobile-image-editor-390.png') });
    for (const [id, label] of [['programming', 'Programming'], ['database', 'Database'], ['networking', 'Networking'], ['webdev', 'Web development'], ['cybersecurity', 'Cybersecurity']]) {
      const banner = page.getByRole('button', { name: `${label} mobile banner`, exact: true });
      await banner.scrollIntoViewIfNeeded(); await banner.click();
      await page.waitForFunction(() => { const img = document.querySelector('[data-testid="course-mobile-image-preview"] img'); return img && img.complete && img.naturalWidth > 0; }, undefined, { timeout: 15000 });
      assert.ok(await page.getByTestId('course-mobile-image-preview').locator('img').evaluate(img => img.complete && img.naturalWidth > 0), `${label} mobile artwork must decode`);
    }
    await page.getByRole('button', { name: 'Programming mobile banner', exact: true }).click();
    await page.getByTestId('course-mobile-image-preview').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, 'teacher-mobile-banner-selected-390.png') });
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.getByText('Class images', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(course.mobileCoverImage, '/course-banners/mobile/programming.svg');
    assert.equal(course.coverImage, '/course-banners/programming.svg');
    await checkReferenceCourseCard();
    await editCover.click();
    await page.getByRole('button', { name: 'Programming mobile banner', exact: true }).locator('img').evaluate(img => img.decode());
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose mobile photo', exact: true }).click();
    await (await chooser).setFiles(path.resolve('apps/mobile/assets/cdm-logo.png'));
    await page.getByRole('button', { name: 'Save changes', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.getByText('Class images', { exact: true }).waitFor({ state: 'hidden' });
    const mobileImage = course.mobileCoverImage;
    assert.match(mobileImage, /^\/api\/assets\/fixture-cover-upload-/);
    assert.equal(course.coverImage, '/course-banners/programming.svg', 'Mobile changes must preserve the wide web cover');
    await page.screenshot({ path: path.join(output, 'teacher-mobile-image-saved-390.png') });
    await editCover.click();
    await page.getByRole('tab', { name: 'Web cover', exact: true }).click();
    await page.getByRole('button', { name: 'Cybersecurity banner', exact: true }).click();
    await page.waitForFunction(() => Array.from(document.images).some(img => /\/course-banners\/cybersecurity\.[a-f0-9]+\.webp$/.test(img.src) && img.naturalWidth > 0));
    await page.screenshot({ path: path.join(output, 'teacher-cover-editor-390.png') });
    await page.getByRole('tab', { name: 'Mobile thumbnail', exact: true }).click();
    await page.getByTestId('course-mobile-image-preview').waitFor();
    await page.screenshot({ path: path.join(output, 'teacher-independent-images-390.png') });
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.getByText('Class images', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(course.coverImage, '/course-banners/cybersecurity.svg');
    assert.equal(course.mobileCoverImage, mobileImage, 'Web edits must preserve the mobile photo');
    await page.screenshot({ path: path.join(output, 'teacher-cover-saved-390.png') });
    await editCover.click();
    await page.getByRole('tab', { name: 'Web cover', exact: true }).click();
    await page.getByRole('button', { name: 'Remove web cover', exact: true }).click();
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.getByText('Class images', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(course.coverImage, '');
    assert.equal(course.mobileCoverImage, mobileImage);
    await editCover.click();
    await page.getByRole('button', { name: 'Use web cover on mobile', exact: true }).click();
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.getByText('Class images', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(course.mobileCoverImage, null, 'Resetting mobile restores inheritance without changing the web field');
    assert.equal(course.coverImage, '');
    await editCover.click();
    assert.equal(await page.getByRole('button', { name: 'Save changes', exact: true }).isDisabled(), true);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    for (const mode of ['light', 'dark']) {
      await page.evaluate(value => localStorage.setItem('lumina_theme_pref', value), mode);
      await page.reload();
      await revealCoverEditor(); await editCover.click();
      for (const width of [320, 390, 768]) {
        await page.setViewportSize({ width, height: 844 });
        for (const target of ['Mobile thumbnail', 'Web cover']) {
          await page.getByRole('tab', { name: target, exact: true }).click();
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
          const save = await page.getByRole('button', { name: 'Save changes', exact: true }).boundingBox();
          assert.ok(save && save.y >= 0 && save.y + save.height <= 844, 'Editor actions stay reachable');
          const title = await page.getByText('Class images', { exact: true }).boundingBox();
          assert.ok(title && title.y >= 0 && title.y + title.height <= 844, 'Editor heading stays visible');
          await page.screenshot({ path: path.join(output, `teacher-image-${target.startsWith('Mobile') ? 'mobile' : 'web'}-${mode}-${width}.png`) });
        }
      }
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
    await page.evaluate(() => localStorage.setItem('lumina_theme_pref', 'light'));
    await page.reload(); await revealCoverEditor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: `Open course ${course.title}`, exact: true }).click();
    await page.getByText(course.title, { exact: true }).last().waitFor();
    await page.getByRole('button', { name: 'Join Google Meet', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Practical Labs', exact: true }).count(), 0);
    await page.screenshot({ path: path.join(output, 'teacher-course-restored-390.png') });
    await page.getByRole('tab', { name: 'People tab', exact: true }).click();
    await page.getByRole('button', { name: "View Jamie Student's profile", exact: true }).click();
    // The mini profile card shows the bare student number beside the STUDENT pill, plus level details.
    const closeStudentProfile = page.getByRole('button', { name: 'Close profile card', exact: true });
    const jamieCard = page.getByLabel('Jamie Student mini profile', { exact: true });
    await jamieCard.getByText('SYNTHETIC-001', { exact: true }).waitFor();
    await jamieCard.getByText('student@example.invalid', { exact: true }).waitFor();
    await jamieCard.getByText('Level 3 · BRONZE', { exact: true }).waitFor();
    await closeStudentProfile.click();
    await jamieCard.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: "View Morgan Learner's profile", exact: true }).click();
    const morganCard = page.getByLabel('Morgan Learner mini profile', { exact: true });
    await morganCard.getByText('Morgan Learner', { exact: true }).waitFor();
    assert.equal(await morganCard.getByText('N/A', { exact: true }).count(), 0);
    assert.equal(await morganCard.getByText('SYNTHETIC-001', { exact: true }).count(), 0);
    await closeStudentProfile.click();
    await morganCard.waitFor({ state: 'detached' });
    await page.getByRole('tab', { name: 'Gradebook tab', exact: true }).click();
    // The course tab now renders the mobile gradebook (Students / Activities views) from the gradebook API,
    // with a link out to the full web gradebook.
    await page.getByRole('tablist', { name: 'Gradebook view', exact: true }).waitFor();
    await page.getByRole('button', { name: /^Jamie Student\. / }).waitFor();
    await page.getByRole('link', { name: 'Open the web gradebook', exact: true }).waitFor();
    assert.equal(requests.includes(`GET /api/courses/${course.id}/gradebook`), true);
    await page.screenshot({ path: path.join(output, 'teacher-gradebook-390.png') });
    await page.getByRole('tab', { name: 'Classwork tab', exact: true }).click();
    // V2 folds the three create buttons into one "Create classwork" row that opens an action sheet.
    const createClasswork = page.getByRole('button', { name: 'Create classwork', exact: true });
    if (v2) {
      await createClasswork.click();
      for (const name of ['Create Form Assessment', 'Add Task', 'Practical Labs']) await page.getByRole('button', { name, exact: true }).waitFor();
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.getByRole('button', { name: 'Add Task', exact: true }).waitFor({ state: 'detached' });
    } else for (const name of ['Create Form Assessment', 'Add Task', 'Practical Labs']) await page.getByRole('button', { name, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Manage Practice 2', exact: true }).click();
    await page.getByRole('button', { name: 'View Submissions', exact: true }).click();
    await page.waitForURL(/action=submissions/);
    await page.getByRole('button', { name: 'Open Submissions', exact: true }).waitFor();
    await page.goBack();
    await page.getByRole('button', { name: /^Quizzes/ }).click();
    assert.equal(await page.getByRole('button', { name: 'Open Practice 1', exact: true }).count(), 0);
    await page.getByRole('button', { name: /^Quizzes/ }).click();
    await page.getByRole('button', { name: 'Manage Practice 1', exact: true }).click();
    await page.getByRole('button', { name: 'Edit Classwork Item', exact: true }).click();
    await page.waitForURL(/action=edit/);
    await page.getByRole('button', { name: 'Open Classwork', exact: true }).waitFor();
    await page.goBack();
    if (v2) await createClasswork.click();
    await page.getByRole('button', { name: 'Create Form Assessment', exact: true }).click();
    await page.waitForURL(/action=form/);
    await page.goBack();
    await page.screenshot({ path: path.join(output, 'teacher-classwork-390.png') });
    await page.getByRole('tab', { name: 'Classes tab', exact: true }).click();
    await revealCoverEditor();
    await page.getByRole('tab', { name: 'More tab', exact: true }).click();
    await page.getByText('Instructor tools', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, 'teacher-more-390.png') });
    await page.getByTestId('ics-tools-sheet-v2').getByRole('button', { name: 'Manage Leaderboard', exact: true }).waitFor();
    await page.getByTestId('ics-tools-sheet-v2').getByRole('button', { name: 'Close tools menu', exact: true }).click();
    await page.getByRole('tab', { name: 'Dashboard tab', exact: true }).click();
    await facultyGreeting.scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Add Class', exact: true }).last().click();
    await page.getByRole('button', { name: 'Open Add Class', exact: true }).waitFor();
    assert.ok(page.url().includes('tool=create-class'));
    if (v2) {
      // Mounted transition: same browser session, actual ICS sign-out UI, then IBE.
      await page.goto(origin + '/teacher/dashboard');
      await page.getByTestId('ics-dashboard-v2').waitFor();
      await page.getByRole('tab', { name: 'More tab', exact: true }).click();
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await page.getByText('Welcome back.', { exact: true }).waitFor();
      assert.equal(await page.getByTestId('ics-tools-sheet-v2').count(), 0);
      assert.equal(await page.getByTestId('ics-dashboard-v2').count(), 0);
      assert.ok(!(await page.getByText('Welcome back.', { exact: true }).evaluate(element => getComputedStyle(element).fontFamily)).includes('Manrope'));
      await page.getByRole('tab', { name: 'Institute of Business and Entrepreneurship', exact: true }).click();
      await page.getByLabel('Email or Student ID').fill('student@example.invalid');
      await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword1');
      await page.getByRole('checkbox').click();
      await page.getByRole('button', { name: 'Sign In', exact: true }).click();
      await page.getByRole('tab', { name: 'Dashboard tab', exact: true }).waitFor();
      assert.equal(await page.getByTestId('ics-dashboard-v2').count(), 0);
      assert.equal(await page.getByTestId('ics-tab-bar-v2').count(), 0);
    }
    assert.equal(errors.length, 0, JSON.stringify(errors));
    assert.deepEqual(appIssues, [], 'App issues found during the smoke run');
    process.stdout.write(JSON.stringify({ result: 'passed', platform: 'Expo Web fixtures', roles: ['STUDENT', 'PROFESSOR'], viewports: [320, 390, 768], visibleTabs: 5, boundedCourseRows: 20, requests, screenshots: output }) + '\n');
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    process.stderr.write(JSON.stringify({ errors, appIssues, url: page.url() }) + '\n');
    throw error;
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

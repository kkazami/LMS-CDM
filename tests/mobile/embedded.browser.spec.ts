import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';

const require = createRequire(path.resolve('package.json'));
const { build } = require(require.resolve('esbuild', { paths: [path.dirname(require.resolve('tsx'))] }));
const web = createRequire(path.resolve('apps/web/package.json'));
const output = path.resolve('tmp/mobile-embedded-review');
let script = '', css = '';
const author = { id: null, name: 'Anonymous Student', role: 'STUDENT', isAnonymous: true, isSelf: true };
const post = { id: 'post-1', title: 'How should we organize a capstone project with a long course title?', body: '<p>A detailed question with a long URL: https://example.invalid/very/long/path/that/should/wrap/inside/the/content.</p>', postType: 'QUESTION', status: 'OPEN', isAnonymous: true, authorId: 'student', instituteId: 'ics', viewCount: 3, voteCount: 0, answerCount: 0, isPinned: false, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', author, tags: [{ id: 'tag', name: 'Academic Advice', slug: 'academic-advice', description: '', category: 'General', postCount: 1 }], answers: [], comments: [{ id: 'comment-1', postId: 'post-1', authorId: 'student', body: 'Keep the milestones and responsibilities clear for everyone.', createdAt: '2026-11-01T00:00:00Z', author: { ...author, id: 'student', name: 'Jamie Rivera', isAnonymous: false } }] };

test.beforeAll(async () => {
  const result = await build({ stdin: { contents: `
    import React, {useState} from 'react'; import {createRoot} from 'react-dom/client';
    import Feed from './apps/web/src/features/knowledge-exchange/components/KxFeedPage';
    import Detail from './apps/web/src/features/knowledge-exchange/components/KxPostDetail';
    import Ask from './apps/web/src/features/knowledge-exchange/components/KxAskForm';
    import Edit from './apps/web/src/features/knowledge-exchange/components/KxEditForm';
    import Tags from './apps/web/src/features/knowledge-exchange/components/KxTagBrowser';
    import {Primer} from './apps/web/src/features/interactive-activities/ohmward/components/Primer';
    import {Banner} from './apps/web/src/features/interactive-activities/ohmward/components/Shared';
    import GradeEvaluationModal from './apps/web/src/components/courses/GradeEvaluationModal';
    const mode = new URL(location.href).searchParams.get('mode');
    const post = window.fixturePost;
    function GradeFixture() {
      const [open, setOpen] = useState(true);
      const fromGradebook = new URLSearchParams(location.search).get('from') === 'gradebook';
      return open ? <GradeEvaluationModal submission={window.fixtureSubmission} maxPoints={40} instituteCode="ics" courseId="course" itemId="activity" showSubmissionsLink={fromGradebook} onClose={() => setOpen(false)} onGraded={() => {}}/> : <p>Dialog closed</p>;
    }
    const views = {
      feed: <Feed instituteCode="ics" currentUserId="student"/>,
      detail: <div className="px-4 py-8"><Detail post={post} instituteCode="ics" currentUserId="student" currentUserRole="STUDENT" currentUserName="Jamie Rivera"/></div>,
      ask: <div className="px-4 py-8"><Ask availableTags={post.tags} instituteCode="ics"/></div>,
      edit: <div className="px-4 py-8"><Edit post={post} availableTags={post.tags} instituteCode="ics"/></div>,
      tags: <div className="px-4 py-8"><Tags tags={post.tags} instituteCode="ics" canCreateTag/></div>,
    };
    createRoot(document.getElementById('root')).render(mode==='grade' ? <GradeFixture/> : mode==='ohmward' ? <div className="ohmward"><Banner/><Primer/></div> : <div data-knowledge-exchange>{views[mode]}</div>);
  `, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, define: { 'process.env': JSON.stringify({ NODE_ENV: 'development' }) }, logLevel: 'silent', loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' }, outdir: 'tmp/embedded-bundle', jsx: 'automatic', tsconfig: 'apps/web/tsconfig.json', nodePaths: [path.resolve('apps/web/node_modules')],
    plugins: [{ name: 'next-browser-adapters', setup(b: any) {
      b.onResolve({ filter: /^next\/(link|navigation|dynamic)$|^@\/lib\/theme-context$|\/classwork\/\[itemId\]\/actions$/ }, ({ path: name }: any) => ({ path: name, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path: name }: any) => ({ loader: 'tsx', resolveDir: path.resolve('apps/web'), contents:
        name === 'next/link' ? 'export default function Link({children,...props}){return <a {...props}>{children}</a>}' :
        name === 'next/navigation' ? 'export const useParams=()=>({institute:"ics"});export const useRouter=()=>({push:path=>window.destination=path,refresh(){}});export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);' :
        name === 'next/dynamic' ? 'export default function dynamic(){return function LazyEditor(){return null}}' :
        name.endsWith('/actions') ? 'export async function returnGrade(_id, grade){window.returnedGrade=grade;return {success:true}}' :
        'export const useTheme=()=>({themeMode:document.documentElement.dataset.theme||"light"});' }));
    } }],
  });
  script = result.outputFiles.find((file: any) => file.path.endsWith('.js')).text;
  const compiled = await web('postcss')([web('@tailwindcss/postcss')({ base: path.resolve('apps/web') })]).process(await fs.readFile('apps/web/src/app/globals.css', 'utf8'), { from: path.resolve('apps/web/src/app/globals.css') });
  css = compiled.css + '\n' + await fs.readFile('apps/web/src/features/interactive-activities/ohmward/components/ohmward.css', 'utf8') + '\n' + result.outputFiles.filter((file: any) => file.path.endsWith('.css')).map((file: any) => file.text).join('\n');
  await fs.mkdir(output, { recursive: true });
  const nativeFixture = path.resolve('tmp/native-embedded-fixtures');
  await fs.mkdir(nativeFixture, { recursive: true });
  await fs.writeFile(path.join(nativeFixture, 'embedded.js'), script);
  await fs.writeFile(path.join(nativeFixture, 'embedded.css'), css);
  await fs.writeFile(path.join(nativeFixture, 'post.json'), JSON.stringify(post));
});

test('grading dialog contains long attachments and scrolls vertically at phone widths', async ({ page }) => {
  const fileName = `${'LongAttachmentName'.repeat(8)}.docx`;
  const submission = {
    id: 'fixture-work', status: 'RETURNED', grade: 35, isReturned: true,
    submittedAt: '2026-11-01T00:00:00Z',
    student: { id: 'student', name: 'Synthetic Student', email: 'student@example.invalid' },
    attachments: [{ id: 'file', url: '/api/assets/sample', type: 'FILE', fileName }],
  };
  await page.route('http://localhost/**', route => route.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width"><main id="root"></main>' }));
  for (const [width, height] of [[320, 500], [390, 700], [1100, 760]]) {
    await page.setViewportSize({ width, height });
    const fromGradebook = width === 1100;
    await page.goto(`http://localhost/ics/workspace?mode=grade${fromGradebook ? '&from=gradebook' : ''}`);
    await page.addStyleTag({ content: css });
    await page.evaluate(({ submission, post }) => {
      document.documentElement.dataset.nativeFeature = innerWidth < 768 ? 'true' : 'false';
      (window as any).fixtureSubmission = submission;
      (window as any).fixturePost = post;
    }, { submission, post });
    await page.addScriptTag({ content: script });
    const dialog = page.getByRole('dialog', { name: 'Grade Submission' });
    const file = dialog.getByRole('link', { name: new RegExp(fileName) });
    const grade = dialog.getByRole('spinbutton', { name: 'Grade' });
    const submit = dialog.getByRole('button', { name: 'Return grade' });
    await expect(file).toBeVisible();
    const submissionsLink = dialog.getByRole('link', { name: 'View all class submissions' });
    if (fromGradebook) await expect(submissionsLink).toHaveAttribute('href', '/ics/courses/course/classwork/activity/submissions');
    else await expect(submissionsLink).toHaveCount(0);
    await expect(grade).toHaveValue('35');
    const bounds = (await dialog.boundingBox())!;
    for (const element of [file, grade, submit]) {
      const box = (await element.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(bounds.x);
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
    }
    const body = await file.evaluate(node => {
      const container = node.closest('.overflow-y-auto')!;
      return { horizontal: container.scrollWidth - container.clientWidth, vertical: container.scrollHeight - container.clientHeight };
    });
    expect(body.horizontal).toBeLessThanOrEqual(1);
    if (width === 320) expect(body.vertical).toBeGreaterThan(0);
    await grade.fill('36');
    await submit.click();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).returnedGrade)).toBe(36);
  }
});

test('Knowledge Exchange images load in the feed, thread and full-size preview', async ({ page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTMkAAAAASUVORK5CYII=', 'base64');
  const fixture = {
    ...post,
    body: 'Here is the diagram.\n\n![Question diagram](/api/assets/question-picture)',
    answers: [{ id: 'answer-1', postId: post.id, authorId: 'peer', body: '<p><img src="/api/assets/answer-picture" alt="Answer diagram"></p>', author, voteCount: 0, isAccepted: false, isVerified: false, createdAt: post.createdAt, comments: [] }],
    comments: [{ ...post.comments[0], body: 'Here is my screenshot.\n\n![Comment screenshot](/api/assets/comment-picture)' }],
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('http://localhost/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/assets/')) {
      return url.searchParams.get('inline') === '1'
        ? route.fulfill({ contentType: 'image/png', headers: { 'Content-Disposition': 'inline' }, body: png })
        : route.fulfill({ status: 404 });
    }
    if (url.pathname.startsWith('/api/knowledge-exchange/posts')) return route.fulfill({ json: { posts: [fixture], pagination: { totalPages: 1 } } });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width"><main id="root"></main>' });
  });

  for (const mode of ['feed', 'detail']) {
    await page.goto(`http://localhost/ics/workspace?mode=${mode}`);
    await page.addStyleTag({ content: css });
    await page.evaluate(data => {
      document.documentElement.dataset.nativeFeature = 'true';
      (window as any).fixturePost = data;
    }, fixture);
    await page.addScriptTag({ content: script });
    const labels = mode === 'feed' ? ['Question diagram'] : ['Question diagram', 'Answer diagram', 'Comment screenshot'];
    for (const label of labels) {
      const picture = page.getByRole('img', { name: label });
      await picture.scrollIntoViewIfNeeded();
      await expect.poll(() => picture.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBe(1);
    }
  }

  for (const label of ['Question diagram', 'Answer diagram', 'Comment screenshot']) {
    await page.getByRole('img', { name: label }).click();
    const preview = page.getByRole('dialog');
    await expect(preview.getByRole('img', { name: label })).toBeVisible();
    await expect(preview.getByRole('link')).toHaveAttribute('href', /\/api\/assets\/[^?]+\?inline=1$/);
    await page.keyboard.press('Escape');
    await expect(preview).toHaveCount(0);
  }
});

for (const width of [320, 390, 768]) for (const dark of [false, true]) test(`embedded workspaces fit ${width}px in ${dark ? 'dark' : 'light'} mode`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => { errors.push(error.message); process.stderr.write('Workspace runtime: ' + error.message + '\n'); });
  await page.setViewportSize({ width, height: 844 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    if (url.pathname.startsWith('/api/knowledge-exchange/posts')) return route.fulfill({ json: { posts: [{ ...thread, topAnswer: thread.answers[0] }], pagination: { totalPages: 1 } } });
    if (url.pathname === '/api/knowledge-exchange/vote') return route.fulfill({ json: { voteCount: 0 } });
    if (url.pathname === '/api/github/repos/link') return route.fulfill({ json: [] });
    if (url.pathname === '/api/ohmward/primer/complete') return route.fulfill({ json: { success: true } });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="root" style="padding:16px"></main></body></html>' });
  });
  const thread = {
    ...post,
    tags: [...post.tags, { id: 'writing', name: 'Technical Writing', slug: 'technical-writing', description: '', category: 'General', postCount: 1 }],
    answerCount: 1,
    answers: [{
      id: 'answer-1', postId: post.id, authorId: 'peer', body: 'Start with a short list of shared milestones.',
      author: { ...author, name: 'Anonymous Instructor', role: 'PROFESSOR', isSelf: false },
      voteCount: 1, userVote: 1, isAccepted: true, isVerified: true, verifierName: 'Professor Morgan Rivera',
      createdAt: post.createdAt, comments: [{ ...post.comments[0], id: 'answer-comment', body: 'This also works for our group.' }],
    }],
  };
  for (const mode of ['feed', 'detail', 'ask', 'edit', 'tags', 'ohmward']) {
    await page.goto(`http://localhost/ics/workspace?mode=${mode}`);
    await page.addStyleTag({ content: css + 'body{font-family:Arial,sans-serif;--font-cdm-body:Arial}html,body{margin:0}' });
    await page.evaluate(({ dark, post }) => { document.body.dataset.institute = 'ics'; document.documentElement.dataset.nativeFeature = 'true'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.classList.toggle('dark', dark); (window as any).fixturePost = post; }, { dark, post: thread });
    await page.addScriptTag({ content: script });
    if (mode === 'feed') {
      await expect(page.getByRole('link', { name: post.title })).toBeVisible();
      if (width < 640) {
        await expect(page.locator('[data-kx-card-layout]')).toHaveCSS('flex-direction', 'column-reverse');
        const preview = page.getByRole('link', { name: /Top Answer Accepted Anonymous Instructor/ });
        const label = preview.getByText('Top Answer', { exact: true });
        const badge = preview.getByText('Accepted', { exact: true });
        await expect(badge).toHaveCSS('white-space', 'nowrap');
        const labelBox = (await label.boundingBox())!;
        const badgeBox = (await badge.boundingBox())!;
        const authorBox = (await preview.getByText('Anonymous Instructor', { exact: true }).boundingBox())!;
        expect(badgeBox.x).toBeGreaterThan(labelBox.x + labelBox.width);
        expect(authorBox.y).toBeGreaterThanOrEqual(badgeBox.y + badgeBox.height);
      }
      const links = page.getByRole('navigation', { name: 'Knowledge Exchange sections' }).locator('div').first().locator('a');
      const boxes = await links.evaluateAll(nodes => nodes.map(node => ({ y: node.getBoundingClientRect().y, height: node.getBoundingClientRect().height })));
      expect(new Set(boxes.map(box => box.y)).size).toBe(1);
      expect(boxes.every(box => box.height >= 48)).toBe(true);
      expect((await page.getByRole('combobox', { name: 'Sort questions' }).boundingBox())!.height).toBeGreaterThanOrEqual(48);
      await page.getByRole('button', { name: 'Answered', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Answered', exact: true })).toHaveAttribute('aria-pressed', 'true');
    } else if (mode === 'detail') {
      await expect(page.getByRole('heading', { name: post.title })).toBeVisible();
      await expect(page.getByText(post.comments[0].body, { exact: true })).toBeVisible();
      const answer = page.locator('[data-kx-answer]');
      await expect(answer.getByText('Anonymous Instructor', { exact: true })).toBeVisible();
      await expect(answer.getByText('Instructor Verified')).toBeVisible();
      await expect(answer.getByText('This also works for our group.')).toBeVisible();
      if (width < 640) {
        await expect(page.locator('[data-kx-post-body] > [data-kx-vote]')).toHaveCSS('flex-direction', 'row');
        await expect(answer.locator('[data-kx-answer-body]')).toHaveCSS('flex-direction', 'column');
        await expect(answer.locator('[data-kx-comment-composer]')).toHaveCSS('display', 'block');
        const answerVote = answer.locator('[data-kx-answer-body] > [data-kx-vote]');
        await expect(answerVote.getByRole('button', { name: 'Upvote', exact: true })).toHaveAttribute('aria-pressed', 'true');
        await answerVote.getByRole('button', { name: 'Downvote', exact: true }).click();
        await expect(answerVote.getByRole('button', { name: 'Downvote', exact: true })).toHaveAttribute('aria-pressed', 'true');
        const composerControls = await answer.locator('[data-kx-composer-actions] button').evaluateAll(buttons =>
          buttons.map(button => button.getBoundingClientRect().top));
        expect(new Set(composerControls).size).toBe(1);
      }
    } else if (mode === 'ask' || mode === 'edit') {
      const editor = page.locator('[data-kx-editor]');
      await expect(editor.locator('textarea')).toBeVisible();
      if (width < 640) await expect(editor.locator('[data-kx-editor-tools]')).toHaveCSS('display', 'grid');
      await editor.locator('textarea').fill('A short draft for the mobile layout test.');
      await editor.getByRole('button', { name: 'Preview', exact: true }).click();
      await expect(editor.getByText('A short draft for the mobile layout test.')).toBeVisible();
      if (mode === 'ask' && width < 640) {
        await page.getByPlaceholder(/Search tags/).fill('Academic');
        await page.getByRole('button', { name: /Academic Advice/ }).click();
        await page.getByPlaceholder('Add another tag...').focus();
        const option = page.getByRole('button', { name: /Technical Writing/ });
        await expect(option).toBeVisible();
        const box = (await option.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await option.click();
      }
    } else if (mode === 'tags') {
      await expect(page.getByRole('heading', { name: 'Tags Directory' })).toBeVisible();
      await page.getByRole('button', { name: 'Create Tag', exact: true }).click();
      const panel = page.locator('[data-kx-dialog-panel]');
      await expect(panel).toBeVisible();
      if (width < 640) await expect(panel).toHaveCSS('overflow-y', 'auto');
    } else {
      await page.screenshot({ path: path.join(output, `ohmward-entry-${width}-${dark ? 'dark' : 'light'}.png`) });
      await page.getByLabel('Ambient light', { exact: true }).fill('20');
      await expect(page.getByRole('status').filter({ hasText: 'ON' })).toBeVisible();
      await page.getByRole('button', { name: 'Switch closed' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'OFF' })).toBeVisible();
      for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('button', { name: 'Start my journey' }).click();
      await expect.poll(() => page.evaluate(() => (window as any).destination)).toBe('/ics/activities/ohmward/modules/circuitry');
    }
    if (width < 640 && (mode === 'feed' || mode === 'detail')) {
      expect(await page.locator('[data-kx-vote]').evaluateAll(votes => votes.every(vote => {
        const [up, count, down] = Array.from(vote.children, child => child.getBoundingClientRect());
        const centerY = (rect: DOMRect) => rect.top + rect.height / 2;
        const arrowsCentered = Array.from(vote.querySelectorAll('button')).every(button => {
          const box = button.getBoundingClientRect();
          const arrow = button.querySelector('svg')!.getBoundingClientRect();
          return box.width === 44 && box.height === 44
            && Math.abs(arrow.left + arrow.width / 2 - box.left - box.width / 2) < 1
            && Math.abs(centerY(arrow) - centerY(box)) < 1;
        });
        return arrowsCentered && Math.abs(centerY(up) - centerY(count)) < 1 && Math.abs(centerY(down) - centerY(count)) < 1;
      }))).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    if (mode === 'ohmward') await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, `${mode}-${width}-${dark ? 'dark' : 'light'}.png`), fullPage: true });
  }
  expect(errors).toEqual([]);
});

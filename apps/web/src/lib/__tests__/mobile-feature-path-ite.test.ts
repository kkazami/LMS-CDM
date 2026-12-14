import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { mobileFeaturePath } from '../mobile-feature-path';

const ALLOWED_ITE_PATHS = [
  '/ite/nursery-library',
  '/ite/matatag',
  '/ite/ict-lab',
  '/ite/visual-kit',
  '/ite/lesson-plans',
] as const;

test('mobileFeaturePath allows only the 5 exact ITE program-tool paths', () => {
  for (const allowed of ALLOWED_ITE_PATHS) {
    assert.equal(mobileFeaturePath(allowed), allowed);
  }
});

test('mobileFeaturePath rejects every other /ite/ path and query/hash/encoding tricks', () => {
  const rejectedIte = [
    '/ite',
    '/ite/',
    '/ite/dashboard',
    '/ite/courses',
    '/ite/tasks',
    '/ite/meetings',
    '/ite/lecture-videos',
    '/ite/admin',
    '/ite/settings',
    '/ite/nursery-library/',
    '/ite/nursery-library/extra',
    '/ite/matatag?grade=4',
    '/ite/ict-lab?module=code-playground',
    '/ite/visual-kit#heart',
    '/ite/lesson-plans?topic=https://evil.invalid',
    '/ite/lesson-plans?returnTo=//evil.invalid',
    '/ite/nursery-library%2f..',
    '/ite/nursery-library%2Fextra',
    '/ite/%2e%2e/ics/help',
    '/ite/matatag/../ics/help',
    '/ite/ict-lab\\@evil.invalid',
    '/ite/visual-kit\n',
    '/ite/lesson-plans ',
  ];

  for (const value of rejectedIte) {
    assert.equal(mobileFeaturePath(value), null, `Expected null for "${value}"`);
  }
});

test('mobileFeaturePath rejects malicious returnTo values and preserves ICS and IBE behavior', () => {
  const malicious = [
    null,
    '',
    'https://evil.invalid/ite/matatag',
    'http://evil.invalid/ite/matatag',
    '//evil.invalid/ite/matatag',
    '///evil.invalid/ite/matatag',
    'javascript:alert(1)',
    '/../ite/matatag',
    '/%2e%2e/ite/matatag',
    '/api/auth/logout',
  ];
  for (const value of malicious) {
    assert.equal(mobileFeaturePath(value), null, `Expected null for "${String(value)}"`);
  }

  // ICS and IBE behavior remains intact
  assert.equal(mobileFeaturePath('/ics/help'), '/ics/help');
  assert.equal(mobileFeaturePath('/ics/leaderboards?courseId=c1'), '/ics/leaderboards?courseId=c1');
  assert.equal(mobileFeaturePath('/ics/tasks?view=notes'), '/ics/tasks?view=notes');
  assert.equal(mobileFeaturePath('/ics/tasks'), null);
  assert.equal(mobileFeaturePath('/ibe/business-plan/plan_1?tab=overview#summary'), '/ibe/business-plan/plan_1?tab=overview#summary');
  assert.equal(mobileFeaturePath('/ibe/knowledge-exchange'), null);
});

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
const rootRequire = createRequire(path.join(repoRoot, 'package.json'));
const webRequire = createRequire(path.join(repoRoot, 'apps/web/package.json'));
const { build } = rootRequire(rootRequire.resolve('esbuild', { paths: [path.dirname(rootRequire.resolve('tsx'))] }));

test('mobile-session enforces strict institute prefix mapping for ITE, ICS, and IBE', async () => {
  const token = 'synthetic_ite_mobile_session_token_12345';
  const state = {
    enrolled: true,
    role: 'STUDENT',
    institute: 'ite',
  };

  const bundle = await build({
    entryPoints: [path.join(repoRoot, 'apps/web/src/app/api/auth/mobile-session/route.ts')],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    tsconfig: path.join(repoRoot, 'apps/web/tsconfig.json'),
    external: ['next/server'],
    plugins: [
      {
        name: 'session-boundaries',
        setup(builder: { onResolve: Function; onLoad: Function }) {
          builder.onResolve(
            { filter: /^@\/lib\/(auth-session|student-access)$/ },
            ({ path: name }: { path: string }) => ({ path: name, namespace: 'test' })
          );
          builder.onLoad({ filter: /.*/, namespace: 'test' }, ({ path: name }: { path: string }) => ({
            contents: name.endsWith('auth-session')
              ? `export const bearerToken = header => /^Bearer ([A-Za-z0-9_-]{16,512})$/i.exec(header || '')?.[1] || null;
                 export async function validateSessionToken(token) {
                   return token === '${token}'
                     ? { expiresAt: new Date('2030-01-01'), user: { role: globalThis.state.role, institute: { code: globalThis.state.institute } } }
                     : null;
                 }`
              : 'export async function needsClassEnrollment() { return !globalThis.state.enrolled; }',
          }));
        },
      },
    ],
  });

  const mod = { exports: {} as { GET: (request: Request) => Promise<Response> } };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module: mod,
    exports: mod.exports,
    require: webRequire,
    state,
    Request,
    Response,
    URL,
    process: { env: { NODE_ENV: 'production' } },
  });

  const get = (returnTo: string, bearer: string | null = token) =>
    mod.exports.GET(
      new Request(
        'https://lms.example.invalid/api/auth/mobile-session?returnTo=' + encodeURIComponent(returnTo),
        { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} }
      )
    );

  // 1. Enrolled ITE student can open all 5 allowed ITE program-tool paths
  for (const target of ALLOWED_ITE_PATHS) {
    const res = await get(target);
    assert.equal(res.status, 303, `Expected 303 for ${target}`);
    assert.equal(res.headers.get('location'), `https://lms.example.invalid${target}`);
    assert.ok(res.headers.get('set-cookie')?.includes('HttpOnly'));
  }

  // 2. ITE user is rejected for ICS and IBE paths (403, no cookie)
  for (const foreignTarget of ['/ics/help', '/ibe/hall-of-fame']) {
    const res = await get(foreignTarget);
    assert.equal(res.status, 403, `Expected 403 for ITE -> ${foreignTarget}`);
    assert.equal(res.headers.get('set-cookie'), null);
  }

  // 3. ICS and IBE users are rejected for ITE paths (403, no cookie), while their own paths still work
  state.institute = 'ics';
  for (const iteTarget of ALLOWED_ITE_PATHS) {
    const res = await get(iteTarget);
    assert.equal(res.status, 403, `Expected 403 for ICS -> ${iteTarget}`);
    assert.equal(res.headers.get('set-cookie'), null);
  }
  assert.equal((await get('/ics/help')).status, 303);

  state.institute = 'ibe';
  for (const iteTarget of ALLOWED_ITE_PATHS) {
    const res = await get(iteTarget);
    assert.equal(res.status, 403, `Expected 403 for IBE -> ${iteTarget}`);
    assert.equal(res.headers.get('set-cookie'), null);
  }
  assert.equal((await get('/ibe/hall-of-fame')).status, 303);

  // 4. Disallowed /ite/ paths and malicious returnTo values return 400
  state.institute = 'ite';
  for (const bad of ['/ite/dashboard', '/ite/matatag?x=1', 'https://evil.invalid/ite/matatag', '//evil.invalid/ite/matatag', '/ite/%2e%2e/ics/help']) {
    const res = await get(bad);
    assert.equal(res.status, 400, `Expected 400 for ${bad}`);
    assert.equal(res.headers.get('set-cookie'), null);
  }

  // 5. Unenrolled or unauthorized role is rejected (403)
  state.enrolled = false;
  assert.equal((await get('/ite/matatag')).status, 403);
  state.enrolled = true;
  state.role = 'ADMIN';
  assert.equal((await get('/ite/matatag')).status, 403);
});

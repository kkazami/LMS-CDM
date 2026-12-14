import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  DEFAULT_ITE_OWL_SPOT,
  ITE_OWL_SIZE,
  clampOwlPosition,
  computeOwlBounds,
  isIteOwlUser,
  iteOwlHiddenStorageKey,
  iteOwlOwnerKey,
  iteOwlSpotStorageKey,
  parseOwlSpot,
  reconcileOwlChatOwner,
  serializeOwlSpot,
  snapOwlToEdge,
  spotToCoordinates,
} from '../../apps/mobile/src/lib/ite-owl-geometry';

test('isIteOwlUser allows only ITE students, teachers, and professors', () => {
  assert.equal(isIteOwlUser({ id: 'u1', role: 'STUDENT', institute: { code: 'ite' } }), true);
  assert.equal(isIteOwlUser({ id: 'u2', role: 'TEACHER', institute: { code: 'ITE' } }), true);
  assert.equal(isIteOwlUser({ id: 'u3', role: 'PROFESSOR', institute: { code: ' ite ' } }), true);

  // Blocked: ITE admins and unknown roles
  assert.equal(isIteOwlUser({ id: 'u4', role: 'ADMIN', institute: { code: 'ite' } }), false);
  assert.equal(isIteOwlUser({ id: 'u5', role: 'SUPER_USER', institute: { code: 'ite' } }), false);
  assert.equal(isIteOwlUser({ id: 'u6', role: 'PARENT', institute: { code: 'ite' } }), false);
  assert.equal(isIteOwlUser({ id: 'u7', role: '', institute: { code: 'ite' } }), false);

  // Blocked: ICS, IBE, unknown institute, and logged-out users
  assert.equal(isIteOwlUser({ id: 'u8', role: 'STUDENT', institute: { code: 'ics' } }), false);
  assert.equal(isIteOwlUser({ id: 'u9', role: 'PROFESSOR', institute: { code: 'ics' } }), false);
  assert.equal(isIteOwlUser({ id: 'u10', role: 'STUDENT', institute: { code: 'ibe' } }), false);
  assert.equal(isIteOwlUser({ id: 'u11', role: 'TEACHER', institute: { code: 'ibe' } }), false);
  assert.equal(isIteOwlUser({ id: 'u12', role: 'STUDENT', institute: { code: '' } }), false);
  assert.equal(isIteOwlUser(null), false);
  assert.equal(isIteOwlUser(undefined), false);
});

test('storage keys and owner keys are strictly scoped by institute and user id', () => {
  assert.equal(
    iteOwlOwnerKey({ id: 'stu-1', role: 'STUDENT', institute: { code: 'ITE' } }),
    'ite:stu-1'
  );
  assert.equal(
    iteOwlOwnerKey({ id: 'stu-1', role: 'STUDENT', institute: { code: 'ics' } }),
    null
  );
  assert.equal(iteOwlSpotStorageKey('ITE', 'stu-1'), 'ite_owl_spot_ite_stu-1');
  assert.equal(iteOwlHiddenStorageKey('ITE', 'stu-1'), 'ite_owl_hidden_ite_stu-1');
  assert.notEqual(
    iteOwlSpotStorageKey('ite', 'stu-1'),
    iteOwlSpotStorageKey('ite', 'stu-2')
  );
});

test('clampOwlPosition keeps the owl inside safe areas, below the header, and above the floating tab bar', () => {
  const bounds = computeOwlBounds({
    width: 390,
    height: 844,
    insetTop: 47,
    insetLeft: 0,
    insetRight: 0,
    tabBarClearance: 100,
    size: ITE_OWL_SIZE,
  });

  // Top-left overflow clamps to minX, minY
  const topLeft = clampOwlPosition(-50, 0, bounds);
  assert.equal(topLeft.x, bounds.minX);
  assert.equal(topLeft.y, bounds.minY);
  assert.ok(topLeft.y >= 47 + 64);

  // Bottom-right overflow clamps to maxX, maxY (strictly above floating tab bar)
  const bottomRight = clampOwlPosition(999, 999, bounds);
  assert.equal(bottomRight.x, bounds.maxX);
  assert.equal(bottomRight.y, bounds.maxY);
  assert.ok(bottomRight.y + ITE_OWL_SIZE <= 844 - 100 - 12);
});

test('snapOwlToEdge snaps to nearest edge and preserves clamped vertical ratio across round-trips', () => {
  const bounds = computeOwlBounds({
    width: 400,
    height: 800,
    insetTop: 44,
    insetLeft: 0,
    insetRight: 0,
    tabBarClearance: 96,
  });

  // Left half snaps to left edge
  const snappedLeft = snapOwlToEdge(40, 350, bounds);
  assert.equal(snappedLeft.side, 'left');
  assert.equal(snappedLeft.x, bounds.minX);
  assert.equal(snappedLeft.y, 350);
  assert.ok(snappedLeft.ratio > 0 && snappedLeft.ratio < 1);

  // Right half snaps to right edge
  const snappedRight = snapOwlToEdge(260, 500, bounds);
  assert.equal(snappedRight.side, 'right');
  assert.equal(snappedRight.x, bounds.maxX);
  assert.equal(snappedRight.y, 500);

  // Serialize / parse round-trip
  const parsed = parseOwlSpot(serializeOwlSpot(snappedRight));
  assert.equal(parsed.side, 'right');
  assert.ok(Math.abs(parsed.ratio - snappedRight.ratio) < 0.001);

  // Coordinates restored from saved spot remain clamped
  const restored = spotToCoordinates(parsed, bounds);
  assert.equal(restored.x, bounds.maxX);
  assert.ok(Math.abs(restored.y - 500) <= 1);

  // Invalid stored strings fall back safely to default spot
  assert.deepEqual(parseOwlSpot(null), DEFAULT_ITE_OWL_SPOT);
  assert.deepEqual(parseOwlSpot('invalid:NaN'), DEFAULT_ITE_OWL_SPOT);
  assert.deepEqual(parseOwlSpot('center:0.5'), DEFAULT_ITE_OWL_SPOT);
});

test('reconcileOwlChatOwner clears in-memory chat history on logout and account switch', () => {
  const history = [
    { id: '1', role: 'user', text: 'What is due this week?' },
    { id: '2', role: 'bot', text: 'You have 1 assignment due Friday.' },
  ];

  // Same user retains in-memory messages
  const sameUser = reconcileOwlChatOwner('ite:user-1', 'ite:user-1', history);
  assert.equal(sameUser.cleared, false);
  assert.equal(sameUser.messages.length, 2);

  // Account switch clears messages immediately
  const switched = reconcileOwlChatOwner('ite:user-1', 'ite:user-2', history);
  assert.equal(switched.cleared, true);
  assert.equal(switched.ownerKey, 'ite:user-2');
  assert.deepEqual(switched.messages, []);

  // Logout clears messages immediately
  const loggedOut = reconcileOwlChatOwner('ite:user-1', null, history);
  assert.equal(loggedOut.cleared, true);
  assert.equal(loggedOut.ownerKey, null);
  assert.deepEqual(loggedOut.messages, []);
});

test('dev preview switcher is removed and ChatbotFAB checks ITE before ICS/IBE hooks', () => {
  const owlSource = readFileSync(
    resolve(process.cwd(), 'apps/mobile/src/components/ite/IteLazyOwl.tsx'),
    'utf8'
  );
  assert.equal(owlSource.includes('IteLazyOwlDevPreview'), false);
  assert.equal(owlSource.includes('__DEV__'), false);

  const fabSource = readFileSync(
    resolve(process.cwd(), 'apps/mobile/src/components/chatbot/ChatbotFAB.tsx'),
    'utf8'
  );
  const iteCheckIdx = fabSource.indexOf('if (isIteOwlUser(user)) return <IteOwlLayer />;');
  const icsHookIdx = fabSource.indexOf('useMobilePresentation()');
  assert.ok(iteCheckIdx > 0, 'Expected ITE check in ChatbotFAB');
  assert.ok(icsHookIdx > iteCheckIdx, 'ITE check must execute before ICS/IBE hooks');
});

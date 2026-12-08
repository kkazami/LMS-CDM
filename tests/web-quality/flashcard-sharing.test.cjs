const test = require('node:test');
const assert = require('node:assert/strict');
const { load, as, request } = require('./helpers.cjs');

const icsStudent = { id: 'sender', name: 'Sender Student', role: 'STUDENT', instituteId: 'ics-id', institute: { code: 'ics' } };
const ibeStudent = { ...icsStudent, institute: { code: 'ibe' } };
const icsProfessor = { ...icsStudent, role: 'PROFESSOR' };

function fakeDb(overrides = {}) {
  const calls = { upserts: [], notifications: [], decks: [] };
  const db = {
    $queryRaw: async () => [{ count: 1 }],
    enrollment: { findMany: async () => [] },
    user: { findMany: async ({ where }) => (where.id?.in ?? []).filter(id => id.startsWith('classmate')).map(id => ({ id })) },
    flashcardDeck: {
      findFirst: async ({ where }) => (where.creatorId === 'sender' && where.id === 'deck' ? { id: 'deck', title: 'Sorting', _count: { cards: 3 } } : null),
      create: async ({ data }) => { calls.decks.push(data); return { id: 'copy', ...data, isArchived: false, courseId: null, createdAt: new Date(), updatedAt: new Date() }; },
    },
    flashcardDeckShare: {
      findMany: async () => [],
      upsert: async args => { calls.upserts.push(args); return args.create; },
    },
    notification: { create: async ({ data }) => { calls.notifications.push(data); } },
    $transaction: async work => (typeof work === 'function' ? work(db) : Promise.all(work)),
    ...overrides,
  };
  return { db, calls };
}

const patch = body => new Request('https://lms.example.test/api/flashcards/shares', { method: 'PATCH', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });

test('deck sharing is limited to ICS students', async () => {
  const { db, calls } = fakeDb();
  const api = await load(db);
  for (const user of [null, ibeStudent, icsProfessor]) {
    as(user);
    const expected = user ? 403 : 401;
    assert.equal((await api.shareDeck(request('/api/flashcards/shares', { deckId: 'deck', recipientIds: ['classmate-1'] }))).status, expected);
    assert.equal((await api.shareRecipients(new Request('https://lms.example.test/api/flashcards/shares/recipients'))).status, expected);
    assert.equal((await api.shares(new Request('https://lms.example.test/api/flashcards/shares'))).status, expected);
  }
  assert.equal(calls.upserts.length, 0);
});

test('only your own deck can be shared, and only with ICS students', async () => {
  const { db, calls } = fakeDb();
  const api = await load(db);
  as(icsStudent);
  assert.equal((await api.shareDeck(request('/api/flashcards/shares', { deckId: 'someone-elses', recipientIds: ['classmate-1'] }))).status, 404);
  assert.equal((await api.shareDeck(request('/api/flashcards/shares', { deckId: 'deck', recipientIds: ['classmate-1', 'outsider'] }))).status, 400);
  assert.equal((await api.shareDeck(request('/api/flashcards/shares', { deckId: 'deck', recipientIds: [] }))).status, 400);
  assert.equal(calls.upserts.length, 0);

  const sent = await api.shareDeck(request('/api/flashcards/shares', { deckId: 'deck', recipientIds: ['classmate-1', 'classmate-2', 'classmate-1'], message: 'For Friday' }));
  assert.equal(sent.status, 201);
  assert.deepEqual(await sent.json(), { shared: 2 });
  assert.deepEqual(calls.upserts.map(call => call.create.recipientId), ['classmate-1', 'classmate-2']);
  assert.ok(calls.upserts.every(call => call.create.senderId === 'sender' && call.update.status === 'PENDING'));
  assert.deepEqual(calls.notifications.map(n => n.userId), ['classmate-1', 'classmate-2']);
  assert.match(calls.notifications[0].message, /Sender Student shared "Sorting"/);
});

test('adding a shared deck copies it into the recipient\'s own decks once', async () => {
  const recipient = { ...icsStudent, id: 'classmate-1', name: 'Classmate' };
  let pending = true;
  const { db, calls } = fakeDb();
  db.flashcardDeckShare.findFirst = async ({ where }) => (where.recipientId === 'classmate-1' && where.id === 'share' ? { id: 'share', status: pending ? 'PENDING' : 'ADDED', copiedDeckId: pending ? null : 'copy', sender: { name: 'Sender Student' } } : null);
  db.flashcardDeckShare.updateMany = async () => { const count = pending ? 1 : 0; pending = false; return { count }; };
  db.flashcardDeckShare.update = async () => ({});
  db.flashcardDeck.findFirst = async ({ where }) => (where.shares
    ? { id: 'deck', title: 'Sorting', description: '', tags: '["algorithms"]', color: '#123456', cards: [{ front: 'Q1', back: 'A1', hint: '', attachments: '[]' }, { front: 'Q2', back: 'A2', hint: 'h', attachments: '[]' }] }
    : { id: 'copy', title: 'Sorting', description: '', tags: '[]', color: '#123456', creatorId: 'classmate-1', instituteId: 'ics-id', courseId: null, isArchived: false, createdAt: new Date(), updatedAt: new Date(), _count: { cards: 2 } });
  const api = await load(db);

  as(icsStudent);
  assert.equal((await api.respondShare(patch({ id: 'share', action: 'add' }))).status, 404, 'only the recipient can respond');

  as(recipient);
  const added = await api.respondShare(patch({ id: 'share', action: 'add' }));
  assert.equal(added.status, 201);
  const { deck } = await added.json();
  assert.equal(deck.cardCount, 2);
  assert.deepEqual(deck.tags, ['algorithms', 'shared']);
  assert.equal(calls.decks.length, 1);
  assert.equal(calls.decks[0].creatorId, 'classmate-1');
  assert.equal(calls.decks[0].instituteId, 'ics-id');
  assert.deepEqual(calls.decks[0].cards.create.map(card => [card.front, card.back, card.orderIndex]), [['Q1', 'A1', 0], ['Q2', 'A2', 1]]);

  const again = await api.respondShare(patch({ id: 'share', action: 'add' }));
  assert.equal(again.status, 200);
  assert.equal(calls.decks.length, 1, 'a second tap does not create another copy');
});

test('generating from an uploaded file is ICS-only and returns editable cards', async () => {
  const { db, calls } = fakeDb();
  const api = await load(db);
  const upload = () => {
    const body = new FormData();
    body.append('file', new File(['Stack\nA stack is a linear data structure that follows the Last In, First Out principle.'], 'notes.txt', { type: 'text/plain' }));
    body.append('action', 'generate');
    return new Request('https://lms.example.test/api/flashcards/auto-generate', { method: 'POST', body });
  };

  as(ibeStudent);
  assert.equal((await api.generate(upload())).status, 403);

  as(icsStudent);
  const result = await api.generate(upload());
  const body = await result.json();
  assert.equal(result.status, 200, body.message);
  assert.equal(body.cards[0].front.toLowerCase().includes('stack'), true);
  assert.equal(body.cards[0].back, 'A linear data structure that follows the Last In, First Out principle');

  const saved = await api.generate(request('/api/flashcards/auto-generate', { save: true, deckTitle: 'Notes', sourceName: 'notes.txt', cards: body.cards }));
  assert.equal(saved.status, 201);
  assert.equal(calls.decks.at(-1).courseId, null);
  assert.equal(calls.decks.at(-1).description, 'Generated from notes.txt');

  as(ibeStudent);
  assert.equal((await api.generate(request('/api/flashcards/auto-generate', { save: true, deckTitle: 'Notes', cards: body.cards }))).status, 403);
});

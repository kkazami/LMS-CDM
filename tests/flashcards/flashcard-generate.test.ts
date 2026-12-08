import test from 'node:test';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';
import { generateFlashcardsFromFile, flashcardSourceKind, FlashcardGenerationError, MAX_GENERATED_CARDS } from '../../apps/web/src/lib/flashcards/generate';

const lesson = `Introduction to Data Structures

Course Policies
Students who accumulate absences beyond the limit are considered dropped.

Array
An array is a collection of elements stored in contiguous memory locations, each identified by an index.

Linked List
A linked list is a linear data structure in which each node stores data and a reference to the next node.

Stack
A stack is a linear data structure that follows the Last In, First Out (LIFO) principle.

Queue
A queue is a linear data structure that follows the First In, First Out (FIFO) principle.

Binary Search
Binary search is an algorithm that finds the position of a target value within a sorted array by repeatedly halving the search interval.

Thank you! Any questions?`;

const generate = (text: string, name = 'lesson.txt') => generateFlashcardsFromFile(Buffer.from(text, 'utf8'), name);
const cardText = (card: { front: string; back: string }) => `${card.front} ${card.back}`.toLowerCase();

test('turns each definition into a definition question, in lesson order', async () => {
  const cards = await generate(lesson);
  const terms = ['array', 'linked list', 'stack', 'queue', 'binary search'];
  const positions = terms.map(term => cards.findIndex(card => card.front.toLowerCase().includes(term)));
  assert.ok(positions.every(index => index >= 0), `every term has a card: ${JSON.stringify(cards)}`);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'cards follow the document order');
  assert.ok(cards.every(card => !/process|cause|when did|where is/i.test(card.front)), 'definitions are asked as definitions');
  assert.ok(cards.every(card => !/absences|thank you|any questions/i.test(cardText(card))), 'policies and closing slides are skipped');
});

test('glossary lines, attributions and bullet lists get matching questions', async () => {
  const cards = await generate(`Networking Basics
Router: A device that forwards data packets between computer networks.
IP Address: A unique numerical label assigned to each device on a network.

OSI Model
• Physical layer transmits raw bits over a medium
• Data link layer handles node-to-node frame delivery
• Network layer routes packets across networks

Python was developed by Guido van Rossum in the late 1980s.`);
  const router = cards.find(card => card.front.includes('Router'));
  assert.equal(router?.back, 'A device that forwards data packets between computer networks');
  const osi = cards.find(card => card.front.includes('OSI Model'));
  assert.equal(osi?.front, 'What are the key points of OSI Model?');
  assert.equal(osi?.back.split('\n').length, 3);
  assert.deepEqual(cards.find(card => card.front === 'Who developed Python?')?.back, 'Guido van Rossum in the late 1980s');
});

test('reads PowerPoint slides', async () => {
  const slide = (title: string, body: string[]) => `<p:sld><p:cSld><p:spTree>
    <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp>
    <p:sp><p:nvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${body.map(line => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>
  </p:spTree></p:cSld></p:sld>`;
  const zip = new AdmZip();
  zip.addFile('ppt/slides/slide1.xml', Buffer.from(slide('Agenda', ['Welcome to class'])));
  zip.addFile('ppt/slides/slide2.xml', Buffer.from(slide('Sorting', ['Bubble sort: repeatedly swaps adjacent elements that are out of order', 'Merge sort is a divide-and-conquer algorithm that merges sorted halves'])));
  zip.addFile('ppt/slides/slide3.xml', Buffer.from(slide('Big-O Notation', ['Describes how running time grows with input size', 'Ignores constant factors and lower-order terms'])));
  const cards = await generateFlashcardsFromFile(zip.toBuffer(), 'week3.pptx');
  assert.ok(cards.some(card => card.front.includes('Bubble sort') && card.back.startsWith('Repeatedly swaps')), JSON.stringify(cards));
  assert.ok(cards.some(card => /merge sort/i.test(card.front)), JSON.stringify(cards, null, 1));
  assert.ok(cards.some(card => card.front === 'What are the key points of Big-O Notation?'));
  assert.ok(!cards.some(card => /welcome|agenda/i.test(cardText(card))));

  const onlySlide3 = await generateFlashcardsFromFile(zip.toBuffer(), 'week3.pptx', { selectedSlides: [3] });
  assert.ok(onlySlide3.every(card => card.front.includes('Big-O')));
});

test('never returns duplicate cards and respects the cap', async () => {
  const cards = await generate(`${lesson}\n\n${lesson}`);
  const keys = cards.map(card => `${card.front}|${card.back}`.toLowerCase());
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(cards.length <= MAX_GENERATED_CARDS);
});

test('rejects unsupported files and content with nothing to learn', async () => {
  assert.equal(flashcardSourceKind('notes.PDF'), 'pdf');
  assert.equal(flashcardSourceKind('slides.pptx'), 'pptx');
  assert.equal(flashcardSourceKind('photo.png'), null);
  await assert.rejects(generate('hello', 'photo.png'), (error: unknown) => error instanceof FlashcardGenerationError && error.status === 400);
  await assert.rejects(generate('Thank you!'), (error: unknown) => error instanceof FlashcardGenerationError && error.status === 422);
});

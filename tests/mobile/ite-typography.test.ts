import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  ITE_GREETING_FONT_FAMILY,
  computeIteGreetingMetrics,
  getIteGreetingFontStyle,
} from '../../apps/mobile/src/lib/ite-typography';

test('getIteGreetingFontStyle applies Lora-SemiBold strictly for ITE when fonts are ready', () => {
  assert.deepEqual(getIteGreetingFontStyle('ite', true), {
    fontFamily: ITE_GREETING_FONT_FAMILY,
    fontWeight: '600',
  });
  assert.deepEqual(getIteGreetingFontStyle(' ITE ', true), {
    fontFamily: ITE_GREETING_FONT_FAMILY,
    fontWeight: '600',
  });

  // Never applies when fonts are not ready or for ICS, IBE, or unknown institutes
  assert.equal(getIteGreetingFontStyle('ite', false), null);
  assert.equal(getIteGreetingFontStyle('ics', true), null);
  assert.equal(getIteGreetingFontStyle('ibe', true), null);
  assert.equal(getIteGreetingFontStyle('', true), null);
  assert.equal(getIteGreetingFontStyle(null, true), null);
});

test('computeIteGreetingMetrics prevents clipping on narrow screens and large accessibility font scales', () => {
  const narrow = computeIteGreetingMetrics(320);
  const standard = computeIteGreetingMetrics(390);

  assert.ok(narrow.fontSize < standard.fontSize);
  assert.ok(narrow.lineHeight / narrow.fontSize >= 1.25);
  assert.ok(standard.lineHeight / standard.fontSize >= 1.25);
  assert.ok(narrow.maxFontSizeMultiplier >= 1.4);
  assert.ok(standard.maxFontSizeMultiplier >= 1.4);
});

test('Lora-SemiBold.ttf and SIL OFL license are bundled in apps/mobile/assets/fonts', () => {
  const fontBytes = readFileSync(
    resolve(process.cwd(), 'apps/mobile/assets/fonts/Lora-SemiBold.ttf')
  );
  assert.ok(fontBytes.length > 50_000, 'Expected full static TTF font binary');
  assert.deepEqual(
    Array.from(fontBytes.subarray(0, 4)),
    [0x00, 0x01, 0x00, 0x00],
    'Expected valid TrueType sfnt header'
  );

  const licenseText = readFileSync(
    resolve(process.cwd(), 'apps/mobile/assets/fonts/Lora-OFL.txt'),
    'utf8'
  );
  assert.ok(licenseText.includes('SIL OPEN FONT LICENSE'));
});

#!/usr/bin/env node
// Generates the "stacked books" app icon for web, mobile (Expo) and desktop (Electron)
// from one vector source. Run: node scripts/generate-app-icons.mjs
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(path.join(ROOT, 'apps/web/package.json'))('sharp');

const COLORS = { blue: '#1E6FE0', orange: '#F58220', yellow: '#FFC21A', page: '#FFFFFF' };

// Mark geometry on a 1024 canvas; drawn small, then scaled 1.45x so the stack spans ~90% of the width.
function books({ mono } = {}) {
  const fill = (c) => (mono ? '#FFFFFF' : c);
  // Page stripes are cut out of the mono version so the silhouette keeps its detail.
  const page = (x, y) =>
    mono
      ? ''
      : `<rect x="${x}" y="${y}" width="20" height="86" rx="10" fill="${COLORS.page}"/>`;
  const book = (cx, cy, w, angle, color, pageX) => `
  <g transform="rotate(${angle} ${cx} ${cy})">
    <rect x="${cx - w / 2}" y="${cy - 75}" width="${w}" height="150" rx="36" fill="${fill(color)}"/>
    ${page(cx + pageX, cy - 43)}
  </g>`;
  return `<g transform="translate(512 512) scale(1.45) translate(-512 -505)">${[
    book(512, 685, 600, 0, COLORS.blue, 205),
    book(530, 519, 580, -4, COLORS.orange, 190),
    book(494, 352, 560, 3, COLORS.yellow, -215),
  ].join('')}</g>`;
}

// scale < 1 shrinks the mark toward the centre (safe zones for maskable/adaptive icons).
function svg({ size = 1024, bg = null, radius = 0, scale = 1, mono = false } = {}) {
  const inset = (1024 * (1 - scale)) / 2;
  const background = bg
    ? `<rect width="1024" height="1024" rx="${radius}" fill="${bg}"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  ${background}
  <g transform="translate(${inset} ${inset}) scale(${scale})">${books({ mono })}
  </g>
</svg>
`;
}

async function png(rel, size, opts) {
  const out = path.join(ROOT, rel);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(Buffer.from(svg(opts)), { density: 72 * (size / 1024) * 4 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(`  ${rel} (${size}x${size})`);
}

const WHITE = '#FFFFFF';

await mkdir(path.join(ROOT, 'branding'), { recursive: true });
await mkdir(path.join(ROOT, 'apps/web/public/brand'), { recursive: true });
await writeFile(path.join(ROOT, 'branding/stacked-books-mark.svg'), svg({ scale: 0.9 }));
await writeFile(
  path.join(ROOT, 'branding/stacked-books-app-icon.svg'),
  svg({ bg: WHITE, radius: 224, scale: 0.8 }),
);
await writeFile(path.join(ROOT, 'apps/web/public/brand/lms-mark.svg'), svg({ scale: 0.96 }));
console.log('Wrote branding/*.svg and apps/web/public/brand/lms-mark.svg');

// Web (Next.js app-router metadata files + PWA manifest icons)
await png('apps/web/src/app/icon.png', 192, { scale: 0.96 });
await png('apps/web/src/app/apple-icon.png', 180, { bg: WHITE, scale: 0.78 });
await png('apps/web/public/icons/icon-192.png', 192, { bg: WHITE, radius: 42, scale: 0.8 });
await png('apps/web/public/icons/icon-512.png', 512, { bg: WHITE, radius: 112, scale: 0.8 });
await png('apps/web/public/icons/icon-maskable-512.png', 512, { bg: WHITE, scale: 0.68 });

// Mobile (Expo). iOS icons must be opaque; Android adaptive foreground keeps to the 66% safe zone.
await png('apps/mobile/assets/icon.png', 1024, { bg: WHITE, scale: 0.78 });
await png('apps/mobile/assets/adaptive-icon.png', 1024, { scale: 0.55 });
await png('apps/mobile/assets/splash.png', 1024, { scale: 0.85 });
await png('apps/mobile/assets/notification-icon.png', 96, { mono: true, scale: 0.92 });

// Desktop (Electron window + electron-builder installers)
await png('apps/desktop/assets/icon.png', 1024, { bg: WHITE, radius: 224, scale: 0.8 });

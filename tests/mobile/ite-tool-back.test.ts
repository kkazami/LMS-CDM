import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  ITE_STUDENT_DASHBOARD_FALLBACK_ROUTE,
  getIctLabHeaderMeta,
  getLessonPlanHeaderMeta,
  getMatatagHeaderMeta,
  getNurseryLibraryHeaderMeta,
  getVisualKitHeaderMeta,
  resolveIctLabBack,
  resolveIteToolExitAction,
  resolveLessonPlanBack,
  resolveMatatagBack,
  resolveNurseryLibraryBack,
  resolveVisualKitBack,
} from '../../apps/mobile/src/lib/ite-tool-back';

test('resolveIteToolExitAction uses router.back when history exists and falls back to ITE student dashboard otherwise', () => {
  assert.deepEqual(resolveIteToolExitAction(true), { type: 'router-back' });
  assert.deepEqual(resolveIteToolExitAction(false), {
    type: 'fallback-dashboard',
    route: ITE_STUDENT_DASHBOARD_FALLBACK_ROUTE,
  });
  assert.equal(ITE_STUDENT_DASHBOARD_FALLBACK_ROUTE, '/student/(tabs)/dashboard');
});

test('Lesson Plan Builder steps back Preview -> Build -> Hub -> Exit with dynamic titles', () => {
  assert.deepEqual(
    resolveLessonPlanBack({ activeFrameworkId: '4as', activeMode: 'preview' }),
    { type: 'to-build' }
  );
  assert.deepEqual(
    resolveLessonPlanBack({ activeFrameworkId: '4as', activeMode: 'build' }),
    { type: 'to-hub' }
  );
  assert.deepEqual(
    resolveLessonPlanBack({ activeFrameworkId: '5es', activeMode: 'learn' }),
    { type: 'to-hub' }
  );
  assert.deepEqual(
    resolveLessonPlanBack({ activeFrameworkId: null, activeMode: 'build' }),
    { type: 'exit' }
  );

  assert.deepEqual(
    getLessonPlanHeaderMeta({ activeFrameworkId: '4as', activeMode: 'preview' }, "4A's Framework"),
    { title: "Preview: 4A's Framework", backLabel: 'Back to Build' }
  );
  assert.deepEqual(
    getLessonPlanHeaderMeta({ activeFrameworkId: '4as', activeMode: 'build' }, "4A's Framework"),
    { title: "Build: 4A's Framework", backLabel: 'Back to Lesson Plan Builder' }
  );
  assert.deepEqual(
    getLessonPlanHeaderMeta({ activeFrameworkId: null, activeMode: 'build' }),
    { title: 'Lesson Plan Builder', backLabel: 'Go back' }
  );
});

test('MATATAG Hub steps back Competencies -> Curriculum Guides -> Exit', () => {
  assert.deepEqual(resolveMatatagBack({ activeTab: 'competencies' }), { type: 'to-guides' });
  assert.deepEqual(resolveMatatagBack({ activeTab: 'guides' }), { type: 'exit' });

  assert.deepEqual(getMatatagHeaderMeta({ activeTab: 'competencies' }), {
    title: 'MATATAG — Competencies',
    backLabel: 'Back to Curriculum Guides',
  });
  assert.deepEqual(getMatatagHeaderMeta({ activeTab: 'guides' }), {
    title: 'MATATAG Reference Hub',
    backLabel: 'Go back',
  });
});

test('Nursery Song Library closes open modals/overlays first, then steps back Tabs -> Library -> Exit', () => {
  const base = {
    hasPlayingMedia: false,
    hasPlaylistPicker: false,
    hasVideoModal: false,
    isRenamingPlaylist: false,
    activeTab: 'library' as const,
  };

  // Player modal closes before anything else even on sub-tabs
  assert.deepEqual(
    resolveNurseryLibraryBack({
      ...base,
      hasPlayingMedia: true,
      hasPlaylistPicker: true,
      hasVideoModal: true,
      activeTab: 'playlists',
    }),
    { type: 'close-player' }
  );

  // Playlist picker modal closes next
  assert.deepEqual(
    resolveNurseryLibraryBack({ ...base, hasPlaylistPicker: true, activeTab: 'videos' }),
    { type: 'close-playlist-picker' }
  );

  // Add/Edit/Attach video modal closes next
  assert.deepEqual(
    resolveNurseryLibraryBack({ ...base, hasVideoModal: true, activeTab: 'videos' }),
    { type: 'close-video-modal' }
  );

  // Inline rename closes before leaving playlists tab
  assert.deepEqual(
    resolveNurseryLibraryBack({ ...base, isRenamingPlaylist: true, activeTab: 'playlists' }),
    { type: 'cancel-rename' }
  );

  // Sub-tabs step back to main library tab
  assert.deepEqual(resolveNurseryLibraryBack({ ...base, activeTab: 'videos' }), {
    type: 'to-library',
  });
  assert.deepEqual(resolveNurseryLibraryBack({ ...base, activeTab: 'playlists' }), {
    type: 'to-library',
  });

  // Main library hub exits
  assert.deepEqual(resolveNurseryLibraryBack(base), { type: 'exit' });

  assert.deepEqual(getNurseryLibraryHeaderMeta('videos'), {
    title: 'Nursery — My Videos',
    backLabel: 'Back to Library',
  });
  assert.deepEqual(getNurseryLibraryHeaderMeta('playlists'), {
    title: 'Nursery — Playlists',
    backLabel: 'Back to Library',
  });
  assert.deepEqual(getNurseryLibraryHeaderMeta('library'), {
    title: 'Nursery Song Library',
    backLabel: 'Go back',
  });
});

test('Visual Learning Kit steps back Quiz -> Explore -> Topic Hub -> Exit', () => {
  assert.deepEqual(
    resolveVisualKitBack({ activeDiagramId: 'human-heart', mode: 'label' }),
    { type: 'to-explore' }
  );
  assert.deepEqual(
    resolveVisualKitBack({ activeDiagramId: 'human-heart', mode: 'explore' }),
    { type: 'to-hub' }
  );
  assert.deepEqual(
    resolveVisualKitBack({ activeDiagramId: null, mode: 'explore' }),
    { type: 'exit' }
  );

  assert.deepEqual(
    getVisualKitHeaderMeta({ activeDiagramId: 'human-heart', mode: 'label' }, 'Human Heart'),
    { title: 'Human Heart — Quiz', backLabel: 'Back to Explore' }
  );
  assert.deepEqual(
    getVisualKitHeaderMeta({ activeDiagramId: 'human-heart', mode: 'explore' }, 'Human Heart'),
    { title: 'Human Heart', backLabel: 'Back to Visual Learning Kit' }
  );
  assert.deepEqual(
    getVisualKitHeaderMeta({ activeDiagramId: null, mode: 'explore' }),
    { title: 'Visual Learning Kit', backLabel: 'Go back' }
  );
});

test('ICT Lab steps back through every module sub-view, confirms dirty code discard, and exits from hub', () => {
  const base = {
    activeModule: null as null | 'code-playground' | 'hardware-explorer' | 'lan-cable-guide',
    hardwareTab: 'explore' as const,
    lanSection: 'standards' as const,
    codeDirty: false,
  };

  // Hub -> exit
  assert.deepEqual(resolveIctLabBack(base), { type: 'exit' });

  // Hardware: Quiz -> Explore -> Hub
  assert.deepEqual(
    resolveIctLabBack({ ...base, activeModule: 'hardware-explorer', hardwareTab: 'quiz' }),
    { type: 'hardware-to-explore' }
  );
  assert.deepEqual(
    resolveIctLabBack({ ...base, activeModule: 'hardware-explorer', hardwareTab: 'explore' }),
    { type: 'to-hub' }
  );

  // LAN: Practice / Crimping / Tester -> Pinouts (standards) -> Hub
  for (const sec of ['practice', 'crimping', 'tester'] as const) {
    assert.deepEqual(
      resolveIctLabBack({ ...base, activeModule: 'lan-cable-guide', lanSection: sec }),
      { type: 'lan-to-standards' }
    );
  }
  assert.deepEqual(
    resolveIctLabBack({ ...base, activeModule: 'lan-cable-guide', lanSection: 'standards' }),
    { type: 'to-hub' }
  );

  // Code Playground: dirty -> confirm discard; clean -> hub
  assert.deepEqual(
    resolveIctLabBack({ ...base, activeModule: 'code-playground', codeDirty: true }),
    { type: 'confirm-discard-code' }
  );
  assert.deepEqual(
    resolveIctLabBack({ ...base, activeModule: 'code-playground', codeDirty: false }),
    { type: 'to-hub' }
  );

  assert.deepEqual(
    getIctLabHeaderMeta({ ...base, activeModule: 'hardware-explorer', hardwareTab: 'quiz' }),
    { title: 'Hardware — Quiz', backLabel: 'Back to Hardware Explorer' }
  );
  assert.deepEqual(
    getIctLabHeaderMeta({ ...base, activeModule: 'lan-cable-guide', lanSection: 'tester' }),
    { title: 'LAN — Tester', backLabel: 'Back to LAN Pinouts' }
  );
  assert.deepEqual(getIctLabHeaderMeta(base), {
    title: 'ICT Lab',
    backLabel: 'Go back',
  });
});

test('all 5 native ITE Program Tool screens render AppHeader with showBack={true} and useIteToolBackNavigation', () => {
  const screenFiles = [
    'apps/mobile/src/screens/IteLessonPlanBuilderScreen.tsx',
    'apps/mobile/src/screens/IteMatatagScreen.tsx',
    'apps/mobile/src/screens/IteNurseryLibraryScreen.tsx',
    'apps/mobile/src/screens/IteVisualKitScreen.tsx',
    'apps/mobile/src/screens/IteIctLabScreen.tsx',
  ];

  for (const relPath of screenFiles) {
    const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
    assert.ok(src.includes('showBack={true}'), `Expected showBack={true} in ${relPath}`);
    assert.ok(
      src.includes('useIteToolBackNavigation'),
      `Expected useIteToolBackNavigation in ${relPath}`
    );
    assert.ok(
      src.includes('backAccessibilityLabel='),
      `Expected backAccessibilityLabel in ${relPath}`
    );
  }
});

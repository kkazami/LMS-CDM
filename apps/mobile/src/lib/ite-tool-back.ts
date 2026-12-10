import type { FrameworkId } from '../data/ite-lesson-plans/types';
import type { IctLabModuleId } from '../data/ite-ict-lab/types';

export const ITE_STUDENT_DASHBOARD_FALLBACK_ROUTE = '/student/(tabs)/dashboard' as const;

export type IteToolExitAction =
  | { type: 'router-back' }
  | { type: 'fallback-dashboard'; route: typeof ITE_STUDENT_DASHBOARD_FALLBACK_ROUTE };

/**
 * Decides how to leave an ITE Program Tool once at its main/hub view.
 * Uses router.back() when navigation history exists (returning to whichever
 * screen or tab the student came from), and falls back to the ITE student
 * dashboard only when there is no history (e.g., deep link or cold start).
 */
export function resolveIteToolExitAction(canGoBack: boolean): IteToolExitAction {
  if (canGoBack) {
    return { type: 'router-back' };
  }
  return {
    type: 'fallback-dashboard',
    route: ITE_STUDENT_DASHBOARD_FALLBACK_ROUTE,
  };
}

// ─── 1. Lesson Plan Builder ──────────────────────────────────────────────────

export interface LessonPlanBackState {
  activeFrameworkId: FrameworkId | null;
  activeMode: 'learn' | 'build' | 'preview';
}

export type LessonPlanBackAction =
  | { type: 'to-build' }
  | { type: 'to-hub' }
  | { type: 'exit' };

export function resolveLessonPlanBack(state: LessonPlanBackState): LessonPlanBackAction {
  if (!state.activeFrameworkId) {
    return { type: 'exit' };
  }
  if (state.activeMode === 'preview') {
    return { type: 'to-build' };
  }
  return { type: 'to-hub' };
}

export function getLessonPlanHeaderMeta(
  state: LessonPlanBackState,
  frameworkName?: string
): { title: string; backLabel: string } {
  if (!state.activeFrameworkId) {
    return { title: 'Lesson Plan Builder', backLabel: 'Go back' };
  }
  const name = frameworkName || state.activeFrameworkId.toUpperCase();
  if (state.activeMode === 'preview') {
    return { title: `Preview: ${name}`, backLabel: 'Back to Build' };
  }
  if (state.activeMode === 'learn') {
    return { title: `Learn: ${name}`, backLabel: 'Back to Lesson Plan Builder' };
  }
  return { title: `Build: ${name}`, backLabel: 'Back to Lesson Plan Builder' };
}

// ─── 2. MATATAG Curriculum Reference Hub ─────────────────────────────────────

export interface MatatagBackState {
  activeTab: 'guides' | 'competencies';
}

export type MatatagBackAction = { type: 'to-guides' } | { type: 'exit' };

export function resolveMatatagBack(state: MatatagBackState): MatatagBackAction {
  if (state.activeTab === 'competencies') {
    return { type: 'to-guides' };
  }
  return { type: 'exit' };
}

export function getMatatagHeaderMeta(state: MatatagBackState): {
  title: string;
  backLabel: string;
} {
  if (state.activeTab === 'competencies') {
    return { title: 'MATATAG — Competencies', backLabel: 'Back to Curriculum Guides' };
  }
  return { title: 'MATATAG Reference Hub', backLabel: 'Go back' };
}

// ─── 3. Nursery Song & Educational Media Library ─────────────────────────────

export interface NurseryLibraryBackState {
  hasPlayingMedia: boolean;
  hasPlaylistPicker: boolean;
  hasVideoModal: boolean;
  isRenamingPlaylist: boolean;
  activeTab: 'library' | 'videos' | 'playlists';
}

export type NurseryLibraryBackAction =
  | { type: 'close-player' }
  | { type: 'close-playlist-picker' }
  | { type: 'close-video-modal' }
  | { type: 'cancel-rename' }
  | { type: 'to-library' }
  | { type: 'exit' };

export function resolveNurseryLibraryBack(
  state: NurseryLibraryBackState
): NurseryLibraryBackAction {
  if (state.hasPlayingMedia) return { type: 'close-player' };
  if (state.hasPlaylistPicker) return { type: 'close-playlist-picker' };
  if (state.hasVideoModal) return { type: 'close-video-modal' };
  if (state.isRenamingPlaylist) return { type: 'cancel-rename' };
  if (state.activeTab !== 'library') return { type: 'to-library' };
  return { type: 'exit' };
}

export function getNurseryLibraryHeaderMeta(
  activeTab: NurseryLibraryBackState['activeTab']
): { title: string; backLabel: string } {
  if (activeTab === 'videos') {
    return { title: 'Nursery — My Videos', backLabel: 'Back to Library' };
  }
  if (activeTab === 'playlists') {
    return { title: 'Nursery — Playlists', backLabel: 'Back to Library' };
  }
  return { title: 'Nursery Song Library', backLabel: 'Go back' };
}

// ─── 4. Interactive Visual Learning Kit ──────────────────────────────────────

export interface VisualKitBackState {
  activeDiagramId: string | null;
  mode: 'explore' | 'label';
}

export type VisualKitBackAction =
  | { type: 'to-explore' }
  | { type: 'to-hub' }
  | { type: 'exit' };

export function resolveVisualKitBack(state: VisualKitBackState): VisualKitBackAction {
  if (!state.activeDiagramId) {
    return { type: 'exit' };
  }
  if (state.mode === 'label') {
    return { type: 'to-explore' };
  }
  return { type: 'to-hub' };
}

export function getVisualKitHeaderMeta(
  state: VisualKitBackState,
  diagramTitle?: string
): { title: string; backLabel: string } {
  if (!state.activeDiagramId) {
    return { title: 'Visual Learning Kit', backLabel: 'Go back' };
  }
  const name = diagramTitle || 'Diagram';
  if (state.mode === 'label') {
    return { title: `${name} — Quiz`, backLabel: 'Back to Explore' };
  }
  return { title: name, backLabel: 'Back to Visual Learning Kit' };
}

// ─── 5. ICT Lab ──────────────────────────────────────────────────────────────

export type IctHardwareSubTab = 'explore' | 'quiz';
export type IctLanSubSection = 'standards' | 'practice' | 'crimping' | 'tester';

export interface IctLabBackState {
  activeModule: IctLabModuleId | null;
  hardwareTab: IctHardwareSubTab;
  lanSection: IctLanSubSection;
  codeDirty: boolean;
}

export type IctLabBackAction =
  | { type: 'hardware-to-explore' }
  | { type: 'lan-to-standards' }
  | { type: 'confirm-discard-code' }
  | { type: 'to-hub' }
  | { type: 'exit' };

export function resolveIctLabBack(state: IctLabBackState): IctLabBackAction {
  if (!state.activeModule) {
    return { type: 'exit' };
  }
  if (state.activeModule === 'hardware-explorer' && state.hardwareTab === 'quiz') {
    return { type: 'hardware-to-explore' };
  }
  if (state.activeModule === 'lan-cable-guide' && state.lanSection !== 'standards') {
    return { type: 'lan-to-standards' };
  }
  if (state.activeModule === 'code-playground' && state.codeDirty) {
    return { type: 'confirm-discard-code' };
  }
  return { type: 'to-hub' };
}

export function getIctLabHeaderMeta(state: IctLabBackState): {
  title: string;
  backLabel: string;
} {
  if (!state.activeModule) {
    return { title: 'ICT Lab', backLabel: 'Go back' };
  }
  if (state.activeModule === 'code-playground') {
    return { title: 'Code Playground', backLabel: 'Back to ICT Lab' };
  }
  if (state.activeModule === 'hardware-explorer') {
    if (state.hardwareTab === 'quiz') {
      return { title: 'Hardware — Quiz', backLabel: 'Back to Hardware Explorer' };
    }
    return { title: 'Hardware Explorer', backLabel: 'Back to ICT Lab' };
  }
  if (state.lanSection === 'practice') {
    return { title: 'LAN — Practice', backLabel: 'Back to LAN Pinouts' };
  }
  if (state.lanSection === 'crimping') {
    return { title: 'LAN — Crimping', backLabel: 'Back to LAN Pinouts' };
  }
  if (state.lanSection === 'tester') {
    return { title: 'LAN — Tester', backLabel: 'Back to LAN Pinouts' };
  }
  return { title: 'LAN Cable Guide', backLabel: 'Back to ICT Lab' };
}

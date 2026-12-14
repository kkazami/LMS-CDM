import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Small persisted desktop state (last institute, window bounds), stored as JSON
 * under the per-user application data folder. Never stores credentials.
 */
export interface WindowBoundsState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized?: boolean;
}

interface DesktopState {
  institute: string;
  bounds?: WindowBoundsState;
}

export const DEFAULT_INSTITUTE = 'ics';
const INSTITUTE_CODE = /^[a-z][a-z0-9-]{1,15}$/;

// Top-level web routes that are not institute codes.
const NON_INSTITUTE_SEGMENTS = new Set([
  'api', '_next', 'login', 'register', 'forgot-password', 'reset-password', 'activate', 'mfa', 'join-class',
  'attachment-preview', 'privacy', 'terms', 'support', 'codelab-sandbox', 'favicon.ico', 'icon.png', 'apple-icon.png', 'icons',
]);

export function isInstituteCode(value: unknown): value is string {
  return typeof value === 'string' && INSTITUTE_CODE.test(value) && !NON_INSTITUTE_SEGMENTS.has(value);
}

let cache: DesktopState | null = null;

function stateFile(): string {
  return path.join(app.getPath('userData'), 'desktop-state.json');
}

function load(): DesktopState {
  if (cache) return cache;
  let parsed: Partial<DesktopState> = {};
  try {
    parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8')) as Partial<DesktopState>;
  } catch {
    // Missing or corrupt state: start from defaults.
  }
  const b = parsed.bounds;
  const validBounds = b && Number.isFinite(b.width) && Number.isFinite(b.height) ? {
    width: Math.round(b.width), height: Math.round(b.height),
    ...(Number.isFinite(b.x) && Number.isFinite(b.y) ? { x: Math.round(b.x as number), y: Math.round(b.y as number) } : {}),
    maximized: b.maximized === true,
  } : undefined;
  cache = {
    institute: isInstituteCode(parsed.institute) ? parsed.institute : DEFAULT_INSTITUTE,
    ...(validBounds ? { bounds: validBounds } : {}),
  };
  return cache;
}

function save(): void {
  if (!cache) return;
  try {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(cache, null, 2), 'utf8');
  } catch (err) {
    console.warn('[desktop-state] Could not save state:', (err as Error).message);
  }
}

export function getInstitute(): string {
  return load().institute;
}

export function setInstitute(code: string): void {
  if (!isInstituteCode(code)) return;
  const state = load();
  if (state.institute === code) return;
  state.institute = code;
  save();
}

export function getWindowBounds(): WindowBoundsState | undefined {
  return load().bounds;
}

export function setWindowBounds(bounds: WindowBoundsState): void {
  load().bounds = bounds;
  save();
}

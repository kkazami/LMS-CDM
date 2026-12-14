import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const TOOL_STORAGE_DIR = `${FileSystem.documentDirectory || ''}ite_program_tools_v1/`;

function sanitizeSegment(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'default';
}

export function buildIteToolStorageKey(
  userId: string | null | undefined,
  instituteCode: string | null | undefined,
  key: string
): string | null {
  const uid = userId?.trim();
  const inst = instituteCode?.trim().toLowerCase();
  if (!uid || inst !== 'ite') return null;
  return `ite_tool_${sanitizeSegment(inst)}_${sanitizeSegment(uid)}_${sanitizeSegment(key)}`;
}

async function ensureDir(directory: string): Promise<boolean> {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return false;
  try {
    const info = await FileSystem.getInfoAsync(directory);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Per-user local storage for ITE Program Tools (lesson plan drafts, nursery playlists,
 * visual kit best scores). Uses app document filesystem on native so payloads > 2 KB
 * work reliably without SecureStore limits, and localStorage on web.
 */
export async function readIteToolStorage(
  userId: string | null | undefined,
  instituteCode: string | null | undefined,
  key: string
): Promise<string | null> {
  const scopedKey = buildIteToolStorageKey(userId, instituteCode, key);
  if (!scopedKey) return null;

  if (Platform.OS === 'web') {
    try {
      return typeof window === 'undefined' ? null : window.localStorage.getItem(scopedKey);
    } catch {
      return null;
    }
  }

  try {
    const ready = await ensureDir(TOOL_STORAGE_DIR);
    if (!ready) return null;
    const filePath = `${TOOL_STORAGE_DIR}${scopedKey}.json`;
    const info = await FileSystem.getInfoAsync(filePath);
    if (!info.exists) return null;
    return await FileSystem.readAsStringAsync(filePath);
  } catch {
    return null;
  }
}

export async function writeIteToolStorage(
  userId: string | null | undefined,
  instituteCode: string | null | undefined,
  key: string,
  value: string
): Promise<boolean> {
  const scopedKey = buildIteToolStorageKey(userId, instituteCode, key);
  if (!scopedKey) return false;

  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(scopedKey, value);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  try {
    const ready = await ensureDir(TOOL_STORAGE_DIR);
    if (!ready) return false;
    const filePath = `${TOOL_STORAGE_DIR}${scopedKey}.json`;
    await FileSystem.writeAsStringAsync(filePath, value);
    return true;
  } catch {
    return false;
  }
}

export async function deleteIteToolStorage(
  userId: string | null | undefined,
  instituteCode: string | null | undefined,
  key: string
): Promise<void> {
  const scopedKey = buildIteToolStorageKey(userId, instituteCode, key);
  if (!scopedKey) return;

  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(scopedKey);
      }
    } catch {
      // ignore
    }
    return;
  }

  try {
    const filePath = `${TOOL_STORAGE_DIR}${scopedKey}.json`;
    await FileSystem.deleteAsync(filePath, { idempotent: true });
  } catch {
    // ignore
  }
}

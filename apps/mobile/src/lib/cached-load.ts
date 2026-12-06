import { ApiClientError } from '@lms/api-client';
import { getCachedData, setCachedData } from './offline-storage';

export type CachedResult<T> = { data: T; stale: boolean; error: unknown | null };

/**
 * Fetches fresh data and saves it for offline use. When the request fails and
 * a saved copy exists, the saved copy is returned with `stale: true` so the
 * screen can show a "showing saved data" hint instead of an empty page.
 * Throws only when there is neither fresh nor saved data.
 */
export async function fetchWithCache<T>(key: string, fetcher: () => Promise<T>): Promise<CachedResult<T>> {
  try {
    const data = await fetcher();
    void setCachedData(key, data);
    return { data, stale: false, error: null };
  } catch (error) {
    // Expired sessions and permission denials must not be masked by old data.
    if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) throw error;
    const saved = await getCachedData<T>(key);
    if (saved !== null && saved !== undefined) return { data: saved, stale: true, error };
    throw error;
  }
}

/** Short, actionable wording for a failed request. */
export function friendlyError(error: unknown, what: string): string {
  if (error instanceof ApiClientError) {
    if (error.status === 401) return 'Your session has expired. Please sign in again.';
    if (error.status === 403) return `Your account cannot open ${what}. Check that you are signed in with the right account.`;
    if (error.status === 404) return `${what[0].toUpperCase()}${what.slice(1)} could not be found. It may have been removed.`;
    if (error.status >= 500) return `The LMS server could not load ${what}. Please try again shortly.`;
    if (error.status === 0 && error.message) return error.message;
  }
  return `Could not load ${what}. Check your connection and try again.`;
}

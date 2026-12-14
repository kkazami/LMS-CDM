/**
 * True for errors whose message was written for people. Browser and runtime failures
 * ("Failed to fetch", "Unexpected token <", aborted requests) are not, so callers
 * fall back to their own wording for those.
 */
export function isReadableError(error: unknown): error is Error {
  return error instanceof Error && !(error instanceof TypeError) && !(error instanceof SyntaxError) && error.name !== 'AbortError';
}

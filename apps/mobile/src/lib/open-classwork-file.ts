import { Platform } from 'react-native';
import { fetch as expoFetch } from 'expo/fetch';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL } from './constants';
import { scopeIsCurrent, studentScope } from './student-scope';

// Only names a throwaway cache folder, so it does not need cryptographic randomness.
// Avoids expo-crypto, whose native module is missing from some Expo Go / dev-client builds.
function uniqueFolderName() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const pdfDataPrefix = 'data:application/pdf;base64,';

export function classworkFileSource(value: string) {
  if (value.startsWith(pdfDataPrefix)) return { uri: value, kind: 'inline' as const };
  try {
    if (!value) return null;
    const base = new URL(API_BASE_URL);
    const url = new URL(value, base);
    if (url.origin !== base.origin || url.username || url.password) return null;
    if (/^\/api\/assets\/[a-zA-Z0-9-]{1,100}$/.test(url.pathname)) return { uri: url.href, kind: 'private' as const };
    if (url.pathname.startsWith('/uploads/')) return { uri: url.href, kind: 'legacy' as const };
  } catch { /* The attachment row handles invalid locations. */ }
  return null;
}

export function classworkBrowserUrl(
  source: NonNullable<ReturnType<typeof classworkFileSource>>,
  assignment: { instituteCode: string; courseId: string; assignmentId: string },
) {
  if (source.kind === 'legacy') return source.uri;
  const institute = encodeURIComponent(assignment.instituteCode);
  if (source.kind === 'inline') {
    const course = encodeURIComponent(assignment.courseId);
    const item = encodeURIComponent(assignment.assignmentId);
    return new URL(`/${institute}/courses/${course}/classwork/${item}`, API_BASE_URL).href;
  }
  const assetId = new URL(source.uri).pathname.split('/').pop();
  return new URL(`/attachment-preview/${assetId}?institute=${institute}`, API_BASE_URL).href;
}

export async function openClassworkFile(source: NonNullable<ReturnType<typeof classworkFileSource>>, name: string, token: string | null) {
  const scope = studentScope();
  if (!scope.owner || (source.kind === 'private' && !token)) throw new Error('Sign in again to open this file.');

  let content: Uint8Array<ArrayBuffer> | string;
  let mimeType: string;
  if (source.kind === 'inline' && Platform.OS !== 'web') {
    content = source.uri.slice(pdfDataPrefix.length);
    mimeType = 'application/pdf';
  } else {
    const request = Platform.OS === 'web' ? fetch : expoFetch;
    const response = await request(source.uri, {
      headers: source.kind === 'private' ? { Authorization: `Bearer ${token}` } : {},
      redirect: 'error',
    });
    if (!response.ok) {
      throw new Error(response.status === 401 || response.status === 403
        ? 'You do not have access to this file. Sign in again or contact your instructor.'
        : `The file is unavailable (HTTP ${response.status}). Try again or ask your instructor to reattach it.`);
    }
    mimeType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
    if (mimeType === 'text/html') throw new Error('The server did not return an attachment.');
    content = new Uint8Array(await response.arrayBuffer());
  }
  if (mimeType === 'application/pdf' || /\.pdf$/i.test(name)) {
    if (typeof content !== 'string' && !String.fromCharCode(...content.subarray(0, 1024)).includes('%PDF-')) {
      throw new Error('This attachment could not be read as a PDF.');
    }
    mimeType = 'application/pdf';
  }
  if (!scopeIsCurrent(scope)) return;

  let fileName = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(-100) || 'attachment';
  if (mimeType === 'application/pdf' && !/\.pdf$/i.test(fileName)) fileName += '.pdf';
  if (Platform.OS === 'web') {
    const href = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = document.createElement('a');
    link.href = href;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
    return;
  }

  const directory = new Directory(Paths.cache, 'classwork', uniqueFolderName());
  directory.create({ intermediates: true });
  const file = new File(directory, fileName);
  try {
    await file.write(content, typeof content === 'string' ? { encoding: 'base64' } : undefined);
    if (!scopeIsCurrent(scope)) { directory.delete(); return; }
    try {
      await file.preview({ mimeType, title: name });
      return;
    } catch { /* Fall back to sharing when the device cannot preview the file. */ }
    if (!await Sharing.isAvailableAsync()) throw new Error('No app is available to open this file.');
    if (!scopeIsCurrent(scope)) { directory.delete(); return; }
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name, UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : 'public.item' });
  } catch (error) {
    try { directory.delete(); } catch { /* Cache cleanup does not replace the opening error. */ }
    throw error;
  }
}

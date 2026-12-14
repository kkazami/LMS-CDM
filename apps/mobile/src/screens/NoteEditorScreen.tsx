import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Trash2 } from 'lucide-react-native';
import type { NoteItem } from '@lms/types';
import { AppHeader, ErrorBanner, HeaderIconButton, Screen } from '../components/ui';
import { Text } from '../components/ui/Text';
import { TextInput } from '../components/ui/TextInput';
import { Button } from '../components/common/Button';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { getCachedData, setCachedData } from '../lib/offline-storage';
import { fetchWithCache, friendlyError } from '../lib/cached-load';
import { readStudentDraft, writeStudentDraft } from '../lib/student-drafts';
import { hasRichFormatting, noteHtml, noteText } from '../lib/note-text';
import { NOTES_CACHE_KEY, sortNotes } from './NotesListScreen';
import { showAlert } from '../components/ui/AppDialog';

type NoteDraft = { title: string; body: string };

export function NoteEditorScreen({ base }: { base: '/student' | '/teacher' }) {
  const theme = useTheme();
  const router = useRouter();
  const api = useAuthStore(s => s.api);
  const instituteCode = useAuthStore(s => s.user?.institute?.code) || 'ics';
  const { noteId: rawId } = useLocalSearchParams<{ noteId: string }>();
  const noteId = String(rawId || 'new');
  const isNew = noteId === 'new';
  const draftKey = `note:${noteId}`;

  const [original, setOriginal] = useState<NoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draftState, setDraftState] = useState<'idle' | 'saved' | 'unavailable'>('idle');
  const ready = useRef(false);
  const baseline = useRef<NoteDraft>({ title: '', body: '' });

  // Load the note (saved copy first, then the server) and restore any unsaved draft.
  useEffect(() => {
    let active = true;
    (async () => {
      let note: NoteItem | null = null;
      if (!isNew) {
        const saved = await getCachedData<NoteItem[]>(NOTES_CACHE_KEY);
        note = saved?.find(item => item.id === noteId) ?? null;
        try {
          const fresh = await fetchWithCache(NOTES_CACHE_KEY, async () => (await api.workspace.getNotes(instituteCode)).notes);
          note = fresh.data.find(item => item.id === noteId) ?? note;
          if (fresh.stale) setNotice('You are offline. Showing the saved copy of this note.');
        } catch (err) {
          if (!note && active) setError(friendlyError(err, 'this note'));
        }
        if (!active) return;
        if (!note) setError(prev => prev ?? 'This note could not be found. It may have been deleted on another device.');
      }
      const start = { title: note?.title ?? '', body: noteText(note?.content ?? '') };
      baseline.current = start;
      let draft: NoteDraft | null = null;
      try { draft = await readStudentDraft<NoteDraft>(draftKey); } catch { if (active) setDraftState('unavailable'); }
      if (!active) return;
      setOriginal(note);
      if (draft && (draft.title !== start.title || draft.body !== start.body)) {
        setTitle(draft.title); setBody(draft.body);
        setNotice('Restored your unsaved changes from this device.');
      } else {
        setTitle(start.title); setBody(start.body);
      }
      setLoading(false);
      ready.current = true;
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, instituteCode, noteId]);

  // Keep a crash-safe draft on the device while typing.
  useEffect(() => {
    if (!ready.current) return;
    const timer = setTimeout(() => {
      const dirty = title !== baseline.current.title || body !== baseline.current.body;
      writeStudentDraft<NoteDraft | null>(draftKey, dirty ? { title, body } : null)
        .then(() => setDraftState(dirty ? 'saved' : 'idle'))
        .catch(() => setDraftState('unavailable'));
    }, 500);
    return () => clearTimeout(timer);
  }, [title, body, draftKey]);

  const dirty = title !== baseline.current.title || body !== baseline.current.body;

  async function updateCache(update: (notes: NoteItem[]) => NoteItem[]) {
    const saved = (await getCachedData<NoteItem[]>(NOTES_CACHE_KEY)) ?? [];
    await setCachedData(NOTES_CACHE_KEY, sortNotes(update(saved)));
  }

  async function save() {
    if (saving) return;
    if (!title.trim() && !body.trim()) { setError('Write a title or some text before saving.'); return; }
    setSaving(true); setError(null);
    const content = noteHtml(body);
    try {
      let saved: NoteItem;
      if (isNew) {
        saved = (await api.workspace.createNote({ title: title.trim(), content })).note;
      } else {
        // The server returns the note itself; older clients typed it as { note }.
        const result = await api.workspace.updateNote(noteId, { title: title.trim(), content }) as unknown as NoteItem | { note: NoteItem };
        saved = 'note' in result ? result.note : result;
      }
      baseline.current = { title, body };
      await writeStudentDraft(draftKey, null).catch(() => {});
      await updateCache(notes => [saved, ...notes.filter(item => item.id !== saved.id)]);
      router.back();
    } catch (err) {
      setError(`${friendlyError(err, 'your note').replace('Could not load', 'Could not save')} Your text is kept on this device.`);
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    const run = async () => {
      setSaving(true); setError(null);
      try {
        await api.workspace.deleteNote(noteId);
        await writeStudentDraft(draftKey, null).catch(() => {});
        await updateCache(notes => notes.filter(item => item.id !== noteId));
        router.back();
      } catch (err) {
        setError(friendlyError(err, 'this note').replace('Could not load', 'Could not delete'));
      } finally {
        setSaving(false);
      }
    };
    const message = 'Delete this note? This cannot be undone.';
    if (Platform.OS === 'web') { if (typeof window === 'undefined' || window.confirm(message)) void run(); return; }
    showAlert('Delete note', message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void run(); } }]);
  }

  function discardDraft() {
    setTitle(baseline.current.title);
    setBody(baseline.current.body);
    setNotice(null);
  }

  const cannotEdit = !isNew && !original;

  return (
    <Screen>
      <AppHeader
        title={isNew ? 'New note' : 'Edit note'}
        showBack
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`${base}/notes` as never))}
        rightAction={!isNew && original ? (
          <HeaderIconButton accessibilityLabel="Delete this note" onPress={remove} disabled={saving}>
            <Trash2 size={20} color={theme.colors.danger} />
          </HeaderIconButton>
        ) : undefined}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} accessibilityLabel="Loading note" /> : (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
            {notice && (
              <View style={[styles.notice, { backgroundColor: theme.colors.cardSecondary, borderColor: theme.colors.border }]}>
                <Text style={{ flex: 1, color: theme.colors.textSecondary, fontSize: 13 }}>{notice}</Text>
                {notice.startsWith('Restored') && <Text accessibilityRole="button" onPress={discardDraft} style={{ color: theme.colors.primary, fontWeight: '700', padding: 6 }}>Discard</Text>}
              </View>
            )}
            {original && hasRichFormatting(original.content) && (
              <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
                This note has formatting from the web. Saving here keeps the text and paragraphs only.
              </Text>
            )}
            {!cannotEdit && <>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Title"
                placeholderTextColor={theme.colors.textSecondary}
                accessibilityLabel="Note title"
                maxLength={200}
                style={[styles.title, { color: theme.colors.text, borderColor: theme.colors.border }]}
              />
              <TextInput
                value={body}
                onChangeText={setBody}
                placeholder="Start writing…"
                placeholderTextColor={theme.colors.textSecondary}
                accessibilityLabel="Note text"
                multiline
                textAlignVertical="top"
                style={[styles.content, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.card }]}
              />
              <Text style={[styles.hint, { color: theme.colors.textSecondary }]} accessibilityLiveRegion="polite">
                {draftState === 'saved' && dirty ? 'Unsaved changes are kept on this device.'
                  : draftState === 'unavailable' ? 'Drafts cannot be kept on this device right now. Save before leaving.'
                  : ' '}
              </Text>
              <Button title={saving ? 'Saving…' : 'Save note'} icon={Check} onPress={save} loading={saving} disabled={saving || !dirty && !isNew} />
            </>}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12, paddingBottom: 48 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  title: { fontSize: 20, fontWeight: '700', borderBottomWidth: 1, paddingVertical: 10, minHeight: 48 },
  content: { minHeight: 260, fontSize: 16, lineHeight: 22, borderWidth: 1, borderRadius: 12, padding: 12 },
  hint: { fontSize: 12 },
});

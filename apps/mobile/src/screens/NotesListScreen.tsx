import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { NotebookPen, Pin, Plus, Search, Trash2 } from 'lucide-react-native';
import type { NoteItem } from '@lms/types';
import { AppHeader, ErrorBanner, HeaderIconButton, SavedDataHint, Screen } from '../components/ui';
import { Text } from '../components/ui/Text';
import { TextInput } from '../components/ui/TextInput';
import { EmptyState } from '../components/common/EmptyState';
import { SurfacePressable } from '../components/motion/SurfacePressable';
import { RestoreQuickNotes } from '../components/notes/RestoreQuickNotes';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { fetchWithCache, friendlyError } from '../lib/cached-load';
import { setCachedData } from '../lib/offline-storage';
import { noteText } from '../lib/note-text';

export const NOTES_CACHE_KEY = 'workspace_notes';

export function sortNotes(notes: NoteItem[]) {
  return [...notes]
    .filter(note => !note.archived)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

function confirmDelete(title: string, onConfirm: () => void) {
  const message = `Delete "${title}"? This cannot be undone.`;
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || window.confirm(message)) onConfirm();
    return;
  }
  Alert.alert('Delete note', message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

export function NotesListScreen({ base }: { base: '/student' | '/teacher' }) {
  const theme = useTheme();
  const router = useRouter();
  const api = useAuthStore(s => s.api);
  const instituteCode = useAuthStore(s => s.user?.institute?.code) || 'ics';
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (pull = false) => {
    const id = ++requestId.current;
    if (pull) setRefreshing(true);
    setError(null);
    try {
      const result = await fetchWithCache(NOTES_CACHE_KEY, async () => (await api.workspace.getNotes(instituteCode)).notes);
      if (id !== requestId.current) return;
      setNotes(sortNotes(result.data));
      setStale(result.stale);
    } catch (err) {
      if (id === requestId.current) setError(friendlyError(err, 'your notes'));
    } finally {
      if (id === requestId.current) { setLoading(false); setRefreshing(false); }
    }
  }, [api, instituteCode]);

  // Reload whenever the list regains focus, e.g. after saving in the editor.
  useFocusEffect(useCallback(() => {
    void load();
    return () => { requestId.current += 1; };
  }, [load]));

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return notes;
    return notes.filter(note => `${note.title}\n${noteText(note.content)}\n${note.category}`.toLowerCase().includes(term));
  }, [notes, query]);

  async function remove(note: NoteItem) {
    const previous = notes;
    const next = notes.filter(item => item.id !== note.id);
    setNotes(next);
    try {
      await api.workspace.deleteNote(note.id);
      void setCachedData(NOTES_CACHE_KEY, next);
    } catch (err) {
      setNotes(previous);
      setError(friendlyError(err, 'this note').replace('Could not load', 'Could not delete'));
    }
  }

  const open = (id: string) => router.push(`${base}/notes/${encodeURIComponent(id)}` as never);

  return (
    <Screen>
      <AppHeader
        title="My Notes"
        subtitle="Saved to your account and synced with the web"
        showBack
        rightAction={
          <HeaderIconButton accessibilityLabel="Create a note" onPress={() => open('new')}>
            <Plus size={22} color={theme.colors.text} />
          </HeaderIconButton>
        }
      />
      {base === '/student' && <RestoreQuickNotes />}
      <FlatList
        data={visible}
        keyExtractor={note => note.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={theme.colors.primary} />}
        ListHeaderComponent={
          <View>
            {error && <ErrorBanner message={error} onRetry={() => load(true)} retryAccessibilityLabel="Retry loading notes" />}
            <SavedDataHint visible={stale && !error} label="notes" onRetry={() => load(true)} />
            <View style={[styles.search, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <Search size={18} color={theme.colors.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search notes"
                placeholderTextColor={theme.colors.textSecondary}
                accessibilityLabel="Search notes"
                returnKeyType="search"
                style={[styles.searchInput, { color: theme.colors.text }]}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Loading notes" style={{ marginTop: 32 }} />
            : error && !notes.length ? undefined
            : query.trim() ? <EmptyState icon={Search} title="No matching notes" message={`Nothing matches "${query.trim()}".`} />
            : <EmptyState icon={NotebookPen} title="No notes yet" message="Write down ideas, reminders and lecture takeaways. They sync with the web notes board." actionLabel="Write a note" onAction={() => open('new')} />
        }
        renderItem={({ item }) => {
          const title = item.title.trim() || 'Untitled note';
          const preview = noteText(item.content);
          return (
            <View style={[styles.note, { backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderLeftColor: item.color || theme.colors.primary }]}>
              <SurfacePressable accessibilityRole="button" accessibilityLabel={`Open note ${title}`} onPress={() => open(item.id)} style={styles.noteBody}>
                <View style={styles.titleRow}>
                  {item.pinned && <Pin size={14} color={theme.colors.primary} accessibilityLabel="Pinned" />}
                  <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
                </View>
                {!!preview && <Text numberOfLines={3} style={{ color: theme.colors.textSecondary }}>{preview}</Text>}
                <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>
                  {item.category ? `${item.category} · ` : ''}Edited {new Date(item.updatedAt).toLocaleDateString()}
                </Text>
              </SurfacePressable>
              <HeaderIconButton accessibilityLabel={`Delete note ${title}`} onPress={() => confirmDelete(title, () => { void remove(item); })}>
                <Trash2 size={18} color={theme.colors.danger} />
              </HeaderIconButton>
            </View>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, paddingBottom: 96 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, marginBottom: 4 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 15 },
  note: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderLeftWidth: 4, borderRadius: 14, paddingLeft: 14, paddingVertical: 6 },
  noteBody: { flex: 1, paddingVertical: 6, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 12, marginTop: 2 },
});

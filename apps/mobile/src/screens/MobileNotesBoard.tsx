import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import type { NoteItem } from '@lms/types';
import { SurfacePressable } from '../components/motion/SurfacePressable';
import { RestoreQuickNotes } from '../components/notes/RestoreQuickNotes';
import { AppHeader, ErrorBanner, HeaderIconButton, Screen } from '../components/ui';
import { Text } from '../components/ui/Text';
import { useTheme } from '../hooks/useTheme';
import { openSafeUrl } from '../lib/open-link';
import { useAuthStore } from '../stores/auth-store';

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function noteText(html: string) {
  return html
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|blockquote|pre|tr)\s*>/gi, '\n')
    .replace(/<li(?:\s[^>]*)?>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (!name.startsWith('#')) return entities[name.toLowerCase()] ?? entity;
      const hex = name[1].toLowerCase() === 'x';
      const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    })
    .trim();
}

export function MobileNotesBoard({ instituteCode, webUrl }: { instituteCode: string; webUrl: string }) {
  const theme = useTheme();
  const api = useAuthStore(state => state.api);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(false);
    try {
      const result = await api.workspace.getNotes(instituteCode);
      if (id === requestId.current) setNotes(result.notes);
    } catch {
      if (id === requestId.current) setError(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [api, instituteCode]);

  useEffect(() => {
    void load();
    return () => { requestId.current += 1; };
  }, [load]);

  return <Screen>
    <AppHeader title="Notes" showBack rightAction={
      <HeaderIconButton accessibilityLabel="Open Notes in browser" onPress={() => { void openSafeUrl(webUrl); }}>
        <ArrowUpRight size={20} color={theme.colors.text} />
      </HeaderIconButton>
    } />
    <RestoreQuickNotes />
    <FlatList
      data={notes}
      keyExtractor={note => note.id}
      contentContainerStyle={styles.list}
      refreshing={loading && notes.length > 0}
      onRefresh={load}
      ListHeaderComponent={error ? <ErrorBanner message="Could not load your notes. Check your connection and try again." onRetry={load} retryAccessibilityLabel="Retry loading notes" /> : undefined}
      ListEmptyComponent={loading
        ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Loading notes" />
        : !error ? <Text style={{ color: theme.colors.textSecondary }}>No saved notes yet.</Text> : undefined}
      renderItem={({ item }) => {
        const expanded = expandedId === item.id;
        const title = item.title.trim() || 'Untitled note';
        return <View
          style={[styles.note, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
        >
          <SurfacePressable accessibilityRole="button" accessibilityLabel={title} aria-expanded={expanded}
            onPress={() => setExpandedId(expanded ? null : item.id)} style={styles.noteHeader}
          >
            <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
          </SurfacePressable>
          <Text selectable numberOfLines={expanded ? undefined : 3} style={{ color: theme.colors.textSecondary }}>{noteText(item.content)}</Text>
        </View>;
      }}
    />
  </Screen>;
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  note: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingBottom: 14 },
  noteHeader: { minHeight: 44, justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
});

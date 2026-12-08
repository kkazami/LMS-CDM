import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Send, Users } from 'lucide-react-native';
import type { FlashcardShareRecipient } from '@lms/types';
import { AppHeader, Screen } from '../../../../../src/components/ui';
import { Text } from '../../../../../src/components/ui/Text';
import { Button } from '../../../../../src/components/common/Button';
import { Input } from '../../../../../src/components/common/Input';
import { useTheme } from '../../../../../src/hooks/useTheme';
import { useAuthStore } from '../../../../../src/stores/auth-store';
import { isIcsUser } from '../../../../../src/lib/ite-eligibility';

const STATUS_LABEL = { PENDING: 'Sent', ADDED: 'Added', DISMISSED: 'Dismissed' } as const;

/** ICS: send a copy of one of your decks to classmates. */
export default function ShareDeckScreen() {
  const { deckId, deckTitle } = useLocalSearchParams<{ deckId: string; deckTitle?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const user = useAuthStore(s => s.user);
  const [query, setQuery] = useState('');
  const [recipients, setRecipients] = useState<FlashcardShareRecipient[]>([]);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentCount, setSentCount] = useState<number | null>(null);

  useEffect(() => {
    if (!deckId) return;
    const q = query.trim();
    if (q.length === 1) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { recipients: list } = await api.flashcards.shareRecipients(deckId, q);
        if (active) { setRecipients(list); setError(null); }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Classmates could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }, q ? 300 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [api, deckId, query, sentCount]);

  if (!isIcsUser(user)) {
    return (
      <Screen>
        <AppHeader title="Share deck" showBack />
        <Text style={{ padding: 24, color: theme.colors.textSecondary }}>Sharing decks is available to ICS students.</Text>
      </Screen>
    );
  }

  function toggle(recipient: FlashcardShareRecipient) {
    setSentCount(null);
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(recipient.id)) next.delete(recipient.id);
      else if (next.size < 50) next.set(recipient.id, recipient.name);
      return next;
    });
  }

  async function send() {
    if (!deckId || selected.size === 0) return;
    setSending(true);
    setError(null);
    try {
      const { shared } = await api.flashcards.shareDeck(deckId, [...selected.keys()], message.trim());
      setSentCount(shared);
      setSelected(new Map());
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The deck could not be shared.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <AppHeader title="Share deck" subtitle={deckTitle} showBack />
      <FlatList
        data={recipients}
        keyExtractor={item => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListHeaderComponent={<View style={{ gap: 10, marginBottom: 6 }}>
          <Text style={{ color: theme.colors.textSecondary, lineHeight: 20 }}>
            Each classmate gets their own copy to study and edit. Your deck and progress stay yours.
          </Text>
          <Input placeholder="Search by name or student number" value={query} onChangeText={setQuery} autoCorrect={false} accessibilityLabel="Search ICS students" />
          <Text style={[styles.section, { color: theme.colors.textSecondary }]}>{query.trim().length >= 2 ? 'Search results' : 'Your classmates'}</Text>
        </View>}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 16 }} /> : (
          <View style={styles.empty}>
            <Users size={22} color={theme.colors.textSecondary} />
            <Text style={{ color: theme.colors.textSecondary, textAlign: 'center' }}>
              {query.trim().length >= 2 ? 'No ICS students match that search.' : 'No classmates found yet. Search for a student by name instead.'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const on = selected.has(item.id);
          const detail = [item.section, item.isClassmate ? 'Classmate' : ''].filter(Boolean).join(' · ') || 'ICS student';
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${item.name}, ${detail}${item.shareStatus ? `, ${STATUS_LABEL[item.shareStatus]}` : ''}`}
              onPress={() => toggle(item)}
              style={[styles.row, { backgroundColor: theme.colors.card, borderColor: on ? theme.colors.primary : theme.colors.border }]}
            >
              <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceAlt }]}>
                {item.avatarUrl ? <Image source={{ uri: item.avatarUrl }} style={styles.avatarImage} /> : <Text style={{ color: theme.colors.text, fontWeight: '700' }}>{item.name.slice(0, 1).toUpperCase()}</Text>}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: theme.colors.text, fontWeight: '600' }}>{item.name}</Text>
                <Text numberOfLines={1} style={{ color: theme.colors.textSecondary, fontSize: 13 }}>{detail}</Text>
              </View>
              {item.shareStatus && <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>{STATUS_LABEL[item.shareStatus]}</Text>}
              <View style={[styles.check, { borderColor: on ? theme.colors.primary : theme.colors.border, backgroundColor: on ? theme.colors.primary : 'transparent' }]}>
                {on && <Check size={14} color="#FFFFFF" />}
              </View>
            </Pressable>
          );
        }}
        ListFooterComponent={<View style={{ gap: 10, marginTop: 12 }}>
          <Input label="Message (optional)" value={message} onChangeText={setMessage} maxLength={300} placeholder="e.g. Reviewer for Friday's quiz" multiline />
          {error && <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{error}</Text>}
          {sentCount !== null && (
            <Text accessibilityRole="alert" style={{ color: theme.colors.success ?? theme.colors.primary }}>
              Shared with {sentCount} {sentCount === 1 ? 'student' : 'students'}. They'll find it under "Shared with you".
            </Text>
          )}
          <Button title={sending ? 'Sharing…' : selected.size ? `Share with ${selected.size}` : 'Select classmates'} icon={Send} onPress={send} loading={sending} disabled={sending || selected.size === 0} />
          {sentCount !== null && <Button title="Done" variant="ghost" onPress={() => router.back()} />}
        </View>}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 8, paddingBottom: 48 },
  section: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 38, height: 38 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24 },
});

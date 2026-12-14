import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import type { FlashcardShareDetail } from '@lms/types';
import { AppHeader, ErrorBanner, Screen } from '../../../../../src/components/ui';
import { Text } from '../../../../../src/components/ui/Text';
import { Button } from '../../../../../src/components/common/Button';
import { useTheme } from '../../../../../src/hooks/useTheme';
import { useAuthStore } from '../../../../../src/stores/auth-store';
import { showToast } from '../../../../../src/components/ui/AppDialog';

/** ICS: look through a deck a classmate sent before adding it to your decks. */
export default function SharedDeckPreviewScreen() {
  const { shareId } = useLocalSearchParams<{ shareId: string }>();
  const router = useRouter();
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const [share, setShare] = useState<FlashcardShareDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'add' | 'dismiss' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!shareId) return;
    setLoading(true);
    try {
      setShare(await api.flashcards.getSharedDeck(shareId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This shared deck could not be opened.');
    } finally {
      setLoading(false);
    }
  }, [api, shareId]);

  useEffect(() => { void load(); }, [load]);

  async function respond(action: 'add' | 'dismiss') {
    if (!shareId) return;
    setBusy(action);
    setError(null);
    try {
      const result = await api.flashcards.respondToShare(shareId, action);
      if (action === 'add' && result.deck) {
        try { showToast({ title: 'Added to your decks', preset: 'done' }); } catch { /* toast is optional */ }
        router.replace({ pathname: '/student/flashcards/[deckId]' as any, params: { deckId: result.deck.id, deckTitle: result.deck.title } });
      } else {
        router.back();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
      setBusy(null);
    }
  }

  return (
    <Screen>
      <AppHeader title={share?.title ?? 'Shared deck'} subtitle={share ? `From ${share.senderName}` : undefined} showBack />
      {loading ? <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 40 }} accessibilityLabel="Loading shared deck" /> : (
        <FlatList
          data={share?.cards ?? []}
          keyExtractor={card => card.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={<View style={{ gap: 10 }}>
            {error && <ErrorBanner message={error} onRetry={load} retryAccessibilityLabel="Retry opening the shared deck" />}
            {share && <>
              <Text style={{ color: theme.colors.textSecondary }}>{share.cards.length} {share.cards.length === 1 ? 'card' : 'cards'}{share.description ? ` · ${share.description}` : ''}</Text>
              {!!share.message && <Text style={{ color: theme.colors.text, fontStyle: 'italic' }}>"{share.message}"</Text>}
              <Button title={busy === 'add' ? 'Adding…' : 'Add to my decks'} icon={Plus} onPress={() => respond('add')} loading={busy === 'add'} disabled={!!busy} />
              <Button title="Dismiss" icon={X} variant="ghost" onPress={() => respond('dismiss')} disabled={!!busy} />
            </>}
          </View>}
          renderItem={({ item, index }) => (
            <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Card {index + 1}</Text>
              <Text style={{ color: theme.colors.text, fontWeight: '700' }}>{item.front}</Text>
              <Text style={{ color: theme.colors.textSecondary }}>{item.back}</Text>
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, paddingBottom: 48 },
  card: { gap: 4, borderWidth: 1, borderRadius: 14, padding: 12 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
});

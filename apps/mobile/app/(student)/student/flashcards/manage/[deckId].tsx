import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Layers, Pencil, Plus, Share2, Trash2 } from 'lucide-react-native';
import type { FlashcardCard } from '@lms/types';
import { AppHeader, ErrorBanner, FormModal, HeaderIconButton, SavedDataHint, Screen } from '../../../../../src/components/ui';
import { Text } from '../../../../../src/components/ui/Text';
import { Input } from '../../../../../src/components/common/Input';
import { Button } from '../../../../../src/components/common/Button';
import { EmptyState } from '../../../../../src/components/common/EmptyState';
import { useTheme } from '../../../../../src/hooks/useTheme';
import { useAuthStore } from '../../../../../src/stores/auth-store';
import { fetchWithCache, friendlyError } from '../../../../../src/lib/cached-load';
import { setCachedData } from '../../../../../src/lib/offline-storage';
import { readStudentDraft, writeStudentDraft } from '../../../../../src/lib/student-drafts';
import { isIcsUser } from '../../../../../src/lib/ite-eligibility';
import { showAlert } from '../../../../../src/components/ui/AppDialog';

type CardDraft = { front: string; back: string; hint: string };
const empty: CardDraft = { front: '', back: '', hint: '' };

/** Add, edit and delete the cards inside one of the student's own flashcard decks. */
export default function ManageDeckCardsScreen() {
  const { deckId, deckTitle } = useLocalSearchParams<{ deckId: string; deckTitle?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const isIcs = isIcsUser(useAuthStore(s => s.user));
  const cacheKey = `deck_cards_${deckId}`;

  const [cards, setCards] = useState<FlashcardCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<FlashcardCard | 'new' | null>(null);
  const [form, setForm] = useState<CardDraft>(empty);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const draftKey = editing ? `flashcard:${deckId}:${editing === 'new' ? 'new' : editing.id}` : null;
  const restoring = useRef(false);

  const load = useCallback(async () => {
    if (!deckId) return;
    setError(null);
    try {
      const result = await fetchWithCache(cacheKey, async () => (await api.flashcards.getCards(deckId)).cards);
      setCards(result.data);
      setStale(result.stale);
    } catch (err) {
      setError(friendlyError(err, 'the cards in this deck'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, deckId, cacheKey]);

  useEffect(() => { void load(); }, [load]);

  // Restore an interrupted card edit, then keep the form saved on the device while typing.
  useEffect(() => {
    if (!draftKey) return;
    restoring.current = true;
    readStudentDraft<CardDraft>(draftKey)
      .then(draft => { if (draft && (draft.front || draft.back || draft.hint)) setForm(draft); })
      .catch(() => {})
      .finally(() => { restoring.current = false; });
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || restoring.current) return;
    const timer = setTimeout(() => { void writeStudentDraft(draftKey, form).catch(() => {}); }, 400);
    return () => clearTimeout(timer);
  }, [draftKey, form]);

  const persist = (next: FlashcardCard[]) => { setCards(next); void setCachedData(cacheKey, next); };

  function openEditor(card?: FlashcardCard) {
    setForm(card ? { front: card.front, back: card.back, hint: card.hint || '' } : empty);
    setFormError('');
    setEditing(card ?? 'new');
  }

  async function save() {
    if (!deckId || !editing || saving) return;
    const front = form.front.trim(), back = form.back.trim(), hint = form.hint.trim();
    if (!front || !back) { setFormError('Both the question and the answer are required.'); return; }
    setSaving(true); setFormError('');
    try {
      if (editing === 'new') {
        const { card } = await api.flashcards.createCard({ deckId, front, back, hint, orderIndex: cards.length });
        persist([...cards, card]);
      } else {
        const { card } = await api.flashcards.updateCard(editing.id, { front, back, hint });
        persist(cards.map(item => (item.id === card.id ? { ...item, ...card } : item)));
      }
      if (draftKey) await writeStudentDraft(draftKey, null).catch(() => {});
      setEditing(null);
    } catch (err) {
      setFormError(`${friendlyError(err, 'this card').replace('Could not load', 'Could not save')} Your text is kept on this device.`);
    } finally {
      setSaving(false);
    }
  }

  function remove(card: FlashcardCard) {
    const run = async () => {
      const previous = cards;
      persist(cards.filter(item => item.id !== card.id));
      try { await api.flashcards.deleteCard(card.id); }
      catch (err) { persist(previous); setError(friendlyError(err, 'this card').replace('Could not load', 'Could not delete')); }
    };
    const message = 'Delete this card? Its review progress will be removed too.';
    if (Platform.OS === 'web') { if (typeof window === 'undefined' || window.confirm(message)) void run(); return; }
    showAlert('Delete card', message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void run(); } }]);
  }

  return (
    <Screen>
      <AppHeader
        title="Edit cards"
        subtitle={deckTitle || 'Flashcard deck'}
        showBack
        rightAction={<HeaderIconButton accessibilityLabel="Add a card" onPress={() => openEditor()}><Plus size={22} color={theme.colors.text} /></HeaderIconButton>}
      />
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} accessibilityLabel="Loading cards" /> : (
        <FlatList
          data={cards}
          keyExtractor={card => card.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={theme.colors.primary} />}
          ListHeaderComponent={<>
            {error && <ErrorBanner message={error} onRetry={load} retryAccessibilityLabel="Retry loading cards" />}
            <SavedDataHint visible={stale && !error} label="cards" onRetry={load} />
            {cards.length > 0 && <Button title="Practice this deck" variant="outline" icon={Layers}
              onPress={() => router.push({ pathname: '/student/flashcards/[deckId]' as any, params: { deckId, deckTitle } })} />}
            {isIcs && cards.length > 0 && <Button title="Share with classmates" variant="ghost" icon={Share2}
              onPress={() => router.push({ pathname: '/student/flashcards/share/[deckId]' as any, params: { deckId, deckTitle } })} />}
          </>}
          ListEmptyComponent={error ? undefined : <EmptyState icon={Layers} title="No cards yet" message="Add a question and answer to start practicing this deck." actionLabel="Add a card" onAction={() => openEditor()} />}
          renderItem={({ item, index }) => (
            <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Card {index + 1}</Text>
                <Text style={{ color: theme.colors.text, fontWeight: '700' }} numberOfLines={3}>{item.front}</Text>
                <Text style={{ color: theme.colors.textSecondary }} numberOfLines={3}>{item.back}</Text>
              </View>
              <HeaderIconButton accessibilityLabel={`Edit card ${index + 1}`} onPress={() => openEditor(item)}><Pencil size={18} color={theme.colors.primary} /></HeaderIconButton>
              <HeaderIconButton accessibilityLabel={`Delete card ${index + 1}`} onPress={() => remove(item)}><Trash2 size={18} color={theme.colors.danger} /></HeaderIconButton>
            </View>
          )}
        />
      )}
      <FormModal
        visible={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add card' : 'Edit card'}
        subtitle="Unsaved text is kept on this device"
        actions={<Button title={saving ? 'Saving…' : 'Save card'} onPress={save} loading={saving} disabled={saving} />}
      >
        <Input label="Question (front)" value={form.front} onChangeText={front => setForm(f => ({ ...f, front }))} multiline placeholder="e.g. What is a balance sheet?" />
        <Input label="Answer (back)" value={form.back} onChangeText={back => setForm(f => ({ ...f, back }))} multiline placeholder="The answer you want to recall" />
        <Input label="Hint (optional)" value={form.hint} onChangeText={hint => setForm(f => ({ ...f, hint }))} placeholder="A nudge shown on request" />
        {!!formError && <Text accessibilityRole="alert" style={{ color: theme.colors.danger, marginTop: 4 }}>{formError}</Text>}
      </FormModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, paddingBottom: 48 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, borderWidth: 1, borderRadius: 14, padding: 12 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
});

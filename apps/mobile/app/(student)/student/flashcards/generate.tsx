import React, { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { FileText, Pencil, Save, Sparkles, Trash2 } from 'lucide-react-native';
import type { FlashcardFileInfo, GeneratedFlashcard } from '@lms/types';
import { AppHeader, FormModal, HeaderIconButton, Screen } from '../../../../src/components/ui';
import { Text } from '../../../../src/components/ui/Text';
import { Button } from '../../../../src/components/common/Button';
import { Input } from '../../../../src/components/common/Input';
import { useTheme } from '../../../../src/hooks/useTheme';
import { useAuthStore } from '../../../../src/stores/auth-store';
import { isIcsUser } from '../../../../src/lib/ite-eligibility';
import { showToast } from '../../../../src/components/ui/AppDialog';

const MAX_MB = 25;
const DOCUMENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
  'text/comma-separated-values',
];
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: DOCUMENT_TYPES[0], pptx: DOCUMENT_TYPES[1], docx: DOCUMENT_TYPES[2], txt: 'text/plain', csv: 'text/csv',
};

type PickedFile = { uri: string; name: string; mimeType: string };
type Step = 'pick' | 'reading' | 'ready' | 'generating' | 'preview' | 'saving';

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error && error.message && !/^HTTP \d+/.test(error.message) ? error.message : fallback;
}

/** ICS: pick notes, slides or a PDF and turn them into an editable flashcard deck. */
export default function GenerateFlashcardsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const user = useAuthStore(s => s.user);
  const [step, setStep] = useState<Step>('pick');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [info, setInfo] = useState<FlashcardFileInfo | null>(null);
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [cards, setCards] = useState<GeneratedFlashcard[]>([]);
  const [deckTitle, setDeckTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [form, setForm] = useState<GeneratedFlashcard>({ front: '', back: '' });

  const total = info?.totalPages ?? info?.totalSlides ?? 0;
  const unit = info?.fileType === 'pptx' ? 'slide' : 'page';

  if (!isIcsUser(user)) {
    return (
      <Screen>
        <AppHeader title="Generate flashcards" showBack />
        <Text style={{ padding: 24, color: theme.colors.textSecondary }}>Generating flashcards from your own files is available to ICS students.</Text>
      </Screen>
    );
  }

  async function pick() {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: DOCUMENT_TYPES, copyToCacheDirectory: true, multiple: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      const extension = asset.name.split('.').pop()?.toLowerCase() ?? '';
      if (!MIME_BY_EXTENSION[extension]) { setError('Choose a PDF, PowerPoint (.pptx), Word (.docx), TXT, or CSV file.'); return; }
      if (asset.size && asset.size > MAX_MB * 1024 * 1024) { setError(`Choose a file smaller than ${MAX_MB} MB.`); return; }
      const picked = { uri: asset.uri, name: asset.name, mimeType: asset.mimeType || MIME_BY_EXTENSION[extension] };
      setFile(picked);
      setDeckTitle(`${asset.name.replace(/\.[^.]+$/, '')} Flashcards`);
      setRangeFrom(''); setRangeTo('');
      setInfo(null);
      setStep('reading');
      try {
        setInfo(await api.flashcards.inspectFile(picked.uri, picked.name, picked.mimeType));
      } catch {
        // Page counts only power the optional range; the whole file can still be used.
      }
      setStep('ready');
    } catch (err) {
      setError(messageOf(err, 'This file could not be opened. Choose it again.'));
    }
  }

  function selection(): { selectedPages?: number[]; selectedSlides?: number[] } | null {
    if (!total || (!rangeFrom.trim() && !rangeTo.trim())) return {};
    const from = Number(rangeFrom || 1), to = Number(rangeTo || total);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > total || from > to) return null;
    if (to - from + 1 > 500) return null;
    const range = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    return info?.fileType === 'pptx' ? { selectedSlides: range } : { selectedPages: range };
  }

  async function generate() {
    if (!file) return;
    const picked = selection();
    if (!picked) { setError(`Enter ${unit}s between 1 and ${total} (up to 500 at a time).`); return; }
    setError(null);
    setStep('generating');
    try {
      const result = await api.flashcards.generateFromFile(file.uri, file.name, file.mimeType, picked);
      setCards(result.cards);
      setStep('preview');
    } catch (err) {
      setError(messageOf(err, 'Flashcards could not be generated. Try again.'));
      setStep('ready');
    }
  }

  async function save() {
    const ready = cards.map(card => ({ front: card.front.trim(), back: card.back.trim(), ...(card.hint?.trim() ? { hint: card.hint.trim() } : {}) }))
      .filter(card => card.front && card.back);
    if (!deckTitle.trim()) { setError('Give the deck a title.'); return; }
    if (!ready.length) { setError('Keep at least one card.'); return; }
    setError(null);
    setStep('saving');
    try {
      const { deckId } = await api.flashcards.saveGeneratedDeck({ deckTitle: deckTitle.trim(), sourceName: file?.name ?? '', deckColor: theme.colors.primary, cards: ready });
      try { showToast({ title: 'Deck saved', message: `${ready.length} cards ready to practice.`, preset: 'done' }); } catch { /* toast is optional */ }
      router.replace({ pathname: '/student/flashcards/manage/[deckId]' as any, params: { deckId, deckTitle: deckTitle.trim() } });
    } catch (err) {
      setError(messageOf(err, 'The deck could not be saved. Your cards are still here; try again.'));
      setStep('preview');
    }
  }

  function openEditor(index: number) {
    setForm({ ...cards[index], hint: cards[index].hint ?? '' });
    setEditingIndex(index);
  }

  function saveCard() {
    if (editingIndex === null || !form.front.trim() || !form.back.trim()) return;
    setCards(prev => prev.map((card, i) => (i === editingIndex ? { ...form } : card)));
    setEditingIndex(null);
  }

  const busy = step === 'reading' || step === 'generating';
  const errorBanner = error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null;

  if (step === 'preview' || step === 'saving') {
    return (
      <Screen>
        <AppHeader title="Review cards" subtitle={file?.name} showBack />
        <FlatList
          data={cards}
          keyExtractor={(_, index) => String(index)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={<View style={{ gap: 8 }}>
            <Input label="Deck title" value={deckTitle} onChangeText={setDeckTitle} />
            <Text style={{ color: theme.colors.textSecondary }}>{cards.length} {cards.length === 1 ? 'card' : 'cards'} found. Edit or remove any before saving.</Text>
            {errorBanner}
          </View>}
          renderItem={({ item, index }) => (
            <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Card {index + 1}</Text>
                <Text style={{ color: theme.colors.text, fontWeight: '700' }}>{item.front}</Text>
                <Text style={{ color: theme.colors.textSecondary }}>{item.back}</Text>
              </View>
              <HeaderIconButton accessibilityLabel={`Edit card ${index + 1}`} onPress={() => openEditor(index)}><Pencil size={18} color={theme.colors.primary} /></HeaderIconButton>
              <HeaderIconButton accessibilityLabel={`Remove card ${index + 1}`} onPress={() => setCards(prev => prev.filter((_, i) => i !== index))}><Trash2 size={18} color={theme.colors.danger} /></HeaderIconButton>
            </View>
          )}
          ListFooterComponent={<View style={{ gap: 10, marginTop: 8 }}>
            <Button title={step === 'saving' ? 'Saving…' : `Save deck (${cards.length})`} icon={Save} onPress={save} loading={step === 'saving'} disabled={step === 'saving' || cards.length === 0} />
            <Button title="Choose another file" variant="ghost" onPress={() => { setCards([]); setFile(null); setInfo(null); setStep('pick'); }} disabled={step === 'saving'} />
          </View>}
        />
        <FormModal
          visible={editingIndex !== null}
          onClose={() => setEditingIndex(null)}
          title="Edit card"
          actions={<Button title="Done" onPress={saveCard} disabled={!form.front.trim() || !form.back.trim()} />}
        >
          <Input label="Question (front)" value={form.front} onChangeText={front => setForm(f => ({ ...f, front }))} multiline />
          <Input label="Answer (back)" value={form.back} onChangeText={back => setForm(f => ({ ...f, back }))} multiline />
          <Input label="Hint (optional)" value={form.hint ?? ''} onChangeText={hint => setForm(f => ({ ...f, hint }))} />
        </FormModal>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader title="Generate flashcards" subtitle="From notes, slides or a PDF" showBack />
      <View style={styles.body}>
        <View style={[styles.panel, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
          <FileText size={32} color={theme.colors.primary} />
          <Text style={[styles.title, { color: theme.colors.text }]}>{file ? file.name : 'Choose a file'}</Text>
          <Text style={{ color: theme.colors.textSecondary, textAlign: 'center' }}>
            {file && info && total
              ? `${total} ${unit}${total === 1 ? '' : 's'}`
              : `PDF, PowerPoint (.pptx), Word (.docx), TXT or CSV, up to ${MAX_MB} MB. We find terms, definitions and lists; the file itself isn't saved.`}
          </Text>
          <Button title={file ? 'Choose a different file' : 'Choose a file'} variant={file ? 'outline' : 'primary'} icon={FileText} onPress={pick} disabled={busy} />
        </View>

        {step === 'ready' && file && total > 1 && (
          <View style={{ gap: 8 }}>
            <Text style={{ color: theme.colors.text, fontWeight: '600' }}>Only some {unit}s? (optional)</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}><Input label={`From ${unit}`} keyboardType="number-pad" placeholder="1" value={rangeFrom} onChangeText={setRangeFrom} /></View>
              <View style={{ flex: 1 }}><Input label={`To ${unit}`} keyboardType="number-pad" placeholder={String(total)} value={rangeTo} onChangeText={setRangeTo} /></View>
            </View>
          </View>
        )}

        {errorBanner}

        {busy ? (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={{ color: theme.colors.textSecondary }}>{step === 'reading' ? 'Reading the file…' : 'Finding terms and definitions…'}</Text>
          </View>
        ) : file && step === 'ready' ? (
          <Button title="Generate flashcards" icon={Sparkles} onPress={generate} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 16 },
  panel: { alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 20 },
  title: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  list: { padding: 16, gap: 10, paddingBottom: 48 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, borderWidth: 1, borderRadius: 14, padding: 12 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  error: { fontSize: 14, lineHeight: 20 },
});

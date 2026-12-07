import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeftRight, Keyboard, RotateCcw, Sparkles, Trophy, X, Zap } from 'lucide-react-native';
import {
  FLASHCARD_RATING_LABEL, FLASHCARD_SORT_LABEL, buildStudyQueue, cardRating, compareTypedAnswer, progressAfterRating, readSchedule,
  requeueGap, summarizeReview, type FlashcardCard, type FlashcardRating, type FlashcardRatingFilter, type FlashcardSort,
} from '@lms/types';
import { Text } from '../ui/Text';
import { FlashcardPractice } from './FlashcardPractice';
import { useTheme } from '../../hooks/useTheme';
import { tapHaptic } from '../../lib/ics-design';
import { queueCardCompletion, queueCardReview, syncCardQueue } from '../../lib/flashcard-queue';

type Phase = 'setup' | 'studying' | 'summary';
const FILTERS: FlashcardRatingFilter[] = ['bad', 'ok', 'good', 'unrated'];
const SORTS: FlashcardSort[] = ['smart', 'random', 'newest', 'oldest'];
const DOT: Record<FlashcardRatingFilter, string> = { bad: '#F43F5E', ok: '#F59E0B', good: '#10B981', unrated: '#94A3B8' };

interface Props {
  deckId: string;
  title: string;
  cards: FlashcardCard[];
  onCardsChange: (cards: FlashcardCard[]) => void;
  onClose: () => void;
  onEdit: () => void;
  notice: (message: string | null, dismiss: () => void) => React.ReactNode;
}

/** ICS flashcards on mobile: setup (filters, order, swap, typing) → Bad/OK/Good review with spaced repetition → summary. */
export function IcsFlashcardSession({ deckId, title, cards, onCardsChange, onClose, onEdit, notice }: Props) {
  const theme = useTheme(), insets = useSafeAreaInsets(), dark = theme.isDark;
  const ink = dark ? '#F1F5F9' : '#152033', secondary = dark ? '#ACB5C5' : '#52627A', face = dark ? '#171C27' : '#FFFFFF', edge = dark ? '#343B49' : '#D5DBE4';
  const accent = dark ? '#F2B574' : '#A9470A', accentInk = dark ? '#1A1206' : '#FFFFFF';
  const [phase, setPhase] = useState<Phase>('setup');
  const [filters, setFilters] = useState<FlashcardRatingFilter[]>([]);
  const [sort, setSort] = useState<FlashcardSort>('smart');
  const [swap, setSwap] = useState(false);
  const [typingMode, setTypingMode] = useState(false);
  const [queue, setQueue] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<{ cardId: string; rating: FlashcardRating }[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [expEarned, setExpEarned] = useState(0);
  const requeues = useRef(new Map<string, number>());
  const startedAt = useRef(Date.now());
  const completionKey = useRef('');
  const savingRef = useRef(false);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  const byId = useMemo(() => new Map(cards.map(card => [card.id, card])), [cards]);
  const summary = useMemo(() => summarizeReview(cards), [cards]);
  const counts = useMemo(() => {
    const c: Record<FlashcardRatingFilter, number> = { bad: 0, ok: 0, good: 0, unrated: 0 };
    for (const card of cards) c[cardRating(card)] += 1;
    return c;
  }, [cards]);
  const selection = useMemo(() => buildStudyQueue(cards, { ratings: filters, sort }), [cards, filters, sort]);
  const card = phase === 'studying' ? byId.get(queue[index]) : undefined;
  const answer = card ? (swap ? card.front : card.back) : '';
  const comparison = useMemo(() => (checked && card ? compareTypedAnswer(typed, answer) : null), [checked, card, typed, answer]);

  const resetCard = () => { setFlipped(false); setShowHint(false); setTyped(''); setChecked(false); };
  const start = (list: FlashcardCard[]) => {
    if (!list.length) return;
    requeues.current.clear();
    startedAt.current = Date.now();
    completionKey.current = `cards-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setQueue(list.map(c => c.id)); setIndex(0); setResults([]); setExpEarned(0); setMessage(null);
    resetCard(); setPhase('studying');
  };

  const finish = useCallback(async (rated: { cardId: string }[]) => {
    setPhase('summary');
    const reviewed = new Set(rated.map(r => r.cardId)).size;
    const durationSeconds = Math.floor((Date.now() - startedAt.current) / 1000);
    if (reviewed < 3 || durationSeconds < 5) return;
    const key = completionKey.current;
    try {
      await queueCardCompletion({ deckId, cardsReviewed: reviewed, durationSeconds, idempotencyKey: key });
      const res = await syncCardQueue();
      if (completionKey.current === key) setExpEarned(previous => Math.max(previous, res.expEarned ?? 0));
    } catch {
      setMessage('Saved on this device · sync pending. Your ratings and reward will sync when you reconnect.');
    }
  }, [deckId]);

  const rate = async (rating: FlashcardRating) => {
    if (!card || !flipped || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await queueCardReview(card.id, rating === 'good' ? 'knew_it' : 'still_learning', rating);
    } catch {
      setMessage('This rating could not save on this device. Reconnect to verify your sign-in, then rate again.');
      savingRef.current = false; setSaving(false);
      return;
    }
    const now = new Date();
    onCardsChange(cardsRef.current.map(c => (c.id === card.id ? { ...c, progress: progressAfterRating(c.progress, rating, now) } : c)));
    const rated = [...results, { cardId: card.id, rating }];
    setResults(rated);
    void syncCardQueue().catch(() => setMessage('Saved on this device · sync pending. Your ratings will retry after you reconnect.'));
    // Weak cards come back later in this session (at most twice each).
    const gap = requeueGap(rating);
    const times = requeues.current.get(card.id) ?? 0;
    let nextQueue = queue;
    if (gap !== null && times < 2) {
      requeues.current.set(card.id, times + 1);
      const at = Math.min(queue.length, index + 1 + gap);
      nextQueue = [...queue.slice(0, at), card.id, ...queue.slice(at)];
      setQueue(nextQueue);
    }
    savingRef.current = false; setSaving(false);
    if (index + 1 >= nextQueue.length) { void finish(rated); return; }
    setIndex(index + 1); resetCard();
  };

  useEffect(() => { if (phase !== 'studying') savingRef.current = false; }, [phase]);

  if (phase === 'studying' && card) {
    const last = readSchedule(card.progress)?.rating;
    return <FlashcardPractice
      card={card} title={title} index={index} count={queue.length} flipped={flipped} saving={saving} showHint={showHint}
      onHint={() => setShowHint(v => !v)}
      onFlip={() => { if (!flipped && typingMode) setChecked(true); setFlipped(v => !v); }}
      onClose={() => setPhase('setup')} onEdit={onEdit} onRate={rating => { void rate(rating); }}
      notice={notice(message, () => setMessage(null))}
      review={{
        swap, subtitle: last ? `last: ${FLASHCARD_RATING_LABEL[last]}` : 'new',
        canPrev: index > 0,
        onPrev: () => { if (index > 0) { setIndex(index - 1); resetCard(); } },
        onNext: () => { if (index + 1 >= queue.length) void finish(results); else { setIndex(index + 1); resetCard(); } },
        nextLabel: index + 1 >= queue.length ? 'Finish' : 'Skip',
        typing: typingMode ? { value: typed, onChange: setTyped, checked, verdict: comparison?.verdict ?? null, suggested: comparison?.suggested ?? null } : undefined,
      }}
    />;
  }

  const shell = (children: React.ReactNode) => <LinearGradient colors={dark ? ['#4A290F', '#151B28', '#0D131F'] : ['#F5E7D5', '#F1F3F7', '#EDF0F5']} style={[styles.root, { paddingTop: insets.top }]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close flashcards" onPress={onClose} style={styles.icon}><X size={27} color={ink} /></Pressable>
      <Text numberOfLines={2} style={[styles.title, { color: ink }]}>{title}</Text>
    </View>
    <ScrollView contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>{notice(message, () => setMessage(null))}{children}</ScrollView>
  </LinearGradient>;

  if (phase === 'summary') {
    const latest = new Map(results.map(r => [r.cardId, r.rating] as const));
    const tally = { bad: 0, ok: 0, good: 0 };
    for (const r of latest.values()) tally[r] += 1;
    const weak = cards.filter(c => { const r = latest.get(c.id); return r === 'bad' || r === 'ok'; });
    return shell(<View style={[styles.panel, { backgroundColor: face, borderColor: edge, alignItems: 'center' }]}>
      <View style={[styles.trophy, { backgroundColor: `${accent}22` }]}><Trophy size={40} color={accent} /></View>
      <Text style={[styles.h1, { color: ink }]}>Session complete</Text>
      <Text style={[styles.sub, { color: secondary }]}>{latest.size} card{latest.size === 1 ? '' : 's'} reviewed · {summary.mastered} of {summary.total} mastered</Text>
      {expEarned > 0 && <View style={[styles.exp, { borderColor: '#F59E0B' }]}><Zap size={18} color="#F59E0B" /><Text style={{ color: '#B45309', fontWeight: '700' }}>+{expEarned} EXP</Text></View>}
      <View style={styles.tallyRow}>
        {(['bad', 'ok', 'good'] as const).map(r => <View key={r} style={[styles.tally, { borderColor: edge }]}>
          <View style={[styles.dot, { backgroundColor: DOT[r] }]} />
          <Text style={[styles.tallyNum, { color: ink }]}>{tally[r]}</Text>
          <Text style={{ color: secondary, fontSize: 12 }}>{FLASHCARD_RATING_LABEL[r]}</Text>
        </View>)}
      </View>
      {weak.length > 0 && <PrimaryButton label={`Review ${weak.length} Bad & OK card${weak.length === 1 ? '' : 's'}`} icon={<RotateCcw size={18} color={accentInk} />} color={accent} ink={accentInk} onPress={() => start(buildStudyQueue(weak, { sort: 'smart' }))} />}
      <OutlineButton label="Study again" color={ink} edge={edge} onPress={() => setPhase('setup')} />
      <OutlineButton label="Done" color={ink} edge={edge} onPress={onClose} />
    </View>);
  }

  const toggle = (f: FlashcardRatingFilter) => { tapHaptic('selection'); setFilters(list => (list.includes(f) ? list.filter(x => x !== f) : [...list, f])); };
  return shell(<>
    <View style={[styles.panel, { backgroundColor: face, borderColor: edge }]}>
      <View style={styles.statsRow}>
        {([['Reviewed', `${summary.reviewed}/${summary.total}`], ['Mastered', String(summary.mastered)], ['Due now', String(summary.due)]] as const).map(([label, value]) => <View key={label} style={styles.stat}>
          <Text style={[styles.statNum, { color: ink }]}>{value}</Text><Text style={{ color: secondary, fontSize: 12 }}>{label}</Text>
        </View>)}
      </View>
      <View style={[styles.bar, { backgroundColor: dark ? '#262C38' : '#E5E9F0' }]}>
        {(['good', 'ok', 'bad'] as const).map(r => <View key={r} style={{ backgroundColor: DOT[r], width: `${summary.total ? (summary[r] / summary.total) * 100 : 0}%` }} />)}
      </View>
    </View>

    <Text style={[styles.section, { color: ink }]}>Cards to study</Text>
    <Text style={[styles.note, { color: secondary }]}>Leave all off to study every card.</Text>
    <View style={styles.chips}>
      {FILTERS.map(f => {
        const on = filters.includes(f);
        return <Pressable key={f} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${FLASHCARD_RATING_LABEL[f]}, ${counts[f]} cards`} onPress={() => toggle(f)}
          style={[styles.chip, { borderColor: on ? accent : edge, backgroundColor: on ? `${accent}1F` : face }]}>
          <View style={[styles.dot, { backgroundColor: DOT[f] }]} />
          <Text style={{ color: ink, fontWeight: '600', fontSize: 14 }}>{FLASHCARD_RATING_LABEL[f]}</Text>
          <Text style={{ color: secondary, fontSize: 12 }}>{counts[f]}</Text>
        </Pressable>;
      })}
    </View>

    <Text style={[styles.section, { color: ink }]}>Order</Text>
    <View accessibilityRole="radiogroup" style={[styles.segmented, { backgroundColor: dark ? '#262C38' : '#E5E9F0' }]}>
      {SORTS.map(s => <Pressable key={s} accessibilityRole="radio" accessibilityState={{ checked: sort === s }} onPress={() => { tapHaptic('selection'); setSort(s); }}
        style={[styles.segment, sort === s && { backgroundColor: face }]}>
        {s === 'smart' && <Sparkles size={13} color={sort === s ? ink : secondary} />}
        <Text numberOfLines={1} style={{ color: sort === s ? ink : secondary, fontWeight: '600', fontSize: 13 }}>{s === 'smart' ? 'Smart' : s === 'newest' ? 'Newest' : s === 'oldest' ? 'Oldest' : FLASHCARD_SORT_LABEL[s]}</Text>
      </Pressable>)}
    </View>
    {sort === 'smart' && <Text style={[styles.note, { color: secondary, marginTop: 6 }]}>Due and weak cards first (Bad, then OK), then new ones. Cards you know well come back later.</Text>}

    <View style={[styles.panel, { backgroundColor: face, borderColor: edge, marginTop: 18, paddingVertical: 4 }]}>
      <SwitchRow icon={<ArrowLeftRight size={20} color={secondary} />} label="Swap sides" detail="See the answer, recall the question" value={swap} onChange={setSwap} ink={ink} secondary={secondary} accent={accent} />
      <View style={[styles.sep, { backgroundColor: edge }]} />
      <SwitchRow icon={<Keyboard size={20} color={secondary} />} label="Type your answer" detail="Write it first, then compare" value={typingMode} onChange={setTypingMode} ink={ink} secondary={secondary} accent={accent} />
    </View>

    <PrimaryButton label={selection.length ? `Start ${selection.length} card${selection.length === 1 ? '' : 's'}` : 'No cards match these filters'} disabled={!selection.length} color={accent} ink={accentInk} onPress={() => start(selection)} />
    <OutlineButton label="Edit cards" color={ink} edge={edge} onPress={onEdit} />
  </>);
}

function SwitchRow({ icon, label, detail, value, onChange, ink, secondary, accent }: { icon: React.ReactNode; label: string; detail: string; value: boolean; onChange: (v: boolean) => void; ink: string; secondary: string; accent: string }) {
  return <View style={styles.switchRow}>
    {icon}
    <View style={{ flex: 1 }}><Text style={{ color: ink, fontWeight: '600', fontSize: 15 }}>{label}</Text><Text style={{ color: secondary, fontSize: 12, marginTop: 2 }}>{detail}</Text></View>
    <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: accent }} />
  </View>;
}
function PrimaryButton({ label, onPress, disabled, color, ink, icon }: { label: string; onPress: () => void; disabled?: boolean; color: string; ink: string; icon?: React.ReactNode }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: color, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
    {icon}<Text style={{ color: ink, fontWeight: '700', fontSize: 16 }}>{label}</Text>
  </Pressable>;
}
function OutlineButton({ label, onPress, color, edge }: { label: string; onPress: () => void; color: string; edge: string }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, styles.outline, { borderColor: edge, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
    <Text style={{ color, fontWeight: '600', fontSize: 15 }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, width: '100%', maxWidth: 800, alignSelf: 'center' },
  icon: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 18, lineHeight: 25, fontWeight: '700' },
  body: { paddingHorizontal: 16, width: '100%', maxWidth: 800, alignSelf: 'center' },
  panel: { borderWidth: 1, borderRadius: 18, padding: 16 },
  statsRow: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statNum: { fontSize: 22, fontWeight: '800' },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
  section: { fontSize: 15, fontWeight: '700', marginTop: 22 },
  note: { fontSize: 12, lineHeight: 18, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, borderWidth: 1.5, borderRadius: 21, paddingHorizontal: 14 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3, marginTop: 10 },
  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 40, borderRadius: 9, paddingHorizontal: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 32 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 14, marginTop: 14, alignSelf: 'stretch' },
  outline: { borderWidth: 1, marginTop: 10 },
  trophy: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 14, marginTop: 4, textAlign: 'center' },
  exp: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, marginTop: 12 },
  tallyRow: { flexDirection: 'row', gap: 10, marginTop: 16, alignSelf: 'stretch' },
  tally: { flex: 1, alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 14, paddingVertical: 12 },
  tallyNum: { fontSize: 22, fontWeight: '800' },
});

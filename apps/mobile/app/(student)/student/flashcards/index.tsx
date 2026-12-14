import { useIcsStyles } from '../../../../src/hooks/useIcsStyles';
import { Text } from '../../../../src/components/ui/Text';
import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Layers,
  Plus,
  Play,
  Pencil,
  MoreHorizontal,
  Share2,
} from 'lucide-react-native';
import { FlashcardSharedSection } from '../../../../src/components/institute/FlashcardSharedSection';
import { useMobilePresentation } from '../../../../src/components/presentation/MobilePresentation';
import { isIcsUser } from '../../../../src/lib/ite-eligibility';
import { ActionMenu } from '../../../../src/components/ui/ActionMenu';
import { EmptyState } from '../../../../src/components/common/EmptyState';
import { SurfacePressable } from '../../../../src/components/motion/SurfacePressable';
import { icsInk, icsTint } from '../../../../src/lib/ics-design';
import { useAuthStore } from '../../../../src/stores/auth-store';
import { useTheme } from '../../../../src/hooks/useTheme';
import { useResponsive } from '../../../../src/hooks/useResponsive';
import { Badge } from '../../../../src/components/common/Badge';
import { Card } from '../../../../src/components/common/Card';
import { Button } from '../../../../src/components/common/Button';
import { Input } from '../../../../src/components/common/Input';
import {
  Screen,
  AppHeader,
  HeaderIconButton,
  FormModal,
  ErrorBanner,
  SkeletonBlock,
} from '../../../../src/components/ui';
import { TOUCH_TARGET } from '../../../../src/lib/typography';
import { radius, spacing } from '../../../../src/lib/theme';
import { getCachedData, setCachedData } from '../../../../src/lib/offline-storage';
import type { FlashcardDeck, ReceivedFlashcardShare } from '@lms/types';
import { showAlert, showToast } from '../../../../src/components/ui/AppDialog';

export default function StudentFlashcardsListScreen() {
  const styles = useIcsStyles(incumbentStyles, icsStyles);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const api = useAuthStore((s) => s.api);
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const calm = isIcsV2 && isIcsUser(user);
  // ICS only: generate decks from files and share decks with classmates.
  const isIcs = isIcsUser(user);
  const [shares, setShares] = useState<ReceivedFlashcardShare[]>([]);
  const { s, font, maxFontSizeMultiplier } = useResponsive();

  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  // ICS: filter decks by tag (tags belong to decks; cards have none of their own).
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const allTags = Array.from(new Set(decks.flatMap(deck => deck.tags ?? []).map(tag => tag.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const activeTag = calm && tagFilter && allTags.includes(tagFilter) ? tagFilter : null;
  const visibleDecks = activeTag ? decks.filter(deck => (deck.tags ?? []).some(tag => tag.trim() === activeTag)) : decks;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Async loads read the latest decks; the captured `decks` would stay the first render's [].
  const decksRef = useRef<FlashcardDeck[]>([]);
  decksRef.current = decks;

  // Create Deck Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [selectedColor, setSelectedColor] = useState(theme.colors.primary);
  const [savingDeck, setSavingDeck] = useState(false);

  const loadDecks = async () => {
    try {
      setErrorMessage(null);
      const cached = decksRef.current.length ? null : await getCachedData<FlashcardDeck[]>('student_flashcard_decks');
      if (cached && cached.length > 0) {
        decksRef.current = cached;
        setDecks(cached);
        setLoading(false);
      }

      const instituteCode = user?.institute?.code || 'ics';
      const response = await api.flashcards.listDecks(instituteCode);
      if (response?.decks) {
        setDecks(response.decks);
        await setCachedData('student_flashcard_decks', response.decks);
      }
    } catch (err: any) {
      setErrorMessage(decksRef.current.length
        ? 'Showing your saved decks. They could not be refreshed; check your connection and retry.'
        : err?.message || 'Could not load flashcard decks. Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadShares = async () => {
    if (!isIcs) return;
    try {
      setShares((await api.flashcards.listSharedWithMe()).shares);
    } catch {
      // The deck list works without this section; keep what is shown.
    }
  };

  // Reload on focus so decks made or added on other screens appear when coming back.
  useFocusEffect(useCallback(() => {
    void loadDecks();
    void loadShares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, isIcs]));

  const onRefresh = () => {
    setRefreshing(true);
    loadDecks();
    void loadShares();
  };

  const openShare = (deck: FlashcardDeck) => {
    if ((deck.cardCount || 0) === 0) {
      showAlert('Add cards first', 'Add at least one card before sharing this deck.');
      return;
    }
    router.push({ pathname: '/student/flashcards/share/[deckId]' as any, params: { deckId: deck.id, deckTitle: deck.title } });
  };

  const handleShareHandled = (shareId: string, deck?: FlashcardDeck) => {
    setShares(prev => prev.filter(share => share.id !== shareId));
    if (deck) {
      const updated = [deck, ...decksRef.current.filter(item => item.id !== deck.id)];
      setDecks(updated);
      void setCachedData('student_flashcard_decks', updated);
      try { showToast({ title: 'Added to your decks', preset: 'done' }); } catch { /* toast is optional */ }
    }
  };

  const tagChips = calm && allTags.length > 0 ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 14 }} accessibilityLabel="Filter decks by tag">
      {[null, ...allTags].map(tag => {
        const on = activeTag === tag;
        return (
          <TouchableOpacity key={tag ?? '__all'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setTagFilter(tag)}
            style={{ minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, borderColor: on ? theme.colors.primary : theme.colors.border, backgroundColor: on ? `${theme.colors.primary}1F` : theme.colors.card }}>
            <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: 14 }}>{tag ? `#${tag}` : 'All decks'}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  ) : null;

  const handleCreateDeck = async () => {
    if (!title.trim()) {
      setTitleError('Please enter a name for this flashcard deck.');
      return;
    }

    setSavingDeck(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      const { deck } = await api.flashcards.createDeck({
        title: title.trim(),
        description: description.trim(),
        tags,
        color: selectedColor,
      });
      const updatedDecks = [deck, ...decks.filter(item => item.id !== deck.id)];
      setDecks(updatedDecks);
      setErrorMessage(null);
      await setCachedData('student_flashcard_decks', updatedDecks);

      try {
        showToast({
          title: 'Deck Created!',
          message: 'Ready for study and practice.',
          preset: 'done',
        });
      } catch {
        // Fallback
      }

      setShowCreateModal(false);
      setTitle('');
      setDescription('');
      setTagsInput('');
      // A new deck is empty: go straight to adding its cards.
      router.push({ pathname: '/student/flashcards/manage/[deckId]' as any, params: { deckId: deck.id, deckTitle: deck.title } });
    } catch (err: any) {
      showAlert('Error', err?.message || 'Could not create deck.');
    } finally {
      setSavingDeck(false);
    }
  };

  const colorOptions = [...new Set([theme.colors.primary, '#FF7517', '#D4A017', '#10B981', '#8B5CF6', '#EC4899'])];

  return (
    <Screen contentContainerStyle={styles.screenInner}>
      <AppHeader
        showBack
        title={calm ? 'Flashcards' : 'Study Flashcards'}
        subtitle={calm ? undefined : 'Active Recall & Spaced Repetition Decks'}
        rightAction={calm ? (
          <HeaderIconButton onPress={() => setShowCreateModal(true)} accessibilityLabel="Create flashcard deck">
            <Plus size={24} color={icsInk(theme.isDark)} />
          </HeaderIconButton>
        ) : (
          <HeaderIconButton
            onPress={() => setShowCreateModal(true)}
            accessibilityLabel="Create flashcard deck"
            style={[styles.addBtn, { backgroundColor: theme.colors.primary, borderRadius: radius.full }]}
          >
            <Plus size={s(18)} color="#FFFFFF" />
          </HeaderIconButton>
        )}
      />

      <View style={styles.mainContainer}>
        {errorMessage && (
          <View style={{ paddingHorizontal: s(spacing.lg), paddingTop: s(spacing.md) }}>
            <ErrorBanner
              message={errorMessage}
              onRetry={loadDecks}
              onDismiss={() => setErrorMessage(null)}
              retryAccessibilityLabel="Retry loading flashcard decks"
            />
          </View>
        )}

        {loading ? (
          <View style={[styles.loadingContainer, { padding: s(spacing.lg) }]}>
            {[1, 2, 3].map((i) => (
              <View
                key={i}
                style={[
                  styles.deckCard,
                  {
                    backgroundColor: theme.colors.card,
                    borderColor: theme.colors.border,
                    borderRadius: radius.lg,
                    padding: s(spacing.lg),
                    marginBottom: s(spacing.md),
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: s(spacing.md) }}>
                  <SkeletonBlock width="60%" height={s(18)} />
                  <SkeletonBlock width={s(65)} height={s(20)} borderRadius={radius.sm} />
                </View>
                <SkeletonBlock width="90%" height={s(12)} style={{ marginBottom: s(spacing.xs) }} />
                <SkeletonBlock width="40%" height={s(12)} style={{ marginBottom: s(spacing.md) }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <SkeletonBlock width="35%" height={s(14)} />
                  <SkeletonBlock width={s(80)} height={s(24)} borderRadius={radius.sm} />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            data={visibleDecks}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={isIcs || tagChips ? (
              <>
                {isIcs && (
                  <FlashcardSharedSection
                    shares={shares}
                    onGenerate={() => router.push('/student/flashcards/generate' as any)}
                    onPreview={share => router.push({ pathname: '/student/flashcards/shared/[shareId]' as any, params: { shareId: share.id } })}
                    onHandled={handleShareHandled}
                  />
                )}
                {tagChips}
              </>
            ) : undefined}
            contentContainerStyle={[styles.listContent, { padding: s(spacing.lg) }]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={calm ? (
              <EmptyState icon={Layers} title="No decks yet" message="Make a deck and practise with active recall."
                actionLabel="Create a deck" onAction={() => setShowCreateModal(true)} />
            ) : (
              <Card
                style={[
                  styles.emptyCard,
                  {
                    padding: s(spacing.xxxl),
                    borderRadius: radius.lg,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Layers size={s(48)} color={theme.colors.textSecondary} />
                <Text
                  style={[
                    styles.emptyTitle,
                    { color: theme.colors.text, fontSize: font(17), lineHeight: font(23) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  No Study Decks Yet
                </Text>
                <Text
                  style={[
                    styles.emptySubtitle,
                    { color: theme.colors.textSecondary, fontSize: font(13), lineHeight: font(19) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  Tap the plus button above to build your first active recall flashcard deck.
                </Text>
              </Card>
            )}
            renderItem={({ item }) => {
              const mastery =
                item.cardCount > 0 ? Math.round(((item.correctCount || 0) / item.cardCount) * 100) : 0;
              const practice = () => router.push({ pathname: '/student/flashcards/[deckId]' as any, params: { deckId: item.id, deckTitle: item.title } });
              const edit = () => router.push({ pathname: '/student/flashcards/manage/[deckId]' as any, params: { deckId: item.id, deckTitle: item.title } });
              if (calm) {
                const tint = icsInk(theme.isDark);
                return (
                  <View style={[calmStyles.card, { backgroundColor: theme.colors.card }]}>
                    <SurfacePressable accessibilityRole="button" onPress={practice} style={calmStyles.main}
                      accessibilityLabel={`Open deck ${item.title}, ${item.cardCount || 0} cards, mastery ${mastery} percent`}>
                      <View style={[calmStyles.tile, { backgroundColor: icsTint(theme.isDark) }]}><Layers size={20} color={tint} /></View>
                      <View style={calmStyles.text}>
                        <Text numberOfLines={2} style={[calmStyles.title, { color: theme.colors.text }]}>{item.title}</Text>
                        {!!item.description && <Text numberOfLines={1} style={[calmStyles.meta, { color: theme.colors.textSecondary }]}>{item.description}</Text>}
                        <Text style={[calmStyles.meta, { color: theme.colors.textSecondary }]}>
                          {item.cardCount || 0} {item.cardCount === 1 ? 'card' : 'cards'}  ·  {mastery}% mastered
                        </Text>
                        <View style={[calmStyles.track, { backgroundColor: theme.colors.border }]}>
                          <View style={[calmStyles.fill, { width: `${mastery}%`, backgroundColor: theme.colors.primary }]} />
                        </View>
                      </View>
                    </SurfacePressable>
                    <ActionMenu title={item.title} items={[
                      { label: 'Practice', icon: Play, onPress: practice },
                      { label: 'Edit Cards', icon: Pencil, onPress: edit },
                      ...(isIcs ? [{ label: 'Share with classmates', icon: Share2, onPress: () => openShare(item) }] : []),
                    ]} trigger={open => (
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Actions for ${item.title}`} onPress={open} hitSlop={6} style={calmStyles.more}>
                        <MoreHorizontal size={20} color={theme.colors.textSecondary} />
                      </TouchableOpacity>
                    )} />
                  </View>
                );
              }

              return (
                <TouchableOpacity
                  style={[
                    styles.deckCard,
                    {
                      backgroundColor: theme.colors.card,
                      borderColor: theme.colors.border,
                      borderRadius: radius.lg,
                      marginBottom: s(spacing.md),
                    },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/student/flashcards/[deckId]' as any,
                      params: { deckId: item.id, deckTitle: item.title },
                    })
                  }
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`Open deck ${item.title}, ${item.cardCount || 0} cards, mastery ${mastery} percent`}
                >
                  <View
                    style={[
                      styles.deckColorBar,
                      { backgroundColor: item.color || theme.colors.primary, width: s(6) },
                    ]}
                  />

                  <View style={[styles.deckBody, { padding: s(spacing.md) }]}>
                    <View style={styles.deckTopRow}>
                      <Text
                        style={[
                          styles.deckTitle,
                          { color: theme.colors.text, fontSize: font(16) },
                        ]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {item.title}
                      </Text>
                      <Badge label={`${item.cardCount || 0} Cards`} variant="default" size="sm" />
                    </View>

                    {Boolean(item.description) && (
                      <Text
                        style={[
                          styles.deckDesc,
                          { color: theme.colors.textSecondary, fontSize: font(13), marginTop: s(spacing.xs) },
                        ]}
                        numberOfLines={2}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {item.description}
                      </Text>
                    )}

                    {Boolean(item.tags && item.tags.length > 0) && (
                      <View style={[styles.tagRow, { marginTop: s(spacing.sm), gap: s(spacing.xs) }]}>
                        {item.tags!.slice(0, 3).map((tag, i) => (
                          <View
                            key={i}
                            style={[
                              styles.tagPill,
                              {
                                backgroundColor: theme.colors.surfaceAlt,
                                borderRadius: radius.xs,
                                paddingHorizontal: s(spacing.sm),
                                paddingVertical: 2,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.tagText,
                                { color: theme.colors.textSecondary, fontSize: font(11) },
                              ]}
                              maxFontSizeMultiplier={maxFontSizeMultiplier}
                            >
                              #{tag}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}

                    <View
                      style={[
                        styles.deckFooter,
                        {
                          borderTopColor: theme.colors.border,
                          marginTop: s(spacing.md),
                          paddingTop: s(spacing.sm),
                        },
                      ]}
                    >
                      <View style={styles.masteryInfo}>
                        <Text
                          style={[
                            styles.masteryLabel,
                            { color: theme.colors.textSecondary, fontSize: font(12.5) },
                          ]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          Mastery:{' '}
                          <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
                            {mastery}%
                          </Text>
                        </Text>
                      </View>

                      <View style={[styles.studyPrompt, { gap: s(spacing.xs) }]}>
                        <Play size={s(14)} color={theme.colors.primary} />
                        <Text
                          style={[
                            styles.studyPromptText,
                            { color: theme.colors.primary, fontSize: font(12.5) },
                          ]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          Practice Now
                        </Text>
                      </View>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Edit cards in ${item.title}`}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: s(spacing.sm) }}
                        onPress={() => router.push({ pathname: '/student/flashcards/manage/[deckId]' as any, params: { deckId: item.id, deckTitle: item.title } })}
                      >
                        <Text style={{ color: theme.colors.textSecondary, fontSize: font(12.5), fontWeight: '600' }} maxFontSizeMultiplier={maxFontSizeMultiplier}>
                          Edit cards
                        </Text>
                      </TouchableOpacity>
                      {isIcs && (
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Share ${item.title} with classmates`}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: s(spacing.sm) }}
                          onPress={() => openShare(item)}
                        >
                          <Text style={{ color: theme.colors.textSecondary, fontSize: font(12.5), fontWeight: '600' }} maxFontSizeMultiplier={maxFontSizeMultiplier}>
                            Share
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>

      {/* Create Deck Modal using shared FormModal */}
      <FormModal
        visible={showCreateModal}
        onClose={() => { setShowCreateModal(false); setTitleError(''); }}
        title="Create Flashcard Deck"
        subtitle="Build an active recall study deck with spaced repetition"
        closeAccessibilityLabel="Cancel and close create deck modal"
        actions={
          <Button
            title="Create Study Deck"
            onPress={handleCreateDeck}
            loading={savingDeck}
            icon={Plus}
          />
        }
      >
        <Input
          label="Deck Title"
          placeholder="e.g. Data Structures Terminology"
          value={title}
          onChangeText={value => { setTitle(value); setTitleError(''); }}
          error={titleError}
          ringColor={theme.colors.primary}
        />

        <Input
          label="Description (Optional)"
          placeholder="Summary of topics covered in this deck..."
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={2}
          ringColor={theme.colors.primary}
        />

        <Input
          label="Tags (Comma separated)"
          placeholder="algorithms, cs201, exams"
          value={tagsInput}
          onChangeText={setTagsInput}
          ringColor={theme.colors.primary}
        />

        {/* Color Accent Picker */}
        <Text
          style={[
            styles.fieldLabel,
            {
              color: theme.colors.textSecondary,
              fontSize: font(12),
              marginTop: s(spacing.sm),
              marginBottom: s(spacing.xs),
            },
          ]}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
        >
          DECK ACCENT COLOR
        </Text>
        <View style={[styles.colorRow, { gap: s(spacing.md), marginBottom: s(spacing.lg) }]}>
          {colorOptions.map((col) => (
            <TouchableOpacity
              key={col}
              accessibilityRole="button"
              accessibilityLabel={`Select accent color ${col}`}
              accessibilityState={{ selected: selectedColor === col }}
              style={[
                styles.colorCircle,
                {
                  backgroundColor: col,
                  width: s(36),
                  height: s(36),
                  borderRadius: radius.full,
                  borderColor: theme.colors.border,
                },
                selectedColor === col && [
                  styles.selectedColorCircle,
                  { borderColor: theme.colors.text, borderWidth: 3 },
                ],
              ]}
              onPress={() => setSelectedColor(col)}
            />
          ))}
        </View>
      </FormModal>
    </Screen>
  );
}

const calmStyles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, marginBottom: 12, paddingRight: 4 },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16, paddingRight: 4 },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  meta: { fontSize: 13, lineHeight: 18 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 6 },
  fill: { height: 4, borderRadius: 2 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

const incumbentStyles = StyleSheet.create({
  screenInner: {
    flex: 1,
  },
  mainContainer: {
    flex: 1,
  },
  addBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 40,
  },
  deckCard: {
    flexDirection: 'row',
    borderWidth: 1,
    overflow: 'hidden',
  },
  deckColorBar: {},
  deckBody: {
    flex: 1,
  },
  deckTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  deckTitle: {
    fontWeight: '700',
    flex: 1,
  },
  deckDesc: {
    lineHeight: 18,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tagPill: {},
  tagText: {
    fontWeight: '500',
  },
  deckFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  masteryInfo: {},
  masteryLabel: {},
  studyPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  studyPromptText: {
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    marginTop: 24,
  },
  emptyTitle: {
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  fieldLabel: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  colorCircle: {
    borderWidth: 1,
  },
  selectedColorCircle: {},
});

const styles = incumbentStyles;
const icsStyles = StyleSheet.create({
  deckCard: { borderRadius: 22 },
  deckTitle: { fontSize: 16, lineHeight: 24 },
  screenInner: { width: '100%', maxWidth: 900, alignSelf: 'center' },
});

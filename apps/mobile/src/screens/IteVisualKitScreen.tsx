import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Apple,
  Atom,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CloudRain,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Sprout,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react-native';
import {
  AppHeader,
  Card,
  ErrorBanner,
  Screen,
  SegmentedControl,
} from '../components/ui';
import { Text } from '../components/ui/Text';
import { IteVisualKitDiagramStage } from '../components/institute/IteVisualKitDiagramStage';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { useFloatingTabBarHeight } from '../lib/design-system';
import { iteInk, iteSemantics, iteTint, iteType } from '../lib/ite-design';
import { evaluateIteProgramToolAccess } from '../lib/ite-program-guard';
import {
  getVisualKitHeaderMeta,
  resolveVisualKitBack,
} from '../lib/ite-tool-back';
import { useIteToolBackNavigation } from '../hooks/useIteToolBackNavigation';
import { readIteToolStorage, writeIteToolStorage } from '../lib/ite-tool-storage';
import { VISUAL_KIT_DIAGRAMS } from '../data/ite-visual-kit/data';
import {
  deserializeBestScores,
  scoreLabelingAnswers,
  serializeBestScores,
  shufflePartNames,
} from '../data/ite-visual-kit/rules';
import type { BestScoresPayload, Diagram, ScienceArea } from '../data/ite-visual-kit/types';
import { showAlert } from '../components/ui/AppDialog';

type VisualMode = 'explore' | 'label';
type AreaFilter = 'ALL' | ScienceArea;

const STORAGE_KEY_BEST_SCORES = 'visual_kit_best_scores_v1';

const AREA_FILTERS: AreaFilter[] = [
  'ALL',
  'Human anatomy',
  'Biological systems',
  'Physical processes',
];

function getTopicIcon(diagramId: string) {
  switch (diagramId) {
    case 'human-heart':
      return HeartPulse;
    case 'digestive-system':
      return Apple;
    case 'animal-cell':
      return Atom;
    case 'plant-photosynthesis':
      return Sprout;
    case 'water-cycle':
      return CloudRain;
    case 'simple-electric-circuit':
      return Zap;
    default:
      return FlaskConical;
  }
}

export function IteVisualKitScreen() {
  const router = useRouter();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const tabBarHeight = useFloatingTabBarHeight();

  const access = useMemo(
    () => evaluateIteProgramToolAccess(user, 'BSEd SCIENCE'),
    [user]
  );

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('ALL');
  const [activeDiagramId, setActiveDiagramId] = useState<string | null>(null);
  const [mode, setMode] = useState<VisualMode>('explore');

  // Persisted best scores
  const [bestScores, setBestScores] = useState<BestScoresPayload>({ version: 1, scores: {} });

  // Diagram interaction state
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [circuitClosed, setCircuitClosed] = useState(true);

  // Label It quiz state
  const [hardMode, setHardMode] = useState(false);
  const [wordBank, setWordBank] = useState<string[]>([]);
  const [labelAnswers, setLabelAnswers] = useState<Record<string, string | null>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);

  const loadScores = useCallback(async () => {
    if (!user?.id || !access.allowed) return;
    try {
      setError(null);
      const raw = await readIteToolStorage(
        user.id,
        user.institute?.code,
        STORAGE_KEY_BEST_SCORES
      );
      setBestScores(deserializeBestScores(raw));
    } catch {
      setError('Could not load saved Visual Kit quiz scores.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id, user?.institute?.code, access.allowed]);

  useEffect(() => {
    void loadScores();
  }, [loadScores]);

  const activeDiagram: Diagram | null = useMemo(
    () => VISUAL_KIT_DIAGRAMS.find((d) => d.id === activeDiagramId) ?? null,
    [activeDiagramId]
  );

  const filteredDiagrams = useMemo(() => {
    if (areaFilter === 'ALL') return VISUAL_KIT_DIAGRAMS;
    return VISUAL_KIT_DIAGRAMS.filter((d) => d.area === areaFilter);
  }, [areaFilter]);

  const resetQuizForDiagram = useCallback((diagram: Diagram, hard: boolean) => {
    setLabelAnswers({});
    setIsSubmitted(false);
    setSelectedPartId(diagram.parts[0]?.id ?? null);
    setWordBank(
      shufflePartNames(diagram.parts, {
        hardMode: hard,
        area: diagram.area,
      })
    );
  }, []);

  const handleOpenDiagram = useCallback(
    (diagram: Diagram) => {
      setActiveDiagramId(diagram.id);
      setMode('explore');
      setCircuitClosed(true);
      setSelectedPartId(diagram.parts[0]?.id ?? null);
      resetQuizForDiagram(diagram, hardMode);
    },
    [hardMode, resetQuizForDiagram]
  );

  const handleToggleHardMode = useCallback(
    (nextHard: boolean) => {
      setHardMode(nextHard);
      if (activeDiagram) {
        resetQuizForDiagram(activeDiagram, nextHard);
      }
    },
    [activeDiagram, resetQuizForDiagram]
  );

  const evaluation = useMemo(() => {
    if (!activeDiagram) return null;
    return scoreLabelingAnswers(labelAnswers, activeDiagram.parts);
  }, [activeDiagram, labelAnswers]);

  const handleAssignLabel = useCallback(
    (term: string) => {
      if (!activeDiagram || isSubmitted) return;
      const targetId =
        selectedPartId ??
        activeDiagram.parts.find((p) => !labelAnswers[p.id])?.id ??
        activeDiagram.parts[0]?.id;
      if (!targetId) return;

      setLabelAnswers((prev) => {
        const next = { ...prev };
        // Remove term if previously assigned to another pin
        for (const key of Object.keys(next)) {
          if (next[key] === term) {
            next[key] = null;
          }
        }
        next[targetId] = term;
        return next;
      });

      // Auto-advance selection to next unlabeled pin
      const currentIdx = activeDiagram.parts.findIndex((p) => p.id === targetId);
      const nextUnlabeled = activeDiagram.parts.find(
        (p, i) => i > currentIdx && !labelAnswers[p.id] && p.id !== targetId
      );
      if (nextUnlabeled) {
        setSelectedPartId(nextUnlabeled.id);
      }
    },
    [activeDiagram, isSubmitted, selectedPartId, labelAnswers]
  );

  const handleClearPin = useCallback(
    (partId: string) => {
      if (isSubmitted) return;
      setLabelAnswers((prev) => ({ ...prev, [partId]: null }));
    },
    [isSubmitted]
  );

  const handleSubmitQuiz = useCallback(() => {
    if (!activeDiagram || !evaluation) return;
    setIsSubmitted(true);

    const existingBest = bestScores.scores[activeDiagram.id];
    if (!existingBest || evaluation.percentage >= existingBest.percentage) {
      const nextPayload: BestScoresPayload = {
        version: 1,
        scores: {
          ...bestScores.scores,
          [activeDiagram.id]: {
            score: evaluation.score,
            total: evaluation.total,
            percentage: evaluation.percentage,
            completedAt: new Date().toISOString(),
          },
        },
      };
      setBestScores(nextPayload);
      void writeIteToolStorage(
        user?.id,
        user?.institute?.code,
        STORAGE_KEY_BEST_SCORES,
        serializeBestScores(nextPayload)
      );
    }
  }, [activeDiagram, evaluation, bestScores, user?.id, user?.institute?.code]);

  const selectedPart = useMemo(
    () => activeDiagram?.parts.find((p) => p.id === selectedPartId) ?? activeDiagram?.parts[0] ?? null,
    [activeDiagram, selectedPartId]
  );

  const usedTerms = useMemo(
    () => new Set(Object.values(labelAnswers).filter((v): v is string => Boolean(v))),
    [labelAnswers]
  );

  const labeledCount = useMemo(
    () => Object.values(labelAnswers).filter(Boolean).length,
    [labelAnswers]
  );

  const openExternal = useCallback(async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      showAlert('Unable to Open Link', url);
    }
  }, []);

  const backAction = useMemo(
    () => resolveVisualKitBack({ activeDiagramId, mode }),
    [activeDiagramId, mode]
  );

  const headerMeta = useMemo(
    () => getVisualKitHeaderMeta({ activeDiagramId, mode }, activeDiagram?.title),
    [activeDiagramId, mode, activeDiagram?.title]
  );

  const handleStepBack = useCallback(() => {
    if (backAction.type === 'to-explore') {
      setMode('explore');
    } else if (backAction.type === 'to-hub') {
      setActiveDiagramId(null);
      setMode('explore');
    }
  }, [backAction.type]);

  const { handleBack, allowImmediateRedirect } = useIteToolBackNavigation({
    hasInToolStep: backAction.type !== 'exit',
    onStepBack: handleStepBack,
  });

  useEffect(() => {
    if (!access.allowed) {
      allowImmediateRedirect();
      router.replace('/student/(tabs)/dashboard' as never);
    }
  }, [access.allowed, allowImmediateRedirect, router]);

  if (!access.allowed) {
    return null;
  }

  return (
    <Screen>
      <AppHeader
        title={headerMeta.title}
        subtitle={
          activeDiagram
            ? `BSEd SCIENCE · ${activeDiagram.area}`
            : 'BSEd SCIENCE · Interactive 2D Science Models'
        }
        showBack={true}
        backAccessibilityLabel={headerMeta.backLabel}
        onBack={handleBack}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: tabBarHeight.contentPaddingBottom + 16 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadScores();
            }}
            tintColor={accent}
          />
        }
      >
        {error && (
          <ErrorBanner
            message={error}
            onRetry={() => {
              setLoading(true);
              void loadScores();
            }}
          />
        )}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={accent} />
            <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 10 }]}>
              Loading Visual Learning Kit...
            </Text>
          </View>
        ) : !activeDiagram ? (
          /* ── HUB VIEW: 6 SCIENCE DIAGRAMS ── */
          <View style={styles.sectionGap}>
            <Card
              style={[
                styles.card,
                { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
              ]}
            >
              <View style={[styles.pill, { backgroundColor: tint, alignSelf: 'flex-start' }]}>
                <GraduationCap size={14} color={accent} />
                <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                  BSEd SCIENCE · Interactive Diagrams
                </Text>
              </View>
              <Text style={[iteType.title, { color: theme.colors.text, marginTop: 10 }]}>
                Interactive Visual Learning Kit
              </Text>
              <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                Explore anatomical models, biological systems, and physical processes offline, then test mastery in Label It mode.
              </Text>
            </Card>

            {/* Area Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {AREA_FILTERS.map((area) => {
                const active = areaFilter === area;
                return (
                  <Pressable
                    key={area}
                    accessibilityRole="button"
                    accessibilityLabel={area === 'ALL' ? 'All Science Areas' : area}
                    onPress={() => setAreaFilter(area)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? accent : theme.colors.surfaceAlt,
                        borderColor: active ? accent : theme.colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        iteType.footnote,
                        { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                      ]}
                    >
                      {area === 'ALL' ? 'All Areas' : area}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {filteredDiagrams.map((diagram) => {
              const Icon = getTopicIcon(diagram.id);
              const best = bestScores.scores[diagram.id];
              return (
                <Pressable
                  key={diagram.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${diagram.title}, ${diagram.parts.length} labeled structures`}
                  onPress={() => handleOpenDiagram(diagram)}
                  style={({ pressed }) => [
                    styles.topicCard,
                    {
                      backgroundColor: theme.colors.card,
                      borderColor: theme.colors.border,
                      opacity: pressed ? 0.92 : 1,
                    },
                  ]}
                >
                  <View style={styles.topicTopRow}>
                    <View style={[styles.iconTile, { backgroundColor: tint }]}>
                      <Icon size={22} color={accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[iteType.headline, { color: theme.colors.text }]}>
                        {diagram.title}
                      </Text>
                      <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                        {diagram.area} · {diagram.parts.length} structures
                      </Text>
                    </View>
                    <ChevronRight size={20} color={theme.colors.textMuted} />
                  </View>

                  <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 10 }]}>
                    {diagram.summary}
                  </Text>

                  <View style={styles.topicFooter}>
                    {best ? (
                      <View style={[styles.scoreBadge, { backgroundColor: `${sem.success}1C` }]}>
                        <Trophy size={13} color={sem.success} />
                        <Text style={[iteType.caption, { color: sem.success, fontWeight: '700' }]}>
                          Best: {best.score}/{best.total} ({best.percentage}%)
                        </Text>
                      </View>
                    ) : (
                      <View style={[styles.scoreBadge, { backgroundColor: theme.colors.surfaceAlt }]}>
                        <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                          Not tested yet
                        </Text>
                      </View>
                    )}

                    {diagram.supportsCircuitToggle && (
                      <View style={[styles.scoreBadge, { backgroundColor: tint }]}>
                        <Zap size={12} color={accent} />
                        <Text style={[iteType.caption, { color: accent, fontWeight: '600' }]}>
                          Interactive Switch
                        </Text>
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          /* ── TOPIC WORKSPACE ── */
          <View style={styles.sectionGap}>
            <SegmentedControl<VisualMode>
              accessibilityLabel="Visual Kit mode"
              value={mode}
              onChange={(nextMode) => {
                setMode(nextMode);
                if (nextMode === 'label' && wordBank.length === 0) {
                  resetQuizForDiagram(activeDiagram, hardMode);
                }
              }}
              options={[
                { value: 'explore', label: 'Explore' },
                { value: 'label', label: 'Label It (Quiz)' },
              ]}
            />

            {/* Interactive Diagram Stage */}
            <IteVisualKitDiagramStage
              diagram={activeDiagram}
              mode={mode}
              selectedPartId={selectedPartId}
              onSelectPart={setSelectedPartId}
              labelAnswers={labelAnswers}
              isSubmitted={isSubmitted}
              scoreResults={evaluation?.results}
              circuitClosed={circuitClosed}
              onToggleCircuit={() => setCircuitClosed((prev) => !prev)}
            />

            {mode === 'explore' ? (
              /* ── EXPLORE MODE ── */
              <View style={styles.sectionGap}>
                {/* Quick Pin Selector */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {activeDiagram.parts.map((part, idx) => {
                    const active = selectedPart?.id === part.id;
                    return (
                      <Pressable
                        key={part.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Inspect pin ${idx + 1}: ${part.name}`}
                        onPress={() => setSelectedPartId(part.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? accent : theme.colors.surfaceAlt,
                            borderColor: active ? accent : theme.colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            iteType.footnote,
                            { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                          ]}
                        >
                          {idx + 1}. {part.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Selected Part Inspector */}
                {selectedPart && (
                  <Card
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.card, borderColor: accent },
                    ]}
                  >
                    <View style={[styles.pill, { backgroundColor: tint, alignSelf: 'flex-start' }]}>
                      <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                        Pin #{activeDiagram.parts.findIndex((p) => p.id === selectedPart.id) + 1}
                      </Text>
                    </View>
                    <Text style={[iteType.title, { color: theme.colors.text, marginTop: 8 }]}>
                      {selectedPart.name}
                    </Text>

                    <Text style={[iteType.footnote, { color: accent, fontWeight: '700', marginTop: 10 }]}>
                      Primary Function
                    </Text>
                    <Text style={[iteType.subhead, { color: theme.colors.text, marginTop: 3 }]}>
                      {selectedPart.function}
                    </Text>

                    <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '700', marginTop: 10 }]}>
                      Scientific Details
                    </Text>
                    <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 3 }]}>
                      {selectedPart.details}
                    </Text>

                    <View style={[styles.calloutBox, { backgroundColor: tint, marginTop: 12 }]}>
                      <View style={styles.calloutTitleRow}>
                        <Lightbulb size={15} color={accent} />
                        <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                          Teaching Tip
                        </Text>
                      </View>
                      <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 4 }]}>
                        {selectedPart.teachingTip}
                      </Text>
                    </View>

                    {selectedPart.commonMisconception && (
                      <View style={[styles.calloutBox, { backgroundColor: `${sem.warning}1A`, marginTop: 10 }]}>
                        <View style={styles.calloutTitleRow}>
                          <HelpCircle size={15} color={sem.warning} />
                          <Text style={[iteType.caption, { color: sem.warning, fontWeight: '700' }]}>
                            Common Misconception
                          </Text>
                        </View>
                        <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 4 }]}>
                          {selectedPart.commonMisconception}
                        </Text>
                      </View>
                    )}

                    {selectedPart.funFact && (
                      <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 10 }]}>
                        <Text style={{ fontWeight: '700', color: theme.colors.text }}>Fun Fact: </Text>
                        {selectedPart.funFact}
                      </Text>
                    )}
                  </Card>
                )}

                {/* Extra Structures Reference */}
                {activeDiagram.extraStructures && activeDiagram.extraStructures.length > 0 && (
                  <Card
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <Text style={[iteType.headline, { color: theme.colors.text }]}>
                      Additional Reference Structures ({activeDiagram.extraStructures.length})
                    </Text>
                    <View style={{ marginTop: 10, gap: 10 }}>
                      {activeDiagram.extraStructures.map((extra) => (
                        <View
                          key={extra.id}
                          style={[styles.extraItem, { borderTopColor: theme.colors.border }]}
                        >
                          <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '700' }]}>
                            {extra.name}
                          </Text>
                          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                            {extra.definition}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </Card>
                )}

                {/* Discussion Questions */}
                {activeDiagram.discussionQuestions.length > 0 && (
                  <Card
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <View style={styles.calloutTitleRow}>
                      <BookOpen size={16} color={accent} />
                      <Text style={[iteType.headline, { color: theme.colors.text }]}>
                        Classroom Discussion Prompts
                      </Text>
                    </View>
                    {activeDiagram.discussionQuestions.map((q, i) => (
                      <Text
                        key={i}
                        style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}
                      >
                        {i + 1}. {q}
                      </Text>
                    ))}
                  </Card>
                )}

                {/* Plan a Lesson CTA */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Plan a lesson on ${activeDiagram.title}`}
                  onPress={() =>
                    router.push({
                      pathname: '/student/lesson-plans' as never,
                      params: { topic: activeDiagram.title },
                    } as never)
                  }
                  style={[styles.primaryBtn, { backgroundColor: accent }]}
                >
                  <Sparkles size={16} color="#FFFFFF" />
                  <Text style={[iteType.headline, { color: '#FFFFFF' }]}>
                    Plan a Lesson on This Topic
                  </Text>
                </Pressable>

                {/* Attribution */}
                {activeDiagram.attribution && (
                  <Card
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                    ]}
                  >
                    <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                      Illustration: {activeDiagram.attribution.sourceTitle} — {activeDiagram.attribution.author}
                      {activeDiagram.attribution.licenseName ? ` (${activeDiagram.attribution.licenseName})` : ''}
                    </Text>
                    {activeDiagram.attribution.sourceUrl && (
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel="Open illustration attribution source"
                        onPress={() => void openExternal(activeDiagram.attribution!.sourceUrl!)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, minHeight: 36 }}
                      >
                        <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                          View Source Attribution
                        </Text>
                        <ExternalLink size={12} color={accent} />
                      </Pressable>
                    )}
                  </Card>
                )}
              </View>
            ) : (
              /* ── LABEL IT (QUIZ) MODE ── */
              <View style={styles.sectionGap}>
                {/* Quiz Header + Hard Mode Toggle */}
                <Card
                  style={[
                    styles.card,
                    { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[iteType.headline, { color: theme.colors.text }]}>
                        Label It Challenge ({labeledCount}/{activeDiagram.parts.length})
                      </Text>
                      <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                        Hard Mode adds 2 extra distractors from {activeDiagram.area}.
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[iteType.caption, { color: theme.colors.text, fontWeight: '700' }]}>
                        Hard
                      </Text>
                      <Switch
                        accessibilityLabel="Toggle Hard Mode with extra distractors"
                        value={hardMode}
                        onValueChange={handleToggleHardMode}
                        trackColor={{ false: theme.colors.border, true: accent }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  </View>
                </Card>

                {/* Score Result Card when Submitted */}
                {isSubmitted && evaluation && (
                  <Card
                    style={[
                      styles.card,
                      {
                        backgroundColor:
                          evaluation.percentage >= 80 ? `${sem.success}16` : tint,
                        borderColor: evaluation.percentage >= 80 ? sem.success : accent,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={[iteType.title, { color: theme.colors.text }]}>
                          Score: {evaluation.score} / {evaluation.total} ({evaluation.percentage}%)
                        </Text>
                        <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                          {evaluation.percentage === 100
                            ? 'Perfect mastery! Every structure labeled accurately.'
                            : 'Review highlighted pins below and try again.'}
                        </Text>
                      </View>
                      <Trophy size={26} color={evaluation.percentage >= 80 ? sem.success : accent} />
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Retry labeling quiz"
                      onPress={() => resetQuizForDiagram(activeDiagram, hardMode)}
                      style={[styles.primaryBtn, { backgroundColor: accent, marginTop: 12 }]}
                    >
                      <RotateCcw size={16} color="#FFFFFF" />
                      <Text style={[iteType.headline, { color: '#FFFFFF' }]}>Try Again</Text>
                    </Pressable>
                  </Card>
                )}

                {/* Word Bank */}
                {!isSubmitted && (
                  <Card
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <Text style={[iteType.headline, { color: theme.colors.text }]}>
                      Word Bank
                    </Text>
                    <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                      Assigning to Pin #
                      {Math.max(1, activeDiagram.parts.findIndex((p) => p.id === selectedPartId) + 1)}
                    </Text>
                    <View style={styles.wordBankWrap}>
                      {wordBank.map((term) => {
                        const used = usedTerms.has(term);
                        return (
                          <Pressable
                            key={term}
                            accessibilityRole="button"
                            accessibilityLabel={`Assign label ${term}`}
                            onPress={() => handleAssignLabel(term)}
                            style={[
                              styles.wordChip,
                              {
                                backgroundColor: used ? tint : theme.colors.surfaceAlt,
                                borderColor: used ? accent : theme.colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                iteType.footnote,
                                {
                                  color: used ? accent : theme.colors.text,
                                  fontWeight: used ? '700' : '500',
                                },
                              ]}
                            >
                              {term}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </Card>
                )}

                {/* Pin Answer Slots */}
                <Card
                  style={[
                    styles.card,
                    { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                  ]}
                >
                  <Text style={[iteType.headline, { color: theme.colors.text, marginBottom: 8 }]}>
                    Pin Assignments
                  </Text>
                  <View style={{ gap: 8 }}>
                    {activeDiagram.parts.map((part, idx) => {
                      const assigned = labelAnswers[part.id];
                      const active = selectedPartId === part.id;
                      const correct = isSubmitted ? evaluation?.results[part.id] === true : undefined;

                      return (
                        <Pressable
                          key={part.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Select Pin ${idx + 1}`}
                          onPress={() => setSelectedPartId(part.id)}
                          style={[
                            styles.answerRow,
                            {
                              backgroundColor: active ? tint : theme.colors.surfaceAlt,
                              borderColor: isSubmitted
                                ? correct
                                  ? sem.success
                                  : sem.danger
                                : active
                                  ? accent
                                  : theme.colors.border,
                            },
                          ]}
                        >
                          <View style={[styles.pinBadge, { backgroundColor: accent }]}>
                            <Text style={[iteType.caption, { color: '#FFFFFF', fontWeight: '800' }]}>
                              {idx + 1}
                            </Text>
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                iteType.subhead,
                                {
                                  color: assigned ? theme.colors.text : theme.colors.textMuted,
                                  fontWeight: assigned ? '700' : '500',
                                },
                              ]}
                            >
                              {assigned || 'Tap a label from Word Bank'}
                            </Text>
                            {isSubmitted && !correct && (
                              <Text style={[iteType.caption, { color: sem.success, fontWeight: '700', marginTop: 2 }]}>
                                Correct answer: {part.name}
                              </Text>
                            )}
                          </View>

                          {isSubmitted ? (
                            correct ? (
                              <CheckCircle2 size={20} color={sem.success} />
                            ) : (
                              <XCircle size={20} color={sem.danger} />
                            )
                          ) : assigned ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Clear label on Pin ${idx + 1}`}
                              onPress={() => handleClearPin(part.id)}
                              style={styles.clearSmallBtn}
                            >
                              <Text style={[iteType.caption, { color: sem.danger, fontWeight: '700' }]}>
                                Clear
                              </Text>
                            </Pressable>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>

                  {!isSubmitted && (
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Submit labeling answers"
                        onPress={handleSubmitQuiz}
                        style={[styles.primaryBtn, { flex: 1, backgroundColor: accent }]}
                      >
                        <CheckCircle2 size={17} color="#FFFFFF" />
                        <Text style={[iteType.headline, { color: '#FFFFFF' }]}>
                          Check Answers
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Reset quiz answers"
                        onPress={() => resetQuizForDiagram(activeDiagram, hardMode)}
                        style={[
                          styles.resetQuizBtn,
                          { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                        ]}
                      >
                        <RotateCcw size={18} color={theme.colors.text} />
                      </Pressable>
                    </View>
                  )}
                </Card>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  sectionGap: {
    gap: 14,
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  card: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  topicTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconTile: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  calloutBox: {
    padding: 12,
    borderRadius: 12,
  },
  calloutTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  extraItem: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  wordBankWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  wordChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  answerRow: {
    minHeight: 52,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearSmallBtn: {
    minHeight: 36,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  resetQuizBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

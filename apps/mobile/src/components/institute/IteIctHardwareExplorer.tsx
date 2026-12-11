import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  RotateCcw,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react-native';
import { Card, SegmentedControl } from '../ui';
import { Text } from '../ui/Text';
import { useTheme } from '../../hooks/useTheme';
import { iteInk, iteSemantics, iteTint, iteType } from '../../lib/ite-design';
import { getHardwarePartsData } from '../../data/ite-ict-lab/data';
import {
  HARDWARE_GENERAL_SAFETY,
  HARDWARE_PROCEDURES,
} from '../../data/ite-ict-lab/hardware-procedures';
import {
  HARDWARE_PART_BOUNDING_BOXES,
  generateHardwareQuizQuestions,
  type HardwareQuizMode,
  type HardwareQuizQuestion,
} from '../../data/ite-ict-lab/rules';

type ExplorerTab = 'explore' | 'quiz';

export interface IteIctHardwareExplorerProps {
  tab?: ExplorerTab;
  onTabChange?: (tab: ExplorerTab) => void;
}

export function IteIctHardwareExplorer({
  tab: controlledTab,
  onTabChange,
}: IteIctHardwareExplorerProps = {}) {
  const theme = useTheme();
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const data = useMemo(() => getHardwarePartsData(), []);
  const partsById = useMemo(
    () => new Map(data.parts.map((p) => [p.id, p])),
    [data.parts]
  );

  const [internalTab, setInternalTab] = useState<ExplorerTab>('explore');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: ExplorerTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPartId, setSelectedPartId] = useState<string>('cpu');
  const [showSafety, setShowSafety] = useState(false);

  // Quiz state
  const [quizMode, setQuizMode] = useState<HardwareQuizMode>('NAME_THE_PART');
  const [questions, setQuestions] = useState<HardwareQuizQuestion[]>(() =>
    generateHardwareQuizQuestions(data.parts, 'NAME_THE_PART', 10)
  );
  const [qIndex, setQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<{ correct: boolean; message: string } | null>(null);
  const [quizDone, setQuizDone] = useState(false);

  const visibleParts = useMemo(() => {
    if (selectedCategory === 'all') return data.parts;
    return data.parts.filter((p) => p.category === selectedCategory);
  }, [data.parts, selectedCategory]);

  const selectedPart = partsById.get(selectedPartId) ?? data.parts[0]!;
  const procedure = HARDWARE_PROCEDURES[selectedPart.id];
  const currentQuestion = questions[qIndex];

  const startQuiz = (nextMode: HardwareQuizMode) => {
    setQuizMode(nextMode);
    setQuestions(generateHardwareQuizQuestions(data.parts, nextMode, 10));
    setQIndex(0);
    setScore(0);
    setLastFeedback(null);
    setQuizDone(false);
  };

  const handleAnswer = (isCorrect: boolean, expectedName: string) => {
    if (quizDone || lastFeedback) return;
    if (isCorrect) setScore((s) => s + 1);
    setLastFeedback({
      correct: isCorrect,
      message: isCorrect ? `Correct! ${expectedName}` : `Incorrect — that is ${expectedName}.`,
    });
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 >= questions.length) {
      setQuizDone(true);
    } else {
      setQIndex((i) => i + 1);
      setLastFeedback(null);
    }
  };

  const highlightedPartId =
    tab === 'quiz' && quizMode === 'NAME_THE_PART' && currentQuestion
      ? currentQuestion.partId
      : tab === 'explore'
        ? selectedPart.id
        : null;

  return (
    <View style={styles.sectionGap}>
      <SegmentedControl<ExplorerTab>
        accessibilityLabel="Hardware Explorer mode"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'explore', label: 'Explore PC Parts' },
          { value: 'quiz', label: 'Hardware Quiz' },
        ]}
      />

      {/* Interactive PC Chassis SVG Diagram */}
      <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', marginBottom: 8 }]}>
          {tab === 'quiz' && quizMode === 'CLICK_THE_PART'
            ? 'Tap the matching component inside the PC case diagram:'
            : 'Interactive PC System Unit Diagram (tap any component)'}
        </Text>

        <View
          style={[
            styles.svgWrap,
            { backgroundColor: theme.isDark ? '#0F172A' : '#F8FAFC', borderColor: theme.colors.border },
          ]}
        >
          <Svg width="100%" height={235} viewBox="0 0 800 520">
            {/* Case outline */}
            <Rect
              x={24}
              y={24}
              width={752}
              height={478}
              rx={16}
              fill={theme.isDark ? '#1E293B' : '#E2E8F0'}
              stroke={theme.colors.border}
              strokeWidth={3}
            />
            {HARDWARE_PART_BOUNDING_BOXES.map((box) => {
              const isHighlighted = highlightedPartId === box.id;
              const isConnected =
                tab === 'explore' && selectedPart.connectsTo.includes(box.id);
              const fill = isHighlighted
                ? accent
                : isConnected
                  ? tint
                  : box.isSurface
                    ? theme.isDark
                      ? '#0F172A'
                      : '#CBD5E1'
                    : theme.isDark
                      ? '#334155'
                      : '#FFFFFF';
              const stroke = isHighlighted
                ? '#FFFFFF'
                : isConnected
                  ? accent
                  : theme.isDark
                    ? '#64748B'
                    : '#475569';
              const textColor = isHighlighted
                ? '#FFFFFF'
                : theme.isDark
                  ? '#F1F5F9'
                  : '#0F172A';

              return (
                <G
                  key={box.id}
                  onPress={() => {
                    if (tab === 'explore') {
                      setSelectedPartId(box.id);
                    } else if (tab === 'quiz' && quizMode === 'CLICK_THE_PART' && currentQuestion) {
                      handleAnswer(box.id === currentQuestion.partId, currentQuestion.partName);
                    }
                  }}
                >
                  <Rect
                    x={box.x}
                    y={box.y}
                    width={box.width}
                    height={box.height}
                    rx={8}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isHighlighted ? 4 : 2}
                  />
                  {!(tab === 'quiz' && quizMode === 'NAME_THE_PART' && isHighlighted) && (
                    <SvgText
                      x={box.x + box.width / 2}
                      y={box.isSurface ? box.y + 22 : box.y + box.height / 2 + 5}
                      fontSize={box.width < 70 ? 11 : 14}
                      fontWeight="700"
                      fill={textColor}
                      textAnchor="middle"
                    >
                      {box.label}
                    </SvgText>
                  )}
                </G>
              );
            })}
          </Svg>
        </View>
      </Card>

      {tab === 'explore' ? (
        <>
          {/* Category Filter Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="All hardware categories"
              onPress={() => setSelectedCategory('all')}
              style={[
                styles.chip,
                {
                  backgroundColor: selectedCategory === 'all' ? accent : theme.colors.surfaceAlt,
                  borderColor: selectedCategory === 'all' ? accent : theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  iteType.footnote,
                  { color: selectedCategory === 'all' ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                ]}
              >
                All ({data.parts.length})
              </Text>
            </Pressable>
            {data.categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Category ${cat.label}`}
                  onPress={() => setSelectedCategory(active ? 'all' : cat.id)}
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
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Parts Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {visibleParts.map((part) => {
              const active = part.id === selectedPart.id;
              return (
                <Pressable
                  key={part.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect ${part.name}`}
                  onPress={() => setSelectedPartId(part.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? tint : theme.colors.card,
                      borderColor: active ? accent : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      iteType.footnote,
                      { color: active ? accent : theme.colors.text, fontWeight: '700' },
                    ]}
                  >
                    {part.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Part Inspector Card */}
          <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: accent }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Cpu size={18} color={accent} />
              <Text style={[iteType.title, { color: theme.colors.text, flex: 1 }]}>
                {selectedPart.name}
              </Text>
            </View>
            <Text style={[iteType.subhead, { color: accent, fontWeight: '700', marginTop: 6 }]}>
              {selectedPart.function}
            </Text>
            <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}>
              {selectedPart.description}
            </Text>

            {selectedPart.connectsTo.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700' }]}>
                  Connects To (tap to jump):
                </Text>
                <View style={styles.wrapRow}>
                  {selectedPart.connectsTo.map((targetId) => {
                    const target = partsById.get(targetId);
                    if (!target) return null;
                    return (
                      <Pressable
                        key={targetId}
                        accessibilityRole="button"
                        accessibilityLabel={`Jump to ${target.name}`}
                        onPress={() => setSelectedPartId(targetId)}
                        style={[styles.connChip, { backgroundColor: tint, borderColor: `${accent}35` }]}
                      >
                        <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                          {target.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </Card>

          {/* Disassembly & Assembly Procedures */}
          {procedure && (
            <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Wrench size={16} color={accent} />
                <Text style={[iteType.headline, { color: theme.colors.text }]}>
                  Removal & Installation Guide
                </Text>
              </View>

              <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', marginTop: 10 }]}>
                Tools Needed: {procedure.tools.join(', ')}
              </Text>

              <Text style={[iteType.footnote, { color: accent, fontWeight: '700', marginTop: 12 }]}>
                How to Remove
              </Text>
              {procedure.removeSteps.map((step, i) => (
                <Text key={i} style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                  {i + 1}. {step}
                </Text>
              ))}

              <Text style={[iteType.footnote, { color: sem.success, fontWeight: '700', marginTop: 12 }]}>
                How to Install
              </Text>
              {procedure.installSteps.map((step, i) => (
                <Text key={i} style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                  {i + 1}. {step}
                </Text>
              ))}

              {procedure.cautions.length > 0 && (
                <View style={[styles.cautionBox, { backgroundColor: `${sem.warning}1A`, marginTop: 12 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={14} color={sem.warning} />
                    <Text style={[iteType.caption, { color: sem.warning, fontWeight: '700' }]}>
                      Safety Cautions
                    </Text>
                  </View>
                  {procedure.cautions.map((c, i) => (
                    <Text key={i} style={[iteType.caption, { color: theme.colors.text, marginTop: 3 }]}>
                      • {c}
                    </Text>
                  ))}
                </View>
              )}
            </Card>
          )}

          {/* ESD Safety Checklist Toggle */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle general PC hardware safety checklist"
            onPress={() => setShowSafety((prev) => !prev)}
            style={[styles.safetyToggle, { backgroundColor: tint, borderColor: `${accent}35` }]}
          >
            <ShieldCheck size={16} color={accent} />
            <Text style={[iteType.footnote, { color: accent, fontWeight: '700', flex: 1 }]}>
              General ESD & Lab Safety Checklist
            </Text>
            <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
              {showSafety ? 'Hide' : 'Show'}
            </Text>
          </Pressable>

          {showSafety && (
            <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              {HARDWARE_GENERAL_SAFETY.map((rule, i) => (
                <Text key={i} style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: i === 0 ? 0 : 6 }]}>
                  {i + 1}. {rule}
                </Text>
              ))}
            </Card>
          )}
        </>
      ) : (
        /* ── HARDWARE QUIZ ── */
        <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
          <SegmentedControl<HardwareQuizMode>
            accessibilityLabel="Hardware quiz mode"
            value={quizMode}
            onChange={startQuiz}
            options={[
              { value: 'NAME_THE_PART', label: 'Name the Part' },
              { value: 'CLICK_THE_PART', label: 'Tap the Part' },
            ]}
          />

          {quizDone ? (
            <View style={{ marginTop: 14, gap: 10 }}>
              <Text style={[iteType.title, { color: theme.colors.text }]}>
                Quiz Complete: {score} / {questions.length}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Restart hardware quiz"
                onPress={() => startQuiz(quizMode)}
                style={[styles.primaryBtn, { backgroundColor: accent }]}
              >
                <RotateCcw size={16} color="#FFFFFF" />
                <Text style={[iteType.headline, { color: '#FFFFFF' }]}>Play Again</Text>
              </Pressable>
            </View>
          ) : currentQuestion ? (
            <View style={{ marginTop: 14, gap: 10 }}>
              <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700' }]}>
                Question {qIndex + 1} of {questions.length} · Score: {score}
              </Text>
              <Text style={[iteType.headline, { color: theme.colors.text }]}>
                {quizMode === 'NAME_THE_PART'
                  ? 'Which component is highlighted in blue on the diagram above?'
                  : `Tap the "${currentQuestion.partName}" on the diagram above.`}
              </Text>
              <Text style={[iteType.footnote, { color: theme.colors.textSecondary }]}>
                Hint: {currentQuestion.partFunction}
              </Text>

              {quizMode === 'NAME_THE_PART' && (
                <View style={{ gap: 8 }}>
                  {currentQuestion.options.map((opt) => (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      accessibilityLabel={`Answer ${opt}`}
                      disabled={Boolean(lastFeedback)}
                      onPress={() => handleAnswer(opt === currentQuestion.partName, currentQuestion.partName)}
                      style={[
                        styles.optionBtn,
                        {
                          backgroundColor: theme.colors.surfaceAlt,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '600' }]}>
                        {opt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {lastFeedback && (
                <View style={{ gap: 10 }}>
                  <View
                    style={[
                      styles.feedbackBox,
                      {
                        backgroundColor: lastFeedback.correct ? `${sem.success}1C` : `${sem.danger}1C`,
                      },
                    ]}
                  >
                    {lastFeedback.correct ? (
                      <CheckCircle2 size={18} color={sem.success} />
                    ) : (
                      <XCircle size={18} color={sem.danger} />
                    )}
                    <Text
                      style={[
                        iteType.footnote,
                        { color: lastFeedback.correct ? sem.success : sem.danger, fontWeight: '700', flex: 1 },
                      ]}
                    >
                      {lastFeedback.message}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next quiz question"
                    onPress={handleNextQuestion}
                    style={[styles.primaryBtn, { backgroundColor: accent }]}
                  >
                    <Text style={[iteType.headline, { color: '#FFFFFF' }]}>
                      {qIndex + 1 >= questions.length ? 'See Final Score' : 'Next Question'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionGap: { gap: 14 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1 },
  svgWrap: { borderRadius: 12, borderWidth: 1, overflow: 'hidden', padding: 4 },
  chipRow: { gap: 8, paddingVertical: 4 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  connChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  cautionBox: { padding: 12, borderRadius: 12 },
  safetyToggle: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  feedbackBox: {
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});

import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Wrench,
  XCircle,
} from 'lucide-react-native';
import { Card, SegmentedControl } from '../ui';
import { Text } from '../ui/Text';
import { useTheme } from '../../hooks/useTheme';
import { iteInk, iteSemantics, iteTint, iteType } from '../../lib/ite-design';
import { getLanCableData } from '../../data/ite-ict-lab/data';
import { simulateCableTester } from '../../data/ite-ict-lab/rules';
import type { LanWire } from '../../data/ite-ict-lab/types';

type LanSection = 'standards' | 'practice' | 'crimping' | 'tester';
type TesterPreset = 'straight' | 'crossover' | 'open' | 'short' | 'miswire';

function WireSwatch({ wire, palette }: { wire: LanWire; palette: Record<string, string> }) {
  const pairHex = palette[wire.pair] ?? '#64748B';
  return (
    <View
      style={[
        styles.swatch,
        {
          backgroundColor: wire.striped ? '#FFFFFF' : pairHex,
          borderColor: pairHex,
        },
      ]}
    >
      {wire.striped && (
        <View style={[styles.swatchStripe, { backgroundColor: pairHex }]} />
      )}
    </View>
  );
}

export interface IteIctLanCableGuideProps {
  section?: LanSection;
  onSectionChange?: (section: LanSection) => void;
}

export function IteIctLanCableGuide({
  section: controlledSection,
  onSectionChange,
}: IteIctLanCableGuideProps = {}) {
  const theme = useTheme();
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const data = useMemo(() => getLanCableData(), []);
  const wiresById = useMemo(
    () => new Map(data.wires.map((w) => [w.id, w])),
    [data.wires]
  );
  const t568a = data.standards.find((s) => s.id === 'T568A') ?? data.standards[0]!;
  const t568b = data.standards.find((s) => s.id === 'T568B') ?? data.standards[1] ?? t568a;

  const [internalSection, setInternalSection] = useState<LanSection>('standards');
  const section = controlledSection ?? internalSection;
  const setSection = (next: LanSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  // Wiring practice state
  const [practiceStd, setPracticeStd] = useState<'T568A' | 'T568B'>('T568B');
  const [practiceWireIds, setPracticeWireIds] = useState<string[]>([
    'orange',
    'white-orange',
    'green',
    'white-blue',
    'blue',
    'white-green',
    'brown',
    'white-brown',
  ]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);

  // Crimping stepper
  const [crimpIdx, setCrimpIdx] = useState(0);

  // Tester simulator
  const [testerPreset, setTesterPreset] = useState<TesterPreset>('straight');

  const targetStandard = practiceStd === 'T568A' ? t568a : t568b;

  const practiceResults = useMemo(
    () =>
      targetStandard.pins.map((expected, idx) => ({
        pin: expected.pin,
        placedId: practiceWireIds[idx] ?? '',
        expectedId: expected.wire,
        isCorrect: practiceWireIds[idx] === expected.wire,
      })),
    [targetStandard, practiceWireIds]
  );

  const practiceScore = practiceResults.filter((r) => r.isCorrect).length;

  const handleTapSlot = (idx: number) => {
    if (selectedSlot === null) {
      setSelectedSlot(idx);
      return;
    }
    if (selectedSlot === idx) {
      setSelectedSlot(null);
      return;
    }
    setPracticeWireIds((prev) => {
      const next = [...prev];
      const tmp = next[selectedSlot]!;
      next[selectedSlot] = next[idx]!;
      next[idx] = tmp;
      return next;
    });
    setSelectedSlot(null);
    setChecked(false);
  };

  const handleShuffle = () => {
    const copy = data.wires.map((w) => w.id);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = tmp;
    }
    setPracticeWireIds(copy);
    setSelectedSlot(null);
    setChecked(false);
  };

  const testerResult = useMemo(() => {
    const aPins = t568b.pins.map((p) => p.wire);
    const t568aPins = t568a.pins.map((p) => p.wire);

    if (testerPreset === 'straight') {
      return simulateCableTester({
        endAPins: aPins,
        endBPins: aPins,
        cableTypes: data.cableTypes,
        faults: data.faults,
      });
    }
    if (testerPreset === 'crossover') {
      return simulateCableTester({
        endAPins: t568aPins,
        endBPins: aPins,
        cableTypes: data.cableTypes,
        faults: data.faults,
      });
    }
    if (testerPreset === 'open') {
      return simulateCableTester({
        endAPins: aPins,
        endBPins: aPins,
        openPins: [3],
        cableTypes: data.cableTypes,
        faults: data.faults,
      });
    }
    if (testerPreset === 'short') {
      return simulateCableTester({
        endAPins: aPins,
        endBPins: aPins,
        shortedPinPair: [4, 5],
        cableTypes: data.cableTypes,
        faults: data.faults,
      });
    }
    // Miswire: swap pin 1 and pin 2 on End B
    const miswiredB = [...aPins];
    const tmp = miswiredB[0]!;
    miswiredB[0] = miswiredB[1]!;
    miswiredB[1] = tmp;
    return simulateCableTester({
      endAPins: aPins,
      endBPins: miswiredB,
      cableTypes: data.cableTypes,
      faults: data.faults,
    });
  }, [testerPreset, t568a, t568b, data.cableTypes, data.faults]);

  const activeStep = data.crimpingSteps[crimpIdx] ?? data.crimpingSteps[0]!;

  return (
    <View style={styles.sectionGap}>
      <SegmentedControl<LanSection>
        accessibilityLabel="LAN Cable Guide section"
        value={section}
        onChange={setSection}
        options={[
          { value: 'standards', label: 'Pinouts' },
          { value: 'practice', label: 'Practice' },
          { value: 'crimping', label: 'Crimp' },
          { value: 'tester', label: 'Tester' },
        ]}
      />

      {section === 'standards' && (
        <>
          <Card style={[styles.card, { backgroundColor: tint, borderColor: `${accent}35` }]}>
            <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
              RJ45 Pin Orientation
            </Text>
            <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 4 }]}>
              {data.pinOrientationNote}
            </Text>
          </Card>

          {data.standards.map((std) => (
            <Card key={std.id} style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <Text style={[iteType.headline, { color: accent, marginBottom: 10 }]}>
                {std.name} Standard
              </Text>
              <View style={{ gap: 8 }}>
                {std.pins.map((p) => {
                  const wire = wiresById.get(p.wire);
                  if (!wire) return null;
                  return (
                    <View key={p.pin} style={styles.pinRow}>
                      <View style={[styles.pinNum, { backgroundColor: accent }]}>
                        <Text style={[iteType.caption, { color: '#FFFFFF', fontWeight: '800' }]}>
                          {p.pin}
                        </Text>
                      </View>
                      <WireSwatch wire={wire} palette={data.palette} />
                      <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '600', flex: 1 }]}>
                        {wire.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          ))}

          <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <Text style={[iteType.headline, { color: theme.colors.text }]}>Cable Types & Key Facts</Text>
            {data.cableTypes.map((ct) => (
              <View key={ct.id} style={{ marginTop: 10 }}>
                <Text style={[iteType.subhead, { color: accent, fontWeight: '700' }]}>{ct.name}</Text>
                <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 2 }]}>{ct.wiring}</Text>
                <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>{ct.usedFor}</Text>
              </View>
            ))}
            {data.facts.map((fact, idx) => (
              <Text key={idx} style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}>
                • {fact}
              </Text>
            ))}
          </Card>
        </>
      )}

      {section === 'practice' && (
        <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
          <SegmentedControl<'T568A' | 'T568B'>
            accessibilityLabel="Target wiring standard"
            value={practiceStd}
            onChange={(val) => {
              setPracticeStd(val);
              setChecked(false);
            }}
            options={[
              { value: 'T568A', label: 'Practice T568A' },
              { value: 'T568B', label: 'Practice T568B' },
            ]}
          />

          <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 10 }]}>
            Tap one wire slot, then tap another slot to swap them into the correct {practiceStd} pin order (Pin 1 to Pin 8).
          </Text>

          <View style={{ marginTop: 12, gap: 8 }}>
            {practiceResults.map((res, idx) => {
              const wire = wiresById.get(res.placedId);
              const isSelected = selectedSlot === idx;
              return (
                <Pressable
                  key={res.pin}
                  accessibilityRole="button"
                  accessibilityLabel={`Pin ${res.pin}: ${wire?.label ?? 'empty'}. Tap to swap.`}
                  onPress={() => handleTapSlot(idx)}
                  style={[
                    styles.slotRow,
                    {
                      backgroundColor: isSelected ? tint : theme.colors.surfaceAlt,
                      borderColor: checked
                        ? res.isCorrect
                          ? sem.success
                          : sem.danger
                        : isSelected
                          ? accent
                          : theme.colors.border,
                    },
                  ]}
                >
                  <View style={[styles.pinNum, { backgroundColor: accent }]}>
                    <Text style={[iteType.caption, { color: '#FFFFFF', fontWeight: '800' }]}>
                      {res.pin}
                    </Text>
                  </View>
                  {wire && <WireSwatch wire={wire} palette={data.palette} />}
                  <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '600', flex: 1 }]}>
                    {wire?.label}
                  </Text>
                  {checked &&
                    (res.isCorrect ? (
                      <CheckCircle2 size={18} color={sem.success} />
                    ) : (
                      <XCircle size={18} color={sem.danger} />
                    ))}
                </Pressable>
              );
            })}
          </View>

          {checked && (
            <View
              style={[
                styles.scoreBanner,
                {
                  backgroundColor: practiceScore === 8 ? `${sem.success}1C` : `${sem.warning}1C`,
                  marginTop: 12,
                },
              ]}
            >
              <Text
                style={[
                  iteType.headline,
                  { color: practiceScore === 8 ? sem.success : sem.warning },
                ]}
              >
                {practiceScore} / 8 Pins Correct ({practiceStd})
              </Text>
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check wiring order"
              onPress={() => setChecked(true)}
              style={[styles.primaryBtn, { flex: 1, backgroundColor: accent }]}
            >
              <CheckCircle2 size={16} color="#FFFFFF" />
              <Text style={[iteType.headline, { color: '#FFFFFF' }]}>Check Order</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Shuffle practice wires"
              onPress={handleShuffle}
              style={[
                styles.secondaryBtn,
                { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
              ]}
            >
              <Shuffle size={16} color={theme.colors.text} />
              <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '700' }]}>
                Shuffle
              </Text>
            </Pressable>
          </View>
        </Card>
      )}

      {section === 'crimping' && (
        <>
          <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: accent }]}>
            <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
              Step {activeStep.step} of {data.crimpingSteps.length}
            </Text>
            <Text style={[iteType.title, { color: theme.colors.text, marginTop: 4 }]}>
              {activeStep.title}
            </Text>
            <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 8 }]}>
              {activeStep.detail}
            </Text>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous crimping step"
                disabled={crimpIdx === 0}
                onPress={() => setCrimpIdx((i) => Math.max(0, i - 1))}
                style={[
                  styles.secondaryBtn,
                  {
                    flex: 1,
                    backgroundColor: theme.colors.surfaceAlt,
                    borderColor: theme.colors.border,
                    opacity: crimpIdx === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <ChevronLeft size={16} color={theme.colors.text} />
                <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '700' }]}>
                  Previous
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next crimping step"
                disabled={crimpIdx >= data.crimpingSteps.length - 1}
                onPress={() => setCrimpIdx((i) => Math.min(data.crimpingSteps.length - 1, i + 1))}
                style={[
                  styles.primaryBtn,
                  {
                    flex: 1,
                    backgroundColor: accent,
                    opacity: crimpIdx >= data.crimpingSteps.length - 1 ? 0.45 : 1,
                  },
                ]}
              >
                <Text style={[iteType.headline, { color: '#FFFFFF' }]}>Next</Text>
                <ChevronRight size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </Card>

          <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Wrench size={16} color={accent} />
              <Text style={[iteType.headline, { color: theme.colors.text }]}>
                Required Tools & Materials
              </Text>
            </View>
            {data.tools.map((tool) => (
              <View key={tool.id} style={[styles.toolRow, { borderTopColor: theme.colors.border }]}>
                <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '700' }]}>
                  {tool.name}
                </Text>
                <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                  {tool.use}
                </Text>
              </View>
            ))}
          </Card>
        </>
      )}

      {section === 'tester' && (
        <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Activity size={18} color={accent} />
            <Text style={[iteType.headline, { color: theme.colors.text }]}>
              LAN Cable Tester Simulator
            </Text>
          </View>

          <View style={styles.presetWrap}>
            {(
              [
                { id: 'straight', label: 'Straight-Through' },
                { id: 'crossover', label: 'Crossover' },
                { id: 'open', label: 'Open (Pin 3)' },
                { id: 'short', label: 'Short (Pins 4-5)' },
                { id: 'miswire', label: 'Miswire (1↔2)' },
              ] as const
            ).map((p) => {
              const active = testerPreset === p.id;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Simulate ${p.label}`}
                  onPress={() => setTesterPreset(p.id)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? accent : theme.colors.surfaceAlt,
                      borderColor: active ? accent : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      iteType.caption,
                      { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[
              styles.scoreBanner,
              {
                backgroundColor:
                  testerResult.classification === 'straight-through' ||
                  testerResult.classification === 'crossover'
                    ? `${sem.success}1C`
                    : `${sem.danger}1C`,
                marginTop: 12,
              },
            ]}
          >
            <Text
              style={[
                iteType.headline,
                {
                  color:
                    testerResult.classification === 'straight-through' ||
                    testerResult.classification === 'crossover'
                      ? sem.success
                      : sem.danger,
                },
              ]}
            >
              Result: {testerResult.classification.toUpperCase()}
            </Text>
            {testerResult.matchedFault && (
              <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 4 }]}>
                {testerResult.matchedFault.meaning}
              </Text>
            )}
          </View>

          <View style={{ marginTop: 12, gap: 6 }}>
            {testerResult.steps.map((step) => (
              <View
                key={step.pinA}
                style={[styles.ledRow, { backgroundColor: theme.colors.surfaceAlt }]}
              >
                <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '700' }]}>
                  End A Pin {step.pinA}
                </Text>
                <Text
                  style={[
                    iteType.footnote,
                    {
                      color:
                        step.status === 'ok'
                          ? sem.success
                          : step.status === 'short'
                            ? sem.warning
                            : sem.danger,
                      fontWeight: '700',
                    },
                  ]}
                >
                  {step.mappingLabel}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionGap: { gap: 14 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1 },
  pinRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pinNum: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 36,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  swatchStripe: {
    width: '100%',
    height: 7,
  },
  slotRow: {
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scoreBanner: { padding: 12, borderRadius: 12 },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  toolRow: {
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  presetChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  ledRow: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});

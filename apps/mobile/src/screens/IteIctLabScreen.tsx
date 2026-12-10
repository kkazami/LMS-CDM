import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Cable,
  ChevronRight,
  Code2,
  Cpu,
  GraduationCap,
} from 'lucide-react-native';
import { AppHeader, Card, Screen, SegmentedControl } from '../components/ui';
import { Text } from '../components/ui/Text';
import { IteIctCodePlayground } from '../components/institute/IteIctCodePlayground';
import { IteIctHardwareExplorer } from '../components/institute/IteIctHardwareExplorer';
import { IteIctLanCableGuide } from '../components/institute/IteIctLanCableGuide';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { useFloatingTabBarHeight } from '../lib/design-system';
import { iteInk, iteTint, iteType } from '../lib/ite-design';
import { evaluateIteProgramToolAccess } from '../lib/ite-program-guard';
import { parseIctModule } from '../data/ite-ict-lab/rules';
import type { IctLabModuleId } from '../data/ite-ict-lab/types';

const MODULE_CARDS: Array<{
  id: IctLabModuleId;
  title: string;
  subtitle: string;
  description: string;
  icon: typeof Code2;
  badges: string[];
}> = [
  {
    id: 'code-playground',
    title: 'Code Playground',
    subtitle: 'HTML, CSS & JavaScript Sandbox',
    description:
      'Practice web development with starter examples, live sandboxed preview, and console output.',
    icon: Code2,
    badges: ['HTML/CSS/JS', 'Live Preview', 'Console'],
  },
  {
    id: 'hardware-explorer',
    title: 'Hardware Explorer',
    subtitle: 'PC System Unit & Assembly Guide',
    description:
      'Inspect 12 core PC components, trace connections, read removal/install procedures, and take the quiz.',
    icon: Cpu,
    badges: ['12 Parts', 'Procedures', 'Quiz'],
  },
  {
    id: 'lan-cable-guide',
    title: 'LAN Cable Guide',
    subtitle: 'T568A/T568B, Crimping & Tester',
    description:
      'Compare RJ45 wiring standards, practice pin ordering, follow crimping steps, and run cable fault simulations.',
    icon: Cable,
    badges: ['T568A/B', 'Practice', 'Cable Tester'],
  },
];

export function IteIctLabScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ module?: string }>();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const tabBarHeight = useFloatingTabBarHeight();

  const access = useMemo(
    () => evaluateIteProgramToolAccess(user, 'BTLEd ICT'),
    [user]
  );

  useEffect(() => {
    if (!access.allowed) {
      router.replace('/student/(tabs)/dashboard' as never);
    }
  }, [access.allowed, router]);

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);

  const [activeModule, setActiveModule] = useState<IctLabModuleId | null>(() =>
    parseIctModule(typeof params.module === 'string' ? params.module : undefined)
  );
  const [refreshing, setRefreshing] = useState(false);

  const activeMeta = MODULE_CARDS.find((m) => m.id === activeModule);

  if (!access.allowed) {
    return null;
  }

  return (
    <Screen>
      <AppHeader
        title={activeMeta ? activeMeta.title : 'ICT Lab'}
        subtitle={
          activeMeta
            ? `BTLEd ICT · ${activeMeta.subtitle}`
            : 'BTLEd ICT · Playground, Hardware & Networking'
        }
        onBack={() => {
          if (activeModule) {
            setActiveModule(null);
          } else {
            router.back();
          }
        }}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarHeight.contentPaddingBottom + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                setTimeout(() => setRefreshing(false), 250);
              }}
              tintColor={accent}
            />
          }
        >
          {!activeModule ? (
            /* ── HUB VIEW ── */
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
                    BTLEd ICT · Practical Skills Lab
                  </Text>
                </View>
                <Text style={[iteType.title, { color: theme.colors.text, marginTop: 10 }]}>
                  ICT Lab Workspace
                </Text>
                <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                  All three interactive practice modules run natively offline on your device.
                </Text>
              </Card>

              {MODULE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <Pressable
                    key={card.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${card.title}: ${card.subtitle}`}
                    onPress={() => setActiveModule(card.id)}
                    style={({ pressed }) => [
                      styles.moduleCard,
                      {
                        backgroundColor: theme.colors.card,
                        borderColor: theme.colors.border,
                        opacity: pressed ? 0.92 : 1,
                      },
                    ]}
                  >
                    <View style={styles.moduleTop}>
                      <View style={[styles.iconTile, { backgroundColor: tint }]}>
                        <Icon size={22} color={accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[iteType.headline, { color: theme.colors.text }]}>
                          {card.title}
                        </Text>
                        <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                          {card.subtitle}
                        </Text>
                      </View>
                      <ChevronRight size={20} color={theme.colors.textMuted} />
                    </View>

                    <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 10 }]}>
                      {card.description}
                    </Text>

                    <View style={styles.badgesRow}>
                      {card.badges.map((b) => (
                        <View
                          key={b}
                          style={[styles.badge, { backgroundColor: tint }]}
                        >
                          <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                            {b}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            /* ── ACTIVE MODULE VIEW ── */
            <View style={styles.sectionGap}>
              <SegmentedControl<IctLabModuleId>
                accessibilityLabel="Switch ICT Lab module"
                value={activeModule}
                onChange={setActiveModule}
                options={[
                  { value: 'code-playground', label: 'Code' },
                  { value: 'hardware-explorer', label: 'Hardware' },
                  { value: 'lan-cable-guide', label: 'LAN Cable' },
                ]}
              />

              {activeModule === 'code-playground' && <IteIctCodePlayground />}
              {activeModule === 'hardware-explorer' && <IteIctHardwareExplorer />}
              {activeModule === 'lan-cable-guide' && <IteIctLanCableGuide />}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
  moduleCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  moduleTop: {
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
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
});

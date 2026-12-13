import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertCircle,
} from 'lucide-react-native';
import { Text } from '../ui/Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useAuthStore } from '../../stores/auth-store';
import { useTheme } from '../../hooks/useTheme';
import { TOUCH_TARGET } from '../../lib/typography';
import { iteFill, iteInk, iteTint, iteType } from '../../lib/ite-design';
import type { FocusSummaryResponse } from '@lms/api-client';

interface IteFocusCardProps {
  onRefreshTrigger?: number;
}

export function IteFocusCard({ onRefreshTrigger }: IteFocusCardProps) {
  const api = useAuthStore((s) => s.api);
  const theme = useTheme();
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);

  const [summary, setSummary] = useState<FocusSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.ite.getFocusSummary();
      if (res && typeof res === 'object') {
        setSummary(res);
      } else {
        setSummary(null);
      }
    } catch {
      setError('Focus mode statistics are temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary, onRefreshTrigger]);

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
        <View style={styles.headerRow}>
          <View style={[styles.iconBox, { backgroundColor: tint }]}>
            <Sparkles size={20} color={accent} />
          </View>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            Focus & Deep Work
          </Text>
        </View>
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}>
            Loading focus sessions...
          </Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
        <View style={styles.headerRow}>
          <View style={[styles.iconBox, { backgroundColor: theme.colors.warningBg }]}>
            <AlertCircle size={20} color={theme.colors.warning} />
          </View>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            Focus & Deep Work
          </Text>
        </View>
        <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginBottom: 12 }]}>
          {error}
        </Text>
        <SurfacePressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading focus summary"
          style={[styles.retryBtn, { backgroundColor: iteFill(theme.isDark) }]}
          onPress={fetchSummary}
        >
          <RefreshCw size={14} color={accent} />
          <Text style={[styles.retryBtnText, { color: accent }]}>Retry</Text>
        </SurfacePressable>
      </View>
    );
  }

  if (!summary) {
    return null;
  }

  const diff = summary.focusedMinutesThisWeek - summary.focusedMinutesLastWeek;
  const maxDailyMinutes = Math.max(15, ...summary.sevenDaySeries.map((d) => d.focusedMinutes || 0));

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, { backgroundColor: tint }]}>
          <Sparkles size={20} color={accent} />
        </View>
        <View style={styles.headerTextCol}>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            Focus & Deep Work
          </Text>
          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 1 }]}>
            Weekly study streak & concentration insights
          </Text>
        </View>
      </View>

      {/* Main stats highlights */}
      <View style={styles.statsGrid}>
        <View style={[styles.statBox, { backgroundColor: theme.colors.cardSecondary }]}>
          <View style={styles.statIconRow}>
            <Clock size={14} color={accent} />
            <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>This Week</Text>
          </View>
          <Text style={[styles.statBigNumber, { color: theme.colors.text }]}>
            {summary.focusedMinutesThisWeek}
            <Text style={[styles.statUnit, { color: theme.colors.textSecondary }]}> min</Text>
          </Text>
          <View style={styles.diffRow}>
            {diff > 0 ? (
              <>
                <TrendingUp size={12} color={theme.colors.success} />
                <Text style={[styles.diffText, { color: theme.colors.success }]}>+{diff}m vs last wk</Text>
              </>
            ) : diff < 0 ? (
              <>
                <TrendingDown size={12} color={theme.colors.danger} />
                <Text style={[styles.diffText, { color: theme.colors.danger }]}>{diff}m vs last wk</Text>
              </>
            ) : (
              <>
                <Minus size={12} color={theme.colors.textSecondary} />
                <Text style={[styles.diffText, { color: theme.colors.textSecondary }]}>Equal to last wk</Text>
              </>
            )}
          </View>
        </View>

        <View style={[styles.statBox, { backgroundColor: theme.colors.cardSecondary }]}>
          <View style={styles.statIconRow}>
            <CheckCircle2 size={14} color={theme.colors.success} />
            <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>Sessions</Text>
          </View>
          <Text style={[styles.statBigNumber, { color: theme.colors.text }]}>
            {summary.completedSessionsThisWeek}
            <Text style={[styles.statUnit, { color: theme.colors.textSecondary }]}> done</Text>
          </Text>
          <Text style={[styles.diffText, { color: theme.colors.textSecondary }]}>
            {summary.longestCompletedSessionMinutes > 0
              ? `Best: ${summary.longestCompletedSessionMinutes}m streak`
              : 'Keep studying'}
          </Text>
        </View>
      </View>

      {/* 7-day mini bar chart */}
      {summary.sevenDaySeries && summary.sevenDaySeries.length > 0 && (
        <View style={styles.chartSection}>
          <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginBottom: 10 }]}>
            Past 7 Days Focus Distribution
          </Text>
          <View style={styles.barsContainer}>
            {summary.sevenDaySeries.map((day, idx) => {
              const heightPercent = Math.min(100, Math.max(8, (day.focusedMinutes / maxDailyMinutes) * 100));
              const hasActivity = day.focusedMinutes > 0;

              return (
                <View key={day.date || idx} style={styles.barColumn}>
                  <View style={[styles.barTrack, { backgroundColor: theme.colors.cardSecondary }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${heightPercent}%`,
                          backgroundColor: hasActivity ? theme.colors.primary : theme.colors.border,
                          opacity: hasActivity ? 1 : 0.45,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, { color: theme.colors.textSecondary }]}>
                    {day.label ? day.label.slice(0, 3) : ''}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 22,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  loadingBox: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignSelf: 'flex-start',
    minHeight: TOUCH_TARGET,
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statBox: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
  },
  statIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  statBigNumber: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 2,
  },
  statUnit: {
    fontSize: 13,
    fontWeight: '500',
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  diffText: {
    fontSize: 11,
    fontWeight: '600',
  },
  chartSection: {
    marginTop: 4,
  },
  barsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 68,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTrack: {
    width: 14,
    height: 46,
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 7,
  },
  barLabel: {
    fontSize: 11,
    marginTop: 5,
  },
});

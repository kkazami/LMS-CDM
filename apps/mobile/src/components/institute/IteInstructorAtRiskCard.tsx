import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  ChevronRight,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react-native';
import { Text } from '../ui/Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useAuthStore } from '../../stores/auth-store';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../common/Badge';
import { TOUCH_TARGET } from '../../lib/typography';
import { iteFill, iteInk, iteSeparator, iteType } from '../../lib/ite-design';
import type { InstructorAtRiskEntry } from '@lms/api-client';

interface IteInstructorAtRiskCardProps {
  onRefreshTrigger?: number;
}

export function IteInstructorAtRiskCard({ onRefreshTrigger }: IteInstructorAtRiskCardProps) {
  const router = useRouter();
  const api = useAuthStore((s) => s.api);
  const theme = useTheme();
  const accent = iteInk(theme.isDark);

  const [entries, setEntries] = useState<InstructorAtRiskEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAtRisk = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.ite.getInstructorAtRiskSummary();
      if (res && Array.isArray(res.entries)) {
        setEntries(res.entries);
      } else {
        setEntries([]);
      }
    } catch {
      setError('Academic risk insights are temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    fetchAtRisk();
  }, [fetchAtRisk, onRefreshTrigger]);

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
        <View style={styles.headerRow}>
          <View style={[styles.iconBox, { backgroundColor: theme.colors.dangerBg }]}>
            <AlertTriangle size={20} color={theme.colors.danger} />
          </View>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            At-Risk Students
          </Text>
        </View>
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}>
            Checking course engagement alerts...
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
            At-Risk Students
          </Text>
        </View>
        <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginBottom: 12 }]}>
          {error}
        </Text>
        <SurfacePressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading at risk students"
          style={[styles.retryBtn, { backgroundColor: iteFill(theme.isDark) }]}
          onPress={fetchAtRisk}
        >
          <RefreshCw size={14} color={accent} />
          <Text style={[styles.retryBtnText, { color: accent }]}>Retry</Text>
        </SurfacePressable>
      </View>
    );
  }

  if (entries.length === 0) {
    return (
      <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
        <View style={styles.headerRow}>
          <View style={[styles.iconBox, { backgroundColor: theme.colors.successBg }]}>
            <CheckCircle2 size={20} color={theme.colors.success} />
          </View>
          <View style={styles.headerTextCol}>
            <Text style={[iteType.headline, { color: theme.colors.text }]}>
              At-Risk Students (ITE)
            </Text>
            <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 1 }]}>
              Academic intervention and engagement monitor
            </Text>
          </View>
        </View>
        <View style={styles.emptyContent}>
          <Text style={[iteType.subhead, { color: theme.colors.success, fontWeight: '600' }]}>
            No high-risk students identified across your active courses.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.dangerBg }]}>
          <AlertTriangle size={20} color={theme.colors.danger} />
        </View>
        <View style={styles.headerTextCol}>
          <View style={styles.titleBadgeRow}>
            <Text style={[iteType.headline, { color: theme.colors.text }]}>
              At-Risk Students
            </Text>
            <Badge label={`${entries.length} HIGH`} variant="danger" size="sm" />
          </View>
          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 1 }]}>
            Students needing immediate attention or follow-up
          </Text>
        </View>
      </View>

      <View style={styles.entryList}>
        {entries.slice(0, 5).map((entry, index) => (
          <SurfacePressable
            key={`${entry.studentId}-${entry.courseId}`}
            accessibilityRole="button"
            accessibilityLabel={`View participation for ${entry.name}`}
            style={({ pressed }) => [
              styles.entryRow,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: iteSeparator(theme.isDark),
              },
              pressed && { opacity: 0.7 },
            ]}
            onPress={() => {
              router.push({
                pathname: '/teacher/courses/[courseId]' as any,
                params: { courseId: entry.courseId, initialTab: 'PARTICIPATION' },
              });
            }}
          >
            <View style={styles.entryContent}>
              <Text style={[styles.studentName, { color: theme.colors.text }]} numberOfLines={1}>
                {entry.name}
              </Text>
              <Text style={[iteType.footnote, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                {entry.courseTitle} · {entry.reasons?.[0]?.detail || 'Requires intervention'}
              </Text>
            </View>
            <View style={styles.viewAction}>
              <Text style={[styles.viewText, { color: accent }]}>Review</Text>
              <ChevronRight size={16} color={accent} />
            </View>
          </SurfacePressable>
        ))}
      </View>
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
    marginBottom: 10,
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
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  loadingBox: {
    paddingVertical: 18,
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
  emptyContent: {
    paddingVertical: 6,
  },
  entryList: {
    marginTop: 2,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minHeight: 56,
  },
  entryContent: {
    flex: 1,
    marginRight: 12,
    gap: 2,
  },
  studentName: {
    fontSize: 15,
    fontWeight: '600',
  },
  viewAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

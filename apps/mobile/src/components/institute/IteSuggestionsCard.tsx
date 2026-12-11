import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Lightbulb,
  AlertCircle,
  Clock,
  Compass,
  Sparkles,
  CheckCircle2,
  ChevronRight,
  RefreshCw,
} from 'lucide-react-native';
import { Text } from '../ui/Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useAuthStore } from '../../stores/auth-store';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../common/Badge';
import { TOUCH_TARGET } from '../../lib/typography';
import { iteFill, iteInk, iteSeparator, iteTint, iteType } from '../../lib/ite-design';
import type { StudySuggestion, SuggestionCategory } from '@lms/api-client';

interface IteSuggestionsCardProps {
  onRefreshTrigger?: number;
}

export function IteSuggestionsCard({ onRefreshTrigger }: IteSuggestionsCardProps) {
  const router = useRouter();
  const api = useAuthStore((s) => s.api);
  const theme = useTheme();
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);

  const [suggestions, setSuggestions] = useState<StudySuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSuggestions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.ite.getSuggestions();
      if (res && Array.isArray(res.suggestions)) {
        setSuggestions(res.suggestions);
      } else {
        setSuggestions([]);
      }
    } catch {
      setError('Study suggestions are temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    fetchSuggestions();
  }, [fetchSuggestions, onRefreshTrigger]);

  const getCategoryDetails = (category: SuggestionCategory) => {
    switch (category) {
      case 'OVERDUE':
        return {
          icon: AlertCircle,
          color: theme.colors.danger,
          bg: theme.colors.dangerBg,
          label: 'OVERDUE',
          badgeVariant: 'danger' as const,
        };
      case 'DUE_SOON':
        return {
          icon: Clock,
          color: theme.colors.warning,
          bg: theme.colors.warningBg,
          label: 'DUE SOON',
          badgeVariant: 'warning' as const,
        };
      case 'ENGAGEMENT':
        return {
          icon: Compass,
          color: accent,
          bg: tint,
          label: 'ACTIVITY',
          badgeVariant: 'info' as const,
        };
      case 'FOCUS':
        return {
          icon: Sparkles,
          color: accent,
          bg: tint,
          label: 'FOCUS',
          badgeVariant: 'primary' as const,
        };
      case 'ON_TRACK':
      default:
        return {
          icon: CheckCircle2,
          color: theme.colors.success,
          bg: theme.colors.successBg,
          label: 'ON TRACK',
          badgeVariant: 'success' as const,
        };
    }
  };

  const handleSuggestionPress = (item: StudySuggestion) => {
    if (item.category === 'OVERDUE' || item.category === 'DUE_SOON') {
      router.push('/student/tasks' as any);
    } else if (item.category === 'FOCUS') {
      router.push('/student/courses' as any);
    } else {
      router.push('/student/courses' as any);
    }
  };

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
        <View style={styles.headerRow}>
          <View style={[styles.iconBox, { backgroundColor: theme.colors.warningBg }]}>
            <Lightbulb size={20} color={theme.colors.warning} />
          </View>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            Study Suggestions
          </Text>
        </View>
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}>
            Checking your course priorities...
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
            <Lightbulb size={20} color={theme.colors.warning} />
          </View>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            Study Suggestions
          </Text>
        </View>
        <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginBottom: 12 }]}>
          {error}
        </Text>
        <SurfacePressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading study suggestions"
          style={[styles.retryBtn, { backgroundColor: iteFill(theme.isDark) }]}
          onPress={fetchSuggestions}
        >
          <RefreshCw size={14} color={accent} />
          <Text style={[styles.retryBtnText, { color: accent }]}>Retry</Text>
        </SurfacePressable>
      </View>
    );
  }

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, { backgroundColor: tint }]}>
          <Lightbulb size={20} color={accent} />
        </View>
        <View style={styles.headerTextCol}>
          <Text style={[iteType.headline, { color: theme.colors.text }]}>
            Smart Study Suggestions
          </Text>
          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 1 }]}>
            Prioritized tasks and weekly academic recommendations
          </Text>
        </View>
      </View>

      <View style={styles.list}>
        {suggestions.slice(0, 3).map((item, index) => {
          const cat = getCategoryDetails(item.category);
          const Icon = cat.icon;

          return (
            <SurfacePressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${cat.label}: ${item.title}`}
              style={({ pressed }) => [
                styles.itemRow,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: iteSeparator(theme.isDark),
                },
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => handleSuggestionPress(item)}
            >
              <View style={[styles.itemIconTile, { backgroundColor: cat.bg }]}>
                <Icon size={17} color={cat.color} />
              </View>

              <View style={styles.itemContent}>
                <View style={styles.itemTagRow}>
                  <Badge label={cat.label} variant={cat.badgeVariant} size="sm" />
                </View>
                <Text style={[styles.itemTitle, { color: theme.colors.text }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[iteType.footnote, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                  {item.detail}
                </Text>
              </View>

              <ChevronRight size={18} color={theme.colors.textMuted} style={styles.chevron} />
            </SurfacePressable>
          );
        })}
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
  list: {
    marginTop: 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  itemIconTile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  itemContent: {
    flex: 1,
    gap: 2,
  },
  itemTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  chevron: {
    marginLeft: 8,
  },
});

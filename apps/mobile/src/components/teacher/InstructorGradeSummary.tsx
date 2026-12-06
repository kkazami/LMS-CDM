import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { BarChart2 } from 'lucide-react-native';
import { Text } from '../ui/Text';
import { ErrorBanner } from '../ui/ErrorBanner';
import { SavedDataHint } from '../ui/SavedDataHint';
import { EmptyState } from '../common/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { fetchWithCache, friendlyError } from '../../lib/cached-load';
import type { ApiClient } from '@lms/api-client';

type Gradebook = Awaited<ReturnType<ApiClient['courses']['getGradebook']>>;

const pct = (value: number | null) => (value === null ? '—' : `${Math.round(value)}%`);

/**
 * Read-only class grade summary for instructors. Grades are entered and edited
 * on the web gradebook; this view lets faculty review standings away from a computer.
 */
export function InstructorGradeSummary({ courseId }: { courseId: string }) {
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const [data, setData] = useState<Gradebook | null>(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'items' | 'students'>('items');

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await fetchWithCache(`teacher_gradebook_${courseId}`, () => api.courses.getGradebook(courseId));
      setData(result.data);
      setStale(result.stale);
    } catch (err) {
      setError(friendlyError(err, 'the grade summary'));
    } finally {
      setLoading(false);
    }
  }, [api, courseId]);

  useEffect(() => { void load(); }, [load]);

  const summary = useMemo(() => {
    if (!data) return null;
    const students = data.students ?? [];
    const items = (data.assignments ?? []).filter(item => item.maxPoints !== null);
    let graded = 0, toGrade = 0, earned = 0, possible = 0;
    const perItem = items.map(item => {
      let count = 0, total = 0, submitted = 0;
      for (const student of students) {
        const cell = data.grades?.[student.id]?.[item.id];
        if (!cell) continue;
        if (typeof cell.grade === 'number') { count++; total += cell.grade; }
        else if (cell.submittedAt || cell.status === 'SUBMITTED') submitted++;
      }
      graded += count; toGrade += submitted;
      earned += total; possible += count * (item.maxPoints || 0);
      return { ...item, count, submitted, average: count && item.maxPoints ? (total / (count * item.maxPoints)) * 100 : null };
    });
    const perStudent = students.map(student => {
      let e = 0, p = 0, missing = 0;
      for (const item of items) {
        const cell = data.grades?.[student.id]?.[item.id];
        if (typeof cell?.grade === 'number') { e += cell.grade; p += item.maxPoints || 0; }
        else if (!cell?.submittedAt && item.dueDate && Date.parse(item.dueDate) < Date.now()) missing++;
      }
      return { ...student, average: p ? (e / p) * 100 : null, missing };
    }).sort((a, b) => (a.average ?? 101) - (b.average ?? 101));
    return { students, perItem, perStudent, graded, toGrade, average: possible ? (earned / possible) * 100 : null };
  }, [data]);

  const card = { backgroundColor: theme.colors.card, borderColor: theme.colors.border };
  const muted = { color: theme.colors.textSecondary };

  if (loading && !data) return <ActivityIndicator style={{ marginVertical: 20 }} color={theme.colors.primary} accessibilityLabel="Loading grade summary" />;

  return (
    <View style={{ gap: 10 }}>
      {error && <ErrorBanner message={error} onRetry={load} retryAccessibilityLabel="Retry loading grade summary" />}
      <SavedDataHint visible={stale && !error} label="grades" onRetry={load} />
      {summary && (summary.perItem.length === 0 ? (
        <EmptyState icon={BarChart2} title="No graded work yet" message="Assignments and quizzes with points will be summarized here once they are posted." />
      ) : <>
        <View style={styles.stats}>
          {[
            ['Class average', pct(summary.average)],
            ['Students', String(summary.students.length)],
            ['Graded', String(summary.graded)],
            ['To grade', String(summary.toGrade)],
          ].map(([label, value]) => (
            <View key={label} style={[styles.stat, card]} accessible accessibilityLabel={`${label}: ${value}`}>
              <Text style={[styles.statValue, { color: theme.colors.text }]}>{value}</Text>
              <Text style={[styles.statLabel, muted]}>{label}</Text>
            </View>
          ))}
        </View>
        <View accessibilityRole="tablist" style={[styles.toggle, { borderColor: theme.colors.border, backgroundColor: theme.colors.cardSecondary }]}>
          {(['items', 'students'] as const).map(value => (
            <TouchableOpacity key={value} accessibilityRole="tab" accessibilityState={{ selected: view === value }} onPress={() => setView(value)}
              style={[styles.toggleTab, view === value && { backgroundColor: theme.colors.primary }]}>
              <Text style={{ fontWeight: '700', color: view === value ? '#FFFFFF' : theme.colors.text }}>{value === 'items' ? 'By activity' : 'By student'}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {view === 'items' ? summary.perItem.map(item => (
          <View key={item.id} style={[styles.row, card]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.colors.text, fontWeight: '700' }} numberOfLines={2}>{item.title}</Text>
              <Text style={[styles.meta, muted]}>
                {item.type} · {item.maxPoints} pts · {item.count}/{summary.students.length} graded{item.submitted ? ` · ${item.submitted} to grade` : ''}
              </Text>
            </View>
            <Text style={[styles.score, { color: theme.colors.text }]}>{pct(item.average)}</Text>
          </View>
        )) : summary.perStudent.map(student => (
          <View key={student.id} style={[styles.row, card]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.colors.text, fontWeight: '700' }} numberOfLines={1}>{student.name}</Text>
              <Text style={[styles.meta, muted]} numberOfLines={1}>
                {student.studentNumber || student.email}{student.missing ? ` · ${student.missing} missing` : ''}
              </Text>
            </View>
            <Text style={[styles.score, { color: student.average !== null && student.average < 75 ? theme.colors.danger : theme.colors.text }]}>{pct(student.average)}</Text>
          </View>
        ))}
        <Text style={[styles.meta, muted]}>Averages use graded work only. Edit grades in the web gradebook.</Text>
      </>)}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, flexBasis: '45%', borderWidth: 1, borderRadius: 12, padding: 12 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 12, marginTop: 2 },
  toggle: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  toggleTab: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  meta: { fontSize: 12, marginTop: 2 },
  score: { fontSize: 16, fontWeight: '800', minWidth: 48, textAlign: 'right' },
});

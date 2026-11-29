import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '../common/Button';
import { Text } from '../ui/Text';
import { useResponsive } from '../../hooks/useResponsive';
import { useTheme } from '../../hooks/useTheme';
import type { ExportStudentItem } from '../../lib/analytics-csv';
import { useAuthStore } from '../../stores/auth-store';

type RosterRow = { key: string; student: ExportStudentItem; courses: number };
type RosterPage = { page: number; total: number; totalPages: number; rows: RosterRow[] };
const pageSize = 20;

export function AnalyticsStudentRoster({ courseId, refreshVersion }: { courseId: string; refreshVersion: number }) {
  const api = useAuthStore(state => state.api);
  const { colors } = useTheme();
  const { font, maxFontSizeMultiplier } = useResponsive();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<RosterPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    api.analytics.getAtRisk(courseId, { page, pageSize }).then(({ atRiskStudents, pagination }) => {
      if (!current) return;
      if (pagination?.pageSize !== pageSize) throw new Error('The student list requires the updated LMS server.');
      if (page > pagination.totalPages) {
        setPage(pagination.totalPages);
        return;
      }
      const students = new Map<string, RosterRow>();
      for (const student of atRiskStudents as ExportStudentItem[]) {
        const key = student.studentId ?? student.email;
        const row = students.get(key);
        if (row) row.courses++;
        else students.set(key, { key, student, courses: 1 });
      }
      const rows = [...students.values()].sort((a, b) => a.student.studentName.localeCompare(b.student.studentName) || a.key.localeCompare(b.key));
      setResult({ page, total: pagination.total, totalPages: pagination.totalPages, rows });
    }).catch((cause: unknown) => {
      if (current) setError(cause instanceof Error ? cause.message : 'Could not load students.');
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [api, courseId, page, refreshVersion, retry]);

  const hint = { color: colors.textSecondary, fontSize: font(12) };
  const start = (page - 1) * pageSize;
  return (
    <View testID="analytics-student-roster" style={styles.section}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={maxFontSizeMultiplier} style={[styles.heading, { color: colors.text, fontSize: font(16) }]}>Students</Text>
      {result && result.totalPages > 1 && (
        <View style={styles.pager}>
          <Button title="Previous page" variant="outline" onPress={() => setPage(page - 1)} disabled={loading || page === 1} style={styles.pageButton} />
          <Button title="Next page" variant="outline" onPress={() => setPage(page + 1)} disabled={loading || !!error || page >= result.totalPages} style={styles.pageButton} />
        </View>
      )}
      {loading ? (
        <ActivityIndicator accessibilityLabel="Loading students" color={colors.primary} style={styles.message} />
      ) : error ? (
        <View style={styles.pager}>
          <Text accessibilityRole="alert" style={[styles.identity, hint]} maxFontSizeMultiplier={maxFontSizeMultiplier}>{error}</Text>
          <Button title="Retry" variant="outline" onPress={() => setRetry(value => value + 1)} />
        </View>
      ) : result?.page === page && result.rows.length ? (
        <>
          <Text accessibilityLiveRegion="polite" style={hint} maxFontSizeMultiplier={maxFontSizeMultiplier}>
            {start + 1}–{Math.min(start + pageSize, result.total)} of {result.total} students
          </Text>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {result.rows.map(({ key, student, courses }, index) => {
              const grade = student.details?.gradeAverage;
              const label = courseId === 'all' ? `${courses} ${courses === 1 ? 'course' : 'courses'}` : grade == null ? 'Ungraded' : `${grade.toFixed(1)}%`;
              return (
                <View key={key} testID="analytics-student-row" style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                  <View style={styles.identity}>
                    <Text style={[styles.name, { color: colors.text, fontSize: font(13) }]} maxFontSizeMultiplier={maxFontSizeMultiplier}>{student.studentName}</Text>
                    <Text style={hint} numberOfLines={1} maxFontSizeMultiplier={maxFontSizeMultiplier}>{student.email}</Text>
                  </View>
                  <Text style={[styles.rowLabel, hint]} maxFontSizeMultiplier={maxFontSizeMultiplier}>{label}</Text>
                </View>
              );
            })}
          </View>
        </>
      ) : <Text style={hint} maxFontSizeMultiplier={maxFontSizeMultiplier}>No students are enrolled in this selection.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8, marginBottom: 16 },
  heading: { fontWeight: '700' },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 6 },
  identity: { flex: 1, minWidth: 0 },
  name: { fontWeight: '600' },
  rowLabel: { maxWidth: '35%', textAlign: 'right' },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pageButton: { flex: 1, minHeight: 48, paddingHorizontal: 6 },
  message: { paddingVertical: 16 },
});

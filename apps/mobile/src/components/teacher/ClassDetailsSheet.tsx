import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { CourseClassDetails } from '@lms/types';
import { FormModal } from '../ui/FormModal';
import { Text } from '../ui/Text';
import { ErrorBanner } from '../ui/ErrorBanner';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../common/Button';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { icsInk, icsSeparator, tapHaptic } from '../../lib/ics-design';

const YEARS = ['1', '2', '3', '4', '5'] as const;

/** Instructor sheet to set a class's year level and program (e.g. BSIT · 3rd year). */
export function ClassDetailsSheet({ courseId, courseTitle, visible, onClose, onSaved }: {
  courseId: string;
  courseTitle?: string;
  visible: boolean;
  onClose: () => void;
  /** Called with the saved details, so the screen can refresh its list. */
  onSaved?: (details: CourseClassDetails) => void;
}) {
  const api = useAuthStore(s => s.api);
  const theme = useTheme();
  const accent = icsInk(theme.isDark);
  const [details, setDetails] = useState<CourseClassDetails | null>(null);
  const [year, setYear] = useState<string>('NONE');
  const [programId, setProgramId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setDetails(null); setError('');
    api.courses.getDetails(courseId).then(result => {
      if (!active) return;
      setDetails(result);
      setYear(result.yearLevel ? String(result.yearLevel) : 'NONE');
      setProgramId(result.programId);
    }).catch(() => { if (active) setError('Could not load this class. Check your connection and try again.'); });
    return () => { active = false; };
  }, [api, courseId, visible, attempt]);

  async function save() {
    if (!details || saving) return;
    setSaving(true); setError('');
    try {
      const saved = await api.courses.updateDetails(courseId, {
        yearLevel: year === 'NONE' ? null : Number(year),
        ...(programId !== details.programId ? { programId } : {}),
      });
      tapHaptic('success');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const programs = details ? [{ id: null as string | null, code: 'No program', name: '' }, ...details.programs] : [];
  return <FormModal visible={visible} onClose={() => { if (!saving) onClose(); }} title="Edit class" subtitle={courseTitle}
    actions={<Button title="Save" onPress={() => { void save(); }} loading={saving} disabled={!details || saving} />}>
    {!!error && <ErrorBanner message={error} onRetry={details ? undefined : () => setAttempt(value => value + 1)} />}
    {!details && !error && <ActivityIndicator accessibilityLabel="Loading class details" color={theme.colors.primary} style={{ marginVertical: 24 }} />}
    {details && <View style={{ gap: 22 }}>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[styles.label, { color: theme.colors.text }]}>Year level</Text>
        <SegmentedControl accessibilityLabel="Year level" value={year} onChange={setYear}
          options={[{ value: 'NONE', label: 'None' }, ...YEARS.map(value => ({ value, label: `${value}${value === '1' ? 'st' : value === '2' ? 'nd' : value === '3' ? 'rd' : 'th'}` }))]} />
      </View>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[styles.label, { color: theme.colors.text }]}>Program</Text>
        <View style={[styles.group, { backgroundColor: theme.colors.cardSecondary }]}>
          {programs.map((program, index) => {
            const selected = program.id === programId;
            return <Pressable key={program.id ?? 'none'} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              accessibilityLabel={program.name ? `${program.code}, ${program.name}` : program.code}
              onPress={() => { tapHaptic('selection'); setProgramId(program.id); }}
              style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: icsSeparator(theme.isDark) }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowTitle, { color: theme.colors.text }]}>{program.code}</Text>
                {!!program.name && <Text numberOfLines={1} style={[styles.rowDetail, { color: theme.colors.textSecondary }]}>{program.name}</Text>}
              </View>
              {selected && <Check size={18} color={accent} aria-hidden />}
            </Pressable>;
          })}
        </View>
      </View>
    </View>}
  </FormModal>;
}

const styles = StyleSheet.create({
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  group: { borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8 },
  rowTitle: { fontSize: 16, lineHeight: 21, fontWeight: '500' },
  rowDetail: { fontSize: 13, lineHeight: 18 },
});

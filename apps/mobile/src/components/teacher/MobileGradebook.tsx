import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, ChevronRight, ClipboardCheck, ExternalLink, Search, Table2, UserX, X } from 'lucide-react-native';
import type { ApiClient } from '@lms/api-client';
import { Text } from '../ui/Text';
import { TextInput } from '../ui/TextInput';
import { ErrorBanner } from '../ui/ErrorBanner';
import { SavedDataHint } from '../ui/SavedDataHint';
import { FormModal } from '../ui/FormModal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { EmptyState } from '../common/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { fetchWithCache, friendlyError } from '../../lib/cached-load';
import { setCachedData } from '../../lib/offline-storage';
import { calculatePeriodGrades, defaultPeriodPolicy, resolveItemPeriod, type ItemPeriod } from '../../lib/gradebook-calc';
import { formatGradePoint, isPassing, percentToGradePoint } from '../../lib/ph-scale';
import { API_BASE_URL } from '../../lib/constants';
import { openSafeUrl } from '../../lib/open-link';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { isIcsUser } from '../../lib/ite-eligibility';
import { SegmentedControl } from '../ui/SegmentedControl';
import { showAlert } from '../ui/AppDialog';

/** ICS v2: calm surfaces (no borders), segmented views, dark selected chips and bottom sheets. */
const CalmContext = React.createContext(false);

type Gradebook = Awaited<ReturnType<ApiClient['courses']['getGradebook']>>;
type Item = Gradebook['assignments'][number];
type Student = Gradebook['students'][number];
type CellKind = 'graded' | 'toGrade' | 'missing' | 'open';
type GbView = 'students' | 'activities' | 'grid';
type Focus = 'all' | 'atRisk' | 'missing' | 'toGrade';

const PAGE_SIZE = 20;
const PERIOD_LABEL: Record<ItemPeriod, string> = { MIDTERM: 'Midterm', FINALS: 'Finals', UNASSIGNED: 'No period' };
const pct = (value: number | null | undefined, digits = 0) => (value == null ? '—' : `${value.toFixed(digits)}%`);
const shortDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();

/**
 * Instructor gradebook for the mobile app.
 * Phones: read-only standings by student or by activity, with detail sheets.
 * Tablets (shortest side >= 600): adds a spreadsheet grid and grade entry.
 */
export function MobileGradebook({ courseId }: { courseId: string }) {
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const institute = useAuthStore(s => s.user?.institute.code ?? 'ics');
  const { isIcsV2 } = useMobilePresentation();
  const calm = isIcsV2 && isIcsUser(useAuthStore(s => s.user));
  const { width, height } = useWindowDimensions();
  const canEdit = Math.min(width, height) >= 600;
  const cacheKey = `teacher_gradebook_${courseId}`;

  const [data, setData] = useState<Gradebook | null>(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<GbView>('students');
  const [focus, setFocus] = useState<Focus>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  // A new view, filter or search starts again from the first page.
  useEffect(() => { setPage(0); }, [view, focus, query]);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ student: Student; item: Item } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await fetchWithCache(cacheKey, () => api.courses.getGradebook(courseId));
      setData(result.data);
      setStale(result.stale);
    } catch (err) {
      setError(friendlyError(err, 'the gradebook'));
    } finally {
      setLoading(false);
    }
  }, [api, courseId, cacheKey]);
  useEffect(() => { void load(); }, [load]);

  const model = useMemo(() => {
    if (!data) return null;
    const items = (data.assignments ?? []).filter(item => (item.maxPoints ?? 0) > 0);
    const now = Date.now();
    const cell = (sid: string, item: Item) => {
      const value = data.grades?.[sid]?.[item.id];
      const grade = typeof value?.grade === 'number' ? value.grade : null;
      const kind: CellKind = grade !== null ? 'graded'
        : value?.submittedAt || value?.status === 'SUBMITTED' ? 'toGrade'
        : item.dueDate && Date.parse(item.dueDate) < now ? 'missing' : 'open';
      return { grade, kind, submissionId: value?.submissionId ?? null };
    };
    const policy = data.periodPolicy ?? defaultPeriodPolicy;
    const legacy = Array.isArray(data.gradingPolicy?.weights) ? data.gradingPolicy.weights : [];
    const students = (data.students ?? []).map(student => {
      const result = calculatePeriodGrades(items, id => data.grades?.[student.id]?.[id]?.grade, policy, legacy);
      let earned = 0, possible = 0, missing = 0, toGrade = 0;
      for (const item of items) {
        const c = cell(student.id, item);
        if (c.kind === 'graded') { earned += c.grade!; possible += item.maxPoints!; }
        if (c.kind === 'missing') missing++;
        if (c.kind === 'toGrade') toGrade++;
      }
      const soFar = possible ? (earned / possible) * 100 : null;
      const standing = result.finalGrade ?? soFar;
      const point = percentToGradePoint(standing);
      return { ...student, result, soFar, standing, point, atRisk: point !== null && !isPassing(point), missing, toGrade };
    });
    const activities = items.map(item => {
      let graded = 0, total = 0, toGrade = 0, missing = 0;
      for (const student of data.students ?? []) {
        const c = cell(student.id, item);
        if (c.kind === 'graded') { graded++; total += c.grade!; }
        if (c.kind === 'toGrade') toGrade++;
        if (c.kind === 'missing') missing++;
      }
      return { ...item, period: item.gradingPeriod ?? resolveItemPeriod(item.type), graded, toGrade, missing, average: graded ? (total / (graded * item.maxPoints!)) * 100 : null };
    });
    return {
      items, students, activities, cell,
      counts: {
        atRisk: students.filter(s => s.atRisk).length,
        missing: students.filter(s => s.missing > 0).length,
        toGrade: activities.reduce((sum, a) => sum + a.toGrade, 0),
      },
    };
  }, [data]);

  async function saveGrade(student: Student, item: Item, grade: number, feedback: string) {
    const submissionId = data?.grades?.[student.id]?.[item.id]?.submissionId;
    if (!data || !submissionId) return;
    await api.courses.gradeSubmission(courseId, { submissionId, grade, ...(feedback.trim() ? { feedback: feedback.trim() } : {}) });
    const next: Gradebook = {
      ...data,
      grades: { ...data.grades, [student.id]: { ...data.grades[student.id], [item.id]: { ...data.grades[student.id][item.id], grade: Math.min(grade, item.maxPoints ?? grade), status: 'RETURNED', isReturned: true } } },
    };
    setData(next);
    void setCachedData(cacheKey, next);
  }

  const c = theme.colors;
  const card = calm ? { backgroundColor: c.card, borderColor: 'transparent', borderRadius: 16 } : { backgroundColor: c.card, borderColor: c.border };
  const muted = { color: c.textSecondary };
  const tone = (point: number | null) => (point === null ? c.textSecondary : isPassing(point) ? c.success : c.danger);
  const kindStyle: Record<CellKind, { label: string; color: string }> = {
    graded: { label: 'Graded', color: c.success },
    toGrade: { label: 'To grade', color: c.warning },
    missing: { label: 'Missing', color: c.danger },
    open: { label: 'Not yet due', color: c.textSecondary },
  };
  const openWeb = () => {
    void openSafeUrl(`${API_BASE_URL}/${encodeURIComponent(institute)}/courses/${encodeURIComponent(courseId)}/gradebook`, message => showAlert('Unable to open Gradebook', message));
  };

  if (loading && !data) return <ActivityIndicator style={{ marginVertical: 24 }} color={c.primary} accessibilityLabel="Loading gradebook" />;
  if (!model) return <View>{error && <ErrorBanner message={error} onRetry={load} retryAccessibilityLabel="Retry loading gradebook" />}</View>;
  if (!model.students.length || !model.items.length) {
    return <View style={{ gap: 10 }}>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <EmptyState icon={ClipboardCheck} title={model.students.length ? 'No graded activities yet' : 'No enrolled students yet'}
        message={model.students.length ? 'Quizzes, assignments and exams with points will appear here.' : 'Approved students will appear here with their standing.'} />
    </View>;
  }

  const term = query.trim().toLowerCase();
  const students = model.students
    .filter(s => !term || `${s.name} ${s.studentNumber ?? ''} ${s.email}`.toLowerCase().includes(term))
    .filter(s => focus === 'atRisk' ? s.atRisk : focus === 'missing' ? s.missing > 0 : focus === 'toGrade' ? s.toGrade > 0 : true)
    .sort((a, b) => focus === 'atRisk' ? (a.standing ?? 101) - (b.standing ?? 101) : focus === 'missing' ? b.missing - a.missing : focus === 'toGrade' ? b.toGrade - a.toGrade : a.name.localeCompare(b.name));
  const activities = model.activities
    .filter(a => !term || a.title.toLowerCase().includes(term))
    .filter(a => focus === 'toGrade' ? a.toGrade > 0 : focus === 'missing' ? a.missing > 0 : true);
  const listed = view === 'grid' ? model.students : students;
  const pageCount = Math.max(1, Math.ceil(listed.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const pageStudents = listed.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const pager = listed.length > PAGE_SIZE ? (
    <Pager page={current} pageCount={pageCount} total={listed.length} onPage={setPage} />
  ) : null;
  const selectedStudent = model.students.find(s => s.id === studentId) ?? null;
  const selectedItem = model.activities.find(a => a.id === itemId) ?? null;

  const focusChips: Array<{ key: Focus; label: string; count?: number; Icon?: typeof AlertTriangle; color?: string }> = [
    { key: 'all', label: view === 'activities' ? 'All activities' : 'All students' },
    { key: 'toGrade', label: 'To grade', count: model.counts.toGrade, Icon: ClipboardCheck, color: c.warning },
    ...(view !== 'activities' ? [{ key: 'atRisk' as Focus, label: 'At risk', count: model.counts.atRisk, Icon: AlertTriangle, color: c.danger }] : []),
    { key: 'missing', label: 'Missing work', count: view === 'activities' ? model.activities.filter(a => a.missing).length : model.counts.missing, Icon: UserX, color: c.danger },
  ];
  const views: Array<{ key: GbView; label: string }> = [
    { key: 'students', label: 'Students' },
    { key: 'activities', label: 'Activities' },
    ...(canEdit ? [{ key: 'grid' as GbView, label: 'Grid' }] : []),
  ];

  return (
    <CalmContext.Provider value={calm}>
    <View style={{ gap: 10 }}>
      {error && <ErrorBanner message={error} onRetry={load} retryAccessibilityLabel="Retry loading gradebook" />}
      <SavedDataHint visible={stale && !error} label="grades" onRetry={load} />

      {calm ? <SegmentedControl accessibilityLabel="Gradebook view" value={view} onChange={next => { setView(next); setFocus('all'); }}
        options={views.map(v => ({ value: v.key, label: v.label }))} /> :
      <View accessibilityRole="tablist" style={[styles.segment, { borderColor: c.border, backgroundColor: c.cardSecondary }]}>
        {views.map(v => (
          <Pressable key={v.key} accessibilityRole="tab" accessibilityState={{ selected: view === v.key }} onPress={() => { setView(v.key); setFocus('all'); }}
            style={[styles.segmentTab, view === v.key && { backgroundColor: c.card, borderColor: c.border, borderWidth: 1 }]}>
            {v.key === 'grid' && <Table2 size={14} color={view === v.key ? c.primary : c.textSecondary} />}
            <Text style={{ fontWeight: '700', color: view === v.key ? c.primary : c.textSecondary }}>{v.label}</Text>
          </Pressable>
        ))}
      </View>}

      {view !== 'grid' && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {focusChips.map(chip => {
            const selected = focus === chip.key;
            return (
              <Pressable key={chip.key} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setFocus(chip.key)}
                style={[styles.chip, calm
                  ? { borderWidth: 0, backgroundColor: selected ? c.text : c.card }
                  : { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? `${c.primary}18` : c.card }]}>
                {chip.Icon && <chip.Icon size={14} color={calm && selected ? c.background : chip.count ? chip.color! : c.textSecondary} />}
                <Text style={{ fontSize: calm ? 14 : 13, fontWeight: '600', color: calm ? (selected ? c.background : c.text) : selected ? c.primary : c.text }}>{chip.label}</Text>
                {chip.count !== undefined && <Text style={{ fontSize: 13, fontWeight: '800', color: chip.count ? chip.color! : c.textSecondary }}>{chip.count}</Text>}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={[styles.search, card]}>
          <Search size={16} color={c.textSecondary} />
          <TextInput value={query} onChangeText={setQuery} placeholder={view === 'students' ? 'Search students' : 'Search activities'} placeholderTextColor={c.textSecondary}
            accessibilityLabel={view === 'students' ? 'Search students' : 'Search activities'} style={[styles.searchInput, { color: c.text }]} />
        </View>
      </>}

      {view === 'students' && (pageStudents.length ? pageStudents.map(s => {
        const final = s.result.finalGrade !== null;
        return (
          <Pressable key={s.id} accessibilityRole="button" onPress={() => setStudentId(s.id)}
            accessibilityLabel={`${s.name}. ${final ? 'Final grade' : 'Standing so far'} ${formatGradePoint(s.point)}, ${pct(s.standing)}. ${s.missing} missing, ${s.toGrade} to grade.`}
            style={[styles.row, card]}>
            <View style={[styles.avatar, { backgroundColor: `${c.primary}1F` }]}><Text style={{ color: c.primary, fontWeight: '800' }}>{initials(s.name)}</Text></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{s.name}</Text>
              <View style={styles.tags}>
                {s.missing > 0 && <Text style={[styles.tag, { color: c.danger, backgroundColor: `${c.danger}14` }]}>{s.missing} missing</Text>}
                {s.toGrade > 0 && <Text style={[styles.tag, { color: c.warning, backgroundColor: `${c.warning}18` }]}>{s.toGrade} to grade</Text>}
                {!s.missing && !s.toGrade && <Text style={[styles.meta, muted]} numberOfLines={1}>{s.studentNumber || s.email}</Text>}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.point, { color: tone(s.point) }]}>{formatGradePoint(s.point)}</Text>
              <Text style={[styles.meta, muted]}>{pct(s.standing)} · {final ? 'final' : 'so far'}</Text>
            </View>
            <ChevronRight size={16} color={c.textSecondary} />
          </Pressable>
        );
      }) : <Text style={[styles.empty, muted]}>No students match.</Text>)}
      {view === 'students' && pager}

      {view === 'activities' && (activities.length ? activities.map(a => {
        const share = model.students.length ? a.graded / model.students.length : 0;
        return (
          <Pressable key={a.id} accessibilityRole="button" onPress={() => setItemId(a.id)}
            accessibilityLabel={`${a.title}. ${a.graded} of ${model.students.length} graded, average ${pct(a.average)}.`}
            style={[styles.row, card, { alignItems: 'stretch' }]}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text numberOfLines={2} style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{a.title}</Text>
              <Text style={[styles.meta, muted]} numberOfLines={1}>
                {PERIOD_LABEL[a.period]} · {a.type.replace(/_/g, ' ').toLowerCase()} · {a.maxPoints} pts{shortDate(a.dueDate) ? ` · due ${shortDate(a.dueDate)}` : ''}
              </Text>
              <View style={[styles.track, { backgroundColor: c.cardSecondary }]}><View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: c.primary }]} /></View>
              <View style={styles.tags}>
                <Text style={[styles.meta, muted]}>{a.graded}/{model.students.length} graded</Text>
                {a.toGrade > 0 && <Text style={[styles.tag, { color: c.warning, backgroundColor: `${c.warning}18` }]}>{a.toGrade} to grade</Text>}
                {a.missing > 0 && <Text style={[styles.tag, { color: c.danger, backgroundColor: `${c.danger}14` }]}>{a.missing} missing</Text>}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
              <Text style={[styles.point, { color: c.text }]}>{pct(a.average)}</Text>
              <Text style={[styles.meta, muted]}>class avg</Text>
            </View>
          </Pressable>
        );
      }) : <Text style={[styles.empty, muted]}>No activities match.</Text>)}

      {view === 'grid' && canEdit && (
        <>
          <GradeGrid model={{ ...model, students: pageStudents }} onCell={(student, item) => setEditing({ student, item })} onStudent={setStudentId} />
          {pager}
        </>
      )}

      <View style={[styles.footer, { borderColor: c.border }]}>
        <Text style={[styles.meta, muted, { flex: 1 }]}>
          {canEdit ? 'Tap a submitted cell in Grid to enter a grade. Grades without a submission are entered on the web.' : 'View only. Enter grades on a tablet or in the web gradebook.'}
        </Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Open the web gradebook" onPress={openWeb} style={styles.webLink}>
          <Text style={{ color: c.primary, fontWeight: '700', fontSize: 13 }}>Web gradebook</Text>
          <ExternalLink size={14} color={c.primary} />
        </Pressable>
      </View>

      {/* Student detail */}
      <Sheet visible={!!selectedStudent} onClose={() => setStudentId(null)} title={selectedStudent?.name ?? ''} subtitle={selectedStudent?.studentNumber || selectedStudent?.email}>
        {selectedStudent && <>
          <View style={styles.periods}>
            {([['Midterm', selectedStudent.result.MIDTERM.percentage, selectedStudent.result.MIDTERM.reason], ['Finals', selectedStudent.result.FINALS.percentage, selectedStudent.result.FINALS.reason]] as const).map(([label, value, reason]) => (
              <View key={label} style={[styles.periodCard, card]}>
                <Text style={[styles.meta, muted]}>{label}</Text>
                <Text style={[styles.point, { color: tone(percentToGradePoint(value)) }]}>{formatGradePoint(percentToGradePoint(value))}</Text>
                <Text style={[styles.meta, muted]} numberOfLines={2}>{value != null ? pct(value, 1) : reason}</Text>
              </View>
            ))}
            <View style={[styles.periodCard, card, { borderColor: tone(selectedStudent.point) }]}>
              <Text style={[styles.meta, muted]}>{selectedStudent.result.finalGrade !== null ? 'Final grade' : 'So far'}</Text>
              <Text style={[styles.point, { color: tone(selectedStudent.point) }]}>{formatGradePoint(selectedStudent.point)}</Text>
              <Text style={[styles.meta, muted]}>{pct(selectedStudent.standing, 1)}</Text>
            </View>
          </View>
          {(['MIDTERM', 'FINALS', 'UNASSIGNED'] as const).map(period => {
            const rows = model.activities.filter(a => a.period === period);
            if (!rows.length) return null;
            return (
              <View key={period} style={{ gap: 6 }}>
                <Text accessibilityRole="header" style={[styles.groupTitle, muted]}>{PERIOD_LABEL[period]}</Text>
                {rows.map(a => {
                  const cl = model.cell(selectedStudent.id, a);
                  const editable = canEdit && !!cl.submissionId;
                  return (
                    <Pressable key={a.id} disabled={!editable} onPress={() => setEditing({ student: selectedStudent, item: a })}
                      accessibilityRole={editable ? 'button' : undefined}
                      accessibilityLabel={`${a.title}: ${cl.grade !== null ? `${cl.grade} of ${a.maxPoints}` : kindStyle[cl.kind].label}`}
                      style={[styles.scoreRow, card]}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text numberOfLines={2} style={{ color: c.text, fontWeight: '600' }}>{a.title}</Text>
                        <View style={[styles.track, { backgroundColor: c.cardSecondary }]}>
                          <View style={[styles.fill, { width: `${cl.grade !== null ? Math.min(100, (cl.grade / a.maxPoints!) * 100) : 0}%`, backgroundColor: tone(percentToGradePoint(cl.grade !== null ? (cl.grade / a.maxPoints!) * 100 : null)) }]} />
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', minWidth: 76 }}>
                        <Text style={{ color: c.text, fontWeight: '800' }}>{cl.grade !== null ? `${cl.grade}/${a.maxPoints}` : '—'}</Text>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: kindStyle[cl.kind].color }}>{kindStyle[cl.kind].label}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </>}
      </Sheet>

      {/* Activity detail */}
      <Sheet visible={!!selectedItem} onClose={() => setItemId(null)} title={selectedItem?.title ?? ''}
        subtitle={selectedItem ? `${PERIOD_LABEL[selectedItem.period]} · ${selectedItem.maxPoints} pts${shortDate(selectedItem.dueDate) ? ` · due ${shortDate(selectedItem.dueDate)}` : ''}` : undefined}>
        {selectedItem && <>
          <View style={styles.periods}>
            {([['Class average', pct(selectedItem.average)], ['Graded', `${selectedItem.graded}/${model.students.length}`], ['To grade', String(selectedItem.toGrade)], ['Missing', String(selectedItem.missing)]] as const).map(([label, value]) => (
              <View key={label} style={[styles.periodCard, card]}><Text style={[styles.meta, muted]}>{label}</Text><Text style={[styles.point, { color: c.text }]}>{value}</Text></View>
            ))}
          </View>
          {[...model.students].sort((a, b) => {
            const order: Record<CellKind, number> = { toGrade: 0, missing: 1, open: 2, graded: 3 };
            return order[model.cell(a.id, selectedItem).kind] - order[model.cell(b.id, selectedItem).kind] || a.name.localeCompare(b.name);
          }).map(s => {
            const cl = model.cell(s.id, selectedItem);
            const editable = canEdit && !!cl.submissionId;
            return (
              <Pressable key={s.id} disabled={!editable} onPress={() => setEditing({ student: s, item: selectedItem })}
                accessibilityRole={editable ? 'button' : undefined} style={[styles.scoreRow, card]}>
                <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontWeight: '600' }}>{s.name}</Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: kindStyle[cl.kind].color, marginRight: 10 }}>{kindStyle[cl.kind].label}</Text>
                <Text style={{ color: c.text, fontWeight: '800', minWidth: 56, textAlign: 'right' }}>{cl.grade !== null ? `${cl.grade}/${selectedItem.maxPoints}` : '—'}</Text>
              </Pressable>
            );
          })}
        </>}
      </Sheet>

      {canEdit && <GradeEditor target={editing} current={editing ? model.cell(editing.student.id, editing.item).grade : null}
        onClose={() => setEditing(null)} onSave={saveGrade} />}
    </View>
    </CalmContext.Provider>
  );
}

type Model = {
  items: Item[];
  students: Array<Student & { point: number | null; standing: number | null }>;
  cell: (sid: string, item: Item) => { grade: number | null; kind: CellKind; submissionId: string | null };
};

function Pager({ page, pageCount, total, onPage }: { page: number; pageCount: number; total: number; onPage: (page: number) => void }) {
  const { colors: c } = useTheme();
  const first = page * PAGE_SIZE + 1, last = Math.min(total, (page + 1) * PAGE_SIZE);
  const button = (label: string, target: number, disabled: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} page`} accessibilityState={{ disabled }} disabled={disabled} onPress={() => onPage(target)}
      style={[styles.pageButton, { borderColor: c.border, backgroundColor: c.card, opacity: disabled ? 0.4 : 1 }]}>
      <Text style={{ color: c.text, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.pager}>
      {button('Previous', page - 1, page === 0)}
      <View style={{ flex: 1, alignItems: 'center' }} accessibilityLiveRegion="polite">
        <Text style={{ color: c.text, fontWeight: '700' }}>Page {page + 1} of {pageCount}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 12 }}>Students {first}–{last} of {total}</Text>
      </View>
      {button('Next', page + 1, page >= pageCount - 1)}
    </View>
  );
}

function GradeGrid({ model, onCell, onStudent }: { model: Model; onCell: (student: Student, item: Item) => void; onStudent: (id: string) => void }) {
  const { colors: c } = useTheme();
  const rowH = 48, headH = 72, nameW = 180, cellW = 92;
  const fill: Record<CellKind, string> = { graded: 'transparent', toGrade: `${c.warning}22`, missing: `${c.danger}14`, open: 'transparent' };
  return (
    <View style={[styles.grid, { borderColor: c.border, backgroundColor: c.card }]}>
      <View style={{ width: nameW, borderRightWidth: 1, borderColor: c.border }}>
        <View style={[styles.gridHead, { height: headH, borderColor: c.border }]}><Text style={{ color: c.textSecondary, fontWeight: '700', fontSize: 12 }}>STUDENT</Text></View>
        {model.students.map(s => (
          <Pressable key={s.id} onPress={() => onStudent(s.id)} accessibilityRole="button" accessibilityLabel={`Open ${s.name}`}
            style={[styles.gridName, { height: rowH, borderColor: c.border }]}>
            <Text numberOfLines={1} style={{ color: c.text, fontWeight: '600', flex: 1 }}>{s.name}</Text>
            <Text style={{ color: s.point === null ? c.textSecondary : isPassing(s.point) ? c.success : c.danger, fontWeight: '800', fontSize: 12 }}>{formatGradePoint(s.point)}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={{ flexDirection: 'row' }}>
            {model.items.map(item => (
              <View key={item.id} style={[styles.gridHead, { width: cellW, height: headH, borderColor: c.border }]}>
                <Text numberOfLines={3} style={{ color: c.text, fontWeight: '700', fontSize: 11 }}>{item.title}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 10 }}>/{item.maxPoints}</Text>
              </View>
            ))}
          </View>
          {model.students.map(s => (
            <View key={s.id} style={{ flexDirection: 'row' }}>
              {model.items.map(item => {
                const cl = model.cell(s.id, item);
                const editable = !!cl.submissionId;
                return (
                  <Pressable key={item.id} disabled={!editable} onPress={() => onCell(s, item)}
                    accessibilityRole={editable ? 'button' : undefined}
                    accessibilityLabel={`${s.name}, ${item.title}: ${cl.grade ?? (cl.kind === 'toGrade' ? 'to grade' : cl.kind === 'missing' ? 'missing' : 'no submission')}`}
                    style={[styles.gridCell, { width: cellW, height: rowH, borderColor: c.border, backgroundColor: fill[cl.kind] }]}>
                    <Text style={{ color: cl.kind === 'missing' ? c.danger : c.text, fontWeight: cl.grade !== null ? '700' : '500', fontSize: 13 }}>
                      {cl.grade !== null ? cl.grade : cl.kind === 'toGrade' ? 'Grade' : cl.kind === 'missing' ? 'Missing' : '—'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function GradeEditor({ target, current, onClose, onSave }: {
  target: { student: Student; item: Item } | null; current: number | null;
  onClose: () => void; onSave: (student: Student, item: Item, grade: number, feedback: string) => Promise<void>;
}) {
  const { colors: c } = useTheme();
  const [value, setValue] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setValue(current === null ? '' : String(current)); setFeedback(''); setError(''); }, [target, current]);
  if (!target) return null;
  const max = target.item.maxPoints ?? 0;
  async function submit() {
    const grade = Number(value.replace(',', '.'));
    if (value.trim() === '' || !Number.isFinite(grade) || grade < 0 || grade > max) { setError(`Enter a score from 0 to ${max}.`); return; }
    setBusy(true); setError('');
    try { await onSave(target!.student, target!.item, grade, feedback); onClose(); }
    catch (err) { setError(friendlyError(err, 'this grade').replace('Could not load', 'Could not save')); }
    finally { setBusy(false); }
  }
  return (
    <FormModal visible onClose={onClose} title={target.student.name} subtitle={`${target.item.title} · out of ${max}`}
      actions={<Button title={busy ? 'Saving…' : 'Save and return grade'} onPress={submit} loading={busy} disabled={busy} />}>
      <Input label={`Score (0–${max})`} value={value} onChangeText={setValue} keyboardType="decimal-pad" autoFocus />
      <Input label="Private feedback (optional)" value={feedback} onChangeText={setFeedback} multiline placeholder="Sent to the student with the grade" />
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>Saving returns the grade to the student and notifies them.</Text>
      {!!error && <Text accessibilityRole="alert" style={{ color: c.danger, marginTop: 6 }}>{error}</Text>}
    </FormModal>
  );
}

function Sheet({ visible, onClose, title, subtitle, children }: { visible: boolean; onClose: () => void; title: string; subtitle?: string | null; children: React.ReactNode }) {
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const calm = React.useContext(CalmContext);
  if (calm) return (
    <FormModal visible={visible} onClose={onClose} title={title} subtitle={subtitle ?? undefined} closeAccessibilityLabel="Close" contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
      {children}
    </FormModal>
  );
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.background, paddingBottom: insets.bottom }}>
        <View style={[styles.sheetHead, { borderColor: c.border, paddingTop: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" numberOfLines={2} style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>{title}</Text>
            {!!subtitle && <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 13 }}>{subtitle}</Text>}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><X size={22} color={c.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  segmentTab: { flex: 1, flexDirection: 'row', gap: 6, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, minHeight: 36 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 12 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  tag: { fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  meta: { fontSize: 12 },
  point: { fontSize: 18, fontWeight: '800' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  empty: { textAlign: 'center', paddingVertical: 20 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingTop: 10, marginTop: 4 },
  webLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 4 },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  periodCard: { flexGrow: 1, flexBasis: '30%', minWidth: 96, borderWidth: 1, borderRadius: 12, padding: 10, gap: 2 },
  groupTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 52 },
  grid: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  gridHead: { borderBottomWidth: 1, borderRightWidth: StyleSheet.hairlineWidth, padding: 8, justifyContent: 'flex-end' },
  gridName: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  gridCell: { alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  pageButton: { minHeight: 44, minWidth: 88, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

import { SurfacePressable as Pressable } from '../components/motion/SurfacePressable';
import { IcsDashboardOverview } from '../components/institute/IcsDashboardOverview';
import { useMobilePresentation } from '../components/presentation/MobilePresentation';
import { Text } from '../components/ui/Text';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart2, BookOpen, CheckSquare, ClipboardCheck, ClipboardList, Code2, Compass, Flame, GraduationCap, MessagesSquare, Plus, Share2, Sparkles, Trophy, UserCheck, Users } from 'lucide-react-native';
import type { MobileDashboard } from '@lms/types';
import { Screen, ErrorBanner, FormModal, SkeletonBlock } from '../components/ui';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { IcsHeader } from '../components/institute/IcsHeader';
import { IcsCalendar } from '../components/institute/IcsCalendar';
import { IcsCourseCard } from '../components/institute/IcsCourseCard';
import { LoginRewardModal } from '../components/gamification/LoginRewardModal';
import { useAuthStore } from '../stores/auth-store';
import { useTheme } from '../hooks/useTheme';
import { useFloatingTabBarHeight } from '../lib/design-system';
import { getCachedData, setCachedData } from '../lib/offline-storage';
import { markUsefulContent } from '../lib/performance';
import { dashboardErrorMessage } from '../lib/dashboard-error';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { type ClassFilter, classFilterOptions, classCategory, filterClasses, groupClasses, yearLevelLabel } from '../lib/class-groups';
import type { MobileCourse } from '@lms/types';

/** Classes shown on Home before "See all". */
const HOME_CLASS_LIMIT = 4;
type ClassRow = MobileCourse | { kind: 'group'; title: string; count: number };
const isGroupRow = (row: ClassRow): row is Extract<ClassRow, { kind: 'group' }> => 'kind' in row;

export function IcsDashboardScreen({ teacher = false, coursesOnly = false }: { teacher?: boolean; coursesOnly?: boolean }) {
  const { isIcsV2 } = useMobilePresentation();
  const theme = useTheme(), router = useRouter(), client = useQueryClient();
  const user = useAuthStore(s => s.user), api = useAuthStore(s => s.api);
  const reward = useAuthStore(s => s.rewardReceipt), clearReward = useAuthStore(s => s.clearRewardReceipt);
  const { contentPaddingBottom } = useFloatingTabBarHeight();
  const queryKey = ['ics-dashboard', user?.id, user?.institute.code];
  const query = useQuery({ queryKey, queryFn: async () => {
    const data = await api.mobileDashboard.get();
    void setCachedData('ics_dashboard', data);
    markUsefulContent('home');
    return data;
  }, retry: 1, staleTime: 20000 });
  useFocusEffect(useCallback(() => { void query.refetch(); }, [api, user?.id]));
  useEffect(() => {
    let active = true;
    void getCachedData<MobileDashboard>('ics_dashboard').then(data => {
      if (active && data && !client.getQueryData(queryKey)) client.setQueryData(queryKey, data);
    });
    return () => { active = false; };
  }, [client, user?.id]);
  const data = query.data, courses = data?.courses || [];
  const [queue, setQueue] = useState<'grading' | 'requests' | null>(null);
  const [joining, setJoining] = useState(false), [code, setCode] = useState(''), [joinBusy, setJoinBusy] = useState(false), [joinError, setJoinError] = useState('');
  const [notice, setNotice] = useState(''), [orderError, setOrderError] = useState(''), [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<ClassFilter>({ program: 'ALL', year: 'ALL' });
  // ICS v2 student Home uses the same calm layout as the instructor Home.
  const v2Student = isIcsV2 && !teacher && !coursesOnly;
  const calmHome = teacher || v2Student;
  // Students: dated classwork per course, done vs. total (from the calendar and the open deadlines).
  const progressFor = (courseId: string) => {
    if (!data || teacher) return undefined;
    const total = data.calendar.events.filter(event => event.source === 'classwork' && event.courseId === courseId).length;
    const open = data.pendingAssignments.filter(event => event.courseId === courseId).length;
    return { done: Math.max(0, total - open), total };
  };
  // ICS v2: Home shows a few classes and a "See all" button; the Classes tab
  // groups every class by program and year level, with filters.
  const { programs, years } = classFilterOptions(courses);
  const grouped = isIcsV2 && coursesOnly && !editing;
  const shownCourses = grouped ? filterClasses(courses, filter) : courses;
  const groups = grouped ? groupClasses(shownCourses) : [];
  const showGroupTitles = groups.length > 1 || (groups.length === 1 && groups[0].title !== 'Other classes');
  const limitHome = isIcsV2 && !coursesOnly;
  const rows: ClassRow[] = grouped
    ? groups.flatMap(group => showGroupTitles ? [{ kind: 'group' as const, title: group.title, count: group.data.length }, ...group.data] : group.data)
    : limitHome ? courses.slice(0, HOME_CLASS_LIMIT) : courses;
  const hiddenCount = limitHome ? Math.max(0, courses.length - HOME_CLASS_LIMIT) : 0;
  const allClassesPath = teacher ? '/teacher/(tabs)/courses' : '/student/(tabs)/courses';
  const accent = theme.isDark ? '#FFAE79' : '#B84400';
  const ink = { color: theme.colors.text }, muted = { color: theme.colors.textSecondary };
  const surface = { backgroundColor: theme.colors.card, borderColor: theme.colors.border };
  const pendingWork = courses.reduce((sum, course) => sum + course.pendingWorkCount, 0);
  const requests = courses.reduce((sum, course) => sum + course.pendingCount, 0);
  const students = courses.reduce((sum, course) => sum + (course.enrolledCount || 0), 0);
  function navigate(path: string) { router.push(path as never); }
  async function move(index: number, direction: number) {
    if (!data || savingRef.current || index + direction < 0 || index + direction >= courses.length) return;
    savingRef.current = true; setSaving(true); setOrderError('');
    const ordered = [...courses];
    [ordered[index], ordered[index + direction]] = [ordered[index + direction], ordered[index]];
    client.setQueryData(queryKey, { ...data, courses: ordered });
    try {
      await api.mobileDashboard.reorder(ordered.map(course => course.id));
      void setCachedData('ics_dashboard', { ...data, courses: ordered });
    } catch { client.setQueryData(queryKey, data); setOrderError('Course order could not save. Your previous order has been restored.'); }
    finally { savingRef.current = false; setSaving(false); }
  }
  async function join() {
    if (!code.trim() || joinBusy) return;
    setJoinBusy(true); setJoinError('');
    try {
      await api.courses.joinWithCode(code.trim()); setJoining(false); setCode('');
      setNotice('Your class request was sent. Approved classes will appear here.');
      await query.refetch();
    } catch (error) { setJoinError(error instanceof Error ? error.message : 'Unable to join this class. Check the code and try again.'); }
    finally { setJoinBusy(false); }
  }
  const ohmwardAction = { label: 'Ohmward', description: 'Circuits & electronics', icon: Compass, press: () => navigate(`/${teacher ? 'teacher' : 'student'}/ohmward`), badge: 0 };
  const actions = teacher ? [
    ohmwardAction,
    { label: 'Add Class', description: 'Provision course', icon: Plus, press: () => navigate('/teacher/tools?tool=create-class'), badge: 0 },
    { label: 'To Grade', description: 'Pending submissions', icon: GraduationCap, press: () => setQueue('grading'), badge: pendingWork },
    { label: 'Requests', description: 'Jump to enrollment queue', icon: UserCheck, press: () => setQueue('requests'), badge: requests },
    { label: 'Analytics', description: 'At-risk telemetry', icon: BarChart2, press: () => navigate('/teacher/(tabs)/analytics'), badge: 0 },
    { label: 'Broadcast', description: 'Send notice', icon: Share2, press: () => navigate('/teacher/(tabs)/alerts'), badge: 0 },
    { label: 'CodeLab Hub', description: 'Lab workspace', icon: Compass, press: () => navigate('/teacher/codelab'), badge: 0 },
  ] : [
    { label: 'Join Class', description: 'Enter code', icon: Plus, press: () => { setJoinError(''); setJoining(true); }, badge: 0 },
    { label: 'Assignments', description: data?.overdue ? 'Overdue work' : 'Upcoming work', icon: ClipboardList, press: () => navigate('/student/assignments'), badge: data?.overdue || 0 },
    { label: 'Flashcards', description: 'Study decks', icon: Flame, press: () => navigate('/student/flashcards'), badge: 0 },
    ...(isIcsV2 ? [] : [{ label: 'Study tasks', description: 'Your task list', icon: CheckSquare, press: () => navigate('/student/tasks'), badge: 0 }]),
    { label: 'CodeLab', description: 'Interactive labs', icon: Code2, press: () => navigate('/student/codelab'), badge: 0 },
    ...(isIcsV2 ? [] : [{ label: 'Leaderboards', description: 'Top rankings', icon: Trophy, press: () => navigate('/student/leaderboard'), badge: 0 }]),
  ];
  // ICS v2 teacher shortcuts: only the five the faculty use most.
  const teacherShortcuts = isIcsV2 ? [
    actions.find(item => item.label === 'Add Class')!,
    { label: 'Knowledge Exchange', description: 'Ask and share', icon: MessagesSquare, press: () => navigate('/teacher/knowledge-exchange'), badge: 0 },
    ohmwardAction,
    { label: 'CodeLab', description: 'Lab workspace', icon: Code2, press: () => navigate('/teacher/codelab'), badge: 0 },
    actions.find(item => item.label === 'Broadcast')!,
  ] : actions;
  const joinClass = () => { setJoinError(''); setJoining(true); };
  const hour = new Date().getHours();
  const studentOverview = <>
    <View style={[styles.welcome, surface]}>
      <View style={[styles.portal, { backgroundColor: theme.colors.cardSecondary, borderColor: theme.colors.border }]}>
        <Sparkles size={13} color={theme.colors.textSecondary} />
        <Text style={[styles.portalText, muted]}>INSTITUTE OF COMPUTING STUDIES · PORTAL</Text>
      </View>
      <Text accessibilityRole="header" style={[styles.greeting, ink]}>Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, {user?.name?.split(' ')[0] || 'Student'}.</Text>
      <Text style={[styles.copy, muted]}>{data ? `You have ${courses.length} active courses, ${data.overdue} overdue and ${data.dueSoon} due in the next 7 days.` : 'Loading your courses and upcoming work…'}</Text>
    </View>
    <View style={styles.actionGrid}>{actions.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} accessibilityHint={item.description} onPress={item.press} style={[styles.action, surface]}>
      <View style={[styles.actionIcon, { backgroundColor: theme.isDark ? '#382419' : '#FFF4ED' }]}><item.icon size={17} strokeWidth={1.7} color={accent} /></View>
      {item.badge > 0 && <View style={[styles.actionBadge, { backgroundColor: theme.colors.dangerBg }]}><Text style={{ fontSize: 12, color: theme.colors.danger }}>{item.badge}</Text></View>}
      <Text style={[styles.actionLabel, ink]}>{item.label}</Text><Text style={[styles.actionDescription, muted]}>{item.description}</Text>
    </Pressable>)}</View>
  </>;
  const notices = <>
      {query.isError && <ErrorBanner message={dashboardErrorMessage(query.error, !!data)} onRetry={() => { void query.refetch(); }} />}
      {!!notice && <Pressable accessibilityRole="button" accessibilityLabel="Dismiss class request confirmation" onPress={() => setNotice('')} style={[styles.notice, { backgroundColor: theme.colors.successBg }]}><Text accessibilityLiveRegion="polite" style={{ color: theme.colors.success }}>{notice}</Text></Pressable>}
  </>;
  return <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <IcsHeader teacher={teacher} title={coursesOnly ? teacher ? 'Classes' : 'Courses' : undefined} />
    {teacher && coursesOnly && <Button title="Attendance helper assignments" variant="outline" onPress={() => router.push('/teacher/attendance')} style={{ marginHorizontal: 16, marginVertical: 8 }} />}
    {(isIcsV2 || !teacher) ? <FlatList
      testID={isIcsV2 ? "ics-dashboard-v2" : undefined} data={rows} keyExtractor={row => isGroupRow(row) ? `group:${row.title}` : row.id}
      contentContainerStyle={{ paddingHorizontal: coursesOnly || calmHome ? 20 : 14, paddingTop: 14, paddingBottom: contentPaddingBottom, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      initialNumToRender={4} maxToRenderPerBatch={6} windowSize={5}
      keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }} tintColor={theme.colors.primary} />}
      ListHeaderComponent={<>
        {notices}
        {!coursesOnly && (calmHome ? <IcsDashboardOverview teacher={teacher} data={data} onQueue={setQueue} /> : studentOverview)}
        <View style={styles.courseHeading}>
          {!calmHome && !coursesOnly && <View style={[styles.headingIcon, { backgroundColor: theme.isDark ? '#382419' : '#FFF4ED' }]}><GraduationCap size={20} color={accent} /></View>}
          <View style={{ flex: 1 }}><Text accessibilityRole="header" style={[styles.sectionTitle, ink]}>{calmHome ? 'My Classes' : coursesOnly ? 'My Courses' : 'My Enrolled Classes'}</Text><Text style={[styles.copy, muted]}>{teacher ? 'Your assigned classes, in one place.' : v2Student ? 'Your enrolled classes, in one place.' : coursesOnly ? 'Pick up where you left off.' : 'Courses you are currently participating in'}</Text></View>
          {(calmHome || coursesOnly) && <Text style={[styles.count, { color: accent, backgroundColor: theme.isDark ? '#382419' : '#FFF0E5' }]}>{data ? courses.length : '—'}</Text>}
        </View>
        {!calmHome && !coursesOnly && <View style={styles.courseActions}>
          <Text style={[styles.count, { color: accent, backgroundColor: theme.isDark ? '#382419' : '#FFF0E5' }]}>{data ? `${courses.length} ${courses.length === 1 ? 'Class' : 'Classes'}` : '—'}</Text>
          <Button title="Join Class" icon={Plus} onPress={joinClass} textColor={theme.isDark ? '#0F172A' : '#FFFFFF'} style={{ borderRadius: 12, backgroundColor: theme.isDark ? '#F5C400' : '#0F1724', borderWidth: 0, minHeight: 44 }} textStyle={{ fontSize: 13 }} />
        </View>}
        {grouped && (programs.length > 1 || years.length > 1) && <View style={styles.filters}>
          {programs.length > 1 && <SegmentedControl accessibilityLabel="Program" value={filter.program}
            onChange={program => setFilter(current => ({ ...current, program }))}
            options={[{ value: 'ALL', label: 'All' }, ...programs.map(code => ({ value: code, label: code }))]} />}
          {years.length > 1 && <SegmentedControl accessibilityLabel="Year level" value={String(filter.year)}
            onChange={year => setFilter(current => ({ ...current, year: year === 'ALL' ? 'ALL' : Number(year) }))}
            options={[{ value: 'ALL', label: 'All years' }, ...years.map(year => ({ value: String(year), label: yearLevelLabel(year).replace(' year', '') }))]} />}
        </View>}
        {courses.length > 1 && isIcsV2 && coursesOnly && <View style={styles.editRow}>
          {editing && <Text accessibilityLiveRegion="polite" style={[styles.reorderHint, muted, { flex: 1, marginBottom: 0 }]}>{saving ? 'Saving course order…' : 'Use the arrows to reorder.'}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={editing ? 'Done reordering' : 'Edit course order'} onPress={() => setEditing(value => !value)} style={styles.editButton}>
            <Text style={{ color: accent, fontSize: 14, fontWeight: '600' }}>{editing ? 'Done' : 'Edit order'}</Text>
          </Pressable>
        </View>}
        {courses.length > 1 && !isIcsV2 && <Text accessibilityLiveRegion="polite" style={[styles.reorderHint, muted]}>{saving ? 'Saving course order…' : coursesOnly || teacher ? 'Arrange your courses with the arrow buttons.' : 'Use the arrow buttons to reorder · changes are saved automatically'}</Text>}
        {!!orderError && <ErrorBanner message={orderError} onDismiss={() => setOrderError('')} />}
      </>}
      renderItem={({ item }) => isGroupRow(item)
        ? <Text accessibilityRole="header" style={[styles.groupTitle, ink]}>{item.title}<Text style={muted}>{`  ${item.count}`}</Text></Text>
        : <IcsCourseCard course={item} teacher={teacher} index={courses.indexOf(item)} count={courses.length} saving={saving} editing={editing} category={isIcsV2 && !(grouped && showGroupTitles) ? classCategory(item) : undefined} progress={progressFor(item.id)} onMove={(from, direction) => { void move(from, direction); }} />}
      ListEmptyComponent={courses.length > 0 ? <View style={[styles.empty, surface]}><Text style={[styles.sectionTitle, ink]}>No matching classes</Text><Text style={[styles.copy, muted]}>No class has this program and year level.</Text><Button title="Show all classes" variant="ghost" onPress={() => setFilter({ program: 'ALL', year: 'ALL' })} /></View> : query.isPending ? <View style={{ gap: 16 }}><SkeletonBlock height={160} width="100%" /><SkeletonBlock height={160} width="100%" /></View> : !query.isError ? <View style={[styles.empty, surface]}><BookOpen size={30} color={accent} /><Text style={[styles.sectionTitle, ink]}>{teacher ? 'No classes assigned yet' : 'Your courses will appear here'}</Text><Text style={[styles.copy, muted]}>{teacher ? 'Create a class to start managing coursework.' : 'Join a class using the code from your instructor.'}</Text><Button title={teacher ? 'Add Class' : 'Join Class'} onPress={teacher ? () => navigate('/teacher/tools?tool=create-class') : joinClass} /></View> : undefined}
      ListFooterComponent={!coursesOnly ? <View>
        {hiddenCount > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`See all ${courses.length} ${teacher ? 'classes' : 'courses'}`} onPress={() => navigate(allClassesPath)} style={[styles.seeAll, { backgroundColor: theme.colors.card }]}>
          <Text style={{ color: accent, fontSize: 16, fontWeight: '600' }}>{teacher ? 'See all classes' : 'See all courses'}</Text>
          <Text style={[styles.copy, muted]}>{`${courses.length}`}</Text>
        </Pressable>}
        {calmHome && <Text accessibilityRole="header" style={[styles.sectionTitle, ink, { marginTop: 16, marginBottom: 16 }]}>{teacher ? 'Teaching shortcuts' : 'Shortcuts'}</Text>}
        {calmHome && <View style={styles.actionGrid}>{(teacher ? teacherShortcuts : actions).map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} accessibilityHint={item.description} onPress={item.press} style={[styles.action, { backgroundColor: theme.colors.card, borderRadius: 20, borderWidth: 0, minHeight: 100 }]}>
          <item.icon size={21} strokeWidth={1.7} color={accent} aria-hidden />
          <Text style={[styles.actionLabel, ink, { marginTop: 10 }]}>{item.label}</Text>
          <Text style={[styles.copy, muted]}>{item.description}{item.badge > 0 ? ` · ${item.badge}` : ''}</Text>
        </Pressable>)}</View>}
        {data && <IcsCalendar calendar={data.calendar} teacher={teacher} />}
      </View> : undefined}
    /> : <>
    <Screen scroll contentContainerStyle={[styles.content, { paddingBottom: contentPaddingBottom }]} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }} tintColor={theme.colors.primary} />}>
      {query.isError && <ErrorBanner message={dashboardErrorMessage(query.error, !!data)} onRetry={() => { void query.refetch(); }} />}
      {!!notice && <Pressable accessibilityRole="button" accessibilityLabel="Dismiss class request confirmation" onPress={() => setNotice('')} style={[styles.notice, { backgroundColor: theme.colors.successBg }]}><Text accessibilityLiveRegion="polite" style={{ color: theme.colors.success }}>{notice}</Text></Pressable>}
      {!coursesOnly && <>
        <View style={[styles.welcome, surface]}>
          <View style={[styles.portal, { backgroundColor: theme.colors.cardSecondary, borderColor: theme.colors.border }]}><Sparkles size={14} color={theme.colors.textSecondary} /><Text style={[styles.portalText, muted]}>INSTITUTE OF COMPUTING STUDIES · {teacher ? 'FACULTY PORTAL' : 'PORTAL'}</Text></View>
          <Text accessibilityRole="header" style={[styles.greeting, ink]}>{teacher ? `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, Professor.` : `A fresh day, a fresh idea, ${user?.name?.split(' ')[0] || 'Student'}.`}</Text>
          <Text style={[styles.copy, muted]}>{teacher ? 'Manage your assigned classes, classwork, submissions, and student enrollment requests.' : data ? `You have ${courses.length} active courses, ${data.overdue} overdue and ${data.dueSoon} due in the next 7 days.` : 'Loading your courses and upcoming work…'}</Text>
          {teacher && <View style={styles.stats}>{[
            { icon: BookOpen, label: `${data ? courses.length : '—'} Classes`, press: () => navigate('/teacher/(tabs)/courses') },
            { icon: Users, label: `${data ? students : '—'} Students`, press: () => navigate('/teacher/(tabs)/analytics') },
            { icon: UserCheck, label: `${data ? requests : '—'} Requests`, press: () => setQueue('requests') },
            { icon: ClipboardCheck, label: `${data ? pendingWork : '—'} to Grade`, press: () => setQueue('grading') },
          ].map(item => <Pressable key={item.label} accessibilityRole="button" onPress={item.press} style={[styles.stat, { backgroundColor: theme.isDark ? '#382419' : '#FFF4ED', borderColor: theme.isDark ? '#724426' : '#FED7AA' }]}><item.icon size={14} color={accent} /><Text style={{ color: accent, fontSize: 13 }}>{item.label}</Text></Pressable>)}</View>}
        </View>
        {teacher && <Text style={[styles.sectionLabel, muted]}>INSTRUCTION CONTROLS</Text>}
        <View style={styles.actionGrid}>{actions.map((item, index) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.press} style={({ pressed }) => [styles.action, surface, pressed && { backgroundColor: theme.colors.cardSecondary }]}>
          <View style={[styles.actionIcon, { backgroundColor: theme.isDark ? '#382419' : teacher ? ['#FFF4ED', '#EFF6FF', '#FFF7ED', '#F5F3FF', '#FFF1F2', '#ECFEFF'][index] : '#FFF4ED' }]}><item.icon size={17} strokeWidth={1.7} color={accent} /></View>
          {item.badge > 0 && <View style={[styles.actionBadge, { backgroundColor: teacher ? theme.colors.warningBg : theme.isDark ? '#4A2030' : '#FFE4E6' }]}><Text style={{ fontSize: 12, color: teacher ? theme.colors.warning : theme.isDark ? '#FDA4AF' : '#BE123C' }}>{item.badge}{teacher && item.label === 'To Grade' ? ' Due' : ''}</Text></View>}
          <Text style={[styles.actionLabel, ink]}>{item.label}</Text><Text style={[styles.actionDescription, muted]}>{item.description}</Text>
        </Pressable>)}</View>
        {data ? <IcsCalendar calendar={data.calendar} teacher={teacher} /> : query.isPending ? <SkeletonBlock height={360} width="100%" style={{ marginBottom: 24 }} /> : null}
      </>}
      <View style={styles.courseHeading}>
        <View style={[styles.headingIcon, { backgroundColor: theme.isDark ? '#382419' : '#FFF4ED' }]}><GraduationCap size={21} color={accent} /></View>
        <View style={{ flex: 1 }}><Text accessibilityRole="header" style={[styles.sectionTitle, ink]}>{teacher ? 'My Classes' : 'My Courses'}</Text><Text style={[styles.copy, muted]}>{teacher ? 'Classes assigned for your instruction' : 'Continue learning in your enrolled courses'}</Text></View>
        {data && <Text style={[styles.count, { color: accent, backgroundColor: theme.isDark ? '#382419' : '#FFF4ED' }]}>{courses.length} {teacher ? 'Classes' : 'Courses'}</Text>}
      </View>
      {courses.length > 1 && <Text style={[styles.reorderHint, muted]}>{saving ? 'Saving course order…' : 'Use the arrow buttons to reorder · changes are saved automatically'}</Text>}
      {!!orderError && <ErrorBanner message={orderError} onDismiss={() => setOrderError('')} />}
      {query.isPending ? <View style={{ gap: 16 }}><SkeletonBlock height={240} width="100%" /><SkeletonBlock height={240} width="100%" /></View> : !courses.length && !query.isError ? <View style={[styles.empty, surface]}><BookOpen size={30} color={theme.colors.textSecondary} /><Text style={[styles.sectionTitle, ink]}>{teacher ? 'No classes assigned yet' : 'Your courses will appear here'}</Text><Text style={[styles.copy, muted]}>{teacher ? 'Create a class to start managing coursework.' : 'Join a class using the code from your instructor.'}</Text><Button title={teacher ? 'Add Class' : 'Join Class'} onPress={teacher ? () => navigate('/teacher/tools?tool=create-class') : joinClass} /></View> : courses.map((course, index) => <IcsCourseCard key={course.id} course={course} teacher={teacher} index={index} count={courses.length} saving={saving} onMove={(from, direction) => { void move(from, direction); }} />)}
    </Screen>
    </>}
    <FormModal visible={!!queue} onClose={() => setQueue(null)} title={queue === 'grading' ? 'To Grade' : 'Enrollment requests'}>
      {!data && (query.isPending ? <ActivityIndicator accessibilityLabel="Loading classes" color={theme.colors.primary} /> : <ErrorBanner message="Your classes could not load. Please retry." onRetry={() => { void query.refetch(); }} />)}
      {courses.filter(course => queue === 'grading' ? course.pendingWorkCount > 0 : course.pendingCount > 0).map(course => <Pressable key={course.id} accessibilityRole="button" accessibilityLabel={`Open ${queue === 'grading' ? 'classwork' : 'enrollment requests'} for ${course.title}`} onPress={() => { const tab = queue === 'grading' ? 'CLASSWORK' : 'PEOPLE'; setQueue(null); navigate(`/teacher/courses/${course.id}?initialTab=${tab}`); }} style={[styles.queueItem, { borderColor: theme.colors.border }]}><Text style={[styles.actionLabel, ink]}>{course.title}</Text><Text style={[styles.copy, muted]}>{queue === 'grading' ? `${course.pendingWorkCount} submissions to grade` : `${course.pendingCount} enrollment requests`}</Text></Pressable>)}
      {data && (queue === 'grading' ? pendingWork : requests) === 0 && <Text style={[styles.copy, muted]}>{queue === 'grading' ? 'All caught up. There are no submissions waiting for a grade.' : 'No enrollment requests are waiting for your review.'}</Text>}
    </FormModal>
    <FormModal visible={joining} onClose={() => { if (!joinBusy) setJoining(false); }} title="Join Class" subtitle="Enter the class code shared by your instructor." actions={<Button title="Join Class" onPress={() => { void join(); }} loading={joinBusy} disabled={joinBusy || !code.trim()} />}>
      <Input label="Class code" value={code} onChangeText={setCode} editable={!joinBusy} autoCapitalize="characters" autoCorrect={false} maxLength={32} error={joinError} />
    </FormModal>
    {!teacher && <LoginRewardModal visible={!!reward?.rewarded} streak={reward?.streak || 0} expEarned={reward?.expEarned || 0} onClaim={clearReward} />}
  </View>;
}

const styles = StyleSheet.create({
  content: { padding: 14 },
  welcome: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 20 },
  portal: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 4, borderWidth: 1, borderRadius: 20, alignSelf: 'flex-start' },
  portalText: { fontSize: 11, lineHeight: 17, fontWeight: '700', letterSpacing: 0.4, flexShrink: 1 },
  greeting: { fontSize: 19, lineHeight: 25, fontWeight: '700', marginTop: 8, marginBottom: 6, letterSpacing: -0.4 },
  copy: { fontSize: 13, lineHeight: 19 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, paddingHorizontal: 12, minHeight: 36, borderRadius: 20 },
  sectionLabel: { fontSize: 13, fontWeight: '600', letterSpacing: 0.7, marginTop: 8, marginBottom: 14 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 22 },
  action: { width: '48%', flexGrow: 1, flexBasis: '46%', minHeight: 94, padding: 10, borderRadius: 14, borderWidth: 1, alignItems: 'flex-start' },
  actionIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  actionLabel: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
  actionDescription: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  actionBadge: { position: 'absolute', top: 12, right: 12, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 10 },
  courseActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  courseHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  headingIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700' },
  count: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, fontSize: 12 },
  filters: { gap: 8, marginBottom: 12 },
  groupTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700', marginTop: 10, marginBottom: 10 },
  seeAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, borderRadius: 16, paddingHorizontal: 16, marginTop: 2, marginBottom: 8 },
  editRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginBottom: 8 },
  editButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 },
  reorderHint: { fontSize: 13, lineHeight: 19, marginBottom: 14 },
  empty: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  queueItem: { paddingVertical: 16, borderBottomWidth: 1, gap: 6 },
  notice: { borderRadius: 12, padding: 16, marginBottom: 16 },
});

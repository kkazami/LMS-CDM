import { Text } from '../../../src/components/ui/Text';
import React, { useEffect, useState } from 'react';
import { FlatList, SectionList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDays, ChevronRight } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import type { LmsCalendarEvent } from '@lms/types';
import { Screen, AppHeader, ErrorBanner, SkeletonBlock } from '../../../src/components/ui';
import { Button } from '../../../src/components/common/Button';
import { useAuthStore } from '../../../src/stores/auth-store';
import { useTheme } from '../../../src/hooks/useTheme';
import { getCachedData, setCachedData } from '../../../src/lib/offline-storage';
import { studentNotificationRoute } from '../../../src/lib/student-navigation';
import { addDays, classOccurrences, schoolDateKey, schoolTime } from '../../../src/lib/ics-calendar';
import { useMobilePresentation } from '../../../src/components/presentation/MobilePresentation';
import { isIcsUser } from '../../../src/lib/ite-eligibility';
import { SegmentedControl } from '../../../src/components/ui/SegmentedControl';
import { EmptyState } from '../../../src/components/common/EmptyState';
import { icsInk } from '../../../src/lib/ics-design';

/** "Today", "Tomorrow" or "Mon, Dec 7" for a school-time day key. */
function dayLabel(key: string) {
  const today = schoolDateKey(new Date());
  if (key === today) return 'Today';
  if (key === addDays(today, 1)) return 'Tomorrow';
  if (key === addDays(today, -1)) return 'Yesterday';
  const date = new Date(`${key}T12:00:00Z`);
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export default function StudentAgenda() {
  const api = useAuthStore(s => s.api), user = useAuthStore(s => s.user), theme = useTheme(), router = useRouter();
  const insets = useSafeAreaInsets();
  const [events, setEvents] = useState<LmsCalendarEvent[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [showPast, setShowPast] = useState(false);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  async function load() {
    setError('');
    try {
      const saved = await getCachedData<LmsCalendarEvent[]>('student_agenda');
      if (saved) { setEvents(saved); setLoading(false); }
      const response = await api.workspace.getAgenda();
      const days = Array.from({ length: 60 }, (_, index) => addDays(schoolDateKey(new Date()), index));
      const events = [...response.events, ...classOccurrences(response.schedules, days)];
      setEvents(events); await setCachedData('student_agenda', events);
    } catch { setError('Could not refresh your agenda. Saved dates may have changed; check your course when connected.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  const { isIcsV2 } = useMobilePresentation();
  const open = (item: LmsCalendarEvent) => {
    const target = studentNotificationRoute(item.deepLink, user?.institute.code ?? 'ics');
    if (target) router.push(target as any);
  };
  if (isIcsV2 && isIcsUser(user)) {
    const visible = events.filter(event => showPast || Date.parse(event.eventDate) >= today.getTime()).sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate));
    const sections: { title: string; data: LmsCalendarEvent[] }[] = [];
    for (const event of visible) {
      const title = dayLabel(schoolDateKey(event.eventDate));
      const last = sections[sections.length - 1];
      if (last?.title === title) last.data.push(event); else sections.push({ title, data: [event] });
    }
    const accent = icsInk(theme.isDark);
    // Pushed page with no tab bar: the list runs to the screen edge, clear of the home indicator.
    return <Screen scrollable={false}><AppHeader showBack title="Agenda" />
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 }}>
        <SegmentedControl accessibilityLabel="Which events" value={showPast ? 'ALL' : 'UPCOMING'} onChange={value => setShowPast(value === 'ALL')}
          options={[{ value: 'UPCOMING', label: 'Upcoming' }, { value: 'ALL', label: 'Include past' }]} />
      </View>
      {!!error && <ErrorBanner message={error} onRetry={load} />}
      {loading && !events.length ? <View style={{ padding: 16, gap: 12 }}><SkeletonBlock height={72} width="100%" /><SkeletonBlock height={72} width="100%" /></View> : <SectionList
        sections={sections} keyExtractor={item => item.id} stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }} onRefresh={load} refreshing={loading}
        ListEmptyComponent={<EmptyState icon={CalendarDays} title="Nothing scheduled" message="Classes, deadlines and campus events will show up here." />}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={[agenda.day, { color: theme.colors.text }]}>{section.title}</Text>}
        renderItem={({ item }) => {
          const isClass = item.source === 'class';
          const name = isClass ? item.courseTitle || item.description || 'Class' : item.title;
          const meta = [isClass ? 'Class' : item.courseTitle || 'Campus', item.room ? (item.room.trim().toLowerCase().startsWith('room') ? item.room : `Room ${item.room}`) : null].filter(Boolean).join(' · ');
          return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${name}, ${dayLabel(schoolDateKey(item.eventDate))} at ${schoolTime(item.eventDate)}`}
            onPress={() => open(item)} activeOpacity={0.7} style={[agenda.row, { backgroundColor: theme.colors.card }]}>
            <View style={agenda.time}>
              <Text style={[agenda.start, { color: accent }]}>{schoolTime(item.eventDate)}</Text>
              {!!item.endDate && <Text style={[agenda.end, { color: theme.colors.textSecondary }]}>{schoolTime(item.endDate)}</Text>}
            </View>
            <View style={[agenda.rule, { backgroundColor: theme.colors.border }]} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={2} style={[agenda.title, { color: theme.colors.text }]}>{name}</Text>
              {!!meta && <Text numberOfLines={1} style={[agenda.meta, { color: theme.colors.textSecondary }]}>{meta}</Text>}
            </View>
            <ChevronRight size={18} color={theme.colors.textMuted} />
          </TouchableOpacity>;
        }}
      />}
    </Screen>;
  }
  return <Screen withBottomInset><AppHeader showBack title="Agenda" subtitle="Coursework and campus events" />
    <Button title={showPast ? 'Show upcoming events' : 'Include past events'} variant="ghost" onPress={() => setShowPast(!showPast)} />
    {!!error && <ErrorBanner message={error} onRetry={load} />}
    {loading ? <View style={{ padding: 20, gap: 16 }}><SkeletonBlock height={96} width="100%" /><SkeletonBlock height={96} width="100%" /></View> : <FlatList
      data={events.filter(event => showPast || Date.parse(event.eventDate) >= today.getTime()).sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate))} keyExtractor={item => item.id}
      contentContainerStyle={{ padding: 20, gap: 12 }} onRefresh={load} refreshing={loading}
      ListEmptyComponent={<Text style={{ color: theme.colors.textSecondary, fontSize: 16, lineHeight: 24 }}>No events loaded. Pull to refresh when connected.</Text>}
      renderItem={({ item }) => <TouchableOpacity accessibilityRole="button" style={{ padding: 16, minHeight: 72, borderRadius: 12, backgroundColor: theme.colors.card }} onPress={() => {
        const target = studentNotificationRoute(item.deepLink, user?.institute.code ?? 'ics');
        if (target) router.push(target as any);
      }}><Text style={{ color: theme.colors.text, fontSize: 16, lineHeight: 24, fontWeight: '600' }}>{item.title}</Text><Text style={{ color: theme.colors.textSecondary, fontSize: 14, lineHeight: 21 }}>{new Date(item.eventDate).toLocaleString()} · {item.courseTitle || 'Campus'}</Text></TouchableOpacity>}
    />}
  </Screen>;
}

const agenda = StyleSheet.create({
  day: { fontSize: 18, lineHeight: 26, fontWeight: '700', marginTop: 20, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 10, minHeight: 64 },
  time: { width: 64 },
  start: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  end: { fontSize: 12, lineHeight: 17 },
  rule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  meta: { fontSize: 13, lineHeight: 18 },
});

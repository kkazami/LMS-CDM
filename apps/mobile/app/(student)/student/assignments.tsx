import { Text } from '../../../src/components/ui/Text';
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react-native';
import { Screen, AppHeader, ErrorBanner, SkeletonBlock, SavedDataHint } from '../../../src/components/ui';
import { fetchWithCache, friendlyError } from '../../../src/lib/cached-load';
import type { CourseClassworkResponse } from '@lms/types';
import { useAuthStore } from '../../../src/stores/auth-store';
import { useTheme } from '../../../src/hooks/useTheme';
import { studentNotificationRoute } from '../../../src/lib/student-navigation';
import { schoolDateKey, schoolShortDateTime, schoolTime } from '../../../src/lib/ics-calendar';
import { useMobilePresentation } from '../../../src/components/presentation/MobilePresentation';
import { SegmentedControl } from '../../../src/components/ui/SegmentedControl';

export default function AssignmentsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const user = useAuthStore(s => s.user);
  const api = useAuthStore(s => s.api);
  const [filter, setFilter] = useState('All');

  const institute = (user?.institute?.code || 'ics').toLowerCase();
  const isIcs = institute === 'ics';
  const calm = useMobilePresentation().isIcsV2 && isIcs;

  const query = useQuery({
    queryKey: ['assignments-screen', user?.id, institute],
    staleTime: 20000,
    queryFn: async () => {
      if (isIcs) {
        return api.mobileDashboard.get();
      }
      // For IBE / ITE, build the list from real classwork across enrolled courses.
      const coursesResult = await fetchWithCache(`student_courses_${institute}`, async () => (await api.courses.list(institute)).courses ?? []);
      const courses = coursesResult.data;
      const classworkResults = await Promise.allSettled(courses.map(course =>
        fetchWithCache(`student_course_${course.id}_classwork`, () => api.courses.getClasswork(course.id)).then(result => ({ course, ...result }))));
      const loaded = classworkResults.filter((r): r is PromiseFulfilledResult<{ course: typeof courses[number]; data: CourseClassworkResponse; stale: boolean; error: unknown }> => r.status === 'fulfilled').map(r => r.value);
      const failedCourses = classworkResults.length - loaded.length;
      const stale = coursesResult.stale || loaded.some(entry => entry.stale);
      if (courses.length > 0 && loaded.length === 0) throw (classworkResults.find(r => r.status === 'rejected') as PromiseRejectedResult).reason;

      const done = new Set(['SUBMITTED', 'GRADED', 'RETURNED']);
      const pendingAssignments = loaded.flatMap(({ course, data }) => {
        const items = data.items ?? data.categories?.flatMap(category => category.items) ?? [];
        return items
          .filter(item => item.type !== 'MATERIAL' && !!item.dueDate && !done.has(item.submission?.status ?? '') && !item.submission?.isReturned)
          .map(item => ({
            id: `${course.id}:${item.id}`,
            title: item.title,
            description: item.description,
            eventDate: item.dueDate!,
            eventType: 'assignment' as const,
            courseId: course.id,
            courseTitle: course.title,
            courseCode: course.code || '',
            deepLink: '',
            mobileRoute: `/student/courses/${course.id}/assignment/${item.id}`,
            source: 'classwork' as const,
            maxPoints: item.maxPoints ?? null,
            professorName: '',
            creatorId: '',
            instituteId: user?.instituteId || '',
            createdAt: item.dueDate!,
            updatedAt: item.dueDate!,
          }));
      });

      const now = Date.now();
      const nextWeek = now + 7 * 86400000;

      return {
        courses: [],
        calendar: { events: [], schedules: [] },
        pendingAssignments,
        overdue: pendingAssignments.filter(event => Date.parse(event.eventDate) < now).length,
        dueSoon: pendingAssignments.filter(event => Date.parse(event.eventDate) >= now && Date.parse(event.eventDate) <= nextWeek).length,
        stale,
        failedCourses,
      };
    },
  });

  const meta = query.data && 'failedCourses' in query.data ? query.data as { stale?: boolean; failedCourses?: number } : null;
  const items = (query.data?.pendingAssignments || [])
    .filter(event => filter === 'All' || (filter === 'Overdue' ? Date.parse(event.eventDate) < Date.now() : Date.parse(event.eventDate) >= Date.now()))
    .sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate));

  const handleItemPress = (item: any) => {
    if (isIcs && item.deepLink) {
      const target = studentNotificationRoute(item.deepLink, 'ics');
      if (target) {
        router.push(target as never);
        return;
      }
    }
    if (item.mobileRoute) {
      router.push(item.mobileRoute as never);
    } else if (item.courseId) {
      router.push(`/student/courses/${item.courseId}` as never);
    } else {
      router.push('/student/tasks' as never);
    }
  };

  return (
    <Screen>
      <AppHeader title="Assignments" subtitle={calm ? undefined : 'Pending coursework and deadlines'} showBack />
      <View style={styles.responsiveContainer}>
        {calm ? (
          <View style={styles.filters}>
            <SegmentedControl accessibilityLabel="Assignment filter" value={filter} onChange={setFilter} style={{ flex: 1 }}
              options={['All', 'Overdue', 'Upcoming'].map(label => ({ value: label, label }))} />
          </View>
        ) : (
        <View style={styles.filters}>
          {['All', 'Overdue', 'Upcoming'].map(label => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: label === filter }}
              onPress={() => setFilter(label)}
              style={[
                styles.filter,
                {
                  backgroundColor: label === filter ? theme.colors.text : theme.colors.card,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Text style={{ color: label === filter ? theme.colors.card : theme.colors.text, fontWeight: '600' }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        )}

        {query.isError && (
          <ErrorBanner
            message={friendlyError(query.error, 'your assignments')}
            onRetry={() => { void query.refetch(); }}
          />
        )}
        {!query.isError && !!meta?.failedCourses && (
          <ErrorBanner
            message={`Classwork from ${meta.failedCourses} class${meta.failedCourses === 1 ? '' : 'es'} could not load. The list may be incomplete.`}
            onRetry={() => { void query.refetch(); }}
          />
        )}
        <SavedDataHint visible={!query.isError && !!meta?.stale} label="assignments" onRetry={() => { void query.refetch(); }} />

        {query.isPending ? (
          <View style={styles.list}>
            <SkeletonBlock width="100%" height={100} />
            <SkeletonBlock width="100%" height={100} />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={item => item.id}
            refreshing={query.isRefetching}
            onRefresh={() => { void query.refetch(); }}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              !query.isError ? (
                <Text style={{ color: theme.colors.textSecondary, fontSize: 15, lineHeight: 24, textAlign: 'center', marginTop: 32 }}>
                  No {filter === 'All' ? 'pending' : filter.toLowerCase()} assignments. You’re all caught up.
                </Text>
              ) : undefined
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open assignment ${item.title}`}
                style={[styles.item, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }, calm && styles.calmItem]}
                onPress={() => handleItemPress(item)}
              >
                <View style={{ flex: 1, gap: 6 }}>
                  {!!item.courseTitle && (
                    <Text style={{ fontSize: 13, color: theme.colors.textSecondary, fontWeight: '500' }}>
                      {item.courseCode ? `${item.courseCode} · ` : ''}{item.courseTitle}
                    </Text>
                  )}
                  <Text style={{ color: theme.colors.text, fontSize: 16, lineHeight: 24, fontWeight: '600' }}>
                    {item.title}
                  </Text>
                  <Text
                    style={{
                      color: Date.parse(item.eventDate) < Date.now() ? theme.colors.danger : theme.colors.textSecondary,
                      fontSize: 13,
                      lineHeight: 20,
                    }}
                  >
                    {Date.parse(item.eventDate) < Date.now() ? 'Overdue · ' : 'Due · '}
                    {calm ? schoolShortDateTime(item.eventDate) : `${schoolDateKey(item.eventDate)} · ${schoolTime(item.eventDate)} GMT+8`}
                  </Text>
                </View>
                <ChevronRight size={20} color={theme.colors.textSecondary} />
              </Pressable>
            )}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filter: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
  },
  calmItem: { borderWidth: 0, borderRadius: 16 },
  list: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  item: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});

import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronRight, Paperclip, Search, Sparkles } from 'lucide-react-native';
import type { ClassworkItem, Course, CourseClassworkResponse } from '@lms/types';
import { AppHeader, ErrorBanner, HeaderIconButton, SavedDataHint, Screen } from '../components/ui';
import { Text } from '../components/ui/Text';
import { TextInput } from '../components/ui/TextInput';
import { EmptyState } from '../components/common/EmptyState';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { fetchWithCache, friendlyError } from '../lib/cached-load';
import { noteText } from '../lib/note-text';

type Section = { course: Course; data: ClassworkItem[] };

/**
 * Native list of learning materials across every enrolled course, for all institutes.
 * Uses the same course and classwork caches as the course screens so it works offline.
 */
export function LearningMaterialsHub({ webExtrasRoute }: { webExtrasRoute?: string }) {
  const theme = useTheme();
  const router = useRouter();
  const user = useAuthStore(s => s.user);
  const api = useAuthStore(s => s.api);
  const institute = (user?.institute?.code || 'ics').toLowerCase();
  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string | null>(null);

  const materials = useQuery({
    queryKey: ['learning-materials-hub', user?.id, institute],
    staleTime: 30000,
    queryFn: async () => {
      const courses = await fetchWithCache(`student_courses_${institute}`, async () => (await api.courses.list(institute)).courses ?? []);
      const results = await Promise.allSettled(courses.data.map(course =>
        fetchWithCache<CourseClassworkResponse>(`student_course_${course.id}_classwork`, () => api.courses.getClasswork(course.id))
          .then(result => ({ course, ...result }))));
      const loaded = results.flatMap(result => (result.status === 'fulfilled' ? [result.value] : []));
      if (courses.data.length > 0 && loaded.length === 0) throw (results[0] as PromiseRejectedResult).reason;
      const sections: Section[] = loaded.map(({ course, data }) => ({
        course,
        data: (data.items ?? data.categories?.flatMap(category => category.items) ?? [])
          .filter(item => item.type === 'MATERIAL')
          .sort((a, b) => a.orderIndex - b.orderIndex),
      }));
      return {
        sections,
        stale: courses.stale || loaded.some(entry => entry.stale),
        failed: results.length - loaded.length,
      };
    },
  });

  const sections = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (materials.data?.sections ?? [])
      .filter(section => !courseFilter || section.course.id === courseFilter)
      .map(section => ({
        ...section,
        data: term ? section.data.filter(item => `${item.title} ${noteText(item.description || '')}`.toLowerCase().includes(term)) : section.data,
      }))
      .filter(section => section.data.length > 0);
  }, [materials.data, query, courseFilter]);

  const courses = materials.data?.sections.filter(section => section.data.length > 0).map(section => section.course) ?? [];
  const refresh = () => { void materials.refetch(); };

  return (
    <Screen>
      <AppHeader
        title="Learning Materials"
        subtitle="Handouts and lessons across your classes"
        showBack
        rightAction={webExtrasRoute ? (
          <HeaderIconButton accessibilityLabel="Open interactive materials workspace" onPress={() => router.push(webExtrasRoute as never)}>
            <Sparkles size={20} color={theme.colors.text} />
          </HeaderIconButton>
        ) : undefined}
      />
      {materials.isPending ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} accessibilityLabel="Loading learning materials" /> : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={materials.isRefetching} onRefresh={refresh} tintColor={theme.colors.primary} />}
          ListHeaderComponent={
            <View style={{ gap: 8, marginBottom: 8 }}>
              {materials.isError && <ErrorBanner message={friendlyError(materials.error, 'your learning materials')} onRetry={refresh} retryAccessibilityLabel="Retry loading materials" />}
              {!!materials.data?.failed && <ErrorBanner message={`Materials from ${materials.data.failed} class${materials.data.failed === 1 ? '' : 'es'} could not load. Pull down to retry.`} onRetry={refresh} />}
              <SavedDataHint visible={!!materials.data?.stale && !materials.isError} label="materials" onRetry={refresh} />
              {webExtrasRoute && (
                <Pressable accessibilityRole="button" onPress={() => router.push(webExtrasRoute as never)}
                  style={[styles.extras, { borderColor: theme.colors.border, backgroundColor: theme.colors.cardSecondary }]}>
                  <Sparkles size={16} color={theme.colors.primary} />
                  <Text style={{ flex: 1, color: theme.colors.text, fontSize: 13 }}>Annotations, previews and progress tracking are in the interactive workspace.</Text>
                  <ChevronRight size={16} color={theme.colors.textSecondary} />
                </Pressable>
              )}
              <View style={[styles.search, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <Search size={18} color={theme.colors.textSecondary} />
                <TextInput value={query} onChangeText={setQuery} placeholder="Search materials" placeholderTextColor={theme.colors.textSecondary}
                  accessibilityLabel="Search materials" style={[styles.searchInput, { color: theme.colors.text }]} />
              </View>
              {courses.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {[{ id: null, label: 'All classes' }, ...courses.map(course => ({ id: course.id as string | null, label: course.code || course.title }))].map(chip => {
                    const selected = courseFilter === chip.id;
                    return (
                      <Pressable key={chip.id ?? 'all'} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setCourseFilter(chip.id)}
                        style={[styles.chip, { borderColor: theme.colors.border, backgroundColor: selected ? theme.colors.primary : theme.colors.card }]}>
                        <Text style={{ color: selected ? '#FFFFFF' : theme.colors.text, fontWeight: '600', fontSize: 13 }}>{chip.label}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          }
          ListEmptyComponent={materials.isError ? undefined : (
            <EmptyState icon={query.trim() ? Search : BookOpen}
              title={query.trim() ? 'No matching materials' : 'No materials yet'}
              message={query.trim() ? `Nothing matches "${query.trim()}".` : 'Materials your instructors post in your classes will appear here.'} />
          )}
          renderSectionHeader={({ section }) => (
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.colors.textSecondary }]}>
              {section.course.code ? `${section.course.code} · ` : ''}{section.course.title}
            </Text>
          )}
          renderItem={({ item, section }) => {
            const preview = noteText(item.description || '');
            const files = item.attachments?.length ?? 0;
            return (
              <Pressable accessibilityRole="button" accessibilityLabel={`Open material ${item.title}`}
                onPress={() => router.push(`/student/courses/${section.course.id}/materials/${item.id}` as never)}
                style={[styles.item, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: 15 }}>{item.title}</Text>
                  {!!preview && <Text numberOfLines={2} style={{ color: theme.colors.textSecondary, fontSize: 13 }}>{preview}</Text>}
                  {files > 0 && (
                    <View style={styles.files}>
                      <Paperclip size={12} color={theme.colors.textSecondary} />
                      <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>{files} attachment{files === 1 ? '' : 's'}</Text>
                    </View>
                  )}
                </View>
                <ChevronRight size={18} color={theme.colors.textSecondary} />
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 48, gap: 8 },
  extras: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 44 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 15 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  sectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 12, marginBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 8 },
  files: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

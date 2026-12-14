import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ShieldAlert, Table } from 'lucide-react-native';
import type { Course } from '@lms/types';
import { useAuthStore } from '../stores/auth-store';
import { useTheme } from '../hooks/useTheme';
import { isIteUser } from '../lib/ite-eligibility';
import { iteInk, iteTint } from '../lib/ite-design';
import { fetchWithCache, friendlyError } from '../lib/cached-load';
import {
  AppHeader,
  ErrorBanner,
  SavedDataHint,
  Screen,
  SkeletonBlock,
} from '../components/ui';
import { GroupedSection, ListRow } from '../components/ui/GroupedList';
import { EmptyState } from '../components/common/EmptyState';
import { MobileGradebook } from '../components/teacher/MobileGradebook';

export function IteTeacherGradebooksScreen() {
  const router = useRouter();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const api = useAuthStore((s) => s.api);

  const role = (user?.role ?? '').trim().toUpperCase();
  const isTeacher = role === 'TEACHER' || role === 'PROFESSOR';
  const allowed = isIteUser(user) && isTeacher;

  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);

  const loadCourses = useCallback(async () => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const instituteCode = (user?.institute?.code || 'ite').toLowerCase();
      const result = await fetchWithCache(
        `teacher_courses_${instituteCode}`,
        async () => (await api.courses.list(instituteCode)).courses ?? []
      );
      setCourses(result.data);
      setStale(result.stale);
    } catch (err) {
      setError(friendlyError(err, 'your classes'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [allowed, api, user?.institute?.code]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  if (!allowed) {
    return (
      <Screen>
        <AppHeader
          showBack
          title="Gradebooks"
          onBack={() => router.back()}
        />
        <View style={styles.padded}>
          <EmptyState
            icon={ShieldAlert}
            title="ITE Faculty Only"
            message="Gradebooks are available only to ITE instructors."
            actionLabel="Go Back"
            onAction={() => router.back()}
          />
        </View>
      </Screen>
    );
  }

  if (selectedCourse) {
    return (
      <Screen>
        <AppHeader
          showBack
          title={selectedCourse.code || 'Gradebook'}
          subtitle={selectedCourse.title}
          onBack={() => setSelectedCourse(null)}
        />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.gradebookContent}
          showsVerticalScrollIndicator={false}
        >
          <MobileGradebook courseId={selectedCourse.id} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader
        showBack
        title="Gradebooks"
        subtitle="Select a class to review standings and grades"
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadCourses();
            }}
            tintColor={accent}
            colors={[accent]}
          />
        }
      >
        <SavedDataHint visible={stale} />
        {error && (
          <View style={styles.bannerWrap}>
            <ErrorBanner
              message={error}
              onRetry={() => {
                setLoading(true);
                void loadCourses();
              }}
              onDismiss={() => setError(null)}
            />
          </View>
        )}

        {loading ? (
          <View style={styles.skeletonStack}>
            {[1, 2, 3].map((idx) => (
              <SkeletonBlock key={idx} width="100%" height={60} borderRadius={14} />
            ))}
          </View>
        ) : courses.length === 0 ? (
          <EmptyState
            icon={Table}
            title="No Classes Yet"
            message="Active classes you teach will appear here so you can open each class gradebook."
            actionLabel="Refresh"
            onAction={() => {
              setLoading(true);
              void loadCourses();
            }}
          />
        ) : (
          <GroupedSection
            title="Select a Class"
            footer="Open a class to inspect student standings, activity scores, and missing submissions."
          >
            {courses.map((course) => {
              const subtitleParts = [course.code, course.section].filter(Boolean);
              return (
                <ListRow
                  key={course.id}
                  title={course.title}
                  subtitle={subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined}
                  icon={Table}
                  iconBackground={tint}
                  iconColor={accent}
                  accessibilityLabel={`Open gradebook for ${course.title}`}
                  onPress={() => setSelectedCourse(course)}
                />
              );
            })}
          </GroupedSection>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  padded: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  gradebookContent: {
    padding: 16,
    paddingBottom: 48,
  },
  bannerWrap: {
    marginBottom: 12,
  },
  skeletonStack: {
    gap: 10,
    marginTop: 8,
  },
});

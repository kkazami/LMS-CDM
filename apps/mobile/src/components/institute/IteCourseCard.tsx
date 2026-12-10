import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Award, BookOpen, ChevronRight, MapPin, Users } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import type { Course } from '@lms/types';
import { Text } from '../ui/Text';
import { CourseCover } from './CourseCover';
import { SurfacePressable as Pressable } from '../motion/SurfacePressable';
import { useTheme } from '../../hooks/useTheme';
import { iteInk, iteSeparator } from '../../lib/ite-design';

interface IteCourseCardProps {
  course: Course;
  teacher?: boolean;
  index?: number;
  showTeacherQuickLinks?: boolean;
  onPress?: () => void;
}

const FALLBACK_GRADIENTS: [string, string][] = [
  ['#1D4ED8', '#0F172A'],
  ['#1E40AF', '#172554'],
  ['#0369A1', '#0C4A6E'],
];

export function IteCourseCard({
  course,
  teacher = false,
  index = 0,
  showTeacherQuickLinks = false,
  onPress,
}: IteCourseCardProps) {
  const theme = useTheme();
  const router = useRouter();
  const accent = iteInk(theme.isDark);
  const path = `/${teacher ? 'teacher' : 'student'}/courses/${course.id}`;
  const gradient = FALLBACK_GRADIENTS[index % FALLBACK_GRADIENTS.length];
  const studentCount = course.studentCount ?? course.enrolledCount ?? 0;

  const open = (tab?: string) => {
    if (!tab && onPress) {
      onPress();
      return;
    }
    router.push((path + (tab ? `?${teacher ? 'initialTab' : 'tab'}=${tab}` : '')) as never);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open course ${course.title}`}
        onPress={() => open()}
      >
        <View style={styles.heading}>
          <CourseCover
            value={course.mobileCoverImage || course.coverImage}
            contentPosition={
              !course.mobileCoverImage && course.coverImage?.startsWith('/course-banners/')
                ? 'right center'
                : undefined
            }
            style={styles.thumbnail}
            fallback={
              <LinearGradient
                colors={gradient}
                style={[StyleSheet.absoluteFill, styles.placeholder]}
              >
                <BookOpen size={24} color="#FFFFFF" aria-hidden />
              </LinearGradient>
            }
          />
          <View style={styles.headingText}>
            <Text style={[styles.courseCode, { color: accent }]} numberOfLines={1}>
              {course.courseCode || course.code || 'ITE'}
              {course.section ? ` · ${course.section}` : ''}
            </Text>
            <Text style={[styles.title, { color: theme.colors.text }]} numberOfLines={2}>
              {course.title}
            </Text>
            {!!course.description && (
              <Text
                style={[styles.detail, { color: theme.colors.textSecondary }]}
                numberOfLines={1}
              >
                {course.description}
              </Text>
            )}
          </View>
          <ChevronRight size={18} color={accent} aria-hidden />
        </View>
      </Pressable>

      <View style={styles.body}>
        <View style={styles.metadata}>
          <Users size={15} color={theme.colors.textSecondary} />
          <Text
            style={[styles.detail, { color: theme.colors.textSecondary, flex: 1 }]}
            numberOfLines={1}
          >
            {teacher
              ? `${studentCount} enrolled ${studentCount === 1 ? 'student' : 'students'}`
              : course.instructorName || 'Faculty Instructor'}
          </Text>
        </View>

        {!!(course as Course & { room?: string }).room && (
          <View style={styles.metadata}>
            <MapPin size={15} color={theme.colors.textSecondary} />
            <Text style={[styles.detail, { color: theme.colors.textSecondary }]}>
              {(course as Course & { room?: string }).room}
            </Text>
          </View>
        )}

        {teacher && showTeacherQuickLinks && (
          <View
            style={[
              styles.footer,
              { borderTopColor: iteSeparator(theme.isDark) },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Roster for ${course.title}`}
              style={styles.footerLink}
              onPress={() => open('PEOPLE')}
            >
              <Users size={14} color={accent} />
              <Text style={[styles.footerLinkText, { color: accent }]}>Roster</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Gradebook for ${course.title}`}
              style={styles.footerLink}
              onPress={() => open('GRADEBOOK')}
            >
              <Award size={14} color={theme.colors.success} />
              <Text style={[styles.footerLinkText, { color: theme.colors.success }]}>
                Grades
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    overflow: 'hidden',
    marginBottom: 12,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  thumbnail: {
    width: 58,
    height: 64,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headingText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  courseCode: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  metadata: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  detail: {
    fontSize: 13,
    lineHeight: 19,
    flexShrink: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    paddingTop: 4,
  },
  footerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 4,
  },
  footerLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

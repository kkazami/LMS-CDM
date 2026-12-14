import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  BookOpen,
  ChevronRight,
  GraduationCap,
  MapPin,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { CourseDetail } from '@lms/types';
import { CourseCover } from './CourseCover';
import { IteHeader } from './IteHeader';
import { Text } from '../ui/Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { IteCourseTabBar } from '../navigation/IteTabBar';
import { MoreMenuDrawer } from '../navigation/MoreMenuDrawer';
import { useTheme } from '../../hooks/useTheme';
import { iteInk, iteSeparator, tapHaptic } from '../../lib/ite-design';

export function IteCourseShell({
  title,
  onBack,
  teacher = false,
  children,
}: {
  title: string;
  onBack: () => void;
  teacher?: boolean;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <MoreMenuDrawer role={teacher ? 'TEACHER' : 'STUDENT'}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <IteHeader teacher={teacher} title={title} onBack={onBack} />
        {children}
        <IteCourseTabBar teacher={teacher} />
      </View>
    </MoreMenuDrawer>
  );
}

export function IteCourseBanner({
  course,
  enrolledCount,
}: {
  course: CourseDetail;
  enrolledCount?: number;
}) {
  const details = [
    { Icon: BookOpen, label: course.section },
    { Icon: MapPin, label: course.room },
    { Icon: UserRound, label: course.instructorName },
    {
      Icon: GraduationCap,
      label:
        enrolledCount !== undefined
          ? `${enrolledCount} ${enrolledCount === 1 ? 'Student' : 'Students'}`
          : undefined,
    },
  ];

  return (
    <View style={styles.banner} testID="ite-course-page-header">
      <CourseCover
        value={course.coverImage || course.mobileCoverImage}
        style={StyleSheet.absoluteFill}
        fallback={
          <LinearGradient
            colors={['#1E3A8A', '#0F172A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        }
      />
      <LinearGradient
        colors={['#0B1630DD', '#0F1D3A88', '#0F1D3A33']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
        aria-hidden
      />
      <Text accessibilityRole="header" style={styles.title}>
        {course.title}
      </Text>
      <Text style={styles.subtitle}>
        {[course.code, course.subject].filter(Boolean).join(' · ')}
      </Text>
      {!!course.courseCode && course.courseCode !== course.code && (
        <Text style={styles.code}>{course.courseCode}</Text>
      )}
      <View style={styles.metadata}>
        {details.map(
          ({ Icon, label }) =>
            label && (
              <View key={label + Icon.displayName} style={styles.detail}>
                <Icon color="#FFFFFF" size={13} />
                <Text style={styles.detailText}>{label}</Text>
              </View>
            )
        )}
      </View>
    </View>
  );
}

export type IteCourseTab<T extends string> = {
  id: T;
  label: string;
  Icon: LucideIcon;
  accessibilityLabel?: string;
};

export function IteCourseNavigation<T extends string>({
  tabs,
  active,
  onSelect,
  counts,
}: {
  tabs: IteCourseTab<T>[];
  active: T;
  onSelect: (tab: T) => void;
  counts?: Partial<Record<T, number>>;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [edges, setEdges] = useState({ left: false, right: false });
  const viewport = useRef(0);
  const content = useRef(0);
  const offset = useRef(0);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const positions = useRef<Partial<Record<T, number>>>({});
  const accent = iteInk(theme.isDark);

  const updateEdges = () => {
    const left = offset.current > 4;
    const right = offset.current + viewport.current < content.current - 4;
    setEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  };

  useEffect(() => {
    const position = positions.current[active];
    if (position !== undefined) {
      scroller.current?.scrollTo({
        x: Math.max(0, position - width / 2 + 40),
        animated: false,
      });
    }
  }, [active, width]);

  return (
    <View
      style={[
        styles.tabBar,
        {
          backgroundColor: theme.colors.background,
          borderBottomColor: iteSeparator(theme.isDark),
        },
      ]}
    >
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 4 }}
        scrollEventThrottle={32}
        onLayout={(event) => {
          viewport.current = event.nativeEvent.layout.width;
          updateEdges();
        }}
        onContentSizeChange={(w) => {
          content.current = w;
          updateEdges();
        }}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.x;
          updateEdges();
        }}
      >
        {tabs.map(({ id, label, accessibilityLabel }) => {
          const selected = id === active;
          const count = counts?.[id] || 0;
          return (
            <SurfacePressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={accessibilityLabel || `${label} tab`}
              accessibilityHint={count ? `${count} pending` : undefined}
              accessibilityState={{ selected }}
              onPress={() => {
                tapHaptic('selection');
                onSelect(id);
              }}
              onLayout={(event) => {
                positions.current[id] = event.nativeEvent.layout.x;
              }}
              style={styles.tab}
            >
              {selected && (
                <View
                  pointerEvents="none"
                  style={[styles.underline, { backgroundColor: theme.colors.primary }]}
                />
              )}
              <Text
                style={{
                  color: selected ? accent : theme.colors.textSecondary,
                  fontSize: 15,
                  fontWeight: selected ? '600' : '500',
                }}
              >
                {label}
              </Text>
              {count > 0 && (
                <Text style={styles.pendingCount}>{count > 99 ? '99+' : count}</Text>
              )}
            </SurfacePressable>
          );
        })}
      </ScrollView>

      {edges.left && (
        <LinearGradient
          pointerEvents="none"
          colors={[theme.colors.background, `${theme.colors.background}00`]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[styles.edge, { left: 0 }]}
        />
      )}

      {edges.right && (
        <SurfacePressable
          accessibilityRole="button"
          accessibilityLabel="Show more course sections"
          onPress={() =>
            scroller.current?.scrollTo({
              x: offset.current + viewport.current * 0.7,
              animated: true,
            })
          }
          style={styles.moreTabs}
        >
          <LinearGradient
            pointerEvents="none"
            colors={[
              `${theme.colors.background}00`,
              theme.colors.background,
              theme.colors.background,
            ]}
            locations={[0, 0.5, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
          <View>
            <ChevronRight size={18} strokeWidth={2.4} color={accent} />
          </View>
        </SurfacePressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    margin: 14,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1E3A8A',
    padding: 16,
    paddingVertical: 20,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '800',
  },
  subtitle: {
    color: '#F1F5F9',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 3,
  },
  code: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    backgroundColor: '#FFFFFF35',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 11,
  },
  metadata: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 13,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  detailText: {
    color: '#F8FAFC',
    fontSize: 12,
    lineHeight: 18,
    flexShrink: 1,
  },
  tabBar: {
    flexDirection: 'row',
    flexGrow: 0,
    flexShrink: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    minWidth: 48,
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  underline: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    height: 2.5,
    borderRadius: 2,
  },
  pendingCount: {
    backgroundColor: '#B42318',
    borderRadius: 8,
    color: '#FFFFFF',
    paddingHorizontal: 5,
    fontSize: 10,
    fontWeight: '700',
  },
  edge: {
    position: 'absolute',
    top: 0,
    bottom: 1,
    width: 28,
  },
  moreTabs: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 1,
    width: 52,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 8,
  },
});

import { useIcsStyles } from '../../../../../src/hooks/useIcsStyles';
import { Text } from '../../../../../src/components/ui/Text';
import { AttendancePanel } from '../../../../../src/components/attendance/AttendancePanel';
import { CourseMeetingLinks } from '../../../../../src/components/institute/CourseMeetingLinks';
import { IcsCourseBanner, IcsCourseNavigation, IcsCourseShell, type IcsCourseTab } from '../../../../../src/components/institute/IcsCourseShell';
import { IteCourseBanner, IteCourseNavigation, IteCourseShell, type IteCourseTab } from '../../../../../src/components/institute/IteCourseChrome';
import { isIcsUser, isIteUser } from '../../../../../src/lib/ite-eligibility';
import { getOnPrimaryColor } from '../../../../../src/lib/design-system';
import { markUsefulContent, beginUsefulContent } from '../../../../../src/lib/performance';
import { PagedContent } from '../../../../../src/components/ui/PagedContent';
import { useMobilePresentation } from '../../../../../src/components/presentation/MobilePresentation';
import { SegmentedControl } from '../../../../../src/components/ui/SegmentedControl';
import { schoolShortDate, schoolShortDateTime } from '../../../../../src/lib/ics-calendar';
import { IcsPostCard } from '../../../../../src/components/institute/IcsCoursePieces';
import { IcsStreamNotices } from '../../../../../src/components/institute/IcsStreamNotices';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Radio,
  Megaphone,
  FileText,
  Users,
  Award,
  Clock,
  Paperclip,
  CheckCircle2,
  UploadCloud,
  FileUp,
  Image as ImageIcon,
  Trash2,
  MessageSquare,
  BookOpen,
  ClipboardCheck,
} from 'lucide-react-native';
import { useAuthStore } from '../../../../../src/stores/auth-store';
import { useTheme } from '../../../../../src/hooks/useTheme';
import { useResponsive } from '../../../../../src/hooks/useResponsive';
import { Badge } from '../../../../../src/components/common/Badge';
import { Card } from '../../../../../src/components/common/Card';
import { Button } from '../../../../../src/components/common/Button';
import {
  Screen,
  AppHeader,
  Card as SurfaceCard,
  FormModal,
  ErrorBanner,
  SkeletonBlock,
  SavedDataHint,
} from '../../../../../src/components/ui';
import { fetchWithCache, friendlyError } from '../../../../../src/lib/cached-load';
import { TOUCH_TARGET } from '../../../../../src/lib/typography';
import { radius, spacing } from '../../../../../src/lib/theme';
import { percentToGradePoint, formatGradePoint, getGradeRemark, isPassing } from '../../../../../src/lib/ph-scale';
import { ClassworkAttachments, ClassworkDescription } from '../../../../../src/components/classwork/ClassworkAttachments';
import type { CourseGradesResponse } from '@lms/api-client';
import type {
  CourseDetail,
  CourseStreamResponse,
  CourseClassworkResponse,
  ClassworkItem,
  CoursePeopleResponse,
} from '@lms/types';
import { showAlert } from '../../../../../src/components/ui/AppDialog';

type TabType = 'STREAM' | 'CLASSWORK' | 'PEOPLE' | 'ATTENDANCE' | 'GRADES';

const icsTabs: IcsCourseTab<TabType>[] = [
  { id: 'STREAM', label: 'Stream', Icon: MessageSquare },
  { id: 'CLASSWORK', label: 'Classwork', Icon: BookOpen },
  { id: 'PEOPLE', label: 'People', Icon: Users },
  { id: 'ATTENDANCE', label: 'Attendance', Icon: ClipboardCheck },
  { id: 'GRADES', label: 'Grades', Icon: Award, accessibilityLabel: 'Course grades tab' },
];

const iteStudentTabs: IteCourseTab<TabType>[] = [
  { id: 'STREAM', label: 'Stream', Icon: MessageSquare },
  { id: 'CLASSWORK', label: 'Classwork', Icon: BookOpen },
  { id: 'PEOPLE', label: 'People', Icon: Users },
  { id: 'ATTENDANCE', label: 'Attendance', Icon: ClipboardCheck },
  { id: 'GRADES', label: 'Grades', Icon: Award, accessibilityLabel: 'Course grades tab' },
];

export default function StudentCourseHubScreen() {
  const styles = useIcsStyles(incumbentStyles, icsStyles);
  const { courseId, tab, announcementId } = useLocalSearchParams<{ courseId: string; tab?: string; announcementId?: string }>();
  const router = useRouter();
  const api = useAuthStore((s) => s.api);
  const user = useAuthStore((s) => s.user);
  const isIte = isIteUser(user);
  const isIcs = isIcsUser(user);
  const { isIcsV2 } = useMobilePresentation();
  const calmPosts = isIcs && isIcsV2;
  const requestedAnnouncement = isIcs && typeof announcementId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(announcementId) ? announcementId : undefined;
  const theme = useTheme();
  const { s, font, maxFontSizeMultiplier } = useResponsive();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const announcementRef = useRef<React.ComponentRef<typeof View>>(null);
  const revealedAnnouncement = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabType>(() => icsTabs.find(entry => entry.id === tab)?.id ?? (isIcs ? 'STREAM' : 'CLASSWORK'));
  useEffect(() => {
    if (tab && ['STREAM', 'CLASSWORK', 'PEOPLE', 'ATTENDANCE', 'GRADES'].includes(tab)) setActiveTab(tab as TabType);
  }, [tab]);

  // If a faculty instructor navigates to student course hub, redirect to teacher course detail
  useEffect(() => {
    const role = (user?.role || '').toUpperCase();
    if (courseId && (role === 'PROFESSOR' || role === 'TEACHER' || role === 'INSTRUCTOR')) {
      router.replace(`/teacher/courses/${courseId}${tab ? `?initialTab=${tab}` : ''}` as any);
    }
  }, [user, courseId, tab, router]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [staleData, setStaleData] = useState(false);

  // Data states
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [stream, setStream] = useState<CourseStreamResponse | null>(null);
  const [classwork, setClasswork] = useState<CourseClassworkResponse | null>(null);
  const [people, setPeople] = useState<CoursePeopleResponse | null>(null);
  const [grades, setGrades] = useState<CourseGradesResponse | null>(null);

  // Classwork filter
  const [classworkFilter, setClassworkFilter] = useState<'ALL' | 'ASSIGNMENT' | 'QUIZ' | 'MATERIAL'>('ALL');

  const loadAllCourseData = async () => {
    if (!courseId) return;

    try {
      setErrorMessage(null);
      // Each section is saved on the device so the course stays readable offline.
      const cached = <T,>(key: string, fetcher: () => Promise<T>) => fetchWithCache(`student_course_${courseId}_${key}`, fetcher);
      const [courseRes, streamRes, classworkRes, peopleRes, gradesRes] = await Promise.allSettled([
        cached('detail', () => api.courses.get(courseId)),
        activeTab === 'STREAM'
          ? requestedAnnouncement
            ? api.courses.getStream(courseId, requestedAnnouncement).then(data => ({ data, stale: false, error: null }))
            : cached('stream', () => api.courses.getStream(courseId))
          : Promise.resolve(null),
        activeTab === 'CLASSWORK' ? cached('classwork', () => api.courses.getClasswork(courseId)) : Promise.resolve(null),
        activeTab === 'PEOPLE' ? cached('people', () => api.courses.getPeople(courseId)) : Promise.resolve(null),
        activeTab === 'GRADES' ? cached('grades', () => api.courses.getGrades(courseId)) : Promise.resolve(null),
      ]);

      let loadedSomething = false;
      let stale = false;
      if (courseRes.status === 'fulfilled' && courseRes.value.data?.course) {
        setCourse(courseRes.value.data.course as CourseDetail);
        markUsefulContent('course');
        loadedSomething = true;
        stale ||= courseRes.value.stale;
      }
      if (streamRes.status === 'fulfilled' && streamRes.value) {
        setStream(streamRes.value.data);
        loadedSomething = true;
        stale ||= streamRes.value.stale;
      }
      if (classworkRes.status === 'fulfilled' && classworkRes.value) {
        setClasswork(classworkRes.value.data);
        loadedSomething = true;
        stale ||= classworkRes.value.stale;
      }
      if (peopleRes.status === 'fulfilled' && peopleRes.value) {
        setPeople(peopleRes.value.data);
        loadedSomething = true;
        stale ||= peopleRes.value.stale;
      }
      if (gradesRes.status === 'fulfilled' && gradesRes.value) {
        setGrades(gradesRes.value.data);
        loadedSomething = true;
        stale ||= gradesRes.value.stale;
      }
      setStaleData(stale);

      const rejected = [courseRes, streamRes, classworkRes, peopleRes, gradesRes]
        .find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (rejected && activeTab !== 'ATTENDANCE') {
        setErrorMessage(loadedSomething
          ? 'Part of this course could not load. Pull down or tap retry.'
          : friendlyError(rejected.reason, 'this course'));
      }
    } catch (err: any) {
      setErrorMessage(friendlyError(err, 'this course'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    beginUsefulContent('course');
    loadAllCourseData();
  }, [courseId, activeTab, requestedAnnouncement]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAllCourseData();
  };

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  };

  // Filter classwork items
  const filteredClassworkItems = (classwork?.items || []).filter((item) => {
    if (classworkFilter === 'ALL') return true;
    return item.type === classworkFilter;
  });

  const announcementIndex = requestedAnnouncement ? (stream?.announcements.findIndex(post => post.id === requestedAnnouncement) ?? -1) : -1;

  function revealAnnouncement() {
    const key = `${courseId}/${requestedAnnouncement}`;
    const scroll = scrollRef.current;
    const card = announcementRef.current;
    const scrollContent = scroll?.getInnerViewRef();
    if (!scroll || !card || !scrollContent || revealedAnnouncement.current === key) return;
    card.measureLayout(scrollContent, (_x, y) => {
      if (announcementRef.current !== card) return;
      revealedAnnouncement.current = key;
      scroll.scrollTo({ y: Math.max(0, y - s(12)), animated: false });
    });
  }

  const content = (
    <Screen
      scrollable
      scrollRef={scrollRef}
      withBottomInset={isIcs || isIte}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.colors.primary}
          colors={[theme.colors.primary]}
        />
      }
      contentContainerStyle={isIcs || isIte ? styles.icsScreenInner : styles.screenInner}
    >
      {isIcs ? (course && <IcsCourseBanner course={course} />) : isIte ? (course && <IteCourseBanner course={course} />) : <AppHeader
        showBack
        title={course?.title || 'Course Hub'}
        subtitle={`Instructor: ${course?.instructorName || 'Faculty Instructor'}`}
        rightAction={
          <View style={[styles.headerBadgeGroup, { gap: s(spacing.xs) }]}>
            <Badge label={course?.code || course?.courseCode || 'COURSE'} variant="primary" size="sm" />
            {course?.section ? <Badge label={course.section} variant="default" size="sm" /> : null}
          </View>
        }
      />}

      {isIcs ? <IcsCourseNavigation tabs={icsTabs} active={activeTab} onSelect={setActiveTab} /> : isIte ? <IteCourseNavigation tabs={iteStudentTabs} active={activeTab} onSelect={setActiveTab} /> : <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[
          { flexGrow: 0, flexShrink: 0 },
          isIte && {
            backgroundColor: theme.colors.card,
            borderBottomColor: theme.colors.border,
            borderBottomWidth: 1,
          },
        ]}
        contentContainerStyle={isIte ? { minWidth: '100%' } : undefined}
      >
      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: theme.colors.card,
            borderBottomColor: theme.colors.border,
          },
          isIte && {
            borderBottomWidth: 0,
            paddingHorizontal: s(spacing.sm),
            gap: s(spacing.xs),
            minWidth: '100%',
          },
        ]}
      >
        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'STREAM' }}
          accessibilityLabel="Course stream tab"
          style={[
            styles.tabBtn,
            { paddingVertical: s(spacing.md) },
            isIte && { flex: 0, flexShrink: 0, paddingHorizontal: s(spacing.lg), minHeight: 48 },
            activeTab === 'STREAM' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('STREAM')}
        >
          <Radio size={s(16)} color={activeTab === 'STREAM' ? theme.colors.primary : theme.colors.textSecondary} />
          <Text
            style={[
              styles.tabLabel,
              {
                fontSize: font(13),
                color: activeTab === 'STREAM' ? theme.colors.primary : theme.colors.textSecondary,
                fontWeight: activeTab === 'STREAM' ? '700' : '500',
              },
            ]}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
          >
            Stream
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'CLASSWORK' }}
          accessibilityLabel="Classwork syllabus tab"
          style={[
            styles.tabBtn,
            { paddingVertical: s(spacing.md) },
            isIte && { flex: 0, flexShrink: 0, paddingHorizontal: s(spacing.lg), minHeight: 48 },
            activeTab === 'CLASSWORK' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('CLASSWORK')}
        >
          <FileText size={s(16)} color={activeTab === 'CLASSWORK' ? theme.colors.primary : theme.colors.textSecondary} />
          <Text
            style={[
              styles.tabLabel,
              {
                fontSize: font(13),
                color: activeTab === 'CLASSWORK' ? theme.colors.primary : theme.colors.textSecondary,
                fontWeight: activeTab === 'CLASSWORK' ? '700' : '500',
              },
            ]}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
          >
            Classwork
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'PEOPLE' }}
          accessibilityLabel="People and roster tab"
          style={[
            styles.tabBtn,
            { paddingVertical: s(spacing.md) },
            isIte && { flex: 0, flexShrink: 0, paddingHorizontal: s(spacing.lg), minHeight: 48 },
            activeTab === 'PEOPLE' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('PEOPLE')}
        >
          <Users size={s(16)} color={activeTab === 'PEOPLE' ? theme.colors.primary : theme.colors.textSecondary} />
          <Text
            style={[
              styles.tabLabel,
              {
                fontSize: font(13),
                color: activeTab === 'PEOPLE' ? theme.colors.primary : theme.colors.textSecondary,
                fontWeight: activeTab === 'PEOPLE' ? '700' : '500',
              },
            ]}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
          >
            People
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'ATTENDANCE' }}
          accessibilityLabel="Attendance tab"
          style={[
            styles.tabBtn,
            { paddingVertical: s(spacing.md), minWidth: 110 },
            isIte && { flex: 0, flexShrink: 0, minWidth: 0, paddingHorizontal: s(spacing.lg), minHeight: 48 },
            activeTab === 'ATTENDANCE' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('ATTENDANCE')}
        >
          <CheckCircle2
            size={s(16)}
            color={
              isIte
                ? activeTab === 'ATTENDANCE'
                  ? theme.colors.primary
                  : theme.colors.textSecondary
                : theme.colors.text
            }
          />
          <Text
            style={
              isIte
                ? [
                    styles.tabLabel,
                    {
                      fontSize: font(13),
                      color: activeTab === 'ATTENDANCE' ? theme.colors.primary : theme.colors.textSecondary,
                      fontWeight: activeTab === 'ATTENDANCE' ? '700' : '500',
                    },
                  ]
                : { color: theme.colors.text, fontSize: font(13) }
            }
            maxFontSizeMultiplier={isIte ? maxFontSizeMultiplier : undefined}
          >
            Attendance
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'GRADES' }}
          accessibilityLabel="Course grades tab"
          style={[
            styles.tabBtn,
            { paddingVertical: s(spacing.md) },
            isIte && { flex: 0, flexShrink: 0, paddingHorizontal: s(spacing.lg), minHeight: 48 },
            activeTab === 'GRADES' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('GRADES')}
        >
          <Award size={s(16)} color={activeTab === 'GRADES' ? theme.colors.primary : theme.colors.textSecondary} />
          <Text
            style={[
              styles.tabLabel,
              {
                fontSize: font(13),
                color: activeTab === 'GRADES' ? theme.colors.primary : theme.colors.textSecondary,
                fontWeight: activeTab === 'GRADES' ? '700' : '500',
              },
            ]}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
          >
            Grades
          </Text>
        </TouchableOpacity>
      </View>

      </ScrollView>}
      {/* Main Tab Content */}
      <View style={[styles.mainTabContent, { padding: s(isIcs ? 14 : spacing.lg) }]}>
        {errorMessage && activeTab !== 'ATTENDANCE' && (
          <ErrorBanner
            message={errorMessage}
            onRetry={loadAllCourseData}
            onDismiss={() => setErrorMessage(null)}
            retryAccessibilityLabel="Retry loading course details"
            style={{ marginBottom: s(spacing.md) }}
          />
        )}
        <SavedDataHint visible={staleData && !errorMessage && activeTab !== 'ATTENDANCE'} label="course content" onRetry={onRefresh} />

        {activeTab === 'ATTENDANCE' && <AttendancePanel courseId={courseId} />}
        {loading ? (
          <View style={styles.loadingContainer}>
            <SkeletonBlock width="100%" height={s(84)} borderRadius={radius.lg} style={{ marginBottom: s(spacing.md) }} />
            <SkeletonBlock width="100%" height={s(120)} borderRadius={radius.lg} style={{ marginBottom: s(spacing.md) }} />
            <SkeletonBlock width="100%" height={s(100)} borderRadius={radius.lg} />
          </View>
        ) : (
          <>
            {/* ==================== TAB 1: STREAM ==================== */}
            {activeTab === 'STREAM' && (
              <View>
                {/* ICS: notices in one compact, dismissible group so they don't bury the Stream. */}
                {calmPosts && !!stream?.broadcasts?.length && courseId && user?.id && (
                  <IcsStreamNotices notices={stream.broadcasts} courseId={courseId} userId={user.id} />
                )}
                {/* Pinned Broadcast Alerts */}
                {!calmPosts && Boolean(stream?.broadcasts && stream.broadcasts.length > 0) && (
                  <View style={[styles.broadcastSection, { marginBottom: s(spacing.md) }]}>
                    {<PagedContent items={stream!.broadcasts}>{(b) => calmPosts ? (
                      <IcsPostCard key={b.id} icon={Megaphone} name={b.senderName || 'Course Instructor'}
                        tag={(b.category || 'Notice').charAt(0) + (b.category || 'Notice').slice(1).toLowerCase()}
                        tagColor={b.category === 'URGENT' || b.category === 'ALERT' ? theme.colors.danger : undefined}
                        meta={schoolShortDateTime(b.createdAt)}>
                        <Text selectable style={{ color: theme.colors.text, fontSize: 15, lineHeight: 22 }}>{b.message}</Text>
                      </IcsPostCard>
                    ) : (
                      <View
                        key={b.id}
                        style={[
                          styles.broadcastCard,
                          {
                            backgroundColor:
                              calmPosts ? theme.colors.card
                              : b.category === 'URGENT' || b.category === 'ALERT'
                                ? theme.colors.dangerBg
                                : theme.colors.warningBg,
                            borderColor:
                              b.category === 'URGENT' || b.category === 'ALERT'
                                ? theme.colors.danger
                                : theme.colors.warning,
                            borderRadius: radius.lg,
                            padding: s(spacing.md),
                            marginBottom: s(spacing.sm),
                          },
                          calmPosts && { borderWidth: 0, borderLeftWidth: 3, borderLeftColor: b.category === 'URGENT' || b.category === 'ALERT' ? theme.colors.danger : theme.colors.primary, borderRadius: 14 },
                        ]}
                      >
                        <View style={styles.broadcastCardTop}>
                          {calmPosts ? <Text style={{ fontSize: 12, fontWeight: '600', letterSpacing: 0.2, color: b.category === 'URGENT' || b.category === 'ALERT' ? theme.colors.danger : theme.isDark ? '#FFAE79' : '#B84400' }}>
                            {(b.category || 'Notice').charAt(0) + (b.category || 'Notice').slice(1).toLowerCase()}
                          </Text> : <Badge
                            label={b.category || 'NOTICE'}
                            variant={b.category === 'URGENT' || b.category === 'ALERT' ? 'danger' : 'warning'}
                            size="sm"
                          />}
                          <Text
                            style={[styles.broadcastTimestamp, { color: theme.colors.textSecondary, fontSize: font(11) }]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {new Date(b.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </Text>
                        </View>
                        <Text
                          style={[styles.broadcastMessage, { color: theme.colors.text, fontSize: font(14), lineHeight: font(20) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {b.message}
                        </Text>
                        <Text
                          style={[styles.broadcastSender, { color: theme.colors.textSecondary, fontSize: font(11) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {calmPosts ? `From ${b.senderName}` : <>&bull; Broadcast by {b.senderName}</>}
                        </Text>
                      </View>
                    )}</PagedContent>}
                  </View>
                )}

                {!isIcs && <Text
                  style={[
                    styles.sectionHeading,
                    { color: theme.colors.text, fontSize: font(16), marginBottom: s(spacing.md) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  Course Announcements
                </Text>}

                {requestedAnnouncement && announcementIndex < 0 && !loading && (
                  <ErrorBanner message={stream ? 'This announcement is no longer available in the class Stream.' : 'Could not load the announcement.'} onRetry={loadAllCourseData} />
                )}
                {(!stream?.announcements || stream.announcements.length === 0) ? (
                  <Card
                    style={[
                      styles.emptyCard,
                      {
                        padding: s(spacing.xxxl),
                        borderRadius: radius.lg,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <Radio size={s(40)} color={theme.colors.textSecondary} />
                    <Text
                      style={[
                        styles.emptyTitle,
                        { color: theme.colors.text, fontSize: font(16), lineHeight: font(22) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      No Stream Announcements Yet
                    </Text>
                    <Text
                      style={[
                        styles.emptySubtitle,
                        { color: theme.colors.textSecondary, fontSize: font(13), lineHeight: font(19) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      Your instructor will post course updates, reminders, and links here.
                    </Text>
                  </Card>
                ) : (
                  <PagedContent items={stream.announcements} initialItemIndex={announcementIndex}>{(ann) => (
                    <View
                      key={ann.id === requestedAnnouncement ? `focused-${ann.id}` : ann.id}
                      testID={`course-announcement-${ann.id}`}
                      ref={ann.id === requestedAnnouncement ? announcementRef : undefined}
                      collapsable={ann.id === requestedAnnouncement ? false : undefined}
                      onLayout={ann.id === requestedAnnouncement ? revealAnnouncement : undefined}
                      style={[
                        styles.streamCard,
                        {
                          backgroundColor: theme.colors.card,
                          borderColor: ann.id === requestedAnnouncement ? theme.colors.primary : theme.colors.border,
                          borderRadius: isIcs ? 16 : radius.lg,
                          padding: s(isIcs ? 16 : spacing.lg),
                          marginBottom: s(spacing.md),
                        },
                        isIcs && styles.icsStreamCard,
                      ]}
                    >
                      <View style={isIcs ? styles.icsAuthorIcon : [styles.streamCardHeader, { marginBottom: s(spacing.md) }]}>
                        <View
                          style={[
                            styles.authorAvatar,
                            {
                              backgroundColor: theme.colors.primary,
                              width: s(40),
                              height: s(40),
                              borderRadius: radius.full,
                              marginRight: s(spacing.sm),
                            },
                          ]}
                        >
                          <Text style={[styles.avatarLetter, { fontSize: font(15) }]}>
                            {getInitials(ann.author?.name)}
                          </Text>
                        </View>
                        {!isIcs && <View style={styles.authorMeta}>
                          <Text
                            style={[styles.authorName, { color: theme.colors.text, fontSize: font(14) }]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {ann.author?.name || 'Course Instructor'}
                          </Text>
                          <Text
                            style={[styles.annTimestamp, { color: theme.colors.textSecondary, fontSize: font(11), marginTop: 2 }]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {new Date(ann.createdAt).toLocaleDateString()} at{' '}
                            {new Date(ann.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </Text>
                        </View>}
                      </View>
                      <View style={isIcs && { flex: 1, minWidth: 0, gap: 7 }}>
                        {isIcs && <View style={styles.icsAuthorMeta}>
                          <Text style={[styles.authorName, { color: theme.colors.text, fontSize: 13 }]}>{ann.author?.name || 'Course Instructor'}</Text>
                          <View style={styles.icsTimestamp}><Clock size={12} color={theme.colors.textSecondary} />
                            <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>{calmPosts ? schoolShortDateTime(ann.createdAt) : new Date(ann.createdAt).toLocaleDateString()}</Text>
                          </View>
                        </View>}
                        <Text
                          style={[styles.annContent, { color: isIcs ? theme.colors.textSecondary : theme.colors.text, fontSize: font(14), lineHeight: font(20) }]}
                          selectable
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {ann.content}
                        </Text>
                        <CourseMeetingLinks content={ann.content} />
                      </View>
                    </View>
                  )}</PagedContent>
                )}
              </View>
            )}

            {/* ==================== TAB 2: CLASSWORK ==================== */}
            {activeTab === 'CLASSWORK' && (
              <View>
                {/* Filter Pills (ICS v2: one segmented control) */}
                {calmPosts ? <SegmentedControl
                  accessibilityLabel="Filter classwork"
                  style={{ marginBottom: 16 }}
                  value={classworkFilter as 'ALL' | 'ASSIGNMENT' | 'QUIZ' | 'MATERIAL'}
                  onChange={setClassworkFilter}
                  options={[{ value: 'ALL', label: 'All' }, { value: 'ASSIGNMENT', label: 'Assignments' }, { value: 'QUIZ', label: 'Quizzes' }, { value: 'MATERIAL', label: 'Materials' }]}
                /> : <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={[styles.filterScrollView, { marginBottom: s(spacing.md) }]}
                  contentContainerStyle={{ gap: s(spacing.sm) }}
                >
                  {(['ALL', 'ASSIGNMENT', 'QUIZ', 'MATERIAL'] as const).map((cat) => {
                    const isSelected = classworkFilter === cat;
                    const label =
                      cat === 'ALL'
                        ? 'All Modules'
                        : cat === 'ASSIGNMENT'
                        ? 'Assignments'
                        : cat === 'QUIZ'
                        ? 'Quizzes'
                        : 'Materials';
                    return (
                      <TouchableOpacity
                        key={cat}
                        accessibilityRole="button"
                        accessibilityLabel={`Filter ${label}`}
                        style={[
                          styles.filterPill,
                          {
                            borderRadius: radius.full,
                            minHeight: 48,
                            justifyContent: 'center',
                            paddingHorizontal: s(spacing.md),
                            paddingVertical: s(spacing.xs),
                            backgroundColor: isSelected ? theme.colors.primary : theme.colors.surfaceAlt,
                            borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                          },
                        ]}
                        onPress={() => setClassworkFilter(cat)}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            {
                              fontSize: font(12),
                              color: isSelected ? getOnPrimaryColor(theme) : theme.colors.textSecondary,
                              fontWeight: isSelected ? '700' : '500',
                            },
                          ]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>}

                {filteredClassworkItems.length === 0 ? (
                  <SurfaceCard
                    style={{ borderRadius: radius.lg }}
                    contentStyle={[styles.emptyCard, { paddingVertical: s(spacing.xxxl) }]}
                  >
                    <FileText size={s(40)} color={theme.colors.textSecondary} aria-hidden />
                    <Text
                      style={[
                        styles.emptyTitle,
                        { color: theme.colors.text, fontSize: font(16), lineHeight: font(22), textAlign: 'center' },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      No Classwork Found
                    </Text>
                    <Text
                      style={[
                        styles.emptySubtitle,
                        { color: theme.colors.textSecondary, fontSize: font(13), lineHeight: font(19) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      No syllabus items currently match this category filter.
                    </Text>
                  </SurfaceCard>
                ) : (
                  <PagedContent items={filteredClassworkItems}>{(item) => {
                    const submission = item.submission;
                    const isGraded = submission?.status === 'GRADED' || typeof submission?.grade === 'number';
                    const isSubmitted = submission?.status === 'SUBMITTED';
                    const isMissing = !submission && item.dueDate && new Date(item.dueDate) < new Date();

                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.classworkCard,
                          {
                            backgroundColor: theme.colors.card,
                            borderColor: theme.colors.border,
                            borderRadius: radius.lg,
                            padding: s(spacing.lg),
                            marginBottom: s(spacing.md),
                          },
                        ]}
                        onPress={() => {
                          if (item.labAssignmentId) {
                            router.push({ pathname: '/student/practical-labs', params: { courseId, assignmentId: item.labAssignmentId } });
                            return;
                          }
                          if (item.type === 'MATERIAL') {
                            router.push(`/student/courses/${courseId}/materials/${item.id}` as any);
                            return;
                          }
                          if (!Object.hasOwn(item, 'formId')) {
                            showAlert('Backend update needed', 'Update the web backend before opening this work in the app. You can continue in the web portal.');
                            return;
                          }
                          if (item.formId) {
                            router.push({ pathname: '/student/assessment', params: { courseId, formId: item.formId } } as any);
                            return;
                          }
                          router.push(`/student/courses/${courseId}/assignment/${item.id}` as any);
                        }}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={`Classwork item ${item.title}, ${item.type}`}
                      >
                        <View style={[styles.classworkCardTop, { marginBottom: s(spacing.sm) }]}>
                          {calmPosts ? <Text style={{ fontSize: 12, fontWeight: '600', color: theme.isDark ? '#FFAE79' : '#B84400' }}>
                            {item.type.charAt(0) + item.type.slice(1).toLowerCase().replaceAll('_', ' ')}
                          </Text> : <Badge
                            label={item.type}
                            variant={item.type === 'ASSIGNMENT' ? 'primary' : item.type === 'QUIZ' ? 'warning' : 'info'}
                            size="sm"
                          />}

                          {/* Status Badge */}
                          {isGraded ? (
                            <Badge
                              label={`Graded: ${submission?.grade ?? '—'}/${item.maxPoints ?? 100}`}
                              variant="success"
                              size="sm"
                            />
                          ) : isSubmitted ? (
                            <Badge label="Submitted" variant="info" size="sm" />
                          ) : isMissing ? (
                            <Badge label="Missing" variant="danger" size="sm" />
                          ) : item.dueDate ? (
                            <Badge
                              label={`Due ${calmPosts ? schoolShortDate(item.dueDate) : new Date(item.dueDate).toLocaleDateString()}`}
                              variant="default"
                              size="sm"
                            />
                          ) : null}
                        </View>

                        <Text
                          style={[styles.classworkTitle, { color: theme.colors.text, fontSize: font(16) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {item.title}
                        </Text>

                        {Boolean(item.description) && (
                          <Text
                            style={[
                              styles.classworkDescription,
                              { color: theme.colors.textSecondary, fontSize: font(13), marginBottom: s(spacing.md) },
                            ]}
                            numberOfLines={2}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {item.description}
                          </Text>
                        )}

                        <View
                          style={[
                            styles.classworkFooter,
                            { borderTopColor: theme.colors.border, paddingTop: s(spacing.sm) },
                          ]}
                        >
                          <View style={[styles.footerInfoRow, { gap: s(spacing.sm) }]}>
                            {item.maxPoints && (
                              <Text
                                style={[styles.ptsText, { color: theme.colors.textSecondary, fontSize: font(12) }]}
                                maxFontSizeMultiplier={maxFontSizeMultiplier}
                              >
                                {item.maxPoints} Points
                              </Text>
                            )}
                            {Boolean(item.attachments && item.attachments.length > 0) && (
                              <View style={[styles.attCount, { gap: 4 }]}>
                                <Paperclip size={s(13)} color={theme.colors.textSecondary} />
                                <Text
                                  style={[styles.ptsText, { color: theme.colors.textSecondary, fontSize: font(12) }]}
                                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                                >
                                  {item.attachments!.length} files
                                </Text>
                              </View>
                            )}
                          </View>

                          <Text
                            style={[styles.submissionActionPrompt, { color: theme.colors.primary, fontSize: font(12) }]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {item.labAssignmentId ? 'Open Practical Lab' : item.type === 'MATERIAL' ? 'View Details' : submission ? 'View Submission' : 'Turn In & Submit'} &rarr;
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  }}</PagedContent>
                )}
              </View>
            )}

            {/* ==================== TAB 3: PEOPLE ==================== */}
            {activeTab === 'PEOPLE' && (
              <View>
                {/* Instructor Section */}
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: theme.colors.text, fontSize: font(16), marginBottom: s(spacing.sm) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  Course Instructor
                </Text>
                <View
                  style={[
                    styles.personCard,
                    {
                      backgroundColor: theme.colors.card,
                      borderColor: theme.colors.border,
                      borderRadius: radius.lg,
                      padding: s(spacing.md),
                      marginBottom: s(spacing.lg),
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.authorAvatar,
                      {
                        backgroundColor: theme.colors.primary,
                        width: s(40),
                        height: s(40),
                        borderRadius: radius.full,
                        marginRight: s(spacing.sm),
                      },
                    ]}
                  >
                    <Text style={[styles.avatarLetter, { fontSize: font(15) }]}>
                      {getInitials(people?.instructor?.name)}
                    </Text>
                  </View>
                  <View style={styles.authorMeta}>
                    <Text
                      style={[styles.personName, { color: theme.colors.text, fontSize: font(14) }]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      {people?.instructor?.name || 'Professor'}
                    </Text>
                    <Text
                      style={[styles.personEmail, { color: theme.colors.textSecondary, fontSize: font(12), marginTop: 2 }]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      {people?.instructor?.email || 'instructor@cdm.edu.ph'}
                    </Text>
                  </View>
                  <Badge label={calmPosts ? 'Faculty' : 'FACULTY'} variant="primary" size="sm" />
                </View>
                {isIcs && course && !course.isArchived && people?.instructor && (
                  <Button
                    title="Message instructor"
                    icon={MessageSquare}
                    variant="outline"
                    onPress={() => router.push({ pathname: '/student/feature', params: { feature: 'instructor-message', courseId } })}
                  />
                )}

                {/* Classmates Section */}
                <View style={[styles.classmatesHeader, { marginTop: s(spacing.md), marginBottom: s(spacing.sm) }]}>
                  <Text
                    style={[styles.sectionHeading, { color: theme.colors.text, fontSize: font(16), marginBottom: 0 }]}
                    maxFontSizeMultiplier={maxFontSizeMultiplier}
                  >
                    Classmates
                  </Text>
                  <Badge label={`${people?.totalEnrolled ?? 0} Enrolled`} variant="default" size="sm" />
                </View>

                {(!people?.students || people.students.length === 0) ? (
                  <Card
                    style={[
                      styles.emptyCard,
                      {
                        padding: s(spacing.xxxl),
                        borderRadius: radius.lg,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <Users size={s(40)} color={theme.colors.textSecondary} />
                    <Text
                      style={[
                        styles.emptyTitle,
                        { color: theme.colors.text, fontSize: font(16), lineHeight: font(22) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      No Classmates Enrolled
                    </Text>
                    <Text
                      style={[
                        styles.emptySubtitle,
                        { color: theme.colors.textSecondary, fontSize: font(13), lineHeight: font(19) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      Class roster will update as students enroll and receive approval.
                    </Text>
                  </Card>
                ) : (
                  <PagedContent items={people.students}>{(student) => (
                    <View
                      key={student.id}
                      style={[
                        styles.personCard,
                        {
                          backgroundColor: theme.colors.card,
                          borderColor: calmPosts ? 'transparent' : theme.colors.border,
                          borderRadius: calmPosts ? 16 : radius.md,
                          padding: s(spacing.md),
                          marginBottom: s(spacing.sm),
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.studentAvatar,
                          {
                            backgroundColor: theme.colors.surfaceAlt,
                            width: s(38),
                            height: s(38),
                            borderRadius: radius.full,
                            marginRight: s(spacing.sm),
                          },
                        ]}
                      >
                        <Text
                          style={[styles.studentAvatarText, { color: theme.colors.text, fontSize: font(13) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {getInitials(student.name)}
                        </Text>
                      </View>
                      <View style={styles.authorMeta}>
                        <Text
                          style={[styles.personName, { color: theme.colors.text, fontSize: font(14) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {student.name}
                        </Text>
                        <Text
                          style={[styles.personEmail, { color: theme.colors.textSecondary, fontSize: font(12), marginTop: 2 }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {student.studentNumber !== 'N/A' ? student.studentNumber : student.email}
                        </Text>
                      </View>
                    </View>
                  )}</PagedContent>
                )}
              </View>
            )}

            {/* ==================== TAB 4: GRADES ==================== */}
            {activeTab === 'GRADES' && (
              <View>
                {/* Course Standing Summary Card */}
                <View
                  style={[
                    styles.courseGradeSummaryCard,
                    {
                      backgroundColor: theme.colors.card,
                      borderColor: calmPosts ? 'transparent' : theme.colors.border,
                      borderRadius: calmPosts ? 16 : radius.xl,
                      padding: s(spacing.xl),
                      marginBottom: s(spacing.xl),
                    },
                  ]}
                >
                  <View style={[styles.gradeSummaryTop, { marginBottom: s(spacing.lg) }]}>
                    <View>
                      <Text
                        style={[
                          styles.gradeSummaryLabel,
                          { color: theme.colors.textSecondary, fontSize: font(11) },
                        ]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {calmPosts ? 'Course standing' : 'ESTIMATED COURSE STANDING'}
                      </Text>
                      <Text
                        style={[
                          styles.courseGradePercentage,
                          { color: theme.colors.primary, fontSize: font(32) },
                        ]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {(() => {
                          const avg = grades?.summary?.averagePercentage;
                          if (avg !== null && avg !== undefined) return `${avg}%`;
                          if (grades?.summary && grades.summary.totalPossiblePoints > 0) {
                            return `${Math.round((grades.summary.totalEarnedPoints / grades.summary.totalPossiblePoints) * 100)}%`;
                          }
                          return 'In Progress';
                        })()}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.gradePointBox,
                        {
                          backgroundColor: `${theme.colors.primary}18`,
                          paddingHorizontal: s(spacing.md),
                          minWidth: s(72),
                          height: s(60),
                          borderRadius: radius.lg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.gradePointText,
                          { color: theme.colors.primary, fontSize: font(22) },
                        ]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {(() => {
                          let avg = grades?.summary?.averagePercentage;
                          if ((avg === null || avg === undefined) && grades?.summary && grades.summary.totalPossiblePoints > 0) {
                            avg = Math.round((grades.summary.totalEarnedPoints / grades.summary.totalPossiblePoints) * 100);
                          }
                          const gp = grades?.summary?.gradePoint ?? percentToGradePoint(avg);
                          return gp !== null ? (grades?.summary?.gradePointFormatted || formatGradePoint(gp)) : '—';
                        })()}
                      </Text>
                      {(() => {
                        let avg = grades?.summary?.averagePercentage;
                        if ((avg === null || avg === undefined) && grades?.summary && grades.summary.totalPossiblePoints > 0) {
                          avg = Math.round((grades.summary.totalEarnedPoints / grades.summary.totalPossiblePoints) * 100);
                        }
                        const gp = grades?.summary?.gradePoint ?? percentToGradePoint(avg);
                        const remark = grades?.summary?.remark || (gp !== null ? getGradeRemark(gp) : '');
                        return remark ? (
                          <Text
                            style={[
                              styles.gradeRemarkSub,
                              { color: isPassing(gp) ? theme.colors.primary : theme.colors.danger, fontSize: font(10) },
                            ]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {remark}
                          </Text>
                        ) : null;
                      })()}
                    </View>
                  </View>

                  <View
                    style={[
                      styles.gradeMetricsRow,
                      { borderTopColor: theme.colors.border, paddingTop: s(spacing.md) },
                    ]}
                  >
                    <View style={styles.metricItem}>
                      <Text
                        style={[styles.metricNum, { color: theme.colors.text, fontSize: font(16) }]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {grades?.summary?.totalEarnedPoints ?? 0} / {grades?.summary?.totalPossiblePoints ?? 0}
                      </Text>
                      <Text
                        style={[styles.metricLabel, { color: theme.colors.textSecondary, fontSize: font(11), marginTop: 2 }]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        Points Earned
                      </Text>
                    </View>
                    <View style={[styles.metricDivider, { backgroundColor: theme.colors.border }]} />
                    <View style={styles.metricItem}>
                      <Text
                        style={[styles.metricNum, { color: theme.colors.success, fontSize: font(16) }]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {grades?.summary?.gradedCount ?? 0}
                      </Text>
                      <Text
                        style={[styles.metricLabel, { color: theme.colors.textSecondary, fontSize: font(11), marginTop: 2 }]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        Graded
                      </Text>
                    </View>
                    <View style={[styles.metricDivider, { backgroundColor: theme.colors.border }]} />
                    <View style={styles.metricItem}>
                      <Text
                        style={[styles.metricNum, { color: theme.colors.danger, fontSize: font(16) }]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        {grades?.summary?.missingCount ?? 0}
                      </Text>
                      <Text
                        style={[styles.metricLabel, { color: theme.colors.textSecondary, fontSize: font(11), marginTop: 2 }]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        Missing
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Itemized Grade List */}
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: theme.colors.text, fontSize: font(16), marginBottom: s(spacing.md) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  Course Assessments
                </Text>

                {(!grades?.items || grades.items.length === 0) ? (
                  <Card style={{ borderRadius: radius.lg, borderColor: theme.colors.border }}>
                    {/* Card pads children in an inner view, so center them in our own. */}
                    <View style={[styles.emptyCard, { paddingHorizontal: s(spacing.sm), paddingVertical: s(spacing.xl) }]}>
                    <Award size={s(40)} color={theme.colors.textSecondary} />
                    <Text
                      style={[
                        styles.emptyTitle,
                        { color: theme.colors.text, fontSize: font(16), lineHeight: font(22) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      No Evaluated Items
                    </Text>
                    <Text
                      style={[
                        styles.emptySubtitle,
                        { color: theme.colors.textSecondary, fontSize: font(13), lineHeight: font(19) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      Grades for assignments and quizzes in this course will be listed here.
                    </Text>
                    </View>
                  </Card>
                ) : (
                  <PagedContent items={grades.items}>{(item) => (
                    <View
                      key={item.id}
                      style={[
                        styles.gradeItemCard,
                        {
                          backgroundColor: theme.colors.card,
                          borderColor: calmPosts ? 'transparent' : theme.colors.border,
                          borderRadius: calmPosts ? 16 : radius.lg,
                          padding: s(spacing.md),
                          marginBottom: s(spacing.sm),
                        },
                      ]}
                    >
                      <View style={[styles.gradeItemHeader, { marginBottom: s(spacing.sm) }]}>
                        <View style={{ flex: 1, marginRight: s(spacing.sm) }}>
                          <Text
                            style={[styles.gradeItemTitle, { color: theme.colors.text, fontSize: font(15) }]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={[styles.gradeItemType, { color: theme.colors.textSecondary, fontSize: font(12), marginTop: 2 }]}
                            maxFontSizeMultiplier={maxFontSizeMultiplier}
                          >
                            {calmPosts
                              ? `${item.type.charAt(0)}${item.type.slice(1).toLowerCase()}${item.dueDate ? ` · Due ${schoolShortDate(item.dueDate)}` : ''}`
                              : `${item.type} ${item.dueDate ? `• Due ${new Date(item.dueDate).toLocaleDateString()}` : ''}`}
                          </Text>
                        </View>
                        <Badge
                          label={calmPosts ? item.status.charAt(0) + item.status.slice(1).toLowerCase() : item.status}
                          variant={item.status === 'GRADED' ? 'success' : item.status === 'MISSING' ? 'danger' : 'info'}
                          size="sm"
                        />
                      </View>

                      <View
                        style={[
                          styles.scoreBadgeBox,
                          {
                            backgroundColor: theme.colors.surfaceAlt,
                            borderRadius: radius.sm,
                            paddingHorizontal: s(spacing.md),
                            paddingVertical: s(spacing.xs),
                          },
                        ]}
                      >
                        <Text
                          style={[styles.scoreTitle, { color: theme.colors.textSecondary, fontSize: font(11) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          Score
                        </Text>
                        <Text
                          style={[styles.scoreResult, { color: theme.colors.text, fontSize: font(13) }]}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                        >
                          {item.score !== null ? `${item.score} / ${item.maxPoints}` : `— / ${item.maxPoints}`}
                        </Text>
                      </View>
                    </View>
                  )}</PagedContent>
                )}
              </View>
            )}
          </>
        )}
      </View>

      {activeTab === 'GRADES' && !!grades && <View style={{ padding: 20 }}><Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: 18, fontWeight: '700', marginBottom: 12 }}>Instructor feedback</Text>{grades.feedback.length ? <PagedContent items={grades.feedback}>{feedback => <View key={feedback.id} style={{ marginBottom: 20 }}><Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '600' }}>{feedback.senderName}</Text><Text style={{ color: theme.colors.textSecondary, fontSize: 14, lineHeight: 21 }}>{calmPosts ? schoolShortDateTime(feedback.createdAt) : new Date(feedback.createdAt).toLocaleString()}</Text><Text style={{ color: theme.colors.text, fontSize: 16, lineHeight: 24, marginTop: 8 }}>{feedback.content}</Text></View>}</PagedContent> : <Text style={{ color: theme.colors.textSecondary, fontSize: 16, lineHeight: 24 }}>No private feedback has been posted yet. Check back after your instructor reviews your work.</Text>}</View>}
    </Screen>
  );
  if (isIte) {
    const iteTitle = iteStudentTabs.find(entry => entry.id === activeTab)?.label;
    return <IteCourseShell title={iteTitle || 'Course'} onBack={() => {
      if (router.canGoBack()) router.back();
      else router.replace('/student/(tabs)/courses');
    }}>{content}</IteCourseShell>;
  }
  if (!isIcs) return content;
  const headerTitle = activeTab === 'STREAM' && requestedAnnouncement && course ? course.title : icsTabs.find(entry => entry.id === activeTab)?.label;
  return <IcsCourseShell title={headerTitle || 'Course'} onBack={() => {
    if (router.canGoBack()) router.back();
    else router.replace('/student/(tabs)/courses');
  }}>{content}</IcsCourseShell>;
}

const incumbentStyles = StyleSheet.create({
  icsStreamCard: { flexDirection: 'row', alignItems: 'flex-start' },
  icsAuthorIcon: { paddingTop: 2 },
  icsAuthorMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  icsTimestamp: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  icsScreenInner: { width: '100%', maxWidth: 900, alignSelf: 'center' },
  screenInner: {
    paddingBottom: 40,
  },
  headerBadgeGroup: {
    flexDirection: 'row',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    minHeight: TOUCH_TARGET ?? 44,
  },
  tabLabel: {},
  mainTabContent: {
    flex: 1,
  },
  loadingContainer: {
    paddingVertical: 12,
  },
  broadcastSection: {},
  broadcastCard: {
    borderWidth: 1,
  },
  broadcastCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  broadcastTimestamp: {},
  broadcastMessage: {
    fontWeight: '600',
    marginBottom: 4,
  },
  broadcastSender: {},
  sectionHeading: {
    fontWeight: '700',
  },
  streamCard: {
    borderWidth: 1,
  },
  streamCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorAvatar: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  authorMeta: {
    flex: 1,
  },
  authorName: {
    fontWeight: '700',
  },
  annTimestamp: {},
  annContent: {},
  filterScrollView: {
    flexDirection: 'row',
    flexGrow: 0,
    flexShrink: 0,
  },
  filterPill: {
    borderWidth: 1,
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterPillText: {},
  classworkCard: {
    borderWidth: 1,
  },
  classworkCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  classworkTitle: {
    fontWeight: '700',
    marginBottom: 4,
  },
  classworkDescription: {
    lineHeight: 18,
  },
  classworkFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  footerInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ptsText: {
    fontWeight: '500',
  },
  attCount: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  submissionActionPrompt: {
    fontWeight: '700',
  },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  personName: {
    fontWeight: '700',
  },
  personEmail: {},
  classmatesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  studentAvatar: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  studentAvatarText: {
    fontWeight: '700',
  },
  courseGradeSummaryCard: {
    borderWidth: 1,
  },
  gradeSummaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gradeSummaryLabel: {
    fontWeight: '700',
    letterSpacing: 1,
  },
  courseGradePercentage: {
    fontWeight: '900',
    marginTop: 4,
  },
  gradePointBox: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradePointText: {
    fontWeight: '900',
  },
  gradeRemarkSub: {
    fontWeight: '700',
    marginTop: -2,
  },
  gradeMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  metricItem: {
    alignItems: 'center',
  },
  metricNum: {
    fontWeight: '800',
  },
  metricLabel: {},
  metricDivider: {
    width: 1,
    height: 24,
  },
  gradeItemCard: {
    borderWidth: 1,
  },
  gradeItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  gradeItemTitle: {
    fontWeight: '700',
  },
  gradeItemType: {},
  scoreBadgeBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scoreTitle: {
    fontWeight: '600',
  },
  scoreResult: {
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
  },
  emptyTitle: {
    fontWeight: '600',
    marginTop: 10,
  },
  emptySubtitle: {
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  modalSection: {},
  modalSectionHeading: {
    fontWeight: '700',
    letterSpacing: 1,
  },
  modalPrompt: {},
  modalMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  modalMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalMetaText: {
    fontWeight: '500',
  },
  attItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  attFileName: {
    flex: 1,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  feedbackTitle: {
    fontWeight: '700',
  },
  feedbackSubtitle: {},
  dropZone: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropZoneText: {},
  uploadedFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  uploadedFileName: {
    flex: 1,
    fontWeight: '500',
  },
  pickerActionsRow: {
    flexDirection: 'row',
  },
  pickerBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: TOUCH_TARGET ?? 44,
  },
  pickerBtnText: {
    fontWeight: '600',
  },
  gradedNoticeBox: {
    alignItems: 'center',
  },
  gradedNoticeText: {
    fontWeight: '600',
  },
});

const styles = incumbentStyles;
const icsStyles = StyleSheet.create({
  "filterScrollView": {
    "flexGrow": 0,
    "flexShrink": 0
  },
  "broadcastCard": {
    "borderRadius": 22
  },
  "classworkCard": {
    "borderRadius": 22
  },
  "courseGradeSummaryCard": {
    "borderRadius": 22
  },
  "dropZone": {
    "borderRadius": 22
  },
  "feedbackBox": {
    "borderRadius": 22
  },
  "gradeItemCard": {
    "borderRadius": 22
  },
  "personCard": {
    "borderRadius": 22
  },
  "streamCard": {
    "borderRadius": 22
  },
  "tabBtn": {
    "minHeight": 48,
    "paddingHorizontal": 16
  },
  "filterPill": {
    "minHeight": 48,
    "paddingHorizontal": 16
  },
  "classworkTitle": {
    "fontSize": 16,
    "lineHeight": 24
  },
  "screenInner": {
    "width": "100%",
    "maxWidth": 900,
    "alignSelf": "center"
  }
});

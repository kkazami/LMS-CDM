import React, { useState } from 'react';
import { Text } from '../ui/Text';
import { CourseCover } from './CourseCover';
import { CourseCoverEditor } from './CourseCoverEditor';
import { StyleSheet, View } from 'react-native';
import { SurfacePressable as Pressable } from '../motion/SurfacePressable';
import { LinearGradient } from 'expo-linear-gradient';
import { BookOpen, ChevronDown, ChevronRight, ChevronUp, MapPin, Users } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import type { MobileCourse } from '@lms/types';
import { useTheme } from '../../hooks/useTheme';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { useQueryClient } from '@tanstack/react-query';
import { ActionMenu } from '../ui/ActionMenu';
import { ClassDetailsSheet } from '../teacher/ClassDetailsSheet';

export function IcsCourseCard({ course, teacher, index, count, saving, onMove, editing = true, progress, category }: {
  course: MobileCourse; teacher: boolean; index: number; count: number; saving: boolean; onMove: (index: number, direction: number) => void;
  /** ICS v2 hides reorder and cover controls until the list is in Edit mode. */
  editing?: boolean;
  /** Dated classwork done vs. total for this course (students). */
  progress?: { done: number; total: number };
  /** Program and year level, e.g. "BSIT · 3rd year". */
  category?: string;
}) {
  const { isIcsV2 } = useMobilePresentation();
  const showEditControls = !isIcsV2 || editing;
  const theme = useTheme(), router = useRouter();
  const path = `/${teacher ? 'teacher' : 'student'}/courses/${course.id}`;
  const accent = theme.isDark ? '#FFAE79' : '#B84400';
  const [editingCover, setEditingCover] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const client = useQueryClient();
  function open(tab?: string) { router.push((path + (tab ? `?${teacher ? 'initialTab' : 'tab'}=${tab}` : '')) as never); }
  return <View style={[styles.card, isIcsV2 && styles.cardV2, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open course ${course.title}`} onPress={() => open()}>
      <View style={[styles.heading, isIcsV2 && styles.headingV2]}>
        <CourseCover value={course.mobileCoverImage || course.coverImage} contentPosition={!course.mobileCoverImage && course.coverImage?.startsWith('/course-banners/') ? 'right center' : undefined} style={styles.thumbnail} fallback={
            <LinearGradient colors={index % 3 === 0 ? ['#3D1976', '#160B29'] : index % 3 === 1 ? ['#154638', '#071C16'] : ['#243B4B', '#0E1821']} style={[StyleSheet.absoluteFill, styles.placeholder]}><BookOpen size={25} color="#FFFFFF" aria-hidden /></LinearGradient>
          } />
        <View style={styles.headingText}>
          <Text style={[styles.courseCode, { color: accent }]}>{course.courseCode || course.code}{course.section ? ` · ${course.section}` : ''}</Text>
          <Text style={[styles.title, { color: theme.colors.text }]}>{course.title}</Text>
          {!!category && <Text style={[styles.detail, { color: theme.colors.textSecondary }]}>{category}</Text>}
          {teacher && course.pendingWorkCount > 0 && <Text style={[styles.detail, { color: theme.colors.textSecondary }]}>{course.pendingWorkCount} to grade</Text>}
        </View>
        <ChevronRight size={18} color={accent} aria-hidden />
      </View>
    </Pressable>
    <View style={[styles.body, isIcsV2 && !showEditControls && styles.bodyV2]}>
      <View style={styles.metadata}><Users size={15} color={theme.colors.textSecondary} /><Text style={[styles.detail, { color: theme.colors.textSecondary, flex: 1 }]}>{teacher ? `${course.enrolledCount ?? 0} enrolled students` : course.instructorName || 'Instructor to be assigned'}</Text>
        {teacher && isIcsV2 && <ActionMenu accessibilityLabel={`More actions for ${course.title}`} title={course.title} items={[
          { label: 'Edit class', onPress: () => setEditingDetails(true) },
          { label: 'Customize cover', onPress: () => setEditingCover(true) },
        ]} />}
      </View>
      {!!course.room && <View style={styles.metadata}><MapPin size={15} color={theme.colors.textSecondary} /><Text style={[styles.detail, { color: theme.colors.textSecondary }]}>{course.room}</Text></View>}
      {isIcsV2 && !teacher && progress && progress.total > 0 && <View accessible accessibilityLabel={`${progress.done} of ${progress.total} classwork done`} style={styles.progress}>
        <View style={styles.progressLabel}>
          <Text style={[styles.detail, { color: theme.colors.textSecondary }]}>Classwork</Text>
          <Text style={[styles.detail, { color: theme.colors.text, fontWeight: '600' }]}>{progress.done} of {progress.total} done</Text>
        </View>
        <View style={[styles.track, { backgroundColor: theme.colors.cardSecondary }]}>
          <View style={[styles.fill, { width: `${Math.round((progress.done / progress.total) * 100)}%`, backgroundColor: theme.colors.primary }]} />
        </View>
      </View>}
      {(!isIcsV2 || showEditControls) && <View style={[styles.footer, { borderColor: theme.colors.border }]}>
        {!isIcsV2 && <View style={styles.links}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Classwork for ${course.title}`} style={styles.link} onPress={() => open('CLASSWORK')}><Text style={[styles.detail, { color: theme.colors.textSecondary }]}>Classwork</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`${teacher ? 'Gradebook' : 'Grades'} for ${course.title}`} style={styles.link} onPress={() => open(teacher ? 'GRADEBOOK' : 'GRADES')}><Text style={[styles.detail, { color: theme.colors.textSecondary }]}>{teacher ? 'Gradebook' : 'Grades'}</Text></Pressable>
        </View>}
        {showEditControls && <View style={styles.links}>{[-1, 1].map(direction => {
          const disabled = saving || index + direction < 0 || index + direction >= count;
          const Icon = direction < 0 ? ChevronUp : ChevronDown;
          return <Pressable key={direction} accessibilityRole="button" accessibilityState={{ disabled }} accessibilityLabel={`Move ${course.title} ${direction < 0 ? 'up' : 'down'}`} disabled={disabled} onPress={() => onMove(index, direction)} style={[styles.move, { opacity: disabled ? 0.3 : 1, backgroundColor: theme.colors.cardSecondary }]}><Icon size={15} color={theme.colors.textSecondary} /></Pressable>;
        })}</View>}
        {!isIcsV2 && <Pressable accessibilityRole="button" accessibilityLabel={`Go to course ${course.title}`} style={[styles.link, styles.go]} onPress={() => open()}><Text style={[styles.detail, { color: accent }]}>Go to Course</Text><ChevronRight size={15} color={accent} /></Pressable>}
      </View>}
      {teacher && showEditControls && <Pressable accessibilityRole="button" accessibilityLabel={`Customize cover for ${course.title}`} style={[styles.link, { minHeight: 48 }]} onPress={() => setEditingCover(true)}><Text style={[styles.detail, { color: accent }]}>Customize class cover</Text></Pressable>}
    </View>
    {editingCover && <CourseCoverEditor course={course} onClose={() => setEditingCover(false)} />}
    {teacher && <ClassDetailsSheet courseId={course.id} courseTitle={course.title} visible={editingDetails} onClose={() => setEditingDetails(false)}
      onSaved={() => { void client.invalidateQueries({ queryKey: ['ics-dashboard'] }); }} />}
  </View>;
}
const styles = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', marginBottom: 16 },
  cardV2: { marginBottom: 12 },
  headingV2: { paddingTop: 14, paddingBottom: 10 },
  bodyV2: { paddingBottom: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  thumbnail: { width: 58, height: 64, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1, minWidth: 0, gap: 4 },
  courseCode: { fontSize: 12, lineHeight: 19, fontWeight: '600' },
  title: { fontSize: 16, lineHeight: 24, fontWeight: '700' },
  body: { paddingHorizontal: 16 },
  metadata: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 7 },
  detail: { fontSize: 13, lineHeight: 20, flexShrink: 1 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 10, paddingVertical: 5, gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  link: { minWidth: 48, minHeight: 48, justifyContent: 'center' },
  go: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  progress: { marginTop: 4, marginBottom: 6, gap: 6 },
  progressLabel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  move: { width: 48, height: 48, marginVertical: 4, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

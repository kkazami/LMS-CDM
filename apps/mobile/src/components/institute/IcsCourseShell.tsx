import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, GraduationCap, MapPin, Pencil, UserRound, type LucideIcon } from 'lucide-react-native';
import { classCategory } from '../../lib/class-groups';
import { LinearGradient } from 'expo-linear-gradient';
import type { CourseDetail } from '@lms/types';
import { CourseCover } from './CourseCover';
import { IcsHeader } from './IcsHeader';
import { Text } from '../ui/Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { IcsCourseTabBar } from '../navigation/IcsTabBar';
import { MoreMenuDrawer } from '../navigation/MoreMenuDrawer';
import { ChatbotFAB } from '../chatbot/ChatbotFAB';
import { useTheme } from '../../hooks/useTheme';
import { useMobilePresentation } from '../presentation/MobilePresentation';

export function IcsCourseShell({ title, onBack, teacher = false, children }: {
  title: string; onBack: () => void; teacher?: boolean; children: React.ReactNode;
}) {
  const theme = useTheme();
  return <MoreMenuDrawer role={teacher ? 'TEACHER' : 'STUDENT'}>
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <IcsHeader teacher={teacher} title={title} onBack={onBack} />
      {children}
      <IcsCourseTabBar teacher={teacher} />
      <ChatbotFAB />
    </View>
  </MoreMenuDrawer>;
}

export function IcsCourseBanner({ course, pendingWork, onPendingWork, onEdit }: {
  course: CourseDetail; pendingWork?: number; onPendingWork?: () => void;
  /** Instructors: opens the class editor (year level and program). */
  onEdit?: () => void;
}) {
  const details = [
    { Icon: GraduationCap, label: classCategory(course) },
    { Icon: BookOpen, label: course.section },
    { Icon: MapPin, label: course.room },
    { Icon: UserRound, label: course.instructorName },
  ];
  return <View style={styles.banner} testID="course-page-header">
    <CourseCover value={course.coverImage || course.mobileCoverImage} style={StyleSheet.absoluteFill} fallback={null} />
    <LinearGradient colors={['#030809DC', '#060C1280', '#060C1233']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} aria-hidden />
    {onEdit && <SurfacePressable accessibilityRole="button" accessibilityLabel="Edit class" onPress={onEdit} style={styles.edit}>
      <Pencil color="#FFFFFF" size={14} aria-hidden /><Text style={styles.detailText}>Edit</Text>
    </SurfacePressable>}
    <Text accessibilityRole="header" style={[styles.title, onEdit && { paddingRight: 72 }]}>{course.title}</Text>
    <Text style={styles.subtitle}>{[course.code, course.subject].filter(Boolean).join(' · ')}</Text>
    {!!course.courseCode && course.courseCode !== course.code && <Text style={styles.code}>{course.courseCode}</Text>}
    <View style={styles.metadata}>
      {details.map(({ Icon, label }) => label && <View key={label + Icon.displayName} style={styles.detail}><Icon color="#FFFFFF" size={13} /><Text style={styles.detailText}>{label}</Text></View>)}
    </View>
    {pendingWork !== undefined && (pendingWork > 0
      ? <SurfacePressable accessibilityRole="button" onPress={onPendingWork} style={[styles.status, { minHeight: 44 }]}>
          <ClipboardCheck color="#FCD34D" size={14} /><Text style={styles.detailText}>{pendingWork} Pending Work</Text>
        </SurfacePressable>
      : <View style={styles.status}><CheckCircle2 color="#6EE7B7" size={14} /><Text style={styles.detailText}>No Pending Work</Text></View>)}
  </View>;
}

export type IcsCourseTab<T extends string> = { id: T; label: string; Icon: LucideIcon; accessibilityLabel?: string };

export function IcsCourseNavigation<T extends string>({ tabs, active, onSelect, counts }: {
  tabs: IcsCourseTab<T>[]; active: T; onSelect: (tab: T) => void; counts?: Partial<Record<T, number>>;
}) {
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const { width } = useWindowDimensions();
  const [showLabels, setShowLabels] = useState(false);
  // ICS v2: show soft edge fades + a chevron when more tabs are off-screen.
  const [edges, setEdges] = useState({ left: false, right: false });
  const viewport = useRef(0), content = useRef(0), offset = useRef(0);
  const updateEdges = () => {
    const left = offset.current > 4;
    const right = offset.current + viewport.current < content.current - 4;
    setEdges(previous => previous.left === left && previous.right === right ? previous : { left, right });
  };
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const positions = useRef<Partial<Record<T, number>>>({});
  const index = tabs.findIndex(tab => tab.id === active);
  // ICS v2: always show labels and let the row scroll, like an iOS segmented strip.
  const canToggle = !isIcsV2 && width < tabs.length * 112;
  const labeled = !canToggle || showLabels;
  const scrollWidth = width - (canToggle ? 44 : 0);
  useEffect(() => {
    const position = labeled ? positions.current[active] : index * 48;
    if (position !== undefined) scroller.current?.scrollTo({ x: Math.max(0, position - scrollWidth / 2 + 24), animated: false });
  }, [active, index, labeled, scrollWidth]);
  return <View style={[styles.tabBar, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }, isIcsV2 && { backgroundColor: theme.colors.background, borderBottomWidth: StyleSheet.hairlineWidth }]}>
    {canToggle && <SurfacePressable accessibilityRole="button" accessibilityLabel={labeled ? 'Show icons only' : 'Show tab labels'} accessibilityState={{ expanded: labeled }} onPress={() => setShowLabels(value => !value)} style={styles.labelToggle}>
      {labeled ? <ChevronLeft size={16} color={theme.colors.textSecondary} /> : <ChevronRight size={16} color={theme.colors.textSecondary} />}
    </SurfacePressable>}
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={isIcsV2 ? { flexGrow: 1, paddingHorizontal: 4 } : { flexGrow: 1 }}
      scrollEventThrottle={32}
      onLayout={event => { viewport.current = event.nativeEvent.layout.width; updateEdges(); }}
      onContentSizeChange={width => { content.current = width; updateEdges(); }}
      onScroll={event => { offset.current = event.nativeEvent.contentOffset.x; updateEdges(); }}>
      {tabs.map(({ id, label, Icon, accessibilityLabel }) => {
        const selected = id === active;
        const count = counts?.[id] || 0;
        const color = selected ? theme.isDark ? '#FFAE79' : '#B84400' : theme.colors.textSecondary;
        return <SurfacePressable key={id} accessibilityRole="tab" accessibilityLabel={accessibilityLabel || `${label} tab`} accessibilityHint={count ? `${count} pending` : undefined} accessibilityState={{ selected }} onPress={() => onSelect(id)}
          onLayout={event => { positions.current[id] = event.nativeEvent.layout.x; }}
          style={[styles.tab, labeled && styles.labeledTab, isIcsV2 && styles.tabV2, { borderBottomColor: !isIcsV2 && selected ? theme.colors.primary : 'transparent' }]}>
          {/* v2: the underline hugs the label instead of the whole (stretchable) tab. */}
          {isIcsV2 && selected && <View pointerEvents="none" style={[styles.underlineV2, { backgroundColor: theme.colors.primary }]} />}
          {!isIcsV2 && <Icon size={18} color={color} />}
          {labeled && <Text style={{ color: isIcsV2 && !selected ? theme.colors.textSecondary : color, fontSize: isIcsV2 ? 15 : 13, fontWeight: selected ? (isIcsV2 ? '600' : '700') : '500' }}>{label}</Text>}
          {count > 0 && <Text style={styles.pendingCount}>{count > 99 ? '99+' : count}</Text>}
        </SurfacePressable>;
      })}
    </ScrollView>
    {isIcsV2 && edges.left && <LinearGradient pointerEvents="none" colors={[theme.colors.background, `${theme.colors.background}00`]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.edge, { left: 0 }]} />}
    {isIcsV2 && edges.right && <SurfacePressable accessibilityRole="button" accessibilityLabel="Show more course sections"
      onPress={() => scroller.current?.scrollTo({ x: offset.current + viewport.current * 0.7, animated: true })} style={styles.moreTabs}>
      <LinearGradient pointerEvents="none" colors={[`${theme.colors.background}00`, theme.colors.background, theme.colors.background]} locations={[0, 0.5, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      <View><ChevronRight size={18} strokeWidth={2.4} color={theme.isDark ? '#FFAE79' : '#B84400'} /></View>
    </SurfacePressable>}
  </View>;
}

const styles = StyleSheet.create({
  banner: { margin: 14, borderRadius: 14, overflow: 'hidden', backgroundColor: '#1B2E3C', padding: 16, paddingVertical: 20 },
  title: { color: '#FFFFFF', fontSize: 20, lineHeight: 27, fontWeight: '800' },
  subtitle: { color: '#F1F5F9', fontSize: 13, lineHeight: 20, marginTop: 3 },
  code: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', backgroundColor: '#FFFFFF35', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start', marginTop: 11 },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 13 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  detailText: { color: '#F8FAFC', fontSize: 12, lineHeight: 18, flexShrink: 1 },
  edit: { position: 'absolute', top: 10, right: 10, zIndex: 1, minHeight: 36, minWidth: 44, borderRadius: 18, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF2E', borderWidth: 1, borderColor: '#FFFFFF40' },
  status: { marginTop: 9, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#FFFFFF30', backgroundColor: '#FFFFFF25', flexDirection: 'row', gap: 5, alignItems: 'center', alignSelf: 'flex-start' },
  tabBar: { flexDirection: 'row', flexGrow: 0, flexShrink: 0, borderBottomWidth: 1 },
  labelToggle: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  labeledTab: { flexDirection: 'row', gap: 7, paddingHorizontal: 13 },
  pendingCount: { position: 'absolute', right: 1, top: 1, backgroundColor: '#B42318', borderRadius: 8, color: '#FFFFFF', paddingHorizontal: 3, fontSize: 10 },
  edge: { position: 'absolute', top: 0, bottom: 1, width: 28 },
  moreTabs: { position: 'absolute', right: 0, top: 0, bottom: 1, width: 52, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 8 },
  tabV2: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 14, borderBottomWidth: 0 },
  underlineV2: { position: 'absolute', left: 14, right: 14, bottom: 0, height: 2.5, borderRadius: 2 },
  tab: { minWidth: 48, minHeight: 48, flex: 1, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2 },
});

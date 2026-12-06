import React, { useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { Flame, Mail, Phone, Trophy, X } from 'lucide-react-native';
import type { EnrolledStudent } from '@lms/types';
import { Text } from '../ui/Text';
import { SheetModal } from '../ui/SheetModal';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';

const ORANGE = '#F97316';

function initials(name: string) {
  return name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || '?';
}

/**
 * The LMS student mini profile (same card as the web UserMiniCard): cover
 * accent, avatar, name with level, role and student number, level progress,
 * streak, badges and contact details. Tap outside or the X to close.
 */
export function StudentMiniCard({ courseId, student: current, photo, onClose }: {
  courseId: string;
  student: EnrolledStudent | null | undefined;
  photo?: ImageSource | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  // Keep the last student while the card animates out.
  const last = useRef(current);
  if (current) last.current = current;
  const student = current ?? last.current;
  const api = useAuthStore(s => s.api);
  const profile = useQuery({
    queryKey: ['course-student-profile', courseId, student?.id],
    queryFn: () => api.courses.getStudentProfile(courseId, student!.id),
    enabled: !!current,
    staleTime: 60000,
  });
  const c = theme.colors;
  const data = profile.data;
  const progress = data?.progress;
  const cover = data?.coverColor || c.primary;
  const studentNumber = student?.studentNumber && student.studentNumber !== 'N/A' ? student.studentNumber : null;

  return (
    <SheetModal visible={!!current} onClose={onClose} placement="center" closeAccessibilityLabel="Close student profile">
      {student && <View accessibilityViewIsModal accessibilityLabel={`${student.name} mini profile`} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={[styles.cover, { backgroundColor: cover }]} />
        <View style={styles.body}>
          <View style={styles.topRow}>
            <View style={[styles.avatarRing, { backgroundColor: c.card, borderColor: `${ORANGE}4D` }]}>
              <View style={[styles.avatar, { backgroundColor: c.primary }]}>
                <Text style={styles.avatarText}>{initials(student.name)}</Text>
                {photo && <Image source={photo} contentFit="cover" style={StyleSheet.absoluteFill} />}
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close profile card" hitSlop={8} onPress={onClose} style={styles.close}>
              <X size={18} color={c.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.nameRow}>
            <Text numberOfLines={2} style={[styles.name, { color: c.text }]}>{student.name}</Text>
            {progress && <Text style={[styles.levelPill, { color: ORANGE, backgroundColor: `${ORANGE}1A` }]}>{progress.icon} Lv {progress.level}</Text>}
          </View>

          <View style={styles.metaRow}>
            <Text style={[styles.rolePill, { color: c.primary, backgroundColor: `${c.primary}1A` }]}>STUDENT</Text>
            {studentNumber && <><View style={[styles.dot, { backgroundColor: c.border }]} /><Text style={[styles.meta, { color: c.textSecondary }]}>{studentNumber}</Text></>}
            {!!data?.department && <><View style={[styles.dot, { backgroundColor: c.border }]} /><Text numberOfLines={1} style={[styles.meta, { color: c.textSecondary, flexShrink: 1 }]}>{data.department}</Text></>}
          </View>

          {profile.isPending ? <ActivityIndicator style={{ marginVertical: 18 }} color={c.textSecondary} />
            : progress ? <View style={[styles.stats, { backgroundColor: c.cardSecondary, borderColor: c.border }]}>
              <View style={styles.statsTop}>
                <Text style={[styles.statsLevel, { color: c.text }]}>Level {progress.level} · {progress.tier.toUpperCase()}</Text>
                <Text style={[styles.statsExp, { color: c.textSecondary }]}>{progress.currentLevelProgress} / {progress.expToNextLevel} EXP ({progress.progressPercent}%)</Text>
              </View>
              <View style={[styles.track, { backgroundColor: c.border }]}>
                <View style={[styles.fill, { width: `${progress.progressPercent}%` }]} />
              </View>
              <View style={styles.statsBottom}>
                <View style={styles.inline}><Flame size={14} color={ORANGE} fill={ORANGE} /><Text style={[styles.statText, { color: c.textSecondary }]}>{progress.streak} Day Streak</Text></View>
                <View style={styles.inline}><Trophy size={14} color="#F59E0B" /><Text style={[styles.statText, { color: c.textSecondary }]}>{progress.badgeCount} Badges</Text></View>
              </View>
            </View>
            : profile.isError ? <Text style={[styles.meta, { color: c.textSecondary, marginTop: 12 }]}>Level details could not load.</Text> : null}

          {(!!student.email || !!data?.phone) && <View style={styles.contact}>
            {!!student.email && <View style={styles.inline}><Mail size={14} color={c.textMuted} /><Text selectable numberOfLines={1} style={[styles.contactText, { color: c.textSecondary }]}>{student.email}</Text></View>}
            {!!data?.phone && <View style={styles.inline}><Phone size={14} color={c.textMuted} /><Text selectable style={[styles.contactText, { color: c.textSecondary }]}>{data.phone}</Text></View>}
          </View>}
        </View>
      </View>}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  cover: { height: 48 },
  body: { paddingHorizontal: 20, paddingBottom: 20 },
  topRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -26, marginBottom: 10 },
  avatarRing: { padding: 3, borderRadius: 40, borderWidth: 2 },
  avatar: { width: 60, height: 60, borderRadius: 30, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  close: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  name: { fontSize: 17, lineHeight: 23, fontWeight: '700', flexShrink: 1 },
  levelPill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  rolePill: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  dot: { width: 4, height: 4, borderRadius: 2 },
  meta: { fontSize: 12, lineHeight: 17 },
  stats: { marginTop: 14, padding: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 8 },
  statsTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  statsLevel: { fontSize: 12, fontWeight: '700' },
  statsExp: { fontSize: 11 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: ORANGE },
  statsBottom: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statText: { fontSize: 12, fontWeight: '600' },
  contact: { marginTop: 14, gap: 6 },
  contactText: { fontSize: 13, flexShrink: 1 },
});

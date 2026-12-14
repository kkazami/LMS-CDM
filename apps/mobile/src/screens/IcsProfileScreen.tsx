import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Award, Camera, ChevronRight, Flame, ImagePlus, Lock, Mail, BadgeCheck, CalendarDays, Trash2 } from 'lucide-react-native';
import type { AuthUser, GamificationProfile, MobileCourse, StudentBadge } from '@lms/types';
import { Text } from '../components/ui/Text';
import { IcsHeader } from '../components/institute/IcsHeader';
import { GroupedSection, ListRow } from '../components/ui/GroupedList';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { useCompanionStore } from '../stores/companion-store';
import { icsInk, icsTint, icsType, tapHaptic } from '../lib/ics-design';
import { API_BASE_URL } from '../lib/constants';
import { courseCoverSource, courseCoverUploadFile } from '../lib/course-cover';
import { showToast } from '../components/ui/AppDialog';

const PROGRAMS = ['BSIT', 'BSCPE'];
const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Irregular'];
const BANNER_COLORS = ['#1E88E5', '#E53935', '#43A047', '#FB8C00', '#8E24AA', '#00ACC1', '#3949AB', '#6D4C41'];
type ProfileUser = AuthUser & { bannerImageUrl?: string | null };

/** ICS profile: banner and photo, progress, the edit form, info, classes and policies (mirrors the web profile). */
export function IcsProfileScreen({ teacher }: { teacher: boolean }) {
  const theme = useTheme(), router = useRouter(), { width } = useWindowDimensions();
  const dark = theme.isDark, accent = icsInk(dark), tint = icsTint(dark);
  const api = useAuthStore(s => s.api), token = useAuthStore(s => s.token), setUser = useAuthStore(s => s.setUser);
  const user = useAuthStore(s => s.user) as ProfileUser | null;
  const companion = useCompanionStore(s => s.state);

  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [program, setProgram] = useState(user?.department ?? '');
  const [year, setYear] = useState(user?.yearLevel ?? '');
  const [color, setColor] = useState(user?.coverColor || BANNER_COLORS[0]);
  const [hex, setHex] = useState('');
  const [banner, setBanner] = useState<string | null>(user?.bannerImageUrl ?? null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<null | 'avatar' | 'banner'>(null);
  const [profile, setProfile] = useState<GamificationProfile | null>(null);
  const [badges, setBadges] = useState<StudentBadge[]>([]);
  const [courses, setCourses] = useState<MobileCourse[]>([]);

  // Fresh profile (banner image lives only on the server copy), progress, badges and classes.
  useEffect(() => {
    let live = true;
    void api.profile.get().then(res => {
      if (!live || !res?.user) return;
      const fresh = res.user as ProfileUser;
      setUser({ ...useAuthStore.getState().user!, ...fresh });
      setBanner(fresh.bannerImageUrl ?? null);
      if (fresh.coverColor) setColor(fresh.coverColor);
    }).catch(() => {});
    if (!teacher) {
      void api.gamification.getProfile().then(res => { if (live) setProfile(res.profile); }).catch(() => {});
      void api.gamification.getBadges().then(res => { if (live) setBadges(res.badges); }).catch(() => {});
    }
    void api.mobileDashboard.get().then(res => { if (live) setCourses(res.courses ?? []); }).catch(() => {});
    return () => { live = false; };
  }, [api, teacher, setUser]);

  const dirty = !!user && (name !== (user.name ?? '') || bio !== (user.bio ?? '') || phone !== (user.phone ?? '') || program !== (user.department ?? '')
    || year !== (user.yearLevel ?? '') || color !== (user.coverColor || BANNER_COLORS[0]) || banner !== (user.bannerImageUrl ?? null));
  const recent = useMemo(() => badges.filter(b => b.isUnlocked).sort((a, b) => Date.parse(b.earnedAt ?? '') - Date.parse(a.earnedAt ?? '')).slice(0, 6), [badges]);
  const avatarSource = courseCoverSource(user?.avatarUrl, API_BASE_URL, token);
  const bannerSource = courseCoverSource(banner, API_BASE_URL, token);
  const initials = (user?.name || '').split(/\s+/).filter(Boolean).map(p => p[0]).slice(0, 2).join('').toUpperCase();
  const bannerHeight = Math.round(Math.min(width, 800) / 3.2);

  async function pickImage(kind: 'avatar' | 'banner') {
    if (uploading) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: kind === 'avatar' ? [1, 1] : [4, 1], quality: 0.85 });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) { showToast({ title: 'Choose an image up to 5 MB', preset: 'error' }); return; }
      const file = courseCoverUploadFile(asset);
      if (file.mimeType === 'image/gif') { showToast({ title: 'Choose a PNG, JPEG or WebP image', preset: 'error' }); return; }
      setUploading(kind);
      const uploaded = await api.upload.file(asset.uri, `${kind}.${file.fileName.split('.').pop()}`, file.mimeType);
      if (kind === 'banner') { setBanner(uploaded.url); showToast({ title: 'Banner ready', message: 'Save changes to keep it.', preset: 'done' }); return; }
      const res = await api.profile.updateAvatar(uploaded.url);
      setUser({ ...useAuthStore.getState().user!, avatarUrl: res.avatarUrl ?? uploaded.url });
      tapHaptic('success');
      showToast({ title: 'Photo updated', preset: 'done' });
    } catch (error) {
      showToast({ title: kind === 'avatar' ? 'Photo not updated' : 'Banner not uploaded', message: error instanceof Error ? error.message : 'Try again.', preset: 'error' });
    } finally { setUploading(null); }
  }

  async function save() {
    if (!user || saving) return;
    if (!name.trim()) { showToast({ title: 'Enter your name', preset: 'error' }); return; }
    setSaving(true);
    try {
      const res = await api.profile.update({
        name: name.trim(), bio: bio.trim(), phone: phone.trim(), yearLevel: year, department: program, coverColor: color,
        ...(banner !== (user.bannerImageUrl ?? null) ? { bannerImageUrl: banner ?? '' } : {}),
      });
      if (res?.user) setUser({ ...user, ...res.user });
      tapHaptic('success');
      showToast({ title: 'Profile saved', preset: 'done' });
    } catch (error) {
      showToast({ title: 'Not saved', message: error instanceof Error ? error.message : 'Try again.', preset: 'error' });
    } finally { setSaving(false); }
  }

  const field = [styles.input, { color: theme.colors.text, backgroundColor: theme.colors.cardSecondary }];
  const label = [icsType.footnote, styles.label, { color: theme.colors.textSecondary }];
  const chip = (on: boolean) => [styles.chip, { backgroundColor: on ? tint : theme.colors.cardSecondary, borderColor: on ? accent : 'transparent' }];

  return <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <IcsHeader teacher={teacher} title="Profile" onBack={() => router.back()} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Banner, photo and name */}
        <View style={[styles.card, { backgroundColor: theme.colors.card }]}>
          <View style={{ height: bannerHeight, backgroundColor: color }}>
            {bannerSource && <Image source={bannerSource} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
          </View>
          <View style={styles.identity}>
            <View style={styles.avatarWrap}>
              <View style={[styles.avatar, { backgroundColor: tint, borderColor: theme.colors.card }]}>
                {avatarSource ? <Image source={avatarSource} style={styles.avatarImage} /> : <Text style={[styles.initials, { color: accent }]}>{initials}</Text>}
                {uploading === 'avatar' && <View style={styles.avatarBusy}><ActivityIndicator color="#fff" /></View>}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={() => { void pickImage('avatar'); }} hitSlop={6}
                style={[styles.camera, { backgroundColor: theme.colors.text, borderColor: theme.colors.card }]}>
                <Camera size={16} color={theme.colors.card} />
              </Pressable>
            </View>
            <Text style={[icsType.title, { color: theme.colors.text, marginTop: 10 }]}>{user?.name}</Text>
            <View style={styles.metaRow}>
              <Text style={[styles.rolePill, { backgroundColor: tint, color: accent }]}>{teacher ? 'Instructor' : 'Student'}</Text>
              <Text style={[icsType.footnote, { color: theme.colors.textSecondary, flexShrink: 1 }]}>Institute of Computing Studies</Text>
            </View>
            {!!user?.bio && <Text style={[icsType.callout, { color: theme.colors.text, marginTop: 10 }]}>{user.bio}</Text>}
          </View>
        </View>

        {/* Progress (students) */}
        {!teacher && (companion || profile) && <GroupedSection title="Progress">
          <Pressable accessibilityRole="button" accessibilityLabel="Open achievements" onPress={() => router.push('/student/achievements' as never)} style={styles.progress}>
            <View style={styles.progressTop}>
              <View style={[styles.levelBadge, { backgroundColor: tint }]}><Text style={[styles.levelNum, { color: accent }]}>{companion?.level ?? profile?.level ?? 1}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={[icsType.headline, { color: theme.colors.text }]}>Level {companion?.level ?? profile?.level ?? 1}{profile?.levelTier ? ` · ${cap(profile.levelTier)}` : ''}</Text>
                <Text style={[icsType.footnote, { color: theme.colors.textSecondary }]}>{(companion?.exp ?? profile?.exp ?? 0).toLocaleString()} EXP{companion ? ` · ${companion.expToNextLevel} to level ${companion.level + 1}` : ''}</Text>
              </View>
              <ChevronRight size={18} color={theme.colors.textMuted} />
            </View>
            {companion && <View style={[styles.track, { backgroundColor: theme.colors.cardSecondary }]}><View style={[styles.fill, { width: `${Math.max(2, companion.progressPercent)}%`, backgroundColor: accent }]} /></View>}
            {profile && <View style={styles.statsRow}>
              <Stat icon={<Flame size={15} color={accent} />} value={`${profile.loginStreakCurrent}-day`} label="Streak" theme={theme} />
              <Stat icon={<CalendarDays size={15} color={theme.colors.textSecondary} />} value={String(profile.totalLoginDays)} label="Days active" theme={theme} />
              <Stat icon={<Award size={15} color={theme.colors.textSecondary} />} value={String(badges.filter(b => b.isUnlocked).length)} label="Badges" theme={theme} />
            </View>}
          </Pressable>
        </GroupedSection>}

        {!teacher && recent.length > 0 && <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={[icsType.footnote, styles.sectionTitle, { color: theme.colors.textSecondary }]}>RECENT BADGES</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/student/achievements' as never)} hitSlop={8}><Text style={[icsType.footnote, { color: accent, fontWeight: '600' }]}>See all</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 2 }}>
            {recent.map(b => <View key={b.id} style={[styles.badge, { backgroundColor: theme.colors.card }]}>
              <View style={[styles.badgeIcon, { backgroundColor: tint }]}><BadgeCheck size={18} color={accent} /></View>
              <Text numberOfLines={2} style={[icsType.subhead, { color: theme.colors.text, fontWeight: '600', textAlign: 'center' }]}>{b.title}</Text>
              {!!b.earnedAt && <Text style={[icsType.caption, { color: theme.colors.textSecondary }]}>{new Date(b.earnedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text>}
            </View>)}
          </ScrollView>
        </View>}

        {/* Edit profile */}
        <GroupedSection title="Edit profile">
          <View style={styles.form}>
            <Text style={label}>Full name</Text>
            <TextInput value={name} onChangeText={setName} maxLength={100} editable={!saving} style={field} placeholder="Your name" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Full name" />
            <View style={styles.labelRow}><Text style={label}>Bio</Text><Text style={[icsType.caption, { color: theme.colors.textMuted }]}>{bio.length}/300</Text></View>
            <TextInput value={bio} onChangeText={setBio} maxLength={300} multiline editable={!saving} style={[field, styles.multiline]} placeholder="Tell people a little about yourself…" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Bio" />
            <Text style={label}>Phone</Text>
            <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" editable={!saving} style={field} placeholder="+63 9XX XXX XXXX" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Phone" />
            {!teacher && <>
              <Text style={label}>Program</Text>
              <View style={styles.chips}>{(program && !PROGRAMS.includes(program) ? [program, ...PROGRAMS] : PROGRAMS).map(p => <Pressable key={p} accessibilityRole="radio" accessibilityState={{ checked: program === p }} onPress={() => setProgram(p)} style={chip(program === p)}><Text style={[icsType.subhead, { color: theme.colors.text, fontWeight: '600' }]}>{p}</Text></Pressable>)}</View>
              <Text style={label}>Year level</Text>
              <View style={styles.chips}>{YEARS.map(y => <Pressable key={y} accessibilityRole="radio" accessibilityState={{ checked: year === y }} onPress={() => setYear(y)} style={chip(year === y)}><Text style={[icsType.subhead, { color: theme.colors.text, fontWeight: '600' }]}>{y}</Text></Pressable>)}</View>
            </>}
            {teacher && <><Text style={label}>Department</Text>
              <TextInput value={program} onChangeText={setProgram} editable={!saving} style={field} placeholder="e.g. Computing Studies" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Department" /></>}

            <Text style={[label, { marginTop: 18 }]}>Banner</Text>
            <View style={styles.swatches}>
              {BANNER_COLORS.map(c => <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`Banner colour ${c}`} accessibilityState={{ checked: color.toLowerCase() === c.toLowerCase() }} onPress={() => { tapHaptic('selection'); setColor(c); }}
                style={[styles.swatch, { backgroundColor: c, borderColor: color.toLowerCase() === c.toLowerCase() ? theme.colors.text : 'transparent' }]} />)}
              <TextInput value={hex} onChangeText={v => { setHex(v); if (/^#[0-9a-f]{6}$/i.test(v)) setColor(v); }} autoCapitalize="none" maxLength={7} placeholder="#HEX" placeholderTextColor={theme.colors.textMuted}
                style={[field, styles.hex]} accessibilityLabel="Custom banner colour" />
            </View>
            <View style={styles.bannerButtons}>
              <Pressable accessibilityRole="button" onPress={() => { void pickImage('banner'); }} style={[styles.secondary, { backgroundColor: theme.colors.cardSecondary }]}>
                {uploading === 'banner' ? <ActivityIndicator color={theme.colors.text} /> : <ImagePlus size={17} color={theme.colors.text} />}
                <Text style={[icsType.subhead, { color: theme.colors.text, fontWeight: '600' }]}>{banner ? 'Change image' : 'Add image'}</Text>
              </Pressable>
              {banner && <Pressable accessibilityRole="button" accessibilityLabel="Remove banner image" onPress={() => setBanner(null)} style={[styles.secondary, { backgroundColor: theme.colors.cardSecondary }]}>
                <Trash2 size={17} color={theme.colors.danger} /><Text style={[icsType.subhead, { color: theme.colors.danger, fontWeight: '600' }]}>Remove</Text>
              </Pressable>}
            </View>
            <Text style={[icsType.caption, { color: theme.colors.textMuted, marginTop: 6 }]}>PNG, JPEG or WebP up to 5 MB, cropped to fit the banner.</Text>

            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !dirty || saving, busy: saving }} disabled={!dirty || saving} onPress={() => { void save(); }}
              style={({ pressed }) => [styles.save, { backgroundColor: theme.colors.text, opacity: !dirty || saving ? 0.4 : pressed ? 0.85 : 1 }]}>
              {saving ? <ActivityIndicator color={theme.colors.background} /> : <Text style={[icsType.headline, { color: theme.colors.background }]}>{dirty ? 'Save changes' : 'Saved'}</Text>}
            </Pressable>
          </View>
        </GroupedSection>

        {/* Contact & info */}
        <GroupedSection title="Contact & info">
          <ListRow title={user?.email ?? ''} icon={Mail} />
          {!!user?.studentNumber && <ListRow title="Student ID" value={user.studentNumber} icon={Lock} />}
        </GroupedSection>

        {courses.length > 0 && <GroupedSection title={teacher ? 'Classes' : 'Enrolled courses'}>
          {courses.slice(0, 8).map(c => <ListRow key={c.id} title={c.code || c.title} subtitle={c.code ? c.title : undefined}
            onPress={() => router.push(`/${teacher ? 'teacher' : 'student'}/courses/${encodeURIComponent(c.id)}` as never)} />)}
        </GroupedSection>}

        <GroupedSection title="LMS policies" footer="How CdM LMS works and how your information is handled.">
          <ListRow title="Terms and Conditions" onPress={() => { void Linking.openURL(`${API_BASE_URL}/terms`); }} />
          <ListRow title="Privacy Policy" onPress={() => { void Linking.openURL(`${API_BASE_URL}/privacy`); }} />
        </GroupedSection>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

function Stat({ icon, value, label, theme }: { icon: React.ReactNode; value: string; label: string; theme: ReturnType<typeof useTheme> }) {
  return <View style={styles.stat}>
    <View style={styles.statTop}>{icon}<Text style={[icsType.headline, { color: theme.colors.text }]}>{value}</Text></View>
    <Text style={[icsType.caption, { color: theme.colors.textSecondary }]}>{label}</Text>
  </View>;
}
function cap(text: string) { return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase(); }

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 140, width: '100%', maxWidth: 800, alignSelf: 'center' },
  card: { borderRadius: 20, overflow: 'hidden', marginBottom: 8 },
  identity: { paddingHorizontal: 18, paddingBottom: 18 },
  avatarWrap: { marginTop: -44, alignSelf: 'flex-start' },
  avatar: { width: 88, height: 88, borderRadius: 44, borderWidth: 4, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  avatarBusy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 28, fontWeight: '700' },
  camera: { position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  rolePill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  progress: { padding: 16, gap: 12 },
  progressTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  levelBadge: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  levelNum: { fontSize: 19, fontWeight: '800' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  statsRow: { flexDirection: 'row' },
  stat: { flex: 1, gap: 2 },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  section: { marginTop: 4, marginBottom: 14 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 8 },
  sectionTitle: { letterSpacing: 0.3 },
  badge: { width: 116, borderRadius: 16, padding: 12, alignItems: 'center', gap: 6 },
  badgeIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  form: { padding: 16 },
  label: { marginTop: 12, marginBottom: 6, fontWeight: '600' },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  input: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14, fontSize: 16 },
  multiline: { minHeight: 92, paddingTop: 12, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, justifyContent: 'center' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3 },
  hex: { minHeight: 38, width: 96, fontSize: 14 },
  bannerButtons: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secondary: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12 },
  save: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
});

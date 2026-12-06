import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { ArrowUp, MoreHorizontal, Plus, type LucideIcon } from 'lucide-react-native';
import { Text } from '../ui/Text';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useTheme } from '../../hooks/useTheme';
import { icsInk, icsTint, tapHaptic } from '../../lib/ics-design';

/**
 * Shared ICS v2 course building blocks, so Stream, Classwork and Broadcast
 * read as one design: the same composer row at the top, the same section
 * title, and the same post card with a "•••" menu.
 */

export function initialsOf(name?: string | null) {
  return (name?.trim() || '?').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
}

/** "Write something…" row that opens a sheet. */
export function IcsComposerRow({ label, onPress, icon: Icon, initials, accessibilityLabel, style }: {
  label: string; onPress: () => void; icon?: LucideIcon; initials?: string; accessibilityLabel?: string; style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const accent = icsInk(theme.isDark);
  return (
    <SurfacePressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => { tapHaptic('light'); onPress(); }} style={[styles.composer, { backgroundColor: theme.colors.card }, style]}>
      {initials
        ? <View style={[styles.avatar, { backgroundColor: theme.colors.primary }]}><Text style={styles.avatarText}>{initials}</Text></View>
        : Icon ? <View style={[styles.avatar, { backgroundColor: icsTint(theme.isDark) }]}><Icon size={18} color={accent} /></View> : null}
      <Text numberOfLines={1} style={[styles.composerText, { color: theme.colors.textSecondary }]}>{label}</Text>
      <View style={[styles.plus, { backgroundColor: theme.colors.primary }]}><Plus size={18} strokeWidth={2.6} color="#FFFFFF" /></View>
    </SurfacePressable>
  );
}

/**
 * Inline composer: type straight into the card. The field grows with the
 * text, and a footer with the send button appears while focused or typing.
 */
export function IcsInlineComposer({ value, onChangeText, onSubmit, loading, placeholder, initials, hint, accessibilityLabel, style }: {
  value: string; onChangeText: (text: string) => void; onSubmit: () => void; loading?: boolean;
  placeholder: string; initials?: string; hint?: string; accessibilityLabel?: string; style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [height, setHeight] = useState(0);
  const canSend = !!value.trim() && !loading;
  const open = focused || !!value || !!loading;
  return (
    <View style={[styles.inline, { backgroundColor: theme.colors.card }, open && { borderColor: theme.colors.primary }, style]}>
      <View style={styles.inlineRow}>
        {!!initials && <View style={[styles.avatar, { backgroundColor: theme.colors.primary }]}><Text style={styles.avatarText}>{initials}</Text></View>}
        <TextInput
          accessibilityLabel={accessibilityLabel ?? placeholder}
          multiline
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={!loading}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textSecondary}
          onContentSizeChange={e => setHeight(e.nativeEvent.contentSize.height)}
          style={[styles.inlineInput, { color: theme.colors.text, height: Math.min(Math.max(40, value ? height : 0), 168) },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
      </View>
      {open && (
        <Animated.View entering={reduced ? undefined : FadeIn.duration(160)} exiting={reduced ? undefined : FadeOut.duration(120)}
          style={[styles.inlineFooter, { borderTopColor: theme.colors.border }]}>
          <Text numberOfLines={1} style={[styles.meta, { color: theme.colors.textSecondary, flex: 1 }]}>{hint}</Text>
          <SurfacePressable accessibilityRole="button" accessibilityLabel="Post" accessibilityState={{ disabled: !canSend, busy: !!loading }}
            disabled={!canSend} onPress={() => { tapHaptic('light'); onSubmit(); }}
            style={[styles.send, { backgroundColor: canSend || loading ? theme.colors.primary : theme.colors.border }]}>
            {loading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <ArrowUp size={18} strokeWidth={2.6} color="#FFFFFF" />}
          </SurfacePressable>
        </Animated.View>
      )}
    </View>
  );
}

export function IcsSectionTitle({ title, trailing }: { title: string; trailing?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.colors.text }]}>{title}</Text>
      {trailing}
    </View>
  );
}

/** One post: avatar or icon, name, date, optional tag, body and a "•••" menu. */
export function IcsPostCard({ name, meta, tag, tagColor, icon: Icon, actions, actionsLabel, children, footer, highlighted }: {
  name: string; meta?: string; tag?: string; tagColor?: string; icon?: LucideIcon;
  actions?: ActionMenuItem[]; actionsLabel?: string; children?: React.ReactNode; footer?: string; highlighted?: boolean;
}) {
  const theme = useTheme();
  const accent = icsInk(theme.isDark);
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card }, highlighted && { borderWidth: 1.5, borderColor: theme.colors.primary }]}>
      <View style={styles.cardHead}>
        {Icon
          ? <View style={[styles.avatar, { backgroundColor: icsTint(theme.isDark) }]}><Icon size={18} color={tagColor ?? accent} /></View>
          : <View style={[styles.avatar, { backgroundColor: theme.colors.primary }]}><Text style={styles.avatarText}>{initialsOf(name)}</Text></View>}
        <View style={styles.headText}>
          <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>{name}</Text>
          <Text numberOfLines={1} style={[styles.meta, { color: theme.colors.textSecondary }]}>
            {tag ? <Text style={{ color: tagColor ?? accent, fontWeight: '600' }}>{tag}{meta ? '  ·  ' : ''}</Text> : null}{meta}
          </Text>
        </View>
        {!!actions?.length && <ActionMenu items={actions} title={actionsLabel} trigger={open => (
          <SurfacePressable accessibilityRole="button" accessibilityLabel={actionsLabel ?? 'Post actions'} hitSlop={6} onPress={open} style={styles.more}>
            <MoreHorizontal size={20} color={theme.colors.textSecondary} />
          </SurfacePressable>
        )} />}
      </View>
      {children}
      {!!footer && <Text style={[styles.footer, { color: theme.colors.textSecondary }]}>{footer}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, marginBottom: 24 },
  composerText: { flex: 1, fontSize: 15, lineHeight: 20 },
  plus: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  inline: { borderRadius: 16, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 14, paddingVertical: 12, marginBottom: 24 },
  inlineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  inlineInput: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, paddingTop: 10, paddingBottom: 10, paddingHorizontal: 0, textAlignVertical: 'top' },
  inlineFooter: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, minHeight: 28 },
  sectionTitle: { fontSize: 18, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
  card: { borderRadius: 16, padding: 16, marginBottom: 12, gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  meta: { fontSize: 12, lineHeight: 17 },
  more: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  footer: { fontSize: 12, lineHeight: 17 },
});

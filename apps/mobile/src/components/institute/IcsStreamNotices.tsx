import React, { useEffect, useMemo, useState } from 'react';
import { LayoutAnimation, Pressable, StyleSheet, View } from 'react-native';
import { ChevronDown, Megaphone, X } from 'lucide-react-native';
import { Text } from '../ui/Text';
import { useTheme } from '../../hooks/useTheme';
import { icsInk, icsSeparator, icsTint, icsType, tapHaptic } from '../../lib/ics-design';
import { storage } from '../../lib/storage';
import { schoolShortDateTime } from '../../lib/ics-calendar';

type Notice = { id: string; message: string; senderName?: string | null; category?: string | null; createdAt: string };
const MAX_HIDDEN = 60;

/**
 * Course notices (broadcasts) in one compact, collapsible group so they don't bury the Stream.
 * Repeats of the same message are merged, and each student can dismiss notices on this device.
 */
export function IcsStreamNotices({ notices, courseId, userId }: { notices: Notice[]; courseId: string; userId: string }) {
  const theme = useTheme(), dark = theme.isDark, accent = icsInk(dark);
  const key = `lumina_stream_hidden_${userId}_${courseId}`.replace(/[^A-Za-z0-9._-]/g, '_');
  const [hidden, setHidden] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setReady(false);
    void storage.getItem(key).then(raw => {
      if (!live) return;
      try { setHidden(raw ? (JSON.parse(raw) as string[]).filter(v => typeof v === 'string') : []); } catch { setHidden([]); }
      setReady(true);
    });
    return () => { live = false; };
  }, [key]);

  // Newest first; the same sender repeating the same message shows once.
  const visible = useMemo(() => {
    const seen = new Set<string>();
    return [...notices].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).filter(n => {
      const sig = `${n.senderName ?? ''}\u0000${n.message.trim().toLowerCase()}`;
      if (seen.has(sig)) return false;
      seen.add(sig);
      return !hidden.includes(n.id);
    });
  }, [notices, hidden]);
  const dismissedCount = notices.filter(n => hidden.includes(n.id)).length;

  function persist(next: string[]) {
    setHidden(next);
    void storage.setItem(key, JSON.stringify(next.slice(-MAX_HIDDEN)));
  }
  function animate() { LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity')); }
  function dismiss(notice: Notice) {
    tapHaptic('light'); animate();
    // Dismissing hides its merged repeats too.
    const sig = `${notice.senderName ?? ''}\u0000${notice.message.trim().toLowerCase()}`;
    const same = notices.filter(n => `${n.senderName ?? ''}\u0000${n.message.trim().toLowerCase()}` === sig).map(n => n.id);
    persist([...hidden, ...same.filter(id => !hidden.includes(id))]);
  }

  if (!ready || (!visible.length && !dismissedCount)) return null;
  const shown = open ? visible : visible.slice(0, 1);
  const more = visible.length - shown.length;

  return <View style={styles.wrap}>
    <View style={styles.head}>
      <Text accessibilityRole="header" style={[icsType.footnote, styles.title, { color: theme.colors.textSecondary }]}>NOTICES{visible.length ? ` · ${visible.length}` : ''}</Text>
      {visible.length > 1 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} onPress={() => { animate(); setOpen(v => !v); }} style={styles.toggle}>
        <Text style={[icsType.footnote, { color: accent, fontWeight: '600' }]}>{open ? 'Show less' : `Show all`}</Text>
        <ChevronDown size={14} color={accent} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>}
    </View>
    {shown.length > 0 && <View style={[styles.group, { backgroundColor: theme.colors.card }]}>
      {shown.map((n, i) => {
        const urgent = n.category === 'URGENT' || n.category === 'ALERT';
        const isOpen = expanded === n.id;
        return <React.Fragment key={n.id}>
          {i > 0 && <View style={[styles.sep, { backgroundColor: icsSeparator(dark) }]} />}
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: urgent ? theme.colors.dangerBg : icsTint(dark) }]}><Megaphone size={15} color={urgent ? theme.colors.danger : accent} /></View>
            <Pressable accessibilityRole="button" accessibilityLabel={`${urgent ? 'Urgent notice' : 'Notice'} from ${n.senderName || 'your instructor'}: ${n.message}`}
              accessibilityHint={isOpen ? 'Shows less' : 'Shows the whole notice'} onPress={() => { animate(); setExpanded(isOpen ? null : n.id); }} style={styles.body}>
              <Text selectable numberOfLines={isOpen ? undefined : 2} style={[icsType.subhead, { color: theme.colors.text }]}>{n.message}</Text>
              <Text numberOfLines={1} style={[icsType.caption, { color: theme.colors.textSecondary, marginTop: 3 }]}>
                {urgent ? <Text style={{ color: theme.colors.danger, fontWeight: '700' }}>Urgent · </Text> : null}{n.senderName || 'Instructor'} · {schoolShortDateTime(n.createdAt)}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notice" hitSlop={8} onPress={() => dismiss(n)} style={styles.close}>
              <X size={16} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        </React.Fragment>;
      })}
      {more > 0 && <>
        <View style={[styles.sep, { backgroundColor: icsSeparator(dark) }]} />
        <Pressable accessibilityRole="button" onPress={() => { animate(); setOpen(true); }} style={styles.moreRow}>
          <Text style={[icsType.footnote, { color: accent, fontWeight: '600' }]}>{more} more notice{more === 1 ? '' : 's'}</Text>
        </Pressable>
      </>}
    </View>}
    {dismissedCount > 0 && <Pressable accessibilityRole="button" hitSlop={6} onPress={() => { animate(); persist(hidden.filter(id => !notices.some(n => n.id === id))); }} style={styles.restore}>
      <Text style={[icsType.caption, { color: theme.colors.textSecondary }]}>{dismissedCount} dismissed · <Text style={{ color: accent, fontWeight: '600' }}>Show again</Text></Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 8 },
  title: { letterSpacing: 0.3, fontWeight: '600' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 32 },
  group: { borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingLeft: 14, paddingRight: 6, paddingVertical: 12 },
  icon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  body: { flex: 1, minWidth: 0 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 56 },
  moreRow: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 56 },
  restore: { alignSelf: 'flex-start', paddingHorizontal: 4, paddingTop: 8, minHeight: 32 },
});

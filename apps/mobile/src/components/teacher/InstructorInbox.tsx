import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, Award, Bell, BookOpen, CheckCheck, Info, Trash2 } from 'lucide-react-native';
import type { AppNotification } from '@lms/types';
import { Text } from '../ui/Text';
import { ErrorBanner } from '../ui/ErrorBanner';
import { SavedDataHint } from '../ui/SavedDataHint';
import { EmptyState } from '../common/EmptyState';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { useAlertsStore } from '../../stores/alerts-store';
import { fetchWithCache, friendlyError } from '../../lib/cached-load';
import { setCachedData } from '../../lib/offline-storage';

const CACHE_KEY = 'teacher_notifications';

function confirm(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web') { if (typeof window === 'undefined' || window.confirm(message)) onConfirm(); return; }
  Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onConfirm }]);
}

/** Instructor notification inbox: list, mark read, delete. `refreshKey` changes trigger a reload. */
export function InstructorInbox({ refreshKey }: { refreshKey: number }) {
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const request = useRef(0);

  const sync = (next: AppNotification[]) => {
    setItems(next);
    useAlertsStore.getState().setUnreadCount(next.filter(item => !item.isRead).length);
    void setCachedData(CACHE_KEY, next);
  };

  const load = useCallback(async () => {
    const id = ++request.current;
    setError(null);
    try {
      const result = await fetchWithCache(CACHE_KEY, async () => (await api.notifications.list()).notifications ?? []);
      if (id !== request.current) return;
      setItems(result.data);
      setStale(result.stale);
      if (!result.stale) useAlertsStore.getState().setUnreadCount(result.data.filter(item => !item.isRead).length);
    } catch (err) {
      if (id === request.current) setError(friendlyError(err, 'your inbox'));
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [api]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  async function markRead(item: AppNotification) {
    if (item.isRead) return;
    const previous = items;
    sync(items.map(n => (n.id === item.id ? { ...n, isRead: true } : n)));
    try { await api.notifications.markRead(item.id); }
    catch (err) { sync(previous); setError(friendlyError(err, 'this notification').replace('Could not load', 'Could not mark as read')); }
  }

  async function markAll() {
    const previous = items;
    sync(items.map(n => ({ ...n, isRead: true })));
    try { await api.notifications.markAllRead(); }
    catch (err) { sync(previous); setError(friendlyError(err, 'your inbox').replace('Could not load', 'Could not update')); }
  }

  function remove(item: AppNotification) {
    confirm('Delete notification', `Delete "${item.title}"?`, async () => {
      const previous = items;
      sync(items.filter(n => n.id !== item.id));
      try { await api.notifications.delete(item.id); }
      catch (err) { sync(previous); setError(friendlyError(err, 'this notification').replace('Could not load', 'Could not delete')); }
    });
  }

  const icon = (type?: string) => {
    switch (type?.toUpperCase()) {
      case 'GRADE': case 'EVALUATION': return <Award size={18} color={theme.colors.success} />;
      case 'ASSIGNMENT': case 'COURSE': case 'SUBMISSION': return <BookOpen size={18} color={theme.colors.primary} />;
      case 'WARNING': return <AlertTriangle size={18} color={theme.colors.warning} />;
      default: return <Info size={18} color={theme.colors.info} />;
    }
  };

  const unread = items.filter(n => !n.isRead).length;
  const shown = filter === 'UNREAD' ? items.filter(n => !n.isRead) : items;

  return (
    <View>
      {error && <ErrorBanner message={error} onRetry={load} retryAccessibilityLabel="Retry loading inbox" />}
      <SavedDataHint visible={stale && !error} label="notifications" onRetry={load} />
      <View style={styles.toolbar}>
        {(['ALL', 'UNREAD'] as const).map(value => (
          <TouchableOpacity
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
            onPress={() => setFilter(value)}
            style={[styles.chip, { borderColor: theme.colors.border, backgroundColor: filter === value ? theme.colors.primary : theme.colors.card }]}
          >
            <Text style={{ color: filter === value ? '#FFFFFF' : theme.colors.text, fontWeight: '600', fontSize: 12 }}>
              {value === 'ALL' ? 'All' : `Unread (${unread})`}
            </Text>
          </TouchableOpacity>
        ))}
        <View style={{ flex: 1 }} />
        {unread > 0 && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mark all notifications as read" onPress={markAll} style={styles.action}>
            <CheckCheck size={14} color={theme.colors.primary} />
            <Text style={{ color: theme.colors.primary, fontWeight: '600', fontSize: 12 }}>Read all</Text>
          </TouchableOpacity>
        )}
      </View>
      {loading ? <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 24 }} accessibilityLabel="Loading inbox" />
        : !shown.length ? (!error || items.length ? <EmptyState icon={Bell} title={filter === 'UNREAD' ? 'All caught up' : 'Inbox is empty'} message={filter === 'UNREAD' ? 'You have no unread notifications.' : 'Submissions, enrollment requests and class updates will appear here.'} /> : null)
        : shown.map(item => (
          <TouchableOpacity
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.isRead ? '' : 'Unread. '}${item.title}. ${item.message}`}
            accessibilityHint={item.isRead ? undefined : 'Marks this notification as read'}
            onPress={() => { void markRead(item); }}
            activeOpacity={0.75}
            style={[styles.card, { backgroundColor: item.isRead ? theme.colors.card : `${theme.colors.primary}10`, borderColor: item.isRead ? theme.colors.border : theme.colors.primary }]}
          >
            <View style={styles.icon}>{icon(item.type)}</View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: theme.colors.text, fontWeight: item.isRead ? '600' : '800' }}>{item.title}</Text>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>{item.message}</Text>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 11 }}>{new Date(item.createdAt).toLocaleString()}</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete notification ${item.title}`} onPress={() => remove(item)} style={styles.delete} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Trash2 size={16} color={theme.colors.danger} />
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 6 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  icon: { width: 28, alignItems: 'center', paddingTop: 2 },
  delete: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

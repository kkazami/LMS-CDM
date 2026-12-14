import { useIcsStyles } from '../../../../src/hooks/useIcsStyles';
import { Text } from '../../../../src/components/ui/Text';
import { useAlertsStore } from '../../../../src/stores/alerts-store';
import { studentNotificationRoute } from '../../../../src/lib/student-navigation';
import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bell, CheckCheck, BookOpen, Award, Info, AlertTriangle, Trash2 } from 'lucide-react-native';
import { useAuthStore } from '../../../../src/stores/auth-store';
import { useTheme } from '../../../../src/hooks/useTheme';
import { Card } from '../../../../src/components/common/Card';
import { Screen, ErrorBanner, SavedDataHint, AppHeader, ActionMenu, SegmentedControl } from '../../../../src/components/ui';
import { EmptyState } from '../../../../src/components/common/EmptyState';
import { SurfacePressable } from '../../../../src/components/motion/SurfacePressable';
import { useMobilePresentation } from '../../../../src/components/presentation/MobilePresentation';
import { useFloatingTabBarHeight } from '../../../../src/lib/design-system';
import { icsInk, icsSeparator, icsTint, icsType } from '../../../../src/lib/ics-design';
import { fetchWithCache, friendlyError } from '../../../../src/lib/cached-load';
import { setCachedData } from '../../../../src/lib/offline-storage';
import { useResponsive } from '../../../../src/hooks/useResponsive';
import { isIcsUser, isIteUser } from '../../../../src/lib/ite-eligibility';
import { getOnPrimaryColor } from '../../../../src/lib/design-system';
import { StudentAnnouncementsScreen } from '../../../../src/screens/StudentAnnouncementsScreen';
import type { AppNotification } from '@lms/types';
import { showAlert } from '../../../../src/components/ui/AppDialog';

const sections = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'announcements', label: 'Announcements' },
] as const;

export default function StudentAlertsScreen() {
  const styles = useIcsStyles(incumbentStyles, icsStyles);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { section } = useLocalSearchParams<{ section?: string }>();
  const isIcs = isIcsUser(user);
  const showAnnouncements = isIcs && section === 'announcements';
  const api = useAuthStore((s) => s.api);
  const theme = useTheme();
  const onPrimary = getOnPrimaryColor(theme);
  const { headerPaddingTop } = useResponsive();
  const { isIcsV2 } = useMobilePresentation();
  const { contentPaddingBottom } = useFloatingTabBarHeight();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [staleData, setStaleData] = useState(false);

  // Keep the saved copy in step with optimistic edits so offline views stay accurate.
  useEffect(() => {
    if (!loading && !staleData) void setCachedData('student_notifications', { notifications });
  }, [notifications, loading, staleData]);

  const loadNotifications = async () => {
    setErrorMessage(null);
    try {
      const result = await fetchWithCache('student_notifications', () => api.notifications.list());
      const response = result.data;
      setStaleData(result.stale);
      if (response?.notifications) {
        setNotifications(response.notifications);
        if (!result.stale) useAlertsStore.getState().setUnreadCount(response.unreadCount ?? response.notifications.filter(n => !n.isRead).length);
      }
    } catch (err: any) {
      setErrorMessage(friendlyError(err, 'your notifications'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadNotifications();
  };

  const handleMarkRead = async (id: string) => {
    try {
      await api.notifications.markRead(id);
      void useAlertsStore.getState().fetchUnreadCount(api);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to mark notification as read');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      useAlertsStore.getState().setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to mark all notifications as read');
    }
  };

  const handleDelete = async (id: string) => {
    const previous = notifications;
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await api.notifications.delete(id);
      void useAlertsStore.getState().fetchUnreadCount(api);
    } catch (err: any) {
      setNotifications(previous);
      setErrorMessage(err?.message || 'Failed to delete notification');
    }
  };

  const handleClearAll = () => {
    showAlert(
      'Clear All Notifications',
      'Are you sure you want to delete all notifications? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            const previous = notifications;
            setNotifications([]);
            try {
              await api.notifications.clearAll();
              useAlertsStore.getState().setUnreadCount(0);
            } catch (err: any) {
              setNotifications(previous);
              setErrorMessage(err?.message || 'Failed to clear all notifications');
            }
          },
        },
      ]
    );
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'UNREAD') return !n.isRead;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const getNotificationIcon = (type?: string) => {
    switch (type?.toUpperCase()) {
      case 'GRADE':
      case 'EVALUATION':
        return <Award size={20} color={theme.colors.success} />;
      case 'ASSIGNMENT':
      case 'COURSE':
        return <BookOpen size={20} color={theme.colors.primary} />;
      case 'WARNING':
        return <AlertTriangle size={20} color={theme.colors.warning} />;
      default:
        return <Info size={20} color={theme.colors.info} />;
    }
  };

  const openNotification = (item: AppNotification) => {
    if (!item.isRead) handleMarkRead(item.id);
    const target = studentNotificationRoute(item.link?.split('#')[0], user?.institute.code ?? 'ics');
    if (target) router.push(target as any);
  };

  if (isIcsV2) {
    const ink = icsInk(theme.isDark);
    const inboxSelected = !showAnnouncements;
    const filterChip = (value: 'ALL' | 'UNREAD', label: string, count: number) => {
      const selected = filter === value;
      return <SurfacePressable accessibilityRole="button" accessibilityLabel={value === 'ALL' ? 'All Notifications' : 'Unread Notifications'} accessibilityState={{ selected }}
        onPress={() => setFilter(value)} style={[v2.chip, { backgroundColor: selected ? theme.colors.text : theme.colors.card }]}>
        <Text style={[icsType.subhead, { color: selected ? theme.colors.background : theme.colors.text, fontWeight: '600' }]}>{label}{count ? ` ${count}` : ''}</Text>
      </SurfacePressable>;
    };
    return (
      <Screen scrollable={false}>
        <AppHeader title="Notifications" rightAction={inboxSelected && notifications.length > 0 ? <ActionMenu accessibilityLabel="Notification actions" items={[
          ...(unreadCount > 0 ? [{ label: 'Mark all as read', icon: CheckCheck, onPress: () => { void handleMarkAllRead(); } }] : []),
          { label: 'Clear all notifications', icon: Trash2, destructive: true, onPress: handleClearAll },
        ]} /> : undefined} />
        <View style={v2.controls}>
          <SegmentedControl accessibilityLabel="Notification sections" value={inboxSelected ? 'inbox' : 'announcements'}
            options={sections.map(({ value, label }) => ({ value, label, badge: value === 'inbox' && unreadCount ? unreadCount : undefined }))}
            onChange={value => router.setParams({ section: value })} />
        </View>
        {showAnnouncements ? <StudentAnnouncementsScreen embedded /> : (
          <FlatList
            data={loading ? [] : filteredNotifications}
            keyExtractor={item => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: contentPaddingBottom }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.textSecondary} />}
            ListHeaderComponent={<>
              {errorMessage ? <ErrorBanner message={errorMessage} onRetry={loadNotifications} onDismiss={() => setErrorMessage(null)} />
                : staleData ? <SavedDataHint visible label="notifications" onRetry={onRefresh} /> : null}
              <View style={v2.filters}>{filterChip('ALL', 'All', 0)}{filterChip('UNREAD', 'Unread', unreadCount)}</View>
            </>}
            ListEmptyComponent={loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.textSecondary} /> : (
              <EmptyState icon={Bell} title={filter === 'UNREAD' ? 'No Unread Notifications' : 'No Notifications Yet'} message="You're all caught up on campus alerts and course updates." />
            )}
            renderItem={({ item, index }) => {
              const first = index === 0, last = index === filteredNotifications.length - 1;
              return (
                <ActionMenu title={item.title} items={[
                  ...(!item.isRead ? [{ label: 'Mark as read', icon: CheckCheck, onPress: () => { void handleMarkRead(item.id); } }] : []),
                  { label: 'Delete notification', icon: Trash2, destructive: true, onPress: () => { void handleDelete(item.id); } },
                ]} trigger={open => (
                  <SurfacePressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.isRead ? '' : 'Unread. '}${item.title}`}
                    accessibilityHint="Opens the notification. Long press for more options."
                    accessibilityActions={[{ name: 'delete', label: 'Delete notification' }]}
                    onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'delete') void handleDelete(item.id); }}
                    onPress={() => openNotification(item)}
                    onLongPress={open}
                    delayLongPress={350}
                    style={({ pressed }) => [v2.row, { backgroundColor: pressed ? theme.colors.cardSecondary : theme.colors.card },
                      first && v2.first, last && v2.last]}
                  >
                    <View style={[v2.dot, { backgroundColor: item.isRead ? 'transparent' : theme.colors.primary }]} />
                    <View style={[v2.icon, { backgroundColor: icsTint(theme.isDark) }]}>{React.cloneElement(getNotificationIcon(item.type), { size: 17, color: ink })}</View>
                    <View style={[v2.body, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: icsSeparator(theme.isDark) }]}>
                      <View style={v2.titleLine}>
                        <Text numberOfLines={1} style={[icsType.callout, { flex: 1, color: theme.colors.text, fontWeight: item.isRead ? '500' : '700' }]}>{item.title}</Text>
                        <Text style={[icsType.footnote, { color: theme.colors.textMuted }]}>{relativeTime(item.createdAt)}</Text>
                      </View>
                      <Text numberOfLines={2} style={[icsType.subhead, { color: theme.colors.textSecondary }]}>{item.message}</Text>
                    </View>
                  </SurfacePressable>
                )} />
              );
            }}
          />
        )}
      </Screen>
    );
  }

  return (
    <Screen scrollable={false}>
      {/* Header */}
      <View style={[styles.headerContainer, { backgroundColor: theme.colors.card, borderBottomColor: theme.colors.border, paddingTop: headerPaddingTop }]}>
        <View style={[styles.headerTop, isIcs && styles.sectionHeader]}>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>Notifications</Text>
          {!showAnnouncements && <View style={styles.headerRightGroup}>
            {unreadCount > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Mark all notifications as read"
                onPress={handleMarkAllRead}
                style={styles.actionBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <CheckCheck size={14} color={theme.colors.primary} />
                <Text style={[styles.actionBtnText, { color: theme.colors.primary }]}>
                  Read all
                </Text>
              </TouchableOpacity>
            )}

            {notifications.length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Clear all notifications"
                onPress={handleClearAll}
                style={styles.actionBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Trash2 size={14} color={theme.colors.danger} />
                <Text style={[styles.actionBtnText, { color: theme.colors.danger }]}>
                  Clear all
                </Text>
              </TouchableOpacity>
            )}
          </View>}
        </View>

        {isIcs && <View accessibilityRole="tablist" style={[styles.sectionBar, { backgroundColor: theme.colors.cardSecondary, borderColor: theme.colors.border }]}>
          {sections.map(({ value, label }) => {
            const selected = value === (showAnnouncements ? 'announcements' : 'inbox');
            return <TouchableOpacity
              key={value}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => { if (!selected) router.setParams({ section: value }); }}
              style={[styles.sectionTab, selected && { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
            >
              <Text style={[styles.sectionLabel, { color: selected ? theme.colors.text : theme.colors.textSecondary }]}>{label}</Text>
            </TouchableOpacity>;
          })}
        </View>}

        {/* Filter Pills */}
        {!showAnnouncements && <View style={styles.filterRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="All Notifications"
            style={[
              styles.filterTab,
              {
                backgroundColor: filter === 'ALL' ? theme.colors.primary : theme.colors.cardSecondary,
                borderColor: filter === 'ALL' ? theme.colors.primary : theme.colors.border,
              },
            ]}
            onPress={() => setFilter('ALL')}
          >
            <Text
              style={[
                styles.filterTabText,
                { color: filter === 'ALL' ? onPrimary : theme.colors.textSecondary, fontWeight: filter === 'ALL' ? '700' : '500' },
              ]}
            >
              All ({notifications.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Unread Notifications"
            style={[
              styles.filterTab,
              {
                backgroundColor: filter === 'UNREAD' ? theme.colors.primary : theme.colors.cardSecondary,
                borderColor: filter === 'UNREAD' ? theme.colors.primary : theme.colors.border,
              },
            ]}
            onPress={() => setFilter('UNREAD')}
          >
            <Text
              style={[
                styles.filterTabText,
                { color: filter === 'UNREAD' ? onPrimary : theme.colors.textSecondary, fontWeight: filter === 'UNREAD' ? '700' : '500' },
              ]}
            >
              Unread ({unreadCount})
            </Text>
          </TouchableOpacity>
        </View>}
      </View>

      {/* Notifications List */}
      {showAnnouncements ? <StudentAnnouncementsScreen embedded /> : loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          }
          ListHeaderComponent={
            errorMessage ? (
              <View style={{ marginBottom: 12 }}>
                <ErrorBanner
                  message={errorMessage}
                  onRetry={loadNotifications}
                  onDismiss={() => setErrorMessage(null)}
                />
              </View>
            ) : staleData ? <SavedDataHint visible label="notifications" onRetry={onRefresh} /> : undefined
          }
          ListEmptyComponent={
            <Card style={styles.emptyCard}>
              <Bell size={44} color={theme.colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
                {filter === 'UNREAD' ? 'No Unread Notifications' : 'No Notifications Yet'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
                You're completely caught up with all campus alerts and course updates.
              </Text>
            </Card>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.notificationCard,
                {
                  backgroundColor: item.isRead ? theme.colors.card : theme.colors.cardSecondary,
                  borderColor: item.isRead ? theme.colors.border : theme.colors.primary,
                  borderLeftWidth: 1,
                },
              ]}
            >
              <TouchableOpacity
                style={styles.cardMainTouch}
                onPress={() => {
                  if (!item.isRead) handleMarkRead(item.id);
                  const target = studentNotificationRoute(item.link?.split('#')[0], user?.institute.code ?? 'ics');
                  if (target) { router.push(target as any); return; }
                  const text = `${item.title || ''} ${item.message || ''}`.toLowerCase();
                  const isMeetingAlert =
                    (item.type && item.type.toLowerCase().includes('meeting')) ||
                    text.includes('meeting is live') ||
                    text.includes('class meeting') ||
                    text.includes('meeting');
                  if (isMeetingAlert && isIteUser(user)) {
                    router.push('/student/meetings' as any);
                  }
                }}
                activeOpacity={0.8}
              >
                <View style={styles.iconCircle}>
                  {getNotificationIcon(item.type)}
                </View>

                <View style={styles.notificationBody}>
                  <View style={styles.cardTopLine}>
                    <Text style={[styles.cardTitle, { color: theme.colors.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {!item.isRead && (
                      <View style={[styles.unreadDot, { backgroundColor: theme.colors.primary }]} />
                    )}
                  </View>

                  <Text style={[styles.cardMessage, { color: theme.colors.textSecondary }]}>
                    {item.message}
                  </Text>

                  <Text style={[styles.timestamp, { color: theme.colors.textSecondary }]}>
                    {new Date(item.createdAt).toLocaleString()}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDelete(item.id)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Delete notification"
                activeOpacity={0.6}
              >
                <Trash2 size={16} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </Screen>
  );
}

function relativeTime(value: string) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const v2 = StyleSheet.create({
  controls: { paddingHorizontal: 16, paddingBottom: 12 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 8 },
  first: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  last: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 24, marginRight: 6 },
  icon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginRight: 12 },
  body: { flex: 1, paddingVertical: 12, paddingRight: 14, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

const incumbentStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerContainer: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionHeader: { flexWrap: 'wrap', gap: 8 },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardMainTouch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  deleteBtn: {
    padding: 6,
    marginLeft: 6,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sectionBar: { flexDirection: 'row', gap: 4, padding: 4, marginBottom: 10, borderWidth: 1, borderRadius: 12 },
  sectionTab: { flex: 1, minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderColor: 'transparent', borderWidth: 1 },
  sectionLabel: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    padding: 16,
    paddingBottom: 100,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 10,
    elevation: 1,
  },
  iconCircle: {
    marginRight: 12,
    marginTop: 2,
  },
  notificationBody: {
    flex: 1,
  },
  cardTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 6,
  },
  cardMessage: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 6,
  },
  timestamp: {
    fontSize: 11,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 40,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 20,
    lineHeight: 18,
  },
});

const icsStyles = StyleSheet.create({
  notificationCard: { borderRadius: 22 },
  filterTab: { minHeight: 48, paddingHorizontal: 16 },
  deleteBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  actionBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});

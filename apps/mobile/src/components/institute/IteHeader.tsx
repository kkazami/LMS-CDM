import React, { useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Bell, ChevronLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Text } from '../ui/Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { useAlertsStore } from '../../stores/alerts-store';
import { useMoreMenu } from '../navigation/MoreMenuDrawer';
import { API_BASE_URL } from '../../lib/constants';
import { courseCoverSource } from '../../lib/course-cover';
import { iteInk, iteTint } from '../../lib/ite-design';

export function IteHeader({
  teacher = false,
  title,
  onBack,
  rightAction,
}: {
  teacher?: boolean;
  title?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { toolsReturnFocus } = useMobilePresentation();
  const accountButton = useRef<React.ComponentRef<typeof View>>(null);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const unread = useAlertsStore((s) => s.unreadCount);
  const { openMenu } = useMoreMenu();

  const role = teacher ? 'teacher' : 'student';
  const initials = (user?.name?.trim() || 'ITE')
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const avatar = courseCoverSource(user?.avatarUrl, API_BASE_URL, token);
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top,
        },
      ]}
    >
      <View style={styles.content}>
        {onBack && (
          <SurfacePressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onBack}
            style={styles.back}
          >
            <ChevronLeft size={28} strokeWidth={2.2} color={accent} />
          </SurfacePressable>
        )}
        <View style={styles.context}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[
              styles.title,
              { color: theme.colors.text, marginLeft: onBack ? 0 : 8 },
            ]}
          >
            {title || 'Home'}
          </Text>
        </View>
        {rightAction}
        <SurfacePressable
          accessibilityRole="button"
          accessibilityLabel={`Notifications, ${unread} unread`}
          style={styles.icon}
          onPress={() => router.navigate(`/${role}/(tabs)/alerts` as never)}
        >
          <Bell size={21} color={theme.colors.text} />
          {unread > 0 && (
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: theme.isDark ? '#FF453A' : '#FF3B30',
                  borderColor: theme.colors.background,
                },
              ]}
            />
          )}
        </SurfacePressable>
        <SurfacePressable
          ref={accountButton}
          accessibilityRole="button"
          accessibilityLabel="Open account and tools"
          style={styles.icon}
          onPress={() => {
            toolsReturnFocus.current = accountButton.current;
            openMenu();
          }}
        >
          {avatar ? (
            <Image source={avatar} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: tint }]}>
              <Text style={[styles.initials, { color: accent }]}>{initials}</Text>
            </View>
          )}
        </SurfacePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 0,
  },
  content: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    gap: 2,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  context: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  back: {
    minWidth: 42,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 40,
    minHeight: 44,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    fontSize: 13,
    fontWeight: '700',
  },
  dot: {
    position: 'absolute',
    top: 10,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
});

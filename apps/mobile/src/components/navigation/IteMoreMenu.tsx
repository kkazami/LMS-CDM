import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Archive,
  Award,
  BarChart2,
  BookOpen,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Cpu,
  ExternalLink,
  FileCheck,
  FileText,
  Film,
  FlaskConical,
  FolderDown,
  GraduationCap,
  Layers,
  LogOut,
  MessageCircle,
  Moon,
  Music,
  NotebookPen,
  Shield,
  Sparkles,
  Sun,
  Table,
  Trophy,
  UserRound,
  Video,
  type LucideIcon,
} from 'lucide-react-native';
import { GroupedSection, ListRow } from '../ui/GroupedList';
import { Text } from '../ui/Text';
import { SheetModal, SheetDragHandle } from '../ui/SheetModal';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { useThemeStore } from '../../stores/theme-store';
import { useIteOwlStore } from '../../stores/ite-owl-store';
import { isIteOwlUser } from '../../lib/ite-owl-geometry';
import { useReducedMotion } from '../../lib/design-system';
import { getCanonicalInstituteName } from '../../lib/theme';
import { API_BASE_URL, getWebBaseUrl } from '../../lib/constants';
import { courseCoverSource } from '../../lib/course-cover';
import { iteInk, iteTint, iteType } from '../../lib/ite-design';
import {
  buildIteWebUrl,
  getIteMoreMenuSections,
  type IteMenuIconName,
} from '../../lib/ite-programs';
import { ProfileEditModal } from '../profile/ProfileEditModal';
import type { MoreMenuContextType } from './MoreMenuDrawer';
import { showAlert } from '../ui/AppDialog';

const MENU_ICONS: Record<IteMenuIconName, LucideIcon> = {
  Archive,
  Award,
  BarChart2,
  BookOpen,
  CheckSquare,
  ClipboardList,
  Cpu,
  FileCheck,
  FileText,
  Film,
  FlaskConical,
  FolderDown,
  GraduationCap,
  Layers,
  Music,
  NotebookPen,
  Table,
  Trophy,
  Video,
};

function focus(target: React.ComponentRef<typeof View> | null) {
  if (!target) return;
  if (Platform.OS === 'web') target.focus();
  else {
    const handle = findNodeHandle(target);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }
}

export function IteMoreMenu({
  children,
  role,
  context: Context,
}: {
  children: React.ReactNode;
  role: 'STUDENT' | 'TEACHER';
  context: React.Context<MoreMenuContextType>;
}) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { toolsReturnFocus } = useMobilePresentation();
  const reduced = useReducedMotion();

  const [isOpen, setOpen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const owlHidden = useIteOwlStore((s) => s.hidden);
  const showOwlControls = isIteOwlUser(user);

  const titleRef = useRef<Text>(null);
  const restoreFocus = useRef(true);
  const wasOpen = useRef(false);

  const teacher = role === 'TEACHER';
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const avatar = courseCoverSource(user?.avatarUrl, API_BASE_URL, token);
  const initials = (user?.name?.trim() || (teacher ? 'P' : 'S'))
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  useEffect(() => {
    const closed = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (!closed || !restoreFocus.current) return;
    const target = toolsReturnFocus.current;
    const timer = setTimeout(() => {
      if (restoreFocus.current && target === toolsReturnFocus.current) {
        focus(target);
      }
    }, reduced ? 0 : 240);
    return () => clearTimeout(timer);
  }, [isOpen, reduced, toolsReturnFocus]);

  const open = useCallback(() => {
    restoreFocus.current = true;
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const handleNavigate = (route: string) => {
    restoreFocus.current = false;
    close();
    router.push(route as never);
  };

  const handleOpenWeb = async (subPath: string) => {
    restoreFocus.current = false;
    close();
    try {
      const url = buildIteWebUrl(getWebBaseUrl(), subPath, user?.institute?.code);
      const supported = await Linking.canOpenURL(url).catch(() => true);
      if (supported) {
        await Linking.openURL(url);
      } else {
        showAlert('Unable to Open Web Link', `Please open ${url} in your browser.`);
      }
    } catch {
      showAlert('Error', 'Unable to open the web link.');
    }
  };

  const handleLogout = () => {
    restoreFocus.current = false;
    close();
    void useIteOwlStore.getState().syncUser(null);
    void logout();
    router.replace('/(auth)/login');
  };

  const handleOpenOwlChat = () => {
    restoreFocus.current = false;
    close();
    setTimeout(() => {
      useIteOwlStore.getState().openChat();
    }, reduced ? 40 : 220);
  };

  const sections = getIteMoreMenuSections(user, role);
  const nonWebSections = sections.filter((section) => !section.isWebSection);
  const webSection = sections.find((section) => section.isWebSection);

  const instituteName = getCanonicalInstituteName(
    user?.institute?.code,
    user?.institute?.name || theme.name
  );

  return (
    <Context.Provider
      value={{
        isOpen,
        openMenu: open,
        closeMenu: close,
        toggleMenu: () => {
          if (isOpen) close();
          else open();
        },
      }}
    >
      <View
        style={{ flex: 1 }}
        accessibilityElementsHidden={isOpen}
        importantForAccessibility={isOpen ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>

      <SheetModal
        visible={isOpen}
        onClose={close}
        onShow={() => focus(titleRef.current)}
        closeAccessibilityLabel="Close tools menu"
      >
        <View
          testID="ite-tools-sheet"
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.background,
              maxHeight: height - insets.top - 12,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <SheetDragHandle>
            <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
            <View style={styles.header}>
              <Text
                ref={titleRef}
                accessible
                accessibilityRole="header"
                style={[iteType.title, { color: theme.colors.text, flex: 1 }]}
              >
                {teacher ? 'Instructor tools' : 'Your learning space'}
              </Text>
              <SurfacePressable
                accessibilityRole="button"
                accessibilityLabel="Close tools menu"
                onPress={close}
                hitSlop={10}
                style={styles.done}
              >
                <Text style={[iteType.headline, { color: accent }]}>Done</Text>
              </SurfacePressable>
            </View>
          </SheetDragHandle>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            {/* Account & Appearance */}
            <GroupedSection>
              <SurfacePressable
                accessibilityRole="button"
                accessibilityLabel="Edit Profile"
                onPress={() => {
                  restoreFocus.current = false;
                  close();
                  setTimeout(() => setShowProfileModal(true), reduced ? 50 : 280);
                }}
                style={({ pressed }) => [
                  styles.profile,
                  pressed && { backgroundColor: theme.colors.cardSecondary },
                ]}
              >
                <View style={[styles.avatar, { backgroundColor: tint }]}>
                  {avatar ? (
                    <Image
                      source={avatar}
                      style={styles.avatarImage}
                      accessibilityIgnoresInvertColors
                    />
                  ) : initials ? (
                    <Text style={[styles.initials, { color: accent }]}>{initials}</Text>
                  ) : (
                    <UserRound size={24} color={accent} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[iteType.headline, { color: theme.colors.text }]}
                  >
                    {teacher
                      ? `Prof. ${user?.name || 'Faculty'}`
                      : user?.name || 'Student Account'}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[iteType.footnote, { color: theme.colors.textSecondary }]}
                  >
                    {user?.email || instituteName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[iteType.caption, { color: accent, marginTop: 2 }]}
                  >
                    {instituteName}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.colors.textMuted} aria-hidden />
              </SurfacePressable>

              <ListRow
                title={theme.isDark ? 'Dark Mode' : 'Light Mode'}
                icon={theme.isDark ? Moon : Sun}
                iconBackground={tint}
                iconColor={accent}
                accessory={
                  <Switch
                    accessibilityLabel="Dark appearance"
                    value={theme.isDark}
                    onValueChange={() => {
                      void toggleTheme();
                    }}
                    trackColor={{
                      false: theme.colors.border,
                      true: theme.colors.primary,
                    }}
                    thumbColor="#FFFFFF"
                  />
                }
              />

              {showOwlControls && (
                <>
                  <ListRow
                    title="ITE Owl Assistant"
                    subtitle="Open chat without using the floating bubble"
                    icon={MessageCircle}
                    iconBackground={tint}
                    iconColor={accent}
                    accessibilityLabel="Open ITE Owl Assistant chat"
                    onPress={handleOpenOwlChat}
                  />
                  <ListRow
                    title="Floating Owl"
                    subtitle={owlHidden ? 'Hidden on screen' : 'Visible above tab bar'}
                    icon={Sparkles}
                    iconBackground={tint}
                    iconColor={accent}
                    accessory={
                      <Switch
                        accessibilityLabel="Show Floating Owl"
                        value={!owlHidden}
                        onValueChange={(nextVisible) => {
                          useIteOwlStore.getState().setHidden(user, !nextVisible);
                        }}
                        trackColor={{
                          false: theme.colors.border,
                          true: theme.colors.primary,
                        }}
                        thumbColor="#FFFFFF"
                      />
                    }
                  />
                </>
              )}
            </GroupedSection>

            {/* Grouped sections: Classes, Study/Teaching tools, and optional Program tools */}
            {nonWebSections.map((section) => (
              <GroupedSection key={section.title} title={section.title}>
                {section.items.map((item) => (
                  <ListRow
                    key={item.id}
                    title={item.title}
                    subtitle={item.subtitle}
                    icon={MENU_ICONS[item.icon]}
                    iconBackground={tint}
                    iconColor={accent}
                    accessibilityLabel={item.accessibilityLabel}
                    accessibilityHint={item.accessibilityHint}
                    chevron={item.webSubPath ? false : undefined}
                    accessory={
                      item.webSubPath ? (
                        <ExternalLink
                          size={16}
                          color={theme.colors.textMuted}
                          aria-hidden
                        />
                      ) : undefined
                    }
                    onPress={() => {
                      if (item.webSubPath) void handleOpenWeb(item.webSubPath);
                      else if (item.route) handleNavigate(item.route);
                    }}
                  />
                ))}
              </GroupedSection>
            ))}

            {/* More on the web */}
            <GroupedSection
              title={webSection?.items.length ? webSection.title : undefined}
              footer={`${user?.institute?.code?.toUpperCase() || 'ITE'} · CdM LMS Mobile`}
            >
              {(webSection?.items ?? []).map((item) => (
                <ListRow
                  key={item.id}
                  title={item.title}
                  subtitle={item.subtitle}
                  icon={MENU_ICONS[item.icon]}
                  iconBackground={tint}
                  iconColor={accent}
                  accessibilityLabel={item.accessibilityLabel}
                  accessibilityHint={item.accessibilityHint}
                  chevron={false}
                  accessory={
                    <ExternalLink
                      size={16}
                      color={theme.colors.textMuted}
                      aria-hidden
                    />
                  }
                  onPress={() => item.webSubPath && void handleOpenWeb(item.webSubPath)}
                />
              ))}
              <ListRow
                title={`${user?.institute?.code?.toUpperCase() || 'ITE'} · CdM LMS Mobile`}
                icon={Shield}
                iconBackground={theme.colors.cardSecondary}
                iconColor={theme.colors.textSecondary}
                chevron={false}
              />
            </GroupedSection>

            {/* Sign Out */}
            <GroupedSection>
              <SurfacePressable
                accessibilityRole="button"
                accessibilityLabel="Sign Out"
                onPress={handleLogout}
                style={({ pressed }) => [
                  styles.signOut,
                  pressed && { backgroundColor: theme.colors.cardSecondary },
                ]}
              >
                <LogOut size={19} color={theme.colors.danger} aria-hidden />
                <Text
                  style={[
                    iteType.body,
                    { color: theme.colors.danger, fontWeight: '600' },
                  ]}
                >
                  Sign Out
                </Text>
              </SurfacePressable>
            </GroupedSection>
          </ScrollView>
        </View>
      </SheetModal>

      <ProfileEditModal
        visible={showProfileModal}
        onClose={() => setShowProfileModal(false)}
      />
    </Context.Provider>
  );
}

const styles = StyleSheet.create({
  sheet: {
    width: '100%',
    flexShrink: 1,
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    marginTop: 6,
    alignSelf: 'center',
  },
  header: {
    paddingLeft: 20,
    paddingRight: 12,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  done: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  profile: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontSize: 18,
    fontWeight: '700',
  },
  signOut: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});

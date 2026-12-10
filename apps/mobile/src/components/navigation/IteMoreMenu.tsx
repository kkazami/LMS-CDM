import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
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
  Award,
  BarChart2,
  BookOpen,
  CheckSquare,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileCheck,
  FileText,
  Film,
  FlaskConical,
  FolderDown,
  Layers,
  LogOut,
  Moon,
  Music,
  NotebookPen,
  Shield,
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
import { useReducedMotion } from '../../lib/design-system';
import { getCanonicalInstituteName } from '../../lib/theme';
import { API_BASE_URL, getWebBaseUrl } from '../../lib/constants';
import { courseCoverSource } from '../../lib/course-cover';
import { iteInk, iteTint, iteType } from '../../lib/ite-design';
import {
  buildIteWebUrl,
  getIteUniqueProgramFeatureForUser,
  type IteProgramFeatureIcon,
} from '../../lib/ite-programs';
import { ProfileEditModal } from '../profile/ProfileEditModal';
import type { MoreMenuContextType } from './MoreMenuDrawer';

interface MenuItemDef {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  route?: string;
  webSubPath?: string;
}

interface MenuSectionDef {
  title: string;
  items: MenuItemDef[];
}

const PROGRAM_FEATURE_ICONS: Record<IteProgramFeatureIcon, LucideIcon> = {
  Music,
  BookOpen,
  Cpu,
  FlaskConical,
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
        Alert.alert('Unable to Open Web Link', `Please open ${url} in your browser.`);
      }
    } catch {
      Alert.alert('Error', 'Unable to open the web link.');
    }
  };

  const handleLogout = () => {
    restoreFocus.current = false;
    close();
    void logout();
    router.replace('/(auth)/login');
  };

  const programFeature = getIteUniqueProgramFeatureForUser(user, role);

  // Titled inset-grouped sections matching the ICS menu layout while keeping
  // exact feature parity for every ITE student and teacher item.
  const sections: MenuSectionDef[] = teacher
    ? [
        {
          title: 'Classes',
          items: [
            {
              icon: Video,
              title: 'Class Meetings',
              accessibilityLabel: 'Class Meetings',
              route: '/teacher/meetings',
            },
            {
              icon: Film,
              title: 'Lecture Videos',
              accessibilityLabel: 'Lecture Videos',
              route: '/teacher/lecture-videos',
            },
            {
              icon: FolderDown,
              title: 'Syllabus & Materials',
              accessibilityLabel: 'Syllabus & Materials',
              route: '/teacher/(tabs)/courses',
            },
            {
              icon: FileCheck,
              title: 'Grading Queue',
              accessibilityLabel: 'Grading Queue',
              route: '/teacher/(tabs)/courses',
            },
          ],
        },
        {
          title: 'Teaching tools',
          items: [
            {
              icon: NotebookPen,
              title: 'My Notes',
              accessibilityLabel: 'My Notes',
              route: '/teacher/notes',
            },
          ],
        },
      ]
    : [
        {
          title: 'Classes',
          items: [
            {
              icon: BookOpen,
              title: 'Learning Materials',
              accessibilityLabel: 'Learning Materials',
              route: '/student/learning-materials',
            },
            {
              icon: CheckSquare,
              title: 'Tasks & Calendar',
              accessibilityLabel: 'Tasks & Calendar',
              route: '/student/tasks',
            },
            {
              icon: Video,
              title: 'Class Meetings',
              accessibilityLabel: 'Class Meetings',
              route: '/student/meetings',
            },
            {
              icon: Film,
              title: 'Lecture Videos',
              accessibilityLabel: 'Lecture Videos',
              route: '/student/lecture-videos',
            },
          ],
        },
        {
          title: 'Study tools',
          items: [
            {
              icon: NotebookPen,
              title: 'My Notes',
              accessibilityLabel: 'My Notes',
              route: '/student/notes',
            },
            {
              icon: Layers,
              title: 'Flashcards',
              accessibilityLabel: 'Flashcards',
              route: '/student/flashcards',
            },
            {
              icon: Award,
              title: 'Badges & Rewards',
              accessibilityLabel: 'Badges and Rewards',
              route: '/student/achievements',
            },
          ],
        },
        ...(programFeature
          ? [
              {
                title: 'Program tools',
                items: [
                  {
                    icon: PROGRAM_FEATURE_ICONS[programFeature.icon],
                    title: programFeature.title,
                    subtitle: programFeature.programCode,
                    accessibilityLabel: `${programFeature.title} on web`,
                    accessibilityHint: programFeature.description,
                    webSubPath: programFeature.webSubPath,
                  },
                ],
              },
            ]
          : []),
      ];

  const webItems: MenuItemDef[] = teacher
    ? [
        {
          icon: BarChart2,
          title: 'Student Analytics & Risk',
          accessibilityLabel: 'Student Analytics on web',
          webSubPath: '/analytics',
        },
        {
          icon: Table,
          title: 'Full Gradebook Matrix',
          accessibilityLabel: 'Full Gradebook on web',
          webSubPath: '/courses',
        },
        {
          icon: FileText,
          title: 'Quiz & Form Builder',
          accessibilityLabel: 'Quiz & Form Builder on web',
          webSubPath: '/assignments',
        },
        {
          icon: Trophy,
          title: 'Season EXP Manager',
          accessibilityLabel: 'Leaderboard Season Manager on web',
          webSubPath: '/manage-leaderboard',
        },
      ]
    : [
        {
          icon: Table,
          title: 'Full Academic Gradebook',
          accessibilityLabel: 'Open Academic Gradebook on web',
          webSubPath: '/grades',
        },
        {
          icon: FileText,
          title: 'Quizzes & Forms',
          accessibilityLabel: 'Open Quizzes on web',
          webSubPath: '/assignments',
        },
      ];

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
            </GroupedSection>

            {/* Grouped sections: Classes, Study/Teaching tools, and optional Program tools */}
            {sections.map((section) => (
              <GroupedSection key={section.title} title={section.title}>
                {section.items.map((item) => (
                  <ListRow
                    key={item.title}
                    title={item.title}
                    subtitle={item.subtitle}
                    icon={item.icon}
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
              title="More on the web"
              footer={`${user?.institute?.code?.toUpperCase() || 'ITE'} · CdM LMS Mobile`}
            >
              {webItems.map((item) => (
                <ListRow
                  key={item.title}
                  title={item.title}
                  icon={item.icon}
                  iconBackground={tint}
                  iconColor={accent}
                  accessibilityLabel={item.accessibilityLabel}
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

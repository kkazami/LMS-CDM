import React from 'react';
import { useRouter } from 'expo-router';
import { useMoreMenu } from '../../../../src/components/navigation/MoreMenuDrawer';

/**
 * The More tab never shows a page of its own: the tab bar opens the tools menu
 * directly, and a deep link here opens that menu over the dashboard.
 */
export default function StudentMoreScreen() {
  const router = useRouter();
  const { openMenu } = useMoreMenu();

  React.useEffect(() => {
    openMenu();
    router.replace('/student/dashboard');
  }, [openMenu, router]);

  return null;
}

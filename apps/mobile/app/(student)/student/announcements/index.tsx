import React from 'react';
import { Redirect } from 'expo-router';
import { isIcsUser } from '../../../../src/lib/ite-eligibility';
import { StudentAnnouncementsScreen } from '../../../../src/screens/StudentAnnouncementsScreen';
import { useAuthStore } from '../../../../src/stores/auth-store';

export default function AnnouncementsRoute() {
  const user = useAuthStore(state => state.user);

  return isIcsUser(user)
    ? <Redirect href={{ pathname: '/student/alerts', params: { section: 'announcements' } }} />
    : <StudentAnnouncementsScreen />;
}

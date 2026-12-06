import React from 'react';
import { Stack, Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuthStore } from '../../src/stores/auth-store';

export default function TeacherRootLayout() {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  if (isLoading) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator accessibilityLabel="Opening your teaching space" /></View>;
  // A missing or expired session (expireSession clears user and isAuthenticated) returns to sign-in.
  if (!isAuthenticated || !user) return <Redirect href="/(auth)/login" />;
  const role = (user.role || '').toUpperCase();
  if (role !== 'PROFESSOR' && role !== 'TEACHER') return <Redirect href="/" />;
  return (
    <Stack
      key={user.id}
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}

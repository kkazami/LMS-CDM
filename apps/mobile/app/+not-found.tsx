import React from 'react';
import { useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';
import { StatusScreen } from '../src/components/common/StatusScreen';

export default function NotFoundScreen() {
  const router = useRouter();
  return <StatusScreen icon={Compass} title="Page not found" message="This page does not exist, or you do not have access to it." actionLabel="Back to home" onAction={() => router.replace('/')} />;
}

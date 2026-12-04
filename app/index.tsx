import { Redirect, type Href } from 'expo-router';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';

export default function IndexScreen() {
  const onboardingCompleted = useAppPrefsStore((s) => s.onboardingCompleted);
  const target = (onboardingCompleted ? '/(tabs)' : '/onboarding') as Href;
  return <Redirect href={target} />;
}

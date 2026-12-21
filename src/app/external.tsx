import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ExternalScreen } from '@/screens/external-screen';

export default function ExternalRoute() {
  const { uri } = useLocalSearchParams<{ uri?: string }>();
  return <ExternalScreen uri={uri} />;
}

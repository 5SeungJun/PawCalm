import { useLocalSearchParams } from 'expo-router';
import { RecordEditorScreen } from '@/features/history/RecordEditorScreen';

export default function RecordEditorRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const resolvedId = Array.isArray(id) ? (id[0] ?? 'new') : (id ?? 'new');
  return <RecordEditorScreen recordId={resolvedId} />;
}

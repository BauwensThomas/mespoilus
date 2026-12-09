import { createAdminClient } from '@/lib/supabase/server';
import QuestionsAdminClient, { type QuestionRow, type BreedOption } from './QuestionsAdminClient';

export const dynamic = 'force-dynamic';

export default async function QuestionsAdminPage() {
  const supabase = createAdminClient();
  const [{ data: questions }, { data: breeds }] = await Promise.all([
    supabase.from('breed_questions').select('*').order('created_at', { ascending: false }).limit(300),
    supabase.from('breeds').select('animal, slug, name').order('name').limit(1000),
  ]);
  return <QuestionsAdminClient initial={(questions ?? []) as QuestionRow[]} breeds={(breeds ?? []) as BreedOption[]} />;
}

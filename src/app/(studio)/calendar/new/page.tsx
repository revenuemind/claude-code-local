import { Composer } from '@/components/calendar/Composer';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams; return <Composer day={q.day && /^\d{4}-\d\d-\d\d$/.test(q.day) ? q.day : null} short={q.short ?? null} />;
}

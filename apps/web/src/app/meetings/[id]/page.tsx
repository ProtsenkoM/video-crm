import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import RecordingSection from './recording';
import { transcriptionStatuses, type Recording } from './recording-types';

const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
export default async function MeetingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const token = (await cookies()).get('access_token')?.value;
  if (!token) redirect('/login');
  const headers = { Authorization: `Bearer ${token}` };
  const response = await fetch(`${apiUrl}/meetings/${encodeURIComponent(id)}`, {
    headers,
    cache: 'no-store',
  }).catch(() => null);
  if (response?.status === 401) redirect('/login');
  if (response?.status === 404 || response?.status === 403) notFound();
  if (!response?.ok) return <ErrorPage />;
  const meeting = await response.json();
  if (
    !meeting ||
    typeof meeting.title !== 'string' ||
    typeof meeting.date !== 'string' ||
    !Number.isFinite(Date.parse(meeting.date)) ||
    !Array.isArray(meeting.participants) ||
    !meeting.participants.every((p: unknown) => typeof p === 'string')
  )
    return <ErrorPage />;
  const recordingResponse = await fetch(
    `${apiUrl}/meetings/${encodeURIComponent(id)}/recording`,
    { headers, cache: 'no-store' },
  ).catch(() => null);
  if (recordingResponse?.status === 401) redirect('/login');
  if (
    !recordingResponse ||
    (!recordingResponse.ok && recordingResponse.status !== 404)
  )
    return <ErrorPage />;
  let recording: Recording | null = null;
  if (recordingResponse.ok) {
    const data = await recordingResponse.json();
    if (
      !data ||
      typeof data.originalName !== 'string' ||
      typeof data.sizeBytes !== 'number' ||
      !transcriptionStatuses.includes(data.transcriptionStatus)
    )
      return <ErrorPage />;
    recording = data;
  }
  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link href="/" className="dashboard-brand">
          video<span>crm</span>
          <b>.</b>
        </Link>
        <form action="/api/logout" method="post">
          <button className="logout-button" type="submit">
            Выйти
          </button>
        </form>
      </header>
      <div className="dashboard-content meeting-page">
        <Link className="back-link" href="/">
          ← Все встречи
        </Link>
        <div className="dashboard-heading">
          <div>
            <div className="form-kicker">ВСТРЕЧА</div>
            <h1>
              {meeting.title}
              <span className="heading-dot">.</span>
            </h1>
            <p>
              {new Intl.DateTimeFormat('ru-RU', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'UTC',
              }).format(new Date(meeting.date))}{' '}
              UTC ·{' '}
              {meeting.participants.length
                ? meeting.participants.join(', ')
                : 'Без участников'}
            </p>
          </div>
        </div>
        <RecordingSection id={id} recording={recording} />
      </div>
    </main>
  );
}
function ErrorPage() {
  return (
    <main className="dashboard-page">
      <div className="dashboard-content">
        <section className="dashboard-panel service-error" role="alert">
          <h1>Не удалось загрузить встречу</h1>
          <p>Проверьте подключение и попробуйте ещё раз.</p>
          <a href="" className="retry-button">
            Повторить
          </a>
        </section>
      </div>
    </main>
  );
}

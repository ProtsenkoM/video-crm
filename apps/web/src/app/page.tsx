import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

interface Meeting {
  id: string;
  title: string;
  date: string;
  participants: string[];
}

const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

function recentMeetings(meetings: Meeting[]): Meeting[] {
  const now = Date.now();
  return meetings
    .filter((meeting) => Date.parse(meeting.date) <= now)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 3);
}

function MeetingList({ meetings }: { meetings: Meeting[] }) {
  return (
    <ul className="meeting-list">
      {meetings.map((meeting) => (
        <li className="meeting-row" key={meeting.id}>
          <div className="meeting-details">
            <h3>
              <Link
                className="meeting-link"
                href={`/meetings/${encodeURIComponent(meeting.id)}`}
              >
                {meeting.title}
              </Link>
            </h3>
            <p>
              {meeting.participants.length
                ? meeting.participants.join(', ')
                : 'Без участников'}
            </p>
          </div>
          <time dateTime={meeting.date}>
            {dateFormatter.format(new Date(meeting.date))} UTC
          </time>
        </li>
      ))}
    </ul>
  );
}

export default async function Home() {
  const token = (await cookies()).get('access_token')?.value;
  if (!token) redirect('/login');
  const headers = { Authorization: `Bearer ${token}` };

  const profileResponse = await fetch(`${apiUrl}/auth/me`, {
    headers,
    cache: 'no-store',
  }).catch(() => null);
  if (profileResponse?.status === 401) redirect('/login');
  if (!profileResponse?.ok) return <ServiceError />;
  const profile: unknown = await profileResponse.json().catch(() => null);
  if (
    !profile ||
    typeof profile !== 'object' ||
    !('email' in profile) ||
    typeof profile.email !== 'string'
  )
    return <ServiceError />;

  const response = await fetch(`${apiUrl}/meetings`, {
    headers,
    cache: 'no-store',
  }).catch(() => null);
  if (response?.status === 401) redirect('/login');
  if (!response?.ok) return <ServiceError email={profile.email} />;
  const data: unknown = await response.json().catch(() => null);
  if (
    !Array.isArray(data) ||
    !data.every(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.date === 'string' &&
        Number.isFinite(Date.parse(item.date)) &&
        Array.isArray(item.participants) &&
        item.participants.every((p: unknown) => typeof p === 'string'),
    )
  )
    return <ServiceError email={profile.email} />;
  const meetings = data as Meeting[];
  const recent = recentMeetings(meetings);

  return (
    <DashboardShell email={profile.email}>
      <div className="dashboard-heading">
        <div>
          <div className="form-kicker">ВАШЕ ПРОСТРАНСТВО</div>
          <h1>
            Встречи и общение<span className="heading-dot">.</span>
          </h1>
          <p>Всё важное о ваших встречах в одном месте.</p>
        </div>
        <div className="meeting-count">
          <span>ВСЕГО ВСТРЕЧ</span>
          <strong>{meetings.length}</strong>
        </div>
      </div>
      <div className="dashboard-grid">
        <section className="dashboard-panel" aria-labelledby="all-meetings">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">ВАШИ ПЛАНЫ</span>
              <h2 id="all-meetings">Все встречи</h2>
            </div>
            <span className="panel-count">{meetings.length}</span>
          </div>
          {meetings.length ? (
            <MeetingList meetings={meetings} />
          ) : (
            <p className="empty-state">
              У вас пока нет встреч. Созданные встречи появятся здесь.
            </p>
          )}
        </section>
        <section className="dashboard-panel" aria-labelledby="recent-meetings">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">ИСТОРИЯ</span>
              <h2 id="recent-meetings">Последние встречи</h2>
            </div>
          </div>
          <p className="panel-description">Три последние прошедшие встречи</p>
          {recent.length ? (
            <MeetingList meetings={recent} />
          ) : (
            <p className="empty-state">Прошедших встреч пока нет.</p>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}

function DashboardShell({
  children,
  email,
}: {
  children: React.ReactNode;
  email?: string;
}) {
  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div className="dashboard-brand">
          video<span>crm</span>
          <b>.</b>
        </div>
        <div className="dashboard-account">
          {email && <span className="account-email">{email}</span>}
          <form action="/api/logout" method="post">
            <button className="logout-button" type="submit">
              Выйти
            </button>
          </form>
        </div>
      </header>
      <div className="dashboard-content">{children}</div>
    </main>
  );
}

function ServiceError({ email }: { email?: string }) {
  return (
    <DashboardShell email={email}>
      <section className="dashboard-panel service-error" role="alert">
        <h1>Не удалось загрузить данные</h1>
        <p>Проверьте подключение и попробуйте ещё раз.</p>
        <form action="/" method="get">
          <button className="retry-button" type="submit">
            Повторить
          </button>
        </form>
      </section>
    </DashboardShell>
  );
}

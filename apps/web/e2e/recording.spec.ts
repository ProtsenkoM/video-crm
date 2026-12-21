import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

const api = 'http://localhost:3211';
const password = 'browser-test-password';
const emails: string[] = [];
const mp4 = Buffer.from(
  '000000186674797069736f6d0000000069736f6d6d703432',
  'hex',
);

test.beforeAll(async ({ request }) => {
  await expect
    .poll(
      async () => {
        try {
          return (await request.get(`${api}/auth/me`)).status();
        } catch {
          return 0;
        }
      },
      { timeout: 60_000 },
    )
    .toBe(401);
});

test.afterAll(async () => {
  const pool = new Pool({
    connectionString:
      process.env.TEST_DATABASE_URL ??
      'postgresql://video_crm:video_crm_local@localhost:5432/video_crm_test',
  });
  try {
    await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [
      emails,
    ]);
  } finally {
    await pool.end();
  }
});

test.beforeEach(async ({ request, page }) => {
  const email = `browser-${randomUUID()}@example.com`;
  emails.push(email);
  const registration = await request.post(`${api}/auth/register`, {
    data: { email, password },
  });
  expect(registration.ok()).toBeTruthy();
  const { access_token } = await registration.json();
  const meeting = await request.post(`${api}/meetings`, {
    headers: { Authorization: `Bearer ${access_token}` },
    data: {
      title: 'Встреча для теста',
      date: '2030-01-01T12:00:00.000Z',
      participants: ['Анна'],
    },
  });
  expect(meeting.ok()).toBeTruthy();
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email*' }).fill(email);
  await page.getByRole('textbox', { name: 'Пароль*' }).fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.getByRole('link', { name: 'Встреча для теста' }).first().click();
  await expect(page).toHaveURL(/\/meetings\//);
});

test('переход из списка и проверка выбранного файла', async ({ page }) => {
  await expect(
    page.getByRole('heading', { name: 'Встреча для теста.' }),
  ).toBeVisible();
  const input = page.getByLabel('Выбрать видео');
  await input.setInputFiles({
    name: 'audio.mp3',
    mimeType: 'audio/mpeg',
    buffer: Buffer.from('audio'),
  });
  await expect(
    page.locator('.recording-panel').getByRole('alert'),
  ).toContainText('Выберите видео в формате MP4');
  await input.setInputFiles({
    name: 'empty.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.alloc(0),
  });
  await expect(
    page.locator('.recording-panel').getByRole('alert'),
  ).toContainText('Размер файла');
  await input.setInputFiles({
    name: 'meeting.mp4',
    mimeType: 'video/mp4',
    buffer: mp4,
  });
  await expect(page.getByText('meeting.mp4 · 0 МБ')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Загрузить видео' }),
  ).toBeEnabled();
});

test('ошибка сети, повтор, сохранение и скачивание после возврата', async ({
  page,
}) => {
  await page
    .getByLabel('Выбрать видео')
    .setInputFiles({ name: 'meeting.mp4', mimeType: 'video/mp4', buffer: mp4 });
  await page.route(
    '**/api/meetings/*/recording',
    async (route) => {
      if (route.request().method() === 'POST') {
        await route.abort();
      } else {
        await route.continue();
      }
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Загрузить видео' }).click();
  await expect(
    page.locator('.recording-panel').getByRole('alert'),
  ).toContainText('Ошибка сети');
  await page.getByRole('button', { name: 'Загрузить видео' }).click();
  await expect(page.getByRole('link', { name: 'Скачать' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('meeting.mp4', { exact: true })).toBeVisible();
  await expect(page.locator('video')).toBeVisible();
  const range = await page.request.get(
    `${page.url().replace('/meetings/', '/api/meetings/')}/recording/file`,
    { headers: { Range: 'bytes=0-3' } },
  );
  expect(range.status()).toBe(206);
  expect(range.headers()['content-range']).toBe(`bytes 0-3/${mp4.length}`);
  expect(await range.body()).toEqual(mp4.subarray(0, 4));
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Скачать' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('meeting.mp4');
  expect(await readFile(await download.path())).toEqual(mp4);
});

test('прямая ссылка без сессии требует входа', async ({ page }) => {
  const meetingUrl = page.url();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await page.goto(meetingUrl);
  await expect(page).toHaveURL(/\/login$/);
  const response = await page.request.get(
    meetingUrl.replace('/meetings/', '/api/meetings/') + '/recording/file',
  );
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toContain('no-store');
});

test('показывает прогресс и отказ API, позволяя повторить', async ({
  page,
}) => {
  await page.getByLabel('Выбрать видео').setInputFiles({
    name: 'bad.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('invalid'),
  });
  await page.route(
    '**/api/meetings/*/recording',
    async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Загрузить видео' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(
    page.locator('.recording-panel').getByRole('alert'),
  ).toContainText('Файл не является MP4');
  await expect(
    page.getByRole('button', { name: 'Загрузить видео' }),
  ).toBeEnabled();
});

test('другой пользователь не открывает встречу или файл по прямой ссылке', async ({
  page,
  request,
}) => {
  const meetingUrl = page.url();
  const email = `browser-${randomUUID()}@example.com`;
  emails.push(email);
  expect(
    (
      await request.post(`${api}/auth/register`, { data: { email, password } })
    ).ok(),
  ).toBeTruthy();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(/\/login$/);
  const login = await page.request.post('http://localhost:3210/api/login', {
    data: { email, password },
  });
  expect(login.ok()).toBeTruthy();
  const response = await page.goto(meetingUrl);
  expect(response?.status()).toBe(404);
  const file = await page.request.get(
    meetingUrl.replace('/meetings/', '/api/meetings/') + '/recording/file',
  );
  expect(file.status()).toBe(404);
  const metadata = await page.request.get(
    meetingUrl.replace('/meetings/', '/api/meetings/') + '/recording',
  );
  expect(metadata.status()).toBe(404);
});

test('статус обновляется и сохраняется при возвращении, видео доступно при ошибке', async ({
  page,
}) => {
  await page
    .getByLabel('Выбрать видео')
    .setInputFiles({ name: 'meeting.mp4', mimeType: 'video/mp4', buffer: mp4 });
  await page.getByRole('button', { name: 'Загрузить видео' }).click();
  const status = page.getByRole('status');
  await expect(status).toHaveText('Транскрибация: В очереди');
  const meetingUrl = page.url();
  const id = meetingUrl.split('/').pop();
  const pool = new Pool({
    connectionString:
      process.env.TEST_DATABASE_URL ??
      'postgresql://video_crm:video_crm_local@localhost:5432/video_crm_test',
  });
  async function setStatus(value: string, transcript: string | null = null) {
    await pool.query(
      'UPDATE transcription_jobs SET status = $1, transcript = $2 WHERE recording_id = (SELECT id FROM recordings WHERE meeting_id = $3)',
      [value, transcript, id],
    );
  }
  try {
    await setStatus('processing');
    await expect(status).toHaveText('Транскрибация: В процессе', {
      timeout: 12000,
    });
    await page.goto('/');
    await page.goto(meetingUrl);
    await expect(status).toHaveText('Транскрибация: В процессе');
    await setStatus('completed', 'Текст');
    await expect(status).toHaveText('Транскрибация: Готово', {
      timeout: 12000,
    });
    await page.goto('/');
    await page.goto(meetingUrl);
    await expect(status).toHaveText('Транскрибация: Готово');
    await setStatus('failed');
    await page.reload();
    await expect(status).toHaveText('Транскрибация: Ошибка');
    await expect(page.locator('video')).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Скачать' }).click();
    const download = await downloadPromise;
    expect(await readFile(await download.path())).toEqual(mp4);
  } finally {
    await pool.end();
  }
});

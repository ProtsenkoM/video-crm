// E2E tests always use a dedicated database, never the application's DATABASE_URL.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://video_crm:video_crm_local@localhost:5432/video_crm_test';
process.env.JWT_SECRET = 'e2e-only-secret-at-least-32-bytes-long';

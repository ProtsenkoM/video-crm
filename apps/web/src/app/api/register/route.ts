import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json(
      { message: 'Некорректный запрос.' },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(
      `${process.env.API_URL ?? 'http://localhost:3001'}/auth/register`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        cache: 'no-store',
      },
    );
    if (!response.ok) {
      const message =
        response.status === 409
          ? 'Аккаунт с таким email уже существует.'
          : response.status === 400
            ? 'Проверьте email и пароль и попробуйте ещё раз.'
            : 'Не удалось создать аккаунт. Попробуйте позже.';
      return NextResponse.json({ message }, { status: response.status });
    }
    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== 'object' ||
      !('access_token' in data) ||
      typeof data.access_token !== 'string' ||
      !data.access_token
    ) {
      throw new Error('Invalid API response');
    }
    const result = NextResponse.json({ success: true }, { status: 201 });
    result.cookies.set('access_token', data.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60,
    });
    return result;
  } catch {
    return NextResponse.json(
      { message: 'Не удалось связаться с сервером. Попробуйте позже.' },
      { status: 502 },
    );
  }
}

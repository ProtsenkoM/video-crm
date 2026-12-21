import { cookies } from 'next/headers';

const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
type Context = { params: Promise<{ id: string }> };

export async function forward(request: Request, id: string, file = false) {
  const token = (await cookies()).get('access_token')?.value;
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (!token)
    return Response.json(
      { message: 'Войдите в аккаунт.' },
      { status: 401, headers },
    );
  const upstreamHeaders = new Headers({ Authorization: `Bearer ${token}` });
  for (const name of ['content-type', 'range', 'if-range']) {
    const value = request.headers.get(name);
    if (value) upstreamHeaders.set(name, value);
  }
  const query =
    file && new URL(request.url).searchParams.get('download') === '1'
      ? '?download=1'
      : '';
  try {
    const options: RequestInit & { duplex?: 'half' } = {
      method: request.method,
      headers: upstreamHeaders,
      cache: 'no-store',
      signal: request.signal,
    };
    if (request.method === 'POST') {
      options.body = request.body;
      options.duplex = 'half';
    }
    const response = await fetch(
      `${apiUrl}/meetings/${encodeURIComponent(id)}/recording${file ? '/file' : ''}${query}`,
      options,
    );
    for (const name of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'content-disposition',
    ]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return Response.json(
      { message: 'Не удалось связаться с сервером. Попробуйте ещё раз.' },
      { status: 502, headers },
    );
  }
}

export async function GET(request: Request, { params }: Context) {
  return forward(request, (await params).id);
}
export async function POST(request: Request, { params }: Context) {
  return forward(request, (await params).id);
}

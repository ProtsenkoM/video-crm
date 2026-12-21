import { forward } from '../route';

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  return forward(request, (await params).id, true);
}

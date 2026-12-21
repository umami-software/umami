import { parseRequest } from '@/lib/request';
import { json } from '@/lib/response';
import { getUserConfigs, saveUserConfigs } from '@/queries/prisma/userConfig';
import { userConfigUpdateSchema } from './schema';

export async function GET(request: Request) {
  const { auth, error } = await parseRequest(request);

  if (error) {
    return error();
  }

  return json(await getUserConfigs(auth.user.id));
}

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, userConfigUpdateSchema);

  if (error) {
    return error();
  }

  await saveUserConfigs(auth.user.id, body);

  return json(await getUserConfigs(auth.user.id));
}

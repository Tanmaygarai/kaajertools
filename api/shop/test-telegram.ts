import { handleTestTelegram, type HttpReq, type HttpRes } from '../../lib/shopCore.ts';

export default async function handler(req: HttpReq, res: HttpRes): Promise<void> {
  await handleTestTelegram(req, res);
}

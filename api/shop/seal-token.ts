import { handleSealToken, type HttpReq, type HttpRes } from '../../lib/shopCore.ts';

export default async function handler(req: HttpReq, res: HttpRes): Promise<void> {
  await handleSealToken(req, res);
}

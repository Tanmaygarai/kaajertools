import { handleShopSend, type HttpReq, type HttpRes } from '../../lib/shopCore.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: HttpReq, res: HttpRes): Promise<void> {
  await handleShopSend(req, res);
}

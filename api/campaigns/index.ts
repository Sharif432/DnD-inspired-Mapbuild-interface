import type { ApiRequestLike, ApiResponseLike } from '../../server/campaignsApi.js';
import { handleCampaignIndex } from '../../server/campaignsApi.js';

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
) {
  try {
    await handleCampaignIndex(req, res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

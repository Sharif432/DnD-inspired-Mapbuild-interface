import type { ApiRequestLike, ApiResponseLike } from '../../../server/campaignsApi';
import { handleCampaignPlayer } from '../../../server/campaignsApi';

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
) {
  try {
    await handleCampaignPlayer(req, res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

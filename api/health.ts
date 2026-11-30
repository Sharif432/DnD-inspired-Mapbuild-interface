import type { ApiRequestLike, ApiResponseLike } from '../server/campaignsApi.js';
import { handleHealth } from '../server/campaignsApi.js';

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
) {
  try {
    await handleHealth(req, res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

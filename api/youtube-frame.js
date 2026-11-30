import { fetchYouTubeFrame } from '../server/youtubeFrame.mjs';

export default async function handler(req, res) {
  const videoId = typeof req.query?.v === 'string' ? req.query.v : '';
  const ts = Number(req.query?.t ?? 0);

  if (!videoId) {
    res.status(400).json({ error: 'Missing v query parameter' });
    return;
  }

  const frame = await fetchYouTubeFrame(videoId, ts);
  if (!frame) {
    res.status(200).json(null);
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json(frame);
}

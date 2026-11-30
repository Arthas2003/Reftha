import { fetchLinkPreview } from '../server/linkPreview.mjs';

export default async function handler(req, res) {
  const rawUrl = typeof req.query?.url === 'string' ? req.query.url : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing url query parameter' });
    return;
  }

  const preview = await fetchLinkPreview(rawUrl);
  if (!preview) {
    res.status(200).json(null);
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json(preview);
}

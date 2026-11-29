const express = require('express');

const router = express.Router();

const YT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9'
};

function extractText(node) {
  if (!node) return '';
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (Array.isArray(node.runs)) {
    return node.runs.map((r) => r.text || '').join('');
  }
  return '';
}

function parseSearchResults(html) {
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
  if (!match) return [];

  const data = JSON.parse(match[1]);
  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

  const videos = [];
  for (const section of sections) {
    const items = section?.itemSectionRenderer?.contents || [];
    for (const item of items) {
      const v = item?.videoRenderer;
      if (!v || !v.videoId) continue;

      const thumbnails = v.thumbnail?.thumbnails || [];
      const bestThumb = thumbnails[thumbnails.length - 1]?.url || thumbnails[0]?.url || '';

      videos.push({
        videoId: v.videoId,
        title: extractText(v.title),
        channel: extractText(v.ownerText) || extractText(v.longBylineText),
        duration: extractText(v.lengthText) || 'LIVE',
        views: extractText(v.shortViewCountText) || extractText(v.viewCountText),
        published: extractText(v.publishedTimeText),
        thumbnail: bestThumb
      });
    }
  }
  return videos;
}

router.get('/search', async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (!query) {
    return res.status(400).json({ success: false, message: 'Search query (q) is required' });
  }

  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const response = await fetch(url, { headers: YT_HEADERS });
    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: `YouTube returned HTTP ${response.status}`
      });
    }

    const html = await response.text();
    const results = parseSearchResults(html);
    res.json({ success: true, query, results });
  } catch (error) {
    console.error('PYT YouTube search error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search YouTube: ' + error.message
    });
  }
});

module.exports = router;

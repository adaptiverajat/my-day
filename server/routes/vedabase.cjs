const express = require('express');
const cheerio = require('cheerio');
const { getTursoClient } = require('../tursoDb.cjs');

const router = express.Router();

const VEDABASE_ORIGIN = 'https://vedabase.io';
const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept-Language': 'en-US,en;q=0.9'
};

const SKIP_LIBRARY_SLUGS = new Set(['transcripts', 'letters', 'search', 'donate', 'about']);

let libraryCache = { data: null, fetchedAt: 0 };
const pageCache = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000;

function normalizeLibraryPath(rawPath) {
  let p = String(rawPath || '').trim();
  if (!p.startsWith('/en/library/')) return null;
  if (p.includes('..') || p.includes('://')) return null;
  p = p.split('#')[0].split('?')[0];
  if (!p.endsWith('/')) p += '/';
  return p;
}

function getBookSlug(libPath) {
  const parts = libPath.replace(/^\/en\/library\//, '').split('/').filter(Boolean);
  return parts[0] || '';
}

async function fetchHtml(libPath) {
  const now = Date.now();
  const cached = pageCache.get(libPath);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.html;
  }

  const res = await fetch(`${VEDABASE_ORIGIN}${libPath}`, { headers: FETCH_HEADERS });
  if (!res.ok) {
    throw new Error(`Vedabase returned HTTP ${res.status}`);
  }
  const html = await res.text();
  pageCache.set(libPath, { html, fetchedAt: now });
  if (pageCache.size > 120) {
    const oldestKey = pageCache.keys().next().value;
    pageCache.delete(oldestKey);
  }
  return html;
}

router.get('/library', async (req, res) => {
  try {
    const now = Date.now();
    if (libraryCache.data && now - libraryCache.fetchedAt < CACHE_TTL_MS) {
      return res.json({ success: true, books: libraryCache.data });
    }

    const html = await fetchHtml('/en/library/');
    const $ = cheerio.load(html);
    const seen = new Set();
    const books = [];

    $('a[href^="/en/library/"]').each((_, el) => {
      const href = normalizeLibraryPath($(el).attr('href'));
      if (!href) return;
      const match = href.match(/^\/en\/library\/([a-z0-9-]+)\/$/);
      if (!match) return;
      const slug = match[1];
      if (SKIP_LIBRARY_SLUGS.has(slug) || seen.has(slug)) return;

      const title = $(el).text().replace(/\s+/g, ' ').trim();
      if (!title || title.length < 2) return;

      seen.add(slug);
      books.push({ slug, path: href, title });
    });

    libraryCache = { data: books, fetchedAt: now };
    res.json({ success: true, books });
  } catch (error) {
    console.error('Vedabase library error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get('/page', async (req, res) => {
  const libPath = normalizeLibraryPath(req.query.path);
  if (!libPath) {
    return res.status(400).json({ success: false, message: 'Valid /en/library/... path is required' });
  }

  try {
    const html = await fetchHtml(libPath);
    const $ = cheerio.load(html);

    const h1Text = $('h1').first().text().replace(/\s+/g, ' ').trim();
    const docTitle = $('title').text().replace(/\s*\|\s*Vedabase.*$/i, '').trim();
    const title = h1Text || docTitle || libPath;

    // Extract direct or deeper child links within this book/section
    const children = [];
    const seenChildren = new Set();
    $('a[href^="/en/library/"]').each((_, el) => {
      const rawHref = $(el).attr('href') || '';
      if (rawHref.includes('advanced-view')) return;
      const childPath = normalizeLibraryPath(rawHref);
      if (!childPath || childPath === libPath) return;
      if (!childPath.startsWith(libPath)) return;

      // Keep immediate children (one segment deeper than libPath)
      const rel = childPath.slice(libPath.length).replace(/\/$/, '');
      if (!rel || rel.includes('/')) return;
      if (seenChildren.has(childPath)) return;

      let label = $(el).text().replace(/\s+/g, ' ').trim();
      if (!label || /^(Default View|Advanced View)$/i.test(label)) return;

      if (label.endsWith(':')) {
        const parentTxt = $(el).parent().text().replace(/\s+/g, ' ').trim();
        if (parentTxt.length > label.length) {
          label = parentTxt.length > 120 ? parentTxt.slice(0, 117) + '…' : parentTxt;
        }
      }

      seenChildren.add(childPath);
      children.push({ path: childPath, title: label });
    });

    // Extract structured reader blocks
    const blocks = [];

    const devanagari = $('.av-devanagari').first().text().trim();
    if (devanagari) {
      blocks.push({ type: 'devanagari', text: devanagari });
    }

    const verseText = $('.av-verse_text').first();
    if (verseText.length) {
      const lines = verseText
        .html()
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length) {
        blocks.push({ type: 'verse', text: lines.join('\n') });
      }
    }

    const synonyms = $('.av-synonyms').first().text().replace(/\s+/g, ' ').trim();
    if (synonyms) {
      blocks.push({ type: 'synonyms', text: synonyms });
    }

    const translation = $('.av-translation').first().text().replace(/\s+/g, ' ').trim();
    if (translation) {
      blocks.push({ type: 'translation', text: translation });
    }

    const purport = $('.av-purport').first();
    if (purport.length) {
      purport.find('p, div.em-mb-4, blockquote').each((_, el) => {
        const txt = $(el).text().replace(/\s+/g, ' ').trim();
        if (txt) blocks.push({ type: 'purport', text: txt });
      });
      if (!blocks.some((b) => b.type === 'purport')) {
        const raw = purport.text().replace(/\s+/g, ' ').trim();
        if (raw) blocks.push({ type: 'purport', text: raw });
      }
    }

    // Fallback for prose chapters/books (e.g. Setting the Scene, Preface, Introduction, Nectar of Devotion)
    if (blocks.length === 0) {
      $('.user-select-text, main h2, main h3').each((_, el) => {
        if ($(el).closest('nav, header, footer').length) return;
        if ($(el).find('.user-select-text').length) return;

        const tag = el.tagName?.toLowerCase();
        const txt = $(el).text().replace(/\s+/g, ' ').trim();
        if (!txt || txt === title) return;

        if (tag === 'h2' || tag === 'h3') {
          blocks.push({ type: 'heading', text: txt });
        } else {
          blocks.push({ type: 'prose', text: txt });
        }
      });
    }

    // Extract prev / next navigation links from Vedabase's bottom pager bar
    let prevPath = null;
    let prevTitle = null;
    let nextPath = null;
    let nextTitle = null;

    const pagerLinks = $('div.mt-10.flex.justify-between a[href^="/en/library/"]')
      .map((_, el) => ({
        href: normalizeLibraryPath($(el).attr('href')),
        title: $(el).text().replace(/\s+/g, ' ').trim(),
        cls: $(el).attr('class') || ''
      }))
      .get()
      .filter((item) => item.href && item.href !== libPath);

    if (pagerLinks.length >= 2) {
      prevPath = pagerLinks[0].href;
      prevTitle = pagerLinks[0].title;
      nextPath = pagerLinks[pagerLinks.length - 1].href;
      nextTitle = pagerLinks[pagerLinks.length - 1].title;
    } else if (pagerLinks.length === 1) {
      const only = pagerLinks[0];
      if (only.cls.includes('ml-auto') || only.href.startsWith(libPath)) {
        nextPath = only.href;
        nextTitle = only.title;
      } else {
        prevPath = only.href;
        prevTitle = only.title;
      }
    }

    res.json({
      success: true,
      page: {
        path: libPath,
        bookSlug: getBookSlug(libPath),
        title,
        children,
        blocks,
        prevPath,
        prevTitle,
        nextPath,
        nextTitle,
        sourceUrl: `${VEDABASE_ORIGIN}${libPath}`
      }
    });
  } catch (error) {
    console.error('Vedabase page error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get('/progress', async (req, res) => {
  try {
    const turso = await getTursoClient();
    const [progressRs, stateRs] = await Promise.all([
      turso.execute('SELECT path, book_slug, title, read_at FROM vedabase_progress'),
      turso.execute({
        sql: 'SELECT value FROM vedabase_state WHERE key = ?',
        args: ['last_read']
      })
    ]);

    const readMap = {};
    const countsByBook = {};
    const lastReadAtByBook = {};
    const readPathsSet = new Set();
    for (const row of progressRs.rows) {
      readMap[row.path] = {
        bookSlug: row.book_slug,
        title: row.title,
        readAt: row.read_at
      };
      readPathsSet.add(row.path);
      countsByBook[row.book_slug] = (countsByBook[row.book_slug] || 0) + 1;
      if (!lastReadAtByBook[row.book_slug] || row.read_at > lastReadAtByBook[row.book_slug]) {
        lastReadAtByBook[row.book_slug] = row.read_at;
      }
    }

    // Compute text-volume-weighted progress for each touched book (cached in Turso)
    const touchedSlugs = Object.keys(countsByBook).filter((s) => countsByBook[s] > 0);
    const bookProgress = {};

    const countDirectSubs = ($doc, basePath) => {
      const subSeen = new Set();
      $doc(`a[href^="${basePath}"]`).each((_, el) => {
        const rawHref = $doc(el).attr('href') || '';
        if (rawHref.includes('advanced-view')) return;
        const sp = normalizeLibraryPath(rawHref);
        if (!sp || sp === basePath || !sp.startsWith(basePath)) return;
        const rel = sp.slice(basePath.length).replace(/\/$/, '');
        if (!rel || rel.includes('/') || subSeen.has(sp)) return;
        const lbl = $doc(el).text().replace(/\s+/g, ' ').trim();
        if (!lbl || /^(Default View|Advanced View)$/i.test(lbl)) return;
        subSeen.add(sp);
      });
      return [...subSeen];
    };

    const getPageChars = ($doc) => {
      let chars = 0;
      $doc('.user-select-text').each((_, el) => {
        if ($doc(el).closest('nav, header, footer').length) return;
        if ($doc(el).find('.user-select-text').length) return;
        chars += $doc(el).text().replace(/\s+/g, ' ').trim().length;
      });
      return chars;
    };

    const measureSection = async (sectionPath) => {
      const html = await fetchHtml(sectionPath);
      const $sec = cheerio.load(html);
      const chars = getPageChars($sec);
      const subPaths = countDirectSubs($sec, sectionPath);
      const subCount = subPaths.length;

      if (subCount === 0) {
        return { weight: Math.max(100, chars), subCount: 0 };
      }

      // Check if children are themselves chapters (e.g. CC Adi -> Chapter 1 -> Verses)
      const numberedChild = subPaths.find((p) => /\/\d+\/$/.test(p)) || subPaths[0];
      let grandChildCount = 0;
      if (numberedChild) {
        try {
          const childHtml = await fetchHtml(numberedChild);
          const $child = cheerio.load(childHtml);
          grandChildCount = countDirectSubs($child, numberedChild).length;
        } catch {
          grandChildCount = 0;
        }
      }

      const estimatedUnits = grandChildCount > 0 ? subCount * grandChildCount : subCount;
      const weight = Math.max(chars, estimatedUnits * 3000);
      return { weight, subCount };
    };

    await Promise.all(
      touchedSlugs.map(async (slug) => {
        try {
          const cachedWeightsRs = await turso.execute({
            sql: 'SELECT section_path, weight, sub_count FROM vedabase_section_weights WHERE book_slug = ?',
            args: [slug]
          });

          let sectionEntries = cachedWeightsRs.rows.map((r) => ({
            path: r.section_path,
            weight: Number(r.weight || 100),
            subCount: Number(r.sub_count || 0)
          }));

          if (sectionEntries.length === 0) {
            const bookPath = `/en/library/${slug}/`;
            const html = await fetchHtml(bookPath);
            const $ = cheerio.load(html);
            const childPaths = countDirectSubs($, bookPath);

            const measured = [];
            for (let i = 0; i < childPaths.length; i += 6) {
              const batch = childPaths.slice(i, i + 6);
              const resBatch = await Promise.all(
                batch.map(async (cp) => {
                  try {
                    const m = await measureSection(cp);
                    return { path: cp, ...m };
                  } catch {
                    return { path: cp, weight: 1000, subCount: 0 };
                  }
                })
              );
              measured.push(...resBatch);
            }

            sectionEntries = measured;
            if (measured.length > 0) {
              await turso.batch(
                measured.map((m) => ({
                  sql: `INSERT OR REPLACE INTO vedabase_section_weights (book_slug, section_path, weight, sub_count, updated_at)
                        VALUES (?, ?, ?, ?, datetime('now'))`,
                  args: [slug, m.path, m.weight, m.subCount]
                })),
                'write'
              );
            }
          }

          const totalSections = sectionEntries.length;
          let readSections = 0;
          let startedSections = 0;
          let totalVolume = 0;
          let readVolume = 0;

          for (const sec of sectionEntries) {
            totalVolume += sec.weight;
            if (readPathsSet.has(sec.path)) {
              readSections += 1;
              startedSections += 1;
              readVolume += sec.weight;
              continue;
            }

            const matchingSubReads = [...readPathsSet].filter((rp) => rp.startsWith(sec.path));
            if (matchingSubReads.length > 0) {
              startedSections += 1;
              const subCharSums = await Promise.all(
                matchingSubReads.map(async (rp) => {
                  try {
                    const subHtml = await fetchHtml(rp);
                    const $sub = cheerio.load(subHtml);
                    const subChildren = countDirectSubs($sub, rp);
                    if (subChildren.length > 0) {
                      return subChildren.length * 3000;
                    }
                    return Math.max(100, getPageChars($sub));
                  } catch {
                    return 500;
                  }
                })
              );
              const subReadVol = subCharSums.reduce((a, b) => a + b, 0);
              readVolume += Math.min(sec.weight, subReadVol);
            }
          }

          const rawPercent = totalVolume > 0 ? (readVolume / totalVolume) * 100 : 0;
          const percent =
            rawPercent > 0 && rawPercent < 1
              ? Math.round(rawPercent * 10) / 10
              : Math.min(100, Math.round(rawPercent));

          bookProgress[slug] = {
            slug,
            totalReadPages: countsByBook[slug],
            readSections,
            startedSections,
            totalSections,
            percent,
            lastReadAt: lastReadAtByBook[slug] || ''
          };
        } catch {
          bookProgress[slug] = {
            slug,
            totalReadPages: countsByBook[slug],
            readSections: 0,
            startedSections: 0,
            totalSections: 0,
            percent: 0,
            lastReadAt: lastReadAtByBook[slug] || ''
          };
        }
      })
    );

    let lastRead = null;
    if (stateRs.rows.length > 0 && stateRs.rows[0].value) {
      try {
        lastRead = JSON.parse(stateRs.rows[0].value);
      } catch {
        lastRead = null;
      }
    }

    res.json({ success: true, readMap, countsByBook, bookProgress, lastRead });
  } catch (error) {
    console.error('Vedabase progress error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/progress/toggle', async (req, res) => {
  try {
    const { path: rawPath, bookSlug, title, isRead } = req.body;
    const libPath = normalizeLibraryPath(rawPath);
    if (!libPath) {
      return res.status(400).json({ success: false, message: 'Valid path is required' });
    }

    const turso = await getTursoClient();
    const slug = bookSlug || getBookSlug(libPath);

    if (isRead) {
      await turso.execute({
        sql: `INSERT INTO vedabase_progress (path, book_slug, title, read_at)
              VALUES (?, ?, ?, datetime('now'))
              ON CONFLICT(path) DO UPDATE SET title = excluded.title, read_at = datetime('now')`,
        args: [libPath, slug, title || libPath]
      });
    } else {
      await turso.execute({
        sql: 'DELETE FROM vedabase_progress WHERE path = ?',
        args: [libPath]
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Vedabase toggle error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/last-read', async (req, res) => {
  try {
    const { path: rawPath, bookSlug, title } = req.body;
    const libPath = normalizeLibraryPath(rawPath);
    if (!libPath) {
      return res.status(400).json({ success: false, message: 'Valid path is required' });
    }

    const payload = {
      path: libPath,
      bookSlug: bookSlug || getBookSlug(libPath),
      title: title || libPath,
      updatedAt: new Date().toISOString()
    };

    const turso = await getTursoClient();
    await turso.execute({
      sql: `INSERT INTO vedabase_state (key, value, updated_at)
            VALUES ('last_read', ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      args: [JSON.stringify(payload)]
    });

    res.json({ success: true, lastRead: payload });
  } catch (error) {
    console.error('Vedabase last-read error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;

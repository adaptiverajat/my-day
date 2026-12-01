import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLogoMenu from './AppLogoMenu';
import DigitalClock from './DigitalClock';
import './VedabaseTracker.css';

const API_BASE = 'http://localhost:3001/api/vedabase';

function buildBreadcrumbs(libPath, books) {
  const parts = String(libPath || '')
    .replace(/^\/en\/library\//, '')
    .split('/')
    .filter(Boolean);

  const crumbs = [];
  let acc = '/en/library/';
  parts.forEach((part, idx) => {
    acc += `${part}/`;
    const matchedBook = idx === 0 ? books.find((b) => b.slug === part) : null;
    crumbs.push({
      path: acc,
      label: matchedBook ? matchedBook.title : part.toUpperCase()
    });
  });
  return crumbs;
}

export default function VedabaseTracker() {
  const navigate = useNavigate();
  const readerPaneRef = useRef(null);
  const [books, setBooks] = useState([]);
  const [bookSearch, setBookSearch] = useState('');
  const [loadingLibrary, setLoadingLibrary] = useState(true);

  const [currentPage, setCurrentPage] = useState(null);
  const [loadingPage, setLoadingPage] = useState(false);
  const [error, setError] = useState('');

  const [readMap, setReadMap] = useState({});
  const [countsByBook, setCountsByBook] = useState({});
  const [bookProgress, setBookProgress] = useState({});
  const [lastRead, setLastRead] = useState(null);
  const [fontSize, setFontSize] = useState(17);

  const loadProgress = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/progress`);
      const data = await res.json();
      if (data.success) {
        setReadMap(data.readMap || {});
        setCountsByBook(data.countsByBook || {});
        setBookProgress(data.bookProgress || {});
        setLastRead(data.lastRead || null);
      }
    } catch {
      // Ignore initial progress error
    }
  }, []);

  const openPage = useCallback(
    async (libPath, recordLastRead = true) => {
      if (!libPath) return;
      setLoadingPage(true);
      setError('');
      try {
        const res = await fetch(`${API_BASE}/page?path=${encodeURIComponent(libPath)}`);
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Failed to load page');
        }
        setCurrentPage(data.page);
        if (readerPaneRef.current) {
          readerPaneRef.current.scrollTop = 0;
        }

        if (recordLastRead && data.page?.path) {
          fetch(`${API_BASE}/last-read`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              path: data.page.path,
              bookSlug: data.page.bookSlug,
              title: data.page.title
            })
          })
            .then((r) => r.json())
            .then((d) => {
              if (d.success && d.lastRead) setLastRead(d.lastRead);
            })
            .catch(() => {});
        }
      } catch (err) {
        setError(err.message || 'Could not load Vedabase page');
      } finally {
        setLoadingPage(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      setLoadingLibrary(true);
      try {
        const [libRes] = await Promise.all([fetch(`${API_BASE}/library`), loadProgress()]);
        const libData = await libRes.json();
        if (!cancelled && libData.success) {
          setBooks(libData.books || []);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load Vedabase library');
      } finally {
        if (!cancelled) setLoadingLibrary(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadProgress]);

  const toggleRead = async (targetPath, bookSlug, title) => {
    const currentlyRead = Boolean(readMap[targetPath]);
    const nextRead = !currentlyRead;

    setReadMap((prev) => {
      const next = { ...prev };
      if (nextRead) {
        next[targetPath] = { bookSlug, title, readAt: new Date().toISOString() };
      } else {
        delete next[targetPath];
      }
      return next;
    });

    setCountsByBook((prev) => {
      const cur = prev[bookSlug] || 0;
      return { ...prev, [bookSlug]: Math.max(0, cur + (nextRead ? 1 : -1)) };
    });

    try {
      await fetch(`${API_BASE}/progress/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetPath, bookSlug, title, isRead: nextRead })
      });
      loadProgress();
    } catch (err) {
      setError('Failed to save progress: ' + err.message);
      loadProgress();
    }
  };

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) => b.title.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)
    );
  }, [books, bookSearch]);

  const totalReadCount = useMemo(
    () => Object.values(countsByBook).reduce((sum, n) => sum + n, 0),
    [countsByBook]
  );
  const activeBooksCount = useMemo(
    () => Object.values(countsByBook).filter((n) => n > 0).length,
    [countsByBook]
  );

  const breadcrumbs = useMemo(
    () => (currentPage ? buildBreadcrumbs(currentPage.path, books) : []),
    [currentPage, books]
  );

  const last3Books = useMemo(() => {
    return books
      .filter((b) => (countsByBook[b.slug] || 0) > 0)
      .map((b) => {
        const stats = bookProgress[b.slug];
        return {
          ...b,
          totalReadPages: countsByBook[b.slug] || 0,
          percent: stats?.percent ?? 0,
          readSections: stats?.readSections ?? 0,
          startedSections: stats?.startedSections ?? 0,
          totalSections: stats?.totalSections ?? 0,
          lastReadAt: stats?.lastReadAt || ''
        };
      })
      .sort((a, b) => String(b.lastReadAt).localeCompare(String(a.lastReadAt)))
      .slice(0, 3);
  }, [books, countsByBook, bookProgress]);

  const isCurrentRead = currentPage ? Boolean(readMap[currentPage.path]) : false;

  return (
    <div className="vb-page">
      <header className="vb-header">
        <AppLogoMenu
          title="Vedabase Tracker"
          subtitle="Read & track progress across Vedabase.io"
          currentScreen="vedabase"
        />
        <div className="vb-header-actions">
          {last3Books.length > 0 && (
            <div className="vb-header-progress-strip" title="Last 3 books read">
              {last3Books.map((b) => (
                <button
                  key={b.slug}
                  type="button"
                  className="vb-mini-prog-pill"
                  onClick={() => openPage(b.path)}
                  title={`${b.title}: ${b.percent}%`}
                >
                  <div className="vb-mini-prog-top">
                    <span className="vb-mini-prog-slug">{b.slug.toUpperCase()}</span>
                    <span className="vb-mini-prog-pct">{b.percent}%</span>
                  </div>
                  <div className="vb-mini-prog-track">
                    <div className="vb-mini-prog-fill" style={{ width: `${b.percent}%` }} />
                  </div>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className={`vb-home-btn ${!currentPage ? 'active' : ''}`}
            onClick={() => setCurrentPage(null)}
            title="Go to Vedabase Home"
          >
            🏠 VB Home
          </button>
          <DigitalClock />
          {lastRead?.path && (
            <button
              type="button"
              className="vb-resume-btn"
              onClick={() => openPage(lastRead.path, false)}
              title={`Resume: ${lastRead.title}`}
            >
              ▶ Resume: {lastRead.title?.slice(0, 24)}
            </button>
          )}
          <button type="button" className="vb-back-btn" onClick={() => navigate('/')}>
            ← Calendar
          </button>
        </div>
      </header>

      {error && <div className="vb-error-banner">⚠️ {error}</div>}

      <div className="vb-workspace">
        <aside className="vb-sidebar">
          <div className="vb-stats-box">
            <div>
              <strong>{totalReadCount}</strong>
              <span>Sections Read</span>
            </div>
            <div>
              <strong>{activeBooksCount}</strong>
              <span>Books Started</span>
            </div>
          </div>

          <input
            type="text"
            className="vb-book-search"
            placeholder="Filter books..."
            value={bookSearch}
            onChange={(e) => setBookSearch(e.target.value)}
          />

          <div className="vb-book-list">
            {loadingLibrary ? (
              <div className="vb-sidebar-empty">Loading Vedabase library…</div>
            ) : filteredBooks.length === 0 ? (
              <div className="vb-sidebar-empty">No matching books.</div>
            ) : (
              filteredBooks.map((book) => {
                const count = countsByBook[book.slug] || 0;
                const isSelected = currentPage?.bookSlug === book.slug;
                return (
                  <button
                    key={book.slug}
                    type="button"
                    className={`vb-book-item ${isSelected ? 'active' : ''}`}
                    onClick={() => openPage(book.path)}
                  >
                    <span className="vb-book-title">{book.title}</span>
                    {count > 0 && <span className="vb-book-count">{count} read</span>}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <main className="vb-reader-pane" ref={readerPaneRef}>
          {!currentPage && !loadingPage && (
            <div className="vb-welcome">
              <div className="vb-welcome-icon">📚</div>
              <h2>Vedabase Reading Tracker</h2>
              <p>
                Select any book on the left to browse its chapters and verses, read in a clean
                distraction-free layout, and track your progress in Turso.
              </p>
              {lastRead?.path && (
                <button
                  type="button"
                  className="vb-primary-btn"
                  onClick={() => openPage(lastRead.path, false)}
                >
                  ▶ Resume Last Read ({lastRead.title})
                </button>
              )}

              {last3Books.length > 0 && (
                <div className="vb-welcome-progress">
                  <h3>Last Books Read</h3>
                  <div className="vb-progress-cards">
                    {last3Books.map((b) => (
                      <button
                        key={b.slug}
                        type="button"
                        className="vb-progress-card"
                        onClick={() => openPage(b.path)}
                      >
                        <div className="vb-progress-card-top">
                          <span className="vb-progress-book-title">{b.title}</span>
                          <span className="vb-progress-pct">{b.percent}%</span>
                        </div>
                        <div className="vb-progress-bar-track">
                          <div
                            className="vb-progress-bar-fill"
                            style={{ width: `${b.percent}%` }}
                          />
                        </div>
                        <div className="vb-progress-sub">
                          {b.totalSections > 0
                            ? `${b.readSections > 0 ? b.readSections : b.startedSections} / ${b.totalSections} sections`
                            : `${b.totalReadPages} pages read`}
                          {b.totalReadPages > b.readSections && b.totalSections > 0
                            ? ` • ${b.totalReadPages} pages read`
                            : ''}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {loadingPage && <div className="vb-loading">Loading from vedabase.io…</div>}

          {currentPage && !loadingPage && (
            <>
              <div className="vb-reader-toolbar">
                <div className="vb-breadcrumbs">
                  {breadcrumbs.map((c, idx) => (
                    <React.Fragment key={c.path}>
                      {idx > 0 && <span className="vb-crumb-sep">›</span>}
                      <button
                        type="button"
                        className="vb-crumb-btn"
                        onClick={() => openPage(c.path)}
                      >
                        {c.label}
                      </button>
                    </React.Fragment>
                  ))}
                </div>

                <div className="vb-reader-controls">
                  <button
                    type="button"
                    className="vb-tool-btn"
                    disabled={!currentPage.prevPath}
                    onClick={() => openPage(currentPage.prevPath)}
                    title={currentPage.prevTitle ? `Previous: ${currentPage.prevTitle}` : 'Previous'}
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    className="vb-tool-btn"
                    disabled={!currentPage.nextPath}
                    onClick={() => openPage(currentPage.nextPath)}
                    title={currentPage.nextTitle ? `Next: ${currentPage.nextTitle}` : 'Next'}
                  >
                    Next →
                  </button>
                  <button
                    type="button"
                    className="vb-tool-btn"
                    onClick={() => setFontSize((s) => Math.max(13, s - 1))}
                    title="Decrease font size"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    className="vb-tool-btn"
                    onClick={() => setFontSize((s) => Math.min(24, s + 1))}
                    title="Increase font size"
                  >
                    A+
                  </button>

                  <button
                    type="button"
                    className={`vb-read-toggle ${isCurrentRead ? 'read' : ''}`}
                    onClick={() =>
                      toggleRead(currentPage.path, currentPage.bookSlug, currentPage.title)
                    }
                  >
                    {isCurrentRead ? '✅ Read' : '○ Mark as Read'}
                  </button>

                  <a
                    href={currentPage.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="vb-external-link"
                    title="Open original page on vedabase.io"
                  >
                    ↗
                  </a>
                </div>
              </div>

              <article className="vb-article" style={{ fontSize: `${fontSize}px` }}>
                <h1 className="vb-article-title">{currentPage.title}</h1>

                {currentPage.children.length > 0 && (
                  <section className="vb-children-section">
                    <h3 className="vb-children-heading">Contents ({currentPage.children.length})</h3>
                    <div className="vb-children-list">
                      {currentPage.children.map((child) => {
                        const childRead = Boolean(readMap[child.path]);
                        return (
                          <div
                            key={child.path}
                            className={`vb-child-card ${childRead ? 'read' : ''}`}
                            onClick={() => openPage(child.path)}
                          >
                            <span className="vb-child-title">{child.title}</span>
                            <button
                              type="button"
                              className={`vb-child-check ${childRead ? 'read' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleRead(child.path, currentPage.bookSlug, child.title);
                              }}
                              title={childRead ? 'Mark unread' : 'Mark as read'}
                            >
                              {childRead ? '✓ Read' : 'Mark Read'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {currentPage.children.length === 0 &&
                  currentPage.blocks.map((block, idx) => (
                    <div key={idx} className={`vb-block vb-block-${block.type}`}>
                      {block.type === 'synonyms' && (
                        <div className="vb-block-label">Synonyms</div>
                      )}
                      {block.type === 'translation' && (
                        <div className="vb-block-label">Translation</div>
                      )}
                      {block.type === 'purport' &&
                        idx > 0 &&
                        currentPage.blocks[idx - 1]?.type !== 'purport' && (
                          <div className="vb-block-label">Purport</div>
                        )}
                      <div className="vb-block-text">{block.text}</div>
                    </div>
                  ))}

                {(currentPage.prevPath || currentPage.nextPath) && (
                  <div className="vb-pagination">
                    <button
                      type="button"
                      className="vb-nav-page-btn"
                      disabled={!currentPage.prevPath}
                      onClick={() => openPage(currentPage.prevPath)}
                      title={currentPage.prevTitle || 'Previous'}
                    >
                      ← {currentPage.prevTitle || 'Previous'}
                    </button>
                    <button
                      type="button"
                      className={`vb-read-toggle ${isCurrentRead ? 'read' : ''}`}
                      onClick={() =>
                        toggleRead(currentPage.path, currentPage.bookSlug, currentPage.title)
                      }
                    >
                      {isCurrentRead ? '✅ Read' : '○ Mark as Read'}
                    </button>
                    <button
                      type="button"
                      className="vb-nav-page-btn"
                      disabled={!currentPage.nextPath}
                      onClick={() => openPage(currentPage.nextPath)}
                      title={currentPage.nextTitle || 'Next'}
                    >
                      {currentPage.nextTitle || 'Next'} →
                    </button>
                  </div>
                )}
              </article>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

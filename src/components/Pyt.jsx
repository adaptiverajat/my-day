import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLogoMenu from './AppLogoMenu';
import DigitalClock from './DigitalClock';
import PytPlayerDock from './pyt/PytPlayerDock';
import './Pyt.css';

export default function Pyt() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [activeVideo, setActiveVideo] = useState(null);
  const [showVideo, setShowVideo] = useState(false);

  const runSearch = useCallback(async (searchTerm) => {
    const trimmed = searchTerm.trim();
    if (!trimmed) return;

    setLoading(true);
    setError('');
    setHasSearched(true);

    try {
      const res = await fetch(`http://localhost:3001/api/pyt/search?q=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Search failed');
      }
      setResults(data.results || []);
    } catch (err) {
      setError(err.message || 'Could not reach YouTube search API');
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleSelectVideo = (video) => {
    setActiveVideo(video);
    setShowVideo(false);
  };

  const handleClosePlayer = () => {
    setActiveVideo(null);
    setShowVideo(false);
  };

  const activeIndex = activeVideo ? results.findIndex((v) => v.videoId === activeVideo.videoId) : -1;
  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < results.length - 1;

  const handlePrev = () => {
    if (hasPrev) setActiveVideo(results[activeIndex - 1]);
  };

  const handleNext = () => {
    if (hasNext) setActiveVideo(results[activeIndex + 1]);
  };

  const isCollapsed = Boolean(activeVideo) && !showVideo;

  return (
    <div className={`pyt-page ${activeVideo ? 'with-player' : ''}`}>
      <header className="pyt-header">
        <AppLogoMenu title="PYT" subtitle="Play lectures from YouTube" currentScreen="pyt" />
        <div className="pyt-header-actions">
          <DigitalClock />
          <button type="button" className="pyt-back-btn" onClick={() => navigate('/')}>
            ← Calendar
          </button>
        </div>
      </header>

      {!isCollapsed && (
        <main className="pyt-container">
          <section className="pyt-search-card">
            <form className="pyt-search-form" onSubmit={handleSubmit}>
              <div className="pyt-search-input-wrap">
                <input
                  type="text"
                  className="pyt-search-input"
                  placeholder="Search YouTube for lectures, music, talks, podcasts..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
                {query && (
                  <button
                    type="button"
                    className="pyt-clear-btn"
                    onClick={() => setQuery('')}
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button type="submit" className="pyt-search-btn" disabled={loading || !query.trim()}>
                {loading ? 'Searching…' : '🔍 Search'}
              </button>
            </form>
          </section>

          {error && <div className="pyt-alert-error">⚠️ {error}</div>}

          {loading && (
            <div className="pyt-state-box">
              <div className="pyt-spinner" />
              <p>Searching YouTube…</p>
            </div>
          )}

          {!loading && !hasSearched && (
            <div className="pyt-state-box">
              <div className="pyt-state-icon">🎧</div>
              <h3>Search YouTube & Listen</h3>
              <p>Search for any video above and play its audio directly without displaying the video.</p>
            </div>
          )}

          {!loading && hasSearched && !error && results.length === 0 && (
            <div className="pyt-state-box">
              <div className="pyt-state-icon">🔎</div>
              <h3>No results found</h3>
              <p>Try a different search query.</p>
            </div>
          )}

          {!loading && results.length > 0 && (
            <section className="pyt-results-list">
              {results.map((video) => {
                const isPlayingThis = activeVideo?.videoId === video.videoId;
                return (
                  <div
                    key={video.videoId}
                    className={`pyt-result-card ${isPlayingThis ? 'active' : ''}`}
                    onClick={() => handleSelectVideo(video)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectVideo(video);
                      }
                    }}
                  >
                    <div className="pyt-result-thumb-wrap">
                      {video.thumbnail ? (
                        <img src={video.thumbnail} alt="" className="pyt-result-thumb" loading="lazy" />
                      ) : (
                        <div className="pyt-result-thumb-fallback">🎵</div>
                      )}
                      {video.duration && <span className="pyt-duration-badge">{video.duration}</span>}
                    </div>

                    <div className="pyt-result-meta">
                      <h4 className="pyt-result-title">{video.title}</h4>
                      <div className="pyt-result-sub">
                        {video.channel && <span className="pyt-result-channel">{video.channel}</span>}
                        {video.views && <span>• {video.views}</span>}
                        {video.published && <span>• {video.published}</span>}
                      </div>
                    </div>

                    <div className="pyt-result-action">
                      <button
                        type="button"
                        className={`pyt-play-btn ${isPlayingThis ? 'playing' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectVideo(video);
                        }}
                      >
                        {isPlayingThis ? '🔊 Playing' : '▶ Play Audio'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </main>
      )}

      <PytPlayerDock
        video={activeVideo}
        hasNext={hasNext}
        hasPrev={hasPrev}
        onNext={handleNext}
        onPrev={handlePrev}
        onClose={handleClosePlayer}
        showVideo={showVideo}
        onToggleVideo={() => setShowVideo((prev) => !prev)}
      />
    </div>
  );
}

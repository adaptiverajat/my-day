import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import preloadedIds from './preloadedAudio.json';
import {
  fetchLectures,
  updateLectureStatus,
  loadLocalFilters,
  saveLocalFilters,
  loadLocalLastPlayed,
  saveLocalLastPlayed,
  fetchRemoteState,
  saveRemoteState
} from './lecturesApi';

const PRELOADED_SET = new Set(preloadedIds);
const SPEED_OPTIONS = [1, 1.25, 1.5, 1.75, 2];

const DEFAULT_FILTERS = {
  searchQuery: '',
  selectedSection: 'Gaur Lila',
  selectedYear: 'all',
  selectedStatus: 'pending',
  offlineOnly: true
};

function formatTime(secs) {
  if (isNaN(secs) || secs < 0) return '00:00';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function LecturesMobileApp() {
  const [lectures, setLectures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [error, setError] = useState('');
  const [clock, setClock] = useState(() => new Date());

  const [filters, setFilters] = useState(() => loadLocalFilters() || DEFAULT_FILTERS);
  const [activeLecture, setActiveLecture] = useState(null);
  const [autoPlayNext, setAutoPlayNext] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  // Audio player state
  const audioRef = useRef(null);
  const pendingSeekRef = useRef(0);
  const lastRemoteSaveRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [audioError, setAudioError] = useState('');

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const activeLectureIdRef = useRef(null);
  useEffect(() => {
    activeLectureIdRef.current = activeLecture?.lecture_id || null;
  }, [activeLecture?.lecture_id]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [{ rows, offline }, remoteFiltersState, remoteLastPlayedState] = await Promise.all([
        fetchLectures(),
        fetchRemoteState('filters'),
        fetchRemoteState('last_played')
      ]);

      setLectures(rows);
      setOfflineMode(offline);

      const remoteFilters = remoteFiltersState?.value || null;
      if (remoteFilters && !loadLocalFilters()) {
        setFilters({ ...DEFAULT_FILTERS, ...remoteFilters });
      }

      const localLastPlayed = loadLocalLastPlayed();
      const remoteLastPlayed = remoteLastPlayedState?.value || null;
      const remoteUpdatedAt = remoteLastPlayedState?.updatedAt || 0;
      const localUpdatedAt = localLastPlayed?.updatedAt || 0;

      let savedProgress = localLastPlayed;
      if (remoteLastPlayed?.lecture_id) {
        if (!localLastPlayed?.lecture_id || remoteUpdatedAt >= localUpdatedAt) {
          savedProgress = { ...remoteLastPlayed, updatedAt: remoteUpdatedAt || Date.now() };
          saveLocalLastPlayed(savedProgress);
        }
      }

      if (savedProgress?.lecture_id) {
        const found = rows.find((l) => l.lecture_id === savedProgress.lecture_id);
        if (found) {
          const seekTime = Number(savedProgress.time || 0);
          pendingSeekRef.current = seekTime;
          setAutoPlayNext(false);
          if (activeLectureIdRef.current === found.lecture_id && audioRef.current) {
            const curDur = audioRef.current.duration || 0;
            if (seekTime > 0 && (!curDur || seekTime < curDur)) {
              audioRef.current.currentTime = seekTime;
              setCurrentTime(seekTime);
              pendingSeekRef.current = 0;
            }
          } else {
            setActiveLecture(found);
          }
        }
      }
    } catch (err) {
      setError(err.message || 'Could not load lectures');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateFilters = (patch) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      saveLocalFilters(next);
      saveRemoteState('filters', next);
      return next;
    });
  };

  const sections = useMemo(() => {
    const set = new Set();
    for (const l of lectures) {
      if (l.section) set.add(l.section);
    }
    return Array.from(set).sort();
  }, [lectures]);

  const years = useMemo(() => {
    const set = new Set();
    for (const l of lectures) {
      if (l.year) set.add(l.year);
    }
    return Array.from(set).sort((a, b) => String(b).localeCompare(String(a)));
  }, [lectures]);

  const filteredLectures = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return lectures.filter((lec) => {
      if (filters.offlineOnly && !PRELOADED_SET.has(lec.lecture_id)) return false;
      if (filters.selectedSection !== 'all' && lec.section !== filters.selectedSection) return false;
      if (filters.selectedYear !== 'all' && lec.year !== filters.selectedYear) return false;
      if (filters.selectedStatus !== 'all' && lec.status !== filters.selectedStatus) return false;
      if (q) {
        const hay = `${lec.lecture_id || ''} ${lec.title || ''} ${lec.section || ''} ${lec.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lectures, filters]);

  const stats = useMemo(() => {
    const total = filteredLectures.length;
    const heard = filteredLectures.filter((l) => l.status === 'completed').length;
    const pending = total - heard;
    const pct = total > 0 ? Math.round((heard / total) * 100) : 0;
    return { total, heard, pending, pct };
  }, [filteredLectures]);

  const activeIndex = activeLecture
    ? filteredLectures.findIndex((l) => l.id === activeLecture.id)
    : -1;
  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < filteredLectures.length - 1;

  const persistProgress = useCallback((lecId, time, forceRemote = false) => {
    if (!lecId) return;
    const now = Date.now();
    const payload = { lecture_id: lecId, time };
    saveLocalLastPlayed({ ...payload, updatedAt: now });
    if (forceRemote || now - lastRemoteSaveRef.current > 8000) {
      lastRemoteSaveRef.current = now;
      saveRemoteState('last_played', payload);
    }
  }, []);

  const selectLectureToPlay = (lec, shouldAutoPlay = true, startAt = 0) => {
    setAudioError('');
    pendingSeekRef.current = startAt;
    setAutoPlayNext(shouldAutoPlay);
    setActiveLecture(lec);
    persistProgress(lec.lecture_id, startAt, true);
  };

  useEffect(() => {
    if (!activeLecture || !audioRef.current) return;
    setAudioError('');
    setCurrentTime(pendingSeekRef.current || 0);
    audioRef.current.playbackRate = playbackSpeed;
    audioRef.current.load();
    if (autoPlayNext) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      setIsPlaying(false);
    }
  }, [activeLecture?.lecture_id]);

  const handleLoadedMetadata = () => {
    if (!audioRef.current) return;
    const dur = audioRef.current.duration || 0;
    setDuration(dur);
    if (pendingSeekRef.current > 0 && pendingSeekRef.current < dur) {
      audioRef.current.currentTime = pendingSeekRef.current;
      setCurrentTime(pendingSeekRef.current);
      pendingSeekRef.current = 0;
    }
  };

  const handleTimeUpdate = () => {
    if (!audioRef.current || !activeLecture) return;
    const t = audioRef.current.currentTime;
    setCurrentTime(t);
    persistProgress(activeLecture.lecture_id, t, false);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      if (activeLecture) persistProgress(activeLecture.lecture_id, audioRef.current.currentTime, true);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((e) => setAudioError('Cannot play audio: ' + e.message));
    }
  };

  const handleSeek = (e) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (audioRef.current) audioRef.current.currentTime = val;
    if (activeLecture) persistProgress(activeLecture.lecture_id, val, true);
  };

  const handleSkip = (secs) => {
    if (!audioRef.current) return;
    const next = Math.min(Math.max(0, audioRef.current.currentTime + secs), duration || 999999);
    audioRef.current.currentTime = next;
    setCurrentTime(next);
    if (activeLecture) persistProgress(activeLecture.lecture_id, next, true);
  };

  const handleToggleStatus = async (lec) => {
    const nextStatus = lec.status === 'completed' ? 'pending' : 'completed';
    setLectures((prev) =>
      prev.map((item) => (item.id === lec.id ? { ...item, status: nextStatus } : item))
    );
    if (activeLecture?.id === lec.id) {
      setActiveLecture((prev) => (prev ? { ...prev, status: nextStatus } : prev));
    }
    try {
      await updateLectureStatus(lec.id, nextStatus);
    } catch (err) {
      setError(err.message || 'Failed to sync status');
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    if (activeLecture && activeLecture.status !== 'completed') {
      handleToggleStatus(activeLecture);
    }
    if (hasNext) {
      selectLectureToPlay(filteredLectures[activeIndex + 1], true, 0);
    }
  };

  const audioSrc =
    activeLecture && PRELOADED_SET.has(activeLecture.lecture_id)
      ? `./audio/${encodeURIComponent(activeLecture.lecture_id)}.mp3`
      : '';

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className={`l-app ${activeLecture ? 'with-player' : ''}`}>
      <header className="l-header">
        <div className="l-header-left">
          <span className="l-logo">🎧</span>
          <div>
            <div className="l-title">Lectures</div>
            <div className="l-subtitle">
              {stats.heard}/{stats.total} heard ({stats.pct}%)
              {offlineMode ? ' • Offline' : ''}
            </div>
          </div>
        </div>
        <div className="l-header-right">
          <span className="l-clock">
            {clock.toLocaleTimeString('en-US', {
              hour12: false,
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            })}
          </span>
          <button type="button" className="l-refresh-btn" onClick={loadAll} disabled={loading}>
            {loading ? '…' : '↻'}
          </button>
        </div>
      </header>

      {error && <div className="l-error-banner">⚠️ {error}</div>}

      <section className="l-filters-card">
        <input
          type="text"
          className="l-search-input"
          placeholder="Search lectures, ID, notes..."
          value={filters.searchQuery}
          onChange={(e) => updateFilters({ searchQuery: e.target.value })}
        />

        <div className="l-filters-grid">
          <select
            className="l-select"
            value={filters.selectedSection}
            onChange={(e) => updateFilters({ selectedSection: e.target.value })}
          >
            <option value="all">All Sections</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            className="l-select"
            value={filters.selectedStatus}
            onChange={(e) => updateFilters({ selectedStatus: e.target.value })}
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="completed">Heard</option>
          </select>

          <select
            className="l-select"
            value={filters.selectedYear}
            onChange={(e) => updateFilters({ selectedYear: e.target.value })}
          >
            <option value="all">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <label className="l-offline-toggle">
          <input
            type="checkbox"
            checked={filters.offlineOnly}
            onChange={(e) => updateFilters({ offlineOnly: e.target.checked })}
          />
          <span>Pre-loaded offline MP3s only ({preloadedIds.length})</span>
        </label>
      </section>

      <main className="l-list">
        {loading && lectures.length === 0 ? (
          <div className="l-empty">Loading lectures…</div>
        ) : filteredLectures.length === 0 ? (
          <div className="l-empty">No lectures match the selected filters.</div>
        ) : (
          filteredLectures.map((lec) => {
            const isActive = activeLecture?.id === lec.id;
            const isPreloaded = PRELOADED_SET.has(lec.lecture_id);
            const isHeard = lec.status === 'completed';

            return (
              <div
                key={lec.id}
                className={`l-card ${isActive ? 'active' : ''} ${isHeard ? 'heard' : ''}`}
                onClick={() => selectLectureToPlay(lec, true, 0)}
              >
                <div className="l-card-top">
                  <span className="l-id-badge">{lec.lecture_id}</span>
                  {lec.section && <span className="l-section-pill">{lec.section}</span>}
                  {isPreloaded && <span className="l-offline-pill">📥 Offline</span>}
                  <button
                    type="button"
                    className={`l-status-btn ${isHeard ? 'completed' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleStatus(lec);
                    }}
                  >
                    {isHeard ? '✅ Heard' : '○ Pending'}
                  </button>
                </div>

                <div className="l-card-title">{lec.title}</div>

                <div className="l-card-meta">
                  {lec.year && <span>{lec.year}</span>}
                  {lec.duration && <span>• {lec.duration}</span>}
                  {isActive && <span className="l-playing-tag">• {isPlaying ? 'Playing' : 'Paused'}</span>}
                </div>
              </div>
            );
          })
        )}
      </main>

      {activeLecture && (
        <div className="l-player-dock">
          <audio
            ref={audioRef}
            src={audioSrc}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={handleEnded}
            onError={() => {
              setIsPlaying(false);
              setAudioError(
                PRELOADED_SET.has(activeLecture.lecture_id)
                  ? 'Could not load embedded MP3.'
                  : 'MP3 not pre-loaded in this APK (only next 15 pending Gaur Lila lectures are bundled).'
              );
            }}
          />

          <div className="l-dock-header">
            <div className="l-dock-title-wrap">
              <span className="l-id-badge">{activeLecture.lecture_id}</span>
              <span className="l-dock-title">{activeLecture.title}</span>
            </div>
            <button
              type="button"
              className="l-dock-close"
              onClick={() => {
                audioRef.current?.pause();
                setActiveLecture(null);
                setShowTranscript(false);
              }}
            >
              ✕
            </button>
          </div>

          <div className="l-dock-controls">
            <button
              type="button"
              className="l-pbtn"
              disabled={!hasPrev}
              onClick={() => selectLectureToPlay(filteredLectures[activeIndex - 1], true, 0)}
            >
              ⏮
            </button>
            <button type="button" className="l-pbtn skip" onClick={() => handleSkip(-10)}>
              ↺ 10s
            </button>
            <button type="button" className="l-pbtn play" onClick={togglePlay}>
              {isPlaying ? '⏸' : '▶'}
            </button>
            <button type="button" className="l-pbtn skip" onClick={() => handleSkip(10)}>
              10s ↻
            </button>
            <button
              type="button"
              className="l-pbtn"
              disabled={!hasNext}
              onClick={() => selectLectureToPlay(filteredLectures[activeIndex + 1], true, 0)}
            >
              ⏭
            </button>
          </div>

          <div className="l-scrubber-row">
            <span className="l-time">{formatTime(currentTime)}</span>
            <input
              type="range"
              className="l-scrubber"
              min="0"
              max={duration || 100}
              step="0.5"
              value={currentTime}
              onChange={handleSeek}
              style={{ '--progress': `${progressPct}%` }}
            />
            <span className="l-time">{formatTime(duration)}</span>
          </div>

          {audioError && <div className="l-audio-error">⚠️ {audioError}</div>}

          <div className="l-dock-actions">
            {activeLecture.transcript && (
              <button
                type="button"
                className={`l-action-btn ${showTranscript ? 'active' : ''}`}
                onClick={() => setShowTranscript((v) => !v)}
              >
                📝 Transcript
              </button>
            )}

            <button
              type="button"
              className={`l-action-btn ${activeLecture.status === 'completed' ? 'heard' : ''}`}
              onClick={() => handleToggleStatus(activeLecture)}
            >
              {activeLecture.status === 'completed' ? '✅ Heard' : 'Mark Heard'}
            </button>

            <div className="l-speed-wrap">
              <button
                type="button"
                className="l-action-btn"
                onClick={() => setShowSpeedMenu((v) => !v)}
              >
                {playbackSpeed}x
              </button>
              {showSpeedMenu && (
                <div className="l-speed-menu">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className={`l-speed-item ${playbackSpeed === sp ? 'active' : ''}`}
                      onClick={() => {
                        setPlaybackSpeed(sp);
                        if (audioRef.current) audioRef.current.playbackRate = sp;
                        setShowSpeedMenu(false);
                      }}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="l-action-btn"
              onClick={() => {
                const nextMuted = !isMuted;
                setIsMuted(nextMuted);
                if (audioRef.current) audioRef.current.muted = nextMuted;
              }}
            >
              {isMuted || volume === 0 ? '🔇' : '🔊'}
            </button>
          </div>
        </div>
      )}

      {showTranscript && activeLecture?.transcript && (
        <div className="l-modal-backdrop" onClick={() => setShowTranscript(false)}>
          <div className="l-transcript-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="l-sheet-header">
              <strong>Transcript — {activeLecture.title}</strong>
              <button type="button" onClick={() => setShowTranscript(false)}>
                ✕
              </button>
            </div>
            <div className="l-sheet-body">{activeLecture.transcript}</div>
          </div>
        </div>
      )}
    </div>
  );
}

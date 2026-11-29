import React, { useState } from 'react';
import { usePytPlayer } from './usePytPlayer';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

const formatTime = (secs) => {
  if (isNaN(secs) || secs < 0) return '00:00';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export default function PytPlayerDock({
  video,
  hasNext,
  hasPrev,
  onNext,
  onPrev,
  onClose,
  showVideo,
  onToggleVideo
}) {
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const player = usePytPlayer({ video, hasNext, onNext });

  if (!video) return null;

  return (
    <>
      {/* Hidden off-screen by default so video does not display while audio plays */}
      <div className={showVideo ? 'pyt-video-floating' : 'pyt-video-hidden'}>
        <div ref={player.containerRef} />
      </div>

      <div className="pyt-player-dock">
        <div className="pyt-dock-content">
          <div className="pyt-track-info">
            <div className="pyt-track-details">
              <div className="pyt-track-title" title={video.title}>
                {video.title}
              </div>
              <div className="pyt-track-sub">
                <span>{video.channel || 'YouTube'}</span>
                {player.isBuffering && <span className="pyt-buffering-tag">Buffering…</span>}
              </div>
            </div>
          </div>

          <div className="pyt-controls-center">
            <div className="pyt-buttons-row">
              <button
                type="button"
                className="pyt-btn"
                onClick={onPrev}
                disabled={!hasPrev}
                title="Previous result"
              >
                ⏮
              </button>
              <button
                type="button"
                className="pyt-btn skip"
                onClick={() => player.handleSkip(-10)}
                title="Rewind 10s"
              >
                ↺ 10s
              </button>
              <button
                type="button"
                className="pyt-btn play-pause"
                onClick={player.togglePlay}
                title={player.isPlaying ? 'Pause' : 'Play'}
              >
                {player.isPlaying ? '⏸' : '▶'}
              </button>
              <button
                type="button"
                className="pyt-btn skip"
                onClick={() => player.handleSkip(10)}
                title="Forward 10s"
              >
                10s ↻
              </button>
              <button
                type="button"
                className="pyt-btn"
                onClick={onNext}
                disabled={!hasNext}
                title="Next result"
              >
                ⏭
              </button>
            </div>

            <div className="pyt-scrubber-row">
              <span className="pyt-time-text">{formatTime(player.currentTime)}</span>
              <input
                type="range"
                className="pyt-scrubber-slider"
                min="0"
                max={player.duration || 100}
                step="1"
                value={player.currentTime}
                onChange={player.handleSeek}
              />
              <span className="pyt-time-text">{formatTime(player.duration || 0)}</span>
            </div>

            {player.playerError && (
              <div className="pyt-error-banner">
                ⚠️ {player.playerError}{' '}
                <a
                  href={`https://www.youtube.com/watch?v=${video.videoId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="pyt-error-link"
                >
                  Open on YouTube
                </a>
              </div>
            )}
          </div>

          <div className="pyt-actions-right">
            <button
              type="button"
              className={`pyt-toggle-video-btn ${showVideo ? 'active' : ''}`}
              onClick={onToggleVideo}
              title={showVideo ? 'Hide video' : 'Show video'}
            >
              {showVideo ? '🙈 Hide Video' : '📺 Show Video'}
            </button>

            <div className="pyt-speed-wrapper">
              <button
                type="button"
                className="pyt-speed-btn"
                onClick={() => setShowSpeedMenu((prev) => !prev)}
                title="Playback speed"
              >
                {player.playbackSpeed}x
              </button>
              {showSpeedMenu && (
                <div className="pyt-speed-menu">
                  {SPEED_OPTIONS.map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      className={`pyt-speed-item ${player.playbackSpeed === speed ? 'active' : ''}`}
                      onClick={() => {
                        player.handleSpeedChange(speed);
                        setShowSpeedMenu(false);
                      }}
                    >
                      {speed}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="pyt-volume-wrapper">
              <button
                type="button"
                className="pyt-volume-icon"
                onClick={player.toggleMute}
                title={player.isMuted ? 'Unmute' : 'Mute'}
              >
                {player.isMuted || player.volume === 0 ? '🔇' : player.volume < 50 ? '🔉' : '🔊'}
              </button>
              <input
                type="range"
                className="pyt-volume-slider"
                min="0"
                max="100"
                step="5"
                value={player.isMuted ? 0 : player.volume}
                onChange={player.handleVolumeChange}
                title="Volume"
              />
            </div>

            <button type="button" className="pyt-close-btn" onClick={onClose} title="Close player">
              ✕
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

import React, { useState, useEffect, useRef } from 'react';
import { useLectureAudio } from './hooks/useLectureAudio';
import { useAudioOutputs } from './hooks/useAudioOutputs';
import LectureAudioControls from './LectureAudioControls';

const formatTime = (secs) => {
  if (isNaN(secs) || secs < 0) return '00:00';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export default function LectureAudioPlayer({
  lecture,
  audioLocation = 'E:\\MaharajLectures',
  autoPlay = true,
  onClose,
  onToggleStatus,
  onNext,
  onPrev,
  hasNext,
  hasPrev,
  onToggleTranscript,
  showTranscript
}) {
  const audio = useLectureAudio({ lecture, audioLocation, autoPlay, hasNext, onNext, onToggleStatus });
  const lectureId = lecture?.lecture_id || lecture?.id || '';
  const audioOutputs = useAudioOutputs(audio.audioRef, lectureId);
  const [showOutputMenu, setShowOutputMenu] = useState(false);
  const outputMenuRef = useRef(null);

  useEffect(() => {
    if (!showOutputMenu) return undefined;
    const handleClickOutside = (e) => {
      if (outputMenuRef.current && !outputMenuRef.current.contains(e.target)) {
        setShowOutputMenu(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowOutputMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showOutputMenu]);

  if (!lecture) return null;

  const isCustomOutput = audioOutputs.selectedSinkId && audioOutputs.selectedSinkId !== 'default';

  const handleToggleOutputMenu = () => {
    const nextOpen = !showOutputMenu;
    setShowOutputMenu(nextOpen);
    if (nextOpen) {
      audioOutputs.refreshOutputs();
    }
  };

  return (
    <div className="audio-player-dock">
      <audio
        ref={audio.audioRef}
        src={audio.audioSrc}
        onPlay={() => audio.setIsPlaying(true)}
        onPause={() => audio.setIsPlaying(false)}
        onTimeUpdate={audio.handleTimeUpdate}
        onLoadedMetadata={audio.handleLoadedMetadata}
        onEnded={audio.handleEnded}
        onError={() => {
          audio.setIsPlaying(false);
          audio.setAudioError(`Audio file not found at ${audio.filePathDisplay}`);
        }}
      />

      <div className="player-dock-content">
        <div className="player-track-info">
          <div className="track-badge-wrapper" ref={outputMenuRef}>
            <button
              type="button"
              className={`track-badge-icon ${showOutputMenu ? 'open' : ''} ${isCustomOutput ? 'custom-output' : ''}`}
              onClick={handleToggleOutputMenu}
              title={`Audio output: ${audioOutputs.activeOutputLabel} (click to switch)`}
              aria-haspopup="menu"
              aria-expanded={showOutputMenu}
            >
              🎧
              {isCustomOutput && <span className="track-output-dot" aria-hidden="true" />}
            </button>

            {showOutputMenu && (
              <div className="audio-output-menu" role="menu" aria-label="Audio output devices">
                <div className="audio-output-header">
                  <span>Audio Output</span>
                  {audioOutputs.isSupported && (
                    <button
                      type="button"
                      className="audio-output-refresh"
                      onClick={audioOutputs.refreshOutputs}
                      title="Refresh audio devices"
                    >
                      ↻
                    </button>
                  )}
                </div>

                {!audioOutputs.isSupported ? (
                  <div className="audio-output-empty">
                    Audio output switching is not supported in this browser/context.
                  </div>
                ) : (
                  <>
                    <div className="audio-output-list">
                      {audioOutputs.outputs.length === 0 ? (
                        <div className="audio-output-empty">No audio outputs detected</div>
                      ) : (
                        audioOutputs.outputs.map((device) => {
                          const isActive = device.deviceId === audioOutputs.selectedSinkId;
                          return (
                            <button
                              key={device.deviceId}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isActive}
                              className={`audio-output-item ${isActive ? 'active' : ''}`}
                              onClick={async () => {
                                const ok = await audioOutputs.selectOutput(device.deviceId);
                                if (ok) setShowOutputMenu(false);
                              }}
                              title={device.label}
                            >
                              <span className="audio-output-label">{device.label}</span>
                              {isActive && <span className="audio-output-check">✓</span>}
                            </button>
                          );
                        })
                      )}
                    </div>

                    {(!audioOutputs.hasLabels || audioOutputs.outputs.length <= 1) && (
                      <button
                        type="button"
                        className="audio-output-unlock"
                        onClick={async () => {
                          const ok = await audioOutputs.unlockAndRefreshOutputs();
                          if (ok && audioOutputs.canSelectAudioOutput) {
                            setShowOutputMenu(false);
                          }
                        }}
                      >
                        {audioOutputs.canSelectAudioOutput ? 'Choose system device…' : 'Show all audio devices'}
                      </button>
                    )}

                    {audioOutputs.outputError && (
                      <div className="audio-output-error">{audioOutputs.outputError}</div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="track-text-details">
            <div className="track-title-row">
              <span className="track-id-badge">ID: {lectureId}</span>
              <span className="track-title" title={lecture.title}>{lecture.title}</span>
            </div>
            <div className="track-sub-row">
              {lecture.section && <span className="track-section-pill">{lecture.section}</span>}
              <button type="button" className="track-file-link" onClick={audio.copyFilePath} title="Click to copy path">
                📁 {audio.filePathDisplay} {audio.copiedPath ? '✓ Copied' : ''}
              </button>
            </div>
          </div>
        </div>

        <div className="player-controls-center">
          <div className="player-buttons-row">
            <button type="button" className="player-btn prev" onClick={onPrev} disabled={!hasPrev} title="Previous lecture">⏮</button>
            <button type="button" className="player-btn skip" onClick={() => audio.handleSkip(-10)} title="Rewind 10s">↺ 10s</button>
            <button type="button" className="player-btn play-pause-btn" onClick={audio.togglePlay} title={audio.isPlaying ? 'Pause' : 'Play'}>
              {audio.isPlaying ? '⏸' : '▶'}
            </button>
            <button type="button" className="player-btn skip" onClick={() => audio.handleSkip(10)} title="Forward 10s">10s ↻</button>
            <button type="button" className="player-btn next" onClick={onNext} disabled={!hasNext} title="Next lecture">⏭</button>
          </div>

          <div className="player-scrubber-row">
            <span className="time-text current">{formatTime(audio.currentTime)}</span>
            <input
              type="range"
              className="player-scrubber-slider"
              min="0"
              max={audio.duration || 100}
              step="0.5"
              value={audio.currentTime}
              onChange={audio.handleSeek}
              style={{
                '--progress': `${
                  audio.duration > 0 ? Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100)) : 0
                }%`
              }}
            />
            <span className="time-text total">{formatTime(audio.duration || 0)}</span>
          </div>

          {audio.audioError && <div className="player-error-banner">⚠️ {audio.audioError}</div>}
        </div>

        <LectureAudioControls
          lecture={lecture}
          playbackSpeed={audio.playbackSpeed}
          onSpeedChange={audio.handleSpeedChange}
          volume={audio.volume}
          isMuted={audio.isMuted}
          onVolumeChange={audio.handleVolumeChange}
          onToggleMute={audio.toggleMute}
          onToggleStatus={onToggleStatus}
          onToggleTranscript={onToggleTranscript}
          showTranscript={showTranscript}
          onClose={onClose}
        />
      </div>
    </div>
  );
}

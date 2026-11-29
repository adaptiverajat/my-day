import React from 'react';

export default function TranscriptGuideModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="transcript-modal-overlay" onClick={onClose}>
      <div className="transcript-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="transcript-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.4rem' }}>💡</span>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>
              Available MP3 to Text Transcription Services & Tools
            </h3>
          </div>
          <button
            type="button"
            className="transcript-modal-close"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="transcript-modal-body">
          <p style={{ color: '#475569', fontSize: '0.92rem', marginBottom: '16px' }}>
            We are using this right now: <a href="https://turboscribe.ai/dashboard" target="_blank" rel="noreferrer">turboscribe.ai</a>
          </p>
        </div>
      </div>
    </div>
  );
}

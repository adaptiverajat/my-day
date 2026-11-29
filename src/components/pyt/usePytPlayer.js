import { useState, useEffect, useRef, useCallback } from 'react';

let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => reject(new Error('Failed to load YouTube Player API'));
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export function usePytPlayer({ video, hasNext, onNext }) {
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const isReadyRef = useRef(false);
  const onNextRef = useRef(onNext);
  const hasNextRef = useRef(hasNext);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [playerError, setPlayerError] = useState('');

  useEffect(() => {
    onNextRef.current = onNext;
    hasNextRef.current = hasNext;
  }, [onNext, hasNext]);

  const videoId = video?.videoId || '';

  useEffect(() => {
    if (!videoId) return undefined;
    let cancelled = false;
    setPlayerError('');
    setCurrentTime(0);
    setDuration(0);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !containerRef.current) return;

        if (playerRef.current && isReadyRef.current) {
          playerRef.current.loadVideoById(videoId);
          playerRef.current.setPlaybackRate?.(playbackSpeed);
          return;
        }

        if (playerRef.current) {
          playerRef.current.destroy();
          playerRef.current = null;
          isReadyRef.current = false;
        }

        playerRef.current = new YT.Player(containerRef.current, {
          videoId,
          width: '320',
          height: '180',
          playerVars: {
            autoplay: 1,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              isReadyRef.current = true;
              event.target.setVolume(volume);
              if (isMuted) event.target.mute();
              event.target.setPlaybackRate(playbackSpeed);
              setDuration(event.target.getDuration() || 0);
              event.target.playVideo();
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              const YTState = YT.PlayerState;
              if (state === YTState.PLAYING) {
                setIsPlaying(true);
                setIsBuffering(false);
                setDuration(event.target.getDuration() || 0);
              } else if (state === YTState.PAUSED) {
                setIsPlaying(false);
                setIsBuffering(false);
              } else if (state === YTState.BUFFERING) {
                setIsBuffering(true);
              } else if (state === YTState.ENDED) {
                setIsPlaying(false);
                setIsBuffering(false);
                if (hasNextRef.current) {
                  onNextRef.current?.();
                }
              }
            },
            onError: (event) => {
              if (cancelled) return;
              setIsPlaying(false);
              setIsBuffering(false);
              const code = event.data;
              if (code === 101 || code === 150) {
                setPlayerError('Video owner disabled embedded playback.');
              } else {
                setPlayerError(`Playback error (code ${code}).`);
              }
            }
          }
        });
      })
      .catch((err) => {
        if (!cancelled) setPlayerError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [videoId]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(() => {
      if (playerRef.current && isReadyRef.current) {
        const t = playerRef.current.getCurrentTime?.() || 0;
        const d = playerRef.current.getDuration?.() || 0;
        setCurrentTime(t);
        if (d > 0) setDuration(d);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
        isReadyRef.current = false;
      }
    };
  }, []);

  const togglePlay = useCallback(() => {
    if (!playerRef.current || !isReadyRef.current) return;
    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  }, [isPlaying]);

  const handleSeek = useCallback((e) => {
    const target = parseFloat(e.target.value);
    setCurrentTime(target);
    if (playerRef.current && isReadyRef.current) {
      playerRef.current.seekTo(target, true);
    }
  }, []);

  const handleSkip = useCallback(
    (seconds) => {
      if (!playerRef.current || !isReadyRef.current) return;
      const cur = playerRef.current.getCurrentTime?.() || 0;
      const dur = playerRef.current.getDuration?.() || duration || 999999;
      const next = Math.min(Math.max(0, cur + seconds), dur);
      playerRef.current.seekTo(next, true);
      setCurrentTime(next);
    },
    [duration]
  );

  const handleSpeedChange = useCallback((speed) => {
    setPlaybackSpeed(speed);
    if (playerRef.current && isReadyRef.current) {
      playerRef.current.setPlaybackRate(speed);
    }
  }, []);

  const handleVolumeChange = useCallback((e) => {
    const val = parseInt(e.target.value, 10);
    setVolume(val);
    setIsMuted(val === 0);
    if (playerRef.current && isReadyRef.current) {
      playerRef.current.setVolume(val);
      if (val === 0) {
        playerRef.current.mute();
      } else {
        playerRef.current.unMute();
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (!playerRef.current || !isReadyRef.current) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nextMuted) {
      playerRef.current.mute();
    } else {
      playerRef.current.unMute();
    }
  }, [isMuted]);

  return {
    containerRef,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    playbackSpeed,
    volume,
    isMuted,
    playerError,
    togglePlay,
    handleSeek,
    handleSkip,
    handleSpeedChange,
    handleVolumeChange,
    toggleMute
  };
}

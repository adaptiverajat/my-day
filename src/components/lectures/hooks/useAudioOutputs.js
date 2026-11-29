import { useState, useEffect, useCallback } from 'react';

const SINK_STORAGE_KEY = 'lectureAudioSinkId';

function getFallbackLabel(device, index) {
  if (device.deviceId === 'default') return 'System Default';
  if (device.deviceId === 'communications') return 'Communications Default';
  return `Audio Output ${index + 1}`;
}

export function useAudioOutputs(audioRef, lectureId) {
  const isSupported =
    typeof window !== 'undefined' &&
    typeof HTMLMediaElement !== 'undefined' &&
    typeof HTMLMediaElement.prototype.setSinkId === 'function' &&
    Boolean(navigator.mediaDevices?.enumerateDevices);

  const canSelectAudioOutput =
    typeof window !== 'undefined' &&
    typeof navigator.mediaDevices?.selectAudioOutput === 'function';

  const [outputs, setOutputs] = useState([]);
  const [hasLabels, setHasLabels] = useState(false);
  const [selectedSinkId, setSelectedSinkId] = useState(() => {
    try {
      return localStorage.getItem(SINK_STORAGE_KEY) || 'default';
    } catch {
      return 'default';
    }
  });
  const [outputError, setOutputError] = useState('');

  const refreshOutputs = useCallback(async () => {
    if (!isSupported) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioOutputs = devices.filter((d) => d.kind === 'audiooutput');
      const labelsPresent = audioOutputs.some((d) => Boolean(d.label));
      setHasLabels(labelsPresent);
      setOutputs(
        audioOutputs.map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || getFallbackLabel(d, index)
        }))
      );
    } catch (err) {
      setOutputError(err?.message || 'Unable to list audio outputs');
    }
  }, [isSupported]);

  const selectOutput = useCallback(
    async (deviceId) => {
      if (!isSupported || !audioRef.current) return false;
      setOutputError('');
      try {
        await audioRef.current.setSinkId(deviceId);
        setSelectedSinkId(deviceId);
        try {
          localStorage.setItem(SINK_STORAGE_KEY, deviceId);
        } catch {
          // Ignore storage errors
        }
        return true;
      } catch (err) {
        setOutputError(err?.message || 'Failed to switch audio output');
        if (deviceId !== 'default') {
          try {
            await audioRef.current.setSinkId('default');
            setSelectedSinkId('default');
            localStorage.setItem(SINK_STORAGE_KEY, 'default');
          } catch {
            // Ignore fallback error
          }
        }
        return false;
      }
    },
    [audioRef, isSupported]
  );

  const unlockAndRefreshOutputs = useCallback(async () => {
    if (!isSupported) return false;
    setOutputError('');
    try {
      if (canSelectAudioOutput) {
        const chosen = await navigator.mediaDevices.selectAudioOutput();
        await refreshOutputs();
        if (chosen?.deviceId) {
          await selectOutput(chosen.deviceId);
        }
        return true;
      }
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        await refreshOutputs();
        return true;
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setOutputError(err?.message || 'Unable to access audio devices');
      } else if (err?.name === 'NotAllowedError') {
        setOutputError('Permission denied to list audio device names');
      }
    }
    return false;
  }, [canSelectAudioOutput, isSupported, refreshOutputs, selectOutput]);

  useEffect(() => {
    refreshOutputs();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) return undefined;
    mediaDevices.addEventListener('devicechange', refreshOutputs);
    return () => mediaDevices.removeEventListener('devicechange', refreshOutputs);
  }, [refreshOutputs]);

  useEffect(() => {
    if (!isSupported || !audioRef.current || !selectedSinkId || selectedSinkId === 'default') return;
    audioRef.current.setSinkId(selectedSinkId).catch(() => {
      setSelectedSinkId('default');
      try {
        localStorage.setItem(SINK_STORAGE_KEY, 'default');
      } catch {
        // Ignore storage errors
      }
    });
  }, [audioRef, isSupported, lectureId, selectedSinkId]);

  const activeOutput = outputs.find((o) => o.deviceId === selectedSinkId);

  return {
    isSupported,
    canSelectAudioOutput,
    outputs,
    hasLabels,
    selectedSinkId,
    activeOutputLabel: activeOutput?.label || 'System Default',
    outputError,
    refreshOutputs,
    selectOutput,
    unlockAndRefreshOutputs
  };
}

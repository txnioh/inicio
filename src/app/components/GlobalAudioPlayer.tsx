'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { audioTracks, type AudioTrack } from '../music';

type AudioLoadState = 'idle' | 'loading' | 'ready' | 'error';

interface GlobalAudioPlayerContextValue {
  isPlaying: boolean;
  playbackRequested: boolean;
  currentTime: number;
  duration: number;
  loadState: AudioLoadState;
  error: string | null;
  tracks: readonly AudioTrack[];
  activeTrack: AudioTrack;
  activeTrackIndex: number;
  miniPlayerDismissed: boolean;
  dismissMiniPlayer: () => void;
  togglePlayback: () => void;
  selectTrack: (index: number) => void;
}

const GlobalAudioPlayerContext = createContext<GlobalAudioPlayerContextValue | null>(null);

export function GlobalAudioPlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playAttemptRef = useRef(0);
  const activeTrackIndexRef = useRef(0);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRequested, setPlaybackRequested] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loadState, setLoadState] = useState<AudioLoadState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [miniPlayerDismissed, setMiniPlayerDismissed] = useState(false);
  const dismissMiniPlayer = useCallback(() => setMiniPlayerDismissed(true), []);

  const activeTrack = audioTracks[activeTrackIndex] ?? audioTracks[0];

  const loadTrack = useCallback((index: number, autoplay: boolean) => {
    const track = audioTracks[index];
    const audio = audioRef.current;
    if (!track || !audio) return;
    const attempt = ++playAttemptRef.current;

    activeTrackIndexRef.current = index;
    setMiniPlayerDismissed(false);
    setActiveTrackIndex(index);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
    setLoadState('loading');

    setPlaybackRequested(autoplay);
    audio.pause();
    audio.src = track.src;
    audio.load();

    if (autoplay) {
      void audio.play().catch(() => {
        // A track change or pause can cancel an older play request.
        if (attempt !== playAttemptRef.current) return;
        setPlaybackRequested(false);
        setIsPlaying(false);
        setLoadState('error');
        setError('Playback could not start. Try pressing play again.');
      });
    }
  }, []);

  useEffect(() => {
    const audio = new Audio();
    // No media request until a listener explicitly starts playback.
    audio.preload = 'none';
    audioRef.current = audio;

    const handleLoadStart = () => {
      setLoadState('loading');
      setError(null);
    };
    const handleLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setCurrentTime(audio.currentTime);
    };
    const handleCanPlay = () => {
      setLoadState('ready');
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };
    const handlePlaying = () => {
      setIsPlaying(true);
      setLoadState('ready');
    };
    const handlePause = () => setIsPlaying(false);
    const handleWaiting = () => {
      if (!audio.paused) setLoadState('loading');
    };
    const handleEnded = () => {
      setPlaybackRequested(false);
      setIsPlaying(false);
      setCurrentTime(audio.duration);
    };
    const handleError = () => {
      setPlaybackRequested(false);
      setIsPlaying(false);
      setLoadState('error');
      setError('This track could not be loaded.');
    };

    audio.addEventListener('loadstart', handleLoadStart);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('durationchange', handleLoadedMetadata);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('stalled', handleWaiting);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      playAttemptRef.current += 1;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio.removeEventListener('loadstart', handleLoadStart);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('durationchange', handleLoadedMetadata);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('stalled', handleWaiting);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audioRef.current = null;
    };
  }, [loadTrack]);

  const togglePlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      setPlaybackRequested(true);
      setMiniPlayerDismissed(false);
      if (!audio.getAttribute('src')) {
        loadTrack(activeTrackIndexRef.current, true);
        return;
      }
      setLoadState('loading');
      setError(null);
      const attempt = ++playAttemptRef.current;
      void audio.play().catch(() => {
        if (attempt !== playAttemptRef.current) return;
        setPlaybackRequested(false);
        setIsPlaying(false);
        setLoadState('error');
        setError('Playback could not start. Try pressing play again.');
      });
      return;
    }

    playAttemptRef.current += 1;
    setPlaybackRequested(false);
    audio.pause();
  }, [loadTrack]);

  const selectTrack = useCallback((index: number) => {
    if (!audioTracks[index]) return;
    setMiniPlayerDismissed(false);

    const audio = audioRef.current;
    if (index === activeTrackIndexRef.current && audio?.getAttribute('src')) {
      if (audio.paused) {
        setPlaybackRequested(true);
        setLoadState('loading');
        setError(null);
        const attempt = ++playAttemptRef.current;
        void audio.play().catch(() => {
          if (attempt !== playAttemptRef.current) return;
          setPlaybackRequested(false);
          setLoadState('error');
          setError('Playback could not start. Try pressing play again.');
        });
      }
      return;
    }

    loadTrack(index, true);
  }, [loadTrack]);

  const contextValue = useMemo(() => ({
    isPlaying,
    playbackRequested,
    currentTime,
    duration,
    loadState,
    error,
    tracks: audioTracks,
    activeTrack,
    activeTrackIndex,
    miniPlayerDismissed,
    dismissMiniPlayer,
    togglePlayback,
    selectTrack,
  }), [
    activeTrack,
    activeTrackIndex,
    miniPlayerDismissed,
    dismissMiniPlayer,
    currentTime,
    duration,
    error,
    isPlaying,
    playbackRequested,
    loadState,
    selectTrack,
    togglePlayback,
  ]);

  return (
    <GlobalAudioPlayerContext.Provider value={contextValue}>
      {children}
    </GlobalAudioPlayerContext.Provider>
  );
}

export function useGlobalAudioPlayer() {
  const context = useContext(GlobalAudioPlayerContext);
  if (!context) {
    throw new Error('useGlobalAudioPlayer must be used within GlobalAudioPlayerProvider');
  }
  return context;
}

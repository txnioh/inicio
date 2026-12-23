import { useEffect, useRef, useState } from 'react';
import { useGlobalAudioPlayer } from './GlobalAudioPlayer';
import PlayerIcon from './PlayerIcon';

/**
 * The records as the iPod showed them. The row is one the browser scrolls, and the covers
 * turn with it (globals.css). A tap brings a record to the front and plays it, or pauses it, as the
 * button on the one at the front shows.
 */
export default function RecordShelf() {
  const { tracks, activeTrackIndex, currentTime, duration, error, isPlaying, loadState, playbackRequested, selectTrack, togglePlayback } = useGlobalAudioPlayer();
  const row = useRef<HTMLUListElement>(null);
  const placed = useRef(false);
  const started = loadState !== 'idle';
  // (Until one plays, the row stands at its middle, with records at both sides.)
  const chosen = started ? activeTrackIndex : tracks.length >> 1;
  const [front, setFront] = useState(chosen);
  // It turns to pause at the tap, without waiting for the sound.
  const loading = loadState === 'loading' && playbackRequested && !isPlaying;
  const playing = isPlaying || loading;
  const current = started && front === activeTrackIndex;

  // The record under the middle of the row is the one named below it.
  useEffect(() => {
    const covers = [...row.current!.children];
    const middle = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) setFront(covers.indexOf(target));
    }, { root: row.current, rootMargin: '0px -50%' });
    covers.forEach(cover => middle.observe(cover));
    return () => middle.disconnect();
  }, []);

  const bring = (index: number, behavior: ScrollBehavior) => {
    const list = row.current!;
    const cover = list.children[index] as HTMLElement;
    list.scrollTo({ left: cover.offsetLeft + cover.offsetWidth / 2 - list.clientWidth / 2, behavior });
  };

  // The record that plays comes to the front, also when it is the next one's turn.
  useEffect(() => {
    bring(chosen, placed.current ? 'smooth' : 'instant');
    placed.current = true;
  }, [chosen]);

  return (
    <div className="record-shelf" data-robot-player="">
      <ul ref={row}>
        {tracks.map((track, index) => {
          const active = started && index === activeTrackIndex;
          return (
            <li key={track.id} data-side={Math.sign(index - front)} style={{ zIndex: tracks.length - Math.abs(index - front) }}>
              <button type="button" aria-label={`${active && playing ? 'Pause' : 'Play'} ${track.title}, ${track.artist}`} onClick={() => {
                bring(index, 'smooth');
                if (active) togglePlayback();
                else selectTrack(index);
              }}>
                <img src={track.cover} alt="" draggable={false} decoding="async" />
                <span className="record-shelf-play" data-playing={(active && playing) || undefined} data-loading={(active && loading) || undefined}>
                  <PlayerIcon name="play" />
                  <PlayerIcon name="pause" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p>
        {/* The title is the progress too: it fills with ink as the record plays. */}
        <strong key={front} style={current && duration ? { backgroundSize: `${currentTime / duration * 100}% 100%` } : undefined}>{tracks[front].title}</strong>
        <span role="status">{current && error ? error : tracks[front].artist}</span>
      </p>
    </div>
  );
}

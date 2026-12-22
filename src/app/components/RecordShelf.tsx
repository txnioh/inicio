import type { CSSProperties } from 'react';
import { useGlobalAudioPlayer } from './GlobalAudioPlayer';

/** A record's cover, small, as the label in the middle of its disc. */
export const label = (cover: string) => ({ '--label': `url(${cover.replace('.webp', '-144.webp')})` }) as CSSProperties;

/** On phones, the records side by side: a tap plays one, and a tap on the one playing pauses it. */
export default function RecordShelf() {
  const { tracks, activeTrack, activeTrackIndex, isPlaying, loadState, selectTrack, togglePlayback } = useGlobalAudioPlayer();
  const started = loadState !== 'idle';
  return (
    <div className="record-shelf">
      <ul>
        {tracks.map((track, index) => {
          const active = started && index === activeTrackIndex;
          return (
            <li key={track.id} data-active={active || undefined} data-spinning={(active && isPlaying) || undefined}>
              <button type="button" aria-label={`${active && isPlaying ? 'Pause' : 'Play'} ${track.title}, ${track.artist}`} onClick={() => (active ? togglePlayback() : selectTrack(index))}>
                <span className="record-disc" style={label(track.cover)} />
                <img src={track.cover} alt="" draggable={false} decoding="async" />
              </button>
            </li>
          );
        })}
      </ul>
      <p aria-live="polite">{started ? <><strong>{activeTrack.title}</strong> {activeTrack.artist}</> : 'Tap a record to play it'}</p>
    </div>
  );
}

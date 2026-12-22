import { useRef } from 'react';
import { useGlobalAudioPlayer } from './GlobalAudioPlayer';
import PlayerIcon from './PlayerIcon';

/**
 * On phones, once a record plays: what is playing, over the tab bar, so it keeps going from page
 * to page. Its cover and title open a sheet with every record.
 */
export default function MiniPlayer() {
  const { tracks, activeTrack, activeTrackIndex, isPlaying, loadState, selectTrack, togglePlayback } = useGlobalAudioPlayer();
  const sheet = useRef<HTMLDialogElement>(null);
  if (loadState === 'idle') return null;
  const next = () => selectTrack((activeTrackIndex + 1) % tracks.length);
  return (
    <>
      <div className="mini-player">
        <button type="button" className="mini-player-records" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
          <img src={activeTrack.cover.replace('.webp', '-144.webp')} alt="" draggable={false} data-spinning={isPlaying || undefined} />
          <span><strong>{activeTrack.title}</strong> {activeTrack.artist}</span>
        </button>
        <button type="button" aria-label={isPlaying ? 'Pause' : 'Play'} aria-busy={loadState === 'loading'} onClick={togglePlayback}>
          <PlayerIcon name={isPlaying ? 'pause' : 'play'} />
        </button>
        <button type="button" aria-label="Next record" onClick={next}><PlayerIcon name="next" /></button>
      </div>

      {/* A tap outside the list (on the dimmed page) puts the sheet away. */}
      <dialog ref={sheet} className="record-sheet" aria-label="Records" onClick={event => event.target === event.currentTarget && event.currentTarget.close()}>
        <ul>
          {tracks.map((track, index) => {
            const active = index === activeTrackIndex;
            return (
              <li key={track.id}>
                <button type="button" aria-current={active || undefined} onClick={() => (active ? togglePlayback() : selectTrack(index))}>
                  <img src={track.cover.replace('.webp', '-144.webp')} alt="" draggable={false} />
                  <span><strong>{track.title}</strong>{track.artist}</span>
                  {active && <PlayerIcon name={isPlaying ? 'pause' : 'play'} />}
                </button>
              </li>
            );
          })}
        </ul>
      </dialog>
    </>
  );
}

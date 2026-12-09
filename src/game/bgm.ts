import menuUrl from '../assets/audio/into-the-uncharted-dark.mp3';
import deckUrl from '../assets/audio/our-ship-our-home.mp3';
import battleUrl from '../assets/audio/harbor-of-chaos-dawn-of-adventure.mp3';
import guardCaptainUrl from '../assets/audio/harbor-of-chaos-admirals-last-stand.mp3';

const tracks = { menu: menuUrl, deck: deckUrl, battle: battleUrl, guardCaptain: guardCaptainUrl };
type Track = keyof typeof tracks;
const battleGain = 1.4;

export function createBackgroundMusic(audio: HTMLAudioElement) {
  let current: Track | undefined;
  const menuPositions = { menu: 0, deck: 0 };
  let gain: GainNode | undefined;
  let context: AudioContext | undefined;
  let volume = 1;
  let wantsPlayback = false;

  function targetVolume() {
    return volume * (current === 'battle' ? battleGain : 1);
  }

  function syncVolume() {
    const level = targetVolume();
    if (gain) gain.gain.setTargetAtTime(level, gain.context.currentTime, .015);
    else audio.volume = Math.min(1, level);
  }

  function retry(force = false) {
    if (!wantsPlayback) return;
    if (context && context.state !== 'running') void context.resume().catch(() => {});
    if (force || audio.paused) void audio.play().catch(() => {});
  }

  function update(track: Track | undefined, play: boolean, restart = false) {
    const switching = track && track !== current;
    if (switching) {
      if (current === 'menu' || current === 'deck') menuPositions[current] = audio.currentTime;
      // Keep the media element that has already been allowed to play.
      current = track;
      audio.src = tracks[track];
      syncVolume();
      if (track === 'menu' || track === 'deck') audio.currentTime = menuPositions[track];
    } else if (track && restart) {
      audio.currentTime = 0;
    }

    wantsPlayback = Boolean(track && play);
    if (!wantsPlayback) audio.pause();
    else retry(Boolean(switching));
  }

  function connect(audioContext: AudioContext | undefined) {
    if (!audioContext || gain) return;
    const volumeNode = audioContext.createGain();
    volumeNode.gain.value = targetVolume();
    audioContext.createMediaElementSource(audio).connect(volumeNode).connect(audioContext.destination);
    context = audioContext;
    gain = volumeNode;
    audio.volume = 1;
  }

  function setVolume(percent: number) {
    volume = percent / 100;
    // The gain node also controls the music on browsers that ignore media-element volume.
    syncVolume();
  }

  return { update, connect, setVolume, retry };
}

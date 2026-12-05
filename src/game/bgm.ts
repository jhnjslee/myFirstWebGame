import menuUrl from '../assets/audio/into-the-uncharted-dark.mp3';
import battleUrl from '../assets/audio/harbor-of-chaos-dawn-of-adventure.mp3';
import guardCaptainUrl from '../assets/audio/harbor-of-chaos-admirals-last-stand.mp3';

const tracks = { menu: menuUrl, battle: battleUrl, guardCaptain: guardCaptainUrl };
type Track = keyof typeof tracks;

export function createBackgroundMusic(audio: HTMLAudioElement) {
  let current: Track | undefined;
  let menuPosition = 0;
  let gain: GainNode | undefined;
  let context: AudioContext | undefined;
  let volume = 1;

  function update(track: Track | undefined, play: boolean, restart = false) {
    const switching = track && track !== current;
    if (switching) {
      if (current === 'menu') menuPosition = audio.currentTime;
      // Keep the media element that has already been allowed to play.
      current = track;
      audio.src = tracks[track];
      if (track === 'menu') audio.currentTime = menuPosition;
    } else if (track && restart) {
      audio.currentTime = 0;
    }

    if (!track || !play) {
      audio.pause();
    } else {
      if (context && context.state !== 'running') void context.resume().catch(() => {});
      if (switching || audio.paused) void audio.play().catch(() => {});
    }
  }

  function connect(audioContext: AudioContext | undefined) {
    if (!audioContext || gain) return;
    const volumeNode = audioContext.createGain();
    volumeNode.gain.value = volume;
    audioContext.createMediaElementSource(audio).connect(volumeNode).connect(audioContext.destination);
    context = audioContext;
    gain = volumeNode;
    audio.volume = 1;
  }

  function setVolume(percent: number) {
    volume = percent / 100;
    // The gain node also controls the music on browsers that ignore media-element volume.
    if (gain) gain.gain.setTargetAtTime(volume, gain.context.currentTime, .015);
    else audio.volume = volume;
  }

  return { update, connect, setVolume };
}

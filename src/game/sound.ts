type Cue = 'gem' | 'coin' | 'level' | 'clear' | 'defeat';

const notes: Record<Cue, number[]> = {
  gem: [520], coin: [630, 840], level: [522, 659, 785], clear: [523, 659, 785, 1047], defeat: [350, 233],
};
let audio: AudioContext | undefined;

export function enableSound() {
  if (!audio) {
    try { audio = new AudioContext(); }
    catch { return; }
  }
  if (audio.state === 'suspended') void audio.resume().catch(() => {});
}

export function playCue(cue: Cue) {
  const context = audio;
  if (context?.state !== 'running') return;
  notes[cue].forEach((frequency, index) => {
    const start = context.currentTime + index * 0.085;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.frequency.value = frequency;
    oscillator.type = 'triangle';
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(cue === 'gem' ? 0.018 : 0.04, start + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.14);
  });
}

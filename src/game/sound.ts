type Cue = 'gem' | 'coin' | 'level' | 'clear' | 'defeat' | 'discovery' | 'fusion' | 'reward' | 'wave';

const notes: Record<Cue, number[]> = {
  gem: [520], coin: [630, 840], level: [522, 659, 785], clear: [523, 659, 785, 1047], defeat: [350, 233],
  discovery: [493, 740, 988], fusion: [330, 440, 700, 880], reward: [587, 880, 1174], wave: [392, 523, 659],
};
let audio: AudioContext | undefined;
let nextHitSoundAt = 0;

export function enableSound() {
  if (!audio) {
    try { audio = new AudioContext(); }
    catch { return; }
  }
  if (audio.state !== 'running') void audio.resume().catch(() => {});
  return audio;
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

export function playEnemyHits(hits: number) {
  const context = audio;
  if (hits <= 0 || context?.state !== 'running' || context.currentTime < nextHitSoundAt) return;

  const count = hits >= 6 ? 3 : hits >= 2 ? 2 : 1;
  const now = context.currentTime;
  const spacing = .028;
  const pitch = 405 + Math.random() * 95;
  nextHitSoundAt = now + Math.max(.055, count * spacing);
  for (let index = 0; index < count; index++) {
    const start = now + index * spacing;
    const frequency = pitch + index * 64;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.65, start + .022);
    volume.gain.setValueAtTime(.0001, start);
    volume.gain.exponentialRampToValueAtTime(.065 / Math.sqrt(count), start + .005);
    volume.gain.exponentialRampToValueAtTime(.0001, start + .056);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + .06);
  }
}

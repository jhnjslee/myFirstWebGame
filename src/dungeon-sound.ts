import { enableSound } from './game/sound';
import { defaultDungeonFeel, type DungeonFeelSettings } from './dungeon-feel';

type Bus = 'ui' | 'combat' | 'ambient';
type Voice = readonly [bus: Bus, frequency: number, length: number, timbre: OscillatorType | 'noise', volume: number, gap: number];
const voices = {
  saberWind: ['combat', 580, .39, 'noise', .23, .08],
  drip: ['ambient', 1330, .23, 'sine', .12, 3],
  footstep: ['ambient', 310, .09, 'noise', .13, .23],
  heal: ['combat', 785, .28, 'sine', .095, .18],
  waveEnd: ['ui', 523, .37, 'triangle', .13, .32],
  growth: ['ui', 988, .41, 'sine', .1, .32],
  forge: ['ui', 430, .25, 'triangle', .15, .2],
  land: ['ui', 138, .11, 'noise', .075, .08],
  tap: ['ui', 350, .06, 'triangle', .08, .045], deck: ['ui', 880, .22, 'noise', .07, .18],
  grab: ['ui', 650, .11, 'noise', .075, .08], equip: ['ui', 570, .13, 'triangle', .13, .08],
  undo: ['ui', 530, .15, 'noise', .085, .1], fail: ['ui', 135, .16, 'triangle', .12, .14],
  limit: ['ui', 840, .15, 'sine', .1, .1], ready: ['ui', 280, .31, 'triangle', .15, .2],
  fuse: ['ui', 398, .48, 'sine', .14, .38], reveal: ['ui', 740, .72, 'triangle', .14, .44],
  treasure: ['ui', 590, .28, 'triangle', .13, .23], wave: ['combat', 236, .34, 'triangle', .11, .28],
  loss: ['combat', 175, .42, 'triangle', .125, .35], blade: ['combat', 1650, .11, 'noise', .11, .08],
  pistol: ['combat', 880, .15, 'noise', .15, .13], cannon: ['combat', 260, .23, 'noise', .23, .19],
  heavy: ['combat', 148, .24, 'triangle', .15, .14], blast: ['combat', 205, .29, 'noise', .2, .2],
  water: ['combat', 620, .17, 'sine', .115, .11], fire: ['combat', 720, .18, 'noise', .12, .12],
  wind: ['combat', 1150, .16, 'noise', .11, .1], lightning: ['combat', 920, .12, 'square', .062, .11],
  earth: ['combat', 160, .17, 'triangle', .12, .13], shadow: ['combat', 205, .27, 'sine', .12, .17],
  summon: ['combat', 460, .29, 'sine', .13, .18], shield: ['combat', 690, .17, 'triangle', .105, .11],
  buff: ['combat', 510, .24, 'sine', .115, .16], absorb: ['combat', 330, .12, 'triangle', .105, .12],
  hit: ['combat', 790, .065, 'noise', .12, .075], fall: ['combat', 162, .14, 'triangle', .11, .15],
} satisfies Record<string, Voice>;
export type DungeonCue = keyof typeof voices;
export const deckVoices = {water:voices.water, wind:voices.wind, land:voices.land, tap:voices.tap};

export function createDungeonSound() {
  let context: AudioContext | undefined;
  let mix: Record<Bus, GainNode> | undefined;
  let noise: AudioBuffer | undefined;
  let ambience: AudioBufferSourceNode | undefined;
  let settings: DungeonFeelSettings = { ...defaultDungeonFeel };
  let seed = 9077;
  const recent = new Map<DungeonCue, number>();
  const playing: number[] = [];
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function connect() {
    const current = enableSound();
    if (!current) return;
    if (current === context && mix && noise) return current;
    context = current;
    const limit = current.createDynamicsCompressor();
    limit.threshold.value = -15;
    limit.connect(current.destination);
    mix = { ui: current.createGain(), combat: current.createGain(), ambient: current.createGain() };
    for (const channel of Object.values(mix)) channel.connect(limit);
    noise = current.createBuffer(1, current.sampleRate * 2, current.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
    update(settings);
    return current;
  }

  function update(value: DungeonFeelSettings) {
    settings = value;
    if (!mix || !context) return;
    const channels = ['ui', 'combat', 'ambient'] as const;
    for (const bus of channels) mix[bus].gain.setTargetAtTime(value[bus] / 100, context.currentTime, .03);
  }

  function environment(active: boolean) {
    if (!active) {
      ambience?.stop();
      ambience = undefined;
      return;
    }
    if (ambience || !settings.ambient) return;
    const current = connect();
    if (!current || !noise || !mix) return;
    ambience = current.createBufferSource();
    ambience.buffer = noise;
    ambience.loop = true;
    const filter = current.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 188;
    const quiet = current.createGain(); quiet.gain.value = .095;
    ambience.connect(filter).connect(quiet).connect(mix.ambient);
    ambience.start();
  }

  function play(cue: DungeonCue) {
    const current = connect();
    if (!current || current.state !== 'running' || !mix || !noise) return;
    const [bus, frequency, length, timbre, volume, gap] = voices[cue];
    const now = current.currentTime;
    while (playing.length && playing[0] <= now) playing.shift();
    if (settings[bus] <= 0 || (recent.get(cue) ?? -1) + gap > now || playing.length >= (bus === 'ui' ? 9 : 6)) return;
    recent.set(cue, now);
    const gain = current.createGain();
    const pitch = frequency * (.93 + random() * .14);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume * (.83 + random() * .27), now + (cue === 'saberWind' ? .22 : .013));
    gain.gain.exponentialRampToValueAtTime(.0001, now + length);
    gain.connect(mix[bus]);
    if (timbre === 'noise') {
      const source = current.createBufferSource();
      const filter = current.createBiquadFilter();
      source.buffer = noise;
      filter.type = 'bandpass'; filter.frequency.value = pitch;
      if (cue === 'saberWind') {
        filter.frequency.setValueAtTime(pitch, now);
        filter.frequency.exponentialRampToValueAtTime(2350, now + .22);
        filter.frequency.exponentialRampToValueAtTime(430, now + length);
        filter.Q.value = .65;
      }
      source.connect(filter).connect(gain);
      source.start(now, random()); source.stop(now + length);
    } else {
      const source = current.createOscillator();
      source.type = timbre;
      source.frequency.setValueAtTime(pitch, now);
      source.frequency.exponentialRampToValueAtTime(pitch * (cue === 'reveal' ? 1.45 : .6), now + length);
      source.connect(gain); source.start(now); source.stop(now + length);
    }
    playing.push(now + length);
    playing.sort((a, b) => a - b);
  }

  return { play, update, environment };
}

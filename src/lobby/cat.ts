export const catCell = 96;
export const catSleepDelayMs = 8000;

const root = '/assets/characters/lobby/cat/';
export const catClips = {
  idle: { url: root + 'idle.webp', first: 0, count: 13, fps: 6, ground: 91 },
  left: { url: root + 'walk_left.webp', first: 1, count: 12, fps: 10, ground: 91 },
  right: { url: root + 'walk_right.webp', first: 1, count: 12, fps: 10, ground: 91 },
  sleep: { url: root + 'sleep.png', first: 0, count: 13, fps: 4, ground: 91 },
};

export type CatPose = keyof typeof catClips;

export function createLobbyCat(now: number) {
  let activityAt = now;
  let pose: CatPose = 'idle';
  let poseStarted = now;
  let heading: 'left' | 'right' = 'right';

  function noteInput(time: number) {
    activityAt = time;
  }

  return {
    noteInput,
    update(time: number, dx: number, dy: number, input: boolean, sleepDelay = catSleepDelayMs, faceX = 0) {
      const moving = dx !== 0 || dy !== 0;
      if (moving || input) noteInput(time);
      // Stair paths can include vertical segments. Carry the last horizontal heading through them.
      if (Math.abs(dx) > .001) heading = dx < 0 ? 'left' : 'right';
      if (Math.abs(faceX) > .001) heading = faceX < 0 ? 'left' : 'right';
      const next = moving ? heading : time - activityAt >= sleepDelay ? 'sleep' : 'idle';
      if (next !== pose) {
        pose = next;
        poseStarted = time;
      }
    },
    get heading() { return heading; },
    sample(time: number, animate: boolean, animationMs?: number) {
      const clip = catClips[pose];
      const elapsed = animate ? Math.max(0, animationMs ?? (time - poseStarted)) : 0;
      return { pose, ...clip, index: clip.first + Math.floor(elapsed * clip.fps / 1000) % clip.count };
    },
  };
}

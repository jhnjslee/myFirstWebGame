import bruteUrl from './assets/prison/brute.png';
import convictUrl from './assets/prison/convict.png';
import ironUrl from './assets/prison/iron.png';
import type { ExpeditionEnemy, FieldPoint } from './game/dungeon/expedition-state';

function load(url: string) {
  if (typeof Image === 'undefined') return;
  const image = new Image();
  image.src = url;
  return image;
}
const brute = load(bruteUrl);
const convict = load(convictUrl);
const iron = load(ironUrl);
const castFrames = [4,5,6,7,8,9,10,10,11,11,12,13];

export function drawPrisonActor(canvas: HTMLCanvasElement, kind: ExpeditionEnemy['kind'], action: string, time: number, right: boolean) {
  const large = kind === 'elite';
  const image = large ? brute : convict;
  if (!image?.naturalWidth) return false;
  let frame = Math.floor(time * 5) % 4;
  if (action === 'death') frame = large ? 15 : Math.min(15, 13 + Math.floor(time * 9));
  else if (action === 'hurt') frame = large ? 14 : 12;
  else if (action === 'slash') frame = large ? castFrames[Math.min(11, Math.floor(time * 10))] : 8 + Math.min(3,Math.floor(time * 8));
  else if (action === 'walk' && !large) frame = 4 + Math.floor(time * 8) % 4;
  const pose = [kind,frame,right].join(':');
  if (canvas.dataset.pose === pose) return true;
  const ctx = canvas.getContext('2d')!;
  const w = image.width / 4;
  const h = image.height / 4;
  const row = Math.floor(frame / 4);
  const sole = (large ? [294,604,911,1228] : [305,609,915,1226])[row];
  ctx.clearRect(0,0,112,104);
  ctx.save();
  ctx.translate(56,101);
  if (right) ctx.scale(-1,1);
  ctx.drawImage(image, frame%4*w,row*h,w,h,-48,(row*h-sole)*96/h,96,96);
  ctx.restore();
  canvas.dataset.pose = pose;
  return true;
}

export function drawChain(ctx: CanvasRenderingContext2D, hand: FieldPoint, goal: FieldPoint, seconds: number, slam: boolean, size: number, radius: number, depth: number, foot: FieldPoint) {
  const clamp = (n: number) => Math.min(1,Math.max(0,n));
  const flight = clamp((seconds-.4)/.4);
  const back = clamp((seconds-.95)/.25);
  const reach = flight - back;
  const lift = Math.sin(Math.PI * flight);
  const direction = goal.x < hand.x ? -1 : 1;
  const x = hand.x + direction*14*size*(1-reach) + (goal.x-hand.x)*reach;
  const y = hand.y + 33*size*(1-reach) + (goal.y-20*size-hand.y)*reach
    - size*(slam ? 105*lift : 340*flight*(1-flight));
  const angle = direction*(slam ? lift*.55 : flight*Math.PI*2);
  ctx.save();
  if (radius && seconds < .8) {
    ctx.fillStyle = '#ff692e55';
    ctx.strokeStyle = '#ffc878';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(goal.x,goal.y,radius,depth,0,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
    if (slam) {
      ctx.beginPath();
      ctx.moveTo(foot.x,foot.y);
      ctx.lineTo(goal.x,goal.y);
      ctx.strokeStyle = '#ff622e66';
      ctx.lineWidth = 2*depth;
      ctx.stroke();
    }
  }
  if (iron?.naturalWidth) {
    const dx = x+Math.sin(angle)*15*size-hand.x;
    const dy = y-Math.cos(angle)*15*size-hand.y;
    const bend = slam ? -75*lift : 19*reach;
    const flat = slam ? clamp((seconds-.72)/.08)*(1-back) : 0;
    function chainPoint(u: number) {
      const curve = hand.y+dy*u+4*bend*size*u*(1-u);
      const ground = foot.y+(goal.y-foot.y)*u-5*size;
      return {x: hand.x+dx*u, y: curve+(ground-curve)*flat*Math.min(1,u*4)};
    }
    let start = chainPoint(0);
    let index = 0;
    const samples = Math.ceil(Math.hypot(dx,dy)/size + 4*Math.abs(bend)+100);
    for (let step=1; step<=samples; step++) {
      const end = chainPoint(step/samples);
      if (step < samples && Math.hypot(end.x-start.x,end.y-start.y) < 10*size) continue;
      ctx.save();
      ctx.translate((start.x+end.x)/2,(start.y+end.y)/2);
      ctx.rotate(Math.atan2(end.y-start.y,end.x-start.x));
      start = end;
      index++;
      ctx.scale(size,size);
      if(index%2) ctx.drawImage(iron,1636,330,351,109,-10,-3,20,6);
      else ctx.drawImage(iron,909,256,355,260,-10,-7,20,14);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.scale(size,size);
    ctx.drawImage(iron,171,143,384,441,-19,-22,38,44);
    ctx.restore();
  }
  const age = (seconds-.8)/.28;
  if (age>=0 && age<1) {
    ctx.globalAlpha=1-age;
    for(let i=0;i<36;i++){
      const u=slam ? i/36 : 0;
      const a=i*2.4;
      const spread=(15+i%8*6)*size*age;
      ctx.fillStyle=i%2?'#ff9953':'#fff1af';
      ctx.fillRect(goal.x+(hand.x-goal.x)*u+Math.cos(a)*spread,
        goal.y+(foot.y-goal.y)*u-Math.abs(Math.sin(a))*spread,3*size,3*size);
    }
  }
  ctx.restore();
}

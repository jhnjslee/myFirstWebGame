import {settings} from './motion';
import {catClips} from '../cat';

export const directions=['north','northEast','right','southEast','south','southWest','left','northWest'] as const;
type Direction=typeof directions[number];
type Pose=Direction|'idle'|'sleep';
export const labels={
  moving:'이동 중', stopping:'이동 정지', resting:'방향별 대기', idle:'장시간 대기',
  sleeping:'잠자기', waking:'기상', facility:'시설 상호작용 대기'
};
type Action=keyof typeof labels;
export const preview={pose:'auto' as Pose|'auto',paused:false,step:0,status:''};
export const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
export const rowFor=(sector:number)=>Math.min(sector,8-sector);
const wrap=(n:number,count:number)=>(n%count+count)%count;
const angle=(dx:number,dz:number)=>Math.atan2(dx,-dz)*4/Math.PI;
export function catDirection(dx:number,dz:number):Direction {
  return directions[wrap(Math.round(angle(dx,dz)),8)];
}
export function sectorFor(dx:number,dz:number,current:number){
  const a=angle(dx,dz);
  // Retain the current sector for another 5 degrees at either boundary.
  return Math.abs(wrap(a-current+4,8)-4)<.61?current:wrap(Math.round(a),8);
}
// Two contact poses per cycle. Choose the closer one when braking.
const stance=[[3,12],[3,12],[3,12],[6,12],[4,13]];
const strideFactor=[1.05,1,.94,.98,1.04];
export function cycleLength(sector:number){
  return settings.stride*strideFactor[rowFor(sector)]*settings.scale;
}

export function createGait(start:number){
  let sector=0,shown=0,last=start,activity=start,stopped=start,waking=-Infinity;
  let action:Action='resting',phase=stance[0][0],turnAt=start,walking=false;
  let left=false,requested=false,age=0;
  function update(now:number,dx:number,dz:number,dy:number,active:boolean,stepped:boolean,face?:number[]){
    const dt=Math.max(0,now-last);
    last=now;
    const travel=Math.hypot(dx,dz);
    const before=phase;
    let progress=0;
    if(stepped||travel||face) walking=travel>1e-6;
    if(walking && travel){
      sector=sectorFor(dx,dz,sector);
      progress=18*Math.hypot(travel,dy)*settings.playback/cycleLength(sector);
      phase=wrap(phase+progress,18);
    }
    if(face) sector=directions.indexOf(catDirection(face[0],face[1]));
    if(sector!==0 && sector!==4) left=sector>4;
    if(walking||active||face||requested){
      activity=now;
      if(action==='sleeping') waking=now;
    }
    requested=false;
    if(walking) stopped=now;
    const quiet=now-activity;
    const next:Action=face?'facility':now-waking<140?'waking':walking?'moving':
      quiet>=settings.sleepSeconds*1000?'sleeping':quiet>=settings.idleSeconds*1000?'idle':
      now-stopped<155?'stopping':'resting';
    age=next===action?age+dt:0;
    action=next;
    // Turn through neighbouring views, retaining the same step phase.
    const target=action==='idle'?4:sector;
    const delta=wrap(target-shown+4,8)-4;
    if(delta===0) turnAt=now;
    else if(now-turnAt>=35){
      const steps=Math.max(1,Math.floor((now-turnAt)/35));
      shown=wrap(shown+Math.sign(delta)*Math.min(steps,Math.abs(delta)),8);
      turnAt=now;
    }
    if(!walking){
      const [a,b]=stance[rowFor(shown)].map(f=>wrap(f-phase+9,18)-9);
      const diff=Math.abs(a)<Math.abs(b)?a:b;
      phase=wrap(phase+Math.sign(diff)*Math.min(Math.abs(diff),dt*.042),18);
    }
    let pose:Pose=directions[shown],frame=Math.floor(phase+1e-6)%18;
    if(action==='sleeping'){
      pose='sleep';
      frame=Math.floor(age*catClips.sleep.fps/1000)%catClips.sleep.count;
    }else if(action==='idle' && shown===4){
      pose='idle';
      frame=Math.floor(age*catClips.idle.fps/1000)%catClips.idle.count;
      // Close eyes on the existing blink pose before curling up.
      if(settings.sleepSeconds*1000-quiet<175) frame=4;
    }
    // Cross a planted pose during real travel, never during the braking pose adjustment.
    const contact=progress>0 && stance[rowFor(shown)].some(f=>{
      const distance=wrap(f-before,18)||18;
      return distance<=progress;
    });
    return {action,pose,frame,left,shown,age,contact};
  }
  return {update,wake:()=>{requested=true}};
}

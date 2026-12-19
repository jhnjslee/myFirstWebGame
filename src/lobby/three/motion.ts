import {withinReach} from './interaction';
import {catSleepDelayMs} from '../cat';
import {distance,elevation,free,route,type Point,type Facility} from './navigation';
export {elevation} from './navigation';
import { deck as d, start } from './layout';

export const defaults = {
  speed: 4.6, acceleration: 38, braking: 52, scale: 1, foot: .34,
  stride: 2, idleSeconds: 3, breath: 1, playback: 1, pawOffset: 0, shadowSize: 1, shadowAlpha: .72, sleepSeconds: catSleepDelayMs/1000,
  distance: 7.28, height: 5.6, pitch: 20, fov: 43, follow: 6,
};
export const settings = {...defaults};
export const clamp = (n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function createMotion() {
  const p={...start,vx:0,vz:0,y:0,yaw:0};
  const focus={...start,y:0};
  let ahead=0, remainder=0;
  const dt=1/120;
  const path:Point[]=[];
  let target:Facility|undefined, ready:Facility|undefined;
  let foot=settings.foot;
  function cancel(){
    path.length=0;
    target=ready=undefined;
    p.vx=p.vz=0;
  }
  function arrive(){
    ready=target;
    if(ready) p.yaw=Math.atan2(p.x-ready.face[0],p.z-ready.face[1]);
    p.vx=p.vz=0;
  }
  function select(goal:Point,facility?:Facility,retained=false){
    cancel();
    target=facility;
    if(facility && withinReach(p,facility,foot,retained)){
      arrive();
      return true;
    }
    path.push(...route(p,goal,foot));
    if(!path.length) cancel();
    return !!path.length;
  }
  function follow(){
    const next=path[0], len=distance(p,next);
    const step=Math.min(len,settings.speed*dt);
    const dx=(next.x-p.x)/(len||1),dz=(next.z-p.z)/(len||1);
    const nx=p.x+dx*step,nz=p.z+dz*step;
    if(!free(nx,nz,foot)){cancel();return 0}
    p.x=nx;p.z=nz;
    p.vx=dx*settings.speed;p.vz=dz*settings.speed;
    if(len>0) p.yaw=Math.atan2(-dx,-dz);
    if(len<=step){
      path.shift();
      if(!path.length) arrive();
    }
    return dz;
  }
  function manual(x:number,z:number){
    const dx=x*settings.speed-p.vx,dz=z*settings.speed-p.vz;
    const factor=Math.min(1,(x||z ? settings.acceleration : settings.braking)*dt/Math.hypot(dx,dz));
    p.vx+=dx*factor;
    p.vz+=dz*factor;
    if(x||z) p.yaw=Math.atan2(-x,-z);
    const nx=p.x+p.vx*dt,nz=p.z+p.vz*dt;
    if(free(nx,nz,foot)){p.x=nx;p.z=nz;return}
    // Preserve tangential motion when a diagonal runs into a wall.
    if(free(nx,p.z,foot)) p.x=nx;
    else p.vx=0;
    if(free(p.x,nz,foot)) p.z=nz;
    else p.vz=0;
  }
  function update(seconds:number,x:number,z:number,holdView=false) {
    if(foot!==settings.foot){
      if(free(p.x,p.z,settings.foot)){foot=settings.foot;cancel()}
      else settings.foot=foot;
    }
    if((x||z) && (path.length||ready)) cancel();
    const length=Math.max(1,Math.hypot(x,z));
    x/=length;
    z/=length;
    const stepped=remainder+seconds+1e-10>=dt;
    for(remainder+=seconds;remainder+1e-10>=dt;remainder-=dt) {
      let lead=z;
      if(path.length) lead=follow();
      else manual(x,z);
      p.y=elevation(p.x,p.z);
      if(holdView)continue;
      // Retain forward framing at rest. Small taps produce only a small lead.
      if(lead>0) ahead=Math.min(4.7,ahead+dt*13*lead);
      if(lead<0) ahead=Math.max(0,ahead+dt*10*lead);
      const k=1-Math.exp(-settings.follow*dt);
      focus.x+=(clamp(p.x+p.vx*.22,-5.4,5.4)-focus.x)*k;
      focus.z+=(clamp(p.z+ahead,d.rear+1,d.front+2)-focus.z)*k;
      focus.y+=(p.y-focus.y)*k;
    }
    return stepped;
  }
  return {p,focus,path,select,get radius(){return foot},get target(){return target},get ready(){return ready},update,stop(){cancel();remainder=0}};
}

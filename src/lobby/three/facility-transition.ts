import * as T from 'three';
import {facilities,elevation} from './navigation';

type Cue={zoom:number;aim:number;enterMs:number;exitMs:number;dim:number};
const standard:Cue={zoom:.06,aim:.12,enterMs:300,exitMs:240,dim:.25};
export const facilityCues:Partial<Record<string,Partial<Cue>>>={helm:{zoom:.065}};

// Optical approach keeps the camera centre outside the geometry even on narrow decks.
export function createTransition(camera:T.PerspectiveCamera,
  paint:(dim:number,opacity:number,scale:number)=>void,
  reduced:()=>boolean,clock:()=>number=()=>performance.now()){
  const position=new T.Vector3(),rotation=new T.Quaternion(),aim=new T.Quaternion();
  const forward=new T.Vector3(),target=new T.Vector3();
  let zoom=1,fov=0,cue=standard,progress=0,from=0,start=0,duration=0;
  let complete:(()=>void)|undefined,returning=false,saved=false;
  function apply(t:number){
    progress=t;
    camera.position.copy(position);
    camera.quaternion.copy(rotation);
    if(t>0 && cue.aim>0)camera.quaternion.slerp(aim,t);
    camera.fov=fov;
    camera.zoom=zoom*(1+cue.zoom*t);
    camera.updateProjectionMatrix();
    const opacity=clamp01((t-.32)/(1-.32));
    paint(cue.dim*t,opacity,1-(1-opacity)*.03);
  }
  function tick(){
    if(!complete)return;
    const u=duration?clamp01((clock()-start)/duration):1;
    const t=1-(1-u)**3;
    apply(returning?from*(1-u*u*(3-2*u)):t);
    if(u===1){
      const done=complete;
      complete=undefined;
      if(returning)saved=false;
      done();
    }
  }
  function enter(id:string,done:()=>void){
    cue={...standard,...facilityCues[id]};
    if(reduced()){cue.zoom=0;cue.aim=0}
    position.copy(camera.position);
    rotation.copy(camera.quaternion);
    zoom=camera.zoom;fov=camera.fov;
    aim.copy(rotation);
    const site=facilities.find(f=>f.id===id);
    if(site){
      forward.set(0,0,-1).applyQuaternion(rotation);
      target.set(site.face[0],elevation(site.x,site.z)+1.3,site.face[1]).sub(position).normalize();
      const angle=forward.angleTo(target);
      if(cue.aim>0 && angle>0 && angle<Math.PI/2){
        const delta=new T.Quaternion().setFromUnitVectors(forward,target);
        aim.copy(rotation).slerp(delta.multiply(rotation),Math.min(cue.aim,.022/angle));
      }
    }
    saved=true;returning=false;start=clock();duration=reduced()?0:cue.enterMs;
    complete=done;tick();
  }
  function leave(done:()=>void){
    if(!saved){done();return}
    returning=true;from=progress;start=clock();
    duration=reduced()||!from?0:cue.exitMs;
    complete=done;tick();
  }
  function reset(){
    complete=undefined;
    if(saved)apply(0);
    saved=false;
  }
  return {enter,leave,tick,reset};
}
function clamp01(n:number){return T.MathUtils.clamp(n,0,1)}

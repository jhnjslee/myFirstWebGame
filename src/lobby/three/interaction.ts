import {clearLine,distance,elevation,facilities,type Facility,type Point} from './navigation';
import {deck} from './layout';
import type {createMotion} from './motion';

const level=(z:number)=>z<=deck.landing?'stern':z>=deck.forecastle?'bow':'main';
export function withinReach(p:Point,f:Facility,r:number,retained=false){
  return distance(p,f)<=(retained?1.38:1.15) && level(p.z)===level(f.z)
    && Math.abs(elevation(p.x,p.z)-elevation(f.x,f.z))<.31 && clearLine(p,f,r);
}

export function nearest(p:Point,r:number,prior?:Facility,sites=facilities){
  let result:Facility|undefined,best=Infinity;
  for(const f of sites){
    const score=distance(p,f)-(prior===f ? .18 : 0);
    if(score<best && withinReach(p,f,r,prior===f)){best=score;result=f}
  }
  return result;
}

export type Interaction={
  kind:'facility'|'npc';
  id:string;
  name:string;
  finish:()=>void;
};

// A selection lives in motion until cancelled or consumed. Proximity alone never emits.
export function interactions(motion:ReturnType<typeof createMotion>,notify:(event:Interaction)=>void){
  let nearby:Facility|undefined,lastX=NaN,lastZ=NaN,lastRadius=0;
  let consumed:Facility|undefined,serial=0;
  function refresh(){
    const {p,radius}=motion;
    if(p.x!==lastX||p.z!==lastZ||radius!==lastRadius){
      nearby=nearest(p,radius,nearby);
      lastX=p.x;lastZ=p.z;lastRadius=radius;
    }
    return nearby;
  }
  function select(f:Facility){
    if(motion.target===f)return false;
    consumed=undefined;
    return motion.select(f,f,refresh()===f);
  }
  function update(){
    refresh();
    const f=motion.ready;
    if(!f){consumed=undefined;return}
    if(consumed===f)return;
    consumed=f;
    const token=++serial;
    notify({kind:'facility',id:f.id,name:f.name,finish(){
      if(serial===token && consumed===f && motion.ready===f)motion.stop();
    }});
  }
  return {refresh,select,update};
}

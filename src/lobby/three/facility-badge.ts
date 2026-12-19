import * as T from 'three';
import {elevation,type Facility} from './navigation';

const heights:Record<string,number>={helm:2.3,chart:1.65,door:2.9,training:1.65,hatch:.7,lookout:2.2};
type Mode='near'|'selected'|'active'|'hover';
export function facilityBadge(camera:T.Camera){
  const button=document.querySelector<HTMLButtonElement>('#interact')!;
  const title=button.querySelector('strong')!,hint=button.querySelector('small')!;
  const panel=document.querySelector('aside')!;
  const stick=document.querySelector('#stick')!;
  const toggle=document.querySelector('#toggle')!;
  const touch=matchMedia('(any-pointer:coarse)');
  const point=new T.Vector3();
  let previous='',width=0,height=0;
  function flash(){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    button.animate([{filter:'brightness(1.55)'},{filter:'brightness(1)'}],{duration:360});
  }
  function show(f:Facility|undefined,mode:Mode){
    if(!f){button.hidden=true;previous='';return}
    const key=f.id+mode+touch.matches;
    if(previous!==key||button.hidden){
      button.hidden=false;
      button.dataset.mode=mode;
      button.dataset.id=f.id;
      button.tabIndex=mode==='near'?0:-1;
      title.textContent=f.id==='helm'?'항해실 들어가기':f.name;
      hint.textContent=mode==='active'?(f.id==='helm'?'선택됨':'미배정'):mode==='selected'?'이동 중':
        mode==='hover'?'선택':touch.matches?'터치':'E · Space';
      width=button.offsetWidth;height=button.offsetHeight;
      if(mode==='active'||mode==='selected')flash();
      previous=key;
    }
    const [x,z]=f.face;
    point.set(x,elevation(f.x,f.z)+(heights[f.id]??3.35),z).project(camera);
    const right=panel.hidden?innerWidth:panel.getBoundingClientRect().left;
    const clamp=(v:number,max:number)=>Math.max(6,Math.min(v,max-6));
    let left=clamp((1+point.x)*innerWidth/2-width/2,right-width);
    let top=clamp((1-point.y)*innerHeight/2-height,innerHeight-height);
    if(point.z>1||point.z< -1){left=clamp((right-width)/2,right-width);top=innerHeight-height-10}
    const control=toggle.getBoundingClientRect();
    if(left+width>control.left-6 && top<control.bottom+6)top=control.bottom+6;
    if(touch.matches){
      const pad=stick.getBoundingClientRect();
      if(left<pad.right+6 && top+height>pad.top-6)top=Math.max(6,pad.top-height-6);
    }
    button.style.transform='translate('+Math.round(left)+'px,'+Math.round(top)+'px)';
  }
  return {button,show};
}

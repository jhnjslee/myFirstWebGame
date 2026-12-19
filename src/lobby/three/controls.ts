import {finishPanel,finish} from './finish';
import {environment,oceanDefaults} from './environment';
import {lighting,lightDefaults} from './materials';
import {preview} from './player-cat';
import { defaults, settings } from './motion';

export const debug={collision:false,walk:false,path:false,sites:false,feet:false};
export function controls(advance:()=>void, stop:()=>void, canvas:HTMLCanvasElement, nav:ReturnType<typeof import('./navigation-view').navigationView>,wake:()=>void) {
  let locked=false;
  const keys=new Set<string>();
  const stick=document.querySelector<HTMLElement>('#stick')!;
  const knob=stick.firstElementChild as HTMLElement;
  const panel=document.querySelector<HTMLElement>('aside')!;
  const toggle=document.querySelector<HTMLButtonElement>('#toggle')!;
  const fields:[keyof typeof settings,string,number,number,number][]=[
    ['distance','거리 (m)',5,16,.01],
    ['height','높이 (m)',3,12,.1],['pitch','하향 각도 (°)',10,48,.5],
    ['fov','시야각 (°)',30,80,1],['follow','추적 속도',2,15,.5]
  ];
  const cat=document.createElement('details');
  cat.innerHTML='<summary>플레이어 · 고양이</summary>';
  const action=document.createElement('select');
  for(const [value,title] of Object.entries({
    auto:'실제 동작',idle:'기존 대기',sleep:'잠자기',
    north:'↑ 뒤',northEast:'↗ 오른쪽 뒤',right:'→ 오른쪽',southEast:'↘ 오른쪽 앞',
    south:'↓ 앞',southWest:'↙ 왼쪽 앞',left:'← 왼쪽',northWest:'↖ 왼쪽 뒤'
  })){
    action.add(new Option(title,value));
  }
  action.onchange=()=>{preview.pose=action.value as typeof preview.pose};
  cat.append('동작 미리보기 ',action);
  const status=document.createElement('p'),pause=document.createElement('button');
  const back=document.createElement('button'),next=document.createElement('button');
  function setPause(value:boolean){
    preview.paused=value;
    pause.textContent=value?'재생':'일시정지';
  }
  pause.onclick=()=>setPause(!preview.paused);
  setPause(false);
  back.textContent='◀ 이전 프레임';
  next.textContent='다음 프레임 ▶';
  back.onclick=()=>{setPause(true);preview.step--};
  next.onclick=()=>{setPause(true);preview.step++};
  cat.append(status,pause,back,next);
  const catFields:typeof fields=[
    ['scale','고양이 크기',.5,1.8,.05],['foot','고양이 충돌 반경 (m)',.2,.48,.01],
    ['speed','걷기 속도 (m/s)',1,9,.1],['stride','보폭 (한 주기 m)',.65,3.5,.05],
    ['idleSeconds','대기 전환 (초)',.5,15,.5],['breath','호흡 강도',0,2,.05],
    ['playback','이동 애니메이션 배속',.25,3,.05],
    ['pawOffset','발 위치 (m)',-.2,.2,.005],['shadowSize','그림자 크기',.5,2,.05],
    ['shadowAlpha','그림자 진하기',0,1,.01],['sleepSeconds','잠자기 진입 (초)',1,60,1]
  ];
  const sync=[...fields,...catFields].map(([key,title,min,max,step])=>{
    const label=document.createElement('label');
    const input=document.createElement('input');
    const output=document.createElement('output');
    Object.assign(input,{type:'range',min,max,step});
    label.append(title,output,input);
    (catFields.some(f=>f[0]===key)?cat:panel).append(label);
    const refresh=()=>{ input.value=output.value=String(settings[key]) };
    input.oninput=()=>{ settings[key]=input.valueAsNumber;advance();refresh() };
    refresh();
    return refresh;
  });
  (Object.keys(debug) as (keyof typeof debug)[]).forEach((key,i)=>{
    const label=document.createElement("label"),check=document.createElement("input");
    check.type="checkbox";
    check.onchange=()=>{debug[key]=check.checked};
    label.append(check,["충돌 영역","이동 가능 영역","자동 이동 경로","시설 접근 지점","캐릭터 충돌 범위"][i]);
    panel.append(label);
  });
  const graphics=document.createElement("details");
  graphics.innerHTML="<summary>그래픽 · 조명</summary>";
  panel.insertBefore(graphics,panel.children[1]);
  const sliders:[keyof typeof lighting,string,number,number,number][]=[
    ["sun","햇빛 밝기",0,7,.05],["azimuth","햇빛 방향 (°)",0,360,1],
    ["altitude","햇빛 높이 (°)",15,85,1],["ambient","주변광 밝기",0,4,.01],
    ["shadow","그림자 강도",0,1,.01],["exposure","화면 노출",.45,1.8,.01]
  ];
  const refreshLight=sliders.map(([k,title,min,max,step])=>{
    const label=document.createElement("label"),input=document.createElement("input"),out=document.createElement("output");
    Object.assign(input,{type:"range",min,max,step});
    label.append(title,out,input);
    graphics.append(label);
    const refresh=()=>{input.value=out.value=String(lighting[k])};
    input.oninput=()=>{lighting[k]=input.valueAsNumber;refresh()};
    refresh();
    return refresh;
  });
  const seaFields:[keyof typeof environment,string,number,number,number][]=[
    ['height','파도 높이 (m)',0,.35,.01],['speed','파도 속도',0,3,.05],
    ['glitter','수면 반짝임',0,2,.05],['clouds','구름 이동 속도',0,4,.05],
    ['mist','원경 안개 강도',0,2,.05]
  ];
  const oceanPanel=document.createElement('details');
  oceanPanel.innerHTML='<summary>그래픽 · 해양 환경</summary>';
  graphics.after(oceanPanel);
  const refreshOcean=seaFields.map(([key,title,min,max,step])=>{
    const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
    Object.assign(input,{type:'range',min,max,step});
    label.append(title,out,input);
    oceanPanel.append(label);
    const refresh=()=>{input.value=out.value=String(environment[key])};
    input.oninput=()=>{environment[key]=input.valueAsNumber;refresh()};
    refresh();
    return refresh;
  });
  const restoreOcean=()=>{Object.assign(environment,oceanDefaults);refreshOcean.forEach(fn=>fn())};
  const restore=()=>{Object.assign(lighting,lightDefaults);refreshLight.forEach(fn=>fn())};
  const reset=document.createElement('button'), copy=document.createElement('button');
  reset.textContent='기본값 복원';
  const resetFinish=finishPanel(panel,copyValues);
  const resetPreview=()=>{setPause(false);preview.step=0;action.value=preview.pose='auto'};
  const resetCat=document.createElement('button'), copyCat=document.createElement('button');
  resetCat.textContent='고양이 기본값 복원';
  copyCat.textContent='설정 복사';
  resetCat.onclick=()=>{
    for(const [key] of catFields) settings[key]=defaults[key];
    resetPreview();advance();sync.forEach(fn=>fn());
  };
  copyCat.onclick=()=>copyValues(copyCat,Object.fromEntries(catFields.map(([k])=>[k,settings[k]])));
  cat.append(resetCat,copyCat);
  panel.insertBefore(cat,panel.children[1]);
  reset.onclick=()=>{resetPreview();resetFinish();restoreOcean();restore();Object.assign(settings,defaults);advance();sync.forEach(fn=>fn())};
  copy.textContent='설정 복사';
  async function copyValues(copy:HTMLButtonElement,data:object){
    const value=JSON.stringify(data,null,2);
    try {
      await navigator.clipboard.writeText(value);
      copy.textContent='복사 완료';
      setTimeout(()=>copy.textContent='설정 복사',1200);
    } catch {window.prompt('설정값 복사',value)}
  };
  const resetLight=document.createElement("button"), copyLight=document.createElement("button");
  resetLight.textContent="조명 기본값 복원";
  resetLight.onclick=restore;
  copyLight.textContent="설정 복사";
  copyLight.onclick=()=>copyValues(copyLight,lighting);
  graphics.append(resetLight,copyLight);
  const resetOcean=document.createElement('button'),copyOcean=document.createElement('button');
  resetOcean.textContent='환경 기본값 복원';
  copyOcean.textContent='설정 복사';
  resetOcean.onclick=restoreOcean;
  copyOcean.onclick=()=>copyValues(copyOcean,environment);
  oceanPanel.append(resetOcean,copyOcean);
  copy.onclick=()=>copyValues(copy,{...settings,lighting,environment,finish});
  panel.append(reset,copy);
  const guide=document.querySelector<HTMLElement>('#guide')!;
  function dismissGuide(){guide.remove()}
  toggle.onclick=()=>{dismissGuide();panel.hidden=!panel.hidden;toggle.hidden=panel.hidden};
  let pointer=-1, tx=0,tz=0;
  function release() {
    pointer=-1;
    tx=tz=0;
    knob.style.transform='';
  }
  function drag(e:PointerEvent) {
    if(pointer!==e.pointerId) return;
    advance();
    const r=stick.getBoundingClientRect();
    const x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2;
    const len=Math.hypot(x,z), range=r.width*.32;
    if(len>=5 && guide.isConnected)dismissGuide();
    tx=len<5 ? 0 : x/Math.max(range,len);
    tz=len<5 ? 0 : z/Math.max(range,len);
    knob.style.transform='translate('+tx*range+'px,'+tz*range+'px)';
  }
  stick.onpointerdown=e=>{
    if(locked)return;
    if(pointer!==-1) return;
    press=undefined;tap=undefined;stop();
    pointer=e.pointerId;
    stick.setPointerCapture(pointer);
    drag(e);
  };
  stick.onpointermove=drag;
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
    if(pointer===e.pointerId){advance();release()}
  };
  function interact(){
    if(locked)return;
    if(pointer>=0)return;
    advance();
    if(nav.interact())keys.clear();
  }
  let press:PointerEvent|undefined;
  nav.button.onpointerdown=e=>{
    press=!locked && e.isPrimary && !e.button && pointer<0 && nav.button.dataset.mode==='near'?e:undefined;
  };
  nav.button.onpointercancel=()=>{press=undefined};
  nav.button.onpointerup=e=>{
    const start=press;
    press=undefined;
    if(start?.pointerId===e.pointerId && nav.button.dataset.mode==='near' &&
      Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<12)interact();
  };
  nav.button.onclick=e=>{
    nav.button.blur();
    if(e.detail===0 && nav.button.dataset.mode==='near')interact();
  };
  canvas.onpointermove=e=>{if(!locked)nav.track(e)};
  canvas.onpointerleave=()=>nav.track();
  const move=/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/;
  window.addEventListener('keydown',e=>{
    if(locked)return;
    if(e.code==='KeyP' && !e.repeat && !e.ctrlKey && !e.metaKey) toggle.click();
    if(!panel.hidden && panel.contains(e.target as Node)) return;
    if((e.code==='KeyE'||e.code==='Space')&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
      if(e.target===toggle && e.code==='Space' && !panel.hidden)return;
      e.preventDefault();
      if(!e.repeat) interact();
      return;
    }
    if(!move.test(e.code)||e.ctrlKey||e.metaKey) return;
    e.preventDefault();
    if(!e.repeat){dismissGuide();advance();keys.add(e.code);advance()}
  });
  window.addEventListener('keyup',e=>{
    if(keys.has(e.code)){advance();keys.delete(e.code)}
  });
  let tap:PointerEvent|undefined;
  canvas.style.touchAction="none";
  canvas.onpointerdown=e=>{
    tap=!locked && e.isPrimary && !e.button && pointer<0 && !keys.size ? e : undefined;
    if(tap){dismissGuide();canvas.setPointerCapture(e.pointerId)}
  };
  canvas.onpointercancel=()=>{tap=undefined};
  canvas.onpointerup=e=>{
    if(tap?.pointerId!==e.pointerId) return;
    const a=tap;tap=undefined;
    if(pointer>=0 || keys.size || Math.hypot(a.clientX-e.clientX,a.clientY-e.clientY)>10) return;
    if(panel.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    advance();wake();nav.pick(e.clientX,e.clientY);
  };
  function resetInput(){
    if(pointer>=0 && stick.hasPointerCapture(pointer))stick.releasePointerCapture(pointer);
    if(tap && canvas.hasPointerCapture(tap.pointerId))canvas.releasePointerCapture(tap.pointerId);
    press=undefined;nav.track();tap=undefined;keys.clear();release();
  }
  function clear(){resetInput();if(!locked)stop()}
  window.addEventListener('blur',clear);
  // A held touch no longer maps to the same deck point after rotation.
  matchMedia('(orientation: portrait)').addEventListener('change',()=>{
    if(pointer>=0 || press || tap) resetInput();
  });
  for(const event of ['visibilitychange','freeze','resume']) document.addEventListener(event,clear);
  window.addEventListener('pagehide',clear);
  const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b));
  return {
    setLocked(value:boolean){
      locked=value;
      resetInput();
      for(const element of [canvas,stick,panel,toggle,nav.button])element.inert=value;
    },
    read:()=>[tx+held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),
              tz+held('KeyS','ArrowDown')-held('KeyW','ArrowUp')],
    showStatus(){
      if(!panel.hidden && cat.open && status.textContent!==preview.status) status.textContent=preview.status;
    }
  };
}

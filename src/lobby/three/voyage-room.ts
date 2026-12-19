import type {FacilitySession} from './facility-menus';

// Keep the survival app's DOM, global keys and styles separate from the live deck.
export function openVoyageRoom({signal,close}:FacilitySession){
  return new Promise<void>((resolve,reject)=>{
    const frame=document.createElement('iframe');
    frame.id='deck-voyage';
    frame.title='항해실';
    frame.inert=true;
    frame.src='/?fromDeck=1';
    const fail=()=>reject(new Error('항해실을 열 수 없습니다.'));
    frame.addEventListener('voyage:ready',()=>resolve(),{once:true,signal});
    frame.addEventListener('voyage:back',close,{once:true,signal});
    frame.addEventListener('error',fail,{once:true,signal});
    frame.addEventListener('load',()=>{
      if(frame.contentDocument?.body?.dataset.page!=='lobby')fail();
    },{once:true,signal});
    signal.addEventListener('abort',()=>{frame.remove();reject(signal.reason)},{once:true});
    document.body.append(frame);
  });
}

import type {Interaction} from './interaction';

export type FacilitySession={
  id:string;
  name:string;
  close:()=>void;
  signal:AbortSignal;
};
type OpenMenu=(session:FacilitySession)=>void|Promise<void>;

type Phase='lobby'|'entering'|'menu'|'returning';
type Transition={
  enter:(id:string,done:()=>void)=>void;
  leave:(done:()=>void)=>void;
  reset:()=>void;
};

// The host owns the menu DOM. Use the session signal for listeners and teardown.
export function createFacilityMenus(host:EventTarget,lock:(value:boolean)=>void,
  report:(error:unknown)=>void=console.error,transition?:Transition,prepareMs=6000){
  let phase:Phase='lobby';
  let release:(()=>void)|undefined;
  const handlers=new Map<string,OpenMenu>();
  let active:FacilitySession|undefined,disposed=false;
  function register(id:string,open:OpenMenu){
    if(disposed||!id||handlers.has(id))throw new Error('시설 등록 불가: '+id);
    handlers.set(id,open);
    let registered=true;
    return ()=>{
      if(!registered)return;
      registered=false;
      handlers.delete(id);
      if(active?.id===id)active.close();
    };
  }
  function receive(event:Event){
    const detail=(event as CustomEvent<Interaction>).detail;
    if(disposed||event.defaultPrevented||detail?.kind!=='facility'||typeof detail.finish!=='function')return;
    if(active){event.preventDefault();return}
    const open=handlers.get(detail.id);
    if(!open)return; // Keep the 9-4 temporary interaction for unassigned facilities.
    event.preventDefault();
    const lifetime=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    let prepared=false;
    const session:FacilitySession={
      id:detail.id,name:detail.name,signal:lifetime.signal,
      close(){
        if(active!==session||phase==='returning')return;
        phase='returning';
        clearTimeout(timer);
        if(!prepared)lifetime.abort();
        if(transition && prepared && !disposed){
          try{transition.leave(finish)}catch(error){finish();report(error)}
        }else finish();
      }
    };
    function finish(){
      if(active!==session)return;
      phase='returning';
      clearTimeout(timer);
      try{
        lifetime.abort();
        transition?.reset();
        detail.finish();
      }finally{
        active=undefined;
        release=undefined;
        phase='lobby';
        lock(false);
      }
    }
    function fail(error:unknown){
      if(active!==session||phase!=='entering')return;
      finish();
      report(error);
    }
    function ready(){
      if(active!==session||phase!=='entering')return;
      clearTimeout(timer);
      prepared=true;
      const shown=()=>{
        if(active===session && phase==='entering')phase='menu';
      };
      try{
        if(transition)transition.enter(session.id,shown);
        else shown();
      }catch(error){fail(error)}
    }
    active=session;
    release=finish;
    phase='entering';
    try{
      lock(true);
      if(active!==session)return;
      const result=open(session);
      if(result){
        if(active===session)timer=setTimeout(()=>fail(new Error('시설 메뉴 준비 시간 초과')),prepareMs);
        void result.then(ready,fail);
      }else ready();
    }catch(error){fail(error)}
  }
  host.addEventListener('lobby:interact',receive);
  return {
    register,
    get phase(){return phase},
    get current(){return active?.id},
    close(){active?.close()},
    dispose(){
      disposed=true;
      host.removeEventListener('lobby:interact',receive);
      handlers.clear();
      release?.();
    }
  };
}

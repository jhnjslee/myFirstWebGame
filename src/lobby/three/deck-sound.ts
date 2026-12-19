import {enableSound} from '../../game/sound';
import {profileKey,readProfile} from '../../game/profile';
import {deckVoices} from '../../dungeon-sound';

// One continuous noise source. The filters keep their history across the loop.
// Equal-power overlap blends the tail into the samples preceding the loop start.
function seaNoise(ctx:AudioContext){
  const n=ctx.sampleRate*5, blend=Math.floor(ctx.sampleRate*.25);
  const buffer=ctx.createBuffer(1,n,ctx.sampleRate);
  const data=buffer.getChannelData(0);
  const noise=()=>Math.random()*2-1;
  for(let i=0;i<n;i++)data[i]=noise();
  for(let i=0;i<blend;i++){
    const a=i/blend*Math.PI/2;
    data[n-blend+i]=data[n-blend+i]*Math.cos(a)+data[i]*Math.sin(a);
  }
  const source=ctx.createBufferSource();
  source.buffer=buffer;
  source.loop=true;
  source.loopStart=blend/ctx.sampleRate;
  return source;
}

function mixer(ctx:AudioContext){
  const master=ctx.createGain();
  master.gain.value=0;
  master.connect(ctx.destination);
  const noise=seaNoise(ctx);
  function layer(type:BiquadFilterType,hz:number){
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    filter.type=type;
    filter.frequency.value=hz;
    gain.gain.value=0;
    noise.connect(filter).connect(gain).connect(master);
    return gain.gain;
  }
  const water=layer('lowpass',deckVoices.water[1]);
  const breeze=layer('bandpass',deckVoices.wind[1]);
  const paw=layer('bandpass',deckVoices.land[1]);
  noise.start();
  let lastStep=-1,lastTap=-1;
  function envelope(param:AudioParam,volume:number,length:number){
    const t=ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(0,t);
    param.linearRampToValueAtTime(volume,t+.009);
    param.exponentialRampToValueAtTime(.00001,t+length);
    param.setValueAtTime(0,t+length+.001);
  }
  return {
    ctx,
    volume(value:number,immediate:boolean){
      const t=ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      if(immediate)master.gain.setValueAtTime(0,t);
      else if(value)master.gain.setTargetAtTime(value,t,.12);
      else {
        master.gain.setTargetAtTime(0,t,.035);
        master.gain.setValueAtTime(0,t+.2);
      }
      if(!value)paw.cancelScheduledValues(t).setValueAtTime(0,t);
    },
    weather(wave:number,wind:number){
      water.setTargetAtTime(.065+.032*Math.sin(wave*1.12)+.012*Math.sin(wave*2.31),ctx.currentTime,.12);
      breeze.setTargetAtTime(.012+.006*Math.sin(wind*1.32),ctx.currentTime,.15);
    },
    step(){
      if(ctx.currentTime-lastStep<.085)return;
      lastStep=ctx.currentTime;
      envelope(paw,deckVoices.land[4]*1.8,.078);
    },
    helm(){
      const t=ctx.currentTime;
      if(t-lastTap<.32)return;
      lastTap=t;
      const [,hz,length,,level]=deckVoices.tap;
      const tone=ctx.createOscillator(),gain=ctx.createGain();
      tone.type='triangle';
      tone.frequency.setValueAtTime(hz,t);
      tone.frequency.exponentialRampToValueAtTime(hz*.6,t+length);
      envelope(gain.gain,level*.6,length);
      tone.connect(gain).connect(master);
      tone.start(t);
      tone.stop(t+length+.002);
    },
    dispose(){noise.stop();master.disconnect()}
  };
}

export function deckSound(){
  let graph:ReturnType<typeof mixer>|undefined;
  let unlocked=false,menu=false,hidden=document.hidden,level=0,nextWeather=0;
  const listeners=new AbortController();
  const options={signal:listeners.signal,capture:true};
  function sync(){
    const {sound,bgmVolume}=readProfile().settings;
    level=unlocked && sound && !menu && !hidden ? bgmVolume/100 : 0;
    if(level && graph?.ctx.state!=='running'){
      const ctx=enableSound();
      if(ctx && !graph)graph=mixer(ctx);
    }
    graph?.volume(level,hidden||!sound||!bgmVolume);
  }
  function unlock(e:Event){
    if(e instanceof KeyboardEvent && e.repeat)return;
    unlocked=true;
    if(!menu && (!level || graph?.ctx.state!=='running'))sync();
  }
  function hide(){hidden=true;sync()}
  function restore(){hidden=document.hidden;sync()}
  for(const name of ['pointerdown','pointerup','keydown','touchend'])window.addEventListener(name,unlock,options);
  window.addEventListener('storage',e=>{if(!e.key||e.key===profileKey)sync()},options);
  window.addEventListener('pagehide',hide,options);
  window.addEventListener('pageshow',restore,options);
  document.addEventListener('visibilitychange',restore,options);
  document.addEventListener('freeze',hide,options);
  document.addEventListener('resume',restore,options);
  return {
    menu(open:boolean){menu=open;sync()},
    helm(){if(level)graph?.helm()},
    update(contact:boolean,wave:number,wind:number){
      if(!level||!graph||graph.ctx.state!=='running')return;
      if(contact)graph.step();
      if(graph.ctx.currentTime>=nextWeather){
        nextWeather=graph.ctx.currentTime+.08;
        graph.weather(wave,wind);
      }
    },
    dispose(){listeners.abort();graph?.dispose()}
  };
}

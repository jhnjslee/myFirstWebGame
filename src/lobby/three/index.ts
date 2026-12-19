import {createFacilityMenus} from './facility-menus';
import {openVoyageRoom} from './voyage-room';
import {createTransition} from './facility-transition';
import {createPlayerCat,loadCatSheets} from './player-cat';
import {createFinish} from './finish';
import {fitShip,wind} from './fittings';
import {deckSound} from './deck-sound';
import {loadIslands,makeEnvironment} from './environment';
import {contacts} from './contacts';
import {prepareTimber,setupLighting} from './materials';
import {navigationView} from './navigation-view';
import {createSightline} from './sightline';
import {createMotion, settings} from './motion';
import {controls} from './controls';
import * as T from 'three';
import { buildDeck } from './deck';

const views = {
  play: settings,
  cabin: { fov: 41, eye: [0,4.08,-1.45], target: [0,3.75,-8.6] },
  entrance: { fov: 54, eye: [.58,3.6,-4.34], target: [0,3.68,-8.82] },
  stairs: { fov: 48, eye: [2.64,2.54,-.8], target: [5,1.52,-5.72] },
  helm: { fov: 42, eye: [.85,1.99,2.72], target: [0,1.14,-.8] },
  armory: { fov: 51, eye: [.27,1.87,10.31], target: [-5,1.58,9.65] },
  market: { fov: 51, eye: [-.18,1.8,9.06], target: [5,1.53,9.65] },
  quarters: { fov: 52, eye: [.27,1.88,15.15], target: [-5,1.55,14.4] },
  left: { fov: 49, eye: [-7,4.1,6], target: [-24,0,-24] },
  right: { fov: 49, eye: [7,4.1,7], target: [22,0,-26] },
  water: { fov: 56, eye: [11,.32,8], target: [10,-1.25,-3] },
  sails: { fov: 47, eye: [5.1,9.3,26], target: [0,8,12.7] },
  chart: { fov: 44, eye: [-3.31,3.29,4.76], target: [-4.6,1.14,2.4] },
  cargo: { fov: 46, eye: [3.32,2.31,6.16], target: [5.46,.79,2.04] },
  close: { fov: 39, eye: [1.9,1.65,4.2], target: [1.05,0,1.7] },
  overview: { fov: 46, eye: [24,32,12], target: [0,0,6] },
  training: { fov: 52, eye: [1.85,2.84,15.45], target: [5.31,.82,14.2] },
  hatch: { fov: 54, eye: [3.05,2.7,19.8], target: [3.5,.20,17.8] },
  lookout: { fov: 47, eye: [2.56,3.6,21.35], target: [0,2.64,23.1] },
  facilities: { fov: 58, eye: [1.4,12,4.7], target: [0,0,11.6] },
  bow: { fov: 55, eye: [1.6,5.4,13.8], target: [0,1,21] },
  stern: { fov: 49, eye: [2.6,5.5,23], target: [0,1,0] },
  side: { fov: 36, eye: [39,9,18], target: [0,3,6] },
};
const name = new URLSearchParams(location.search).get('view') ?? 'play';
const view = Object.hasOwn(views, name) ? views[name as keyof typeof views] : views.play;
const scene = new T.Scene();
scene.background = new T.Color(0xa1e0ff);
scene.fog = new T.FogExp2(0xc6ebff, .012);
const camera = new T.PerspectiveCamera(view.fov, 1, .05, 250);
if ('eye' in view) {
  camera.position.fromArray(view.eye);
  camera.lookAt(new T.Vector3().fromArray(view.target));
}
// Fetch independent art together, keeping scene insertion and picking order intact.
const art=Promise.all([loadCatSheets(),loadIslands(),prepareTimber()]);
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
document.body.append(renderer.domElement);
const light=setupLighting(scene,renderer);
const [sheets,islands]=await art;
buildDeck(scene);
const paws=new T.Vector3();
const cat=createPlayerCat(scene,sheets);
const rig=fitShip(scene);
rig(camera,0);
const sightline=createSightline(scene);
const motion=createMotion();
const position=document.querySelector<HTMLElement>('#position')!;
let last=performance.now(),stepped=false,holdView=false;
function advance(){
  const now=performance.now();
  if(menuOpen){last=now;return false}
  const [x,z]=input.read();
  if(x||z||motion.path.length)holdView=false;
  stepped=motion.update(Math.min((now-last)/1000,.5),x,z,holdView)||stepped;
  last=now;
  return !!(x||z);
}
let menuOpen=false,temporary:number|undefined;
function clearTemporary(){
  window.clearTimeout(temporary);
  temporary=undefined;
}
const sound=deckSound();
const nav=navigationView(scene,camera,motion,event=>{
  clearTemporary();
  const signal=new CustomEvent('lobby:interact',{detail:event,cancelable:true});
  if(window.dispatchEvent(signal)) temporary=window.setTimeout(event.finish,2400);
},sound.helm);
const input=controls(advance,()=>{motion.stop();last=performance.now()},renderer.domElement,nav,cat.wake);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const transition=createTransition(camera,(dim,opacity,scale)=>{
  const style=document.body.style;
  style.setProperty('--menu-dim',String(dim));
  style.setProperty('--menu-opacity',String(opacity));
  style.setProperty('--menu-scale',String(scale));
},()=>reduced.matches);
export const facilityMenus=createFacilityMenus(window,locked=>{
  clearTemporary();
  menuOpen=locked;
  sound.menu(locked);
  document.body.classList.toggle('facility-open',locked);
  if(locked)nav.suspend();
  holdView=!locked;
  // A selected facility has already stopped the path. Keep its facing while open.
  if(!locked||!motion.ready)motion.stop();
  input.setLocked(locked);
  last=performance.now();
  stepped=false;
  if(!locked)cat.wake();
},console.error,transition);
function cancelEntry(e:KeyboardEvent){
  if(e.key==='Escape' && facilityMenus.phase==='entering'){
    e.preventDefault();
    facilityMenus.close();
  }
}
window.addEventListener('keydown',cancelEntry,true);
facilityMenus.register('helm',openVoyageRoom);
function disposeMenus(){
  clearTemporary();
  window.removeEventListener('keydown',cancelEntry,true);
  facilityMenus.dispose();
  sound.dispose();
}
const feet=contacts(scene);
const weather=makeEnvironment(scene,camera,islands);
const post=createFinish(renderer,scene,camera);
const fixedTarget="target" in view?new T.Vector3().fromArray(view.target):null;
function resize(){
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  // Leave CSS in charge of layout so the old landscape width cannot zoom out portrait.
  renderer.setSize(innerWidth,innerHeight,false);
}
window.addEventListener('resize',resize);
resize();
let sleeping=false;
function frame(){
  const active=advance();
  if(!menuOpen){
    if(!('eye' in view)){
      camera.position.set(motion.focus.x,motion.focus.y+settings.height+.28*(settings.scale-1),motion.focus.z+settings.distance);
      camera.rotation.x=-T.MathUtils.degToRad(settings.pitch);
      if(camera.fov!==settings.fov){
        camera.fov=settings.fov;
        camera.updateProjectionMatrix();
      }
    }
    nav.resolve();
  }
  transition.tick();
  if(menuOpen){
    const room=document.querySelector<HTMLIFrameElement>('#deck-voyage');
    if(room && facilityMenus.phase==='menu'){
      if(room.inert){room.inert=false;room.contentWindow?.focus()}
      // The opaque game covers the deck. Keep its scene alive without a second GPU pass.
      animation=requestAnimationFrame(frame);
      return;
    }
    if(room)room.inert=true;
  }
  if(temporary!==undefined && !motion.ready)clearTemporary();
  const {p}=motion;
  paws.set(p.x,p.y,p.z);
  const tread=feet(paws,settings.scale,sleeping);
  const actor=cat.update(paws,tread,motion.ready,active||motion.path.length>0,stepped);
  input.showStatus();
  sleeping=actor.sleep;
  stepped=false;
  if(!('eye' in view))sightline(camera.position,paws.setY(tread+settings.pawOffset),actor.height);
  position.textContent=[p.x,p.y,p.z].map(v=>v.toFixed(2)).join(' / ');
  if(!menuOpen)nav.update();
  else nav.button.hidden=true;
  light();
  const waveTime=weather(),seconds=performance.now()/1000;
  rig(camera,seconds);
  sound.update(actor.contact,waveTime,seconds*wind.speed);
  post.render(fixedTarget??actor.focus);
  animation=requestAnimationFrame(frame);
}
let animation=0;
window.addEventListener('pagehide',e=>{
  cancelAnimationFrame(animation);
  if(!e.persisted){disposeMenus();cat.dispose();post.dispose()}
});
window.addEventListener('pageshow',e=>{if(e.persisted)frame()});
if(import.meta.hot)import.meta.hot.dispose(()=>{
  cancelAnimationFrame(animation);
  disposeMenus();
  post.dispose();
  cat.dispose();
  renderer.dispose();
});
frame();

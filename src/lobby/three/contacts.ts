import * as T from 'three';
import {settings} from "./motion";
import {deck,sites} from './layout';
import {crates,barrels} from './navigation';

// Soft contact darkening supplements the directional shadow at deck level.
export function contacts(scene:T.Scene){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d')!;
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#ffffffd8');
  gradient.addColorStop(.43,'#ffffff9c');
  gradient.addColorStop(1,'#ffffff00');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),color:0x291629,transparent:true,depthWrite:false,opacity:.75});
  const plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
  const spots:T.Matrix4[]=[];
  function shade(x:number,z:number,w:number,d:number,y=0){
    spots.push(new T.Matrix4().makeScale(w,1,d).setPosition(x,y+.009,z));
  }
  for(const [x,,z] of crates) shade(x,z,2.45,2.38);
  for(const [x,z] of barrels) shade(x,z,1.93,1.93);
  for(const [x,,z] of [sites.main,sites.fore]) shade(x,z,2,2);
  for(const [x,,z] of [sites.armory,sites.quarters,sites.market]){
    for(let i=-1;i<=1;i++) shade(x,z+i*1.72,5.9,3.6);
  }
  shade(0,-.85,2.6,1.85);
  shade(0,-.85,1.89,1.24);
  shade(-5.48,2.06,.83,.7,1.095);
  for(const x of [-5.594,-3.606])for(const z of [1.795,3.105])shade(x,z,.64,.56);
  for(const s of [-1,1]){
    for(let j=0;j<deck.steps;j++){
      const step=deck.run/deck.steps;
      shade(s*deck.stairX,deck.landing+deck.run-(j+.87)*step,3.35,.267,(j+1)*deck.rise/deck.steps);
    }
    for(const x of [3.7,6.3])shade(s*x,-4,.76,.81);
  }
  for(let j=0;j<8;j++)shade(0,deck.forecastle-2.8+(j+.87)*.35,3.68,.27,(j+1)*deck.bowHeight/8);
  shade(-4.6,2.45,4.1,3.25);
  for(const s of [-1,1]){
    shade(s*5,-4.1,4.7,1.45);
    for(let z=-6;z<15;z++) shade(s*7.26,z,1.16,1.7);
    for(let z=-12;z<-7;z++) shade(s*7.26,z,1.16,1.7,deck.rise);
  }
  for(let x=-3;x<=3;x++){
    shade(x,-6.93,2.1,1.85);
    shade(x,-8.95,2.5,1.75,deck.rise);
  }
  const stamps=new T.InstancedMesh(plane,mat,spots.length);
  spots.forEach((m,i)=>stamps.setMatrixAt(i,m));
  const shadow=mat.clone();
  const foot=new T.Mesh(plane,shadow);
  const heel=new T.Mesh(plane,shadow);
  scene.add(stamps,foot,heel);
  return (p:T.Vector3,scale:number,sleep=false)=>{
    shadow.opacity=settings.shadowAlpha;
    scale*=settings.shadowSize;
    foot.position.copy(p);
    // Place the shadow on the actual tread while the actor follows the smooth ramp.
    if(p.z>-7 && p.z< -4 && Math.abs(Math.abs(p.x)-5)<1.3)
      foot.position.y=Math.ceil(p.y*deck.steps/deck.rise)*deck.rise/deck.steps;
    if(p.z>18.2 && p.z<21 && Math.abs(p.x)<1.5)
      foot.position.y=Math.ceil(p.y*8/deck.bowHeight)*deck.bowHeight/8;
    foot.position.y+=.012;
    foot.scale.set((sleep?1.85:1.58)*scale,1,(sleep?1.08:.9)*scale);
    heel.position.copy(foot.position);
    heel.scale.set((sleep?1.42:.88)*scale,1,(sleep ? .69 : .44)*scale);
    return foot.position.y;
  };
}

import {material,boardUV,timberCut,type Finish} from './materials';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { extendShip } from './ship';
import * as T from 'three';

// World units in metres. Bow points along +Z, Y is elevation.
import { deck } from './layout';

export function buildDeck(scene: T.Scene) {
  const { width, taper: front, rear, landing, rise, run, steps, stairX, stairWidth } = deck;
  const oak = 0x914728, dark = 0x512738, trim = 0x673122, gold = 0xefaa43, red = 0xa11232;
  const cube = new T.BoxGeometry();
  const round = new T.CylinderGeometry(.5,.5,1,16);
  const ball = new T.SphereGeometry(.5,12,8);
  type Batch=Map<T.BufferGeometry, { matrix:T.Matrix4, color:T.Color }[]>;
  const groups=new Map<string,Batch>();
  const wood=new Set<T.BufferGeometry>();
  let tag="floor";
  function part(x:number,y:number,z:number,w:number,h:number,d:number,c:number,
                rz=0,rx=0,geo:T.BufferGeometry=cube) {
    if((c===oak || c===trim || c===0xb56531)){
      const cut=geo===round && w>=.9 ? "staves" : h>=1.5 && w>2 ? "wall" :
        w>=.9 && h>=.8 ? "case" : h>Math.max(w,d) ? "post" : "trim";
      geo=timberCut(geo,cut);
      wood.add(geo);
    }
    const matrix = new T.Matrix4().compose(new T.Vector3(x,y,z),
      new T.Quaternion().setFromEuler(new T.Euler(rx,0,rz)), new T.Vector3(w,h,d));
    if(!groups.has(tag)) groups.set(tag,new Map());
    const batches=groups.get(tag)!;
    if (!batches.has(geo)) batches.set(geo, []);
    batches.get(geo)!.push({matrix,color:new T.Color(c)});
  }
  function pole(x:number,y:number,z:number,r:number,h:number,c:number) {
    part(x,y+h/2,z,r,h,r,c,0,0,round);
  }
  function post(x:number,y:number,z:number) {
    part(x,y+.52,z,.19,1.04,.19,trim);
    part(x,y+.96,z,.24,.09,.24,gold);
    part(x,y+1.09,z,.19,.19,.19,gold,0,0,ball);
  }
  // Hull and staggered plank seams
  part(0,-1.22,(front+rear)/2,width,2.3,front-rear,trim);
  part(0,rise/2-.05,(landing+rear)/2,width,rise,landing-rear,oak);
  part(0,-.054,(front+landing)/2,width,.08,front-landing,trim);
  part(0,rise-.054,(rear+landing)/2,width,.08,landing-rear,trim);
  const boards:T.BufferGeometry[]=[];
  function plank(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    const geo=new T.BoxGeometry(w,h,d);
    const seed=Math.sin(x*17.9+z*43.7+y*12.2)*4375.13;
    const tone=seed-Math.floor(seed);
    boardUV(geo,Math.floor(tone*16),Math.max(w,d),d>w);
    geo.translate(x,y+tone*.004,z);
    const tint=new T.Color(color).multiplyScalar(1.08+tone*.19);
    const colors=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
    geo.setAttribute("color",colors);
    boards.push(geo);
  }
  const woods = [0xd78c53,0xc97e47,0xdf995f,0xd48b58,0xc77a48];
  function floor(a:number,b:number,y:number) {
    const n = Math.round(width/.32);
    for(let i=0;i<n;i++) {
      for(let z=a;z<b;) {
        const end = Math.min(b,z+(z===a ? 1+i%4 : 4));
        plank(width*((i+.5)/n-.5),y-.05,(z+end)/2,width/n-.013,.1,end-z-.021,woods[(i*7+Math.floor(z)+20)%5]);
        z=end;
      }
    }
  }
  floor(landing,front,0);
  floor(rear,landing,rise);
  part(0,rise-.15,landing,width,.24,.2,trim);
  for(const s of [-1,1]) {
    tag="floor";
    const x = s*stairX;
    for(let i=0;i<steps;i++) {
      const h=rise*(i+1)/steps, z=landing+run*(1-(i+.5)/steps);
      part(x,h/2,z,stairWidth,h,run/steps,oak);
      plank(x,h-.04,z,stairWidth+.06,.08,run/steps+.05,0xe4a15f);
    }
    for(const edge of [x-stairWidth/2,x+stairWidth/2]) {
      tag="rail"+edge;
      for(let i=0;i<=3;i++){
        if(i===3 && Math.abs(edge)<stairX)tag="rail-front"+s;
        post(edge,rise*i/3,landing+run*(1-i/3));
      }
      tag="rail"+edge;
      part(edge,rise/2+.88,landing+run/2,.15,.15,Math.hypot(run,rise),trim,0,Math.atan2(rise,run));
    }
    for(const [a,b,y] of [[rear,landing,rise],[landing,front,0]]) {
      tag="rail"+s+"-"+a;
      const side=s*(width/2-.12);
      for(let z=a;z<=b;z++) post(side,y,z);
      for(const h of [.23,.86]) part(side,y+h,(a+b)/2,.18,.16,b-a,oak);
    }
    tag="rail-front"+s;
    for(let i=1;i<=3;i++) post(s*i,rise,landing);
    part(s*2.35,rise+.86,landing,2.7,.15,.17,trim);
    tag="rail-outer"+s;
    part(s*6.85,rise+.86,landing,1.08,.15,.17,trim);
    part(s*2.4,.8,landing,.21,1.6,.26,trim);
  }
  for(const [name,batch] of groups) for(const [geometry,items] of batch) {
    const batches=new Map<Finish,typeof items>();
    for(const item of items){
      const c=item.color.getHex();
      const kind:Finish=c===gold ? 'brass' :
        c===0x423a42 ? 'iron' : c===red ? 'cloth' : wood.has(geometry) ? 'walnut' : 'plain';
      if(!batches.has(kind)) batches.set(kind,[]);
      batches.get(kind)!.push(item);
    }
    for(const [kind,list] of batches){
      const mesh=new T.InstancedMesh(geometry,material(kind),list.length);
      list.forEach(({matrix,color},i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,kind==="walnut" ? color.clone().multiplyScalar(1.26) : color);
      });
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.name=name;
      scene.add(mesh);
    }
  }
  const floorMesh=new T.Mesh(mergeGeometries(boards),material('oak',0xffffff,true));
  floorMesh.name='floor';
  floorMesh.receiveShadow=true;
  scene.add(floorMesh);
  extendShip(scene, deck);

}

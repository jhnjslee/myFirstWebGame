import {architecture} from './architecture';
import {material,boardUV,timberCut} from './materials';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from 'three';

type Point = [number, number, number];
import { sites, radius } from './layout';

const oak=0x944a2c, dark=0x542939, brass=0xe6a342, rope=0xdda964, iron=0x34364a;
const box=new T.BoxGeometry(), cylinder=new T.CylinderGeometry(.5,.5,1,16);


export function extendShip(scene:T.Scene, dimensions:{
  width:number; rear:number; taper:number; front:number; forecastle:number; bowHeight:number
}) {
  const {width,rear,taper,front,forecastle,bowHeight}=dimensions;
  const half=width/2;
  const group=(name:string,position:Point=[0,0,0])=>{
    const g=new T.Group();
    g.name=name;
    g.position.set(...position);
    scene.add(g);
    return g;
  };
  function shape(g:T.Group, pos:Point, size:Point, color:number, geo:T.BufferGeometry=box) {
    const wood=color===oak && geo===box;
    if(wood) geo=timberCut(geo,size[1]>1 && size[0]>2 ? "wall" : size[1]>size[0] ? "post" : "trim");
    const kind=wood ? "walnut" : color===brass ? "brass" : color===iron ? "iron" :
      [0xa11532,0xa12239].includes(color) ? "cloth" : "plain";
    const m=new T.Mesh(geo,material(kind,color));
    m.position.set(...pos);
    m.scale.set(...size);
    m.castShadow=m.receiveShadow=true;
    g.add(m);
    return m;
  }
  function beam(g:T.Group,a:Point,b:Point,r:number,color:number) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const mid=start.clone().lerp(end,.5);
    const m=shape(g,[mid.x,mid.y,mid.z],[r,start.distanceTo(end),r],color,cylinder);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
  }

  // A single profile drives the planking, bulwarks and raised forecastle.
  const hull=group('hull');

  function slab(g:T.Group,a:number,b:number,y:number,depth:number,color:number) {
    const path=new T.Shape();
    path.moveTo(-radius(a),-a);
    path.lineTo(radius(a),-a);
    for(let i=1;i<=32;i++) {
      const z=a+(b-a)*i/32;
      path.lineTo(radius(z),-z);
    }
    for(let i=31;i>=0;i--) {
      const z=a+(b-a)*i/32;
      path.lineTo(-radius(z),-z);
    }
    const geo=new T.ExtrudeGeometry(path,{depth,bevelEnabled:false});
    const m=shape(g,[0,y-depth,0],[1,1,1],color,geo);
    m.rotation.x=-Math.PI/2;
    if(depth===.07){
      boardUV(geo,Math.abs(Math.floor(a*81))%16,radius(a)*2,false);
      m.material=material("oak",color);
    }
  }
  slab(hull,taper,front,-.04,2.4,dark);
  const raised=group('forecastle');
  slab(raised,forecastle,front,bowHeight-.04,bowHeight,oak);
  for(const [a,b,y] of [[taper,forecastle,0],[forecastle,front,bowHeight]]) {
    const count=Math.ceil((b-a)/.32);
    for(let i=0;i<count;i++) {
      const z=a+(b-a)*i/count;
      slab(y ? raised : hull,z,z+(b-a)/count-.012,y,.07,i%2 ? 0xd58b51 : 0xcd8047);
    }
  }
  for(const s of [-1,1]) {
    const rails=group("rail-bow"+s);
    for(let z=rear;z<front;z++) {
      const x=s*radius(z), next=s*radius(z+1);
      const len=Math.hypot(next-x,1);
      const y=z>=forecastle ? bowHeight : 0;
      for(const [h,d,c] of [[-1.17,2.34,oak],[-1.68,.25,dark],[-.28,.36,dark],[-.12,.07,brass]]) {
        shape(hull,[(x+next)/2,h,z+.5],[d>1 ? .28 : .37,d,len+.035],c).rotation.y=Math.atan2(next-x,1);
      }
      if(z<taper && z%2===0) {
        shape(hull,[x,-.94,z],[.33,.53,.63],brass);
        shape(hull,[x,-.94,z],[.36,.43,.53],iron);
      }
      if(z<taper) continue;
      beam(rails,[x,y,z],[x,y+1,z],.16,dark);
      beam(rails,[x,y+.94,z],[x,y+1.05,z],.2,brass);
      for(const h of [.25,.85]) beam(rails,[x,y+h,z],[next,y+h,z+1],.14,oak);
      if(z===forecastle-1) beam(rails,[next,0,z+1],[next,bowHeight,z+1],.23,dark);
    }
    const x=radius(forecastle)*s;
    for(const h of [.24,.84]) beam(rails,[s*1.55,bowHeight+h,forecastle],[x,bowHeight+h,forecastle],.14,oak);
    beam(rails,[s*1.55,.86,forecastle-2.8],[s*1.55,bowHeight+.86,forecastle],.14,oak);
    for(let i=0;i<=4;i++) {
      const z=forecastle-2.8+i*.7,y=i*bowHeight/4;
      beam(rails,[s*1.55,y,z],[s*1.55,y+.93,z],.15,dark);
    }
  }
  beam(raised,[0,0,front],[0,bowHeight+1,front],.22,brass);
  for(let i=1;i<=8;i++) {
    const h=bowHeight*i/8,z=forecastle-2.8+(i-.5)*.35;
    shape(raised,[0,h/2,z],[3,h,.35],oak);
    const step=new T.BoxGeometry(3,.08,.36);
    boardUV(step,i,3,false);
    shape(raised,[0,h-.04,z],[1,1,1],rope,step).material=material("oak",0xe6a164);
  }

  // Local +Z faces the centre aisle. Each door has a clear landing.
  for(const [id,color] of [['armory',0xa12239],['market',0x187776],['quarters',0x38558a]] as const) {
    const g=group(id,sites[id]);
    const roof=group(id+"-roof",sites[id]);
    roof.rotation.y=g.rotation.y=-Math.sign(g.position.x)*Math.PI/2;
    for(const s of [-1,1])
      shape(roof,[0,2.71,s*.86],[4.24,.18,1.92],color).rotation.x=s*.43;
    shape(g,[0,2.49,0],[3.93,.4,1.65],oak);
    shape(roof,[0,3.12,0],[4.34,.13,.17],brass);
  }
  const training=group('training',sites.training);
  shape(training,[0,.04,0],[3.2,.08,3.9],0x974033);
  for(const z of [-1,1]) {
    beam(training,[.5,0,z],[.5,1.8,z],.22,oak);
    for(const [r,c] of [[1.2,rope],[.88,0xb02a33],[.58,rope],[.28,0xb02a33]]) {
      const x=.3+r*.08;
      beam(training,[x,1.36,z],[x+.12,1.36,z],r,c);
    }
  }
  const hatch=group('hatch',sites.hatch);
  shape(hatch,[0,.07,0],[2.12,.14,2.42],dark);
  for(let i=-4;i<=4;i++) shape(hatch,[i*.22,.16,0],[.15,.11,2.2],oak);
  for(const z of [-.91,.91]) shape(hatch,[0,.24,z],[2,.08,.14],iron);
  const lookout=group('lookout',[0,bowHeight,front-2.9]);
  shape(lookout,[0,.13,0],[3.4,.26,3.4],0xbb693f,cylinder).material=material("oak",0xc48252);
  beam(lookout,[0,.26,0],[0,1.6,0],.17,dark);
  beam(lookout,[0,1.48,-.69],[0,1.87,.86],.25,brass);
  beam(lookout,[0,1.78,.5],[0,1.9,.98],.37,iron);

  const anchor=group('anchor',sites.anchor);
  shape(anchor,[0,.49,0],[1,1,1],iron,new T.TorusGeometry(.25,.07,8,20)).rotation.y=Math.PI/2;
  beam(anchor,[0,.27,0],[0,-1.44,0],.15,iron);
  beam(anchor,[0,0,-.6],[0,0,.6],.14,iron);
  for(const s of [-1,1]) beam(anchor,[0,-1.44,0],[0,-.91,s*.81],.16,iron);
  const coils=group('coils',sites.coils);
  for(let i=0;i<5;i++) shape(coils,[0,.08+i*.12,0],[1,1,1],rope,new T.TorusGeometry(.47,.07,8,24)).rotation.x=Math.PI/2;
  beam(coils,[.43,.57,0],[1.88,.69,.6],.08,rope);

  architecture(scene);
  // Keep interaction and fade groups separate, batch static parts within each.
  for(const g of scene.children){
    if(!(g instanceof T.Group) || !g.name) continue;
    const groups=new Map<T.Material,T.Mesh[]>();
    for(const m of g.children){
      if(!(m instanceof T.Mesh)) continue;
      if(!groups.has(m.material)) groups.set(m.material,[]);
      groups.get(m.material)!.push(m);
    }
    for(const [mat,parts] of groups){
      if(parts.length<2) continue;
      const pieces=parts.map(m=>{
        m.updateMatrix();
        const geo=m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        return geo.applyMatrix4(m.matrix);
      });
      const result=new T.Mesh(mergeGeometries(pieces),mat);
      result.receiveShadow=true;
      result.castShadow=!(mat instanceof T.MeshBasicMaterial);
      g.remove(...parts);
      g.add(result);
    }
  }
}

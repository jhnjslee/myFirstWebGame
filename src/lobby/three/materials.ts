import * as T from 'three';
import timber from '../../assets/deck-timber.webp';

export const lightDefaults={sun:4.95,azimuth:119,altitude:34,ambient:1.52,shadow:.92,exposure:1.08};
export const lighting={...lightDefaults};

export function setupLighting(scene:T.Scene,renderer:T.WebGLRenderer){
  renderer.toneMapping=T.LinearToneMapping;
  const sun=new T.DirectionalLight(0xffdeaf);
  const sky=new T.HemisphereLight(0xc3d1ff,0xddada3);
  sun.target.position.z=6;
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,far:85});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias=.014;
  sun.shadow.bias=-.00008;
  sun.shadow.radius=2.1;
  scene.add(sun,sun.target,sky);
  return ()=>{
    const l=lighting;
    sun.position.setFromSphericalCoords(40,T.MathUtils.degToRad(90-l.altitude),T.MathUtils.degToRad(l.azimuth)).add(sun.target.position);
    sun.intensity=l.sun;
    sun.shadow.intensity=l.shadow;
    sky.intensity=l.ambient;
    renderer.toneMappingExposure=l.exposure;
  };
}

const cache=new Map<string,T.MeshStandardMaterial>();
let grain:T.CanvasTexture,relief:T.CanvasTexture;

// The menu timber contains six horizontal boards. Crop out its baked seams,
// then pack sixteen deterministic cuts into one shared 512px sheet.
export async function prepareTimber(){
  const img=new Image();
  img.src=timber;
  await img.decode();
  const make=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    return canvas.getContext('2d')!;
  };
  const base=make(),bump=make();
  let seed=813;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let row=0;row<16;row++){
    const w=img.width*(.71+.28*random());
    base.save();
    base.translate(row%2 ? 512 : 0,row*32);
    base.scale(row%2 ? -1 : 1,1);
    base.drawImage(img,(img.width-w)*random(),img.height*((row%6)+.12)/6,w,img.height*.76/6,0,0,512,32);
    base.restore();
  }
  const pixels=base.getImageData(0,0,512,512),height=bump.createImageData(512,512);
  for(let y=0;y<512;y++){
    const edge=Math.min(y%32,31-y%32);
    for(let x=0;x<512;x++){
      const i=(y*512+x)*4;
      const v=pixels.data[i]*.7+pixels.data[i+1]*.3;
      const grainValue=Math.round((v-55)*.82/5)*5;
      const wear=Math.sin(.11*x+y)*Math.sin(.04*x-y);
      const bevel=edge===0 ? -46+wear*18 : edge<=2 ? 9+wear*14 : 0;
      const shade=grainValue+bevel+(random()-.5)*14;
      pixels.data.set([T.MathUtils.clamp(224+shade,0,255),T.MathUtils.clamp(212+shade,0,255),T.MathUtils.clamp(207+shade,0,255),255],i);
      height.data[i]=130+shade;
      height.data[i+1]=208-shade*.5;
      height.data[i+3]=255;
    }
  }
  base.putImageData(pixels,0,0);
  bump.putImageData(height,0,0);
  for(let row=0;row<16;row++){
    const top=row*32;
    for(let j=0;j<95;j++){
      const x=Math.floor(random()*512), y=top+Math.floor(random()*31);
      base.fillStyle=random()<.56 ? '#ffedbe59' : '#512a242e';
      base.fillRect(x,y,1+Math.floor(random()**3*18),1);
    }
    for(const x of [9,502]) for(const y of [top+6,top+25]){
      base.fillStyle='#69463a';base.fillRect(x-2,y-1,5,3);base.fillRect(x-1,y-2,3,5);
      base.fillStyle='#ebc38f';base.fillRect(x-1,y-1,2,1);
      bump.fillStyle='#29db00';bump.fillRect(x-2,y-2,4,4);
    }
    for(const x of [0,510]){
      base.fillStyle='#613628';base.fillRect(x,top,2,32);
    }
  }
  grain=new T.CanvasTexture(base.canvas);
  grain.colorSpace=T.SRGBColorSpace;
  relief=new T.CanvasTexture(bump.canvas);
  for(const texture of [grain,relief]){
    texture.flipY=false;
    texture.wrapS=T.RepeatWrapping;
    texture.magFilter=T.NearestFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.anisotropy=4;
  }
}

export type Finish='oak'|'walnut'|'brass'|'iron'|'cloth'|'plain';
export function material(kind:Finish,color=0xffffff,vertexColors=false){
  const key=[kind,color,vertexColors].join('/');
  let m=cache.get(key);
  if(!m){
    const wood=kind==='oak'||kind==='walnut';
    const metal=kind==='brass'||kind==='iron';
    m=new T.MeshStandardMaterial({
      // Match the solid state of sightline materials to avoid duplicate shader variants.
      blending:T.NoBlending,
      color,vertexColors,roughness:kind==='brass' ? .32 : metal ? .51 : kind==='cloth' ? 1 : .92,
      metalness:metal ? .31 : 0,
      map:wood ? grain : null,bumpMap:wood ? relief : null,
      bumpScale:kind==='oak' ? .009 : .005,roughnessMap:wood ? relief : null
    });
    if(kind==='brass'){m.emissive.setHex(0x7e4819);m.emissiveIntensity=.35}
    cache.set(key,m);
  }
  return m;
}

// Local UVs are assigned before static meshes are combined.
export function boardUV(geo:T.BufferGeometry,row:number,length:number,alongZ:boolean){
  geo.computeBoundingBox();
  const box=geo.boundingBox!,pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  const size=box.getSize(new T.Vector3());
  for(let i=0;i<pos.count;i++){
    const x=(pos.getX(i)-box.min.x)/(size.x||1);
    const across=alongZ ? x : geo instanceof T.BoxGeometry ? (pos.getZ(i)-box.min.z)/size.z : (pos.getY(i)-box.min.y)/(size.y||1);
    const u=alongZ ? (pos.getZ(i)-box.min.z)/(size.z||1) : x;
    uv.setXY(i,u*Math.max(1,Math.round(length/4)),(row+(.015+.97*across))/16);
  }
}


// Map long pieces along their grain. Small trim uses a nail-free cut.
const cuts=new WeakMap<T.BufferGeometry,Map<string,T.BufferGeometry>>();
export function timberCut(source:T.BufferGeometry,style:string){
  if(!cuts.has(source)) cuts.set(source,new Map());
  const variants=cuts.get(source)!;
  if(!variants.has(style)){
    const geo=source.clone(),uv=geo.getAttribute("uv");
    const count=style==="wall" ? 9 : style==="staves" ? 12 : style==="case" ? 4 : 1;
    const vertical=style==="staves" || style==="post";
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      uv.setXY(i,.045+.91*(vertical?v:u),(.035+(vertical?u:v)*(count-.07))/16);
    }
    variants.set(style,geo);
  }
  return variants.get(style)!;
}

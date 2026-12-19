import * as T from 'three';
import islandsURL from '../../assets/lobby/three/tropical-islands.png';
import {deck} from './layout';
import {lighting} from './materials';
import ocean from './ocean.frag?raw';
import sky from './sky.frag?raw';

export const oceanDefaults={height:.12,speed:1,glitter:1,clouds:1,mist:1};
export const environment={...oceanDefaults};

// Deterministic periodic value noise. R stores fractal detail, G and B
// are smooth independent bands, A is used for small broken highlights.
function noiseTexture(){
  let seed=83;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const size=256, pixels=new Uint8Array(size*size*4);
  const smooth=(x:number)=>x*x*(3-2*x);
  const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
  function band(n:number){
    const tile=Float32Array.from({length:n*n},random);
    const get=(x:number,y:number)=>tile[(x%n)+n*(y%n)];
    return (x:number,y:number)=>{
      x*=n/size;y*=n/size;
      const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i);
      return lerp(lerp(get(i,j),get(i+1,j),u),lerp(get(i,j+1),get(i+1,j+1),u),smooth(y-j));
    };
  }
  const layers=[8,16,32,64,128].map(band);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const [a,b,c,d,e]=layers.map(f=>f(x,y));
    const i=(y*size+x)*4;
    pixels[i]=255*(.42*a+.26*b+.17*c+.1*d+.05*e);
    pixels[i+1]=a*255;pixels[i+2]=c*255;pixels[i+3]=random()*255;
  }
  const map=new T.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

// Sprite, centre XZ, width, height. Keep the bow and stern views open.
const coast=[
  [0,-20,-32,14.2,8.27],[1,21,-35,17.2,7.95],
  [2,14,-14,6.6,2.2],[3,-14,-12,5.4,2.5],
  [2,-31,15,11,3.7],[0,35,30,19,11.4],
  [1,-45,54,29,12],[3,12,68,25,11],
  [3,-55,-69,42,12],[1,-12,-89,54,10.4],[3,43,-77,50,12],
  [0,-88,1,37,17],[1,86,-6,40,17],[3,-8,115,62,17]
];
const cuts=[[12,15,732,458],[754,93,1532,453],[12,648,735,893],[764,541,1526,894]];
export const loadIslands=()=>new T.TextureLoader().loadAsync(islandsURL);
export function makeEnvironment(scene:T.Scene,camera:T.Camera,atlas:T.Texture){
  const lightMode=new URLSearchParams(location.search).get('quality')==='low'||matchMedia('(pointer:coarse)').matches;
  const shores=coast.slice(0,8).map(()=>new T.Vector4());
  const uniforms={
    noiseMap:{value:noiseTexture()},atlas:{value:atlas},wind:{value:0},time:{value:0},
    flow:{value:0},amplitude:{value:0},shine:{value:1},haze:{value:1},
    sun:{value:new T.Vector3()},shores:{value:shores},
    hull:{value:new T.Vector4(deck.width/2,deck.rear,deck.taper,deck.front)}
  };
  const defines={COAST_COUNT:shores.length,...(lightMode?{MOBILE:1}:{})};
  const dome=new T.Mesh(new T.SphereGeometry(215,36,20),new T.ShaderMaterial({
    uniforms,defines,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:sky
  }));
  // Draw sky behind opaque geometry but before translucent props.
  dome.renderOrder=5;
  scene.add(dome);
  const count=lightMode?72:120;
  const grid=new T.PlaneGeometry(2,2,count,count);
  const pos=grid.attributes.position;
  const expand=(x:number)=>x*(31+305*x*x);
  for(let i=0;i<pos.count;i++) pos.setXYZ(i,expand(pos.getX(i)),-2,6+expand(pos.getY(i)));
  const sea=new T.Mesh(grid,new T.ShaderMaterial({
    uniforms,defines,side:T.DoubleSide,
    vertexShader:`uniform float time,amplitude;
      varying vec3 world;
      void main(){
        world=position;
        vec2 p=position.xz;
        float swell=sin(dot(p,vec2(.65,.43))+time*1.18)*.51+
          sin(dot(p,vec2(-.39,1.1))-time*1.46)*.31+sin(p.x*1.87+p.y*1.51+time*1.7)*.18;
        world.y+=swell*amplitude*(1.-smoothstep(35.,85.,length(p)));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,fragmentShader:ocean
  }));
  sea.renderOrder=4;
  scene.add(sea);

  const geo=new T.InstancedBufferGeometry();
  const quad=new T.PlaneGeometry();
  geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
  geo.setAttribute('uv',quad.attributes.uv);
  geo.instanceCount=coast.length;
  geo.setAttribute('site',new T.InstancedBufferAttribute(new Float32Array(coast.flatMap(a=>a.slice(1))),4));
  geo.setAttribute('crop',new T.InstancedBufferAttribute(new Float32Array(coast.flatMap(([id])=>cuts[id])),4));
  const islands=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`attribute vec4 site,crop;
      varying vec2 tex,localUV;
      varying float dist,falls;
      void main(){
        vec2 delta=cameraPosition.xz-site.xy;
        dist=length(delta);
        vec2 offset=normalize(vec2(delta.y,-delta.x))*position.x*site.z;
        vec3 p=vec3(site.x+offset.x,-2.045+uv.y*site.w,site.y+offset.y);
        localUV=uv;
        falls=step(crop.y,20.);
        tex=mix(crop.xy,crop.zw,vec2(uv.x,1.-uv.y))/vec2(1536.,1024.);
        tex.y=1.-tex.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`uniform sampler2D atlas,noiseMap;
      uniform float flow,haze;
      varying vec2 tex,localUV;
      varying float dist,falls;
      void main(){
        vec4 c=texture2D(atlas,tex);
        if(c.a<.49) discard;
        vec2 uv=localUV;
        float channel=abs(uv.x-(.505+.037*uv.y));
        if(falls>.5 && channel<.052 && uv.y<.49){
          float streak=texture2D(noiseMap,uv*vec2(5.,.92)+vec2(0.,flow*.23)).b;
          float stream=(1.-smoothstep(.012,.048,channel))*smoothstep(.51,.83,c.b);
          c.rgb=mix(c.rgb,mix(vec3(.47,.74,.97),vec3(1.),smoothstep(.12,.64,streak)),stream*.86);
        }
        float fog=1.-exp(-(.000217*dist*dist+.095*(1.-uv.y))*haze);
        float luminance=dot(c.rgb,vec3(.213,.715,.072));
        c.rgb=mix(c.rgb,vec3(luminance),smoothstep(32.,110.,dist)*.26);
        c.rgb=mix(c.rgb,vec3(.75,.854,.985),min(.94,fog));
        gl_FragColor=sRGBTransferEOTF(vec4(c.rgb,1.));
        #include <colorspace_fragment>
      }`
  }));
  islands.frustumCulled=false;
  islands.renderOrder=3;
  scene.add(islands);

  let last=performance.now();
  return ()=>{
    const now=performance.now(),dt=(now-last)/1000;
    last=now;
    const u=uniforms;
    u.time.value+=dt*environment.speed;
    u.wind.value+=dt*environment.clouds;
    u.flow.value+=dt;
    u.amplitude.value=environment.height;
    u.shine.value=environment.glitter;
    u.haze.value=environment.mist;
    u.sun.value.setFromSphericalCoords(1,T.MathUtils.degToRad(90-lighting.altitude),T.MathUtils.degToRad(lighting.azimuth));
    dome.position.copy(camera.position);
    shores.forEach((s,i)=>{
      const [,x,z,w]=coast[i],dx=camera.position.x-x,dz=camera.position.z-z;
      const k=w*.475/Math.hypot(dx,dz);
      s.set(x,z,dz*k,-dx*k);
    });
    return u.time.value;
  };
}

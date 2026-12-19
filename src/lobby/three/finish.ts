import * as T from 'three';
import composite from './composite.frag?raw';

const query=new URLSearchParams(location.search);
export const economical=query.get('quality')==='low'||(query.get('quality')!=='high'&&matchMedia('(pointer:coarse)').matches);
const defaults={
  enabled:true,quality:economical?'low':'high',depth:1,near:1,far:1,bloom:.75,
  warmth:.34,saturation:.97,contrast:1.018,shadows:.46
};
export const finish={...defaults,enabled:query.get('post')!=='off'};

export function finishPanel(parent:HTMLElement,copy:(button:HTMLButtonElement,data:object)=>void){
  const box=document.createElement('details');
  box.innerHTML='<summary>그래픽 · 통합</summary><label><input type="checkbox">전체 후처리</label><label>그래픽 품질 <select><option value="high">고품질</option><option value="low">저비용</option></select></label>';
  parent.insertBefore(box,parent.children[1]);
  const toggle=box.querySelector('input')!,quality=box.querySelector('select')!;
  const fields:[Exclude<keyof typeof finish,'enabled'|'quality'>,string,number,number][]=[
    ['depth','피사계 심도',0,2],['near','전경 흐림',0,2],['far','원경 흐림',0,2],
    ['bloom','Bloom',0,2],['warmth','색온도',-1,1],['saturation','채도',0,1.6],
    ['contrast','명암 대비',.6,1.4],['shadows','그림자 색감',0,1.5]
  ];
  const sliders=fields.map(([key,title,min,max])=>{
    const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
    Object.assign(input,{type:'range',min,max,step:.01});
    label.append(title,out,input);box.append(label);
    input.oninput=()=>{finish[key]=input.valueAsNumber;out.value=input.value};
    return ()=>{
      input.value=out.value=String(finish[key]);
      input.disabled=!finish.enabled || (finish.quality==='low' && ['near','far','depth','bloom'].includes(key));
    };
  });
  const update=()=>{
    toggle.checked=finish.enabled;quality.value=finish.quality;
    sliders.forEach(refresh=>refresh());
  };
  toggle.onchange=()=>{finish.enabled=toggle.checked;update()};
  quality.onchange=()=>{finish.quality=quality.value;update()};
  const reset=()=>{Object.assign(finish,defaults);update()};
  const restore=document.createElement('button'),save=document.createElement('button');
  restore.textContent='통합 기본값 복원';restore.onclick=reset;
  save.textContent='설정 복사';save.onclick=()=>copy(save,finish);
  box.append(restore,save);update();
  return reset;
}

const vertexShader=`varying vec2 v;
void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

// Only the HDR amber emitters cross this threshold. Ocean/sky shaders stay in [0,1].
const bright=`uniform sampler2D source;
uniform vec2 pixel;
varying vec2 v;
void main(){
  vec3 sum=vec3(0.);
  for(int i=0;i<4;i++){
    vec2 delta=vec2(i%2,i/2)*2.-1.;
    vec3 s=texture2D(source,v+pixel*delta).rgb;
    float mask=smoothstep(1.26,1.76,s.r)*smoothstep(.43,1.25,s.r-s.b);
    sum+=min(s,vec3(4.))*mask;
  }
  gl_FragColor=vec4(sum*.0625,1.);
}`;

export function createFinish(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera){
  const size=new T.Vector2(),point=new T.Vector3();
  const uniforms={
    source:{value:null as T.Texture|null},zMap:{value:null as T.Texture|null},glow:{value:null as T.Texture|null},
    pixel:{value:new T.Vector2()},clip:{value:new T.Vector2(camera.near,camera.far)},
    focus:{value:0},blur:{value:new T.Vector2()},bloom:{value:0},exposure:{value:1},
    grade:{value:new T.Vector4()}
  };
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const pass=(fragmentShader:string,defines={})=>new T.ShaderMaterial({
    vertexShader,fragmentShader,defines,uniforms,depthTest:false,depthWrite:false,toneMapped:false
  });
  const high=pass(composite),low=pass(composite,{ECONOMY:1}),extract=pass(bright);
  const screen=new T.Mesh(geo,high);
  screen.frustumCulled=false;
  const ortho=new T.OrthographicCamera();
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  let frame:T.WebGLRenderTarget|undefined,halo:T.WebGLRenderTarget|undefined;
  let mode='',lastFocus=0,lastTime=0;
  function release(){
    frame?.dispose();halo?.dispose();frame=halo=undefined;
    uniforms.source.value=uniforms.zMap.value=uniforms.glow.value=null;
    mode='';
  }
  function allocate(quality:string){
    renderer.getDrawingBufferSize(size);
    const w=size.x,h=size.y;
    const useGlow=quality==='high'&&finish.bloom>0;
    if(mode===quality && frame?.width===w && frame.height===h && !!halo===useGlow)return;
    release();mode=quality;
    const detailed=quality==='high';
    frame=new T.WebGLRenderTarget(w,h,{
      type:detailed?T.HalfFloatType:T.UnsignedByteType,
      colorSpace:detailed?T.LinearSRGBColorSpace:T.SRGBColorSpace,
      depthTexture:detailed?new T.DepthTexture(w,h,T.UnsignedIntType):null
    });
    if(useGlow)halo=new T.WebGLRenderTarget(Math.ceil(w/4),Math.ceil(h/4),{depthBuffer:false});
    uniforms.source.value=frame.texture;
    uniforms.zMap.value=frame.depthTexture;
    uniforms.glow.value=halo?.texture??null;
    uniforms.pixel.value.set(1/w,1/h);
  }
  renderer.info.autoReset=false;
  function render(anchor:T.Vector3){
    renderer.info.reset();
    if(!finish.enabled){
      if(frame)release();
      renderer.render(scene,camera);
      return;
    }
    allocate(hdr?finish.quality:'low');
    const now=performance.now();
    camera.updateMatrixWorld();
    const desired=-point.copy(anchor).applyMatrix4(camera.matrixWorldInverse).z;
    lastFocus=lastFocus===0?desired:T.MathUtils.damp(lastFocus,desired,6,Math.min((now-lastTime)/1000,.1));
    lastTime=now;
    const u=uniforms;
    u.focus.value=Math.max(1,lastFocus);
    u.blur.value.set(finish.near,finish.far).multiplyScalar(finish.depth*size.y/1080);
    u.bloom.value=halo?finish.bloom:0;
    u.exposure.value=renderer.toneMappingExposure;
    u.grade.value.set(finish.warmth,finish.saturation,finish.contrast,finish.shadows);
    renderer.setRenderTarget(frame!);
    renderer.render(scene,camera);
    if(halo){
      renderer.setRenderTarget(halo);screen.material=extract;
      renderer.render(screen,ortho);
    }
    renderer.setRenderTarget(null);screen.material=mode==='high'?high:low;
    renderer.render(screen,ortho);
  }
  function dispose(){release();geo.dispose();high.dispose();low.dispose();extract.dispose()}
  return {render,dispose};
}

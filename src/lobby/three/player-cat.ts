import * as T from 'three';
import {catCell,catClips} from '../cat';
import {settings,type createMotion} from './motion';

import {arrows,createGait,cycleLength,directions,labels,preview,rowFor} from './cat-gait';
export {catDirection,preview,directions} from './cat-gait';
const frames=18;
// Bottom edge of the last opaque paw pixel (alphaTest .45), measured in walk-8.png.
// Mirrored sectors share the same row and ground line.
const pawLines=[
  [90,90,91,91,91,91,91,91,91,91,91,91,90,90,91,91,91,90],
  [91,91,91,91,91,91,91,91,91,91,91,91,91,91,91,91,91,91],
  [91,91,91,91,91,91,91,91,91,91,91,91,91,91,91,91,91,90],
  [91,91,91,91,89,90,90,89,90,90,91,91,91,91,91,91,90,90],
  [90,90,91,91,91,91,91,91,90,90,90,91,91,91,91,91,91,90]
];
const size=1.52;

export async function loadCatSheets(){
  const loader=new T.TextureLoader();
  const sheets=new Map<'walk'|'idle'|'sleep',T.Texture>();
  await Promise.all((['walk','idle','sleep'] as const).map(async pose=>{
    const map=await loader.loadAsync(pose==='walk'?'/assets/characters/lobby/cat/walk-8.png':catClips[pose].url);
    map.colorSpace=T.SRGBColorSpace;
    map.minFilter=map.magFilter=T.NearestFilter;
    map.generateMipmaps=false;
    sheets.set(pose,map);
  }));
  return sheets;
}

export function createPlayerCat(scene:T.Scene,sheets:Awaited<ReturnType<typeof loadCatSheets>>){
  const material=new T.SpriteMaterial({map:sheets.get('idle'),alphaTest:.45,transparent:false});
  // The billboard leans into the cabin at high camera pitch. Keep its screen
  // silhouette but use the vertical plane through the paws for depth there.
  material.onBeforeCompile=shader=>{
    const project='gl_Position = projectionMatrix * mvPosition;';
    shader.vertexShader=shader.vertexShader.replace(project,project+`
      vec3 feet = modelMatrix[3].xyz;
      float gap = cameraPosition.z - feet.z;
      if (feet.z < -7.0 && feet.z > -9.0 && abs(feet.x) < 4.65 && gap > 1.0) {
        gl_Position.z += projectionMatrix[3].z * rotatedPosition.y * viewMatrix[1].z / gap;
      }
    `);
  };
  const sprite=new T.Sprite(material);
  scene.add(sprite);
  const previous=new T.Vector3(),focus=new T.Vector3();
  let last=performance.now(),first=true,frame=0,previewAge=0;
  let lastPreview=preview.pose;
  const gait=createGait(last);
  let current:ReturnType<typeof gait.update>|undefined;
  function update(p:T.Vector3,tread:number,ready:ReturnType<typeof createMotion>['ready'],active:boolean,stepped:boolean){
    const now=performance.now(),dt=now-last;
    last=now;
    if(first) previous.copy(p);
    const face=ready?[ready.face[0]-p.x,ready.face[1]-p.z]:undefined;
    const live=gait.update(now,p.x-previous.x,p.z-previous.z,p.y-previous.y,active,stepped,face);
    previous.copy(p);
    const changed=lastPreview!==preview.pose;
    if(!current||!preview.paused||changed) current=live;
    const pose=preview.pose==='auto'?current.pose:preview.pose;
    const sheet=pose==='idle'||pose==='sleep'?pose:'walk';
    const map=sheets.get(sheet)!;
    const sector=pose==='idle'||pose==='sleep'?current.shown:directions.indexOf(pose);
    const count=sheet==='walk'?frames:catClips[sheet].count;
    if(changed){previewAge=0;frame=0}
    if(!preview.paused){
      previewAge+=dt/1000;
      const fps=sheet==='walk'?frames*settings.speed*settings.playback/cycleLength(sector):catClips[sheet].fps;
      frame=preview.pose==='auto'?live.frame:Math.floor(previewAge*fps)%count;
    }else{
      frame=((frame+preview.step)%count+count)%count;
      if(sheet==='walk')previewAge=frame*cycleLength(sector)/(frames*settings.speed*settings.playback);
      else previewAge=frame/catClips[sheet].fps;
    }
    lastPreview=preview.pose;
    preview.step=0;
    const flip=sheet==='walk'?sector>4:sheet==='sleep'?!current.left:current.left;
    const row=rowFor(sector);
    const footPixel=sheet==='walk'?pawLines[row][frame]:catClips[sheet].ground;
    map.repeat.set((flip?-1:1)/count,sheet==='walk'?1/5:1);
    map.offset.set((frame+Number(flip))/count,sheet==='walk'?(4-row)/5:0);
    material.map=map;
    preview.status=labels[live.action]+' · '+arrows[live.shown]+' / '+(preview.pose==='auto'?'실제':'미리보기')+' '+(sheet==='walk'?arrows[sector]:sheet==='sleep'?'수면':'대기')+' '+(frame+1)+'/'+count;
    // The seated cat's front paws are slightly off-centre in the idle sheet.
    sprite.center.set(pose==='idle' ? .5+(flip?-8:8)/catCell:.5,1-footPixel/catCell);
    const sleep=sheet==='sleep';
    const resting=sheet==='walk' && preview.pose==='auto' && ['stopping','resting','facility'].includes(current.action);
    const strength=preview.paused?0:settings.breath*(sleep ? .013 : resting ? .008 : 0);
    const breath=strength*Math.sin(now/(sleep?560:400));
    const extent=size*settings.scale;
    sprite.scale.set(extent,extent*(1+breath),1);
    const ground=first?tread:T.MathUtils.damp(sprite.position.y-settings.pawOffset,tread,36,dt/1000);
    first=false;
    sprite.position.set(p.x,ground+settings.pawOffset,p.z);
    const height=size*settings.scale*(pose==='sleep' ? .59:.89);
    focus.copy(sprite.position);
    focus.y+=height*.5;
    return {focus,height,sleep,contact:live.contact && !preview.paused && preview.pose==='auto'};
  }
  function dispose(){
    scene.remove(sprite);
    material.dispose();
    sheets.forEach(map=>map.dispose());
  }
  return {update,dispose,wake:gait.wake};
}

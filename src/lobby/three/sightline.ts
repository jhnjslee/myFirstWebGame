import * as T from 'three';

export function createSightline(scene:T.Scene) {
  const ray=new T.Raycaster(), direction=new T.Vector3();
  scene.updateMatrixWorld(true);
  const targets=scene.children.filter(o=>o.name && !['floor','hull','forecastle','anchor','coils'].includes(o.name)).map(root=>{
    const originals=new Map<T.Material,T.Material>();
    root.traverse(child=>{
      if(!(child instanceof T.Mesh)) return;
      if(!originals.has(child.material)){
        const material=child.material.clone();
        // Explicitly disable blending while solid. Three then uses the same
        // alpha-capable shader on both sides of a fade, without compiling mid-walk.
        if(!material.transparent && material.blending===T.NormalBlending)
          material.blending=T.NoBlending;
        originals.set(child.material,material);
      }
      child.material=originals.get(child.material);
    });
    const sail=root.name.startsWith("sail-");
    const box=new T.Box3().setFromObject(root);
    if(sail) box.expandByScalar(.38);
    const front=root.name.startsWith('rail-front')?Number(root.name.slice(10)):0;
    return {root,front,sail,materials:[...originals.values()],box,until:0,fade:0};
  });
  const previous=new T.Vector3(Infinity,0,0),lastFeet=previous.clone();
  let last=0,checked=-Infinity,oldScale=0;
  return (eye:T.Vector3,feet:T.Vector3,scale:number)=>{
    const now=performance.now();
    const step=Math.min(1,(now-last)/200);
    last=now;
    const moved=previous.distanceToSquared(eye)>.0001 || lastFeet.distanceToSquared(feet)>.0001 || oldScale!==scale;
    // Static camera and avatar retain the last result without any casts.
    if((moved && now-checked>=45) || now-checked>180){
      checked=now;
      previous.copy(eye);lastFeet.copy(feet);oldScale=scale;
      for(const t of targets) if(t.until===Infinity) t.until=now+95;
      // Cover the entire sprite width between balusters, not just the centre ray.
      for(const t of targets){
        if(!t.front)continue;
        const x=t.front*feet.x;
        if(feet.z< -7 && feet.z> -8.9 && x>.98-scale*.43 && x<3.72+scale*.43)
          t.until=Infinity;
      }
      // Keep the route above the captain visible behind a full sail.
      for(const h of [.46,.08,.89,3.98]){
        direction.copy(feet);direction.y+=h>3?h:h*scale;
        direction.sub(eye);
        ray.far=direction.length()-.04;
        ray.set(eye,direction.normalize());
        for(const t of targets){
          if((h>3 && !t.sail) || t.until===Infinity || !ray.ray.intersectsBox(t.box)) continue;
          if(ray.intersectObject(t.root,true).length) t.until=Infinity;
        }
      }
    }
    const layers=targets.filter(t=>!t.front && t.until>now).length;
    for(const t of targets){
      const next=T.MathUtils.clamp(t.fade+(t.until>now ? step : -step),0,1);
      if(next===0 && t.fade===0) continue;
      t.fade=next;
      for(const mat of t.materials){
        if(mat.transparent!==(next>0)){
          mat.transparent=next>0;
          if(mat.blending===T.NormalBlending || mat.blending===T.NoBlending)
            mat.blending=mat.transparent?T.NormalBlending:T.NoBlending;
          mat.depthWrite=!mat.transparent;
          mat.needsUpdate=true;
        }
        const base=t.sail?.048:.105;
        const opacity=t.front ? .19 : base/Math.sqrt(Math.max(1,layers));
        mat.opacity=1-(1-opacity)*next;
        if(mat.alphaTest>0) mat.alphaTest=.45*mat.opacity;
        mat.forceSinglePass=true;
      }
      t.root.userData.faded=next>.6;
    }
  };
}

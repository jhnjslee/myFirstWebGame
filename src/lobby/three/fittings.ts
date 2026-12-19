import * as T from 'three';
import {material,timberCut} from './materials';
import {makeOrnaments} from './ornaments';
import {shipPrints} from './prints';
import {crates,barrels} from './navigation';
import {sites,radius} from './layout';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type V=[number,number,number];
const pi=Math.PI;
const gold=0xf3b549,iron=0x433541,oak=0x94522a,dark=0x5f3126,red=0x981531,hemp=0xc89559,cream=0xf6dfad;
const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(.5,.5,1,10),round=new T.SphereGeometry(.5,8,5);
const low=matchMedia('(pointer:coarse)').matches||new URLSearchParams(location.search).get('quality')==='low';
export const wind={direction:.55,speed:1,strength:1};

export function fitShip(scene:T.Scene){
  const prints=shipPrints(),decal=makeOrnaments();
  const batches:T.Group[]=[];
  function group(name:string,x:number,y:number,z:number){
    const g=new T.Group();g.position.set(x,y,z);g.name=name;
    g.userData.decoration=name!=='chart' && name!=='main' && name!=='fore';
    batches.push(g);scene.add(g);return g;
  }
  function add(g:T.Group,c:number|T.Material,x:number,y:number,z:number,w:number,h:number,d:number,geo:T.BufferGeometry=cube){
    const wood=c===oak||c===dark||c===0xb76c3d;
    if(wood && (geo===cube||geo===cyl))geo=timberCut(geo,h>w?'post':'trim');
    const m=typeof c!=='number'?c:material(wood?'walnut':c===gold?'brass':c===iron?'iron':'plain',c);
    const mesh=new T.Mesh(geo,m);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);
    g.add(mesh);return mesh;
  }
  function beam(g:T.Group,c:number,a:V,b:V,r:number,geo:T.BufferGeometry=cyl){
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const mid=start.clone().lerp(end,.5);
    const mesh=add(g,c,mid.x,mid.y,mid.z,r,start.distanceTo(end),r,geo);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
    return mesh;
  }
  function hoop(g:T.Group,c:number,x:number,y:number,z:number,r:number,t:number){
    return add(g,c,x,y,z,1,1,1,new T.TorusGeometry(r,t,4,r>.17?14:10)).rotateX(pi/2);
  }
  function lantern(g:T.Group,x:number,y:number,z:number){
    const glass=new T.MeshBasicMaterial({color:0xffda79});
    glass.color.multiplyScalar(2.8);
    add(g,glass,x,y+.18,z,.18,.26,.18,cyl);
    for(const h of [.045,.32])add(g,gold,x,y+h,z,.245,.064,.245,cyl);
    for(const s of [-1,1])add(g,iron,x+s*.087,y+.185,z,.024,.26,.044);
    add(g,iron,x,y+.397,z,1,1,1,new T.ConeGeometry(.15,.12,6));
    hoop(g,gold,x,y+.49,z,.056,.012).rotation.x=0;
  }
  // Table coordinates are local to the existing clickable footprint.
  const chart=group('chart',-4.6,0,2.45);
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const x=s*.994,z=t*.655;
      add(chart,dark,x,.5,z,.167,1,.167);
      for(const h of [.08,.76,.92])add(chart,h===.76?iron:gold,x,h,z,.214,.076,.214);
    }
    add(chart,oak,s*.994,.23,0,.115,.125,1.34);
    add(chart,gold,s*1.16,1.09,0,.062,.052,1.7);
  }
  add(chart,dark,0,.85,0,2.16,.19,1.54);
  add(chart,oak,0,1,0,2.4,.19,1.7);
  add(chart,gold,0,.995,.859,2.35,.026,.028);
  decal(chart,'banner',0,.68,.892,.63,.94);
  const map=prints.uv(new T.PlaneGeometry(1.58,1.13),'chart');
  const paper=add(chart,prints.paint,.01,1.112,.11,1,1,1,map);
  paper.rotation.set(-pi/2,0,-.079);
  for(const s of [-1,1]){
    const x=.01+s*.79,z=.11+s*.064;
    beam(chart,cream,[x+.044,1.15,z-.585],[x-.044,1.15,z+.585],.086);
    add(chart,0x906744,x-.044,1.15,z+.589,.05,.009,.05,cyl).rotation.x=pi/2;
  }
  const globe=prints.uv(new T.SphereGeometry(.295,24,14),'globe');
  add(chart,prints.paint,-.88,1.67,-.39,1,1,1,globe).rotation.set(.24,1.64,.32);
  hoop(chart,gold,-.88,1.67,-.39,.342,.018).rotation.set(0,.47,0);
  hoop(chart,gold,-.88,1.67,-.39,.318,.013);
  add(chart,gold,-.88,1.236,-.39,.088,.27,.088,cyl);
  add(chart,oak,-.88,1.129,-.39,.49,.065,.49,cyl);
  for(const y of [1.17,1.28])add(chart,gold,-.88,y,-.39,.224,.053,.224,cyl);
  lantern(chart,-.981,1.1,.417);
  add(chart,gold,.97,1.141,.493,.29,.089,.29,cyl);
  add(chart,prints.paint,.97,1.19,.493,1,1,1,prints.uv(new T.CircleGeometry(.121,20),'dial')).rotation.x=-pi/2;
  for(let i=0;i<3;i++){
    const y=1.142+i*.104;
    for(const s of [-1,0,1])add(chart,s?[dark,0x22494e,red][i]:cream,.31,y+s*.041,-.636,.449,s?.019:.072,.282).rotation.y=.12*i;
    for(const x of [.18,.42])add(chart,gold,x,y,-.486,.021,.091,.018);
  }
  for(const s of [-1,1]){
    add(chart,cream,.954,1.14,-.26+s*.117,.32,.037,.23).rotation.x=.145*s;
    for(let i=0;i<5;i++)add(chart,0x865236,.874+.038*i,1.163,-.26+s*.117,.009,.009,.13).rotation.x=.145*s;
  }
  add(chart,iron,.985,1.176,.055,.146,.155,.146,cyl);
  hoop(chart,gold,.985,1.26,.055,.067,.012);
  beam(chart,cream,[.985,1.244,.055],[1.14,1.74,.04],.014);
  beam(chart,cream,[1.052,1.44,.055],[1.17,1.782,.04],.083,round);

  // Freight, stores and a curved-lid treasure chest.
  for(const [i,[x,y,z]] of crates.entries()){
    const g=group('cargo-'+i,x,y-.55,z);
    g.rotation.y=[.035,-.018,.14,-.099,.071][i];
    if(i===3){
      add(g,red,0,.322,0,1.09,.62,.83);
      const lid=new T.CylinderGeometry(.415,.415,1.09,16,1,false,0,pi);
      add(g,red,0,.628,0,1,1,1,lid).rotation.z=pi/2;
      for(const s of [-1,1]){
        add(g,gold,0,.626,s*.42,1.12,.068,.037);
        add(g,gold,0,.054,s*.42,1.12,.081,.039);
        for(const x of [-.457,-.273,.273,.457]){
          add(g,gold,x,.343,s*.419,.064,.609,.03);
          for(const h of [.131,.55])add(g,iron,x,h,s*.438,.026,.026,.02,round);
        }
      }
      for(const x of [-.457,-.273,.273,.457]){
        const rib=new T.CylinderGeometry(.426,.426,.063,16,1,false,0,pi);
        add(g,gold,x,.628,0,1,1,1,rib).rotation.z=pi/2;
      }
      add(g,gold,0,.593,.456,.267,.26,.061);
      add(g,iron,0,.604,.491,.055,.087,.017);
      decal(g,'rose',0,.28,.424,.291,.291);
      continue;
    }
    const h=i===2?.72:i===4?.83:1.1,w=i===2?.89:1.06;
    add(g,i%2?oak:0xb76c3d,0,h/2,0,w,h,w);
    for(const s of [-1,1]){
      for(const level of [.078,h-.078]){
        add(g,dark,0,level,s*w/2,w+.035,.116,.089);
        add(g,dark,s*w/2,level,0,.09,.116,w);
      }
      for(const t of [-1,1]){
        add(g,iron,s*(w/2-.073),h/2,t*w/2,.102,h,.065);
        for(const level of [.08,h-.08])add(g,gold,s*(w/2-.073),level,t*(w/2+.05),.043,.043,.025,round);
      }
      beam(g,oak,[s*w/2,.11,-w*.425],[s*w/2,h-.11,w*.425],.095,cube);
      if(i!==2){
        add(g,hemp,.26*s,h/2,0,.037,h+.043,w+.041);
      }
    }
    if(i!==1) decal(g,'rose',i===2?.09:0,h/2,w/2+.008,i===4?.26:.35,i===4?.26:.35);
    if(i===0 || i===1)for(const s of [-1,1])add(g,oak,s*.23,h-.006,0,.017,.027,w*.93);
    if(i===2){
      for(const s of [-1,1])add(g,oak,0,h+.095,.432*s,.89,.19,.062);
      for(let k=0;k<14;k++)add(g,[0xe64928,0xfaaa32,0x90a23b][k%3],Math.sin(k*2.4)*.286,h+.149+(k%3)*.055,Math.cos(k*1.5)*.303,.201,.202,.206,round);
    }
  }
  for(const [i,[x,z]] of barrels.entries()){
    const g=group('keg-'+i,x,0,z),h=[1.21,1.43,1.1,1.32][i];
    const stave=new T.LatheGeometry([0,.09,.48,.91,1].map(t=>new T.Vector2(.41+.083*Math.sin(t*pi),t*h)),14);
    add(g,material('walnut',[0xb8703f,0x854125,0x99512f,0xa76538][i]),0,0,0,1,1,1,timberCut(stave,'staves'));
    add(g,oak,0,h-.014,0,.83,.04,.83,cyl);
    for(const t of [.062,.257,.756,.951])hoop(g,iron,0,t*h,0,.414+.077*Math.sin(pi*t),.042);
    for(const x of [-.21,0,.21])add(g,dark,x,h+.009,0,.012,.01,.79-Math.abs(x)*.54);
    add(g,dark,.14,h+.025,.12,.089,.038,.089,cyl);
    g.rotation.y=i*.87;
    if(i===0 || i===3) hoop(g,i===0?hemp:gold,0,h*.88,0,.451,.017);
    if(i===2)for(let j=0;j<4;j++)hoop(g,hemp,0,.4+j*.05,0,.505,.024);
  }
  const pantry=group('provisions',6.51,0,3.74);
  for(const [x,z,h] of [[.16,-.55,.82],[.12,.14,.63],[-.53,.51,.55]]){
    const sack=new T.LatheGeometry([[.21,0],[.31,.19],[.27,.65],[.12,.89],[.19,1]].map(([r,v])=>new T.Vector2(r,v*h)),10);
    add(pantry,h>.7?cream:hemp,x,0,z,1,1,1,sack);
    hoop(pantry,dark,x,h*.86,z,.137,.026);
    add(pantry,cream,x,h-.026,z,.334,.075,.334,round);
  }
  const basket=group('basket',4.44,0,3.14);
  for(let i=0;i<7;i++)hoop(basket,i%2?oak:hemp,0,.041+i*.056,0,.258+i*.018,.038);
  add(basket,dark,0,.31,0,.68,.09,.68,cyl);
  for(let i=0;i<11;i++) add(basket,i%2?0xd74622:0xfaa435,Math.sin(i*2.4)*.216,.42+(i%3)*.045,Math.cos(i*1.88)*.219,.175,.182,.175,round);

  const bench=group('workbench',-6.45,0,5.19);
  add(bench,oak,0,.845,0,.963,.119,1.84);
  for(const s of [-1,1]) for(const t of [-1,1])add(bench,dark,s*.366,.4,t*.782,.122,.8,.122);
  lantern(bench,-.213,.91,.652);
  for(let i=0;i<2;i++){
    beam(bench,oak,[.223,.934,-.58+i*.43],[-.238,.934,-.351+i*.43],.058);
    add(bench,iron,-.231,.966,-.35+i*.43,.112,.109,.24).rotation.y=.43;
  }
  const chair=group('stool',-5.403,0,5.04);
  chair.rotation.y=-.18;
  add(chair,oak,0,.477,0,.64,.09,.61);
  for(const s of [-1,1]){
    for(const t of [-1,1])add(chair,dark,s*.256,.23,t*.254,.077,.46,.077);
    add(chair,dark,.258,.786,s*.254,.069,.58,.069);
  }
  for(const h of [.81,1])add(chair,oak,.258,h,0,.07,.121,.598);
  const bucket=group('bucket',-6.74,0,-2.96);
  add(bucket,oak,0,.234,0,1,1,1,new T.CylinderGeometry(.308,.236,.468,12,1,true));
  for(const y of [.07,.428])hoop(bucket,iron,0,y,0,.24+y*.16,.026);
  add(bucket,0x317189,0,.37,0,.546,.014,.546,cyl);
  beam(bucket,hemp,[-.379,0,.3],[-.33,.287,.212],.298,new T.CylinderGeometry(.19,.5,1,10));
  beam(bucket,oak,[-.33,.25,.212],[-.645,1.88,-.02],.055);

  // Static batches share finish and store individual tints as vertex colours.
  const ropeGeo=new T.CylinderGeometry(.5,.5,1,5,1,true);
  function rope(g:T.Group,a:V,b:V,r:number,sag:number,shade=hemp){
    const u=new T.Vector3(...a),v=new T.Vector3(...b);
    const mid=u.clone().lerp(v,.5);mid.y-=2*sag;
    const curve=new T.QuadraticBezierCurve3(u,mid,v);
    add(g,shade,0,0,0,1,1,1,new T.TubeGeometry(curve,low?6:10,r,low?4:5,false));
  }
  function block(g:T.Group,p:V){
    const [x,y,z]=p;
    add(g,oak,x,y,z,.222,.36,.16,round);
    hoop(g,gold,x,y,z,.103,.022).rotation.x=0;
    add(g,iron,x,y,z,.081,.081,.204,round);
  }
  const canvasParts:{mesh:T.Mesh<T.PlaneGeometry>,flag:boolean,phase:number,w:number,h:number}[]=[];
  function cloth(g:T.Group,flag:boolean,x:number,y:number,z:number,w:number,h:number,yaw:number,phase:number){
    const geo=new T.PlaneGeometry(w,h,low?16:32,low?8:16);
    prints.uv(geo,flag?'flag':'canvas');
    const m=new T.Mesh(geo,prints.paint);
    m.position.set(x,y,z);m.rotation.y=yaw;m.castShadow=m.receiveShadow=true;
    g.add(m);
    canvasParts.push({mesh:m,flag,phase,w,h});
  }

  const swinging:{mesh:T.Mesh<T.TubeGeometry>,rest:Float32Array,phase:number}[]=[];
  // Yards are braced slightly across the ship so the wind fills both sails.
  for(const [id,height,span,top,drop,phase] of [['main',12,5.25,9.14,4.86,0],['fore',8,3.16,6.24,2.76,2.1]] as const){
    const [x,,z]=sites[id],yaw=-wind.direction;
    const mast=group(id,x,0,z);
    const spar=timberCut(new T.CylinderGeometry(.175,.257,height,14),'post');
    add(mast,oak,0,height/2,0,1,1,1,spar);
    for(const level of [.1,.48,1.08,top-.25,top+.2,height-.28]){
      const w=level<1?.826:level>4?.497:.561;
      add(mast,iron,0,level,0,w,.156,w,cyl);
      hoop(mast,gold,0,level+.068,0,w/2,.017);
    }
    for(let i=0;i<6;i++) hoop(mast,hemp,0,.61+i*.06,0,.285,.032);
    beam(mast,dark,[-.46,1.18,0],[.46,1.18,0],.101);
    const yard=group('yard-'+id,x,0,z);yard.rotation.y=yaw;
    beam(yard,oak,[-span,top,.22],[span,top,.22],.176);
    const sail=group('sail-'+id,x,0,z);
    sail.userData.animated=true;
    cloth(sail,false,.22*Math.sin(yaw),top,.22*Math.cos(yaw),span*1.89,drop,yaw,phase);
    const flag=group('flag-'+id,x,0,z);
    flag.userData.animated=true;
    cloth(flag,true,0,height-.12,0,span*.73,span*.372,yaw-pi/2,phase+.7);
    for(const s of [-1,1]){
      rope(yard,[0,height-.49,0],[s*span*.96,top,.22],.031,.126);
      for(const u of [.08,.81,.958])beam(yard,iron,[s*u*span,top,.22],[s*(u*span+.112),top,.22],.223);
      block(yard,[s*span*.94,top-.19,.22]);
      const rig=group('stay-'+id+s,x,0,z);
      const railZ=(id==='main'?5.55:18)-z;
      // Follow the tapered rail instead of running the fore shrouds through the cabins.
      const attachment=(at:number):V=>{
        const a=Math.floor(at);
        const side=at<15 ? 7.38 : radius(a)+(radius(a+1)-radius(a))*(at-a);
        return [s*side-x,.86,at-z];
      };

      for(const dz of [-.84,0,.84]){
        const foot=attachment(z+railZ+dz);
        rope(rig,[0,top-.25,dz*.18],foot,.028,.15,dz===0?dark:hemp);
        block(rig,foot);
      }
      for(let i=1;i<=13;i++){
        const v=i/15,level=.86+(top-1.11)*v-.6*v*(1-v);
        const at=(dz:number):V=>[attachment(z+railZ+dz)[0]*(1-v),level,railZ*(1-v)+dz*(1-.82*v)];
        beam(rig,dark,at(-.84),at(.84),.034,ropeGeo);
      }
      const ex=s*span*.945;
      const corner:V=[ex*Math.cos(yaw)+.22*Math.sin(yaw),top-drop,-ex*Math.sin(yaw)+.22*Math.cos(yaw)];
      const tie=attachment(id==='main'? (s>0?16.9:6.75) : 19.55);
      rope(rig,corner,tie,.032,.18);
      const mesh=rig.children.at(-1) as T.Mesh<T.TubeGeometry>;
      mesh.userData.moving=true;
      swinging.push({mesh,rest:new Float32Array(mesh.geometry.attributes.position.array),phase:phase+s});
      block(rig,tie);
    }
  }

  // Long stays frame the starting view. Anchor to the stern-side rail caps.
  for(const s of [-1,1]){
    const g=group('backstay'+s,0,0,0);
    for(const [z,h,r] of [[-4,11.72,.044],[-2,10.2,.024]]){
      const x=s*7.38;
      rope(g,[x,.88,z],[0,h,sites.main[2]],r,.39,r>.03?hemp:dark);
      const v=.078;
      block(g,[x*(1-v),.88+(h-.88)*v-1.56*v*(1-v),z+(sites.main[2]-z)*v]);
      for(let i=0;i<4;i++)hoop(g,hemp,x,.55+.056*i,z,.148,.028);
    }
  }
  const mizzen=group('mizzen',-6.65,0,1);
  add(mizzen,oak,0,5,0,1,1,1,timberCut(new T.CylinderGeometry(.18,.28,10,12),'post'));
  for(const h of [.18,.55,2.61,5,8,9.84])add(mizzen,iron,0,h,0,.64-h*.021,.124,.64-h*.021,cyl);
  for(let i=0;i<7;i++)hoop(mizzen,hemp,0,.75+i*.066,0,.303,.033);
  rope(mizzen,[0,9.83,0],[-.73,.86,-6],.043,.24);
  rope(mizzen,[0,9.83,0],[6.65,11.72,11.7],.034,.53);
  for(let i=0;i<6;i++)hoop(mizzen,hemp,.27,.04+i*.052,-.86,.379,.031);

  for(const g of batches){
    const bins=new Map<T.Material,T.BufferGeometry[]>();
    const repeated=g.children.filter((m):m is T.Mesh=>m instanceof T.Mesh && m.geometry===round);
    if(repeated.length>=8){
      const instances=new T.InstancedMesh(round,material("plain"),repeated.length);
      repeated.forEach((m,i)=>{
        m.updateMatrix();
        instances.setMatrixAt(i,m.matrix);
        instances.setColorAt(i,(m.material as T.MeshStandardMaterial).color);
        g.remove(m);
      });
      instances.receiveShadow=true;
      g.add(instances);
    }
    for(const mesh of [...g.children]){
      if(!(mesh instanceof T.Mesh)||mesh instanceof T.InstancedMesh||g.userData.animated||mesh.userData.moving)continue;
      const src=mesh.material;
      const tint=src instanceof T.MeshStandardMaterial && src!==prints.paint;
      const mat=tint?material(src.map?'walnut':src.metalness? 'iron':'plain',0xffffff,true):src;
      const geom=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
      mesh.updateMatrix();geom.applyMatrix4(mesh.matrix);
      if(tint){
        const colors=new T.BufferAttribute(new Float32Array(geom.attributes.position.count*3),3);
        const cord=mesh.geometry instanceof T.TubeGeometry;
        for(let i=0;i<colors.count;i++){
          const grain=cord?.89+.11*Math.cos(geom.attributes.uv.getY(i)*12.566+geom.attributes.uv.getX(i)*22):1;
          colors.setXYZ(i,src.color.r*grain,src.color.g*grain,src.color.b*grain);
        }
        geom.setAttribute('color',colors);
      }
      if(!bins.has(mat))bins.set(mat,[]);
      bins.get(mat)!.push(geom);g.remove(mesh);
    }
    for(const [mat,geos] of bins){
      const m=new T.Mesh(mergeGeometries(geos),mat);
      m.castShadow=!(mat instanceof T.MeshBasicMaterial) && !(low && g.userData.decoration);m.receiveShadow=true;
      g.add(m);
    }
  }

  const frustum=new T.Frustum(),vp=new T.Matrix4(),center=new T.Vector3();
  let last=-1;
  function animate(camera:T.Camera,t:number){
    if(t-last<(low?1/24:1/60))return;
    last=t;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const {mesh,flag,phase,w,h} of canvasParts){
      if(t>0 && (!frustum.intersectsObject(mesh)||mesh.getWorldPosition(center).distanceTo(camera.position)>75))continue;
      const geom=mesh.geometry,p=geom.attributes.position;
      const {widthSegments:n,heightSegments:m}=geom.parameters;
      const a=t*wind.speed+phase;
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        const u=i/n,v=j/m,edge=Math.sin(pi*u),billow=Math.sin(pi*v);
        if(flag){
          const wave=Math.sin(7.4*u-3.3*a+v*.92)+.35*Math.sin(13*u-4.3*a+v*3.);
          p.setXYZ(j*(n+1)+i,w*u*(.96-.075*v-.06*Math.sin(31*v)*u**6),-h*v-.21*u+.09*u*wave,
            .23*u*wave*wind.strength);
        }else{
          const ripple=Math.sin(11*u+v*4-2.6*a)*.084+Math.sin(41*u+2*v-a)*.034;
          p.setXYZ(j*(n+1)+i,(u-.5)*w*(1-.081*billow),-v*h+.32*v*edge+.035*edge*v*Math.sin(4*u+a),
            h*billow*(.132+.083*edge)+edge*v*.14+wind.strength*billow*(ripple+.095*Math.sin(a*1.32)));
        }
      }
      p.needsUpdate=true;geom.computeVertexNormals();
      if(!t){geom.computeBoundingSphere();geom.boundingSphere!.radius+=.55}
    }
    for(const {mesh,phase,rest} of swinging){
      if(!frustum.intersectsObject(mesh))continue;
      const p=mesh.geometry.attributes.position;
      const n=mesh.geometry.parameters.tubularSegments;
      const sides=mesh.geometry.parameters.radialSegments+1;
      for(let i=1;i<n;i++){
        const s=i/n;
        const shift=.085*Math.sin(s*pi)*Math.sin(t*wind.speed*1.65+s+phase)*wind.strength;
        for(let j=0;j<sides;j++){
          const k=i*sides+j;
          p.setZ(k,rest[k*3+2]+shift);
        }
      }
      p.needsUpdate=true;
    }
  }
  return animate;
}

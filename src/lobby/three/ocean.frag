uniform float time,amplitude,shine,haze;
uniform vec3 sun;
uniform vec4 hull,shores[COAST_COUNT];
uniform sampler2D noiseMap;
varying vec3 world;

float coastDistance(vec2 p,vec4 island){
  vec2 rel=p-island.xy;
  vec2 axis=island.zw;
  return length(rel-axis*clamp(dot(rel,axis)/dot(axis,axis),-1.,1.));
}

void main(){
  vec2 p=world.xz;
  vec3 eye=cameraPosition-world;
  float d=length(eye);
  vec3 view=eye/d;
  float farSea=smoothstep(25.,120.,d);
  float scale=.034;
  vec2 q=floor(p/scale)*scale;
  float t=time;
  vec2 swell=texture2D(noiseMap,p*.019+vec2(.006,-.009)*t).rg;
  vec2 warp=.1*(swell-.5);
  vec4 a=texture2D(noiseMap,q*vec2(.047,.122)+vec2(.023,.014)*t+warp);
  vec4 b=texture2D(noiseMap,mat2(.041,.062,-.034,.157)*q+vec2(-.013,.028)*t);
  float ripples=(a.r+b.r-1.)*.75+(a.b+b.b-1.)*.22;
  float ridge=sin(dot(q,vec2(.89,1.6))+t+6.*swell.r);
  float broad=clamp(swell.g*.68+swell.r*.73-.18+.15*ridge+.08*world.y,0.,1.);
  float height=clamp(amplitude*7.,0.,1.65);
  float value=broad+ripples*(.27+.33*height);
  vec3 blue=vec3(.065,.36,.60);
  vec3 jade=vec3(.05,.756,.747);
  vec3 color=mix(blue,vec3(.055,.575,.757),smoothstep(-.24,.54,value));
  color=mix(color,jade,smoothstep(.42,1.04,value));
  color+=vec3(.07,.085,.088)*floor(4.*ripples)*.27;

  float k=clamp((p.y-hull.z)/(hull.w-hull.z),0.,1.);
  float width=hull.x*(1.-pow(k,2.3));
  float edge=max((abs(p.x)-width)/sqrt(1.+2.46*pow(k,2.6)),max(hull.y-p.y,p.y-hull.w));
  float shore=1000.;
  for(int i=0;i<COAST_COUNT;i++){
    shore=min(shore,coastDistance(p,shores[i]));
  }
  color=mix(color,vec3(.14,.836,.808),.67*(1.-smoothstep(.1,4.2,shore)));
  color*=1.-.66*(1.-smoothstep(.0,2.4,edge));
  float distanceToCoast=max(.0,min(edge,shore));
  float foamPhase=distanceToCoast*6.1-t*1.75+5.*a.g+3.*b.g;
  float churn=sin(foamPhase)*.14+a.r*.62+b.b*.26;
  float band=1.-smoothstep(.0,2.25,distanceToCoast);
  float splash=smoothstep(.52,.67,churn+.25*band)*band;
  float fracture=smoothstep(.25,.78,a.b*.38+b.r*.42+.2*swell.r);
  float fringe=(1.-smoothstep(.0,.085+.49*fracture,distanceToCoast))*(.23+.77*fracture);
  splash*=.37+.63*smoothstep(.21,.75,b.g+a.b*.2);
  color+=vec3(.019,.119,.132)*band*fracture;
  float crests=smoothstep(.381,.54,ripples+.11*ridge);
  #ifndef MOBILE
    vec4 tiny=texture2D(noiseMap,q*vec2(.096,.41)+vec2(-.042,.035)*t);
    crests+=.27*smoothstep(.625,.71,tiny.r+.24*ripples)*smoothstep(.52,.91,a.g);
    splash+=band*smoothstep(.6,.83,tiny.b+.25*churn)*.6;
  #endif
  float facing=max(0.,dot(normalize(-view.xz+vec2(.0001)),normalize(sun.xz)));
  float glints=smoothstep(.73,.862,a.b*.35+b.b*.24+.50*b.a+.045*ridge);
  // Keep a thin sunlit lip on passing waves, with sparse pixel glints at distance.
  float wave=dot(q,vec2(1.45,5.6))+t*1.65+7.*a.g+3.2*b.r;
  float lip=smoothstep(.78,.99,sin(wave))*smoothstep(.39,.81,b.g);
  color+=vec3(.08,.145,.16)*lip*height*(1.-farSea);
  float fleck=texture2D(noiseMap,floor(q*vec2(7.,15.))/256.).a;
  glints+=smoothstep(.91,.99,fleck)*smoothstep(.44,.72,a.b)*(1.-farSea);
  float spark=shine*glints*(.53+1.06*pow(facing,5.))*(1.-farSea);
  color+=vec3(.196,.196,.16)*pow(facing,6.)*(.33+.67*a.g);
  color=mix(color,vec3(.835,1.,1.),clamp(max(fringe,splash)+crests*.86,0.,1.));
  color+=vec3(1.,.97,.81)*spark;
  color=mix(color,vec3(.19,.59,.79),smoothstep(18.,69.,d)*.38);
  color=mix(color,vec3(.55,.815,.96),clamp(farSea*(.32+.18*haze),0.,.76));
  color=mix(color,vec3(.875,.927,1.),smoothstep(105.,210.,d));
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(color,0.,1.),1.));
  #include <colorspace_fragment>
}

uniform sampler2D noiseMap;
uniform float wind,haze;
uniform vec3 sun;
varying vec3 direction;

float puff(vec2 p){
  float n=texture2D(noiseMap,p).r;
  n+=.26*(texture2D(noiseMap,p*3.).r-.5);
  return n;
}
vec3 clouds(vec3 background,vec2 p,float y,float softness){
  float n=puff(p)-max(0.,y-.13)*.43;
  float mask=smoothstep(.47,.495,n);
  float edge=puff(p+vec2(.014*dot(sun.xz,vec2(-direction.z,direction.x)/215.),.013+sun.y*.01));
  float highlight=clamp(.43+3.9*(n-edge)+.43*y,0.,1.);
  vec3 col=mix(vec3(.742,.774,.91),vec3(1.,.877,.804),smoothstep(.0,.58,highlight));
  col=mix(col,vec3(1.,.988,.92),smoothstep(.45,.84,highlight));
  return mix(background,col,mask*softness);
}
void main(){
  vec3 v=normalize(direction);
  float h=max(v.y,0.);
  vec3 blue=mix(vec3(.72,.894,1.),vec3(.155,.53,.926),smoothstep(0.,.49,h));
  blue+=vec3(.45,.31,.15)*pow(max(0.,dot(v,sun)),7.);
  vec2 sky=vec2(atan(v.x,-v.z)*.47746483,v.y*.86);
  vec2 pixel=floor(sky*900.)/900.;
  vec3 color=clouds(blue,pixel*vec2(.66666667,.72)+vec2(.27+wind*.0012,.66),h,.77);
  color=clouds(color,pixel+vec2(.16+wind*.0026,.84),h,1.);
  color=mix(vec3(.875,.927,1.),color,smoothstep(-.055,.035+.032*haze,v.y));
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(color,0.,1.),1.));
  #include <colorspace_fragment>
}

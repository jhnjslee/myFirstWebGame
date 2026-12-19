varying vec2 v;
uniform sampler2D source,zMap,glow;
uniform vec2 pixel,clip,blur;
uniform float focus,bloom,exposure;
uniform vec4 grade;

float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
#ifndef ECONOMY
float depthAt(vec2 p){
  float z=texture2D(zMap,p).r;
  return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
}
vec3 lens(vec3 center){
  float z=depthAt(v);
  // Protect the entire playable deck, including the raised cabin at the back.
  float nearBlur=(1.-smoothstep(.38,.94,z/focus))*blur.x*5.;
  float farBlur=smoothstep(max(23.,focus+9.),max(57.,focus+27.),z)*blur.y*2.75;
  float radius=min(9.,nearBlur+farBlur);
  if(radius<.38){
    // Retain pixel edges on the deck. Smooth only sharp, high-contrast diagonals.
    vec3 a=texture2D(source,v+pixel*vec2(-.5,-.5)).rgb;
    vec3 b=texture2D(source,v+pixel*vec2(.5,-.5)).rgb;
    vec3 c=texture2D(source,v+pixel*vec2(-.5,.5)).rgb;
    vec3 d=texture2D(source,v+pixel*.5).rgb;
    vec2 g=vec2(luma(a+c-b-d),luma(a+b-c-d));
    float edge=smoothstep(.09,.42,length(g));
    return mix(center,(a+b+c+d)*.25,edge*.53);
  }
  vec3 sum=center;
  float total=1.;
  vec2 offset=vec2(1.,0.);
  for(int i=0;i<12;i++){
    offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
    vec2 p=v+offset*pixel*radius*sqrt((float(i)+.5)/12.);
    // Reject foreground silhouettes when sampling distant scenery.
    float w=farBlur>.01?smoothstep(.63,.95,depthAt(p)/min(z,39.)):1.;
    sum+=texture2D(source,p).rgb*w;
    total+=w;
  }
  return sum/total;
}
vec3 bloomAt(){
  vec2 stepUV=pixel*(.005/pixel.y);
  vec3 result=texture2D(glow,v).rgb*.1;
  vec2 r=vec2(1.,0.);
  for(int i=0;i<16;i++){
    r=mat2(-.73737,.67549,-.67549,-.73737)*r;
    result+=texture2D(glow,v+r*stepUV*(.6+.21*float(i))).rgb*(.096-.0053*float(i));
  }
  return result*bloom*vec3(1.6,1.04,.54);
}
#endif

void main(){
  vec3 c=texture2D(source,v).rgb;
  #ifndef ECONOMY
    c=lens(c);
    if(bloom>0.) c+=bloomAt();
  #endif
  c=max(vec3(0.),c*exposure);
  float light=luma(c);
  float shade=1.-smoothstep(.032,.335,light);
  float wood=smoothstep(.035,.21,c.r-c.b)*smoothstep(.026,.125,c.g);
  c=mix(c,vec3(light),.145*wood);
  c+=vec3(.013,.014,.045)*shade*grade.w*smoothstep(.0,.055,light);
  c*=1.+grade.x*vec3(.155,.105,-.075)*smoothstep(.09,.49,light);
  c=mix(vec3(luma(c)),c,grade.y);
  c=(c-.18)*grade.z+.18;
  // Smooth highlight shoulder, followed by the sole display conversion.
  vec3 over=max(c-.695,0.);
  c=min(c,vec3(.695))+.305*(1.-exp(-over/.305));
  gl_FragColor=vec4(max(vec3(0.),c),1.);
  #include <colorspace_fragment>
}

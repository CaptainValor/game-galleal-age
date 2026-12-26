// The light picture: the same islands and colours with simple surfaces, for old and small computers. Used only when LIGHT (js/mode.js) is true.
import * as THREE from 'three';

/** The library with one change: each material that is made as "standard" becomes the simple matt one. */
export function simple() {
  function Matt({ roughness, metalness, alphaToCoverage, ...o } = {}) { return new THREE.MeshLambertMaterial(o); }
  return { ...THREE, MeshStandardMaterial: Matt };
}
/** Shared shader parts. The picture goes straight to the screen here, so the haze must be mixed in before the tone curve, not after it. Shadows take four samples in place of sixteen. */
export function chunks(C) {
  C.opaque_fragment += '\n' + C.fog_fragment; C.fog_fragment = '';
  const one = 'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );'; if (!C.shadowmap_pars_fragment.includes(one)) console.warn('light: the shadow code of the library has changed');
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(one, `vec2 st=shadowCoord.xy*shadowMapSize-.5,sf=fract(st),sb=(floor(st)+.5)/shadowMapSize,se=1./shadowMapSize;
   shadow=mix(mix(texture2DCompare(shadowMap,sb,shadowCoord.z),texture2DCompare(shadowMap,sb+vec2(se.x,0.),shadowCoord.z),sf.x),mix(texture2DCompare(shadowMap,sb+vec2(0.,se.y),shadowCoord.z),texture2DCompare(shadowMap,sb+se,shadowCoord.z),sf.x),sf.y);`);
}
/** Clouds with one step of light, in place of four. */
export const sky = s => s.replace(/float cden\(vec2 p\)\{.*?\}\n/, 'float cden(vec2 p){return texture(uNz,p*.043+uTime*vec2(.00042,.0002)).r*.62+texture(uNz,p*.105+uTime*vec2(.0007,.0002)).g*.32+.09;}\n')
  .replace('for(int i=1;i<5;i++)o+=max(cden(p+l*.075*float(i)*float(i))-th,0.);', 'o=max(cden(p+l*.3)-th,0.)*2.6;').replace(/float ci=smoothstep.*?\*uCloud;/, 'float ci=0.;');
export const sea = SKY => SKY + `varying vec3 w;uniform vec3 uSea;uniform vec3 uHole[3];uniform sampler2D uWv;
 void main(){for(int i=0;i<3;i++)if(uHole[i].z>0.&&distance(w.xz,uHole[i].xy)<uHole[i].z)discard;
  vec3 v=normalize(w-cameraPosition);float dist=distance(w,cameraPosition),t=uTime;vec2 p=w.xz;const mat2 R=mat2(.8,.6,-.6,.8);
  vec3 a=texture(uWv,p/47.+t*vec2(.011,.006)).xyz,b=texture(uWv,R*p/13.-t*vec2(.013,.021)).xyz,d=texture(uWv,p.yx/4.1+t*vec2(.034,-.026)).xyz;float ln=texture(uNz,p*.0017+t*vec2(.0004,.0002)).r;
  vec2 g=((a.xy-.5)*.42+(b.xy-.5)*.4+(d.xy-.5)*.34/(1.+dist*.04))*mix(.7,1.2,smoothstep(.36,.66,ln));float H=a.z*.55+b.z*.35+d.z*.1,far=smoothstep(20.,420.,dist);
  vec3 n=normalize(vec3(-g.x*mix(1.,.55,far),1.,-g.y*mix(1.,.55,far)));float cs=max(dot(-v,n),0.),f=1.-cs;f*=f*f*f*f;f=(.02+.98*f)*mix(1.,.78,far);
  vec3 r=reflect(v,n);r.y=abs(r.y)+.02;vec3 rc=skyCol(normalize(r));
  vec3 c=mix(uSea*mix(vec3(.86,.93,1.),vec3(1.1,1.08,1.),ln)*(.55+.75*H)+uSea*vec3(.5,1.25,1.05)*H*H*H*(.35+uGlow*.55)*(1.-cs*.5),rc,f);
  float nh=max(dot(n,normalize(uSun-v)),0.),al2=mix(.0016,.012,far),D=al2/(3.14159*pow(nh*nh*(al2-1.)+1.,2.));c+=uGlow*min(D*.022,4.)*smoothstep(-.02,.1,uSun.y+.05);
  float al=mix(.6,1.,clamp(f*1.8+dist*.007,0.,1.)),fg=1.-exp(-pow(dist*.0019,2.));c=mix(c,mix(uHor,skyCol(normalize(vec3(v.x,.02,v.z))),.8),fg);gl_FragColor=vec4(c,al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

const PARS = `varying vec3 vP;varying vec3 vO;varying vec2 vG;uniform vec3 cA,cB,uSea,uA,uZen,uHor;uniform vec4 uK;uniform sampler2D tA,tN,uNz;uniform mat3 normalMatrix;vec3 gN=vec3(0.);
/* The size of one screen point on the surface picks the size of the picture. It holds across the edges between the three projections. */
float lodOf(vec3 a,vec3 b){float x=max(dot(a,a),1e-12),y=max(dot(b,b),1e-12);return .5*mix(log2(min(x,y)),log2(max(x,y)),.62)+8.7;}
float lum(vec3 c){return dot(c,vec3(.3,.5,.2));}
void lay(vec2 u,float L,float k,vec3 t,vec3 b,bool near,inout vec3 c){c+=textureLod(tA,u,L).rgb*k;if(near){vec2 q=textureLod(tN,u,L).xy*2.-1.;gN+=(t*q.x-b*q.y)*k;}}`;
/**
 * Surface of rock, stone, wood and metal. One baked picture from the side that the face looks to, two slow noise fields for colour, moss, and earth at the foot.
 * It gives the same colours as mat() in core.js with about a fifth of the texture reads.
 */
export function surface(m, U, u, { proj, strata, terrain, up, wood, moss, met, metal, doors, ao, env, outdoors }) {
  const tall = up || wood;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uSea: U.uSea, uZen: U.uZen, uHor: U.uHor });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vO;attribute vec2 aG;varying vec2 vG;${terrain ? 'attribute vec4 aF;varying vec4 vF;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvP=position;vO=normal;vG=aG;${terrain ? 'vF=aF;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}${terrain ? 'varying vec4 vF;uniform vec3 cgrass,csand,cmoss;uniform sampler2D gA,sA;' : ''}${doors ? `uniform vec4 uDoor[${doors.length}];uniform vec3 uDoorY[${doors.length}];` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${doors ? `for(int i=0;i<${doors.length};i++){vec2 e=vP.xz-uDoor[i].xy;if(abs(dot(e,uDoor[i].zw))<2.6&&abs(dot(e,vec2(-uDoor[i].w,uDoor[i].z)))<uDoorY[i].y&&vP.y<uDoorY[i].x+uDoorY[i].z&&vP.y>uDoorY[i].x+.07)discard;}` : ''}
      { vec3 N0=normalize(vO),p=vP/uK.x,dx=dFdx(p),dy=dFdy(p),c=vec3(0.);float L=lodOf(dx,dy);bool near=length(vViewPosition)<24.;
        vec2 q0=vec2(vP.x+vP.z*.6,vP.y*1.2+vP.z*.7),q1=vec2(vP.z-vP.y*.5,vP.x+vP.y*.4);vec3 f0=texture(uNz,q0*.031).rgb,f1=texture(uNz,q1*.11+(f0.gr-.5)*.21).rgb;float n=f0.r,n2=f1.r*.7+f0.b*.3;
        ${proj === 'face' ? 'vec3 t=vec3(1,0,0),b=vec3(0,0,1);if(abs(N0.y)<.72){float a=floor(atan(N0.z,N0.x)*5.09296+.5)*.1963495;t=vec3(-sin(a),0.,cos(a));b=vec3(0,1,0);}lay(vec2(dot(p,t),dot(p,b)),L,1.,t,b,near,c);'
    : `vec3 w=pow(abs(N0),vec3(7.));w/=w.x+w.y+w.z;w=max(w-.16,0.);w/=w.x+w.y+w.z;
        if(w.x>0.)${tall ? 'lay(p.yz,L,w.x,vec3(0,1,0),vec3(0,0,1),near,c)' : 'lay(p.zy,L,w.x,vec3(0,0,1),vec3(0,1,0),near,c)'};
        if(w.y>0.)lay(p.xz,L,w.y,vec3(1,0,0),vec3(0,0,1),near,c);
        if(w.z>0.)${tall ? 'lay(p.yx,L,w.z,vec3(0,1,0),vec3(1,0,0),near,c)' : 'lay(p.xy,L,w.z,vec3(1,0,0),vec3(0,1,0),near,c)'};`}
        float l=lum(c);vec3 base=mix(cA,cB,smoothstep(.27,.74,n+(f1.r-.5)*.6));base*=1.+(f1.g-.5)*vec3(.34,.04,-.30)*${met ? '.4' : '1.'};
        c=mix(vec3(l),c,uK.y)*6.1*base*(.60+.80*n2);gN*=uK.z;
        ${strata ? 'float bd=texture(uNz,vec2((vP.y+(f0.r-.5)*1.4)*.115+.3,(vP.x+vP.z)*.0035)).r;c*=mix(vec3(.74,.70,.68),vec3(1.24,1.17,1.05),smoothstep(.36,.66,bd));' : ''}
        ${moss ? 'float mk=smoothstep(.42,.82,N0.y+(n2-.5)*.95-(l-.15)*1.6)*uK.w;c=mix(c,mix(vec3(.052,.072,.020),vec3(.125,.135,.040),f1.b)*(.5+l*5.),mk);' : ''}
        if(vG.y>.5){float gk=exp(-max(vG.x+(f1.r-.55)*1.7,0.)*2.1)*uA.y;c=mix(c,${moss ? 'mix(vec3(.075,.060,.040),vec3(.060,.078,.024),smoothstep(.4,.6,f1.g))' : 'vec3(.080,.060,.042)'}*(.4+l*4.2),gk*.78);c*=1.-.30*exp(-max(vG.x,0.)*7.);}
        ${terrain ? `float up=smoothstep(.70,.84,N0.y+(n2-.5)*.24-(l-.15)*.56);up*=mix(1.,smoothstep(.44,.62,f0.g*.45+f1.b*.55),smoothstep(2.6,3.6,vP.y)*smoothstep(.97,.90,N0.y));
        if(up>.01){vec2 q=vP.xz+(f1.rg-.5)*.3;float Lm=L+log2(uK.x);vec3 gc=textureLod(gA,q/1.9,Lm-.93).rgb,sc=textureLod(sA,q/2.4,Lm-1.26).rgb;float gl=lum(gc),sl=lum(sc),br=(f1.r-.5)*.9;
         float flow=clamp(vF.x+br*.35*step(.02,vF.x),0.,1.),trail=smoothstep(.30,.58,vF.y+br*.46),hol=vF.z+br*.35,damp=clamp(smoothstep(.25,.8,flow)*.8+smoothstep(0.,.8,hol)*.5,0.,1.),dry=clamp(smoothstep(0.,-.7,hol)+smoothstep(.55,.78,f0.g)*.5-damp,0.,1.);
         vec3 gt=mix(cgrass,cmoss,smoothstep(.30,.70,n+(f1.r-.5)*.4));gt=mix(gt,vec3(.223,.192,.081),dry*.55);gt=mix(gt,cmoss*vec3(.62,.86,.55),damp*.7);gc=mix(vec3(gl),gc,.40)*6.4*gt*(.58+.8*n2);
         sc=mix(vec3(sl),sc,.6)*6.1*mix(csand,csand*mix(vec3(.62,.52,.42),vec3(.92,.84,.72),f1.r),smoothstep(1.,1.8,vP.y+br))*(.74+.5*n2)*mix(1.,.80,trail);
         float hi=smoothstep(.95,1.55,vP.y+(n-.5)*1.3+(gl-.12)*2.5)*(1.-smoothstep(.60,.76,f0.b+(n2-.5)*.35-gl*.5+dry*.10-damp*.3)*.85)*(1.-trail*.8);
         c=mix(c,mix(sc,gc,hi)*mix(1.,.62,smoothstep(.45,.95,flow)*.8),up);gN*=1.-up*.7;}
        float tide=vP.y+(n2-.5)*.55,wet=smoothstep(.62,.08,tide);c=mix(c,c*vec3(.62,.72,.46),smoothstep(.95,.45,tide)*smoothstep(.2,.5,tide)*(1.-up*.5))*mix(1.,.46,wet);c=mix(c,uSea*.85,1.-exp(-max(0.,-vP.y)*.6));
        float wl=.05*sin(uTime*.8+n*22.)+.04;c=mix(c,vec3(.8,.86,.86),clamp(smoothstep(.2,0.,abs(vP.y-wl))*smoothstep(.35,.7,f1.b),0.,.7));` : ''}
        diffuseColor.rgb*=c;}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+normalMatrix*gN*(gl_FrontFacing?1.:-1.)*1.05);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=${ao.toFixed(2)}${terrain ? '*vec3(1.1,1.,.82)' : ''};
      ${met ? `/* metal: a small picture of the sky, computed and not looked up */
      {vec3 rw=(vec4(reflect(-geometryViewDir,normal),0.)*viewMatrix).xyz;float ry=max(rw.y,0.);vec3 sk=mix(uHor,uZen,1.-exp(-ry*3.4))*mix(.35,1.,smoothstep(-.35,.1,rw.y))+uGlow*pow(max(dot(rw,uSun),0.),20.)*.8;
       reflectedLight.directDiffuse*=${(1 - metal * .45).toFixed(2)};reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*${(1 - metal * .45).toFixed(2)}+diffuseColor.rgb*sk*${(metal * .7 * env).toFixed(3)};}` : ''}`);
    outdoors(sh);
  };
  m.customProgramCacheKey = () => ['light', proj, !!strata, !!terrain, !!tall, !!moss, met && metal, ao, met && env, doors?.length].join();
  return m;
}

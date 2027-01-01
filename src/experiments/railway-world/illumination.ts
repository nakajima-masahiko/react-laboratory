import * as T from 'three';
import type { daylight } from './day';

// All light fields use world coordinates, including the track seen from the cab.
export function illumination(u: ReturnType<typeof daylight>['u']) {
  const beams = [new T.Vector4(), new T.Vector4()];
  const uniforms = { rwNight: u.night, rwHomes: u.homes, rwBeams: { value: beams } };
  const seen = new WeakSet<T.Material>();
  function attach(root: T.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const mat = o.material as T.Material;
      if (
        seen.has(mat) ||
        !(mat instanceof T.MeshLambertMaterial || mat instanceof T.MeshStandardMaterial) ||
        mat.onBeforeCompile !== T.Material.prototype.onBeforeCompile
      )
        return;
      seen.add(mat);
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        const common = 'varying vec3 rwPosition,rwLamp;uniform float rwNight,rwHomes;\n';
        shader.vertexShader =
          common +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
 #include <project_vertex>
 vec4 rwLocal=vec4(transformed,1.);
 rwLamp=vec3(0.);
 #ifdef USE_INSTANCING
 rwLocal=instanceMatrix*rwLocal;
 #ifdef USE_INSTANCING_COLOR
 if(abs(rwLocal.z+190.48)<.1 && abs(instanceMatrix[1].y-2.85)<.01)rwLamp=vec3(.48,.22,.055);
 if(rwNight>0.){
   vec3 center=instanceMatrix[3].xyz;
   vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   if(center.z < -25. && ((size.x==2.85 && size.y==1.67)||(size.y==1.38 && size.z==2.)||(size.x==6. && size.y==1.))){
     // Stable per facade and per room, independent of LOD packing order.
     float building=fract(sin(dot(floor(center.xz*.1),vec2(13.3,17.2)))*1527.);
     float seed=fract(sin(dot(center,vec3(1.72,4.315,7.55)))*7192.);
     float threshold=.89*seed+.18*building;
     rwLamp=mix(vec3(1.,.49,.16),vec3(.78,.91,1.),step(.68,fract(seed*17.)))*smoothstep(threshold-.055,threshold+.035,rwHomes)*(.42+.6*fract(seed*29.));
   }
   if(size.x==1.16 && size.y==.16)rwLamp=vec3(2.,1.3,.6);
   if(size.y==.97 && size.x>8.)rwLamp=vec3(.67,.52,.33);
   if(size.y==.68 && size.x==3.51)rwLamp=vec3(1.2,.76,.29);
   if(size.y==.82 && size.x==.44)rwLamp=vec3(.27,.24,.15);
 }
 #endif
 #endif
 rwPosition=(modelMatrix*rwLocal).xyz;
 `,
          );
        shader.fragmentShader =
          common +
          `
 uniform vec4 rwBeams[2];
 float beam(vec3 p,vec4 lamp){
 vec2 delta=p.xz-lamp.xy;
 float distanceAlong=dot(delta,lamp.zw);
 float across=dot(delta,vec2(-lamp.w,lamp.z));
 float width=1.6+.115*max(0.,distanceAlong);
 return smoothstep(-1.,4.,distanceAlong)*(1.-smoothstep(9.,58.,distanceAlong))*(1.-smoothstep(.15,1.,abs(across)/width))*(1.-smoothstep(1.,3.6,abs(p.y-.6)));
 }
 ` +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
 if(rwNight>.001){
 vec3 p=rwPosition;
 float center=2000.*floor((p.x+1000.)/2000.)+(p.z<0.?-36.:36.);
 float edge=abs(abs(p.z)-7.5);
 float platform=(1.-smoothstep(29.,45.,abs(p.x-center)))*(1.-smoothstep(2.,6.,edge))*(1.-smoothstep(2.,3.4,abs(p.y-2.)));
 float strip=.64+.36*cos((p.x-center+2.8)*.6981317);
 float light=platform*(.22+strip*.61);
 float apron=1.-smoothstep(1.,10.,length(vec3(abs(p.x-center)-55.6,(p.y-2.)*1.4,edge*1.3)));
 light+=.32*apron;
 float streetZ=p.z+22.-70.*pow(sin(1.570796*smoothstep(190.,1000.,abs(mod(p.x+1000.,2000.)-1000.))),2.);
 float lampX=mod(p.x+12.5,25.)-12.5;
 float street=1.-smoothstep(1.,9.,length(vec3(lampX,p.y+1.8,streetZ)));
 float head=smoothstep(.25,.92,rwNight)*(beam(p,rwBeams[0])+beam(p,rwBeams[1]));
 vec3 glow=vec3(1.,.84,.61)*street*.73+vec3(1.,.91,.73)*light+vec3(1.,.94,.78)*head*1.28;
 if(abs(p.z+188.)<7. && abs(p.x-1860.)<75.)glow+=vec3(1.,.52,.19)*.41*(1.-smoothstep(1.,7.,abs(p.z+188.)));
 float reflection=pow(max(0.,cos((p.x-3.2)*.698)),8.)*platform;
 outgoingLight+=rwNight*(rwLamp+glow*(diffuseColor.rgb+.012)+reflection*vec3(.14,.1,.06));
 #ifdef STANDARD
 outgoingLight+=rwNight*metalnessFactor*vec3(.05,.037,.02)*max(0.,sin(p.x*.25+p.y*7.));
 #endif
 }
 #include <opaque_fragment>
 `,
          );
      };
    });
  }
  let count = 0;
  return {
    attach,
    beams,
    reset() {
      count = 0;
      for (const b of beams) b.set(-10000, 0, 1, 0);
    },
    front(x: number, z: number, yaw: number) {
      if (count < 2) beams[count++].set(x, z, Math.cos(yaw), -Math.sin(yaw));
    },
    count: () => count,
  };
}

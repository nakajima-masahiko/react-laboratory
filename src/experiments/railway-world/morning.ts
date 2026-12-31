import { daylight } from './day.ts';
import * as T from 'three';
export { levels, type Quality } from './quality.ts';
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function paint(w: number, h: number, fn: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  fn(canvas.getContext('2d')!);
  const m = new T.CanvasTexture(canvas);
  m.colorSpace = T.SRGBColorSpace;
  m.anisotropy = 4;
  return m;
}
const noise = `
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float field(vec2 p){return .57*noise(p)+.26*noise(2.3*p)+.12*noise(5.2*p)+.05*noise(12.*p);}
uniform vec3 lightDir,zenith,middle,haze,cloudColor,deep,wave;uniform float minute,night,daylight,clock;
`;
export function morning(world: T.Scene, quality: number) {
  const { u, values, sample, tint, fog } = daylight();
  const env = paint(512, 256, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 256);
    for (const [i, col] of ['#548bc3', '#9bc9ef', '#fff0d0', '#7b8392', '#313849'].entries())
      sky.addColorStop(i / 4, col);
    c.fillStyle = sky;
    c.fillRect(0, 0, 512, 256);
    const rand = random(8);
    for (let i = 0; i < 512; i += 8) {
      c.fillStyle = rand() > 0.6 ? '#354257' : '#8593a2';
      c.fillRect(i, 129 - rand() * 17, 8, 20);
      c.fillStyle = '#ffdaac';
      c.fillRect(i, 131, 5, 2);
    }
    c.fillStyle = '#fff9ec';
    c.fillRect(270, 91, 31, 38);
  });
  env.mapping = T.EquirectangularReflectionMapping;
  world.environment = env;
  world.environmentIntensity = 1.18;
  world.fog = new T.FogExp2(0xdce2eb, 0.00365);
  const sky = new T.Mesh(
    new T.SphereGeometry(1500, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: u,
      vertexShader: `
varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
varying vec3 v;
void main(){
 vec3 n=normalize(v);float d=length(n-lightDir);
 vec3 c=mix(haze,middle,smoothstep(-.015,.32,n.y));
 c=mix(c,zenith,smoothstep(.23,.93,n.y));
 vec2 uv=n.xz/(max(n.y,.0)+.035);
 vec2 drift=.46*vec2(sin((minute-420.)*.004363323),1.-cos((minute-420.)*.004363323))+vec2(.001*(clock-294.),0.);
 float cloud=smoothstep(.47,.77,field(uv*vec2(.85,2.8)+4.+drift)+.08*noise(uv*15.+drift));
 float stars=0.;
 if(daylight<.75){
   vec2 grid=n.xy*460.+n.z*91.;
   stars=smoothstep(.996,1.,hash(floor(grid)))*(1.-smoothstep(.05,.44,length(fract(grid)-.5)))*smoothstep(.05,.4,n.y);
 }
 c+=stars*.62*(1.-smoothstep(.12,.75,daylight));
 c=mix(c,cloudColor*(.87+.18*cloud),cloud*.63*smoothstep(.018,.27,n.y));
 vec3 radiance=mix(vec3(.57,.74,1.),mix(vec3(1.,.8,.44),vec3(1.,.57,.18),night),daylight);
 c=mix(c,mix(haze,vec3(1.,.83,.61),.55),.61*exp(-d*4.5)*daylight);
 float moon=(1.-smoothstep(.0,.12,daylight))*smoothstep(.06,.19,lightDir.y);
 float disc=1.-smoothstep(.025,.029,d+moon*.01);
 c+=radiance*((.07+.33*daylight)*exp(-d*16.)+disc*(daylight*.68+moon*.72));
 gl_FragColor=vec4(c,1.);
}`,
    }),
  );
  const water = new T.Mesh(
    new T.PlaneGeometry(4000, 4000),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        noise +
        `
varying vec3 p;
void main(){
 vec3 eye=normalize(p-cameraPosition);
 vec2 w=vec2(p.x*.58+p.z*.3,p.z-p.x*.32);
 float f=field(w*vec2(2.4,.42)+vec2(.43,.09)*clock);
 float r=noise(w*vec2(7.,.85)-clock*.56);
 float crossWave=noise(p.xz*vec2(.38,2.6)+vec2(clock*.37,-clock*.64));
 r=mix(r,crossWave,.29);
 float horizon=exp(min(0.,eye.y)*13.);
 float farSea=smoothstep(660.,1340.,length(cameraPosition-p));
 vec3 mirror=reflect(eye,vec3(0.,1.,0.));
 float along=max(0.,dot(normalize(eye.xz),normalize(lightDir.xz)));
 float glint=pow(along,90.)*exp(-abs(mirror.y-lightDir.y)*3.7);
 glint+=pow(max(0.,dot(mirror,lightDir)),110.)*.44;
 vec3 sea=mix(deep,wave,f);
 float shore=p.z-17.-70.*pow(sin(1.570796*smoothstep(190.,1000.,abs(mod(p.x+1000.,2000.)-1000.))),2.);
 sea+=vec3(-.034,.069,.036)*(1.-smoothstep(1.,95.,shore))*daylight;
 sea=mix(sea,cloudColor,.68*(1.-smoothstep(1.,6.,shore))*smoothstep(.42,.71,r));
 sea=mix(sea,mix(haze,middle,.21),horizon);
 sea+=vec3(.21,.19,.14)*(r-.46)*(.35+.65*daylight);
 vec3 shine=mix(vec3(.62,.73,.96),vec3(1.,.94,.74)-night*vec3(0.,.46,.95),daylight);
 sea+=vec3(.86,.92,.98)*smoothstep(.78,.94,f+.15*r)*daylight*.34;
 sea+=vec3(.32,.12,.022)*glint*night*daylight;
 sea=mix(sea,shine,clamp(glint*(.12+.88*smoothstep(.32,.68,f+r*.22))*(.46+.54*daylight),0.,1.));
 sea+=night*vec3(.6,.31,.12)*pow(max(0.,cos(p.x*.251+r*1.4)),16.)*exp(-.044*abs(shore))*smoothstep(.36,.63,f);
 sea=mix(sea,mix(haze,middle,.15),farSea*.97);
 gl_FragColor=vec4(sea,1.);
}`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  const sun = new T.DirectionalLight(0xffcb91, 3.95);
  sun.castShadow = quality > 0;
  const size = [0, 1024, 2048, 3072][quality];
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 27, bottom: -27, far: 260 });
  sun.shadow.bias = -0.00017;
  sun.shadow.normalBias = 0.019;
  sun.shadow.radius = 2;
  const ambient = new T.HemisphereLight(0xd0e3ff, 0xc4c1b8, 1.65);
  world.add(sky, water, sun, sun.target, ambient);
  const mist = world.fog;
  const ridgeColors = [0x78919b, 0xa5b2bc, 0xd2c9c4];
  const twilight = new T.Color(0x849ffe);
  let last = -1,
    distant = false;
  // Three irregular ridgelines, including a low headland on the open water side.
  const ranges = new T.Group();
  world.add(ranges);
  for (let j = 0; j < 3; j++) {
    const points: number[] = [],
      indices: number[] = [];
    const radius = 450 + j * 147;
    const rand = random(j + 8);
    for (let i = 0; i <= 640; i++) {
      const a = (i * Math.PI) / 320;
      const profile =
        Math.max(0, 0.32 - Math.sin(a)) * 0.165 +
        0.029 * Math.cos(9 * a + j * 3) +
        0.008 * Math.sin(a * 73 + j * 6) +
        0.004 * Math.sin(a * 141) +
        0.018 * Math.sin(a * 34 + j) +
        0.04 * Math.cos(a * 3 + j);
      const headland = Math.max(0, 1 - Math.abs(a - 1.32) / 0.3) + Math.max(0, 1 - Math.abs(a - 2.24) / 0.34);
      const height = Math.max(-32, radius * (profile + 0.038 * j + 0.13 * headland) + rand() * 6);
      const x = radius * Math.cos(a),
        z = radius * Math.sin(a);
      points.push(x, -32, z, x, height, z);
      const k = i * 2;
      if (i) indices.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setIndex(indices);
    const ridge = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        color: [0x78919b, 0xa5b2bc, 0xd2c9c4][j],
        side: T.DoubleSide,
        fog: false,
      }),
    );
    ranges.add(ridge);
  }
  return {
    env,
    u,
    update(x: number, z: number, time: number, camera: T.Camera, minute: number, vista = false) {
      if (minute !== last || distant !== vista) {
        distant = vista;
        last = minute;
        sample(minute);
        sun.color.copy(tint);
        sun.intensity = values[11];
        ambient.intensity = values[12];
        ambient.color.setHex(0xd0e3ff).lerp(twilight, u.night.value);
        mist.color.copy(fog);

        world.environmentIntensity = values[13];
        world.environmentRotation.y = ((19.48 - values[1]) * Math.PI) / 180;
        world.environmentRotation.z = ((values[2] - 10.43) * Math.PI) / 180;
        const blend = Math.min(1, Math.abs(minute - 420) / 120);
        for (let i = 0; i < 3; i++)
          (ranges.children[i] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>).material.color
            .setHex(ridgeColors[i])
            .lerp(fog, blend)
            .multiplyScalar(1 - blend * (0.76 - 0.27 * i))
            .lerp(fog, vista ? 0.35 : 0.0);
      }
      mist.density = (vista ? 0.00089 : 0.00365) * (1 + 0.55 * Math.max(0, 1 - Math.abs(minute - 300) / 100));
      if (vista) ranges.scale.set(2.28, 0.59, 2.28);
      else ranges.scale.setScalar(1);
      ranges.position.x = x;
      ranges.position.z = vista ? -230 : z;
      const focus = camera.position.x < x - 80 ? x - 67 : x;
      sun.position.set(focus, 0, z).addScaledVector(u.lightDir.value, 120);
      sun.target.position.set(focus, 0, z);
      sky.position.copy(camera.position);
      water.position.set(x, -5, 0);
      water.material.uniforms.clock.value = time;
    },
  };
}

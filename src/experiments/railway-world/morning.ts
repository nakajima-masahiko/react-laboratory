import * as T from 'three';
export const levels = ['Auto', 'Low', 'Standard', 'High', 'Ultra'] as const;
export type Quality = (typeof levels)[number];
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
const vec3 lightDir=vec3(.927,.181,.328);
`;
export function morning(world: T.Scene, quality: number) {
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
      vertexShader: `
varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
varying vec3 v;
void main(){
 vec3 n=normalize(v);float d=length(n-lightDir);
 vec3 c=mix(vec3(1.,.856,.734),vec3(.48,.735,.892),smoothstep(-.015,.32,n.y));
 c=mix(c,vec3(.137,.384,.648),smoothstep(.23,.93,n.y));
 vec2 uv=n.xz/(max(n.y,.0)+.035);
 float cloud=smoothstep(.47,.77,field(uv*vec2(.85,2.8)+4.)+.08*noise(uv*15.));
 c=mix(c,vec3(1.,.96,.92),cloud*.63*smoothstep(.018,.27,n.y));
 c=mix(c,vec3(1.,.83,.61),.61*exp(-d*4.5));
 gl_FragColor=vec4(c+vec3(1.,.78,.43)*(.4*exp(-d*16.)+.56*(1.-smoothstep(.027,.029,d))),1.);
}`,
    }),
  );
  const water = new T.Mesh(
    new T.PlaneGeometry(2600, 2600),
    new T.ShaderMaterial({
      uniforms: { clock: { value: 0 } },
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        noise +
        `
uniform float clock;varying vec3 p;
void main(){
 vec3 eye=normalize(p-cameraPosition);
 vec2 w=vec2(p.x*.58+p.z*.3,p.z-p.x*.32);
 float f=field(w*vec2(2.4,.42)+vec2(.43,.09)*clock);
 float r=noise(w*vec2(7.,.85)-clock*.56);
 float crossWave=noise(p.xz*vec2(.38,2.6)+vec2(clock*.37,-clock*.64));
 r=mix(r,crossWave,.29);
 float horizon=exp(min(0.,eye.y)*13.);
 float glint=pow(max(0.,dot(normalize(eye.xz),normalize(lightDir.xz))),70.);
 vec3 sea=mix(vec3(.115,.39,.48),vec3(.39,.7,.748),f);
 float shore=p.z-17.-70.*pow(sin(1.570796*smoothstep(190.,1000.,abs(mod(p.x+1000.,2000.)-1000.))),2.);
 sea+=vec3(-.034,.069,.036)*(1.-smoothstep(1.,95.,shore));
 sea=mix(sea,vec3(.88,.94,.91),.68*(1.-smoothstep(1.,6.,shore))*smoothstep(.42,.71,r));
 sea=mix(sea,vec3(.87,.856,.803),horizon);
 sea+=vec3(.21,.19,.14)*(r-.46);
 sea=mix(sea,vec3(1.,.91,.68),glint*(.37+.61*smoothstep(.36,.68,f+r*.22)));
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
  world.add(sky, water, sun, sun.target, new T.HemisphereLight(0xd0e3ff, 0xc4c1b8, 1.65));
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
      const height = radius * (profile + 0.038 * j) + rand() * 6;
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
    update(x: number, z: number, time: number, camera: T.Camera) {
      ranges.position.x = x;
      ranges.position.z = z;
      const focus = camera.position.x < x - 80 ? x - 67 : x;
      sun.position.set(focus + 111, 21.7, z + 39);
      sun.target.position.set(focus, 0, z);
      sky.position.copy(camera.position);
      water.position.set(x, -5, 0);
      water.material.uniforms.clock.value = time;
    },
  };
}

/** 夕方の砂浜、翼竜、影のGLSL。各組は [頂点, 断片] */
/** ノイズと空 */
const NOI = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}
const vec3 SUN=normalize(vec3(.42,.62,.60));
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(vec3(.93,.70,.44),vec3(.60,.70,.66),smoothstep(0.,.26,y));c=mix(c,vec3(.20,.42,.48),smoothstep(.2,.95,y));vec2 az=normalize(d.xz);float cl=smoothstep(.5,.78,fb(vec2(az.x*2.2+az.y*3.1+9.,y*13.+az.y*2.)))*smoothstep(.02,.1,y)*smoothstep(.55,.15,y);c=mix(c,vec3(1.,.86,.68),cl*.55);
float hl=.012+.035*fb(az*3.+5.)+.012*ns(az*22.+40.);c=mix(c,mix(vec3(.62,.55,.45),vec3(.36,.45,.44),.5),smoothstep(hl+.002,hl-.002,d.y)*.75);return c;}`;
/** 影の参照 */
const SH = `uniform sampler2DShadow sm;float shd(vec4 q,float b){vec3 p=q.xyz/q.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;float s=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)s+=texture(sm,vec3(p.xy+vec2(i,j)*1.1/2048.,p.z-b));return s/9.;}`;
const OUT = `vec3 tone(vec3 c){c=c*1.08;c=c/(1.+c*.22);return pow(c,vec3(1./2.2));}`;
export const OBJECT_SHADER = [
  `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in vec2 m;uniform mat4 vp,lp;out vec3 P,N,C;out vec2 M;out vec4 Q;void main(){P=p;N=n;C=c;M=m;Q=lp*vec4(p,1);gl_Position=vp*vec4(p,1);}`,
  NOI +
    SH +
    OUT +
    `in vec3 P,N,C;in vec2 M;in vec4 Q;uniform vec3 eye;uniform float al;out vec4 o;void main(){vec3 v=normalize(eye-P),n=normalize(N);if(dot(n,v)<0.)n=-n;vec3 c=pow(C,vec3(2.2));float mt=floor(M.x+.5);
if(mt==2.){vec2 q=vec2(P.x*1.+P.z*.7,P.y);float k=ns(vec2(M.y,0.)+N.xy*26.+N.z*17.);c*=.78+.44*k;}
if(mt==1.){float st=sin(M.y*6.2832);c*=.9+.13*st;}
float s=shd(Q,.0022),d=dot(n,SUN);vec3 L=vec3(3.1,2.45,1.75);vec3 am=mix(vec3(.62,.44,.28),vec3(.50,.62,.68),n.y*.5+.5)*.72;vec3 r=c*(am+L*max(d,0.)*s);
if(mt==1.)r+=c*vec3(1.35,.62,.36)*L*max(-d,0.)*.55;
float fr=pow(1.-max(dot(n,v),0.),3.);r+=fr*vec3(.9,.75,.55)*(mt==2.?.16:.07);
vec3 h=normalize(v+SUN);r+=L*pow(max(dot(n,h),0.),mt==3.?120.:28.)*s*(mt==3.?1.2:mt==2.?.015:.05);
o=vec4(tone(r),al);}`,
] as const;
export const DEPTH_SHADER = [
  `layout(location=0)in vec3 p;uniform mat4 lp;void main(){gl_Position=lp*vec4(p,1);}`,
  `void main(){}`,
] as const;
export const SCENE_SHADER = [
  `out vec2 x;void main(){x=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(x,1,1);}`,
  NOI +
    SH +
    OUT +
    `in vec2 x;uniform mat4 iv,vp,lp;uniform vec3 eye;uniform float tm;out vec4 o;
float el(vec2 p,vec2 c,vec2 r){return smoothstep(1.,.55,length((p-c)/r));}
void main(){vec4 a=iv*vec4(x,1,1);vec3 d=normalize(a.xyz/a.w-eye);if(d.y>-.0004){o=vec4(tone(sky(d)),1);gl_FragDepth=.99999;return;}
float t=-eye.y/d.y;vec3 p=eye+d*t;float fw=t*.0016/max(.06,-d.y);
float r=fb(p.xz*vec2(.9,1.4)),rp=sin(p.x*9.+fb(p.xz*1.3)*9.+p.z*1.5);float fine=ns(p.xz*60.)*smoothstep(.03,.0,fw);
vec3 c=mix(vec3(.60,.44,.28),vec3(.42,.31,.21),r);c*=.96+.05*rp*smoothstep(.12,.0,fw)+.14*(fine-.4);
float sh=-5.2+.7*(fb(vec2(p.x*.25,2.))-.5)*4.+.12*sin(tm*.8+p.x*.4);float wet=smoothstep(sh+2.2,sh,p.z);c*=1.-.42*wet;
float w=smoothstep(sh+.06,sh-.06,p.z);float s=shd(lp*vec4(p,1),.0012);vec3 lit=c*(vec3(.52,.5,.46)+vec3(1.9,1.5,1.07)*s);
for(int i=0;i<2;i++){float q=i==0?1.:-1.;lit*=1.-.45*el(p.xz,vec2(.12,.285*q),vec2(.075,.06));lit*=1.-.38*el(p.xz,vec2(-.2,.165*q),vec2(.12,.05));}
float ln=smoothstep(.012+fw,.006,abs(p.z-1.15));float mj=abs(fract(p.x+.5)-.5),tk=smoothstep(.012+fw,.006,mj)*step(abs(p.z-1.15),.1);lit=mix(lit,vec3(.95,.9,.8),max(ln*.5,tk)*.75*step(-1.02,p.x));
vec2 wv=vec2(fb(p.xz*vec2(1.2,3.)+tm*.25)-.5,fb(p.xz*vec2(1.5,3.4)-tm*.2+9.)-.5)*.12;vec3 rf=reflect(d,normalize(vec3(wv.x,1.,wv.y)));vec3 wc=mix(vec3(.05,.17,.19),sky(rf),.25+.75*pow(1.-max(-d.y,0.),4.));float fo=smoothstep(.16,0.,abs(p.z-sh+.05))*(.5+.5*ns(p.xz*14.));lit=mix(lit,wc,w);lit=mix(lit,vec3(1.,.93,.82),fo*.7);lit+=wet*(1.-w)*sky(rf)*.16;
float f=1.-exp(-t*.016);lit=mix(lit,sky(normalize(vec3(d.x,.012,d.z))),f);o=vec4(tone(lit),1);vec4 q=vp*vec4(p,1);gl_FragDepth=clamp(q.z/q.w*.5+.5,0.,.99999);}`,
] as const;

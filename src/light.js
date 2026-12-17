// Polar light field. The slow envelope, rays and inner folds share a continuous phase.
const fieldShader = `
precision highp float;
uniform vec2 size;
uniform float time, energy, shift;
float sq(float x){return x*x;}
float petal(float a,float t) {
  return .11*sin(3.*a+t)+.095*cos(5.*a-.73*t)+.06*sin(2.*a-1.6*t)+.04*cos(8.*a+t*.41);
}
void main() {
  vec2 p=(gl_FragCoord.xy-size*.5)/min(size.y,size.x*.81)*2.;
  p.x*=.86;
  float t=time;
  p+=.045*vec2(sin(t+3.*p.y),cos(t*.8+3.*p.x));
  float r=length(p);
  float a=atan(p.y,p.x);
  float bend=a+.14*sin(4.*r-t)+.1*sin(3.*a+.4*t);
  float core=.47+petal(bend,t)+.04*energy;
  float fan=sin(13.*bend+t)+.72*sin(21.*bend-.6*t)+.43*sin(35.*bend+.8*t);
  float rays=pow(max(0.,.48+.23*fan),5.);
  float reach=core+.14+.12*pow(.5+.5*sin(9.*bend+t*.72),4.)+rays*(.68+.19*energy);
  float light=1.-smoothstep(core-.17,reach+.16,r);
  float halo=exp(-sq(r/(.62+.1*cos(3.*a+t))));
  float edge=exp(-sq((r-core*.85)/.022))*.18+exp(-sq((r-core*.85)/.065))*.22;
  float inner=.23+petal(a+.4*r,-t*.77)*.51+.08*cos(a+t*.8);
  float fold=exp(-sq((r-inner)/.027))*.26+exp(-sq((r-inner)/.08))*.25;
  float band=p.y+.17*sin(a+.7*t)*r+.08*sin(t*.4);
  vec3 c=mix(vec3(.96,.034,.07),vec3(1.,.51,.018),smoothstep(.0,.48,band));
  c=mix(c,vec3(.78,1.,.015),smoothstep(.28,.65,band));
  float f=length(p+vec2(.10*sin(t*.8),.04*cos(t)));
  c=mix(vec3(.92,.03,.77),c,smoothstep(.04,.44,f+.055*sin(a*3.+t)));
  float angle=shift*3.4+.12*sin(t*.71);
  vec3 axis=vec3(.57735027);
  c=max(vec3(0.),c*cos(angle)+cross(axis,c)*sin(angle)+axis*dot(axis,c)*(1.-cos(angle)));
  c+=vec3(.48,.58,.65)*(edge+fold)+.22*vec3(.3,.4,1.)*exp(-sq((r-inner)/.13));
  c*=.81*light+.22*halo+.085*rays*light;
  c*=1.-smoothstep(.68,1.08,abs(p.y));
  c*=1.-smoothstep(.68,1.0,abs(gl_FragCoord.x/size.x*2.-1.));
  gl_FragColor=vec4(vec3(.061)+c*.83,1.);
}`
function createLight(c) {
  const gl = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, code] of [
    [gl.VERTEX_SHADER, 'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}'],
    [gl.FRAGMENT_SHADER, fieldShader],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program, 'pos')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
  const loc = (name) => gl.getUniformLocation(program, name)
  const [size, time, energy, shift] = ['size', 'time', 'energy', 'shift'].map(loc)
  return {
    draw(t, level, hue) {
      gl.viewport(0, 0, c.width, c.height)
      gl.uniform2f(size, c.width, c.height)
      gl.uniform1f(time, t)
      gl.uniform1f(energy, level)
      gl.uniform1f(shift, hue)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}
// Canvas fallback for hardware acceleration disabled in Spotify.
function softLight(c) {
  const ctx = c.getContext('2d')
  return {
    draw(t, level, hue) {
      const w = c.width,
        h = c.height,
        s = Math.min(w * 0.8, h)
      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.translate(w / 2, h / 2)
      ctx.scale(s * 0.61, s * 0.5)
      const g = ctx.createLinearGradient(0, -0.7, 0, 0.7)
      ;['#bde51b', '#ff8810', '#f50a37', '#fa0bc9', '#ff3130', '#bb0709'].forEach((col, i) =>
        g.addColorStop(i / 5, col),
      )
      ctx.fillStyle = g
      for (let j = 0; j < 16; j++) {
        ctx.beginPath()
        for (let i = 0; i < 320; i++) {
          const a = (i * Math.PI) / 160
          const r =
            0.31 +
            0.018 * j +
            0.096 * Math.sin(3 * a + t) +
            0.058 * Math.cos(5 * a - t) +
            0.05 * level +
            0.025 * j * Math.pow(0.5 + 0.5 * Math.sin(14 * a + 0.5 * t), 14)
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        ctx.closePath()
        ctx.globalAlpha = 0.13
        ctx.fill()
      }
      ctx.restore()
      c.style.filter = 'blur(12px) hue-rotate(' + hue * 180 + 'deg)'
    },
    dispose() {},
  }
}

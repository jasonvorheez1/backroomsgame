// VisualWorks post pipeline: HDR scene target (MSAA) -> GPU eye adaptation -> restrained bloom -> exposure, neutral
// tone map, level grade, subtle grain. No chromatic aberration, no sharpening, no heavy vignette. Can be bypassed
// entirely (post.enabled = false) to judge raw material + lighting quality.
import * as THREE from 'three';

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const sm = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const LUM_FRAG = `
uniform sampler2D tHDR; uniform sampler2D tPrev; uniform float dt; uniform float speed; uniform float first;
varying vec2 vUv;
void main(){
  float s = 0.0, wsum = 0.0;
  for (int y = 0; y < 10; y++) for (int x = 0; x < 10; x++) {
    vec2 p = (vec2(float(x), float(y)) + 0.5) / 10.0;
    float cw = 1.0 - 0.6 * length(p - 0.5);                  // centre-weighted metering
    vec3 c = texture2D(tHDR, p).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    s += log(max(l, 1e-3) + 1e-3) * cw; wsum += cw;
  }
  float avg = exp(s / wsum);
  float prev = texture2D(tPrev, vec2(0.5)).r;
  float k = first > 0.5 ? 1.0 : 1.0 - exp(-dt * speed * (avg > prev ? 2.2 : 0.9)); // pupils close faster than they open
  gl_FragColor = vec4(mix(prev, avg, k), 0., 0., 1.);
}`;
const BRIGHT_FRAG = `
uniform sampler2D tHDR; uniform sampler2D tAdapt; uniform float exposure; uniform float threshold;
varying vec2 vUv;
void main(){
  float a = texture2D(tAdapt, vec2(0.5)).r;
  float ex = exposure * pow(clamp(0.18 / max(a, 0.02), 0.45, 3.2), 0.65);
  vec3 c = texture2D(tHDR, vUv).rgb * ex;
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp((l - threshold) / max(threshold, 1e-3), 0.0, 1.0); soft *= soft;
  gl_FragColor = vec4(c * soft, 1.);
}`;
const BLUR_FRAG = `
uniform sampler2D tex; uniform vec2 dir;
varying vec2 vUv;
void main(){
  vec3 s = texture2D(tex, vUv).rgb * 0.2270270270;
  s += (texture2D(tex, vUv + dir * 1.3846153846).rgb + texture2D(tex, vUv - dir * 1.3846153846).rgb) * 0.3162162162;
  s += (texture2D(tex, vUv + dir * 3.2307692308).rgb + texture2D(tex, vUv - dir * 3.2307692308).rgb) * 0.0702702703;
  gl_FragColor = vec4(s, 1.);
}`;
const COMP_FRAG = `
uniform sampler2D tHDR; uniform sampler2D tAdapt; uniform sampler2D tBloomA; uniform sampler2D tBloomB;
uniform float exposure; uniform float bloom; uniform float grain; uniform float time; uniform float vignette;
uniform vec3 lift; uniform vec3 gain; uniform float sat; uniform float contrast; uniform float autoExp;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float a = texture2D(tAdapt, vec2(0.5)).r;
  // key 0.18 -> mid grey; clamp so a dark room stays dark and a bright room stays bright (no full auto-exposure)
  float adapt = clamp(0.18 / max(a, 0.02), 0.45, 3.2);
  float ex = exposure * mix(1.0, pow(adapt, 0.65), autoExp);
  vec3 c = texture2D(tHDR, vUv).rgb * ex;
  vec3 b = (texture2D(tBloomA, vUv).rgb + texture2D(tBloomB, vUv).rgb) * bloom;
  c += b;
  // grade (linear): lift shadows toward a tint, gain highlights, gentle contrast around mid grey, desaturate
  c = c * gain + lift * (1.0 - clamp(c, 0.0, 1.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, sat);
  c = max(vec3(0.0), (c - 0.18) * contrast + 0.18);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // grain after display transform, weighted to mid-tones and kept very small
  float n = h(vUv * 1024.0 + fract(time) * 91.7) - 0.5;
  float lum = dot(gl_FragColor.rgb, vec3(0.333));
  gl_FragColor.rgb += n * grain * (1.0 - abs(lum - 0.4) * 1.3);
  vec2 q = vUv - 0.5; gl_FragColor.rgb *= 1.0 - vignette * dot(q, q) * 1.6;
}`;

export function createPost(renderer) {
  const post = {
    enabled: true, exposure: 1.0, bloom: 0.1, bloomThreshold: 1.5, grain: 0.012, vignette: 0.12, autoExposure: 1,
    grade: { lift: [0.004, 0.004, 0.002], gain: [1, 1, 1], sat: 0.92, contrast: 1.04 }, bloomOn: true, scale: 1,
  };
  const type = THREE.HalfFloatType;
  let hdr, bA, bB, cA, cB, adaptA, adaptB, first = 1, W = 2, H = 2;
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
  const lumMat = sm(LUM_FRAG, { tHDR: { value: null }, tPrev: { value: null }, dt: { value: 0.016 }, speed: { value: 1.6 }, first: { value: 1 } });
  const brightMat = sm(BRIGHT_FRAG, { tHDR: { value: null }, tAdapt: { value: null }, exposure: { value: 1 }, threshold: { value: 1.5 } });
  const blurMat = sm(BLUR_FRAG, { tex: { value: null }, dir: { value: new THREE.Vector2() } });
  const compMat = sm(COMP_FRAG, {
    tHDR: { value: null }, tAdapt: { value: null }, tBloomA: { value: null }, tBloomB: { value: null }, exposure: { value: 1 }, bloom: { value: 0.1 },
    grain: { value: 0.01 }, time: { value: 0 }, vignette: { value: 0.1 }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) },
    sat: { value: 1 }, contrast: { value: 1 }, autoExp: { value: 1 },
  });
  quad.frustumCulled = false;
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); };

  post.resize = (w, h) => {
    W = Math.max(2, Math.floor(w)); H = Math.max(2, Math.floor(h));
    [hdr, bA, bB, cA, cB].forEach((t) => t?.dispose());
    hdr = new THREE.WebGLRenderTarget(W, H, { type, samples: 4, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    bA = rt(W >> 1, H >> 1); bB = rt(W >> 1, H >> 1); cA = rt(W >> 2, H >> 2); cB = rt(W >> 2, H >> 2);
    if (!adaptA) { adaptA = rt(1, 1, { depthBuffer: false }); adaptB = rt(1, 1, { depthBuffer: false }); }
    first = 1;
  };
  post.reset = () => { first = 1; };

  post.render = (scene, camera, dt, t) => {
    if (!post.enabled) {
      renderer.setRenderTarget(null); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = post.exposure;
      renderer.render(scene, camera); return;
    }
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(scene, camera);
    // eye adaptation (ping-pong 1x1)
    lumMat.uniforms.tHDR.value = hdr.texture; lumMat.uniforms.tPrev.value = adaptA.texture;
    lumMat.uniforms.dt.value = Math.min(dt, 0.1); lumMat.uniforms.first.value = first; first = 0;
    pass(lumMat, adaptB); [adaptA, adaptB] = [adaptB, adaptA];
    let bloomOn = post.bloomOn && post.bloom > 0;
    if (bloomOn) {
      brightMat.uniforms.tHDR.value = hdr.texture; brightMat.uniforms.tAdapt.value = adaptA.texture;
      brightMat.uniforms.exposure.value = post.exposure * 0.9; brightMat.uniforms.threshold.value = post.bloomThreshold;
      pass(brightMat, bA);
      blurMat.uniforms.tex.value = bA.texture; blurMat.uniforms.dir.value.set(1 / (W >> 1), 0); pass(blurMat, bB);
      blurMat.uniforms.tex.value = bB.texture; blurMat.uniforms.dir.value.set(0, 1 / (H >> 1)); pass(blurMat, bA);
      blurMat.uniforms.tex.value = bA.texture; blurMat.uniforms.dir.value.set(2 / (W >> 2), 0); pass(blurMat, cA);
      blurMat.uniforms.tex.value = cA.texture; blurMat.uniforms.dir.value.set(0, 2 / (H >> 2)); pass(blurMat, cB);
    }
    const u = compMat.uniforms;
    u.tHDR.value = hdr.texture; u.tAdapt.value = adaptA.texture; u.tBloomA.value = bA.texture; u.tBloomB.value = cB.texture;
    u.exposure.value = post.exposure; u.bloom.value = bloomOn ? post.bloom : 0; u.grain.value = post.grain; u.vignette.value = post.vignette;
    u.time.value = t; u.autoExp.value = post.autoExposure;
    u.lift.value.set(...post.grade.lift); u.gain.value.set(...post.grade.gain); u.sat.value = post.grade.sat; u.contrast.value = post.grade.contrast;
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
    pass(compMat, null);
  };
  post.adaptation = () => null;
  return post;
}

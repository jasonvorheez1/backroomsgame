// One shared shader patch for every VisualWorks material (so there is a single compiled program per feature set).
// Adds, on top of three's PBR pipeline:
//   - world-space macro tone variation (kills visible texture tiling)
//   - environment response: wetness, frost, flood line (driven by shared uniforms)
//   - cached indirect light: analytic bounce from the nearest 24 fixtures + sky/ground probe, no extra passes
//   - analytic ambient occlusion for wall/floor/ceiling corners
import * as THREE from 'three';

export const MAX_LAMPS = 24;
export const U = {
  lamps: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  lampCol: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3(1, 1, 1)) },
  lampN: { value: 0 },
  room: { value: new THREE.Vector4(-8, -8, 8, 8) },     // minX, minZ, maxX, maxZ of the current room shell
  env: { value: new THREE.Vector4(2.7, 0, 0, -99) },     // ceilingH, wet, frost, floodY
  sky: { value: new THREE.Color(0.1, 0.1, 0.1) },        // light bounced down from the ceiling plane
  ground: { value: new THREE.Color(0.1, 0.1, 0.1) },     // light bounced up from the floor
  bounce: { value: 1 },
  time: { value: 0 },
};

const VERT_PARS = 'varying vec3 vVwPos;\n';
const VERT_MAIN = `
  vec4 vwp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    vwp = instanceMatrix * vwp;
  #endif
  vVwPos = (modelMatrix * vwp).xyz;
`;
const FRAG_PARS = `
varying vec3 vVwPos;
uniform vec4 uVwLamps[${MAX_LAMPS}];
uniform vec3 uVwLampCol[${MAX_LAMPS}];
uniform int uVwLampN;
uniform vec4 uVwRoom;
uniform vec4 uVwEnv;
uniform vec3 uVwSky;
uniform vec3 uVwGround;
uniform float uVwBounce;
float vwHash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vwNoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vwHash(i), vwHash(i + vec3(1,0,0)), f.x), mix(vwHash(i + vec3(0,1,0)), vwHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vwHash(i + vec3(0,0,1)), vwHash(i + vec3(1,0,1)), f.x), mix(vwHash(i + vec3(0,1,1)), vwHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
const AFTER_MAP = `
  float vwMacro = vwNoise(vVwPos * 0.37) * 0.6 + vwNoise(vVwPos * 1.3 + 11.0) * 0.4;
  diffuseColor.rgb *= 0.88 + 0.24 * vwMacro;
`;
const AFTER_ROUGH = `
  {
    float vwLow = smoothstep(0.9, 0.0, vVwPos.y);
    float wetMask = clamp(uVwEnv.y * (0.35 + 0.9 * vwMacro) * (0.4 + 0.6 * vwLow), 0.0, 1.0);
    float under = step(vVwPos.y, uVwEnv.w);
    wetMask = max(wetMask, under);
    diffuseColor.rgb *= 1.0 - 0.3 * wetMask;
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.12), wetMask * 0.85);
    float frost = clamp(uVwEnv.z * (0.4 + 0.9 * vwNoise(vVwPos * 6.0)), 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.86, 0.92), frost * 0.6);
    roughnessFactor = mix(roughnessFactor, 0.55, frost);
  }
`;
const AFTER_LIGHTS = `
  {
    vec3 vwN = inverseTransformDirection(normal, viewMatrix);
    vec3 vwLight = vec3(0.0);
    for (int i = 0; i < ${MAX_LAMPS}; i++) {
      if (i >= uVwLampN) break;
      vec3 d = uVwLamps[i].xyz - vVwPos;
      float d2 = dot(d, d);
      vec3 L = d * inversesqrt(d2 + 1e-4);
      float w = 0.5 + 0.5 * dot(vwN, L);
      vwLight += uVwLampCol[i] * (uVwLamps[i].w / (d2 + 3.0)) * w * w;
    }
    vwLight += mix(uVwGround, uVwSky, 0.5 + 0.5 * vwN.y);
    float vert = 1.0 - abs(vwN.y);
    float aoV = mix(0.5, 1.0, smoothstep(0.0, 0.5, vVwPos.y)) * mix(0.72, 1.0, smoothstep(0.0, 0.3, uVwEnv.x - vVwPos.y));
    float ed = min(min(vVwPos.x - uVwRoom.x, uVwRoom.z - vVwPos.x), min(vVwPos.z - uVwRoom.y, uVwRoom.w - vVwPos.z));
    float aoH = mix(0.5, 1.0, smoothstep(0.0, 0.7, ed));
    float vwAO = mix(1.0, aoV, vert) * mix(1.0, aoH, abs(vwN.y) * step(0.5, uVwRoom.z - uVwRoom.x));
    reflectedLight.indirectDiffuse += vwLight * uVwBounce * BRDF_Lambert(material.diffuseColor) * vwAO;
    reflectedLight.indirectSpecular *= vwAO;
  }
`;

export function patchMaterial(m) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uVwLamps = U.lamps; shader.uniforms.uVwLampCol = U.lampCol; shader.uniforms.uVwLampN = U.lampN;
    shader.uniforms.uVwRoom = U.room; shader.uniforms.uVwEnv = U.env; shader.uniforms.uVwSky = U.sky;
    shader.uniforms.uVwGround = U.ground; shader.uniforms.uVwBounce = U.bounce;
    shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_MAIN);
    shader.fragmentShader = FRAG_PARS + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + AFTER_MAP)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + AFTER_ROUGH)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + AFTER_LIGHTS);
  };
  m.customProgramCacheKey = () => 'vw1';
  return m;
}

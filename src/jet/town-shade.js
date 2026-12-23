// Downtown's own light, shared by every material: how high the shadow of the buildings reaches at any spot, and the pools
// of light under the street lamps. The uniforms live in hazeUniforms, so whatever takes our haze can use them.
//   GLSL: townSh(vec3 world) 0 shaded .. 1 sunlit;   townLamp(vec2 xz) 0 .. 1;   both cost nothing away from the city map
import * as THREE from 'three';
export const townUniforms = { uTown: { value: new THREE.Vector4(0, 0, 0, 0) }, uTownM: { value: null }, uTownS: { value: null } };
export const TOWN = /* glsl */`
uniform vec4 uTown; uniform sampler2D uTownM, uTownS;
vec2 townUV(vec2 p){ vec2 q=p-uTown.xy; return q-4096.*floor(q/4096.+.5); }
float townSh(vec3 p){ if(uTown.z<.5) return 1.; vec2 q=townUV(p.xz)/vec2(1024.,640.)+.5; if(any(lessThan(q,vec2(.002)))||any(greaterThan(q,vec2(.998)))) return 1.; return smoothstep(-1.4,1.4,p.y-textureLod(uTownS,q,0.).r); }
float townLamp(vec2 p){ if(uTown.z<.5) return 0.; vec2 q=townUV(p)/vec2(1024.,640.)+.5; if(any(lessThan(q,vec2(.002)))||any(greaterThan(q,vec2(.998)))) return 0.; return textureLod(uTownM,q,0.).b; }
`;

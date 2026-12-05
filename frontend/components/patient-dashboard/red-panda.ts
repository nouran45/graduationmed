import * as THREE from 'three';
import type { CompanionState } from '@/lib/patient-dashboard/health';

// The front-facing portrait supplies the fur and markings. Depth and local
// deformation give the muzzle, chest, head and tail separate movement.
export function createPanda(scarf: string, onReady: () => void, onError: () => void) {
  const geometry = new THREE.PlaneGeometry(1.96, 2.03, 96, 112);
  const texture = new THREE.TextureLoader().load('/models/sage-poster.webp', onReady, undefined, onError);
  texture.colorSpace = THREE.SRGBColorSpace;
  const uniforms = {
    portrait: { value: texture },
    scarf: { value: new THREE.Color(scarf) },
    breath: { value: 0 }, blink: { value: 0 }, lean: { value: 0 },
    look: { value: 0 }, greet: { value: 0 }, sway: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: `
      varying vec2 imageUV;
      uniform float breath, blink, lean, look, greet, sway;
      float oval(vec2 p, vec2 center, vec2 radii) {
        vec2 q = (p-center)/radii;
        return exp(-dot(q,q)*1.7);
      }
      void main() {
        imageUV = uv;
        vec3 p = position;
        float head = smoothstep(.40,.70,uv.y);
        float chest = oval(uv,vec2(.52,.37),vec2(.34,.32));
        float tail = oval(uv,vec2(.32,.18),vec2(.32,.19));
        p.z += .22*chest + .18*head + .14*tail
             + .16*oval(uv,vec2(.57,.63),vec2(.24,.17));
        p.x += head*(look*.033 + lean*.49*(uv.y-.49)) + tail*sway*.020;
        p.y += chest*breath*.011 + head*(greet*.048-lean*.06);
        vec2 leftEye = vec2(.447,.646), rightEye = vec2(.634,.681);
        p.y -= blink*1.68*((uv.y-leftEye.y)*oval(uv,leftEye,vec2(.051,.039))
                          +(uv.y-rightEye.y)*oval(uv,rightEye,vec2(.051,.039)));
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 imageUV;
      uniform sampler2D portrait;
      uniform vec3 scarf;
      void main() {
        vec4 pixel=texture2D(portrait,imageUV);
        if(pixel.a<.01) discard;
        float green=smoothstep(.003,.065,pixel.g-pixel.b)
                  *smoothstep(-.015,.025,pixel.g-pixel.r)
                  *(1.-smoothstep(.50,.54,imageUV.y))*smoothstep(.20,.28,imageUV.y);
        vec3 cloth=scarf/max(.001,dot(scarf,vec3(.2126,.7152,.0722)));
        pixel.rgb=mix(pixel.rgb,cloth*dot(pixel.rgb,vec3(.2126,.7152,.0722)),green*.72);
        gl_FragColor=pixel;
        #include <colorspace_fragment>
      }`
  });
  const root = new THREE.Mesh(geometry, material);
  root.position.y = 1.02;
  return {
    root,
    pose(time: number, state: CompanionState, pointer: number, sinceHello: number) {
      const calm = state === 'gentle';
      uniforms.breath.value = Math.sin(time*(calm ? 1.4 : 2));
      uniforms.lean.value = THREE.MathUtils.lerp(uniforms.lean.value, calm ? .16 : .025, .12);
      uniforms.look.value = THREE.MathUtils.lerp(uniforms.look.value, pointer, .12);
      uniforms.sway.value = Math.sin(time * .8);
      uniforms.blink.value = Math.max(0, 1 - Math.abs(time % 4.7 - 4.48) / .12);
      const hello = Math.max(0, 1 - sinceHello / 1.35);
      uniforms.greet.value = hello * Math.sin(sinceHello * 12);
      root.rotation.y = uniforms.look.value * .095;
      root.rotation.z = hello * Math.sin(sinceHello*8)*.045;
      root.position.y = 1.02 + (state === 'encouraging' ? .012*(1-Math.cos(time*2)) : 0);
    },
    dispose() { geometry.dispose(); material.dispose(); texture.dispose(); }
  };
}

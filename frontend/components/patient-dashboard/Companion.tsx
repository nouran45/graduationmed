"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { CompanionState } from "@/lib/patient-dashboard/health";
type Props = { state: CompanionState };
export default function Companion({ state }: Props) {
  const mode = useRef(state);
  mode.current = state;
  const traveller = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const reset = useRef<() => void>(() => {});
  const play = useRef<(name: string) => void>(() => {});
  const pauseAnimation = useRef<(paused: boolean) => void>(() => {});
  const [paused, setPaused] = useState(false);
  const [clips, setClips] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let model: THREE.Group | undefined;
    let mixer: THREE.AnimationMixer | undefined;
    let active: THREE.AnimationAction | undefined;
    let frame = 0, previous = 0, frozen = false, elapsed = 0;
    const actions = new Map<string, THREE.AnimationAction>();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    setClips([]); setPaused(motion.matches); frozen = motion.matches;
    let renderer: THREE.WebGLRenderer;
    setStatus("loading");
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setStatus("error");
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    const canvas = renderer.domElement;
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y";
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Sage, your 3D companion. Drag or use left and right arrow keys to rotate.");
    el.appendChild(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
    camera.position.set(0, 0.05, 4.5);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x91a393, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(-3, 4, 5); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 1);
    fill.position.set(3, 2, -2); scene.add(fill);
    const controls = new OrbitControls(camera, canvas);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minPolarAngle = Math.PI / 2 - 0.25;
    controls.maxPolarAngle = Math.PI / 2 + 0.25;
    controls.target.set(0, 0, 0);
    controls.update(); controls.saveState();
    const render = () => { if (!disposed) renderer.render(scene, camera); };
    const tick = (now: number) => {
      frame = 0;
      if (disposed || frozen || document.hidden) return;
      const delta = previous ? Math.min((now - previous) / 1000, .05) : 0;
      elapsed += delta;
      mixer?.update(delta);
      if (traveller.current) {
        const lane = traveller.current.parentElement?.clientWidth || 240;
        const span = Math.max(0, lane - 200);
        const travel = mode.current === 'encouraging' ? (Math.sin(elapsed * .16) + 1) / 2 : .5;
        const hop = mode.current === 'encouraging' ? Math.abs(Math.sin(elapsed * 2)) * 15 : 0;
        traveller.current.style.transform = `translate(${span * travel}px, ${-hop}px)`;
      }
      previous = now; render(); frame = requestAnimationFrame(tick);
    };
    const schedule = () => { previous = 0; if (!frame && !frozen && !document.hidden && !disposed) frame = requestAnimationFrame(tick); };
    const suspend = () => { cancelAnimationFrame(frame); frame = 0; previous = 0; };
    pauseAnimation.current = value => { frozen = value; value ? suspend() : schedule(); };
    const visibility = () => { document.hidden ? suspend() : schedule(); };
    const motionChanged = () => { setPaused(motion.matches); pauseAnimation.current(motion.matches); };
    document.addEventListener('visibilitychange', visibility);
    motion.addEventListener('change', motionChanged);
    play.current = name => {
      const next = actions.get(name); if (!next) return;
      next.reset().setLoop(name === 'Wave' ? THREE.LoopOnce : THREE.LoopRepeat, name === 'Wave' ? 1 : Infinity);
      next.clampWhenFinished = name === 'Wave'; next.enabled = true;
      if (active && active !== next) active.fadeOut(.2);
      next.fadeIn(.2).play(); active = next;
      if (frozen) { mixer?.update(0); render(); } else schedule();
    };
    controls.addEventListener("change", render);
    const resize = () => {
      const width = el.clientWidth, height = el.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      // Keep the full character visible even in narrow dashboard cards.
      camera.position.setLength(Math.max(4.5, 2.9 / camera.aspect));
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false); render();
    };
    const observer = new ResizeObserver(resize); observer.observe(el);
    const release = (root: THREE.Object3D) => {
      const textures = new Set<THREE.Texture>();
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          Object.values(material).forEach((value) => { if (value instanceof THREE.Texture) textures.add(value); });
          material.dispose();
        });
      });
      textures.forEach((texture) => { const source = texture.source.data; texture.dispose(); if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) source.close(); });
    };
    reset.current = () => { controls.reset(); if (model) model.rotation.y = 0; resize(); };
    const keyboard = (event: KeyboardEvent) => {
      if (!model || !["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "Home") reset.current();
      else { model.rotation.y += event.key === "ArrowLeft" ? -0.15 : 0.15; render(); }
    };
    canvas.addEventListener("keydown", keyboard);
    let pointerStart: {x: number; y: number} | undefined;
    const pointerDown = (e: PointerEvent) => { pointerStart = { x: e.clientX, y: e.clientY }; };
    const pointerUp = (e: PointerEvent) => {
      if (!frozen && pointerStart && Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)<5) {
        const rect=canvas.getBoundingClientRect(); const ray=new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);
        if(model && ray.intersectObject(model,true).length) play.current('Wave');
      }
      pointerStart=undefined;
    };
    canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointerup',pointerUp);
    const contextLost = (event: Event) => { event.preventDefault(); if (!disposed) setStatus("error"); };
    canvas.addEventListener("webglcontextlost", contextLost);
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 30000);
    (async () => {
      try {
        const response = await fetch("/models/character-01.glb?v=rig2", { signal: abort.signal });
        if (!response.ok) throw new Error("Model download failed");
        const bytes = await response.arrayBuffer();
        if (disposed) return;
        const gltf = await new GLTFLoader().parseAsync(bytes, "/models/");
        if (disposed) { release(gltf.scene); return; }
        model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        if (!Number.isFinite(size.y) || size.y <= 0) { release(model); model = undefined; throw new Error("Invalid model"); }
        model.scale.multiplyScalar(2 / size.y);
        const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
        model.position.sub(center);
        scene.add(model);
        mixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach(clip => actions.set(clip.name, mixer!.clipAction(clip)));
        setClips([...actions.keys()]);
        mixer.addEventListener('finished', () => play.current(mode.current === 'gentle' ? 'Rest' : mode.current === 'encouraging' ? 'Energetic' : 'Idle'));
        play.current(mode.current === 'gentle' ? 'Rest' : mode.current === 'encouraging' ? 'Energetic' : 'Idle'); resize(); setStatus("ready");
      } catch {
        if (!disposed) setStatus("error");
      } finally { window.clearTimeout(timeout); }
    })();
    resize();
    return () => {
      disposed = true; abort.abort(); window.clearTimeout(timeout);
      reset.current = () => {};
      play.current = () => {}; pauseAnimation.current = () => {}; suspend();
      document.removeEventListener('visibilitychange',visibility);motion.removeEventListener('change',motionChanged);
      canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointerup',pointerUp);
      mixer?.stopAllAction(); if(model) mixer?.uncacheRoot(model);
      observer.disconnect(); controls.dispose();
      canvas.removeEventListener("keydown", keyboard);
      canvas.removeEventListener("webglcontextlost", contextLost);
      if (model) release(model);
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    };
  }, [attempt, hidden]);

  useEffect(() => { play.current(state === 'gentle' ? 'Rest' : state === 'encouraging' ? 'Energetic' : 'Idle'); }, [state]);

  if (hidden) return <button type="button" onClick={() => setHidden(false)} style={{pointerEvents:'auto',position:'absolute',right:0,bottom:0,background:'white',border:'1px solid #dce8df',borderRadius:20,padding:'8px 12px',fontSize:11}}>Show Sage</button>;
  return <div ref={traveller} style={{width:'100%', maxWidth:190, height:195, position:'absolute', bottom:0, left:0, pointerEvents:'none'}}>
    <div style={{position:'relative',height:160}}>
      <div ref={host} style={{position:'absolute',inset:0, pointerEvents: status === 'ready' ? 'auto' : 'none', visibility:status === 'ready'?'visible':'hidden'}} />
      {status !== 'ready' && <img src="/models/character-01-preview.png" alt="Sage companion preview" style={{height:145,width:160,objectFit:'contain',opacity:status==='loading'?.5:1}} />}
    </div>
    <div style={{display:'flex',justifyContent:'center',gap:8,pointerEvents:'auto',fontSize:10,background:'#ffffffed',border:'1px solid #e0e9e3',borderRadius:20,padding:'6px 9px',boxShadow:'0 3px 12px #16364c0a'}}>
      {status === 'error' ? <button onClick={()=>setAttempt(n=>n+1)}>Retry 3D</button> : <button disabled={status!=='ready'} onClick={()=>{const value=!paused;setPaused(value);pauseAnimation.current(value);}}>{paused?'Play':'Pause'}</button>}
      <button disabled={status!=='ready'||paused||!clips.includes('Wave')} onClick={()=>play.current('Wave')}>Wave</button>
      <button onClick={()=>setHidden(true)}>Hide</button>
    </div>
    <span role="status" style={{position:'absolute',width:1,height:1,overflow:'hidden',clipPath:'inset(50%)'}}>{status==='error'?'3D unavailable; showing still preview':status==='loading'?'Loading Sage':'Sage is ready'}</span>
  </div>;
}

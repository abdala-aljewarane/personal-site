import * as THREE from '../vendor/three.module.min.js';
import { cloud } from './textures.js';

// hour, zenith, horizon, light colour, light strength, ambient strength
const KEYS = [
  [0, '#060a22', '#1a2250', '#7f93d6', 0.5, 0.74],
  [5.3, '#0c1238', '#3a3566', '#8a93cc', 0.5, 0.74],
  [6.4, '#27408f', '#e58a5c', '#ffae7a', 1.0, 0.76],
  [7.3, '#3a6fc0', '#f3c79a', '#ffd3a6', 1.45, 0.8],
  [9.5, '#3b82d6', '#b9d8ef', '#fff3df', 1.75, 0.78],
  [13, '#2f79d3', '#c3def2', '#ffffff', 1.95, 0.82],
  [16.5, '#3a78c6', '#dcdcc2', '#ffe9c4', 1.7, 0.78],
  [18.2, '#3558a8', '#f0a868', '#ffb877', 1.6, 0.92],
  [19.1, '#23307c', '#e2764a', '#ff9460', 1.25, 0.86],
  [20, '#10174a', '#5b3f72', '#8f93cc', 0.55, 0.76],
  [21.2, '#070b26', '#1c2454', '#7f93d6', 0.5, 0.74],
  [24, '#060a22', '#1a2250', '#7f93d6', 0.5, 0.74],
];

export function dallasHour() {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false }).formatToParts(new Date());
    const v = k => +p.find(x => x.type === k).value;
    return (v('hour') % 24) + v('minute') / 60 + v('second') / 3600;
  } catch { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
}

export function createSky(scene) {
  const top = new THREE.Color(), hor = new THREE.Color(), light = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: top }, hor: { value: hor }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float night; varying vec3 d;
      void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0., 1.);
        vec3 c = mix(hor, top, pow(h, .42));
        c = mix(c, hor*.72, smoothstep(0., -.25, n.y));
        float s = max(dot(n, sunDir), 0.);
        c += sunCol * (pow(s, 600.)*1.6 + pow(s, 12.)*.22*(1.-night) + pow(s, 90.)*.25);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); dome.scale.setScalar(3000); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  const sky = { night: 0, horizon: hor, water: new THREE.Color(), hour: 12 };
  const sp = [], rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let k = 0; k < 900; k++) { const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, y = Math.abs(u) * .98 + .02, r = Math.sqrt(1 - y * y); sp.push(Math.cos(t) * r * 2800, y * 2800, Math.sin(t) * r * 2800); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; scene.add(stars);

  // Soft cloud sprites: a bank near the horizon and a scattered layer overhead
  const clouds = new THREE.Group(), ctex = [cloud(rnd), cloud(rnd), cloud(rnd)], cmats = ctex.map(map => new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: .9 }));
  for (let k = 0; k < 70; k++) { const t = rnd() * Math.PI * 2, r = 900 + rnd() * 1700, sp2 = new THREE.Sprite(cmats[k % 3]), w = 300 + rnd() * 700; sp2.position.set(Math.cos(t) * r, 160 + rnd() * 380 + (r < 1500 ? 200 : 0), Math.sin(t) * r); sp2.scale.set(w, w * .42, 1); clouds.add(sp2); }
  clouds.renderOrder = -8; scene.add(clouds);
  // A copy of the sky for image-based lighting: reflections in glass and soft ambient light on everything
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); envDome.scale.setScalar(50); envScene.add(envDome);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: '#4d5a3c' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -4; envScene.add(ground);
  let pmrem = null, envRT = null, envHour = -99, envNight = -1;
  sky.updateEnv = renderer => {
    if (Math.abs(sky.hour - envHour) < .15 && Math.abs(sky.night - envNight) < .05) return;
    envHour = sky.hour; envNight = sky.night; pmrem ||= new THREE.PMREMGenerator(renderer);
    ground.material.color.set('#4d5a3c').multiplyScalar(1 - sky.night * .8);
    const rt = pmrem.fromScene(envScene, 0.02, 0.1, 200); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture;
  };

  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(sun, sun.target); sky.sun = sun;
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 620 }); sun.shadow.camera.updateProjectionMatrix();
  scene.fog = new THREE.Fog(0x000000, 240, 2100);

    const dir = new THREE.Vector3();
  sky.update = (hour, focus) => {
    sky.hour = hour = ((hour % 24) + 24) % 24;
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
    const k0 = KEYS[i], k1 = KEYS[i + 1], f = (hour - k0[0]) / (k1[0] - k0[0]);
    top.set(k0[1]).lerp(a.set(k1[1]), f); hor.set(k0[2]).lerp(a.set(k1[2]), f); light.set(k0[3]).lerp(a.set(k1[3]), f);
    const li = k0[4] + (k1[4] - k0[4]) * f, ai = k0[5] + (k1[5] - k0[5]) * f;
    // sun from east (+x) through the south to the west; the moon takes over below the horizon
    const day = (hour - 6.3) / 13.2, up = hour > 6.3 && hour < 19.5, t = up ? day : ((hour + 24 - 19.5) % 24) / 10.8;
    const el = Math.sin(t * Math.PI), az = t * Math.PI;
    dir.set(Math.cos(az), Math.max(el, 0.12) * (up ? 1 : .8), 0.45).normalize();
    mat.uniforms.sunDir.value.copy(dir); dir.y = Math.max(dir.y, 0.42); dir.normalize(); // light a little steeper than the disc so low sun still reaches the ground
    const night = sky.night = THREE.MathUtils.clamp(up ? 1 - Math.min(day, 1 - day) * 9 : 1, 0, 1);
    mat.uniforms.sunCol.value.copy(light).multiplyScalar(up ? 1 : .55); mat.uniforms.night.value = night;
    starMat.opacity = Math.max(0, night - .35) * 1.4;
    for (const m of cmats) { m.color.copy(hor).lerp(b.set('#ffffff'), .6 * (1 - night)).multiplyScalar(1 - night * .55); m.opacity = .45 + .45 * (1 - night); }
    hemi.color.copy(top).lerp(b.set('#ffffff'), .55 - night * .25); hemi.groundColor.copy(hor).multiplyScalar(.6); hemi.intensity = ai * (scene.environment ? .75 : 1.9); scene.environmentIntensity = .55 + (1 - night) * .45;
    sun.color.copy(light); sun.intensity = li * 1.5;
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(dir, 300);
    scene.fog.color.copy(hor).lerp(top, .25);
    sky.water.copy(top).lerp(hor, .3);
    dome.position.copy(focus); stars.position.copy(focus); clouds.position.set(focus.x, 0, focus.z);
  };
  return sky;
}

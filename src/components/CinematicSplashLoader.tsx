import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface CinematicSplashLoaderProps {
  visible: boolean;
  onComplete?: () => void;
  durationMs?: number;
}

const FADE_OUT_MS = 650;

// Phase 1: Custom GLSL volumetric nebula wormhole tunnel shader
const TUNNEL_VERTEX_SHADER = `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TUNNEL_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vDepth;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float angle = vUv.x * 6.2831853;
    float flow = vUv.y * 5.2 - uTime * 2.15;

    // Seamless swirling nebula dust walls around the cylinder
    vec2 uvA = vec2(cos(angle) * 1.45 + 2.0, flow);
    vec2 uvB = vec2(sin(angle) * 1.45 + 4.0, flow * 1.35 + uTime * 0.4);
    float n1 = fbm(uvA);
    float n2 = fbm(uvB + vec2(n1 * 1.2, n1 * 0.8));
    float cloud = smoothstep(0.28, 0.82, n2);

    // Fine axial speed filaments curving toward the vanishing point
    float streakNoise = noise(vec2(angle * 11.0, vUv.y * 2.6 - uTime * 4.5));
    float filaments = smoothstep(0.72, 0.96, streakNoise);

    // Deep indigo / electric cyan palette
    vec3 indigo = vec3(0.09, 0.12, 0.38);
    vec3 blue = vec3(0.04, 0.46, 0.86);
    vec3 cyan = vec3(0.08, 0.90, 1.0);
    vec3 col = mix(indigo, blue, cloud);
    col = mix(col, cyan, filaments * 0.9 + pow(cloud, 3.0) * 0.45);

    // Fade edges softly at camera entry and glow bright near the portal exit
    float entryFade = smoothstep(0.0, 0.18, vUv.y);
    float exitGlow = smoothstep(0.72, 1.0, vUv.y);
    col += vec3(0.55, 0.92, 1.0) * pow(exitGlow, 2.2) * 0.95;

    float alpha = (cloud * 0.58 + filaments * 0.45 + exitGlow * 0.5) * entryFade * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

// Phase 2: Enhanced NASA-IMAX Day/Night Terminator + Horizon Rim Flare Shader
const EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecularMap;
  uniform vec3 uSunDir;
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vPositionWorld);

    float ndotl = dot(N, L);
    float dayMix = smoothstep(-0.16, 0.26, ndotl);

    vec3 dayColor = texture2D(uDayMap, vUv).rgb;
    vec3 nightColor = texture2D(uNightMap, vUv).rgb;
    float specMask = texture2D(uSpecularMap, vUv).r;

    // Strong directional sunlight with dramatic IMAX terminator
    float diffuse = max(ndotl, 0.0);
    vec3 litDay = dayColor * (0.06 + 1.48 * diffuse);

    // Crisp specular glint across oceans
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0) * specMask * max(ndotl, 0.0);
    litDay += vec3(0.82, 0.94, 1.0) * spec * 0.8;

    // Warm glowing city lights strictly on dark hemisphere
    vec3 litNight = nightColor * vec3(1.22, 0.90, 0.56) * 0.96;
    vec3 surface = mix(litNight, litDay, dayMix);

    // Enhanced Fresnel blue atmospheric scattering + bright sunlit horizon rim flare
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
    float rimLit = smoothstep(-0.32, 0.65, ndotl);
    surface += vec3(0.20, 0.72, 1.0) * fresnel * (0.30 + 0.95 * rimLit);

    // Subtle crisp white-cyan horizon edge glint directly toward the sun
    float sunRim = pow(1.0 - max(dot(N, V), 0.0), 6.0) * pow(max(dot(N, L), 0.0), 1.5);
    surface += vec3(0.85, 0.96, 1.0) * sunRim * 0.65;

    gl_FragColor = vec4(surface, 1.0);
  }
`;

const ATMOS_VERTEX_SHADER = `
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ATMOS_FRAGMENT_SHADER = `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    vec3 L = normalize(uSunDir);
    float rim = pow(clamp(0.74 - dot(N, V), 0.0, 1.0), 3.4);
    float sunBias = 0.35 + 0.75 * smoothstep(-0.4, 0.8, dot(-N, L));
    vec3 glow = vec3(0.18, 0.72, 1.0) * rim * sunBias * 1.32;
    gl_FragColor = vec4(glow, rim * 0.95);
  }
`;

export function CinematicSplashLoader({
  visible,
  onComplete,
  durationMs = 4800,
}: CinematicSplashLoaderProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);
  const fadingStartedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [progress, setProgress] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const triggerFadeOut = useCallback(() => {
    if (fadingStartedRef.current || completedRef.current) return;
    fadingStartedRef.current = true;
    setFadingOut(true);
    fadeTimerRef.current = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current?.();
      }
    }, FADE_OUT_MS);
  }, []);

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    fadingStartedRef.current = false;
    setProgress(0);
    setFadingOut(false);
    setWebglFailed(false);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      const fallbackTimer = window.setTimeout(() => triggerFadeOut(), 1800);
      return () => window.clearTimeout(fallbackTimer);
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x020409, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020409, 0.015);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
    const disposables: Array<{ dispose: () => void }> = [];

    // ------------------------------------------------------------------
    // PHASE 1: Volumetric 3D Nebula Wormhole Tunnel + High-Speed Streaks
    // ------------------------------------------------------------------
    const tunnelGroup = new THREE.Group();
    scene.add(tunnelGroup);

    const tunnelGeo = new THREE.CylinderGeometry(3.2, 3.2, 46, 36, 20, true);
    tunnelGeo.rotateX(Math.PI / 2);
    const tunnelMat = new THREE.ShaderMaterial({
      vertexShader: TUNNEL_VERTEX_SHADER,
      fragmentShader: TUNNEL_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
    tunnelMesh.position.z = 2;
    tunnelGroup.add(tunnelMesh);
    disposables.push(tunnelGeo, tunnelMat);

    // 180 crisp 3D perspective warp light streaks (balanced for silky 60fps on mobile)
    const streakCount = 180;
    const streakVerts = new Float32Array(streakCount * 6);
    const streakColors = new Float32Array(streakCount * 6);
    const streakMeta: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
    const scPalette = [
      new THREE.Color('#00e5ff'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#818cf8'),
      new THREE.Color('#ffffff'),
    ];

    for (let i = 0; i < streakCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.65 + Math.random() * 2.55;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      const z = -22 + Math.random() * 44;
      const len = 1.4 + Math.random() * 3.6;
      const speed = 26 + Math.random() * 38;
      streakMeta.push({ x, y, z, len, speed });

      const c = scPalette[Math.floor(Math.random() * scPalette.length)];
      streakColors[i * 6] = c.r;
      streakColors[i * 6 + 1] = c.g;
      streakColors[i * 6 + 2] = c.b;
      streakColors[i * 6 + 3] = c.r * 0.25;
      streakColors[i * 6 + 4] = c.g * 0.25;
      streakColors[i * 6 + 5] = c.b * 0.25;
    }

    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakVerts, 3));
    streakGeo.setAttribute('color', new THREE.BufferAttribute(streakColors, 3));
    const streakMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const streakLines = new THREE.LineSegments(streakGeo, streakMat);
    tunnelGroup.add(streakLines);
    disposables.push(streakGeo, streakMat);

    // ------------------------------------------------------------------
    // PHASE 2: Deep 3D Space Starfield + Photorealistic 3D Earth
    // ------------------------------------------------------------------
    const starCount = 2400;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const cWhite = new THREE.Color('#ffffff');
    const cBlue = new THREE.Color('#bae6fd');
    const cCyan = new THREE.Color('#67e8f9');
    const cWarm = new THREE.Color('#fef3c7');
    const palette = [cWhite, cWhite, cBlue, cCyan, cWarm];

    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 100;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);

      const tint = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.42 + Math.random() * 0.58;
      starColors[i * 3] = tint.r * brightness;
      starColors[i * 3 + 1] = tint.g * brightness;
      starColors[i * 3 + 2] = tint.b * brightness;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);
    disposables.push(starGeo, starMat);

    // Real high-resolution Earth textures from our own origin
    const loader = new THREE.TextureLoader();
    const dayTex = loader.load('/textures/earth_atmos_2048.jpg');
    const nightTex = loader.load('/textures/earth_night_2048.jpg');
    const specTex = loader.load('/textures/earth_specular_2048.jpg');
    const cloudsTex = loader.load('/textures/earth_clouds_1024.png');
    dayTex.colorSpace = THREE.SRGBColorSpace;
    nightTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(dayTex, nightTex, specTex, cloudsTex);

    const sunDir = new THREE.Vector3(-3.8, 2.1, 4.4).normalize();

    const earthGroup = new THREE.Group();
    earthGroup.position.set(0, -0.32, 0);
    earthGroup.rotation.z = 0.16;
    scene.add(earthGroup);

    // Frame India / South Asia (~20°N, 78°E) prominently toward the camera (+Z)
    // In Three.js SphereGeometry: -PI/2 brings 0°E to +Z; subtract 78° to center India.
    const INDIA_BASE_ROT_Y = -Math.PI / 2 - (78 * Math.PI) / 180; // ~ -2.932 rad
    const INDIA_TILT_X = 0.28;

    const earthGeo = new THREE.SphereGeometry(1.5, 48, 48);
    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
      uniforms: {
        uDayMap: { value: dayTex },
        uNightMap: { value: nightTex },
        uSpecularMap: { value: specTex },
        uSunDir: { value: sunDir },
      },
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.rotation.set(INDIA_TILT_X, INDIA_BASE_ROT_Y, 0);
    earthGroup.add(earthMesh);
    disposables.push(earthGeo, earthMat);

    // Subtle semi-transparent rotating cloud layer (kept light so India stays clearly visible)
    const cloudGeo = new THREE.SphereGeometry(1.522, 40, 40);
    const cloudMat = new THREE.MeshPhongMaterial({
      map: cloudsTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.rotation.set(INDIA_TILT_X, INDIA_BASE_ROT_Y + 0.35, 0);
    earthGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    const sunLight = new THREE.DirectionalLight(0xeef6ff, 1.45);
    sunLight.position.copy(sunDir).multiplyScalar(12);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x10203a, 0.35));

    // Bright blue Fresnel atmospheric glow halo
    const atmosGeo = new THREE.SphereGeometry(1.75, 40, 40);
    const atmosMat = new THREE.ShaderMaterial({
      vertexShader: ATMOS_VERTEX_SHADER,
      fragmentShader: ATMOS_FRAGMENT_SHADER,
      uniforms: { uSunDir: { value: sunDir } },
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    earthGroup.add(atmosMesh);
    disposables.push(atmosGeo, atmosMat);

    // Ultra-thin, razor-sharp glowing cyan orbital energy arc
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = Math.PI * 0.42;
    orbitGroup.rotation.y = -0.24;
    earthGroup.add(orbitGroup);

    const orbitArcGeo = new THREE.TorusGeometry(2.08, 0.0055, 8, 128, Math.PI * 1.48);
    const orbitArcMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orbitArc = new THREE.Mesh(orbitArcGeo, orbitArcMat);
    orbitGroup.add(orbitArc);
    disposables.push(orbitArcGeo, orbitArcMat);

    const pulseGeo = new THREE.SphereGeometry(0.026, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    });
    const pulseDot = new THREE.Mesh(pulseGeo, pulseMat);
    orbitGroup.add(pulseDot);
    disposables.push(pulseGeo, pulseMat);

    const handleResize = () => {
      if (!renderer) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Pre-compile all WebGL shaders & warm up GPU before starting animation clock (zero frame hitch!)
    tunnelGroup.visible = true;
    earthGroup.visible = true;
    renderer.compile(scene, camera);

    const headAngle = Math.PI * 1.48;
    const headX = Math.cos(headAngle) * 2.08;
    const headY = Math.sin(headAngle) * 2.08;
    pulseDot.position.set(headX, headY, 0);

    const startTime = performance.now();
    let lastTime = startTime;
    let lastFov = camera.fov;
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const sec = elapsed / 1000;
      const t = Math.min(1, elapsed / durationMs);
      setProgress(t);

      // Phase split:
      // 0.00 – 0.46 (~0s – 2.2s): High-speed 3D wormhole warp tunnel
      // 0.40 – 0.56: Bright cyan lens-flare portal exit & seamless reveal
      // 0.46 – 1.00 (~2.2s – 4.8s): Photorealistic 3D rotating Earth centered on India
      const endZ = width < 640 ? 5.6 : 4.25;

      if (reducedMotion) {
        tunnelGroup.visible = false;
        earthGroup.visible = true;
        camera.position.set(0, 0.14, endZ);
        camera.lookAt(0, -0.18, 0);
      } else {
        const tunnelOpacity =
          t < 0.36 ? 1 : t < 0.54 ? 1 - (t - 0.36) / 0.18 : 0;
        tunnelGroup.visible = tunnelOpacity > 0.01;
        tunnelMat.uniforms.uTime.value = sec;
        tunnelMat.uniforms.uOpacity.value = tunnelOpacity;
        streakMat.opacity = tunnelOpacity * 0.92;

        // Animate 3D warp streaks racing past camera
        if (tunnelGroup.visible) {
          const speedMult = t < 0.28 ? 0.8 + (t / 0.28) * 1.4 : Math.max(0.35, 2.2 - (t - 0.28) * 5);
          const posArr = streakGeo.attributes.position.array as Float32Array;
          for (let i = 0; i < streakCount; i++) {
            const s = streakMeta[i];
            s.z += s.speed * speedMult * dt;
            if (s.z > 22) s.z = -22;
            const i6 = i * 6;
            posArr[i6] = s.x;
            posArr[i6 + 1] = s.y;
            posArr[i6 + 2] = s.z;
            posArr[i6 + 3] = s.x;
            posArr[i6 + 4] = s.y;
            posArr[i6 + 5] = s.z - s.len * speedMult;
          }
          streakGeo.attributes.position.needsUpdate = true;
        }

        // Earth fades/scales in right behind the portal exit
        earthGroup.visible = t >= 0.32;
        let nextFov = 46;
        if (t < 0.44) {
          const wT = t / 0.44;
          camera.position.z = 21.0 - Math.pow(wT, 1.35) * 11.5;
          camera.position.x = Math.sin(wT * Math.PI) * 0.22;
          camera.position.y = Math.cos(wT * Math.PI * 0.5) * 0.15;
          nextFov = 46 + Math.sin(wT * Math.PI) * 18;
        } else {
          const eT = Math.min(1, (t - 0.44) / 0.56);
          const eased = 1 - Math.pow(1 - eT, 3.0);
          camera.position.z = 9.5 + (endZ - 9.5) * eased;
          camera.position.x = -0.35 * (1 - eased);
          camera.position.y = 0.65 * (1 - eased) + 0.12 * eased;
          nextFov = 46 + (1 - eased) * 6;
        }
        if (Math.abs(nextFov - lastFov) > 0.05) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
          lastFov = nextFov;
        }
        camera.lookAt(0, -0.18, 0);
      }

      // Gentle slow rotation keeping India / South Asia prominently centered on the lit face
      earthMesh.rotation.y = INDIA_BASE_ROT_Y + sec * 0.042;
      cloudMesh.rotation.y = INDIA_BASE_ROT_Y + 0.35 + sec * 0.062;
      starPoints.rotation.y = sec * 0.01;
      orbitGroup.rotation.z = sec * 0.2;

      renderer?.render(scene, camera);

      if (elapsed >= durationMs) {
        triggerFadeOut();
        return;
      }
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      disposables.forEach((d) => d.dispose());
      renderer?.dispose();
      if (renderer?.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [visible, durationMs, triggerFadeOut]);

  if (!visible) return null;

  // Soft cyan lens-flare flash peaking right at wormhole portal exit (t ~ 0.45)
  const flashPeak =
    progress > 0.36 && progress < 0.58
      ? Math.sin(((progress - 0.36) / 0.22) * Math.PI) * 0.72
      : 0;

  // Reveal bold 3D metallic/glass AI PULSE title smoothly as camera settles near Earth (~2.7s)
  const titleAlpha = progress < 0.54 ? 0 : progress < 0.76 ? (progress - 0.54) / 0.22 : 1;
  const titleTranslateY = (1 - titleAlpha) * 22;
  const titleScale = 0.94 + titleAlpha * 0.06;

  return (
    <div
      className="fixed inset-0 z-[98] flex flex-col items-center justify-center overflow-hidden bg-[#020409] text-white"
      style={{
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? 'scale(1.04)' : 'scale(1)',
        transition: `opacity ${FADE_OUT_MS}ms ease-out, transform ${FADE_OUT_MS}ms ease-out`,
        pointerEvents: fadingOut ? 'none' : 'auto',
      }}
      role="status"
      aria-live="polite"
      aria-label="AI Pulse — Frontier AI Observatory"
    >
      {/* Full-screen Three.js WebGL Mount */}
      {!webglFailed ? (
        <div
          ref={mountRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
      ) : (
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(14,165,233,0.35),rgba(2,4,9,0.95)_62%)]"
          aria-hidden="true"
        />
      )}

      {/* Soft lens-flare / cyan portal exit burst */}
      {flashPeak > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: flashPeak,
            background:
              'radial-gradient(circle at 50% 48%, rgba(224,242,254,0.95) 0%, rgba(56,189,248,0.52) 28%, rgba(14,165,233,0.12) 58%, transparent 78%)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Bold 3D Metallic/Glass Title + Specular Sheen Sweep */}
      <div
        className="pointer-events-none relative z-10 mt-20 flex flex-col items-center px-6 text-center sm:mt-24"
        style={{
          opacity: titleAlpha,
          transform: `translate3d(0, ${titleTranslateY}px, 0) scale(${titleScale})`,
          willChange: 'opacity, transform',
        }}
      >
        <h1 className="webgl-chrome-title font-hero text-5xl font-extrabold uppercase tracking-[0.26em] sm:text-7xl">
          AI PULSE
        </h1>
        <p className="mt-3 font-mono text-[11px] font-semibold uppercase tracking-[0.38em] text-sky-200/85 drop-shadow-[0_2px_10px_rgba(14,165,233,0.55)] sm:text-xs">
          Frontier AI Observatory
        </p>
      </div>

      {/* Crisp Skip Intro button */}
      <button
        type="button"
        onClick={triggerFadeOut}
        className="fixed bottom-6 right-6 z-20 rounded-full border border-white/20 bg-slate-950/60 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-100 backdrop-blur-md transition hover:border-cyan-300/70 hover:bg-sky-500/20 hover:text-white"
      >
        Skip Intro
      </button>
    </div>
  );
}

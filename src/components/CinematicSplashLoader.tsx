import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface CinematicSplashLoaderProps {
  visible: boolean;
  onComplete?: () => void;
  durationMs?: number;
}

const FADE_OUT_MS = 550;

// Lightweight 2-octave GLSL nebula wormhole tunnel (ultra-fast on mobile GPUs)
const TUNNEL_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TUNNEL_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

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

  void main() {
    float angle = vUv.x * 6.2831853;
    float flow = vUv.y * 5.0 - uTime * 2.1;

    float n1 = noise(vec2(cos(angle) * 1.6 + 2.0, flow));
    float n2 = noise(vec2(sin(angle) * 1.8 + 4.0, flow * 1.45 + n1 * 0.9));
    float cloud = smoothstep(0.28, 0.85, (n1 + n2) * 0.5);

    float filaments = smoothstep(0.74, 0.96, noise(vec2(angle * 10.0, vUv.y * 2.4 - uTime * 4.2)));

    vec3 indigo = vec3(0.08, 0.11, 0.36);
    vec3 blue = vec3(0.04, 0.48, 0.88);
    vec3 cyan = vec3(0.10, 0.92, 1.0);
    vec3 col = mix(indigo, blue, cloud);
    col = mix(col, cyan, filaments * 0.85 + cloud * cloud * 0.35);

    float entryFade = smoothstep(0.0, 0.2, vUv.y);
    float exitGlow = smoothstep(0.7, 1.0, vUv.y);
    col += vec3(0.55, 0.92, 1.0) * exitGlow * exitGlow * 0.95;

    float alpha = (cloud * 0.52 + filaments * 0.42 + exitGlow * 0.48) * entryFade * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

// Photorealistic Day/Night Terminator + Ocean Specular + Sunlit Horizon Rim Flare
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

    float diffuse = max(ndotl, 0.0);
    vec3 litDay = dayColor * (0.06 + 1.46 * diffuse);

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 46.0) * specMask * diffuse;
    litDay += vec3(0.82, 0.94, 1.0) * spec * 0.78;

    vec3 litNight = nightColor * vec3(1.22, 0.90, 0.56) * 0.96;
    vec3 surface = mix(litNight, litDay, dayMix);

    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 3.1);
    float rimLit = smoothstep(-0.32, 0.65, ndotl);
    surface += vec3(0.20, 0.72, 1.0) * fresnel * (0.30 + 0.92 * rimLit);

    float sunRim = pow(1.0 - ndotv, 6.0) * pow(diffuse, 1.4);
    surface += vec3(0.85, 0.96, 1.0) * sunRim * 0.62;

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
    gl_FragColor = vec4(vec3(0.18, 0.72, 1.0) * rim * sunBias * 1.28, rim * 0.92);
  }
`;

export function CinematicSplashLoader({
  visible,
  onComplete,
  durationMs = 4600,
}: CinematicSplashLoaderProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);
  const fadingStartedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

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
    setFadingOut(false);
    setWebglFailed(false);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const container = mountRef.current;
    if (!container) return;

    const isMobile = window.innerWidth < 768;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobile,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch {
      setWebglFailed(true);
      const fallbackTimer = window.setTimeout(() => triggerFadeOut(), 1600);
      return () => window.clearTimeout(fallbackTimer);
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(width, height);
    renderer.setClearColor(0x020409, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.opacity = '0';
    renderer.domElement.style.transition = 'opacity 320ms ease-out';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 180);
    const disposables: Array<{ dispose: () => void }> = [];

    // ------------------------------------------------------------------
    // PHASE 1: Lightweight 2-draw-call 3D Nebula Warp Tunnel + Streaks
    // ------------------------------------------------------------------
    const tunnelGroup = new THREE.Group();
    scene.add(tunnelGroup);

    const tunnelGeo = new THREE.CylinderGeometry(3.2, 3.2, 44, 28, 16, true);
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

    // Single draw-call BufferGeometry line-streak field
    const streakCount = 160;
    const streakVerts = new Float32Array(streakCount * 6);
    const streakColors = new Float32Array(streakCount * 6);
    const streakX = new Float32Array(streakCount);
    const streakY = new Float32Array(streakCount);
    const streakZ = new Float32Array(streakCount);
    const streakLen = new Float32Array(streakCount);
    const streakSpeed = new Float32Array(streakCount);
    const scPalette = [
      new THREE.Color('#00e5ff'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#818cf8'),
      new THREE.Color('#ffffff'),
    ];

    for (let i = 0; i < streakCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.7 + Math.random() * 2.45;
      streakX[i] = Math.cos(ang) * rad;
      streakY[i] = Math.sin(ang) * rad;
      streakZ[i] = -22 + Math.random() * 44;
      streakLen[i] = 1.6 + Math.random() * 3.4;
      streakSpeed[i] = 28 + Math.random() * 34;

      const c = scPalette[i % scPalette.length];
      const i6 = i * 6;
      streakColors[i6] = c.r;
      streakColors[i6 + 1] = c.g;
      streakColors[i6 + 2] = c.b;
      streakColors[i6 + 3] = c.r * 0.2;
      streakColors[i6 + 4] = c.g * 0.2;
      streakColors[i6 + 5] = c.b * 0.2;
    }

    const streakGeo = new THREE.BufferGeometry();
    const streakPosAttr = new THREE.BufferAttribute(streakVerts, 3);
    streakGeo.setAttribute('position', streakPosAttr);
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
    // PHASE 2: Deep 3D Starfield + Photorealistic 3D Earth (India Framed)
    // ------------------------------------------------------------------
    const starCount = 1800;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const cWhite = new THREE.Color('#ffffff');
    const cBlue = new THREE.Color('#bae6fd');
    const cCyan = new THREE.Color('#67e8f9');
    const cWarm = new THREE.Color('#fef3c7');
    const palette = [cWhite, cWhite, cBlue, cCyan, cWarm];

    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 90;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const i3 = i * 3;
      starPositions[i3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i3 + 2] = r * Math.cos(phi);

      const tint = palette[i % palette.length];
      const br = 0.45 + Math.random() * 0.55;
      starColors[i3] = tint.r * br;
      starColors[i3 + 1] = tint.g * br;
      starColors[i3 + 2] = tint.b * br;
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

    // Wait for all Earth textures before starting the clock (max 2.2s safety cap)
    let disposed = false;
    let rafId = 0;
    let startTimer: number | null = null;

    const loadTex = (url: string, srgb = false) =>
      new Promise<THREE.Texture>((resolve) => {
        const loader = new THREE.TextureLoader();
        loader.load(
          url,
          (tex) => {
            if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
            tex.generateMipmaps = true;
            resolve(tex);
          },
          undefined,
          () => resolve(new THREE.Texture())
        );
      });

    const sunDir = new THREE.Vector3(-3.8, 2.1, 4.4).normalize();
    const INDIA_BASE_ROT_Y = -Math.PI / 2 - (78 * Math.PI) / 180;
    const INDIA_TILT_X = 0.28;

    const earthGroup = new THREE.Group();
    earthGroup.position.set(0, -0.32, 0);
    earthGroup.rotation.z = 0.16;
    scene.add(earthGroup);

    const earthGeo = new THREE.SphereGeometry(1.5, 40, 40);
    const cloudGeo = new THREE.SphereGeometry(1.522, 32, 32);
    const atmosGeo = new THREE.SphereGeometry(1.75, 32, 32);
    const orbitArcGeo = new THREE.TorusGeometry(2.08, 0.0055, 8, 96, Math.PI * 1.48);
    const pulseGeo = new THREE.SphereGeometry(0.026, 8, 8);
    disposables.push(earthGeo, cloudGeo, atmosGeo, orbitArcGeo, pulseGeo);

    const sunLight = new THREE.DirectionalLight(0xeef6ff, 1.45);
    sunLight.position.copy(sunDir).multiplyScalar(12);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x10203a, 0.35));

    const handleResize = () => {
      if (!renderer) return;
      width = window.innerWidth;
      height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener('resize', handleResize);

    const texturesPromise = Promise.all([
      loadTex('/textures/earth_atmos_2048.jpg', true),
      loadTex('/textures/earth_night_2048.jpg', true),
      loadTex('/textures/earth_specular_2048.jpg', false),
      loadTex('/textures/earth_clouds_1024.png', false),
    ]);

    const raceTimeout = new Promise<THREE.Texture[]>((resolve) => {
      startTimer = window.setTimeout(() => {
        resolve([new THREE.Texture(), new THREE.Texture(), new THREE.Texture(), new THREE.Texture()]);
      }, 2200);
    });

    void Promise.race([texturesPromise, raceTimeout]).then(([dayTex, nightTex, specTex, cloudsTex]) => {
      if (disposed || !renderer) return;
      if (startTimer !== null) {
        window.clearTimeout(startTimer);
        startTimer = null;
      }
      disposables.push(dayTex, nightTex, specTex, cloudsTex);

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

      const atmosMat = new THREE.ShaderMaterial({
        vertexShader: ATMOS_VERTEX_SHADER,
        fragmentShader: ATMOS_FRAGMENT_SHADER,
        uniforms: { uSunDir: { value: sunDir } },
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      });
      earthGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

      const orbitGroup = new THREE.Group();
      orbitGroup.rotation.x = Math.PI * 0.42;
      orbitGroup.rotation.y = -0.24;
      earthGroup.add(orbitGroup);

      const orbitArcMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      orbitGroup.add(new THREE.Mesh(orbitArcGeo, orbitArcMat));

      const pulseMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
      });
      const pulseDot = new THREE.Mesh(pulseGeo, pulseMat);
      const headAngle = Math.PI * 1.48;
      pulseDot.position.set(Math.cos(headAngle) * 2.08, Math.sin(headAngle) * 2.08, 0);
      orbitGroup.add(pulseDot);
      disposables.push(earthMat, cloudMat, atmosMat, orbitArcMat, pulseMat);

      // Zero-jank first frame: pre-compile shaders + render 1 hidden warm-up frame BEFORE t = 0
      tunnelGroup.visible = true;
      earthGroup.visible = true;
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      renderer.domElement.style.opacity = '1';

      const startTime = performance.now();
      let lastTime = startTime;
      let lastFov = camera.fov;

      const animate = (now: number) => {
        if (disposed || !renderer) return;
        const elapsed = now - startTime;
        const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        const sec = elapsed / 1000;
        const t = Math.min(1, elapsed / durationMs);
        const endZ = width < 640 ? 5.6 : 4.25;

        if (reducedMotion) {
          tunnelGroup.visible = false;
          earthGroup.visible = true;
          camera.position.set(0, 0.14, endZ);
          camera.lookAt(0, -0.18, 0);
        } else {
          const tunnelOpacity = t < 0.36 ? 1 : t < 0.52 ? 1 - (t - 0.36) / 0.16 : 0;
          tunnelGroup.visible = tunnelOpacity > 0.01;
          tunnelMat.uniforms.uTime.value = sec;
          tunnelMat.uniforms.uOpacity.value = tunnelOpacity;
          streakMat.opacity = tunnelOpacity * 0.92;

          if (tunnelGroup.visible) {
            const speedMult =
              t < 0.28 ? 0.85 + (t / 0.28) * 1.35 : Math.max(0.35, 2.2 - (t - 0.28) * 5.2);
            const posArr = streakPosAttr.array as Float32Array;
            for (let i = 0; i < streakCount; i++) {
              let z = streakZ[i] + streakSpeed[i] * speedMult * dt;
              if (z > 22) z = -22;
              streakZ[i] = z;
              const x = streakX[i];
              const y = streakY[i];
              const i6 = i * 6;
              posArr[i6] = x;
              posArr[i6 + 1] = y;
              posArr[i6 + 2] = z;
              posArr[i6 + 3] = x;
              posArr[i6 + 4] = y;
              posArr[i6 + 5] = z - streakLen[i] * speedMult;
            }
            streakPosAttr.needsUpdate = true;
          }

          earthGroup.visible = t >= 0.32;
          let nextFov = 46;
          if (t < 0.44) {
            const wT = t / 0.44;
            camera.position.z = 21.0 - Math.pow(wT, 1.35) * 11.5;
            camera.position.x = Math.sin(wT * Math.PI) * 0.2;
            camera.position.y = Math.cos(wT * Math.PI * 0.5) * 0.14;
            nextFov = 46 + Math.sin(wT * Math.PI) * 16;
          } else {
            const eT = Math.min(1, (t - 0.44) / 0.56);
            const eased = 1 - Math.pow(1 - eT, 3.0);
            camera.position.z = 9.5 + (endZ - 9.5) * eased;
            camera.position.x = -0.32 * (1 - eased);
            camera.position.y = 0.62 * (1 - eased) + 0.12 * eased;
            nextFov = 46 + (1 - eased) * 5;
          }
          if (Math.abs(nextFov - lastFov) > 0.05) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
            lastFov = nextFov;
          }
          camera.lookAt(0, -0.18, 0);
        }

        // Direct DOM ref updates (ZERO React setState inside rAF!)
        if (flashRef.current) {
          const flashPeak =
            t > 0.36 && t < 0.56
              ? Math.sin(((t - 0.36) / 0.2) * Math.PI) * 0.68
              : 0;
          flashRef.current.style.opacity = flashPeak.toFixed(3);
        }

        if (titleRef.current) {
          const titleAlpha = t < 0.54 ? 0 : t < 0.76 ? (t - 0.54) / 0.22 : 1;
          const titleY = (1 - titleAlpha) * 20;
          const titleScale = 0.94 + titleAlpha * 0.06;
          titleRef.current.style.opacity = titleAlpha.toFixed(3);
          titleRef.current.style.transform = `translate3d(0, ${titleY.toFixed(1)}px, 0) scale(${titleScale.toFixed(3)})`;
        }

        earthMesh.rotation.y = INDIA_BASE_ROT_Y + sec * 0.042;
        cloudMesh.rotation.y = INDIA_BASE_ROT_Y + 0.35 + sec * 0.062;
        starPoints.rotation.y = sec * 0.01;
        orbitGroup.rotation.z = sec * 0.2;

        renderer.render(scene, camera);

        if (elapsed >= durationMs) {
          triggerFadeOut();
          return;
        }
        rafId = window.requestAnimationFrame(animate);
      };

      rafId = window.requestAnimationFrame(animate);
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (startTimer !== null) window.clearTimeout(startTimer);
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

  return (
    <div
      className="fixed inset-0 z-[98] flex flex-col items-center justify-center overflow-hidden bg-[#020409] text-white"
      style={{
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? 'scale(1.03)' : 'scale(1)',
        transition: `opacity ${FADE_OUT_MS}ms ease-out, transform ${FADE_OUT_MS}ms ease-out`,
        pointerEvents: fadingOut ? 'none' : 'auto',
      }}
      role="status"
      aria-live="polite"
      aria-label="AI Pulse — Frontier AI Observatory"
    >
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

      {/* Soft lens-flare / cyan portal exit burst (driven by direct DOM ref) */}
      <div
        ref={flashRef}
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: 0,
          willChange: 'opacity',
          background:
            'radial-gradient(circle at 50% 48%, rgba(224,242,254,0.95) 0%, rgba(56,189,248,0.5) 28%, rgba(14,165,233,0.12) 58%, transparent 78%)',
        }}
        aria-hidden="true"
      />

      {/* Bold 3D Metallic/Glass Title (driven by direct DOM ref, zero rAF re-renders) */}
      <div
        ref={titleRef}
        className="pointer-events-none relative z-10 mt-20 flex flex-col items-center px-6 text-center sm:mt-24"
        style={{
          opacity: 0,
          transform: 'translate3d(0, 20px, 0) scale(0.94)',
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

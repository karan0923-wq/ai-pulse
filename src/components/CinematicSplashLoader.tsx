import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface CinematicSplashLoaderProps {
  visible: boolean;
  onComplete?: () => void;
  durationMs?: number;
}

const FADE_OUT_MS = 650;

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
    float dayMix = smoothstep(-0.18, 0.28, ndotl);

    vec3 dayColor = texture2D(uDayMap, vUv).rgb;
    vec3 nightColor = texture2D(uNightMap, vUv).rgb;
    float specMask = texture2D(uSpecularMap, vUv).r;

    // Diffuse lighting with crisp terminator curve
    float diffuse = max(ndotl, 0.0);
    vec3 litDay = dayColor * (0.08 + 1.28 * diffuse);

    // Specular sunlight reflection glint on oceans
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * specMask * max(ndotl, 0.0);
    litDay += vec3(0.75, 0.90, 1.0) * spec * 0.65;

    // Subtle warm city lights strictly on the dark hemisphere
    vec3 litNight = nightColor * vec3(1.18, 0.88, 0.56) * 0.92;
    vec3 surface = mix(litNight, litDay, dayMix);

    // Subtle Fresnel blue atmospheric rim scattering
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    float rimLit = smoothstep(-0.35, 0.65, ndotl);
    surface += vec3(0.18, 0.64, 1.0) * fresnel * (0.28 + 0.72 * rimLit);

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
    float rim = pow(clamp(0.72 - dot(N, V), 0.0, 1.0), 3.8);
    float sunBias = 0.35 + 0.65 * smoothstep(-0.4, 0.8, dot(-N, L));
    vec3 glow = vec3(0.16, 0.68, 1.0) * rim * sunBias * 1.15;
    gl_FragColor = vec4(glow, rim * 0.95);
  }
`;

export function CinematicSplashLoader({
  visible,
  onComplete,
  durationMs = 4200,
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x02040a, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x02040a, 0.018);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
    camera.position.set(reducedMotion ? 0 : -0.65, reducedMotion ? 0.18 : 0.9, reducedMotion ? 4.1 : 12.2);

    const disposables: Array<{ dispose: () => void }> = [];

    // True 3D perspective deep-space starfield (3,500 depth-layered stars)
    const starCount = 3500;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const cWhite = new THREE.Color('#ffffff');
    const cBlue = new THREE.Color('#bae6fd');
    const cCyan = new THREE.Color('#67e8f9');
    const cWarm = new THREE.Color('#fef3c7');
    const palette = [cWhite, cWhite, cBlue, cCyan, cWarm];

    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 95;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);

      const tint = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.45 + Math.random() * 0.55;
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

    // Load real high-resolution Earth textures from our own origin
    const loader = new THREE.TextureLoader();
    const dayTex = loader.load('/textures/earth_atmos_2048.jpg');
    const nightTex = loader.load('/textures/earth_night_2048.jpg');
    const specTex = loader.load('/textures/earth_specular_2048.jpg');
    const cloudsTex = loader.load('/textures/earth_clouds_1024.png');
    dayTex.colorSpace = THREE.SRGBColorSpace;
    nightTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(dayTex, nightTex, specTex, cloudsTex);

    const sunDir = new THREE.Vector3(-4.5, 2.2, 3.6).normalize();

    const earthGroup = new THREE.Group();
    earthGroup.position.set(0, -0.35, 0);
    earthGroup.rotation.z = 0.18;
    scene.add(earthGroup);

    // Main photorealistic Earth sphere with day/night shader + city lights + ocean specular
    const earthGeo = new THREE.SphereGeometry(1.5, 72, 72);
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
    earthMesh.rotation.y = -1.9; // Frame Europe / Asia / India gracefully near terminator
    earthGroup.add(earthMesh);
    disposables.push(earthGeo, earthMat);

    // Separate semi-transparent rotating cloud layer slightly above surface
    const cloudGeo = new THREE.SphereGeometry(1.522, 64, 64);
    const cloudMat = new THREE.MeshPhongMaterial({
      map: cloudsTex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.rotation.y = -1.6;
    earthGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    // Directional sun light for clouds
    const sunLight = new THREE.DirectionalLight(0xeef6ff, 1.35);
    sunLight.position.copy(sunDir).multiplyScalar(12);
    scene.add(sunLight);
    const ambientLight = new THREE.AmbientLight(0x10203a, 0.35);
    scene.add(ambientLight);

    // Fresnel blue atmospheric halo shell
    const atmosGeo = new THREE.SphereGeometry(1.74, 64, 64);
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

    // Sleek, razor-sharp tilted glowing cyan orbital data arc
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = Math.PI * 0.42;
    orbitGroup.rotation.y = -0.24;
    earthGroup.add(orbitGroup);

    const orbitArcGeo = new THREE.TorusGeometry(2.08, 0.008, 12, 180, Math.PI * 1.45);
    const orbitArcMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orbitArc = new THREE.Mesh(orbitArcGeo, orbitArcMat);
    orbitGroup.add(orbitArc);
    disposables.push(orbitArcGeo, orbitArcMat);

    // Subtle crisp head dot sweeping along the orbital arc
    const pulseGeo = new THREE.SphereGeometry(0.032, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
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

    const startTime = performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      setProgress(t);

      // Smooth cubic ease-out cinematic camera flight from deep space toward the lit rim
      if (!reducedMotion) {
        const eased = 1 - Math.pow(1 - t, 3.0);
        const startZ = 12.2;
        const endZ = width < 640 ? 5.6 : 4.25;
        camera.position.z = startZ + (endZ - startZ) * eased;
        camera.position.x = -0.65 * (1 - eased);
        camera.position.y = 0.9 * (1 - eased) + 0.12 * eased;
      }
      camera.lookAt(0, -0.18, 0);

      // Slow, silky orbital rotation
      const sec = elapsed / 1000;
      earthMesh.rotation.y = -1.9 + sec * 0.085;
      cloudMesh.rotation.y = -1.6 + sec * 0.115;
      starPoints.rotation.y = sec * 0.012;

      // Sweep orbital arc + glowing comet dot
      orbitGroup.rotation.z = sec * 0.22;
      const headAngle = Math.PI * 1.45;
      pulseDot.position.set(Math.cos(headAngle) * 2.08, Math.sin(headAngle) * 2.08, 0);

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

  // Reveal bold 3D metallic/glass AI PULSE title as the camera settles near Earth (~1.8s)
  const titleAlpha = progress < 0.36 ? 0 : progress < 0.62 ? (progress - 0.36) / 0.26 : 1;
  const titleTranslateY = (1 - titleAlpha) * 20;
  const titleScale = 0.94 + titleAlpha * 0.06;

  return (
    <div
      className="fixed inset-0 z-[98] flex flex-col items-center justify-center overflow-hidden bg-[#02040a] text-white"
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
      {/* Faint nebula atmospheric backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 45% at 22% 18%, rgba(14, 165, 233, 0.10), transparent 62%), radial-gradient(ellipse 50% 40% at 78% 82%, rgba(99, 102, 241, 0.08), transparent 60%)',
        }}
        aria-hidden="true"
      />

      {/* Full-screen Three.js WebGL Mount */}
      {!webglFailed ? (
        <div
          ref={mountRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
      ) : (
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(14,165,233,0.32),rgba(2,4,10,0.95)_62%)]"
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
        <div className="relative">
          <h1 className="webgl-chrome-title font-hero text-5xl font-extrabold uppercase tracking-[0.26em] sm:text-7xl">
            AI PULSE
          </h1>
        </div>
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

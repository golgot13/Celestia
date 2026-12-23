import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BODY_CLASS_LABELS,
  computeCataloguePositionsAu,
  evaluateBodyOrientation,
  poleDirectionEcliptic,
  sampleHeliocentricOrbitAu,
  siderealPeriodDays,
  SOLAR_SYSTEM_CATALOGUE,
  SolarSystemBody,
} from '../lib/bodies';
import {
  comovingDistanceMpc,
  evaluateCosmology,
  luminosityDistanceMpc,
  UNIVERSE_MODELS,
  UniverseModelId,
} from '../lib/cosmology';
import { degToRad, julianDayToDate } from '../lib/geo';

interface SpaceSimulatorWorkspaceProps {
  initialJulianDay: number;
}

const TIME_SCALE_PRESETS = [
  { label: '1× (temps réel)', daysPerSec: 1 / 86400 },
  { label: '1 h/s', daysPerSec: 1 / 24 },
  { label: '1 j/s', daysPerSec: 1 },
  { label: '10 j/s', daysPerSec: 10 },
  { label: '60 j/s', daysPerSec: 60 },
];

/** Visual radial compression mapping AU -> scene units while preserving exact ecliptic angles */
function auToVisualRadius(au: number): number {
  if (au <= 0) return 0;
  return 7.5 + 17.5 * Math.log1p(au * 1.35);
}

function auVectorToScene(posAu: [number, number, number]): [number, number, number] {
  const r = Math.hypot(posAu[0], posAu[1], posAu[2]);
  if (r < 1e-9) return [0, 0, 0];
  const scale = auToVisualRadius(r) / r;
  // Map ecliptic (x, y, z) -> Three.js right-handed (x, z_up -> y, -y -> z)
  return [posAu[0] * scale, posAu[2] * scale, -posAu[1] * scale];
}

function visualBodyRadius(body: SolarSystemBody): number {
  if (body.name === 'Sun') return 3.6;
  if (body.bodyClass === 'GasGiant') return 1.85 * Math.pow(body.equatorialRadiusKm / 71492, 0.55);
  if (body.bodyClass === 'IceGiant') return 1.25;
  if (body.bodyClass === 'TerrestrialPlanet') {
    return 0.48 + 0.42 * (body.equatorialRadiusKm / 6378);
  }
  if (body.bodyClass === 'Satellite') {
    return 0.16 + 0.12 * (body.equatorialRadiusKm / 2634);
  }
  return 0.22;
}

function createProceduralSurfaceTexture(
  baseRgb: [number, number, number],
  seed: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const r0 = Math.round(baseRgb[0] * 255);
  const g0 = Math.round(baseRgb[1] * 255);
  const b0 = Math.round(baseRgb[2] * 255);
  ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
  ctx.fillRect(0, 0, 256, 128);

  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < 160; i++) {
    const x = rand() * 256;
    const y = rand() * 128;
    const rad = 2 + rand() * 11;
    const shade = (rand() - 0.5) * 48;
    ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r0 + shade))},${Math.max(
      0,
      Math.min(255, g0 + shade),
    )},${Math.max(0, Math.min(255, b0 + shade))},0.35)`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createRingTexture(bodyName: string, baseOpacity: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(512, 16);

  for (let x = 0; x < 512; x++) {
    const u = x / 511;
    let alpha = baseOpacity * Math.sin(u * Math.PI);
    let r = 212;
    let g = 196;
    let b = 164;

    if (bodyName === 'Saturn') {
      // C-ring, B-ring, Cassini Division (~0.62-0.68), A-ring, Encke gap
      const cassini = u > 0.61 && u < 0.68 ? 0.08 : 1.0;
      const encke = u > 0.87 && u < 0.89 ? 0.2 : 1.0;
      const innerFade = u < 0.18 ? u / 0.18 : 1.0;
      const fineBands = 0.78 + 0.22 * Math.sin(u * 95) * Math.cos(u * 37);
      alpha = Math.min(0.95, baseOpacity * cassini * encke * innerFade * fineBands * 1.25);
      r = Math.round(238 - u * 24);
      g = Math.round(220 - u * 26);
      b = Math.round(186 - u * 20);
    } else if (bodyName === 'Uranus') {
      const rings = Math.pow(Math.abs(Math.sin(u * 26)), 3);
      alpha = baseOpacity * (0.25 + 0.75 * rings);
      r = 160;
      g = 205;
      b = 225;
    } else {
      r = 175;
      g = 185;
      b = 205;
    }

    const aByte = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    for (let y = 0; y < 16; y++) {
      const idx = (y * 512 + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = aByte;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSolarPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uExposure: { value: 1.15 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uExposure;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }

      float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash(i);
        float n100 = hash(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash(i + vec3(1.0, 1.0, 1.0));
        return mix(
          mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
          mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
          f.z
        );
      }

      void main() {
        float mu = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        // Linear solar photosphere limb darkening u = 0.6
        float limb = 1.0 - 0.6 * (1.0 - mu);
        float g1 = noise(vLocalPos * 14.0 + vec3(uTime * 0.12, 0.0, -uTime * 0.08));
        float g2 = noise(vLocalPos * 32.0 - vec3(0.0, uTime * 0.18, uTime * 0.1));
        float gran = 0.90 + 0.14 * g1 + 0.08 * g2;
        vec3 coreColor = mix(vec3(1.0, 0.54, 0.16), vec3(1.0, 0.94, 0.78), pow(mu, 0.45));
        vec3 radiance = coreColor * limb * gran * uExposure * 1.45;
        vec3 mapped = radiance / (vec3(1.0) + radiance);
        gl_FragColor = vec4(mapped, 1.0);
      }
    `,
  });
}

function createAtmosphereMaterial(color: [number, number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color[0], color[1], color[2]) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndotv = max(dot(-normalize(vNormal), normalize(vViewDir)), 0.0);
        float rim = pow(1.0 - ndotv, 2.6);
        gl_FragColor = vec4(uColor * 1.25, rim * 0.62);
      }
    `,
  });
}

export const SpaceSimulatorWorkspace: React.FC<SpaceSimulatorWorkspaceProps> = ({
  initialJulianDay,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [focusedBodyName, setFocusedBodyName] = useState<string>('Saturn');
  const [paused, setPaused] = useState<boolean>(false);
  const [timeScaleIdx, setTimeScaleIdx] = useState<number>(2); // 1 j/s
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [exposure, setExposure] = useState<number>(1.15);
  const [dockExpanded, setDockExpanded] = useState<boolean>(true);
  const [cosmologyOpen, setCosmologyOpen] = useState<boolean>(false);
  const [universeModelId, setUniverseModelId] = useState<UniverseModelId>('PlanckLambdaCdm');
  const [redshiftZ, setRedshiftZ] = useState<number>(1.0);
  const [simJulianDayDisplay, setSimJulianDayDisplay] = useState<number>(initialJulianDay);
  const [resetSignal, setResetSignal] = useState<number>(0);

  // Refs synced to the Three.js loop so UI updates never tear down WebGL
  const focusedBodyRef = useRef(focusedBodyName);
  focusedBodyRef.current = focusedBodyName;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const daysPerSecRef = useRef(TIME_SCALE_PRESETS[timeScaleIdx].daysPerSec);
  daysPerSecRef.current = TIME_SCALE_PRESETS[timeScaleIdx].daysPerSec;
  const showGuidesRef = useRef(showGuides);
  showGuidesRef.current = showGuides;
  const exposureRef = useRef(exposure);
  exposureRef.current = exposure;
  const simJdRef = useRef(initialJulianDay);
  const cameraSnapNeededRef = useRef(true);

  useEffect(() => {
    cameraSnapNeededRef.current = true;
  }, [focusedBodyName, resetSignal]);

  // Keyboard shortcuts matching ui3d_app.md
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGuides((g) => !g);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockExpanded((d) => !d);
      } else if (e.key === 'r' || e.key === 'R') {
        setResetSignal((n) => n + 1);
      } else if (e.key === '[') {
        setTimeScaleIdx((i) => Math.max(0, i - 1));
      } else if (e.key === ']') {
        setTimeScaleIdx((i) => Math.min(TIME_SCALE_PRESETS.length - 1, i + 1));
      } else if (e.key === '-' || e.key === '_') {
        setExposure((v) => Math.max(0.5, Number((v - 0.1).toFixed(2))));
      } else if (e.key === '=' || e.key === '+') {
        setExposure((v) => Math.min(2.2, Number((v + 0.1).toFixed(2))));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mount Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04070d);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 1600);
    camera.position.set(16, 12, 26);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = exposureRef.current;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.22;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.9;
    controls.maxDistance = 420;

    // Cancel camera glide when user grabs orbit controls
    let userDragging = false;
    controls.addEventListener('start', () => {
      userDragging = true;
      cameraSnapNeededRef.current = false;
    });
    controls.addEventListener('end', () => {
      userDragging = false;
    });

    // Lighting: warm solar PointLight at origin + cool ambient HemisphereLight fill
    const sunLight = new THREE.PointLight(0xfff6e5, 4.0, 0, 0.0);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    const hemiFill = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.55);
    scene.add(hemiFill);

    // Background Starfield with realistic spectral color variation
    const starCount = 2400;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    let starSeed = 20260916;
    const starRand = () => {
      starSeed = (Math.imul(1664525, starSeed) + 1013904223) >>> 0;
      return starSeed / 4294967296;
    };
    const starPalette = [
      [0.76, 0.85, 1.0],
      [0.95, 0.96, 1.0],
      [1.0, 0.94, 0.82],
      [1.0, 0.82, 0.62],
    ];
    for (let i = 0; i < starCount; i++) {
      const u = starRand() * 2 - 1;
      const theta = starRand() * Math.PI * 2;
      const r = 680 + starRand() * 140;
      const s = Math.sqrt(1 - u * u);
      starPositions[i * 3] = r * s * Math.cos(theta);
      starPositions[i * 3 + 1] = r * u;
      starPositions[i * 3 + 2] = r * s * Math.sin(theta);
      const c = starPalette[Math.floor(starRand() * starPalette.length)];
      const bright = 0.55 + starRand() * 0.45;
      starColors[i * 3] = c[0] * bright;
      starColors[i * 3 + 1] = c[1] * bright;
      starColors[i * 3 + 2] = c[2] * bright;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.5,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Build all Solar System bodies & orbital guide ellipses
    const textureLoader = new THREE.TextureLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const sharedSphereGeo = new THREE.SphereGeometry(1, 36, 24);
    const disposables: Array<{ dispose: () => void }> = [
      starGeo,
      starMat,
      sharedSphereGeo,
      envTarget,
    ];

    const bodyGroups = new Map<string, THREE.Group>();
    const spinMeshes = new Map<string, THREE.Mesh>();
    const bodyVisualRadii = new Map<string, number>();
    const guideGroup = new THREE.Group();
    scene.add(guideGroup);

    const sunMaterial = createSolarPhotosphereMaterial();
    disposables.push(sunMaterial);

    SOLAR_SYSTEM_CATALOGUE.forEach((body, idx) => {
      const group = new THREE.Group();
      group.name = body.name;
      const radius = visualBodyRadius(body);
      bodyVisualRadii.set(body.name, radius);

      let meshMat: THREE.Material;
      if (body.name === 'Sun') {
        meshMat = sunMaterial;
      } else {
        const mapTex = body.texturePath
          ? textureLoader.load(body.texturePath)
          : createProceduralSurfaceTexture(body.baseColor, 1000 + idx * 73);
        mapTex.colorSpace = THREE.SRGBColorSpace;
        mapTex.anisotropy = maxAniso;
        disposables.push(mapTex);

        meshMat = new THREE.MeshStandardMaterial({
          map: mapTex,
          color: 0xffffff,
          roughness: body.bodyClass === 'GasGiant' || body.bodyClass === 'IceGiant' ? 0.78 : 0.85,
          metalness: 0.04,
        });
        disposables.push(meshMat);
      }

      const planetMesh = new THREE.Mesh(sharedSphereGeo, meshMat);
      // Apply geometric flattening along local polar Y axis
      planetMesh.scale.set(radius, radius * (1 - body.flattening), radius);
      group.add(planetMesh);
      spinMeshes.set(body.name, planetMesh);

      // Atmospheric Rayleigh halo shell for bodies with atmospheres
      if (body.atmosphereScaleHeightKm > 0 && body.name !== 'Sun') {
        const atmoMat = createAtmosphereMaterial(body.atmosphereColor);
        const atmoMesh = new THREE.Mesh(sharedSphereGeo, atmoMat);
        atmoMesh.scale.set(radius * 1.07, radius * (1 - body.flattening) * 1.07, radius * 1.07);
        group.add(atmoMesh);
        disposables.push(atmoMat);
      }

      // Planetary rings
      if (body.ring) {
        const innerR = radius * (body.ring.innerRadiusKm / body.equatorialRadiusKm);
        const outerR = radius * (body.ring.outerRadiusKm / body.equatorialRadiusKm);
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 72);
        // Remap ring UVs radially from inner to outer edge
        const posAttr = ringGeo.attributes.position;
        const uvAttr = ringGeo.attributes.uv;
        for (let i = 0; i < posAttr.count; i++) {
          const rx = posAttr.getX(i);
          const ry = posAttr.getY(i);
          const rDist = Math.hypot(rx, ry);
          const u = (rDist - innerR) / Math.max(1e-5, outerR - innerR);
          uvAttr.setXY(i, u, 0.5);
        }
        ringGeo.rotateX(-Math.PI / 2);

        const ringTex = createRingTexture(body.name, body.ring.normalOpticalDepth);
        const ringMat = new THREE.MeshBasicMaterial({
          map: ringTex,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        group.add(ringMesh);
        disposables.push(ringGeo, ringTex, ringMat);
      }

      scene.add(group);
      bodyGroups.set(body.name, group);

      // Orbital guide path for heliocentric bodies
      if (body.orbit.kind === 'Heliocentric') {
        const samples = sampleHeliocentricOrbitAu(body.orbit, 128);
        const linePts = samples.map((pt) => {
          const v = auVectorToScene(pt);
          return new THREE.Vector3(v[0], v[1], v[2]);
        });
        const orbitGeo = new THREE.BufferGeometry().setFromPoints(linePts);
        const orbitColor =
          body.bodyClass === 'MinorPlanet'
            ? 0x334155
            : body.name === 'Earth'
              ? 0x06b6d4
              : 0x3b4d68;
        const orbitMat = new THREE.LineBasicMaterial({
          color: orbitColor,
          transparent: true,
          opacity: body.bodyClass === 'MinorPlanet' ? 0.32 : 0.55,
        });
        const orbitLine = new THREE.Line(orbitGeo, orbitMat);
        guideGroup.add(orbitLine);
        disposables.push(orbitGeo, orbitMat);
      }
    });

    // Reusable scratch vectors for zero-GC animation loop
    const _targetPos = new THREE.Vector3();
    const _desiredCamPos = new THREE.Vector3();
    const _prevTargetPos = new THREE.Vector3();
    const _deltaMove = new THREE.Vector3();
    const _upAxis = new THREE.Vector3(0, 1, 0);
    const _poleDir = new THREE.Vector3();
    const _quat = new THREE.Quaternion();
    const _bodyUp = new THREE.Vector3();
    const _toSun = new THREE.Vector3();
    const _eqSun = new THREE.Vector3();
    const _eqSide = new THREE.Vector3();
    const _camDir = new THREE.Vector3();
    let hasPrevTarget = false;
    let lastFocusedName = '';

    /** Compute a sunlit 3/4 gibbous camera position elevated above the body's equatorial/ring plane */
    const computeSunlitCameraPos = (
      name: string,
      group: THREE.Group,
      radius: number,
      out: THREE.Vector3,
    ) => {
      if (name === 'Sun') {
        out.set(
          group.position.x + radius * 8.2,
          group.position.y + radius * 4.6,
          group.position.z + radius * 9.0,
        );
        return;
      }

      _bodyUp.set(0, 1, 0).applyQuaternion(group.quaternion).normalize();
      // Keep north pole pointing generally upward relative to ecliptic +Y for intuitive orientation
      if (_bodyUp.y < 0) _bodyUp.negate();

      _toSun.copy(group.position).negate();
      if (_toSun.lengthSq() < 1e-6) {
        _toSun.set(1, 0, 0);
      } else {
        _toSun.normalize();
      }

      // Project sunlit vector onto the body's equatorial plane
      const sunDotUp = _toSun.dot(_bodyUp);
      _eqSun.copy(_toSun).addScaledVector(_bodyUp, -sunDotUp);
      if (_eqSun.lengthSq() < 1e-6) {
        _eqSun.set(1, 0, 0);
      } else {
        _eqSun.normalize();
      }

      _eqSide.crossVectors(_bodyUp, _eqSun).normalize();

      // 34 deg phase angle from sub-solar point + 30 deg elevation above equatorial/ring plane
      const phaseRad = degToRad(34);
      const elevRad = degToRad(name === 'Saturn' || name === 'Uranus' ? 30 : 22);
      const cosElev = Math.cos(elevRad);
      const sinElev = Math.sin(elevRad);

      _camDir
        .set(0, 0, 0)
        .addScaledVector(_eqSun, Math.cos(phaseRad) * cosElev)
        .addScaledVector(_eqSide, Math.sin(phaseRad) * cosElev)
        .addScaledVector(_bodyUp, sinElev)
        .normalize();

      const distMult = name === 'Saturn' ? 5.1 : name === 'Jupiter' ? 4.4 : 4.1;
      out.copy(group.position).addScaledVector(_camDir, radius * distMult);
    };

    // Position update helper
    const updateBodyTransforms = (jd: number) => {
      const positionsAu = computeCataloguePositionsAu(jd);
      const visualPositions = new Map<string, [number, number, number]>();

      for (const body of SOLAR_SYSTEM_CATALOGUE) {
        if (body.orbit.kind === 'Satellite') continue;
        const posAu = positionsAu.get(body.name) ?? [0, 0, 0];
        visualPositions.set(body.name, auVectorToScene(posAu));
      }

      // Place satellites visibly around their parent's visual radius
      for (const body of SOLAR_SYSTEM_CATALOGUE) {
        if (body.orbit.kind !== 'Satellite') continue;
        const satOrbit = body.orbit;
        const parentVis = visualPositions.get(satOrbit.parent) ?? [0, 0, 0];
        const parentPosAu = positionsAu.get(satOrbit.parent) ?? [0, 0, 0];
        const satPosAu = positionsAu.get(body.name) ?? [0, 0, 0];
        const dx = satPosAu[0] - parentPosAu[0];
        const dy = satPosAu[1] - parentPosAu[1];
        const dz = satPosAu[2] - parentPosAu[2];
        const dirLen = Math.hypot(dx, dy, dz) || 1;

        const parentBody = SOLAR_SYSTEM_CATALOGUE.find((b) => b.name === satOrbit.parent);
        const parentVisR = bodyVisualRadii.get(satOrbit.parent) ?? 1.0;
        const ratio = parentBody ? satOrbit.semiMajorAxisKm / parentBody.equatorialRadiusKm : 10;
        const visualSatDist = parentVisR * (1.85 + 0.72 * Math.log1p(ratio * 0.45));

        visualPositions.set(body.name, [
          parentVis[0] + (dx / dirLen) * visualSatDist,
          parentVis[1] + (dz / dirLen) * visualSatDist,
          parentVis[2] - (dy / dirLen) * visualSatDist,
        ]);
      }

      for (const body of SOLAR_SYSTEM_CATALOGUE) {
        const group = bodyGroups.get(body.name);
        const spinMesh = spinMeshes.get(body.name);
        const vis = visualPositions.get(body.name);
        if (!group || !vis) continue;

        group.position.set(vis[0], vis[1], vis[2]);

        const ori = evaluateBodyOrientation(body.rotation, jd);
        const poleEcl = poleDirectionEcliptic(ori.poleRaDeg, ori.poleDecDeg);
        // Ecliptic -> Three.js frame
        _poleDir.set(poleEcl[0], poleEcl[2], -poleEcl[1]).normalize();
        _quat.setFromUnitVectors(_upAxis, _poleDir);
        group.quaternion.copy(_quat);

        if (spinMesh) {
          spinMesh.rotation.y = degToRad(ori.primeMeridianDeg);
        }
      }
    };

    // Initial placement before first frame
    updateBodyTransforms(simJdRef.current);
    const initialGroup = bodyGroups.get(focusedBodyRef.current);
    if (initialGroup) {
      const r = bodyVisualRadii.get(focusedBodyRef.current) ?? 1.5;
      controls.target.copy(initialGroup.position);
      computeSunlitCameraPos(focusedBodyRef.current, initialGroup, r, camera.position);
      _prevTargetPos.copy(initialGroup.position);
      hasPrevTarget = true;
      lastFocusedName = focusedBodyRef.current;
      cameraSnapNeededRef.current = false;
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastNow = performance.now();
    let lastHudSync = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.15, (now - lastNow) / 1000);
      lastNow = now;

      if (!pausedRef.current) {
        simJdRef.current += daysPerSecRef.current * dt;
      }

      sunMaterial.uniforms.uTime.value = now * 0.001;
      sunMaterial.uniforms.uExposure.value = exposureRef.current;
      renderer.toneMappingExposure = exposureRef.current;
      guideGroup.visible = showGuidesRef.current;

      updateBodyTransforms(simJdRef.current);

      const focusName = focusedBodyRef.current;
      const focusGroup = bodyGroups.get(focusName);
      if (focusGroup) {
        _targetPos.copy(focusGroup.position);
        const r = bodyVisualRadii.get(focusName) ?? 1.2;

        if (focusName !== lastFocusedName) {
          lastFocusedName = focusName;
          cameraSnapNeededRef.current = true;
          hasPrevTarget = false;
        }

        if (cameraSnapNeededRef.current && !userDragging) {
          computeSunlitCameraPos(focusName, focusGroup, r, _desiredCamPos);
          const alpha = isSoftwareGl ? 1.0 : 1 - Math.exp(-5.5 * dt);
          controls.target.lerp(_targetPos, alpha);
          camera.position.lerp(_desiredCamPos, alpha);
          if (camera.position.distanceTo(_desiredCamPos) < 0.08) {
            cameraSnapNeededRef.current = false;
          }
          _prevTargetPos.copy(_targetPos);
          hasPrevTarget = true;
        } else if (hasPrevTarget) {
          // Track moving body seamlessly without overriding user's orbit offset
          _deltaMove.subVectors(_targetPos, _prevTargetPos);
          controls.target.add(_deltaMove);
          camera.position.add(_deltaMove);
          _prevTargetPos.copy(_targetPos);
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Throttled HUD timestamp sync (~4 Hz max)
      if (now - lastHudSync > 250) {
        lastHudSync = now;
        setSimJulianDayDisplay(simJdRef.current);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  const focusedBody = useMemo(
    () =>
      SOLAR_SYSTEM_CATALOGUE.find((b) => b.name === focusedBodyName) ?? SOLAR_SYSTEM_CATALOGUE[0],
    [focusedBodyName],
  );

  const focusedMetrics = useMemo(() => {
    const posMap = computeCataloguePositionsAu(simJulianDayDisplay);
    const p = posMap.get(focusedBody.name) ?? [0, 0, 0];
    const earth = posMap.get('Earth') ?? [1, 0, 0];
    const helioAu = Math.hypot(p[0], p[1], p[2]);
    const geoAu = Math.hypot(p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]);
    const periodDays = siderealPeriodDays(focusedBody.rotation);
    return { helioAu, geoAu, periodDays };
  }, [focusedBody, simJulianDayDisplay]);

  // FLRW Cosmology observables & distance-redshift curve
  const activeUniversePreset = useMemo(
    () => UNIVERSE_MODELS.find((m) => m.id === universeModelId) ?? UNIVERSE_MODELS[0],
    [universeModelId],
  );

  const cosmoObservables = useMemo(
    () => evaluateCosmology(activeUniversePreset.parameters, redshiftZ),
    [activeUniversePreset, redshiftZ],
  );

  const cosmoCurve = useMemo(() => {
    const pts: Array<{ z: number; dc: number; dl: number }> = [];
    for (let i = 0; i <= 25; i++) {
      const z = (i / 25) * 4.0;
      pts.push({
        z,
        dc: comovingDistanceMpc(activeUniversePreset.parameters, z),
        dl: luminosityDistanceMpc(activeUniversePreset.parameters, z),
      });
    }
    return pts;
  }, [activeUniversePreset]);

  const simDateLabel = julianDayToDate(simJulianDayDisplay).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#04070D]"
      data-testid="space-simulator"
      data-focused-body={focusedBody.name}
      data-sim-paused={paused ? 'true' : 'false'}
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Minimal Top-Left Scientific Spec Readout (unobtrusive, no backdrop-blur) */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 max-w-sm border border-slate-800/90 bg-[#0A0F1A]/92 px-4 py-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-100">{focusedBody.frenchName}</h2>
          <span className="font-mono text-xs text-cyan-400">
            {BODY_CLASS_LABELS[focusedBody.bodyClass]}
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-slate-300">
          <div>
            <span className="text-slate-500">Rayon éq.:</span>{' '}
            {focusedBody.equatorialRadiusKm.toLocaleString('fr-FR')} km
          </div>
          <div>
            <span className="text-slate-500">Albédo:</span>{' '}
            {focusedBody.geometricAlbedo.toFixed(3)}
          </div>
          <div>
            <span className="text-slate-500">Dist. Soleil:</span>{' '}
            {focusedMetrics.helioAu.toFixed(3)} UA
          </div>
          <div>
            <span className="text-slate-500">Dist. Terre:</span>{' '}
            {focusedMetrics.geoAu.toFixed(3)} UA
          </div>
          <div>
            <span className="text-slate-500">Rotation:</span>{' '}
            {Number.isFinite(focusedMetrics.periodDays)
              ? `${(focusedMetrics.periodDays * 24).toFixed(1)} h`
              : '—'}
          </div>
          <div>
            <span className="text-slate-500">Surface:</span>{' '}
            {focusedBody.texturePath ? 'Carte réelle' : 'Relief procédural'}
          </div>
        </div>
        <div className="mt-2 border-t border-slate-800/80 pt-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
          {simDateLabel} · JJ {simJulianDayDisplay.toFixed(2)}
        </div>
      </div>

      {/* Collapsible FLRW Cosmology Drawer (Right side only when explicitly opened) */}
      {cosmologyOpen && (
        <aside
          aria-label="Simulateur de cosmologie FLRW"
          className="absolute right-4 top-4 bottom-24 z-20 w-[340px] max-w-[calc(100vw-2rem)] overflow-y-auto border border-slate-700 bg-[#0A0F1A]/96 p-4 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Cosmologie FLRW</h3>
              <p className="text-[11px] text-slate-400">
                Fond homogène isotrope · H₀ = {activeUniversePreset.parameters.h0KmSMpc} km/s/Mpc
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCosmologyOpen(false)}
              aria-label="Fermer le panneau cosmologie"
              className="p-1 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Modèle d&apos;univers</span>
            <select
              aria-label="Modèle d'univers FLRW"
              value={universeModelId}
              onChange={(e) => setUniverseModelId(e.target.value as UniverseModelId)}
              className="w-full border border-slate-700 bg-[#07090E] px-2.5 py-2 text-xs text-slate-100"
            >
              {UNIVERSE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1">
            <div className="flex justify-between font-mono text-xs tabular-nums text-slate-300">
              <label htmlFor="flrw-redshift">Redshift z</label>
              <span className="text-cyan-400 font-semibold">z = {redshiftZ.toFixed(2)}</span>
            </div>
            <input
              id="flrw-redshift"
              type="range"
              min={0.05}
              max={6.0}
              step={0.05}
              value={redshiftZ}
              onChange={(e) => setRedshiftZ(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>

          {/* Density Parameters */}
          <div className="grid grid-cols-3 gap-2 border border-slate-800 bg-[#07090E] p-2.5 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-slate-500">Ω_m</div>
              <div className="text-slate-200">{activeUniversePreset.parameters.omegaMatter}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Ω_Λ</div>
              <div className="text-slate-200">{activeUniversePreset.parameters.omegaLambda}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Ω_k ({cosmoObservables.geometry})</div>
              <div className="text-cyan-400">{cosmoObservables.omegaK.toFixed(3)}</div>
            </div>
          </div>

          {/* Computed Observables */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-500">H(z)</div>
              <div className="text-slate-100 font-medium">
                {cosmoObservables.hubbleZ.toFixed(2)} km/s/Mpc
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Âge univers</div>
              <div className="text-slate-100 font-medium">
                {cosmoObservables.ageGyr !== null
                  ? `${cosmoObservables.ageGyr.toFixed(2)} Gyr`
                  : 'Infini (de Sitter)'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Regard en arrière</div>
              <div className="text-slate-200">{cosmoObservables.lookbackGyr.toFixed(2)} Gyr</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Facteur d&apos;échelle a</div>
              <div className="text-slate-200">{cosmoObservables.scaleFactor.toFixed(4)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Dist. comobile</div>
              <div className="text-slate-200">{cosmoObservables.comovingMpc.toFixed(0)} Mpc</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Dist. luminosité</div>
              <div className="text-cyan-400">{cosmoObservables.luminosityMpc.toFixed(0)} Mpc</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Dist. angulaire</div>
              <div className="text-slate-200">
                {cosmoObservables.angularDiameterMpc.toFixed(0)} Mpc
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Module μ(z)</div>
              <div className="text-slate-200">
                {cosmoObservables.distanceModulusMag !== null
                  ? `${cosmoObservables.distanceModulusMag.toFixed(2)} mag`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Décélération q(z)</div>
              <div className="text-slate-200">{cosmoObservables.decelerationQ.toFixed(3)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Croissance D(a)</div>
              <div className="text-slate-200">{cosmoObservables.growthFactor.toFixed(3)}</div>
            </div>
          </div>

          {/* Distance-Redshift Curve SVG */}
          <div className="space-y-1">
            <div className="text-[11px] font-mono text-slate-400">
              d_L(z) [cyan] &amp; d_C(z) [ambre] (Mpc, z ∈ [0, 4])
            </div>
            <svg
              viewBox="0 0 280 120"
              className="w-full h-28 border border-slate-800 bg-[#07090E]"
              role="img"
              aria-label="Courbe distance cosmologique en fonction du redshift"
            >
              <line x1="24" y1="100" x2="268" y2="100" stroke="#334155" />
              <line x1="24" y1="12" x2="24" y2="100" stroke="#334155" />
              {(() => {
                const maxD = Math.max(1000, ...cosmoCurve.map((p) => p.dl));
                const pathDl = cosmoCurve
                  .map((p, i) => {
                    const x = 24 + (p.z / 4.0) * 244;
                    const y = 100 - (p.dl / maxD) * 84;
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ');
                const pathDc = cosmoCurve
                  .map((p, i) => {
                    const x = 24 + (p.z / 4.0) * 244;
                    const y = 100 - (p.dc / maxD) * 84;
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ');
                return (
                  <>
                    <path d={pathDl} fill="none" stroke="#06b6d4" strokeWidth="1.8" />
                    <path
                      d={pathDc}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                    />
                  </>
                );
              })()}
            </svg>
          </div>
        </aside>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center max-w-[95vw]">
        <button
          type="button"
          onClick={() => setDockExpanded((d) => !d)}
          aria-expanded={dockExpanded}
          className="inline-flex items-center gap-1.5 border border-b-0 border-slate-700 bg-[#0A0F1A]/95 px-3 py-1 text-[11px] font-mono text-slate-300 hover:text-cyan-300 transition-colors"
        >
          {dockExpanded ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" /> Masquer contrôles (H)
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" /> Afficher contrôles (H)
            </>
          )}
        </button>

        {dockExpanded && (
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-center gap-2 border border-slate-700 bg-[#0A0F1A]/95 px-3 py-2">
            {/* Focus Body Selector */}
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <span className="sr-only">Corps ciblé</span>
              <select
                aria-label="Corps du système solaire"
                value={focusedBodyName}
                onChange={(e) => setFocusedBodyName(e.target.value)}
                className="border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {SOLAR_SYSTEM_CATALOGUE.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.frenchName}
                  </option>
                ))}
              </select>
            </label>

            {/* Play / Pause */}
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#07090E] px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-500 transition-colors whitespace-nowrap shrink-0"
            >
              {paused ? <Play className="h-3.5 w-3.5 text-cyan-400" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'Reprendre' : 'Pause'}
            </button>

            {/* Time Scale */}
            <select
              aria-label="Accélération du temps"
              value={timeScaleIdx}
              onChange={(e) => setTimeScaleIdx(Number(e.target.value))}
              className="border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              {TIME_SCALE_PRESETS.map((preset, idx) => (
                <option key={preset.label} value={idx}>
                  {preset.label}
                </option>
              ))}
            </select>

            {/* Guides Toggle */}
            <button
              type="button"
              onClick={() => setShowGuides((g) => !g)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                showGuides
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-700 bg-[#07090E] text-slate-400'
              }`}
            >
              {showGuides ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Orbites
            </button>

            {/* Exposure */}
            <label className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400">
              <span>Exp</span>
              <input
                type="range"
                aria-label="Exposition d'affichage"
                min={0.6}
                max={2.0}
                step={0.05}
                value={exposure}
                onChange={(e) => setExposure(Number(e.target.value))}
                className="w-20 accent-cyan-500"
              />
            </label>

            {/* Reset Camera */}
            <button
              type="button"
              onClick={() => setResetSignal((n) => n + 1)}
              aria-label="Réinitialiser la caméra"
              className="inline-flex items-center gap-1 border border-slate-700 bg-[#07090E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            {/* Cosmology FLRW Drawer Toggle */}
            <button
              type="button"
              onClick={() => setCosmologyOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cosmologyOpen
                  ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-[#07090E] text-slate-200 hover:border-amber-500/60'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Cosmologie FLRW
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

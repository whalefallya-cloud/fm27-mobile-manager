import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Radio } from 'lucide-react';
import type { Club, LiveMatchState } from '../types/game';
import { Pitch2D } from './Pitch2D';
import { displayClubName, displayPlayerName, tL, useLang } from '../i18n';
import { displayStadium } from '../i18n/gameLabels';
import { assetUrl } from '../utils/assetUrl';
import {
  captureMatchSnapshot,
  sampleInterpolatedBall,
  sampleInterpolatedPlayer,
  type MatchFrameBuffer
} from '../utils/ballInterpolation';
import {
  blendWeights,
  createBodyState,
  kickPulse,
  stepBody,
  type BodyState,
  type LocoClip
} from '../utils/locomotion';
import { KIT_PATTERN_ID, kitSpecFor, resolveKitClash, type KitSpec } from '../utils/kit';

interface Match3DProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  speed?: number;
  frameRef?: React.MutableRefObject<MatchFrameBuffer>;
  /** REQ-G3 replay: force a camera angle (multi-angle cuts). */
  forcedCameraMode?: MatchCameraMode | null;
}

interface HumanPlayerRig {
  group: THREE.Group;
  placeholder: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  prevX: number;
  prevZ: number;
  stridePhase: number;
  /** Render-layer body (velocity/accel/turn limits), see utils/locomotion. */
  body: BodyState;
  locoPhase: number;
  locoWeights: Record<LocoClip, number>;
  specialClip?: 'slide' | 'jump' | 'dive' | 'celebrate' | 'gk_ready' | null;
  mixer?: THREE.AnimationMixer;
  actions?: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    jog?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
    slide?: THREE.AnimationAction;
    jump?: THREE.AnimationAction;
    dive?: THREE.AnimationAction;
    celebrate?: THREE.AnimationAction;
    gk_ready?: THREE.AnimationAction;
  };
  activeClip?: 'idle' | 'walk' | 'jog' | 'run' | 'slide' | 'jump' | 'dive' | 'celebrate' | 'gk_ready';
  glbReady?: boolean;
  /** REQ-E3/G4 procedural bone overlays on the existing skeleton. */
  bones?: Record<string, THREE.Object3D>;
  boneRestore?: { bone: THREE.Object3D; quat: THREE.Quaternion }[];
}

const clampVal = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function createPitchTexture(variant = 0): THREE.CanvasTexture {
  const w = 1024;
  const h = 696;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm natural floodlit stadium turf (matching reference broadcast color balance)
  ctx.fillStyle = '#4c8b30';
  ctx.fillRect(0, 0, w, h);

  // REQ-E5: mowing pattern differs by ground — vertical stripes,
  // checkerboard, or horizontal bands, seeded by the home club.
  const stripes = 18;
  const sw = w / stripes;
  if (variant === 1) {
    const rows = 12;
    const rh = h / rows;
    for (let i = 0; i < stripes; i++) {
      for (let j = 0; j < rows; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#5c9d3c' : '#4a852e';
        ctx.fillRect(i * sw, j * rh, sw + 0.6, rh + 0.6);
      }
    }
  } else if (variant === 2) {
    const bands = 12;
    const bh = h / bands;
    for (let j = 0; j < bands; j++) {
      ctx.fillStyle = j % 2 === 0 ? '#5c9d3c' : '#4a852e';
      ctx.fillRect(0, j * bh, w, bh + 0.6);
    }
  } else {
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5c9d3c' : '#4a852e';
      ctx.fillRect(i * sw, 0, sw + 0.6, h);
    }
  }

  // Floodlight center glow & subtle depth vignette toward touchlines
  const rad = ctx.createRadialGradient(w / 2, h * 0.45, 60, w / 2, h / 2, w * 0.62);
  rad.addColorStop(0, 'rgba(255,255,215,0.16)');
  rad.addColorStop(0.58, 'rgba(255,255,220,0.03)');
  rad.addColorStop(1, 'rgba(10,30,10,0.22)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Fine organic grass grain speckles
  for (let i = 0; i < 8000; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(217,249,157,0.07)' : 'rgba(20,52,18,0.08)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Realistic subtle penalty-mouth & center-spot worn grass patches
  const drawWear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    rg.addColorStop(0, `rgba(132,112,68,${alpha})`);
    rg.addColorStop(0.6, `rgba(104,108,58,${alpha * 0.45})`);
    rg.addColorStop(1, 'rgba(104,108,58,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWear(54, h / 2, 42, 66, 0.28);
  drawWear(w - 54, h / 2, 42, 66, 0.28);
  drawWear(w / 2, h / 2, 28, 28, 0.14);

  // Crisp FIFA white pitch lines
  const padX = 24;
  const padY = 20;
  const pw = w - padX * 2;
  const ph = h - padY * 2;
  const pxPerM = pw / 105;
  const pyPerM = ph / 68;

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3.2;

  ctx.strokeRect(padX, padY, pw, ph);
  ctx.beginPath();
  ctx.moveTo(w / 2, padY);
  ctx.lineTo(w / 2, padY + ph);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 9.15 * pxPerM, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 4.2, 0, Math.PI * 2);
  ctx.fill();

  const boxW = 16.5 * pxPerM;
  const boxH = 40.32 * pyPerM;
  const sixW = 5.5 * pxPerM;
  const sixH = 18.32 * pyPerM;
  const penDist = 11 * pxPerM;

  ctx.strokeRect(padX, h / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX, h / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + penDist, h / 2, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + penDist, h / 2, 9.15 * pxPerM, -0.92, 0.92);
  ctx.stroke();

  ctx.strokeRect(padX + pw - boxW, h / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX + pw - sixW, h / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + pw - penDist, h / 2, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + pw - penDist, h / 2, 9.15 * pxPerM, Math.PI - 0.92, Math.PI + 0.92);
  ctx.stroke();

  const cR = 13;
  ctx.beginPath();
  ctx.arc(padX, padY, cR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + pw, padY, cR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX, padY + ph, cR, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + pw, padY + ph, cR, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Dense high-res stadium crowd texture: thousands of seated fans + concrete stair aisles
 * + tunnel vomitories + home-color mosaic pattern (eliminates clunky Lego blocks!).
 */
function createCrowdBowlTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark concrete tier base
  ctx.fillStyle = '#1c2432';
  ctx.fillRect(0, 0, w, h);

  const rows = 22;
  const rh = h / rows;
  const fanPalette = [
    primaryHex,
    primaryHex,
    primaryHex,
    secondaryHex,
    secondaryHex,
    '#e2e8f0',
    '#1e293b',
    '#334155',
    '#94a3b8'
  ];

  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    // Riser shadow strip
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(0, y, w, rh * 0.28);

    // Dense fan specks across each row
    for (let x = 0; x < w; x += 4.2) {
      const aisleX = x % 128;
      if (aisleX < 9) {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x, y + rh * 0.2, 4.2, rh * 0.8);
        continue;
      }
      // Subtle club-color mosaic blocks in mid-rows
      const inMosaic = r >= 4 && r <= 17 && (Math.floor(x / 64) + Math.floor(r / 5)) % 2 === 0;
      const isDarkSeat = Math.random() < 0.08;
      if (isDarkSeat) {
        ctx.fillStyle = '#1e293b';
      } else if (inMosaic && Math.random() < 0.65) {
        ctx.fillStyle = Math.random() < 0.72 ? primaryHex : secondaryHex;
      } else {
        ctx.fillStyle = fanPalette[Math.floor(Math.random() * fanPalette.length)];
      }
      ctx.globalAlpha = 0.68 + Math.random() * 0.3;
      ctx.fillRect(x + 0.4, y + rh * 0.28, 3.3, rh * 0.62);

      // Tiny bright head dot for realistic crowd depth
      ctx.fillStyle = Math.random() < 0.5 ? '#f1c27d' : '#c68642';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x + 1.2, y + rh * 0.16, 1.8, 2.2);
    }
  }
  ctx.globalAlpha = 1;

  // Dark concrete vomitory tunnel exits near bottom rows
  for (let tx = 192; tx < w; tx += 256) {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(tx - 16, h - 54, 32, 48);
    ctx.fillStyle = '#475569';
    ctx.fillRect(tx - 18, h - 56, 36, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sleek diagonal graphic LED perimeter board texture (matches modern European broadcast style)
 */
function createLedRibbonTexture(
  homeName: string,
  stadiumName: string,
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const w = 1024;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, w, h);

  // Dynamic diagonal broadcast slashes
  for (let x = -40; x < w + 40; x += 64) {
    ctx.fillStyle = (Math.floor(x / 64) % 3 === 0) ? primaryHex : (Math.floor(x / 64) % 3 === 1 ? secondaryHex : '#1e293b');
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 26, 0);
    ctx.lineTo(x + 8, h);
    ctx.lineTo(x - 18, h);
    ctx.closePath();
    ctx.fill();
  }

  ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(`  ${homeName.toUpperCase()}  •  ${stadiumName}  •  FM27  •  ${homeName.toUpperCase()}  `, 14, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dense multi-bulb stadium floodlight matrix bank texture
 */
function createFloodlightMatrixTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 10; c++) {
      const cx = 14 + c * 25.2;
      const cy = 14 + r * 24.8;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 10);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.55, '#fef9c3');
      g.addColorStop(1, 'rgba(254,249,195,0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** REQ-E5: big club-name banner across the main stand fascia. */
function createStandBannerTexture(
  clubName: string,
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const w = 1024;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 0, w, 6);
  ctx.fillRect(0, h - 6, w, 6);
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 6;
  const label = clubName.toUpperCase();
  ctx.fillText(`${label}  ★  ${label}`, w / 2, h / 2 + 2, w - 40);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Ball panel texture so roll/spin reads on camera (REQ-E4). */
function createBallTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s / 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, s, s / 2);
  ctx.fillStyle = '#111827';
  for (let i = 0; i < 10; i++) {
    const x = (i % 5) * (s / 5) + s / 10;
    const y = i < 5 ? s / 8 : (3 * s) / 8;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(ang) * 15;
      const py = y + Math.sin(ang) * 15;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(100,116,139,0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo((i * s) / 5, 0);
    ctx.lineTo((i * s) / 5, s / 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Placeholder-rig shirt texture with the club's kit pattern (REQ-E5). */
function createKitTexture(kit: KitSpec): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = kit.body;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = kit.accent;
  switch (kit.pattern) {
    case 'stripes':
      for (let i = 0; i < 6; i += 2) ctx.fillRect((i * s) / 6, 0, s / 6, s);
      break;
    case 'hoops':
      for (let i = 0; i < 6; i += 2) ctx.fillRect(0, (i * s) / 6, s, s / 6);
      break;
    case 'halves':
      ctx.fillRect(s / 2, 0, s / 2, s);
      break;
    case 'sash':
      ctx.save();
      ctx.translate(s / 2, s / 2);
      ctx.rotate(-0.6);
      ctx.fillRect(-s, -13, s * 2, 26);
      ctx.restore();
      break;
    case 'band':
      ctx.fillRect(s / 2 - 13, 0, 26, s);
      break;
    case 'sleeves':
      ctx.fillRect(0, 0, 16, s);
      ctx.fillRect(s - 16, 0, 16, s);
      break;
    default:
      ctx.fillRect(0, 0, s, 10);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type MatchCameraMode = 'broadcast' | 'aerial' | 'sideline' | 'goal';

export const Match3D: React.FC<Match3DProps> = ({
  match,
  homeClub,
  awayClub,
  speed = 1,
  frameRef,
  forcedCameraMode
}) => {
  const lang = useLang();
  const mountRef = useRef<HTMLDivElement>(null);
  const matchRef = useRef<LiveMatchState>(match);
  matchRef.current = match;
  const speedRef = useRef<number>(speed);
  speedRef.current = speed;
  const localFrameRef = useRef<MatchFrameBuffer>({
    prev: null,
    curr: match,
    lastTickAt: performance.now(),
    tickMs: 420
  });
  useEffect(() => {
    if (!frameRef) {
      const f = localFrameRef.current;
      f.prev = captureMatchSnapshot(f.curr);
      f.curr = match;
      f.lastTickAt = performance.now();
      f.tickMs = speed <= 0.5 ? 750 : speed === 1 ? 420 : speed === 2 ? 210 : 95;
    }
  }, [match, speed, frameRef]);

  const [cameraMode, setCameraMode] = useState<MatchCameraMode>('broadcast');
  const cameraModeRef = useRef<MatchCameraMode>('broadcast');
  cameraModeRef.current = forcedCameraMode ?? cameraMode;

  const [webglFailed, setWebglFailed] = useState(false);
  const lastFlashTsRef = useRef<number>(0);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let animId = 0;
    let disposed = false;

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const glbMixers: THREE.AnimationMixer[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    try {
      const width = container.clientWidth || 640;
      const height = container.clientHeight || 340;

      const scene = new THREE.Scene();
      const skyHex = '#0c182c';
      scene.background = new THREE.Color(skyHex);
      scene.fog = new THREE.FogExp2('#112038', 0.0032);

      // Dramatic TV Broadcast Camera showing FULL stadium bowl, roof trusses, floodlights & night sky!
      const fovForAspect = (a: number) => (a < 1 ? 58 : a < 1.5 ? 50 : 42);
      const camera = new THREE.PerspectiveCamera(fovForAspect(width / height), width / height, 0.5, 420);
      camera.position.set(0, 27, 74);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance'
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      resizeObserver = new ResizeObserver(() => {
        if (disposed || !renderer || !container) return;
        const nw = container.clientWidth || 640;
        const nh = container.clientHeight || 340;
        camera.aspect = nw / nh;
        camera.fov = fovForAspect(camera.aspect);
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      });
      resizeObserver.observe(container);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        if (!disposed) setWebglFailed(true);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

      // Balanced Floodlit Night Stadium Lighting Rig
      scene.add(new THREE.HemisphereLight('#dbeafe', '#1e421a', 1.12));
      const keyLight = new THREE.DirectionalLight('#fffef5', 1.45);
      keyLight.position.set(22, 58, 38);
      scene.add(keyLight);

      const fillLeft = new THREE.DirectionalLight('#bae6fd', 0.45);
      fillLeft.position.set(-45, 36, -24);
      scene.add(fillLeft);

      const fillRight = new THREE.DirectionalLight('#fef3c7', 0.35);
      fillRight.position.set(45, 36, -24);
      scene.add(fillRight);

      // Stadium concrete base & blue-grey track surround
      const baseFoundation = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(176, 1.0, 136)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#1e293b' }))
      );
      baseFoundation.position.y = -0.52;
      scene.add(baseFoundation);

      const trackSurround = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(118, 82)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#2b3e52' }))
      );
      trackSurround.rotation.x = -Math.PI / 2;
      trackSurround.position.y = 0.005;
      scene.add(trackSurround);

      const turfApron = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(110, 75)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#396f25' }))
      );
      turfApron.rotation.x = -Math.PI / 2;
      turfApron.position.y = 0.015;
      scene.add(turfApron);

      // Warm realistic procedural mowed turf pitch (pattern varies by ground)
      const clubSeed = [...homeClub.id].reduce((a, c) => a + c.charCodeAt(0), 0);
      const pitchTex = trackTex(createPitchTexture(clubSeed % 3));
      const pitchMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(102, 69)),
        trackMat(new THREE.MeshLambertMaterial({ map: pitchTex }))
      );
      pitchMesh.rotation.x = -Math.PI / 2;
      pitchMesh.position.y = 0.03;
      scene.add(pitchMesh);

      // Technical zones, dual glass dugouts & central player tunnel
      const dugoutFrameMat = trackMat(new THREE.MeshLambertMaterial({ color: '#334155' }));
      const dugoutGlassMat = trackMat(
        new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.25 })
      );
      for (const dx of [-13, 13]) {
        const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.8, 1.75, 0.22)), dugoutFrameMat);
        back.position.set(dx, 0.88, -37.2);
        scene.add(back);
        const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.1, 0.14, 2.0)), dugoutGlassMat);
        roof.position.set(dx, 1.78, -36.3);
        scene.add(roof);
        const seats = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(6.8, 0.42, 0.65)),
          trackMat(new THREE.MeshLambertMaterial({ color: dx < 0 ? homeClub.primaryColor : awayClub.primaryColor }))
        );
        seats.position.set(dx, 0.3, -36.5);
        scene.add(seats);
      }

      // Central recessed player tunnel
      const tunnelOpening = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(6.2, 3.2, 2.4)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#05080f' }))
      );
      tunnelOpening.position.set(0, 1.6, -40.2);
      scene.add(tunnelOpening);
      const tunnelArch = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(7.2, 0.45, 2.6)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#64748b' }))
      );
      tunnelArch.position.set(0, 3.35, -40.2);
      scene.add(tunnelArch);

      // Slim realistic tubular 3D Goals + back net mesh
      const postMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.25 }));
      const netMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#f1f5f9',
          wireframe: true,
          transparent: true,
          opacity: 0.3
        })
      );
      const crossbarGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 7.6, 10));
      const postGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 2.45, 10));
      const netGeo = trackGeo(new THREE.BoxGeometry(2.1, 2.45, 7.4));
      for (const side of [-1, 1]) {
        const gx = side * 49.0;
        const crossbar = new THREE.Mesh(crossbarGeo, postMat);
        crossbar.position.set(gx, 2.45, 0);
        crossbar.rotation.x = Math.PI / 2;
        scene.add(crossbar);
        for (const zPost of [-3.75, 3.75]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(gx, 1.22, zPost);
          scene.add(post);
        }
        const net = new THREE.Mesh(netGeo, netMat);
        net.position.set(gx + side * 1.05, 1.22, 0);
        scene.add(net);
      }

      // Corner flags
      const flagPoleGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6));
      const flagMat = trackMat(new THREE.MeshBasicMaterial({ color: '#facc15' }));
      for (const [fx, fz] of [
        [-48.4, -32.4],
        [48.4, -32.4],
        [-48.4, 32.4],
        [48.4, 32.4]
      ] as const) {
        const pole = new THREE.Mesh(flagPoleGeo, postMat);
        pole.position.set(fx, 0.7, fz);
        scene.add(pole);
        const pennant = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.65, 0.4)), flagMat);
        pennant.position.set(fx + (fx < 0 ? 0.3 : -0.3), 1.25, fz);
        scene.add(pennant);
      }

      // Sleek scrolling diagonal graphic LED perimeter boards
      const ledTex = trackTex(
        createLedRibbonTexture(
          homeClub.shortName,
          match.stadiumName,
          homeClub.primaryColor,
          homeClub.secondaryColor || '#f8fafc'
        )
      );
      const ledMat = trackMat(new THREE.MeshBasicMaterial({ map: ledTex }));
      const ledNorth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(108, 1.25, 0.32)), ledMat);
      ledNorth.position.set(0, 0.62, -38.8);
      scene.add(ledNorth);
      const ledSideGeo = trackGeo(new THREE.BoxGeometry(0.32, 1.25, 76));
      const ledWest = new THREE.Mesh(ledSideGeo, ledMat);
      ledWest.position.set(-54.2, 0.62, -1.0);
      scene.add(ledWest);
      const ledEast = new THREE.Mesh(ledSideGeo, ledMat);
      ledEast.position.set(54.2, 0.62, -1.0);
      scene.add(ledEast);

      // ===== High-Density Textured Curved Bowl Grandstands (Matching Reference Image!) =====
      const cap = homeClub.stadiumCapacity || 50_000;
      const numTiers = cap >= 32_000 ? 2 : 1;
      const crowdTex = trackTex(
        createCrowdBowlTexture(homeClub.primaryColor, homeClub.secondaryColor || '#f8fafc')
      );
      const crowdBowlMat = trackMat(
        new THREE.MeshLambertMaterial({ map: crowdTex, side: THREE.DoubleSide })
      );
      const concreteMat = trackMat(new THREE.MeshLambertMaterial({ color: '#475569' }));
      const darkConcourseMat = trackMat(new THREE.MeshLambertMaterial({ color: '#1e293b' }));
      // Roof tinted toward the home club's colour (REQ-E5 ground identity)
      const roofColor = new THREE.Color('#cbd5e1').lerp(
        new THREE.Color(homeClub.primaryColor),
        0.38
      );
      const roofTopMat = trackMat(
        new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.42, metalness: 0.35 })
      );
      const roofUnderMat = trackMat(
        new THREE.MeshLambertMaterial({ color: '#64748b', side: THREE.DoubleSide })
      );
      const trussMat = trackMat(new THREE.MeshLambertMaterial({ color: '#94a3b8' }));

      const buildStandSlope = (
        length: number,
        depth: number,
        rise: number,
        yBase: number,
        zDist: number,
        rotY: number
      ) => {
        const slopeLen = Math.hypot(depth, rise);
        const slopeAngle = Math.atan2(rise, depth);
        const mesh = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(length, slopeLen)),
          crowdBowlMat
        );
        mesh.rotation.x = -Math.PI / 2 + slopeAngle;
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = rotY;
        const dirX = Math.sin(rotY);
        const dirZ = Math.cos(rotY);
        mesh.position.set(-dirX * zDist, yBase + rise / 2, -dirZ * zDist);
        scene.add(mesh);
      };

      // North Main Stand (Tier 1 + Concrete VIP Fascia + Tier 2)
      buildStandSlope(116, 12.5, 7.2, 1.4, 45.2, 0);
      if (numTiers >= 2) {
        // Recessed concrete VIP hospitality ring
        const fascia = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(118, 2.0, 0.8)),
          concreteMat
        );
        fascia.position.set(0, 9.6, -51.6);
        scene.add(fascia);
        const vipGlass = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(40, 1.15, 0.9)),
          trackMat(new THREE.MeshBasicMaterial({ color: '#fef3c7', transparent: true, opacity: 0.28 }))
        );
        vipGlass.position.set(0, 9.6, -51.5);
        scene.add(vipGlass);

        buildStandSlope(122, 12.2, 7.4, 10.6, 57.6, 0);
      }

      // REQ-E5: club-name banner across the main stand + away-end block
      // in the visitors' colours, so the ground reads as this club's home.
      const bannerTex = trackTex(
        createStandBannerTexture(
          displayClubName(homeClub, false),
          homeClub.primaryColor,
          homeClub.secondaryColor || '#f8fafc'
        )
      );
      const banner = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(72, 2.1)),
        trackMat(new THREE.MeshBasicMaterial({ map: bannerTex }))
      );
      banner.position.set(0, numTiers >= 2 ? 9.6 : 8.4, numTiers >= 2 ? -51.05 : -50.6);
      scene.add(banner);
      const awayCrowdTex = trackTex(
        createCrowdBowlTexture(awayClub.primaryColor, awayClub.secondaryColor || '#f8fafc')
      );
      const awayBlock = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(20, 8.6)),
        trackMat(new THREE.MeshLambertMaterial({ map: awayCrowdTex, side: THREE.DoubleSide }))
      );
      awayBlock.rotation.x = -Math.PI / 2 + Math.atan2(7.2, 12.5);
      awayBlock.position.set(46, 5.0, -45.4);
      scene.add(awayBlock);

      // Sweeping cantilevered curved roof + visible steel radial trusses
      const roofY = numTiers >= 2 ? 19.6 : 11.4;
      const roofDepth = 26;
      const roofZ = -56;

      const northRoof = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(132, 0.75, roofDepth)),
        roofTopMat
      );
      northRoof.position.set(0, roofY, roofZ);
      northRoof.rotation.x = 0.06;
      scene.add(northRoof);

      const northRoofUnder = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(132, roofDepth)),
        roofUnderMat
      );
      northRoofUnder.rotation.x = Math.PI / 2 + 0.06;
      northRoofUnder.position.set(0, roofY - 0.42, roofZ);
      scene.add(northRoofUnder);

      const trussGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.72, roofDepth));
      for (let tx = -58; tx <= 58; tx += 9.6) {
        const truss = new THREE.Mesh(trussGeo, trussMat);
        truss.position.set(tx, roofY - 0.25, roofZ);
        truss.rotation.x = 0.06;
        scene.add(truss);
      }

      // Smooth curved corners connecting North -> West / East stands seamlessly
      for (const side of [-1, 1]) {
        const rotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        buildStandSlope(84, 12.0, 7.0, 1.4, 60.4, rotY);
        if (numTiers >= 2) {
          const endFascia = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.8, 2.0, 86)),
            concreteMat
          );
          endFascia.position.set(side * 66.4, 9.4, -1.0);
          scene.add(endFascia);
          buildStandSlope(88, 11.8, 7.2, 10.4, 72.2, rotY);
        }

        const endRoof = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(24, 0.75, 94)),
          roofTopMat
        );
        endRoof.position.set(side * 68, roofY - 0.2, -4);
        endRoof.rotation.z = side * -0.06;
        scene.add(endRoof);

        const endUnder = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(24, 94)),
          roofUnderMat
        );
        endUnder.rotation.x = Math.PI / 2;
        endUnder.rotation.z = side * -0.06;
        endUnder.position.set(side * 68, roofY - 0.62, -4);
        scene.add(endUnder);

        // Inner & outer curved corner shell
        const cornerBowl = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(18, 24, roofY - 1.0, 20, 1, true, 0, Math.PI / 2)),
          crowdBowlMat
        );
        cornerBowl.position.set(side * 56, (roofY - 1.0) / 2, -41);
        cornerBowl.rotation.y = side === -1 ? Math.PI : Math.PI / 2;
        scene.add(cornerBowl);

        const cornerBack = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(25, 25, roofY, 16, 1, true, 0, Math.PI / 2)),
          darkConcourseMat
        );
        cornerBack.position.set(side * 56, roofY / 2, -41);
        cornerBack.rotation.y = side === -1 ? Math.PI : Math.PI / 2;
        scene.add(cornerBack);

        // Corner curved roof cap
        const cornerRoof = new THREE.Mesh(
          trackGeo(new THREE.RingGeometry(10, 28, 16, 1, 0, Math.PI / 2)),
          roofUnderMat
        );
        cornerRoof.rotation.x = Math.PI / 2;
        cornerRoof.rotation.z = side === -1 ? Math.PI / 2 : 0;
        cornerRoof.position.set(side * 56, roofY - 0.35, -41);
        scene.add(cornerRoof);
      }

      // 4 Iconic Floodlight Towers visible high against the night sky + dense LED bank texture + soft mist cones
      const floodTex = trackTex(createFloodlightMatrixTexture());
      const pylonMat = trackMat(new THREE.MeshLambertMaterial({ color: '#64748b', wireframe: false }));
      const latticeMat = trackMat(
        new THREE.MeshBasicMaterial({ color: '#94a3b8', wireframe: true, transparent: true, opacity: 0.45 })
      );
      const bankMat = trackMat(new THREE.MeshBasicMaterial({ map: floodTex }));
      const beamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fef9c3',
          transparent: true,
          opacity: 0.055,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide
        })
      );
      const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.45, 1.05, 20, 6));
      const latticeGeo = trackGeo(new THREE.BoxGeometry(2.6, 18, 2.6));
      const housingGeo = trackGeo(new THREE.BoxGeometry(8.8, 5.2, 0.9));
      const bulbPlaneGeo = trackGeo(new THREE.PlaneGeometry(8.4, 4.8));
      const beamGeo = trackGeo(new THREE.ConeGeometry(16, 62, 16, 1, true));

      for (const [tx, tz] of [
        [-64, -56],
        [64, -56],
        [-38, -64],
        [38, -64]
      ] as const) {
        const pylon = new THREE.Mesh(pylonGeo, pylonMat);
        pylon.position.set(tx, roofY + 8, tz);
        scene.add(pylon);
        const lattice = new THREE.Mesh(latticeGeo, latticeMat);
        lattice.position.set(tx, roofY + 7, tz);
        scene.add(lattice);

        const head = new THREE.Group();
        head.position.set(tx, roofY + 17.5, tz);
        head.lookAt(0, 0, 0);
        head.add(new THREE.Mesh(housingGeo, darkConcourseMat));
        const face = new THREE.Mesh(bulbPlaneGeo, bankMat);
        face.position.z = 0.48;
        head.add(face);
        scene.add(head);

        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(tx * 0.68, roofY + 1, tz * 0.62);
        beam.rotation.z = tx < 0 ? -0.45 : 0.45;
        beam.rotation.x = 0.48;
        scene.add(beam);
      }

      // Subtle animated crowd ripple group (only tiny white/club flag flashes during goals!)
      const crowdGroup = new THREE.Group();
      scene.add(crowdGroup);
      const confettiFlagGeo = trackGeo(new THREE.PlaneGeometry(0.9, 0.6));
      const homeFlagMat = trackMat(new THREE.MeshBasicMaterial({ color: homeClub.primaryColor, side: THREE.DoubleSide }));
      const whiteFlagMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f8fafc', side: THREE.DoubleSide }));
      const flagBuckets = [homeFlagMat, whiteFlagMat];
      const fDummy = new THREE.Object3D();
      flagBuckets.forEach((fm, bi) => {
        const coords: [number, number, number][] = [];
        for (let i = 0; i < 42; i++) {
          coords.push([
            -50 + Math.random() * 100,
            4.5 + Math.random() * (numTiers >= 2 ? 12 : 5),
            -43 - Math.random() * 14
          ]);
        }
        const im = new THREE.InstancedMesh(confettiFlagGeo, fm, coords.length);
        coords.forEach(([fx, fy, fz], idx) => {
          fDummy.position.set(fx, fy, fz);
          fDummy.rotation.set(0, 0, bi * 0.15);
          fDummy.updateMatrix();
          im.setMatrixAt(idx, fDummy.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
        crowdGroup.add(im);
      });

      // Shared Geometry Pool for Articulated 3D Human Footballers (fallback while GLB loads)
      const shadowGeo = trackGeo(new THREE.CircleGeometry(0.88, 14));
      const shortsGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.38, 0.44));
      const torsoGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.78, 0.46));
      const shoulderStripeGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.16, 0.48));
      const legGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.24));
      const bootGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.2, 0.42));
      const sleeveGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.34, 0.22));
      const forearmGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.36, 0.18));
      const headGeo = trackGeo(new THREE.SphereGeometry(0.32, 10, 10));
      const hairGeo = trackGeo(new THREE.SphereGeometry(0.33, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55));

      // REQ-E5 kit identity: pattern + colours per club, clash-resolved.
      const homeKit = kitSpecFor(homeClub);
      const awayKit = resolveKitClash(homeKit, kitSpecFor(awayClub));
      const homeJerseyMat = trackMat(
        new THREE.MeshLambertMaterial({ map: trackTex(createKitTexture(homeKit)) })
      );
      const awayJerseyMat = trackMat(
        new THREE.MeshLambertMaterial({ map: trackTex(createKitTexture(awayKit)) })
      );
      const homeShortsMat = trackMat(new THREE.MeshLambertMaterial({ color: homeKit.shorts }));
      const awayShortsMat = trackMat(new THREE.MeshLambertMaterial({ color: awayKit.shorts }));
      const gkHomeMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f59e0b' }));
      const gkAwayMat = trackMat(new THREE.MeshLambertMaterial({ color: '#84cc16' }));
      const skinPalettes = ['#f3ccb0', '#c88d5d', '#6e432b'].map((hex) =>
        trackMat(new THREE.MeshLambertMaterial({ color: hex }))
      );
      const hairPalettes = ['#1c1917', '#451a03', '#a16207'].map((hex) =>
        trackMat(new THREE.MeshLambertMaterial({ color: hex }))
      );
      const bootMat = trackMat(new THREE.MeshLambertMaterial({ color: '#111827' }));
      const shadowMat = trackMat(
        new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.36 })
      );

      const createHumanFootballerRig = (
        isHome: boolean,
        isGK: boolean,
        variantIdx: number
      ): HumanPlayerRig => {
        const grp = new THREE.Group();
        const placeholder = new THREE.Group();
        placeholder.scale.setScalar(1.1);
        grp.add(placeholder);
        const jerseyMat = isGK ? (isHome ? gkHomeMat : gkAwayMat) : isHome ? homeJerseyMat : awayJerseyMat;
        const shortsMat = isHome ? homeShortsMat : awayShortsMat;
        const skinMat = skinPalettes[variantIdx % skinPalettes.length];
        const hairMat = hairPalettes[(variantIdx * 2) % hairPalettes.length];

        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.05;
        grp.add(shadow);

        const shorts = new THREE.Mesh(shortsGeo, shortsMat);
        shorts.position.y = 1.05;
        placeholder.add(shorts);
        const torso = new THREE.Mesh(torsoGeo, jerseyMat);
        torso.position.y = 1.62;
        placeholder.add(torso);
        const collarBand = new THREE.Mesh(shoulderStripeGeo, shortsMat);
        collarBand.position.y = 1.94;
        placeholder.add(collarBand);

        const socksMat = trackMat(
          new THREE.MeshLambertMaterial({
            color: isGK ? '#111827' : isHome ? homeKit.socks : awayKit.socks
          })
        );
        const buildLeg = (xOff: number) => {
          const pivot = new THREE.Group();
          pivot.position.set(xOff, 0.96, 0);
          const leg = new THREE.Mesh(legGeo, socksMat);
          leg.position.y = -0.36;
          pivot.add(leg);
          const boot = new THREE.Mesh(bootGeo, bootMat);
          boot.position.set(0, -0.82, 0.08);
          pivot.add(boot);
          placeholder.add(pivot);
          return pivot;
        };
        const leftLeg = buildLeg(-0.22);
        const rightLeg = buildLeg(0.22);

        const sleeveMat = trackMat(
          new THREE.MeshLambertMaterial({
            color: isGK
              ? isHome
                ? '#f59e0b'
                : '#84cc16'
              : (isHome ? homeKit : awayKit).pattern === 'sleeves'
                ? (isHome ? homeKit : awayKit).accent
                : (isHome ? homeKit : awayKit).body
          })
        );
        const buildArm = (xOff: number) => {
          const pivot = new THREE.Group();
          pivot.position.set(xOff, 1.92, 0);
          const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
          sleeve.position.y = -0.16;
          pivot.add(sleeve);
          const forearm = new THREE.Mesh(forearmGeo, isGK ? (isHome ? gkHomeMat : gkAwayMat) : skinMat);
          forearm.position.y = -0.5;
          pivot.add(forearm);
          placeholder.add(pivot);
          return pivot;
        };
        const leftArm = buildArm(-0.54);
        const rightArm = buildArm(0.54);

        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 2.34;
        placeholder.add(head);
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = 2.38;
        placeholder.add(hair);

        scene.add(grp);
        return {
          group: grp,
          placeholder,
          leftLeg,
          rightLeg,
          leftArm,
          rightArm,
          prevX: 0,
          prevZ: 0,
          stridePhase: variantIdx,
          body: createBodyState(),
          locoPhase: Math.random(),
          locoWeights: { idle: 1, walk: 0, jog: 0, run: 0 },
          specialClip: null
        };
      };

      const homeRigs = Array.from({ length: 11 }, (_, i) =>
        createHumanFootballerRig(true, i === 0, i + 1)
      );
      const awayRigs = Array.from({ length: 11 }, (_, i) =>
        createHumanFootballerRig(false, i === 0, i + 4)
      );

      // Load CC0 Quaternius footballer mesh with GPU bind-pose kit shader (skin/jersey/shorts/socks/boots)
      const ocxEyeMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.25, metalness: 0.05 })
      );
      const skinPalette = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#f6d5b8'];
      // GPU bind-pose kit shader: paints realistic boots, socks, skin calves/arms/head, shorts & jersey!
      const makeKitMaterial = (
        shirtHex: string,
        accentHex: string,
        shortsHex: string,
        socksHex: string,
        skinHex: string,
        isGK: boolean,
        patternId = 0
      ) => {
        const mat = trackMat(
          new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.68, metalness: 0.04 })
        );
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uShirt = { value: new THREE.Color(shirtHex) };
          shader.uniforms.uAccent = { value: new THREE.Color(accentHex) };
          shader.uniforms.uShorts = { value: new THREE.Color(shortsHex) };
          shader.uniforms.uSocks = { value: new THREE.Color(socksHex) };
          shader.uniforms.uSkin = { value: new THREE.Color(skinHex) };
          shader.uniforms.uBoots = { value: new THREE.Color('#18181b') };
          shader.uniforms.uKeeper = { value: isGK ? 1.0 : 0.0 };
          shader.uniforms.uPattern = { value: patternId };
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying vec3 vKitPos;'
            )
            .replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\nvKitPos = position;'
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
              varying vec3 vKitPos;
              uniform vec3 uShirt;
              uniform vec3 uAccent;
              uniform vec3 uShorts;
              uniform vec3 uSocks;
              uniform vec3 uSkin;
              uniform vec3 uBoots;
              uniform float uKeeper;
              uniform float uPattern;`
            )
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
              float kax = abs(vKitPos.x);
              float ky = vKitPos.y;
              vec3 kitCol = uSkin;
              float sleeveEnd = uKeeper > 0.5 ? 0.665 : 0.385;
              float neckY = 1.485 - (vKitPos.z > 0.0 ? max(0.0, 0.055 - kax) * 1.6 : 0.0);
              if (ky < 0.135) {
                kitCol = uBoots;
              } else if (ky < 0.475 && kax < 0.30) {
                kitCol = uSocks;
              } else if (ky >= 0.66 && ky < 0.99 && kax < 0.26) {
                kitCol = uShorts;
              } else if (kax >= 0.19 && kax < sleeveEnd && ky > 1.28 && ky < 1.56) {
                // Sleeves: accent for the 'sleeves' pattern (Arsenal),
                // body colour otherwise.
                kitCol = uPattern > 4.5 && uPattern < 5.5 ? uAccent : uShirt;
              } else if (ky >= 0.985 && ky < neckY && kax < 0.24) {
                // REQ-E5 shirt pattern in bind-pose torso space.
                kitCol = uShirt;
                if (uPattern > 0.5 && uPattern < 1.5) {
                  // vertical stripes
                  if (fract((vKitPos.x + 0.24) * 12.5) < 0.5) kitCol = uAccent;
                } else if (uPattern > 1.5 && uPattern < 2.5) {
                  // hoops
                  if (fract(ky * 6.5) < 0.5) kitCol = uAccent;
                } else if (uPattern > 2.5 && uPattern < 3.5) {
                  // halves
                  if (vKitPos.x > 0.0) kitCol = uAccent;
                } else if (uPattern > 3.5 && uPattern < 4.5) {
                  // diagonal sash
                  if (abs((ky - 1.24) - vKitPos.x * 0.95) < 0.085) kitCol = uAccent;
                } else if (uPattern > 5.5) {
                  // central band (Ajax / PSG)
                  if (kax < 0.075) kitCol = uAccent;
                }
                // collar trim
                if (ky > neckY - 0.035) kitCol = uAccent;
              } else if (uKeeper > 0.5 && kax > 0.665 && ky > 1.22) {
                kitCol = vec3(0.95, 0.96, 0.98);
              }
              diffuseColor.rgb = kitCol;`
            );
        };
        mat.customProgramCacheKey = () =>
          `ocx_kit_${shirtHex}_${accentHex}_${shortsHex}_${socksHex}_${skinHex}_${isGK ? 1 : 0}_${patternId}`;
        return mat;
      };

      const gltfLoader = new GLTFLoader();
      // Load CC0 Quaternius footballer mesh (614KB) + 21-clip CC0 football mocap library (378KB)
      Promise.all([
        gltfLoader.loadAsync(assetUrl('/models/ocx_player.glb')),
        gltfLoader.loadAsync(assetUrl('/models/ocx_anims.glb'))
      ])
        .then(([playerGltf, animsGltf]) => {
          if (disposed) return;
          const byName = (name: string) =>
            animsGltf.animations.find((c) => c.name === name);
          const clips = {
            idle: byName('Idle_Loop'),
            walk: byName('Walk_Loop'),
            jog: byName('Jog_Fwd_Loop'),
            run: byName('Sprint_Loop'),
            slide: byName('Slide_Loop'),
            jump: byName('Jump_Loop'),
            dive: byName('Roll'),
            celebrate: byName('Yes') ?? byName('Dance_Loop'),
            gk_ready: byName('Crouch_Idle_Loop')
          };

          const attachRigModel = (rigs: HumanPlayerRig[], isHome: boolean) => {
            rigs.forEach((rig, idx) => {
              const isGK = idx === 0;
              const clone = SkeletonUtils.clone(playerGltf.scene);
              clone.scale.setScalar(1.42);
              const kit = isHome ? homeKit : awayKit;
              const shirtHex = isGK ? (isHome ? '#f59e0b' : '#84cc16') : kit.body;
              const accentHex = isGK ? '#111827' : kit.accent;
              const shortsHex = isGK ? '#111827' : kit.shorts;
              const socksHex = isGK ? '#111827' : kit.socks;
              const skinHex = skinPalette[(idx + (isHome ? 0 : 2)) % skinPalette.length];
              const kitMat = makeKitMaterial(
                shirtHex,
                accentHex,
                shortsHex,
                socksHex,
                skinHex,
                isGK,
                isGK ? 0 : KIT_PATTERN_ID[kit.pattern]
              );
              const hairVariant = trackMat(
                new THREE.MeshStandardMaterial({
                  color: ['#1e293b', '#3b2416', '#5a3a22', '#09090b', '#785a32'][(idx + (isHome ? 1 : 3)) % 5],
                  roughness: 0.76,
                  metalness: 0.04
                })
              );
              clone.traverse((child) => {
                if ((child as THREE.Mesh).isMesh) {
                  const m = child as THREE.Mesh;
                  // Use single clean full-detail body mesh (hide duplicate lower LODs)
                  if (m.name === 'Body_LOD1' || m.name === 'Body_LOD2') {
                    m.visible = false;
                    return;
                  }
                  const origName = Array.isArray(m.material)
                    ? ''
                    : (m.material as THREE.Material)?.name ?? '';
                  if (origName.includes('Hair')) {
                    m.material = hairVariant;
                  } else if (origName.includes('Eye')) {
                    m.material = ocxEyeMat;
                  } else {
                    m.material = kitMat;
                  }
                  m.frustumCulled = false;
                }
              });
              rig.group.add(clone);
              rig.placeholder.visible = false;
              // Collect bones for procedural action overlays (REQ-E3/G4).
              const bones: Record<string, THREE.Object3D> = {};
              clone.traverse((child) => {
                if (
                  [
                    'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
                    'thigh_l', 'thigh_r', 'calf_l', 'calf_r',
                    'spine_01', 'spine_02', 'Head'
                  ].includes(child.name)
                ) {
                  bones[child.name] = child;
                }
              });
              rig.bones = bones;

              const mixer = new THREE.AnimationMixer(clone);
              glbMixers.push(mixer);
              const actions = {
                idle: clips.idle ? mixer.clipAction(clips.idle) : undefined,
                walk: clips.walk ? mixer.clipAction(clips.walk) : undefined,
                jog: clips.jog ? mixer.clipAction(clips.jog) : undefined,
                run: clips.run ? mixer.clipAction(clips.run) : undefined,
                slide: clips.slide ? mixer.clipAction(clips.slide) : undefined,
                jump: clips.jump ? mixer.clipAction(clips.jump) : undefined,
                dive: clips.dive ? mixer.clipAction(clips.dive) : undefined,
                celebrate: clips.celebrate ? mixer.clipAction(clips.celebrate) : undefined,
                gk_ready: clips.gk_ready ? mixer.clipAction(clips.gk_ready) : undefined
              };
              // Locomotion clips all play continuously; weights blend by speed
              // (REQ-E2). Special clips fade in/out on top.
              (['idle', 'walk', 'jog', 'run'] as LocoClip[]).forEach((key) => {
                const a = actions[key];
                if (a) {
                  a.enabled = true;
                  a.setEffectiveWeight(key === 'idle' ? 1 : 0);
                  a.play();
                }
              });
              if (isGK && actions.gk_ready) {
                actions.gk_ready.enabled = true;
                actions.gk_ready.setEffectiveWeight(0);
                actions.gk_ready.play();
              }
              mixer.update(Math.random() * 1.2);
              rig.mixer = mixer;
              rig.actions = actions;
              rig.activeClip = isGK && actions.gk_ready ? 'gk_ready' : 'idle';
              rig.glbReady = true;
            });
          };

          attachRigModel(homeRigs, true);
          attachRigModel(awayRigs, false);
        })
        .catch(() => {});

      // Carrier Gold Halo Ring
      const halo = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(0.95, 1.32, 24)),
        trackMat(new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide }))
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.07;
      scene.add(halo);

      // Ball-carrier / receiver name label (canvas sprite, team-colour pill)
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 512;
      labelCanvas.height = 112;
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      textures.push(labelTex);
      const carrierLabel = new THREE.Sprite(
        trackMat(new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false }))
      );
      carrierLabel.scale.set(11, 2.4, 1);
      carrierLabel.renderOrder = 20;
      carrierLabel.visible = false;
      scene.add(carrierLabel);
      let labelKey = '';
      let labelPop = 0;
      const drawCarrierLabel = (name: string, color: string) => {
        const c = labelCanvas.getContext('2d');
        if (!c) return;
        c.clearRect(0, 0, 512, 112);
        c.font = '700 44px system-ui, sans-serif';
        const tw = Math.min(470, c.measureText(name).width + 56);
        const x0 = (512 - tw) / 2;
        c.fillStyle = color;
        c.beginPath();
        c.roundRect(x0, 18, tw, 68, 34);
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.9)';
        c.lineWidth = 4;
        c.stroke();
        c.fillStyle = '#ffffff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(name, 256, 54, 450);
        labelTex.needsUpdate = true;
      };

      // Realistic smaller 3D Football & Shadow
      const ball = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.38, 16, 16)),
        trackMat(
          new THREE.MeshStandardMaterial({
            map: trackTex(createBallTexture()),
            roughness: 0.3
          })
        )
      );
      scene.add(ball);
      const ballShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.46, 12)), shadowMat);
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.y = 0.05;
      scene.add(ballShadow);

      // ---- REQ-G2/G4 touchline cast: referee, physios, sub pair,
      // fourth official, managers. Simple articulated figures animated
      // procedurally from match cues; they never affect the sim.
      interface Figure {
        group: THREE.Group;
        armL: THREE.Group;
        armR: THREE.Group;
        legL: THREE.Group;
        legR: THREE.Group;
        torsoMat: THREE.MeshLambertMaterial;
        phase: number;
      }
      const makeFigure = (shirt: string, shorts: string): Figure => {
        const group = new THREE.Group();
        const torsoMat = trackMat(new THREE.MeshLambertMaterial({ color: shirt }));
        const shortsMatF = trackMat(new THREE.MeshLambertMaterial({ color: shorts }));
        const skinMatF = skinPalettes[1];
        const torso = new THREE.Mesh(torsoGeo, torsoMat);
        torso.position.y = 1.62;
        group.add(torso);
        const shortsMesh = new THREE.Mesh(shortsGeo, shortsMatF);
        shortsMesh.position.y = 1.05;
        group.add(shortsMesh);
        const head = new THREE.Mesh(headGeo, skinMatF);
        head.position.y = 2.34;
        group.add(head);
        const mkLimb = (x: number, y: number, geo: THREE.BufferGeometry, mat: THREE.Material, dy: number) => {
          const pivot = new THREE.Group();
          pivot.position.set(x, y, 0);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.y = dy;
          pivot.add(mesh);
          group.add(pivot);
          return pivot;
        };
        const armL = mkLimb(-0.54, 1.92, forearmGeo, torsoMat, -0.42);
        const armR = mkLimb(0.54, 1.92, forearmGeo, torsoMat, -0.42);
        const legL = mkLimb(-0.22, 0.96, legGeo, shortsMatF, -0.4);
        const legR = mkLimb(0.22, 0.96, legGeo, shortsMatF, -0.4);
        group.scale.setScalar(1.08);
        group.visible = false;
        scene.add(group);
        return { group, armL, armR, legL, legR, torsoMat, phase: Math.random() * 6 };
      };
      const refereeFig = makeFigure('#facc15', '#111827');
      refereeFig.group.visible = true;
      const physioFigs = [makeFigure('#f8fafc', '#dc2626'), makeFigure('#f8fafc', '#dc2626')];
      const subInFig = makeFigure(homeKit.body, homeKit.shorts);
      const subOutFig = makeFigure(homeKit.body, homeKit.shorts);
      const fourthFig = makeFigure('#111827', '#111827');
      const managerFigs = [makeFigure('#1e3a5f', '#111827'), makeFigure('#3f3f46', '#111827')];
      managerFigs.forEach((f) => (f.group.visible = true));
      const runCycle = (fig: Figure, speed: number, dt: number) => {
        fig.phase += dt * (4 + speed * 2.2);
        const amp = Math.min(0.85, 0.18 + speed * 0.16);
        fig.legL.rotation.x = Math.sin(fig.phase) * amp;
        fig.legR.rotation.x = -Math.sin(fig.phase) * amp;
        fig.armL.rotation.x = -Math.sin(fig.phase) * amp * 0.8;
        fig.armR.rotation.x = Math.sin(fig.phase) * amp * 0.8;
      };
      const moveFigureToward = (
        fig: Figure,
        tx: number,
        tz: number,
        speed: number,
        dt: number
      ): number => {
        const dx = tx - fig.group.position.x;
        const dz = tz - fig.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.15) {
          const step = Math.min(d, speed * dt);
          fig.group.position.x += (dx / d) * step;
          fig.group.position.z += (dz / d) * step;
          fig.group.rotation.y = Math.atan2(dx, dz);
          runCycle(fig, speed, dt);
        } else {
          runCycle(fig, 0, dt);
        }
        return d;
      };

      // REQ-G2 weather: rain streaks when the matchday forecast says so.
      const weatherKind = match.matchday?.weatherKind;
      let rain: THREE.Points | null = null;
      let rainPos: Float32Array | null = null;
      if (weatherKind === 'light_rain' || weatherKind === 'heavy_rain') {
        const count = weatherKind === 'heavy_rain' ? 1400 : 700;
        rainPos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          rainPos[i * 3] = (Math.random() - 0.5) * 130;
          rainPos[i * 3 + 1] = Math.random() * 26;
          rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
        }
        const rainGeo = trackGeo(new THREE.BufferGeometry());
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        rain = new THREE.Points(
          rainGeo,
          trackMat(
            new THREE.PointsMaterial({
              color: '#bae6fd',
              size: 0.16,
              transparent: true,
              opacity: 0.55
            })
          )
        );
        scene.add(rain);
        scene.fog = new THREE.FogExp2('#112038', 0.0048);
      }

      // Goal Fireworks Spark Pool
      const sparkGeo = trackGeo(new THREE.SphereGeometry(0.28, 6, 6));
      const sparkMats = ['#fde047', '#10b981', homeClub.primaryColor, awayClub.primaryColor, '#ffffff'].map(
        (c) => trackMat(new THREE.MeshBasicMaterial({ color: c }))
      );
      const particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
      const spawnGoalFireworks = (goalX: number) => {
        for (let i = 0; i < 36; i++) {
          const m = new THREE.Mesh(sparkGeo, sparkMats[i % sparkMats.length]);
          m.position.set(goalX, 2.8, (Math.random() - 0.5) * 10);
          scene.add(m);
          particles.push({
            mesh: m,
            vx: (Math.random() - 0.5) * 0.72,
            vy: Math.random() * 0.68 + 0.38,
            vz: (Math.random() - 0.5) * 0.72,
            life: 60
          });
        }
      };

      let shake = 0;
      let crowdExcitement = 0;
      let lastNow = performance.now();
      let elapsed = 0;
      const targetCam = new THREE.Vector3();
      const smoothedLook = new THREE.Vector3(0, 2, -10);

      const animateRigs = (
        rigs: HumanPlayerRig[],
        list: LiveMatchState['homePlayers'],
        prevSnap: MatchFrameBuffer['prev'],
        alpha: number,
        carrierId: string | null,
        curState: LiveMatchState,
        isHomeTeam: boolean,
        bx: number,
        bz: number,
        dt: number,
        animSpeedMult: number,
        neighbourBodies: BodyState[] = []
      ): { x: number; y: number; wx: number; wz: number } | null => {
        let foundCarrier: { x: number; y: number; wx: number; wz: number } | null = null;
        const isFlight = Boolean(curState.ballFlight);
        const flashAgeMs = curState.lastEventFlash ? Date.now() - curState.lastEventFlash.timestamp : 9999;
        const isCelebrating =
          curState.lastEventFlash?.type === 'goal' && flashAgeMs < 2200;
        const celebrationTeamIsHome = curState.lastEventFlash?.clubId === curState.homeClubId;
        const teamFlashClub = curState.lastEventFlash?.clubId;
        const isSaveFlash = curState.lastEventFlash?.type === 'save' && flashAgeMs < 900;
        const isGoalFlash = curState.lastEventFlash?.type === 'goal' && flashAgeMs < 950;
        // REQ-G2/G4/E3 performance cue (celebration, dispute, header...)
        const cue = curState.matchCue;
        const cueAge = cue ? (Date.now() - cue.startedAt) / 1000 : 99;

        const isFlipped = curState.phase === 'second_half';
        rigs.forEach((rig, idx) => {
          const mp = list[idx];
          if (!mp) {
            rig.group.visible = false;
            return;
          }
          rig.group.visible = true;
          const interp = sampleInterpolatedPlayer(prevSnap, mp, alpha);
          const targetWx = isFlipped ? 50 - interp.x : interp.x - 50;
          const targetWz = isFlipped ? 34 - interp.y : interp.y - 34;
          // REQ-E1: render-layer body with velocity/accel/turn limits chasing
          // the engine's interpolated target. Results/stats are unaffected.
          const idleFacing = Math.atan2(bx - rig.body.x, bz - rig.body.z);
          const neighbours = neighbourBodies
            .filter((b) => b !== rig.body && b.initialized)
            .map((b) => ({ x: b.x, z: b.z }));
          const { speed: moveSpeed, heading } = stepBody(
            rig.body,
            targetWx,
            targetWz,
            dt,
            {
              pace: mp.pace ?? 11,
              acceleration: mp.acceleration ?? 11,
              agility: mp.agility ?? 11
            },
            { idleFacing, neighbours, timeScale: Math.max(0.45, animSpeedMult) }
          );
          const wx = rig.body.x;
          const wz = rig.body.z;
          rig.group.position.x = wx;
          rig.group.position.z = wz;
          rig.group.rotation.y = heading;
          rig.prevX = wx;
          rig.prevZ = wz;
          let extraY = 0;
          let targetPitch = 0;
          let targetRoll = 0;
          let targetScaleY = 1.0;
          let kickYaw = 0;

          // Procedural football action overlays:
          // 1) Sprint forward lean (at ~5-min match pacing, real sprints sit around 2.8+ units/sec)
          if (moveSpeed > 2.8) {
            targetPitch = 0.14;
          }
          // 2) Kick placeholder (Mixamo kick clip pending): torso twist +
          // lean with the contact frame aligned to ball flight start.
          // Replace with a real kick clip via actions.kick when assets land.
          if (curState.ballFlight && curState.ballFlight.progress <= 0.75) {
            const distFromOrigin = Math.hypot(mp.x - curState.ballFlight.fromX, mp.y - curState.ballFlight.fromY);
            if (distFromOrigin < 4.8) {
              const { swing } = kickPulse(curState.ballFlight.progress);
              targetPitch = Math.max(targetPitch, 0.3 * swing);
              kickYaw = -0.55 * swing;
              extraY = Math.max(extraY, 0.12 * swing);
              targetScaleY = 1.0 - 0.04 * swing;
            }
          }
          // 3) Goalkeeper diving save / desperate lunge on goals & saves
          if (mp.position === 'GK') {
            const myClubId = isHomeTeam ? curState.homeClubId : curState.awayClubId;
            const divingSave = isSaveFlash && teamFlashClub === myClubId;
            const divingGoal = isGoalFlash && teamFlashClub !== myClubId;
            if (divingSave || divingGoal) {
              const tNorm = Math.min(1, flashAgeMs / 900);
              const diveArc = Math.sin(tNorm * Math.PI);
              const diveDir = bz >= rig.group.position.z ? 1 : -1;
              targetRoll = diveDir * 1.15 * diveArc;
              extraY = Math.max(extraY, 0.55 * diveArc);
            }
          }
          // 4) Defender pressing/tackling crouch near ball carrier
          const distToBall = Math.hypot(bx - wx, bz - wz);
          if (mp.position !== 'GK' && !isFlight && carrierId && carrierId !== mp.playerId && distToBall < 3.4 && moveSpeed > 1.8) {
            targetPitch = Math.max(targetPitch, 0.25);
            targetScaleY = Math.min(targetScaleY, 0.9);
          }
          // 5) Goal celebration leaping bounce for scoring team!
          if (isCelebrating && isHomeTeam === celebrationTeamIsHome && mp.position !== 'GK' && distToBall < 24) {
            extraY = Math.max(extraY, Math.abs(Math.sin(elapsed * 11 + idx * 0.9)) * 0.95);
            targetPitch = -0.12;
          }

          // 6) REQ-G4/E3 cue overlays: scorer's own celebration style,
          // hands-on-head mistake, referee dispute, header jump, GK
          // claim/punch, standing-tackle lunge, shield lean, first
          // touch, injured player down while physios work.
          const isCuePlayer = Boolean(cue && cue.playerId === mp.playerId);
          const overlay = {
            armLx: 0, armLz: 0, armRx: 0, armRz: 0,
            thighLx: 0, thighRx: 0, spineX: 0, spineZ: 0
          };
          let lyingDown = false;
          if (cue && cueAge < 3.2) {
            const pulse = Math.sin(Math.min(1, cueAge / 0.45) * Math.PI * 0.5);
            const wave = Math.sin(elapsed * 9 + idx);
            if (isCuePlayer && cue.kind === 'celebrate') {
              switch (cue.style) {
                case 'knee_slide':
                  targetPitch = -0.55 * pulse;
                  extraY = Math.max(extraY, 0.1);
                  overlay.armLz = 1.9 * pulse;
                  overlay.armRz = -1.9 * pulse;
                  break;
                case 'dance':
                  extraY = Math.max(extraY, Math.abs(Math.sin(elapsed * 10)) * 0.5);
                  overlay.spineZ = wave * 0.35;
                  overlay.armLz = 2.2 * pulse;
                  overlay.armRz = -1.4 * pulse + wave * 0.4;
                  break;
                case 'fist_pump':
                  extraY = Math.max(extraY, Math.abs(Math.sin(elapsed * 8)) * 0.35);
                  overlay.armRx = -2.6 * pulse + wave * 0.35;
                  break;
                case 'point_to_fans':
                  overlay.armRx = -1.5 * pulse;
                  overlay.armLz = 0.7 * pulse;
                  targetPitch = -0.08;
                  break;
                case 'calm':
                  overlay.armLx = -0.9 * pulse + wave * 0.25;
                  overlay.armRx = -0.9 * pulse - wave * 0.25;
                  break;
                default: // arms_wide
                  overlay.armLz = 2.4 * pulse;
                  overlay.armRz = -2.4 * pulse;
                  targetPitch = -0.18 * pulse;
              }
            } else if (isCuePlayer && cue.kind === 'mistake') {
              // Hands on head, staring at the turf.
              overlay.armLz = 2.7 * pulse;
              overlay.armRz = -2.7 * pulse;
              overlay.armLx = -0.5 * pulse;
              overlay.armRx = -0.5 * pulse;
              overlay.spineX = 0.32 * pulse;
              targetPitch = Math.max(targetPitch, 0.16 * pulse);
            } else if (cue.kind === 'dispute' && (isCuePlayer || distToBall < 9)) {
              // Arms spread / pointing at the referee, hopping protest.
              const amp = isCuePlayer ? 1 : 0.55;
              overlay.armRx = (-1.7 + wave * 0.45) * amp * pulse;
              overlay.armLz = 1.1 * amp * pulse;
              extraY = Math.max(extraY, Math.abs(Math.sin(elapsed * 7 + idx)) * 0.16 * amp);
            } else if (isCuePlayer && cue.kind === 'header') {
              const jump = Math.sin(Math.min(1, cueAge / 0.8) * Math.PI);
              extraY = Math.max(extraY, jump * 0.85);
              overlay.spineX = 0.45 * jump;
              overlay.armLz = 1.2 * jump;
              overlay.armRz = -1.2 * jump;
            } else if (isCuePlayer && cue.kind === 'gk_claim') {
              const jump = Math.sin(Math.min(1, cueAge / 0.9) * Math.PI);
              extraY = Math.max(extraY, jump * 0.7);
              overlay.armLx = -2.9 * jump;
              overlay.armRx = -2.9 * jump;
            } else if (isCuePlayer && cue.kind === 'gk_punch') {
              const jump = Math.sin(Math.min(1, cueAge / 0.8) * Math.PI);
              extraY = Math.max(extraY, jump * 0.75);
              overlay.armRx = -3.0 * jump;
              overlay.armLz = 0.8 * jump;
            } else if (isCuePlayer && cue.kind === 'tackle') {
              if (cue.style === 'standing') {
                const lunge = Math.sin(Math.min(1, cueAge / 0.55) * Math.PI);
                overlay.thighRx = -1.15 * lunge;
                overlay.spineX = 0.4 * lunge;
                targetPitch = Math.max(targetPitch, 0.3 * lunge);
                targetScaleY = Math.min(targetScaleY, 1 - 0.12 * lunge);
              }
            } else if (isCuePlayer && cue.kind === 'shield') {
              // Back into the defender, arm out for balance.
              targetPitch = -0.22 * pulse;
              overlay.armLz = 1.3 * pulse;
              overlay.spineX = -0.25 * pulse;
            } else if (isCuePlayer && cue.kind === 'first_touch') {
              const reach = Math.sin(Math.min(1, cueAge / 0.6) * Math.PI);
              overlay.thighRx = -0.85 * reach;
              overlay.spineX = 0.22 * reach;
            } else if (isCuePlayer && cue.kind === 'injury' && cueAge < 4.5) {
              lyingDown = cueAge > 0.25;
            }
          }
          // Kick swing leg (contact-frame aligned, REQ-E3).
          if (curState.ballFlight && curState.ballFlight.progress <= 0.75) {
            const dOrigin = Math.hypot(
              mp.x - curState.ballFlight.fromX,
              mp.y - curState.ballFlight.fromY
            );
            if (dOrigin < 4.8) {
              const { swing } = kickPulse(curState.ballFlight.progress);
              overlay.thighRx = Math.min(overlay.thighRx, -1.25 * swing);
              overlay.armLz = Math.max(overlay.armLz, 0.9 * swing);
            }
          }
          rig.group.position.y = interp.z + extraY + (lyingDown ? -0.55 : 0);
          if (lyingDown) targetPitch = 1.25;
          rig.group.rotation.x += (targetPitch - rig.group.rotation.x) * Math.min(1, dt * 12);
          rig.group.rotation.z += (targetRoll - rig.group.rotation.z) * Math.min(1, dt * 12);
          rig.group.scale.y += (targetScaleY - rig.group.scale.y) * Math.min(1, dt * 12);
          rig.group.rotation.y = heading + kickYaw;

          if (rig.glbReady && rig.mixer && rig.actions) {
            const myClubId = isHomeTeam ? curState.homeClubId : curState.awayClubId;
            const gkDiving =
              mp.position === 'GK' &&
              ((isSaveFlash && teamFlashClub === myClubId) || (isGoalFlash && teamFlashClub !== myClubId));
            const isTackling =
              mp.position !== 'GK' &&
              !isFlight &&
              Boolean(carrierId && carrierId !== mp.playerId && distToBall < 3.4 && moveSpeed > 1.8);
            const isKickJump =
              Boolean(
                curState.ballFlight &&
                  curState.ballFlight.progress <= 0.55 &&
                  Math.hypot(mp.x - curState.ballFlight.fromX, mp.y - curState.ballFlight.fromY) < 4.5 &&
                  curState.ballFlight.isLofted
              );
            const isGoalDance =
              isCelebrating && isHomeTeam === celebrationTeamIsHome && mp.position !== 'GK' && distToBall < 24;

            // Special clips (dive/slide/jump/celebrate/GK-ready) fade over
            // the locomotion blend; locomotion itself blends continuously.
            const special: HumanPlayerRig['specialClip'] =
              gkDiving && rig.actions.dive
                ? 'dive'
                : isGoalDance && rig.actions.celebrate
                  ? 'celebrate'
                  : isTackling && rig.actions.slide
                    ? 'slide'
                    : isKickJump && rig.actions.jump
                      ? 'jump'
                      : mp.position === 'GK' && moveSpeed < 0.7 && rig.actions.gk_ready
                        ? 'gk_ready'
                        : null;
            if (rig.specialClip !== special) {
              const prevSpecial = rig.specialClip ? rig.actions[rig.specialClip] : undefined;
              if (prevSpecial) prevSpecial.fadeOut(0.18);
              if (special) {
                const next = rig.actions[special];
                if (next) next.reset().setEffectiveWeight(1).fadeIn(0.18).play();
              }
              rig.specialClip = special;
            }

            // REQ-E2: continuous speed blend + phase-locked stride matching.
            // Phase advances by ground distance / stride length, and every
            // locomotion clip is sampled at the same normalized phase, so
            // planted feet stay planted through blends (no skating).
            const targetWeights = blendWeights(moveSpeed);
            const blendRate = Math.min(1, dt * 7);
            const strideLength = moveSpeed > 2.9 ? 3.0 : moveSpeed > 1.6 ? 2.2 : 1.35;
            if (moveSpeed > 0.12) {
              rig.locoPhase = (rig.locoPhase + (moveSpeed * dt * animSpeedMult) / strideLength) % 1;
            }
            const locoScale = special ? 0 : 1;
            (['idle', 'walk', 'jog', 'run'] as LocoClip[]).forEach((key) => {
              rig.locoWeights[key] += (targetWeights[key] - rig.locoWeights[key]) * blendRate;
              const action = rig.actions?.[key];
              if (!action) return;
              action.enabled = true;
              action.setEffectiveWeight(rig.locoWeights[key] * locoScale);
              if (key !== 'idle' && moveSpeed > 0.12) {
                const dur = action.getClip().duration;
                action.time = rig.locoPhase * dur;
                action.timeScale = 0; // phase is driven manually above
              } else {
                action.timeScale = 1;
              }
            });
            // Restore last frame's procedural bone offsets before the
            // mixer writes fresh poses, then apply this frame's.
            if (rig.boneRestore) {
              for (const r of rig.boneRestore) r.bone.quaternion.copy(r.quat);
              rig.boneRestore = undefined;
            }
            rig.mixer.update(dt);
            if (rig.bones) {
              const restore: { bone: THREE.Object3D; quat: THREE.Quaternion }[] = [];
              const applyBone = (
                name: string,
                ex: number,
                ey: number,
                ez: number
              ) => {
                if (Math.abs(ex) < 0.01 && Math.abs(ey) < 0.01 && Math.abs(ez) < 0.01) return;
                const bone = rig.bones?.[name];
                if (!bone) return;
                restore.push({ bone, quat: bone.quaternion.clone() });
                const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(ex, ey, ez));
                bone.quaternion.multiply(q);
              };
              applyBone('upperarm_l', overlay.armLx, 0, overlay.armLz);
              applyBone('upperarm_r', overlay.armRx, 0, overlay.armRz);
              applyBone('thigh_l', overlay.thighLx, 0, 0);
              applyBone('thigh_r', overlay.thighRx, 0, 0);
              applyBone('spine_02', overlay.spineX, 0, overlay.spineZ);
              if (restore.length) rig.boneRestore = restore;
            }
          } else {
            const strideSpeed = moveSpeed > 0.8 ? clampVal(moveSpeed * 1.6 * dt, 0.1, 0.5) : 0.02;
            rig.stridePhase += strideSpeed;
            const swingAmp = moveSpeed > 2.8 ? 0.85 : moveSpeed > 0.8 ? 0.52 : 0.05;
            rig.leftLeg.rotation.x = Math.sin(rig.stridePhase) * swingAmp + overlay.thighLx;
            rig.rightLeg.rotation.x = -Math.sin(rig.stridePhase) * swingAmp + overlay.thighRx;
            rig.leftArm.rotation.x = -Math.sin(rig.stridePhase) * swingAmp * 0.75 + overlay.armLx;
            rig.rightArm.rotation.x = Math.sin(rig.stridePhase) * swingAmp * 0.75 + overlay.armRx;
            rig.leftArm.rotation.z = overlay.armLz * 0.8;
            rig.rightArm.rotation.z = overlay.armRz * 0.8;
          }

          if (!isFlight && mp.playerId === carrierId) {
            foundCarrier = { x: wx + 50, y: wz + 34, wx, wz };
          }
        });
        return foundCarrier;
      };

      // Uncapped native 60fps requestAnimationFrame loop with real dt!
      const animate = (now: number) => {
        if (disposed) return;
        animId = requestAnimationFrame(animate);

        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        elapsed += dt;

        const curSpeed = speedRef.current;
        const simSpeedFactor = curSpeed === 0 ? 0 : curSpeed <= 0.5 ? 0.62 : curSpeed === 1 ? 1.18 : curSpeed === 2 ? 2.25 : 4.3;

        // Smooth scrolling LED perimeter boards
        ledTex.offset.x = (ledTex.offset.x + dt * 0.08 * Math.max(0.4, simSpeedFactor)) % 1;

        const frame = (frameRef ?? localFrameRef).current;
        const cur = frame.curr;
        const prevSnap = frame.prev;
        const alpha = Math.min(1, Math.max(0, (now - frame.lastTickAt) / Math.max(40, frame.tickMs)));

        if (cur.lastEventFlash && cur.lastEventFlash.timestamp !== lastFlashTsRef.current) {
          lastFlashTsRef.current = cur.lastEventFlash.timestamp;
          if (cur.lastEventFlash.type === 'goal') {
            shake = 1.1;
            crowdExcitement = 3.2;
            const gx = cur.lastEventFlash.clubId === cur.homeClubId ? 48 : -48;
            spawnGoalFireworks(gx);
          } else if (cur.lastEventFlash.type === 'save' || cur.lastEventFlash.type === 'woodwork') {
            crowdExcitement = Math.max(crowdExcitement, 1.5);
          }
        }

        const activeHome = cur.homePlayers.filter((p) => !p.subbedOut && !p.redCard);
        const activeAway = cur.awayPlayers.filter((p) => !p.subbedOut && !p.redCard);

        const allBodies = [...homeRigs, ...awayRigs].map((r) => r.body);
        const cHome = animateRigs(
          homeRigs,
          activeHome,
          prevSnap,
          alpha,
          cur.ballCarrierId,
          cur,
          true,
          ball.position.x,
          ball.position.z,
          dt,
          Math.max(0.5, simSpeedFactor),
          allBodies
        );
        const cAway = animateRigs(
          awayRigs,
          activeAway,
          prevSnap,
          alpha,
          cur.ballCarrierId,
          cur,
          false,
          ball.position.x,
          ball.position.z,
          dt,
          Math.max(0.5, simSpeedFactor),
          allBodies
        );
        const carrierInfo = cHome ?? cAway;

        if (carrierInfo) {
          halo.visible = true;
          halo.position.x = carrierInfo.wx;
          halo.position.z = carrierInfo.wz;
        } else {
          halo.visible = false;
        }

        // Name label: carrier, or the receiver while the ball is in flight.
        const labelTargetId = cur.ballFlight ? cur.ballFlight.recipientId : cur.ballCarrierId;
        const labelPlayer =
          cur.homePlayers.find((p) => p.playerId === labelTargetId && !p.subbedOut && !p.redCard) ??
          cur.awayPlayers.find((p) => p.playerId === labelTargetId && !p.subbedOut && !p.redCard);
        if (labelPlayer) {
          const isHomeLabel = cur.homePlayers.some((p) => p.playerId === labelPlayer.playerId);
          const key = `${labelPlayer.playerId}|${displayPlayerName({ id: labelPlayer.playerId, name: labelPlayer.name })}`;
          if (key !== labelKey) {
            labelKey = key;
            labelPop = 1;
            drawCarrierLabel(
              displayPlayerName({ id: labelPlayer.playerId, name: labelPlayer.name }),
              isHomeLabel ? homeClub.primaryColor : awayClub.primaryColor
            );
          }
          const isFlipped = cur.phase === 'second_half';
          const lx = carrierInfo && !cur.ballFlight ? carrierInfo.wx : (isFlipped ? 50 - labelPlayer.x : labelPlayer.x - 50);
          const lz = carrierInfo && !cur.ballFlight ? carrierInfo.wz : (isFlipped ? 34 - labelPlayer.y : labelPlayer.y - 34);
          carrierLabel.visible = true;
          carrierLabel.position.set(lx, 4.6, lz);
          labelPop = Math.max(0, labelPop - dt * 3.2);
          const popScale = 1 + labelPop * 0.35;
          carrierLabel.scale.set(11 * popScale, 2.4 * popScale, 1);
          carrierLabel.material.opacity = cur.ballFlight ? 0.75 : 1;
        } else {
          carrierLabel.visible = false;
          labelKey = '';
        }

        // Analytic 60fps ball trajectory (continuous X, Y, Z altitude — zero stair-stepping!)
        const isFlipped = cur.phase === 'second_half';
        const interpBall = sampleInterpolatedBall(
          prevSnap,
          cur,
          alpha,
          elapsed,
          carrierInfo ? { x: carrierInfo.x, y: carrierInfo.y } : null
        );
        const bx = isFlipped ? 50 - interpBall.x : interpBall.x - 50;
        const bz = isFlipped ? 34 - interpBall.y : interpBall.y - 34;

        const oldBallX = ball.position.x;
        const oldBallZ = ball.position.z;
        ball.position.x = bx;
        ball.position.z = bz;
        ball.position.y = 0.38 + interpBall.z * 1.45;
        ball.rotation.z -= (ball.position.x - oldBallX) * 1.4;
        ball.rotation.x += (ball.position.z - oldBallZ) * 1.4;
        ballShadow.position.x = ball.position.x;
        ballShadow.position.z = ball.position.z;

        // Subtle animated fan flags bounce on goals/chances
        if (crowdExcitement > 0) {
          crowdExcitement = Math.max(0, crowdExcitement - dt);
          crowdGroup.position.y = Math.abs(Math.sin(elapsed * 10)) * 0.55;
        } else {
          crowdGroup.position.y = Math.abs(Math.sin(elapsed * 2.2)) * 0.08;
        }

        // Fireworks VFX
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.mesh.position.x += pt.vx * (dt * 30);
          pt.mesh.position.y += pt.vy * (dt * 30);
          pt.mesh.position.z += pt.vz * (dt * 30);
          pt.vy -= 0.02 * (dt * 30);
          pt.life -= dt * 30;
          if (pt.life <= 0) {
            scene.remove(pt.mesh);
            particles.splice(i, 1);
          }
        }

        // ---- REQ-G2/G4 touchline cast animation ----
        {
          const cue = cur.matchCue;
          const cueAge = cue ? (Date.now() - cue.startedAt) / 1000 : 99;
          const isFlipped = cur.phase === 'second_half';
          const cueWx = cue ? (isFlipped ? 50 - cue.x : cue.x - 50) : 0;
          const cueWz = cue ? (isFlipped ? 34 - cue.y : cue.y - 34) : 0;
          // Referee shadows play from a diagonal, closing in on disputes.
          const dispute = cue?.kind === 'dispute' && cueAge < 3.2;
          const refTx = dispute && cue
            ? cueWx + (isFlipped ? -2.2 : 2.2)
            : Math.max(-42, Math.min(42, ball.position.x * 0.82 + 9));
          const refTz = dispute && cue
            ? cueWz + (isFlipped ? -1.8 : 1.8)
            : Math.max(-27, Math.min(27, ball.position.z * 0.7 - 13));
          moveFigureToward(refereeFig, refTx, refTz, dispute ? 6.5 : 4.6, dt);
          if (dispute) {
            // Card / calming gesture toward the protesting players.
            refereeFig.armR.rotation.x = -2.4 + Math.sin(elapsed * 6) * 0.25;
            refereeFig.armL.rotation.x = -0.7;
          }
          // Physios sprint to the injured player and kneel beside him.
          const injury = cue?.kind === 'injury' && cueAge < 7;
          physioFigs.forEach((fig, i) => {
            fig.group.visible = Boolean(injury);
            if (!injury || !cue) return;
            if (cueAge < 0.05) fig.group.position.set(i * 1.6 - 0.8, 0, -36.5);
            const tx = cueWx + (i === 0 ? 1.4 : -1.4);
            const tz = cueWz + 1.1;
            const d = moveFigureToward(fig, tx, tz, 7.5, dt);
            if (d < 0.4) {
              fig.group.scale.y = 0.78; // kneeling treatment
              fig.armL.rotation.x = -1.1 + Math.sin(elapsed * 5 + i) * 0.3;
              fig.armR.rotation.x = -1.1 - Math.sin(elapsed * 5 + i) * 0.3;
            } else {
              fig.group.scale.y = 1.08;
            }
          });
          // Substitution handover at halfway: board up, out walks off,
          // in jogs on, they high-five as they cross.
          const sub = cue?.kind === 'sub' && cueAge < 5.5;
          fourthFig.group.visible = Boolean(sub);
          subInFig.group.visible = Boolean(sub);
          subOutFig.group.visible = Boolean(sub);
          if (sub && cue) {
            const kit = cue.clubId === cur.awayClubId ? awayKit : homeKit;
            subInFig.torsoMat.color.set(kit.body);
            subOutFig.torsoMat.color.set(kit.body);
            fourthFig.group.position.set(0, 0, -36.6);
            fourthFig.group.rotation.y = 0;
            fourthFig.armL.rotation.x = -2.7; // board held overhead
            fourthFig.armR.rotation.x = -2.7;
            const k = Math.min(1, cueAge / 4.2);
            const outX = 14 - k * 15;
            const inX = -1 + k * 13;
            subOutFig.group.position.set(outX, 0, -34.6 + k * -1.6);
            subOutFig.group.rotation.y = Math.atan2(-1, -0.2);
            runCycle(subOutFig, 2.2, dt);
            subInFig.group.position.set(inX, Math.abs(Math.sin(elapsed * 9)) * 0.12, -36.2 + k * 3.4);
            subInFig.group.rotation.y = Math.atan2(1, 0.35);
            runCycle(subInFig, 4.5, dt);
            if (Math.abs(outX - inX) < 2.4) {
              subOutFig.armR.rotation.x = -2.2; // high-five
              subInFig.armL.rotation.x = -2.2;
            }
          }
          // Managers in the technical areas: gesturing when their side
          // is chasing the game late, applauding after a goal.
          managerFigs.forEach((fig, i) => {
            const isHomeMgr = i === 0;
            fig.group.position.x = isHomeMgr ? -9 : 9;
            fig.group.position.z = -36.4;
            fig.group.rotation.y = 0.25 * (isHomeMgr ? 1 : -1);
            const myScore = isHomeMgr ? cur.homeScore : cur.awayScore;
            const oppScore = isHomeMgr ? cur.awayScore : cur.homeScore;
            const chasing = myScore < oppScore && cur.minute >= 60;
            const justScored =
              cur.lastEventFlash?.type === 'goal' &&
              Date.now() - cur.lastEventFlash.timestamp < 2600 &&
              (cur.lastEventFlash.clubId === cur.homeClubId) === isHomeMgr;
            if (justScored) {
              fig.armL.rotation.x = -2.6 + Math.sin(elapsed * 10) * 0.4;
              fig.armR.rotation.x = -2.6 - Math.sin(elapsed * 10) * 0.4;
              fig.group.position.y = Math.abs(Math.sin(elapsed * 8)) * 0.3;
            } else if (chasing) {
              // Touchline指挥： waving the team forward.
              fig.armR.rotation.x = -1.9 + Math.sin(elapsed * 5.5) * 0.7;
              fig.armL.rotation.x = -0.6 + Math.cos(elapsed * 5.5) * 0.4;
              fig.group.position.y = 0;
            } else {
              fig.armL.rotation.x = Math.sin(elapsed * 1.4 + i) * 0.12;
              fig.armR.rotation.x = -Math.sin(elapsed * 1.4 + i) * 0.12;
              fig.group.position.y = 0;
            }
          });
          // Rain falls and recycles.
          if (rain && rainPos) {
            for (let i = 0; i < rainPos.length; i += 3) {
              rainPos[i + 1] -= dt * 17;
              rainPos[i] += dt * 2.2;
              if (rainPos[i + 1] < 0) rainPos[i + 1] = 26;
            }
            rain.geometry.attributes.position.needsUpdate = true;
          }
        }

        // Multi-mode selectable 3D camera (Broadcast / Aerial / Sideline / Behind Goal)
        const mode = cameraModeRef.current;
        const portrait = camera.aspect < 1.25;
        const clampX = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
        let lookX = clampX(ball.position.x * 0.62, 30);
        let lookY = 2.0;
        let lookZ = -10;

        if (mode === 'aerial') {
          targetCam.set(ball.position.x * 0.12, portrait ? 82 : 68, portrait ? 40 : 32);
          lookX = ball.position.x * 0.15;
          lookY = 0;
          lookZ = 0;
        } else if (mode === 'sideline') {
          targetCam.set(clampX(ball.position.x * 0.8, 38), 14, 46);
          lookX = clampX(ball.position.x * 0.88, 42);
          lookY = 1.6;
          lookZ = ball.position.z * 0.3;
        } else if (mode === 'goal') {
          const attackRight = cur.possessionSide === 'home';
          targetCam.set(attackRight ? 63 : -63, 16, ball.position.z * 0.3);
          lookX = attackRight ? 30 : -30;
          lookY = 2.0;
          lookZ = ball.position.z * 0.2;
        } else {
          // Broadcast: at least a half-pitch (~55-60m) in frame, GK visible.
          targetCam.set(
            clampX(ball.position.x * 0.5, 26),
            portrait ? 30 : 26,
            portrait ? 82 : 72
          );
        }

        camera.position.lerp(targetCam, 1 - Math.exp(-2.6 * dt));
        smoothedLook.x += (lookX - smoothedLook.x) * (1 - Math.exp(-3.2 * dt));
        smoothedLook.y += (lookY - smoothedLook.y) * (1 - Math.exp(-3.2 * dt));
        smoothedLook.z += (lookZ - smoothedLook.z) * (1 - Math.exp(-3.2 * dt));
        lookX = smoothedLook.x;
        lookY = smoothedLook.y;
        lookZ = smoothedLook.z;
        if (shake > 0.02) {
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
          shake *= Math.pow(0.08, dt);
        }
        camera.lookAt(lookX, lookY, lookZ);

        renderer?.render(scene, camera);
      };

      animate(performance.now());
    } catch {
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      if (animId) cancelAnimationFrame(animId);
      if (resizeObserver) resizeObserver.disconnect();
      glbMixers.forEach((mx) => mx.stopAllAction());
      textures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      if (renderer) renderer.dispose();
    };
  }, [
    homeClub.primaryColor,
    homeClub.secondaryColor,
    homeClub.shortName,
    homeClub.name,
    homeClub.stadiumCapacity,
    homeClub.crestPattern,
    awayClub.primaryColor,
    awayClub.secondaryColor,
    awayClub.shortName,
    awayClub.crestPattern,
    awayClub.id,
    homeClub.id,
    match.stadiumName,
    match.matchday?.weatherKind
  ]);

  if (webglFailed) {
    return <Pitch2D match={match} homeClub={homeClub} awayClub={awayClub} speed={speed} />;
  }

  return (
    <div className="fm-preserve-dark relative rounded-xl overflow-hidden border border-emerald-500/35 bg-[#0c182c] shadow-2xl landscape:h-full landscape:flex landscape:flex-col">
      <div
        ref={mountRef}
        className="w-full h-[300px] sm:h-[360px] landscape:h-auto landscape:flex-1 landscape:min-h-[300px]"
      />

      {/* Locked Broadcast TV Bug */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-white/15 text-[10px] font-bold text-emerald-300 backdrop-blur-sm">
        <Radio className="w-3 h-3 text-rose-500 animate-pulse" />
        <span>{tL(lang, '主转播机位', 'TV Cam')} · {match.matchTone?.label ?? 'LIVE'}</span>
      </div>

      {/* User-Selectable 3D Camera Modes */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 p-0.5 rounded-lg bg-slate-950/80 border border-white/15 backdrop-blur-sm">
        {(
          [
            ['broadcast', tL(lang, '转播', 'TV')],
            ['aerial', tL(lang, '高空', 'High')],
            ['sideline', tL(lang, '近景', 'Close')],
            ['goal', tL(lang, '球门', 'Goal')]
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            onClick={() => setCameraMode(m)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
              cameraMode === m
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Goal Celebration Overlay Flash */}
      {match.lastEventFlash &&
        match.lastEventFlash.type === 'goal' &&
        Date.now() - match.lastEventFlash.timestamp < 3000 && (
          <div className="absolute inset-x-0 bottom-10 flex justify-center pointer-events-none animate-bounce">
            <div className="px-6 py-2 rounded-2xl bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-500 text-slate-950 font-black text-base shadow-2xl border-2 border-white">
              {tL(lang, '⚽ GOAL!! 破门得分！', '⚽ GOAL!!')}
            </div>
          </div>
        )}

      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/92 text-[11px] border-t border-white/10">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
          />
          <span className="font-semibold text-slate-200">{displayClubName(homeClub, true, lang)} {tL(lang, '(主)', '(H)')}</span>
        </div>
        <span className="text-emerald-400 font-semibold">{displayStadium(match.stadiumName, lang)} · {tL(lang, '3D转播', '3D Live')}</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{displayClubName(awayClub, true, lang)} {tL(lang, '(客)', '(A)')}</span>
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: awayClub.primaryColor, borderColor: awayClub.secondaryColor }}
          />
        </div>
      </div>
    </div>
  );
};

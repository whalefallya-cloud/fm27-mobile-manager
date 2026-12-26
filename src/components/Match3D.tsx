import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Radio } from 'lucide-react';
import type { Club, LiveMatchState } from '../types/game';
import { Pitch2D } from './Pitch2D';
import { displayClubName, tL, useLang } from '../i18n';
import { displayStadium } from '../i18n/gameLabels';
import { assetUrl } from '../utils/assetUrl';
import {
  captureMatchSnapshot,
  sampleInterpolatedBall,
  sampleInterpolatedPlayer,
  type MatchFrameBuffer
} from '../utils/ballInterpolation';

interface Match3DProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  speed?: number;
  frameRef?: React.MutableRefObject<MatchFrameBuffer>;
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
}

const clampVal = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function createPitchTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 696;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm natural floodlit stadium turf (matching reference broadcast color balance)
  ctx.fillStyle = '#4c8b30';
  ctx.fillRect(0, 0, w, h);

  // 18 crisp alternating mowed grass stripes
  const stripes = 18;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#5c9d3c' : '#4a852e';
    ctx.fillRect(i * sw, 0, sw + 0.6, h);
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

export type MatchCameraMode = 'broadcast' | 'aerial' | 'sideline' | 'goal';

export const Match3D: React.FC<Match3DProps> = ({
  match,
  homeClub,
  awayClub,
  speed = 1,
  frameRef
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
  cameraModeRef.current = cameraMode;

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
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 420);
      camera.position.set(0, 19.5, 55);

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

      // Warm realistic procedural mowed turf pitch
      const pitchTex = trackTex(createPitchTexture());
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
      const roofTopMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.35 })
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

      const homeJerseyMat = trackMat(new THREE.MeshLambertMaterial({ color: homeClub.primaryColor }));
      const awayJerseyMat = trackMat(new THREE.MeshLambertMaterial({ color: awayClub.primaryColor }));
      const homeShortsMat = trackMat(new THREE.MeshLambertMaterial({ color: homeClub.secondaryColor }));
      const awayShortsMat = trackMat(new THREE.MeshLambertMaterial({ color: awayClub.secondaryColor }));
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

        const buildLeg = (xOff: number) => {
          const pivot = new THREE.Group();
          pivot.position.set(xOff, 0.96, 0);
          const leg = new THREE.Mesh(legGeo, jerseyMat);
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

        const buildArm = (xOff: number) => {
          const pivot = new THREE.Group();
          pivot.position.set(xOff, 1.92, 0);
          const sleeve = new THREE.Mesh(sleeveGeo, jerseyMat);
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
          stridePhase: variantIdx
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
      const makeKitMaterial = (shirtHex: string, shortsHex: string, socksHex: string, skinHex: string, isGK: boolean) => {
        const mat = trackMat(
          new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.68, metalness: 0.04 })
        );
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uShirt = { value: new THREE.Color(shirtHex) };
          shader.uniforms.uShorts = { value: new THREE.Color(shortsHex) };
          shader.uniforms.uSocks = { value: new THREE.Color(socksHex) };
          shader.uniforms.uSkin = { value: new THREE.Color(skinHex) };
          shader.uniforms.uBoots = { value: new THREE.Color('#18181b') };
          shader.uniforms.uKeeper = { value: isGK ? 1.0 : 0.0 };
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
              uniform vec3 uShorts;
              uniform vec3 uSocks;
              uniform vec3 uSkin;
              uniform vec3 uBoots;
              uniform float uKeeper;`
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
                kitCol = uShirt;
              } else if (ky >= 0.985 && ky < neckY && kax < 0.24) {
                kitCol = uShirt;
              } else if (uKeeper > 0.5 && kax > 0.665 && ky > 1.22) {
                kitCol = vec3(0.95, 0.96, 0.98);
              }
              diffuseColor.rgb = kitCol;`
            );
        };
        mat.customProgramCacheKey = () => `ocx_kit_${shirtHex}_${shortsHex}_${socksHex}_${skinHex}_${isGK ? 1 : 0}`;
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
              const shirtHex = isGK
                ? isHome
                  ? '#f59e0b'
                  : '#84cc16'
                : isHome
                  ? homeClub.primaryColor
                  : awayClub.primaryColor;
              const shortsHex = isGK
                ? '#111827'
                : isHome
                  ? homeClub.secondaryColor || '#f8fafc'
                  : awayClub.secondaryColor || '#0f172a';
              const socksHex = isGK
                ? '#111827'
                : isHome
                  ? homeClub.primaryColor
                  : awayClub.primaryColor;
              const skinHex = skinPalette[(idx + (isHome ? 0 : 2)) % skinPalette.length];
              const kitMat = makeKitMaterial(shirtHex, shortsHex, socksHex, skinHex, isGK);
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
              const initial = isGK && actions.gk_ready ? actions.gk_ready : actions.idle;
              if (initial) {
                initial.play();
                mixer.update(Math.random() * 1.2);
              }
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

      // Realistic smaller 3D Football & Shadow
      const ball = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.38, 16, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }))
      );
      scene.add(ball);
      const ballShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.46, 12)), shadowMat);
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.y = 0.05;
      scene.add(ballShadow);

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
        animSpeedMult: number
      ): { x: number; y: number; wx: number; wz: number } | null => {
        let foundCarrier: { x: number; y: number; wx: number; wz: number } | null = null;
        const isFlight = Boolean(curState.ballFlight);
        const flashAgeMs = curState.lastEventFlash ? Date.now() - curState.lastEventFlash.timestamp : 9999;
        const isCelebrating = Boolean(curState.pendingKickoff && !curState.pendingKickoff.goalData);
        const celebrationTeamIsHome = curState.pendingKickoff?.side === 'away';
        const teamFlashClub = curState.lastEventFlash?.clubId;
        const isSaveFlash = curState.lastEventFlash?.type === 'save' && flashAgeMs < 900;
        const isGoalFlash = curState.lastEventFlash?.type === 'goal' && flashAgeMs < 950;

        rigs.forEach((rig, idx) => {
          const mp = list[idx];
          if (!mp) {
            rig.group.visible = false;
            return;
          }
          rig.group.visible = true;
          const interp = sampleInterpolatedPlayer(prevSnap, mp, alpha);
          const wx = interp.x - 50;
          const wz = interp.y - 34;
          rig.group.position.x = wx;
          rig.group.position.z = wz;
          let extraY = 0;
          let targetPitch = 0;
          let targetRoll = 0;
          let targetScaleY = 1.0;

          const vx = rig.group.position.x - rig.prevX;
          const vz = rig.group.position.z - rig.prevZ;
          const moveSpeed = Math.hypot(vx, vz) / Math.max(0.008, dt); // world units/sec
          rig.prevX = rig.group.position.x;
          rig.prevZ = rig.group.position.z;

          // Smooth facing rotation
          const targetRot =
            moveSpeed > 0.9
              ? Math.atan2(vx, vz)
              : Math.atan2(bx - rig.group.position.x, bz - rig.group.position.z);
          let diff = targetRot - rig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          rig.group.rotation.y += diff * Math.min(1, dt * 10);

          // Procedural football action overlays:
          // 1) Sprint forward lean (at ~5-min match pacing, real sprints sit around 2.8+ units/sec)
          if (moveSpeed > 2.8) {
            targetPitch = 0.14;
          }
          // 2) Kick / Pass / Shoot follow-through lunge right as a pass or shot leaves the boot
          if (curState.ballFlight && curState.ballFlight.progress <= 0.65) {
            const distFromOrigin = Math.hypot(mp.x - curState.ballFlight.fromX, mp.y - curState.ballFlight.fromY);
            if (distFromOrigin < 4.8) {
              const kickPulse = Math.sin((1 - curState.ballFlight.progress / 0.65) * Math.PI);
              targetPitch = 0.34 * kickPulse;
              extraY = Math.max(extraY, 0.35 * kickPulse);
              targetScaleY = 1.0 - 0.05 * kickPulse;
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

          rig.group.position.y = interp.z + extraY;
          rig.group.rotation.x += (targetPitch - rig.group.rotation.x) * Math.min(1, dt * 12);
          rig.group.rotation.z += (targetRoll - rig.group.rotation.z) * Math.min(1, dt * 12);
          rig.group.scale.y += (targetScaleY - rig.group.scale.y) * Math.min(1, dt * 12);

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

            let desiredClip: NonNullable<HumanPlayerRig['activeClip']> =
              gkDiving && rig.actions.dive
                ? 'dive'
                : isGoalDance && rig.actions.celebrate
                  ? 'celebrate'
                  : isTackling && rig.actions.slide
                    ? 'slide'
                    : isKickJump && rig.actions.jump
                      ? 'jump'
                      : mp.position === 'GK' && moveSpeed < 1.2 && rig.actions.gk_ready
                        ? 'gk_ready'
                        : moveSpeed > 3.2 && rig.actions.run
                          ? 'run'
                          : moveSpeed > 1.7 && rig.actions.jog
                            ? 'jog'
                            : moveSpeed > 0.55 && rig.actions.walk
                              ? 'walk'
                              : 'idle';

            if (rig.activeClip !== desiredClip) {
              const prevAction = rig.activeClip ? rig.actions[rig.activeClip] : undefined;
              const nextAction = rig.actions[desiredClip] ?? rig.actions.idle;
              if (nextAction) {
                nextAction.reset().fadeIn(0.16).play();
                if (prevAction && prevAction !== nextAction) {
                  prevAction.fadeOut(0.16);
                }
                rig.activeClip = desiredClip;
              }
            }
            const curAction = rig.actions[rig.activeClip ?? 'idle'];
            if (curAction) {
              curAction.timeScale =
                rig.activeClip === 'run'
                  ? clampVal(moveSpeed * 0.25 * animSpeedMult, 0.9, 2.2)
                  : rig.activeClip === 'jog'
                    ? clampVal(moveSpeed * 0.34 * animSpeedMult, 0.85, 2.0)
                    : rig.activeClip === 'walk'
                      ? clampVal(moveSpeed * 0.48 * animSpeedMult, 0.8, 1.8)
                      : 1.0;
            }
            rig.mixer.update(dt);
          } else {
            const strideSpeed = moveSpeed > 0.8 ? clampVal(moveSpeed * 1.6 * dt, 0.1, 0.5) : 0.02;
            rig.stridePhase += strideSpeed;
            const swingAmp = moveSpeed > 2.8 ? 0.85 : moveSpeed > 0.8 ? 0.52 : 0.05;
            rig.leftLeg.rotation.x = Math.sin(rig.stridePhase) * swingAmp;
            rig.rightLeg.rotation.x = -Math.sin(rig.stridePhase) * swingAmp;
            rig.leftArm.rotation.x = -Math.sin(rig.stridePhase) * swingAmp * 0.75;
            rig.rightArm.rotation.x = Math.sin(rig.stridePhase) * swingAmp * 0.75;
          }

          if (!isFlight && mp.playerId === carrierId) {
            foundCarrier = { x: interp.x, y: interp.y, wx, wz };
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
        const simSpeedFactor = curSpeed === 0 ? 0 : curSpeed <= 0.5 ? 0.45 : curSpeed === 1 ? 0.85 : curSpeed === 2 ? 1.35 : 2.0;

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
          Math.max(0.5, simSpeedFactor)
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
          Math.max(0.5, simSpeedFactor)
        );
        const carrierInfo = cHome ?? cAway;

        if (carrierInfo) {
          halo.visible = true;
          halo.position.x = carrierInfo.wx;
          halo.position.z = carrierInfo.wz;
        } else {
          halo.visible = false;
        }

        // Analytic 60fps ball trajectory (continuous X, Y, Z altitude — zero stair-stepping!)
        const interpBall = sampleInterpolatedBall(
          prevSnap,
          cur,
          alpha,
          elapsed,
          carrierInfo ? { x: carrierInfo.x, y: carrierInfo.y } : null
        );
        const bx = interpBall.x - 50;
        const bz = interpBall.y - 34;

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

        // Multi-mode selectable 3D camera (Broadcast / Aerial / Sideline / Behind Goal)
        const mode = cameraModeRef.current;
        const boxDepth = Math.min(1, Math.max(0, (Math.abs(ball.position.x) - 24) / 22));
        let lookX = ball.position.x * 0.36;
        let lookY = 5.2;
        let lookZ = -16;

        if (mode === 'aerial') {
          targetCam.set(ball.position.x * 0.2, 54, 28);
          lookX = ball.position.x * 0.25;
          lookY = 0;
          lookZ = 0;
        } else if (mode === 'sideline') {
          targetCam.set(ball.position.x * 0.78, 12.5, 36);
          lookX = ball.position.x * 0.85;
          lookY = 1.6;
          lookZ = ball.position.z * 0.35;
        } else if (mode === 'goal') {
          const attackRight = cur.possessionSide === 'home';
          targetCam.set(attackRight ? -56 : 56, 13.5, ball.position.z * 0.32);
          lookX = attackRight ? 28 : -28;
          lookY = 2.0;
          lookZ = ball.position.z * 0.22;
        } else {
          targetCam.set(
            ball.position.x * 0.28,
            19.5 - boxDepth * 1.8,
            55 - boxDepth * 4.5
          );
        }

        camera.position.lerp(targetCam, 1 - Math.exp(-3.8 * dt));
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
    awayClub.primaryColor,
    awayClub.secondaryColor,
    awayClub.shortName,
    homeClub.id,
    match.stadiumName
  ]);

  if (webglFailed) {
    return <Pitch2D match={match} homeClub={homeClub} awayClub={awayClub} speed={speed} />;
  }

  return (
    <div className="fm-preserve-dark relative rounded-xl overflow-hidden border border-emerald-500/35 bg-[#0c182c] shadow-2xl">
      <div ref={mountRef} className="w-full h-[300px] sm:h-[360px]" />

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

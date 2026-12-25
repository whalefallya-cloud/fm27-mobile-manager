import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Radio } from 'lucide-react';
import type { Club, LiveMatchState } from '../types/game';
import { Pitch2D } from './Pitch2D';

interface Match3DProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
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
    run?: THREE.AnimationAction;
  };
  activeClip?: 'idle' | 'walk' | 'run';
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

  // Base deep lush green
  ctx.fillStyle = '#156b34';
  ctx.fillRect(0, 0, w, h);

  // 18 crisp alternating mowed turf stripes
  const stripes = 18;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1b8241' : '#156d35';
    ctx.fillRect(i * sw, 0, sw + 0.5, h);
  }

  // Subtle horizontal cross-cut sheen
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine organic grass grain speckles
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(134,239,172,0.055)' : 'rgba(5,46,22,0.065)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Subtle worn turf around penalty mouths & center spot
  const drawWear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    rg.addColorStop(0, `rgba(116,96,58,${alpha})`);
    rg.addColorStop(0.55, `rgba(88,92,48,${alpha * 0.45})`);
    rg.addColorStop(1, 'rgba(88,92,48,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWear(58, h / 2, 46, 70, 0.24);
  drawWear(w - 58, h / 2, 46, 70, 0.24);
  drawWear(w / 2, h / 2, 34, 34, 0.14);

  // FIFA regulation white markings
  const padX = 24;
  const padY = 20;
  const pw = w - padX * 2;
  const ph = h - padY * 2;
  const pxPerM = pw / 105;
  const pyPerM = ph / 68;

  ctx.strokeStyle = 'rgba(248,250,252,0.93)';
  ctx.fillStyle = 'rgba(248,250,252,0.95)';
  ctx.lineWidth = 3.6;

  // Touchlines & goal lines
  ctx.strokeRect(padX, padY, pw, ph);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(w / 2, padY);
  ctx.lineTo(w / 2, padY + ph);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 9.15 * pxPerM, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas & 6-yard boxes
  const boxW = 16.5 * pxPerM;
  const boxH = 40.32 * pyPerM;
  const sixW = 5.5 * pxPerM;
  const sixH = 18.32 * pyPerM;
  const penDist = 11 * pxPerM;

  // Left
  ctx.strokeRect(padX, h / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX, h / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + penDist, h / 2, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + penDist, h / 2, 9.15 * pxPerM, -0.92, 0.92);
  ctx.stroke();

  // Right
  ctx.strokeRect(padX + pw - boxW, h / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX + pw - sixW, h / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + pw - penDist, h / 2, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + pw - penDist, h / 2, 9.15 * pxPerM, Math.PI - 0.92, Math.PI + 0.92);
  ctx.stroke();

  // Corner arcs
  const cR = 14;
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

function createSeatingTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Concrete riser background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Horizontal stepped seat rows with primary/secondary club motif
  const rows = 10;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    // Darker riser shadow line
    ctx.fillStyle = 'rgba(2,6,23,0.7)';
    ctx.fillRect(0, y, w, rh * 0.32);

    // Individual seat blocks
    for (let x = 0; x < w; x += 6) {
      const isAisle = x % 64 < 6;
      if (isAisle) {
        ctx.fillStyle = '#334155';
      } else {
        const stripe = r >= 3 && r <= 6 && (Math.floor(x / 6) + r) % 3 === 0;
        ctx.fillStyle = stripe ? secondaryHex : primaryHex;
      }
      ctx.globalAlpha = isAisle ? 0.65 : 0.55 + Math.random() * 0.38;
      ctx.fillRect(x + 1, y + rh * 0.32, 4, rh * 0.62);
    }
  }
  ctx.globalAlpha = 1;

  // Horizontal concrete concourse stripe
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, h * 0.48, w, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLedRibbonTexture(
  homeName: string,
  awayName: string,
  stadiumName: string,
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const w = 1024;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, primaryHex);
  g.addColorStop(0.28, '#0f172a');
  g.addColorStop(0.5, primaryHex);
  g.addColorStop(0.75, '#0f172a');
  g.addColorStop(1, primaryHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);

  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const label = `  ${homeName.toUpperCase()}  ★  ${stadiumName}  ★  ${homeName} VS ${awayName}  ★  FM27 CHAMPIONS  ★`;
  ctx.fillText(label, 12, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRibbonTextTexture(text: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fgHex;
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);

  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  const full = `${text}    •    ${text}    •    ${text}`;
  ctx.fillText(full, 20, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1.5, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Match3D: React.FC<Match3DProps> = ({ match, homeClub, awayClub }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const matchRef = useRef<LiveMatchState>(match);
  matchRef.current = match;

  const [webglFailed, setWebglFailed] = useState(false);
  const lastFlashTsRef = useRef<number>(0);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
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
      const width = container.clientWidth || 540;
      const height = 320;

      const scene = new THREE.Scene();
      const isLightTheme =
        typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
      const skyHex = isLightTheme ? '#a5d8ff' : '#081224';
      scene.background = new THREE.Color(skyHex);
      scene.fog = new THREE.FogExp2(skyHex, isLightTheme ? 0.0028 : 0.0046);

      // Wide dramatic TV broadcast perspective showing curved bowl, roof trusses & floodlights
      const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 380);
      camera.position.set(0, 31, 47);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default'
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = isLightTheme ? 1.05 : 1.15;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        if (!disposed) setWebglFailed(true);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

      // Multi-Point Stadium Broadcast Lighting Rig
      scene.add(
        new THREE.HemisphereLight(
          isLightTheme ? '#f0f9ff' : '#dbeafe',
          '#0d3b21',
          isLightTheme ? 1.15 : 0.92
        )
      );
      const keyLight = new THREE.DirectionalLight('#fffdf5', 1.35);
      keyLight.position.set(28, 62, 34);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#93c5fd', 0.55);
      rimLight.position.set(-38, 42, -36);
      scene.add(rimLight);

      // Outer stadium apron / athletic track surround
      const baseFoundation = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(156, 0.9, 124)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#0f172a' }))
      );
      baseFoundation.position.y = -0.5;
      scene.add(baseFoundation);

      const apron = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(114, 78)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#114d28' }))
      );
      apron.rotation.x = -Math.PI / 2;
      apron.position.y = 0.01;
      scene.add(apron);

      // Crisp procedural Canvas pitch texture with mowed stripes, grass grain, wear & FIFA lines
      const pitchTex = trackTex(createPitchTexture());
      const pitchMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(102, 69)),
        trackMat(new THREE.MeshLambertMaterial({ map: pitchTex }))
      );
      pitchMesh.rotation.x = -Math.PI / 2;
      pitchMesh.position.y = 0.03;
      scene.add(pitchMesh);

      // Technical zones & dual team dugouts on far touchline + central player tunnel
      const dugoutMat = trackMat(new THREE.MeshLambertMaterial({ color: '#1e293b' }));
      const dugoutGlassMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.28
        })
      );
      for (const dx of [-16, 16]) {
        const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 1.85, 0.25)), dugoutMat);
        back.position.set(dx, 0.92, -37.1);
        scene.add(back);
        const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.18, 2.2)), dugoutGlassMat);
        roof.position.set(dx, 1.9, -36.1);
        scene.add(roof);
        const bench = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(7.2, 0.45, 0.7)),
          trackMat(new THREE.MeshLambertMaterial({ color: dx < 0 ? homeClub.primaryColor : awayClub.primaryColor }))
        );
        bench.position.set(dx, 0.35, -36.3);
        scene.add(bench);
      }
      // Central tunnel entrance arch
      const tunnelFrame = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(7.5, 3.2, 2.4)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#020617' }))
      );
      tunnelFrame.position.set(0, 1.6, -40.2);
      scene.add(tunnelFrame);
      const tunnelTrim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(8.1, 0.38, 2.5)),
        trackMat(new THREE.MeshBasicMaterial({ color: homeClub.primaryColor }))
      );
      tunnelTrim.position.set(0, 3.3, -40.2);
      scene.add(tunnelTrim);

      // 3D Goals with realistic white tubular frame, back stanchions & mesh net
      const postMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.2 }));
      const netMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#e2e8f0',
          wireframe: true,
          transparent: true,
          opacity: 0.36
        })
      );
      const crossbarGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.15, 7.6, 10));
      const postGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.15, 2.55, 10));
      const netGeo = trackGeo(new THREE.BoxGeometry(2.3, 2.55, 7.4));
      for (const side of [-1, 1]) {
        const gx = side * 49.4;
        const crossbar = new THREE.Mesh(crossbarGeo, postMat);
        crossbar.position.set(gx, 2.55, 0);
        crossbar.rotation.x = Math.PI / 2;
        scene.add(crossbar);

        for (const zPost of [-3.75, 3.75]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(gx, 1.28, zPost);
          scene.add(post);
        }
        const net = new THREE.Mesh(netGeo, netMat);
        net.position.set(gx + side * 1.15, 1.28, 0);
        scene.add(net);
      }

      // Corner flags
      const flagPoleGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6));
      const flagMat = trackMat(new THREE.MeshBasicMaterial({ color: '#facc15' }));
      for (const [fx, fz] of [
        [-48.6, -32.6],
        [48.6, -32.6],
        [-48.6, 32.6],
        [48.6, 32.6]
      ] as const) {
        const pole = new THREE.Mesh(flagPoleGeo, postMat);
        pole.position.set(fx, 0.75, fz);
        scene.add(pole);
        const pennant = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.75, 0.45)), flagMat);
        pennant.position.set(fx + (fx < 0 ? 0.35 : -0.35), 1.35, fz);
        scene.add(pennant);
      }

      // Animated Scrolling LED Perimeter Boards
      const ledTex = trackTex(
        createLedRibbonTexture(
          homeClub.shortName,
          awayClub.shortName,
          match.stadiumName,
          homeClub.primaryColor,
          homeClub.secondaryColor || '#f8fafc'
        )
      );
      const ledMat = trackMat(new THREE.MeshBasicMaterial({ map: ledTex }));
      const ledNorth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(106, 1.3, 0.35)), ledMat);
      ledNorth.position.set(0, 0.65, -38.4);
      scene.add(ledNorth);

      const ledSideGeo = trackGeo(new THREE.BoxGeometry(0.35, 1.3, 74));
      const ledWest = new THREE.Mesh(ledSideGeo, ledMat);
      ledWest.position.set(-53.5, 0.65, -1.4);
      scene.add(ledWest);
      const ledEast = new THREE.Mesh(ledSideGeo, ledMat);
      ledEast.position.set(53.5, 0.65, -1.4);
      scene.add(ledEast);

      // ===== StadiView-Inspired Procedural Bowl Stadium (scales dynamically by stadiumCapacity!) =====
      const cap = homeClub.stadiumCapacity || 45_000;
      const numTiers = cap >= 58_000 ? 3 : cap >= 28_000 ? 2 : 1;
      const seatTex = trackTex(
        createSeatingTexture(homeClub.primaryColor, homeClub.secondaryColor || '#f8fafc')
      );
      const seatMat = trackMat(
        new THREE.MeshLambertMaterial({ map: seatTex, side: THREE.DoubleSide })
      );
      const concreteMat = trackMat(new THREE.MeshLambertMaterial({ color: '#1e293b' }));
      const roofTopMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.35 }));
      const roofUnderMat = trackMat(new THREE.MeshLambertMaterial({ color: '#334155', side: THREE.DoubleSide }));
      const trussMat = trackMat(new THREE.MeshLambertMaterial({ color: '#cbd5e1' }));
      const clubTrimMat = trackMat(new THREE.MeshBasicMaterial({ color: homeClub.primaryColor }));
      const ribbonTex = trackTex(
        createRibbonTextTexture(
          `${homeClub.name} · ${match.stadiumName}`,
          '#0f172a',
          homeClub.primaryColor
        )
      );
      const ribbonMat = trackMat(new THREE.MeshBasicMaterial({ map: ribbonTex }));

      // Helper: sloped seating stand
      const buildStandSlope = (
        length: number,
        depth: number,
        heightRise: number,
        yBase: number,
        zDist: number,
        rotY: number,
        xPos = 0,
        zPos = 0
      ) => {
        const slopeLen = Math.hypot(depth, heightRise);
        const slopeAngle = Math.atan2(heightRise, depth);
        const mesh = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(length, slopeLen)),
          seatMat
        );
        mesh.rotation.x = -Math.PI / 2 + slopeAngle;
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = rotY;
        const dirX = Math.sin(rotY);
        const dirZ = Math.cos(rotY);
        mesh.position.set(
          xPos - dirX * zDist,
          yBase + heightRise / 2,
          zPos - dirZ * zDist
        );
        scene.add(mesh);
      };

      // North Main Stand (Multi-Tier Sloped Seating + Glowing VIP Ribbon + Modular White Roof + Steel Trusses)
      for (let t = 0; t < numTiers; t++) {
        const yB = 1.6 + t * 6.4;
        const zStart = 42.2 + t * 9.8;
        buildStandSlope(112, 9.2, 5.2, yB, zStart, 0);

        if (t < numTiers - 1) {
          const ribbon = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(114, 1.05, 0.45)),
            ribbonMat
          );
          ribbon.position.set(0, yB + 5.7, -(zStart + 4.8));
          scene.add(ribbon);
        }
      }

      const roofHeight = 2.8 + numTiers * 6.7;
      const roofDepth = 16 + numTiers * 6.5;
      const roofZCenter = -43 - roofDepth * 0.42;

      const northRoof = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(124, 0.9, roofDepth)),
        roofTopMat
      );
      northRoof.position.set(0, roofHeight, roofZCenter);
      northRoof.rotation.x = 0.08;
      scene.add(northRoof);

      const northRoofUnder = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(124, roofDepth)),
        roofUnderMat
      );
      northRoofUnder.rotation.x = Math.PI / 2 + 0.08;
      northRoofUnder.position.set(0, roofHeight - 0.48, roofZCenter);
      scene.add(northRoofUnder);

      const northEdgeGlow = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(124, 0.52, 0.7)),
        clubTrimMat
      );
      northEdgeGlow.position.set(0, roofHeight - 0.8, roofZCenter + roofDepth / 2 - 0.4);
      scene.add(northEdgeGlow);

      // Visible steel radial roof trusses on North stand
      const trussGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.85, roofDepth + 1));
      for (let tx = -54; tx <= 54; tx += 12) {
        const truss = new THREE.Mesh(trussGeo, trussMat);
        truss.position.set(tx, roofHeight + 0.55, roofZCenter);
        truss.rotation.x = 0.08;
        scene.add(truss);
      }

      // West & East End Stands
      const endTiers = Math.max(1, numTiers);
      for (const side of [-1, 1]) {
        const rotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        for (let t = 0; t < endTiers; t++) {
          const yB = 1.6 + t * 6.2;
          const dist = 58 + t * 9.5;
          buildStandSlope(78, 8.8, 5.0, yB, dist, rotY);

          if (t < endTiers - 1) {
            const rib = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(0.45, 1.0, 80)),
              clubTrimMat
            );
            rib.position.set(side * (dist + 4.6), yB + 5.5, 0);
            scene.add(rib);
          }
        }
        const eRoof = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(roofDepth * 0.88, 0.85, 86)),
          roofTopMat
        );
        eRoof.position.set(side * (59 + roofDepth * 0.36), roofHeight - 0.8, -1.5);
        eRoof.rotation.z = side * -0.08;
        scene.add(eRoof);

        const eTrim = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.6, 0.5, 86)),
          clubTrimMat
        );
        eTrim.position.set(side * (59 - roofDepth * 0.06), roofHeight - 1.4, -1.5);
        scene.add(eTrim);
      }

      // Curved Bowl Corners (NW & NE visible in TV broadcast, filling black corner gaps!)
      const cornerWallGeo = trackGeo(new THREE.CylinderGeometry(16, 22, roofHeight - 1.2, 16, 1, true, 0, Math.PI / 2));
      for (const side of [-1, 1]) {
        const corner = new THREE.Mesh(cornerWallGeo, seatMat);
        corner.position.set(side * 55, (roofHeight - 1.2) / 2, -39);
        corner.rotation.y = side === -1 ? Math.PI : Math.PI / 2;
        scene.add(corner);

        const cornerOuter = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(23, 23, roofHeight, 12, 1, true, 0, Math.PI / 2)),
          concreteMat
        );
        cornerOuter.position.set(side * 55, roofHeight / 2, -39);
        cornerOuter.rotation.y = side === -1 ? Math.PI : Math.PI / 2;
        scene.add(cornerOuter);
      }

      // 4 Tall Lattice Floodlight Towers + Glowing LED Banks + Soft Volumetric Light Cones
      const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.55, 1.35, 36, 8));
      const lampHousingGeo = trackGeo(new THREE.BoxGeometry(7.6, 3.8, 1.4));
      const lampBulbGeo = trackGeo(new THREE.PlaneGeometry(6.9, 3.1));
      const beamConeGeo = trackGeo(new THREE.ConeGeometry(16, 58, 16, 1, true));
      const pylonMat = trackMat(new THREE.MeshLambertMaterial({ color: '#64748b' }));
      const housingMat = trackMat(new THREE.MeshLambertMaterial({ color: '#0f172a' }));
      const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fefce8' }));
      const beamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fef9c3',
          transparent: true,
          opacity: isLightTheme ? 0.0 : 0.045,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide
        })
      );

      for (const [tx, tz] of [
        [-64, -48],
        [64, -48],
        [-66, 42],
        [66, 42]
      ] as const) {
        const pylon = new THREE.Mesh(pylonGeo, pylonMat);
        pylon.position.set(tx, 18, tz);
        scene.add(pylon);

        const head = new THREE.Group();
        head.position.set(tx, 36, tz);
        head.lookAt(0, 0, 0);
        head.add(new THREE.Mesh(lampHousingGeo, housingMat));
        const bulbs = new THREE.Mesh(lampBulbGeo, bulbMat);
        bulbs.position.z = 0.74;
        head.add(bulbs);
        scene.add(head);

        if (!isLightTheme && tz < 0) {
          const beam = new THREE.Mesh(beamConeGeo, beamMat);
          beam.position.set(tx * 0.62, 16, tz * 0.56);
          beam.rotation.z = tx < 0 ? -0.58 : 0.58;
          beam.rotation.x = 0.42;
          scene.add(beam);
        }
      }

      // Batched InstancedMesh Spectators (~720 fans seated cleanly across all stepped tiers)
      const spectatorGeo = trackGeo(new THREE.BoxGeometry(0.92, 1.32, 0.72));
      const crowdGroup = new THREE.Group();
      scene.add(crowdGroup);

      const fanBuckets: { coords: [number, number, number][]; color: string }[] = [
        { coords: [], color: homeClub.primaryColor },
        { coords: [], color: awayClub.primaryColor },
        { coords: [], color: '#e2e8f0' }
      ];

      // North Main Stand crowd
      for (let t = 0; t < numTiers; t++) {
        const yB = 2.6 + t * 6.4;
        const zBase = 39.2 + t * 9.8;
        for (let row = 0; row < 4; row++) {
          for (let col = -53; col <= 53; col += 2.35) {
            if ((t + row + Math.round(col)) % 9 === 0) continue;
            const bIdx = Math.abs(Math.round(col + row * 2)) % 5 === 0 ? 2 : 0;
            fanBuckets[bIdx].coords.push([col, yB + row * 1.15, -(zBase + row * 2.0)]);
          }
        }
      }
      // West & East End Stands crowd
      for (const side of [-1, 1]) {
        for (let t = 0; t < endTiers; t++) {
          const yB = 2.6 + t * 6.2;
          const distBase = 55.2 + t * 9.5;
          for (let row = 0; row < 3; row++) {
            for (let col = -34; col <= 34; col += 2.6) {
              if ((t + row + Math.round(col)) % 11 === 0) continue;
              const bIdx =
                side === 1 && t === 0 && Math.abs(Math.round(col)) % 2 === 0
                  ? 1
                  : Math.abs(row + Math.round(col)) % 4 === 0
                    ? 2
                    : 0;
              fanBuckets[bIdx].coords.push([side * (distBase + row * 2.0), yB + row * 1.15, col]);
            }
          }
        }
      }

      const fanDummy = new THREE.Object3D();
      fanBuckets.forEach((bucket) => {
        if (bucket.coords.length === 0) return;
        const mat = trackMat(new THREE.MeshLambertMaterial({ color: bucket.color }));
        const mesh = new THREE.InstancedMesh(spectatorGeo, mat, bucket.coords.length);
        bucket.coords.forEach(([fx, fy, fz], idx) => {
          fanDummy.position.set(fx, fy, fz);
          fanDummy.updateMatrix();
          mesh.setMatrixAt(idx, fanDummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        crowdGroup.add(mesh);
      });

      // Shared Geometry Pool for Articulated 3D Human Footballers
      const shadowGeo = trackGeo(new THREE.CircleGeometry(0.92, 12));
      const shortsGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.38, 0.44));
      const torsoGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.78, 0.46));
      const shoulderStripeGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.16, 0.48));
      const legGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.24));
      const bootGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.2, 0.42));
      const sleeveGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.34, 0.22));
      const forearmGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.36, 0.18));
      const headGeo = trackGeo(new THREE.SphereGeometry(0.32, 10, 10));
      const hairGeo = trackGeo(
        new THREE.SphereGeometry(0.33, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
      );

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
        new THREE.MeshBasicMaterial({
          color: '#000000',
          transparent: true,
          opacity: 0.4
        })
      );

      const createHumanFootballerRig = (
        isHome: boolean,
        isGK: boolean,
        variantIdx: number
      ): HumanPlayerRig => {
        const grp = new THREE.Group();
        const placeholder = new THREE.Group();
        placeholder.scale.setScalar(1.16);
        grp.add(placeholder);
        const jerseyMat = isGK
          ? isHome
            ? gkHomeMat
            : gkAwayMat
          : isHome
            ? homeJerseyMat
            : awayJerseyMat;
        const shortsMat = isHome ? homeShortsMat : awayShortsMat;
        const skinMat = skinPalettes[variantIdx % skinPalettes.length];
        const hairMat = hairPalettes[(variantIdx * 2) % hairPalettes.length];

        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.06;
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
          const forearm = new THREE.Mesh(
            forearmGeo,
            isGK ? (isHome ? gkHomeMat : gkAwayMat) : skinMat
          );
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

      // Asynchronously upgrade all 22 players to MIT-licensed rigged skeletal GLB (Xbot) with idle/walk/run animations
      const homeBodyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: homeClub.primaryColor, roughness: 0.45, metalness: 0.15 })
      );
      const awayBodyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: awayClub.primaryColor, roughness: 0.45, metalness: 0.15 })
      );
      const homeTrimMat = trackMat(
        new THREE.MeshStandardMaterial({ color: homeClub.secondaryColor || '#f8fafc', roughness: 0.5, metalness: 0.2 })
      );
      const awayTrimMat = trackMat(
        new THREE.MeshStandardMaterial({ color: awayClub.secondaryColor || '#0f172a', roughness: 0.5, metalness: 0.2 })
      );
      const gkHomeBodyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42, metalness: 0.18 })
      );
      const gkAwayBodyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.42, metalness: 0.18 })
      );

      const gltfLoader = new GLTFLoader();
      gltfLoader.load(
        '/models/player_rig.glb',
        (gltf) => {
          if (disposed) return;
          const idleClip = gltf.animations.find((c) => c.name.toLowerCase() === 'idle');
          const walkClip = gltf.animations.find((c) => c.name.toLowerCase() === 'walk');
          const runClip = gltf.animations.find((c) => c.name.toLowerCase() === 'run');

          const attachRigModel = (rigs: HumanPlayerRig[], isHome: boolean) => {
            rigs.forEach((rig, idx) => {
              const isGK = idx === 0;
              const clone = SkeletonUtils.clone(gltf.scene);
              clone.scale.setScalar(1.62);
              const primaryMat = isGK
                ? isHome
                  ? gkHomeBodyMat
                  : gkAwayBodyMat
                : isHome
                  ? homeBodyMat
                  : awayBodyMat;
              const trimMat = isHome ? homeTrimMat : awayTrimMat;
              clone.traverse((child) => {
                if ((child as THREE.Mesh).isMesh) {
                  const m = child as THREE.Mesh;
                  const origName = Array.isArray(m.material)
                    ? ''
                    : (m.material as THREE.Material)?.name ?? '';
                  m.material = origName.includes('Joints') ? trimMat : primaryMat;
                  m.frustumCulled = false;
                }
              });
              rig.group.add(clone);
              rig.placeholder.visible = false;

              const mixer = new THREE.AnimationMixer(clone);
              glbMixers.push(mixer);
              const idleAction = idleClip ? mixer.clipAction(idleClip) : undefined;
              const walkAction = walkClip ? mixer.clipAction(walkClip) : undefined;
              const runAction = runClip ? mixer.clipAction(runClip) : undefined;
              if (idleAction) {
                idleAction.play();
                mixer.update(Math.random() * 1.2); // de-sync player animations naturally
              }
              rig.mixer = mixer;
              rig.actions = { idle: idleAction, walk: walkAction, run: runAction };
              rig.activeClip = 'idle';
              rig.glbReady = true;
            });
          };

          attachRigModel(homeRigs, true);
          attachRigModel(awayRigs, false);
        },
        undefined,
        () => {
          // Graceful fallback: keep procedural HumanPlayerRig visible if offline/missing
        }
      );

      // Subtle glowing pass/shot arc trail line
      const trailPoints = Array.from({ length: 12 }, () => new THREE.Vector3(0, 0.2, 0));
      const trailGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(trailPoints));
      const trailMat = trackMat(
        new THREE.LineBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.65
        })
      );
      const passTrail = new THREE.Line(trailGeo, trailMat);
      passTrail.visible = false;
      scene.add(passTrail);

      // Carrier Gold Halo Ring
      const halo = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(1.05, 1.48, 24)),
        trackMat(new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide }))
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.08;
      scene.add(halo);

      // 3D Ball & Shadow
      const ball = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.54, 14, 14)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }))
      );
      scene.add(ball);
      const ballShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.62, 12)), shadowMat);
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.y = 0.06;
      scene.add(ballShadow);

      // Shared Goal Fireworks Spark Pool
      const sparkGeo = trackGeo(new THREE.SphereGeometry(0.32, 6, 6));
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
      let frameTick = 0;
      let lastRenderMs = -100;
      const targetCam = new THREE.Vector3();

      const animateRigs = (
        rigs: HumanPlayerRig[],
        list: LiveMatchState['homePlayers'],
        bx: number,
        bz: number
      ): [number, number] | null => {
        let foundCarrier: [number, number] | null = null;
        rigs.forEach((rig, idx) => {
          const mp = list[idx];
          if (!mp) {
            rig.group.visible = false;
            return;
          }
          rig.group.visible = true;
          const wx = mp.x - 50;
          const wz = mp.y - 34;
          rig.group.position.x += (wx - rig.group.position.x) * 0.36;
          rig.group.position.z += (wz - rig.group.position.z) * 0.36;
          rig.group.position.y = mp.z;

          const vx = rig.group.position.x - rig.prevX;
          const vz = rig.group.position.z - rig.prevZ;
          const moveSpeed = Math.hypot(vx, vz);
          rig.prevX = rig.group.position.x;
          rig.prevZ = rig.group.position.z;

          if (moveSpeed > 0.03) {
            rig.group.rotation.y = Math.atan2(vx, vz);
          } else {
            rig.group.rotation.y = Math.atan2(
              bx - rig.group.position.x,
              bz - rig.group.position.z
            );
          }

          if (rig.glbReady && rig.mixer && rig.actions) {
            const desiredClip: 'idle' | 'walk' | 'run' =
              moveSpeed > 0.24 ? 'run' : moveSpeed > 0.04 ? 'walk' : 'idle';
            if (rig.activeClip !== desiredClip) {
              const prevAction = rig.activeClip ? rig.actions[rig.activeClip] : undefined;
              const nextAction = rig.actions[desiredClip];
              if (nextAction) {
                nextAction.reset().fadeIn(0.18).play();
                if (prevAction && prevAction !== nextAction) {
                  prevAction.fadeOut(0.18);
                }
                rig.activeClip = desiredClip;
              }
            }
            const curAction = rig.actions[rig.activeClip ?? 'idle'];
            if (curAction && rig.activeClip === 'run') {
              curAction.timeScale = clampVal(moveSpeed * 2.2, 0.85, 1.55);
            } else if (curAction) {
              curAction.timeScale = 1.0;
            }
            rig.mixer.update(0.036);
          } else {
            const strideSpeed = moveSpeed > 0.025 ? clampVal(moveSpeed * 5.2, 0.16, 0.44) : 0.04;
            rig.stridePhase += strideSpeed;
            const swingAmp = moveSpeed > 0.025 ? 0.68 : 0.06;
            rig.leftLeg.rotation.x = Math.sin(rig.stridePhase) * swingAmp;
            rig.rightLeg.rotation.x = -Math.sin(rig.stridePhase) * swingAmp;
            rig.leftArm.rotation.x = -Math.sin(rig.stridePhase) * swingAmp * 0.75;
            rig.rightArm.rotation.x = Math.sin(rig.stridePhase) * swingAmp * 0.75;
          }

          if (mp.playerId === matchRef.current.ballCarrierId) {
            foundCarrier = [rig.group.position.x, rig.group.position.z];
          }
        });
        return foundCarrier;
      };

      const animate = (now: number) => {
        if (disposed) return;
        animId = requestAnimationFrame(animate);

        if (now - lastRenderMs < 32) return;
        lastRenderMs = now;
        frameTick += 1;

        // Smoothly scroll perimeter LED & VIP ribbon signage
        ledTex.offset.x = (ledTex.offset.x + 0.0028) % 1;
        ribbonTex.offset.x = (ribbonTex.offset.x + 0.0012) % 1;

        const cur = matchRef.current;

        if (cur.lastEventFlash && cur.lastEventFlash.timestamp !== lastFlashTsRef.current) {
          lastFlashTsRef.current = cur.lastEventFlash.timestamp;
          if (cur.lastEventFlash.type === 'goal') {
            shake = 1.25;
            crowdExcitement = 95;
            const gx = cur.lastEventFlash.clubId === cur.homeClubId ? 48 : -48;
            spawnGoalFireworks(gx);
          } else if (cur.lastEventFlash.type === 'save' || cur.lastEventFlash.type === 'woodwork') {
            crowdExcitement = Math.max(crowdExcitement, 45);
          }
        }

        const bx = cur.ballX - 50;
        const bz = cur.ballY - 34;

        const activeHome = cur.homePlayers.filter((p) => !p.subbedOut && !p.redCard);
        const activeAway = cur.awayPlayers.filter((p) => !p.subbedOut && !p.redCard);

        const cHomePos = animateRigs(homeRigs, activeHome, bx, bz);
        const cAwayPos = animateRigs(awayRigs, activeAway, bx, bz);
        const carrierPos = cHomePos ?? cAwayPos;

        if (carrierPos) {
          halo.visible = true;
          halo.position.x = carrierPos[0];
          halo.position.z = carrierPos[1];
        } else {
          halo.visible = false;
        }

        ball.position.x += (bx - ball.position.x) * 0.45;
        ball.position.z += (bz - ball.position.z) * 0.45;
        ball.position.y = 0.54 + cur.ballZ * 1.45;
        ball.rotation.z -= (bx - ball.position.x) * 0.4;
        ball.rotation.x += (bz - ball.position.z) * 0.4;
        ballShadow.position.x = ball.position.x;
        ballShadow.position.z = ball.position.z;

        // Render parabolic pass/shot arc trail when ball is travelling toward a distinct target
        const tx = cur.ballTargetX - 50;
        const tz = cur.ballTargetY - 34;
        const trailDist = Math.hypot(tx - ball.position.x, tz - ball.position.z);
        if (trailDist > 4) {
          passTrail.visible = true;
          const posAttr = trailGeo.getAttribute('position') as THREE.BufferAttribute;
          const arcH = Math.min(4.2, trailDist * 0.14 + cur.ballZ * 0.6);
          for (let i = 0; i < 12; i++) {
            const t = i / 11;
            posAttr.setXYZ(
              i,
              ball.position.x + (tx - ball.position.x) * t,
              ball.position.y * (1 - t) + 0.35 * t + Math.sin(t * Math.PI) * arcH,
              ball.position.z + (tz - ball.position.z) * t
            );
          }
          posAttr.needsUpdate = true;
        } else {
          passTrail.visible = false;
        }

        // O(1) GPU Crowd Celebration Stand Bounce
        if (crowdExcitement > 0) {
          crowdExcitement -= 1;
          crowdGroup.position.y = Math.abs(Math.sin(frameTick * 0.35)) * 0.52;
        } else {
          crowdGroup.position.y = Math.abs(Math.sin(frameTick * 0.08)) * 0.07;
        }

        // Fireworks VFX
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.mesh.position.x += pt.vx;
          pt.mesh.position.y += pt.vy;
          pt.mesh.position.z += pt.vz;
          pt.vy -= 0.02;
          pt.life -= 1;
          if (pt.life <= 0) {
            scene.remove(pt.mesh);
            particles.splice(i, 1);
          }
        }

        // Dynamic Broadcast TV Camera (subtle push-in near penalty boxes!)
        const boxDepthFactor = Math.min(1, Math.max(0, (Math.abs(ball.position.x) - 24) / 22));
        targetCam.set(
          ball.position.x * 0.48,
          31 - boxDepthFactor * 4.5,
          47 - boxDepthFactor * 6.5
        );
        camera.position.lerp(targetCam, 0.12);
        if (shake > 0.05) {
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
          shake *= 0.88;
        }
        camera.lookAt(ball.position.x * 0.64, 1.8, ball.position.z * 0.25 - 2.0);

        renderer?.render(scene, camera);
      };

      animate(performance.now());
    } catch {
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      if (animId) cancelAnimationFrame(animId);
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
    return <Pitch2D match={match} homeClub={homeClub} awayClub={awayClub} />;
  }

  return (
    <div className="fm-preserve-dark relative rounded-xl overflow-hidden border border-emerald-500/35 bg-[#081224] shadow-2xl">
      <div ref={mountRef} className="w-full h-[320px] sm:h-[350px]" />

      {/* Locked Broadcast TV Bug */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-white/15 text-[10px] font-bold text-emerald-300">
        <Radio className="w-3 h-3 text-rose-500 animate-pulse" />
        <span>主转播机位 · {match.matchTone?.label ?? 'LIVE'}</span>
      </div>

      {/* Goal Celebration Overlay Flash */}
      {match.lastEventFlash &&
        match.lastEventFlash.type === 'goal' &&
        Date.now() - match.lastEventFlash.timestamp < 3000 && (
          <div className="absolute inset-x-0 bottom-9 flex justify-center pointer-events-none animate-bounce">
            <div className="px-6 py-2 rounded-2xl bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-500 text-slate-950 font-black text-base shadow-2xl border-2 border-white">
              ⚽ GOAL!! 破门得分！
            </div>
          </div>
        )}

      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/90 text-[11px] border-t border-white/10">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
          />
          <span className="font-semibold text-slate-200">{homeClub.shortName} (主)</span>
        </div>
        <span className="text-emerald-400 font-semibold">{match.stadiumName} · 3D转播</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{awayClub.shortName} (客)</span>
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: awayClub.primaryColor, borderColor: awayClub.secondaryColor }}
          />
        </div>
      </div>
    </div>
  );
};

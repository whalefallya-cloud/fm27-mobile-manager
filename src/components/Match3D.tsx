import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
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
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  prevX: number;
  prevZ: number;
  stridePhase: number;
}

const clampVal = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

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
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    try {
      const width = container.clientWidth || 540;
      const height = 290;

      const scene = new THREE.Scene();
      const isLightTheme =
        typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
      scene.background = new THREE.Color(isLightTheme ? '#bae6fd' : '#07101f');

      // Fixed TV Broadcast Perspective Camera (angled wide across midfield & penalty boxes)
      const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 320);
      camera.position.set(0, 34, 49);

      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default'
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        if (!disposed) setWebglFailed(true);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

      // Clean Stadium Lighting (1 Hemisphere + 1 Key Directional for crisp colors & low GPU overhead)
      scene.add(new THREE.HemisphereLight('#e0f2fe', '#0f3d23', 1.05));
      const sun = new THREE.DirectionalLight('#ffffff', 1.25);
      sun.position.set(22, 56, 36);
      scene.add(sun);

      // Grass Apron & Alternating Turf Stripes (shared stripe geometries)
      const apron = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(118, 0.5, 86)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#0f3d23' }))
      );
      apron.position.y = -0.26;
      scene.add(apron);

      const stripeGeo = trackGeo(new THREE.PlaneGeometry(8.34, 68));
      const stripeMatA = trackMat(new THREE.MeshLambertMaterial({ color: '#167a3b' }));
      const stripeMatB = trackMat(new THREE.MeshLambertMaterial({ color: '#146632' }));
      for (let i = 0; i < 12; i++) {
        const stripe = new THREE.Mesh(stripeGeo, i % 2 === 0 ? stripeMatA : stripeMatB);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(-45.83 + i * 8.34, 0.02, 0);
        scene.add(stripe);
      }

      // Crisp White Pitch Markings
      const lineMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
      const mkLine = (w: number, d: number, x: number, z: number) => {
        const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), lineMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.04, z);
        scene.add(m);
      };
      mkLine(100, 0.42, 0, -34);
      mkLine(100, 0.42, 0, 34);
      mkLine(0.42, 68, -50, 0);
      mkLine(0.42, 68, 50, 0);
      mkLine(0.42, 68, 0, 0);
      mkLine(16.5, 0.36, -41.75, -20.1);
      mkLine(16.5, 0.36, -41.75, 20.1);
      mkLine(0.36, 40.2, -33.5, 0);
      mkLine(16.5, 0.36, 41.75, -20.1);
      mkLine(16.5, 0.36, 41.75, 20.1);
      mkLine(0.36, 40.2, 33.5, 0);
      mkLine(5.5, 0.32, -47.25, -9.16);
      mkLine(5.5, 0.32, -47.25, 9.16);
      mkLine(0.32, 18.32, -44.5, 0);
      mkLine(5.5, 0.32, 47.25, -9.16);
      mkLine(5.5, 0.32, 47.25, 9.16);
      mkLine(0.32, 18.32, 44.5, 0);

      const ring = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(8.9, 9.3, 32)),
        lineMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      scene.add(ring);

      // 3D Goals with Shared Geometries
      const postMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
      const netMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#e2e8f0',
          wireframe: true,
          transparent: true,
          opacity: 0.4
        })
      );
      const crossbarGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 7.6, 8));
      const postGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 2.55, 8));
      const netGeo = trackGeo(new THREE.BoxGeometry(2.3, 2.55, 7.5));
      for (const side of [-1, 1]) {
        const gx = side * 50.15;
        const crossbar = new THREE.Mesh(crossbarGeo, postMat);
        crossbar.position.set(gx, 2.55, 0);
        crossbar.rotation.x = Math.PI / 2;
        scene.add(crossbar);

        for (const zPost of [-3.8, 3.8]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(gx, 1.28, zPost);
          scene.add(post);
        }
        const net = new THREE.Mesh(netGeo, netMat);
        net.position.set(gx + side * 1.15, 1.28, 0);
        scene.add(net);
      }

      // LED Perimeter Boards
      const ledHomeMat = trackMat(new THREE.MeshBasicMaterial({ color: homeClub.primaryColor }));
      const ledAccentMat = trackMat(new THREE.MeshBasicMaterial({ color: '#10b981' }));
      const ledN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(104, 1.35, 0.45)), ledHomeMat);
      ledN.position.set(0, 0.68, -37.2);
      scene.add(ledN);
      const sideLedGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.35, 72));
      const ledW = new THREE.Mesh(sideLedGeo, ledAccentMat);
      ledW.position.set(-54.2, 0.68, 0);
      scene.add(ledW);
      const ledE = new THREE.Mesh(sideLedGeo, ledAccentMat);
      ledE.position.set(54.2, 0.68, 0);
      scene.add(ledE);

      // Multi-Tiered 3D Stadium Grandstands + Roof + 4 Floodlight Towers
      const concreteMat = trackMat(new THREE.MeshLambertMaterial({ color: '#1e293b' }));
      const upperMat = trackMat(new THREE.MeshLambertMaterial({ color: '#0f172a' }));
      const roofMat = trackMat(new THREE.MeshLambertMaterial({ color: homeClub.primaryColor }));

      const northTierGeo = trackGeo(new THREE.BoxGeometry(124, 3.6, 8));
      for (let tier = 0; tier < 3; tier++) {
        const tMesh = new THREE.Mesh(northTierGeo, concreteMat);
        tMesh.position.set(0, 2.0 + tier * 3.4, -44 - tier * 5.2);
        scene.add(tMesh);
      }
      const northRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(128, 1.1, 22)), upperMat);
      northRoof.position.set(0, 18.5, -51);
      scene.add(northRoof);
      const northTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(128, 0.8, 1.2)), roofMat);
      northTrim.position.set(0, 18.2, -40.2);
      scene.add(northTrim);

      const sideTierGeo = trackGeo(new THREE.BoxGeometry(8, 3.6, 82));
      const sideRoofGeo = trackGeo(new THREE.BoxGeometry(18, 1.0, 86));
      for (const side of [-1, 1]) {
        for (let tier = 0; tier < 2; tier++) {
          const endMesh = new THREE.Mesh(sideTierGeo, concreteMat);
          endMesh.position.set(side * (60 + tier * 5.2), 2.0 + tier * 3.4, 0);
          scene.add(endMesh);
        }
        const endRoof = new THREE.Mesh(sideRoofGeo, upperMat);
        endRoof.position.set(side * 64, 15.5, 0);
        scene.add(endRoof);
      }

      const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.6, 1.1, 28, 6));
      const lampGeo = trackGeo(new THREE.BoxGeometry(5, 2.4, 1.2));
      const pylonMat = trackMat(new THREE.MeshLambertMaterial({ color: '#475569' }));
      const lampMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
      for (const [tx, tz] of [
        [-64, -46],
        [64, -46],
        [-64, 44],
        [64, 44]
      ] as const) {
        const pylon = new THREE.Mesh(pylonGeo, pylonMat);
        pylon.position.set(tx, 14, tz);
        scene.add(pylon);
        const lampHead = new THREE.Mesh(lampGeo, lampMat);
        lampHead.position.set(tx, 27.5, tz);
        lampHead.lookAt(0, 0, 0);
        scene.add(lampHead);
      }

      // 3 Static Batched InstancedMesh Stadium Crowd Groups (~480 fans total, O(1) GPU goal wave!)
      // Zero per-frame buffer uploads & zero setColorAt shaders -> butter-smooth even on SwiftShader / mobile!
      const spectatorGeo = trackGeo(new THREE.BoxGeometry(0.95, 1.35, 0.72));
      const crowdGroup = new THREE.Group();
      scene.add(crowdGroup);

      const fanBuckets: { coords: [number, number, number][]; color: string }[] = [
        { coords: [], color: homeClub.primaryColor },
        { coords: [], color: awayClub.primaryColor },
        { coords: [], color: '#cbd5e1' }
      ];

      // North Main Stand (~280 fans visible directly in Broadcast shot)
      for (let row = 0; row < 6; row++) {
        for (let col = -56; col <= 56; col += 2.35) {
          if ((row + Math.round(col)) % 9 === 0) continue;
          const bucketIdx = Math.abs(Math.round(col + row)) % 5 === 0 ? 2 : 0;
          fanBuckets[bucketIdx].coords.push([col, 4.1 + row * 1.5, -41.5 - row * 2.1]);
        }
      }
      // West & East Goal-End Stands (~200 fans)
      for (const side of [-1, 1]) {
        for (let row = 0; row < 4; row++) {
          for (let col = -34; col <= 34; col += 2.65) {
            if ((row + Math.round(col)) % 11 === 0) continue;
            const bucketIdx =
              side === 1 && Math.abs(Math.round(col)) % 2 === 0
                ? 1
                : Math.abs(row + Math.round(col)) % 4 === 0
                  ? 2
                  : 0;
            fanBuckets[bucketIdx].coords.push([side * (57.8 + row * 2.1), 4.1 + row * 1.5, col]);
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

      // Shared Geometry Pool for Articulated 3D Human Footballers (9 shared geometries across all 22 players)
      const shadowGeo = trackGeo(new THREE.CircleGeometry(0.86, 10));
      const shortsGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.38, 0.44));
      const torsoGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.78, 0.46));
      const shoulderStripeGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.16, 0.48));
      const legGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.24));
      const bootGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.2, 0.42));
      const sleeveGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.34, 0.22));
      const forearmGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.36, 0.18));
      const headGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 8));
      const hairGeo = trackGeo(
        new THREE.SphereGeometry(0.33, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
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
          opacity: 0.34
        })
      );

      const createHumanFootballerRig = (
        isHome: boolean,
        isGK: boolean,
        variantIdx: number
      ): HumanPlayerRig => {
        const grp = new THREE.Group();
        grp.scale.setScalar(1.16);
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
        shadow.position.y = 0.05;
        grp.add(shadow);

        const shorts = new THREE.Mesh(shortsGeo, shortsMat);
        shorts.position.y = 1.05;
        grp.add(shorts);

        const torso = new THREE.Mesh(torsoGeo, jerseyMat);
        torso.position.y = 1.62;
        grp.add(torso);

        const collarBand = new THREE.Mesh(shoulderStripeGeo, shortsMat);
        collarBand.position.y = 1.94;
        grp.add(collarBand);

        const buildLeg = (xOff: number) => {
          const pivot = new THREE.Group();
          pivot.position.set(xOff, 0.96, 0);
          const leg = new THREE.Mesh(legGeo, jerseyMat);
          leg.position.y = -0.36;
          pivot.add(leg);
          const boot = new THREE.Mesh(bootGeo, bootMat);
          boot.position.set(0, -0.82, 0.08);
          pivot.add(boot);
          grp.add(pivot);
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
          grp.add(pivot);
          return pivot;
        };
        const leftArm = buildArm(-0.54);
        const rightArm = buildArm(0.54);

        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 2.34;
        grp.add(head);

        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = 2.38;
        grp.add(hair);

        scene.add(grp);
        return {
          group: grp,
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

      // Carrier Gold Halo Ring
      const halo = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(1.0, 1.38, 20)),
        trackMat(new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide }))
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.07;
      scene.add(halo);

      // 3D Ball & Shadow
      const ball = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.54, 12, 12)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#ffffff' }))
      );
      scene.add(ball);
      const ballShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.58, 10)), shadowMat);
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.y = 0.05;
      scene.add(ballShadow);

      // Shared Goal Fireworks Spark Pool
      const sparkGeo = trackGeo(new THREE.SphereGeometry(0.32, 6, 6));
      const sparkMats = ['#fde047', '#10b981', homeClub.primaryColor, awayClub.primaryColor, '#ffffff'].map(
        (c) => trackMat(new THREE.MeshBasicMaterial({ color: c }))
      );
      const particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
      const spawnGoalFireworks = (goalX: number) => {
        for (let i = 0; i < 32; i++) {
          const m = new THREE.Mesh(sparkGeo, sparkMats[i % sparkMats.length]);
          m.position.set(goalX, 2.8, (Math.random() - 0.5) * 10);
          scene.add(m);
          particles.push({
            mesh: m,
            vx: (Math.random() - 0.5) * 0.72,
            vy: Math.random() * 0.65 + 0.35,
            vz: (Math.random() - 0.5) * 0.72,
            life: 55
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

          const strideSpeed = moveSpeed > 0.025 ? clampVal(moveSpeed * 5.2, 0.16, 0.44) : 0.04;
          rig.stridePhase += strideSpeed;
          const swingAmp = moveSpeed > 0.025 ? 0.68 : 0.06;
          rig.leftLeg.rotation.x = Math.sin(rig.stridePhase) * swingAmp;
          rig.rightLeg.rotation.x = -Math.sin(rig.stridePhase) * swingAmp;
          rig.leftArm.rotation.x = -Math.sin(rig.stridePhase) * swingAmp * 0.75;
          rig.rightArm.rotation.x = Math.sin(rig.stridePhase) * swingAmp * 0.75;

          if (mp.playerId === matchRef.current.ballCarrierId) {
            foundCarrier = [rig.group.position.x, rig.group.position.z];
          }
        });
        return foundCarrier;
      };

      const animate = (now: number) => {
        if (disposed) return;
        animId = requestAnimationFrame(animate);

        // Cap software WebGL / mobile GPU frame rate around ~30fps for zero main-thread starvation
        if (now - lastRenderMs < 32) return;
        lastRenderMs = now;
        frameTick += 1;

        const cur = matchRef.current;

        if (cur.lastEventFlash && cur.lastEventFlash.timestamp !== lastFlashTsRef.current) {
          lastFlashTsRef.current = cur.lastEventFlash.timestamp;
          if (cur.lastEventFlash.type === 'goal') {
            shake = 1.2;
            crowdExcitement = 90;
            const gx = cur.lastEventFlash.clubId === cur.homeClubId ? 48 : -48;
            spawnGoalFireworks(gx);
          } else if (cur.lastEventFlash.type === 'save' || cur.lastEventFlash.type === 'woodwork') {
            crowdExcitement = Math.max(crowdExcitement, 40);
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
        ballShadow.position.x = ball.position.x;
        ballShadow.position.z = ball.position.z;

        // O(1) GPU Crowd Celebration Stand Bounce (zero per-frame matrix uploads!)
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

        // Locked Broadcast TV Camera smoothly panning along the touchline
        targetCam.set(ball.position.x * 0.44, 34, 49);
        camera.position.lerp(targetCam, 0.12);
        if (shake > 0.05) {
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
          shake *= 0.88;
        }
        camera.lookAt(ball.position.x * 0.62, 1.5, ball.position.z * 0.25);

        renderer?.render(scene, camera);
      };

      // Render first frame immediately so modal paints crisp pitch & players without delay
      animate(performance.now());
    } catch {
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      if (animId) cancelAnimationFrame(animId);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      if (renderer) renderer.dispose();
    };
  }, [homeClub.primaryColor, homeClub.secondaryColor, awayClub.primaryColor, awayClub.secondaryColor, homeClub.id]);

  if (webglFailed) {
    return <Pitch2D match={match} homeClub={homeClub} awayClub={awayClub} />;
  }

  return (
    <div className="fm-preserve-dark relative rounded-xl overflow-hidden border border-emerald-500/35 bg-[#07101f] shadow-2xl">
      <div ref={mountRef} className="w-full h-[290px]" />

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

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Building2, Users } from 'lucide-react';
import type { Club } from '../types/game';
import { assetUrl } from '../utils/assetUrl';
import { tL, useLang } from '../i18n';
import { displayCity, displayStadium } from '../i18n/gameLabels';

interface Stadium3DProps {
  club: Club;
}

export const Stadium3D: React.FC<Stadium3DProps> = ({ club }) => {
  const lang = useLang();
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let animId = 0;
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
      const width = container.clientWidth || 480;
      const height = 240;

      const isLight =
        typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
      const skyHex = isLight ? '#bae6fd' : '#09111f';

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(skyHex);
      scene.fog = new THREE.Fog(skyHex, 45, 110);

      const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
      camera.position.set(0, 26, 36);
      camera.lookAt(0, 0, 0);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Lighting
      scene.add(new THREE.AmbientLight('#94a3b8', 0.9));
      const dirLight = new THREE.DirectionalLight('#ffffff', 1.4);
      dirLight.position.set(20, 35, 25);
      scene.add(dirLight);

      const clubColor = new THREE.Color(club.primaryColor);
      const secColor = new THREE.Color(club.secondaryColor);

      // Pitch Turf
      const turf = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(28, 0.4, 18)),
        trackMat(new THREE.MeshLambertMaterial({ color: '#15803d' }))
      );
      scene.add(turf);

      // Alternating grass stripes
      const stripeGeo = trackGeo(new THREE.PlaneGeometry(1.9, 17.6));
      const stripeMat = trackMat(new THREE.MeshLambertMaterial({ color: '#166534' }));
      for (let i = -6; i <= 6; i += 2) {
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(i * 1.95, 0.21, 0);
        scene.add(stripe);
      }

      // Pitch Lines & Goals
      const lineMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      const borderTop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(26, 0.15)), lineMat);
      borderTop.rotation.x = -Math.PI / 2;
      borderTop.position.set(0, 0.22, -8.2);
      scene.add(borderTop);

      const borderBot = borderTop.clone();
      borderBot.position.z = 8.2;
      scene.add(borderBot);

      const midLine = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.15, 16.4)), lineMat);
      midLine.rotation.x = -Math.PI / 2;
      midLine.position.set(0, 0.22, 0);
      scene.add(midLine);

      // Stadium Stands scaled by stadiumLevel (1..5)
      const lvl = club.facilities.stadiumLevel;
      const tiers = Math.min(3, Math.ceil(lvl / 2) + (lvl >= 4 ? 1 : 0));

      for (let t = 0; t < tiers; t++) {
        const yOff = 1.4 + t * 1.9;
        const distOff = t * 2.4;

        // North & South Main Stands
        const standGeo = trackGeo(new THREE.BoxGeometry(30 + distOff * 1.5, 1.8, 3.2));
        const standMat = trackMat(
          new THREE.MeshLambertMaterial({
            color: t % 2 === 0 ? clubColor : '#1e293b'
          })
        );

        const north = new THREE.Mesh(standGeo, standMat);
        north.position.set(0, yOff, -11.5 - distOff);
        scene.add(north);

        const south = new THREE.Mesh(standGeo, standMat);
        south.position.set(0, yOff, 11.5 + distOff);
        scene.add(south);

        // East & West End Stands
        const endGeo = trackGeo(new THREE.BoxGeometry(3.2, 1.8, 20 + distOff * 1.6));
        const east = new THREE.Mesh(endGeo, standMat);
        east.position.set(16.5 + distOff, yOff, 0);
        scene.add(east);

        const west = new THREE.Mesh(endGeo, standMat);
        west.position.set(-16.5 - distOff, yOff, 0);
        scene.add(west);
      }

      // Roof canopy if stadiumLevel >= 3
      if (lvl >= 3) {
        const roofMat = trackMat(
          new THREE.MeshLambertMaterial({ color: '#334155', transparent: true, opacity: 0.88 })
        );
        const roofY = 1.8 + tiers * 1.95;
        const rNorth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(35, 0.35, 5.2)), roofMat);
        rNorth.position.set(0, roofY, -12.8);
        scene.add(rNorth);

        const rSouth = rNorth.clone();
        rSouth.position.z = 12.8;
        scene.add(rSouth);
      }

      // 4 Floodlight Towers
      const towerMat = trackMat(new THREE.MeshLambertMaterial({ color: '#475569' }));
      const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a' }));
      const poleGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.4, 12, 8));
      const headGeo = trackGeo(new THREE.BoxGeometry(1.8, 0.9, 0.6));
      const corners: [number, number][] = [
        [-19, -13],
        [19, -13],
        [-19, 13],
        [19, 13]
      ];
      for (const [cx, cz] of corners) {
        const pole = new THREE.Mesh(poleGeo, towerMat);
        pole.position.set(cx, 6, cz);
        scene.add(pole);

        const head = new THREE.Mesh(headGeo, bulbMat);
        head.position.set(cx, 12.2, cz);
        head.lookAt(0, 0, 0);
        scene.add(head);
      }

      // Perimeter LED boards in club secondary color
      const ledMat = trackMat(new THREE.MeshBasicMaterial({ color: secColor }));
      const ledN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(27, 0.45, 0.2)), ledMat);
      ledN.position.set(0, 0.45, -9.2);
      scene.add(ledN);
      const ledS = ledN.clone();
      ledS.position.z = 9.2;
      scene.add(ledS);

      let angle = 0.4;
      const animate = () => {
        angle += 0.0045;
        camera.position.x = Math.sin(angle) * 34;
        camera.position.z = Math.cos(angle) * 34;
        camera.position.y = 22 + Math.sin(angle * 0.5) * 3;
        camera.lookAt(0, 1.5, 0);
        renderer?.render(scene, camera);
        animId = requestAnimationFrame(animate);
      };
      animate();
    } catch {
      setWebglError(true);
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      if (renderer) renderer.dispose();
    };
  }, [club.id, club.facilities.stadiumLevel, club.primaryColor, club.secondaryColor]);

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div className="fm-preserve-dark relative">
        {webglError ? (
          <img
            src={assetUrl('/assets/stadium-hero.jpg')}
            alt={displayStadium(club.stadiumName, lang)}
            className="w-full h-56 object-cover"
          />
        ) : (
          <div ref={mountRef} className="w-full h-60 bg-[#09111f]" />
        )}
        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur border border-white/10 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5" /> {tL(lang, '3D 主场全景', '3D Stadium')} · Lv.{club.facilities.stadiumLevel}
        </div>
        <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur border border-white/10 text-[11px] font-bold text-white flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-amber-400" />
          {tL(
            lang,
            `容量 ${club.stadiumCapacity.toLocaleString('zh-CN')} 人`,
            `Capacity ${club.stadiumCapacity.toLocaleString('en-US')}`
          )}
        </div>
      </div>

      <div className="p-3.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-black text-sm text-white">{displayStadium(club.stadiumName, lang)}</h4>
          <span className="text-[11px] text-slate-400 shrink-0">
            {tL(
              lang,
              `建队 ${club.foundedYear} 年 · ${club.city}`,
              `Est. ${club.foundedYear} · ${displayCity(club.city, lang)}`
            )}
          </span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{club.historySummary}</p>
      </div>
    </div>
  );
};

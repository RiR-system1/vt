import React, { useEffect, useRef } from 'react';
import { HudSnapshot, Language } from '../types/game';
import { MAP_LOCATIONS } from '../data/mapLocations';

interface MinimapProps {
  hud: HudSnapshot;
  lang: Language;
}

export const Minimap: React.FC<MinimapProps> = ({ hud, lang }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const halfWorld = hud.worldSize;
    const toMap = (wx: number, wz: number) => ({
      x: ((wx + halfWorld) / (halfWorld * 2)) * size,
      y: ((wz + halfWorld) / (halfWorld * 2)) * size,
    });

    // Ocean bg
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, size, size);

    // Island land circle
    const center = toMap(0, 0);
    const landR = (230 / (halfWorld * 2)) * size;
    ctx.fillStyle = '#3f6236';
    ctx.beginPath();
    ctx.arc(center.x, center.y, landR, 0, Math.PI * 2);
    ctx.fill();

    // River curve
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = -230; x <= 70; x += 20) {
      const z = 85 + Math.sin(x * 0.018) * 24 + x * 0.28;
      const p = toMap(x, z);
      if (x === -230) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // POI dots & labels
    ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const loc of MAP_LOCATIONS) {
      const p = toMap(loc.x, loc.z);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText(lang === 'bn' ? loc.nameBn : loc.name, p.x, p.y);
    }

    // Next safe zone (white dashed)
    const nz = toMap(hud.nextZoneCenterX, hud.nextZoneCenterZ);
    const nzr = (hud.nextZoneRadius / (halfWorld * 2)) * size;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(nz.x, nz.y, Math.max(2, nzr), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Current safe zone (cyan/blue)
    const cz = toMap(hud.zoneCenterX, hud.zoneCenterZ);
    const czr = (hud.zoneRadius / (halfWorld * 2)) * size;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cz.x, cz.y, Math.max(2, czr), 0, Math.PI * 2);
    ctx.stroke();

    // Entities (airdrop, vehicles, scout radar enemies)
    for (const ent of hud.minimapEntities) {
      const p = toMap(ent.x, ent.z);
      if (ent.type === 'airdrop') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - 3, p.y - 3, 6, 6);
      } else if (ent.type === 'enemy') {
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.type === 'vehicle') {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }
    }

    // Plane icon
    if (hud.planePos) {
      const pp = toMap(hud.planePos.x, hud.planePos.z);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow
    const pl = toMap(hud.playerX, hud.playerZ);
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud, lang]);

  return (
    <div className="relative rounded-lg overflow-hidden border border-white/25 bg-slate-950/85 shadow-lg">
      <canvas ref={canvasRef} width={156} height={156} className="block w-[132px] h-[132px] sm:w-[156px] sm:h-[156px]" />
      <div className="px-2 py-1 bg-slate-950/90 border-t border-white/10 flex items-center justify-between text-[11px] font-mono-num">
        <span className={hud.zoneShrinking ? 'text-sky-400 font-semibold' : 'text-slate-300'}>
          Z{hud.zonePhase} · {hud.zoneShrinking ? 'SHRINK' : 'WAIT'}
        </span>
        <span className="text-amber-400 font-bold">{hud.zoneTimer}s</span>
      </div>
    </div>
  );
};

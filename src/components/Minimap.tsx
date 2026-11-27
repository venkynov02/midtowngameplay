import React, { useEffect, useRef } from 'react';
import { MinimapBlip } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  blips: MinimapBlip[];
}

export const Minimap: React.FC<MinimapProps> = ({ playerX, playerZ, playerYaw, blips }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 132;
    const half = size / 2;
    const scale = 0.62; // world meters -> radar px

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Radar base
    ctx.fillStyle = '#0d121a';
    ctx.fillRect(0, 0, size, size);

    // Draw city blocks relative to player
    const blockCenters = [-66, -22, 22, 66];
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        const sx = half + (bx - playerX) * scale;
        const sz = half + (bz - playerZ) * scale;
        const bSize = 28 * scale;
        ctx.fillStyle = bx === 22 && (bz === -22 || bz === -66) ? '#183d2c' : '#1e2633';
        ctx.fillRect(sx - bSize / 2, sz - bSize / 2, bSize, bSize);
      }
    }

    // Draw Hudson River on West
    const riverX = half + (-125 - playerX) * scale;
    if (riverX > -20) {
      ctx.fillStyle = '#0c273b';
      ctx.fillRect(0, 0, Math.max(0, riverX), size);
    }

    // Draw Blips
    for (const b of blips) {
      const bx = half + (b.x - playerX) * scale;
      const bz = half + (b.z - playerZ) * scale;
      if (Math.hypot(bx - half, bz - half) > half - 6) continue;

      if (b.type === 'shop_armory') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(bx - 4, bz - 4, 8, 8);
      } else if (b.type === 'shop_boutique') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx - 4, bz - 4, 8, 8);
      } else if (b.type === 'shop_bodega') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(bx - 4, bz - 4, 8, 8);
      } else if (b.type === 'tennis') {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(bx, bz, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'cash') {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(bx - 2.5, bz - 2.5, 5, 5);
      } else {
        // Vehicle blip
        ctx.fillStyle = b.type === 'motorcycle' ? '#fb7185' : b.type === 'taxi' ? '#facc15' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(bx, bz, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player direction arrow at center
    ctx.save();
    ctx.translate(half, half);
    // In Three.js +Z is south/forward at yaw=0, +X is east
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Outer crisp ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [playerX, playerZ, playerYaw, blips]);

  return (
    <div className="flex flex-col items-start gap-1.5">
      <canvas ref={canvasRef} width={132} height={132} className="rounded-full shadow-lg" />
      <div className="flex items-center gap-2 text-[11px] text-slate-300 bg-[#0d1118]/90 px-2.5 py-1 rounded border border-white/10">
        <span className="text-red-400 font-semibold">■ Gun</span>
        <span className="text-sky-400 font-semibold">■ Shop</span>
        <span className="text-amber-400 font-semibold">■ Deli</span>
        <span className="text-emerald-400 font-semibold">● Tennis</span>
      </div>
    </div>
  );
};

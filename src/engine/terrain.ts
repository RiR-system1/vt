import { WORLD_HALF_SIZE } from '../data/mapLocations';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  minY: number;
  isWall?: boolean;
}

export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  // Island falloff into sea near edges (radius ~260m)
  const coastT = Math.max(0, (distFromCenter - 225) / 55);
  const coastDrop = coastT * coastT * 14;

  // Rolling hills
  let h =
    Math.sin(x * 0.018) * Math.cos(z * 0.016) * 2.2 +
    Math.sin(x * 0.045 + z * 0.032) * 0.8;

  // Hill Top mountain around (-120, -120)
  const dHill = Math.hypot(x - -120, z - -120);
  if (dHill < 75) {
    const f = Math.cos((dHill / 75) * (Math.PI / 2));
    h += f * f * 11.5;
  }

  // Padma River channel curving diagonally in south-west
  const riverCenterZ = 85 + Math.sin(x * 0.018) * 24 + x * 0.28;
  const distRiver = Math.abs(z - riverCenterZ);
  if (distRiver < 18 && x < 70 && x > -235) {
    const rf = Math.cos((distRiver / 18) * (Math.PI / 2));
    h -= rf * rf * 3.8;
  }

  // Flatten Dhaka Bazar town center slightly for clean urban combat
  const dBazar = Math.hypot(x - -25, z - -35);
  if (dBazar < 58) {
    const blend = Math.max(0, 1 - dBazar / 58);
    h = h * (1 - blend * 0.75) + 0.6 * blend;
  }

  // Flatten Airfield runway around (135, -155)
  const dAir = Math.hypot(x - 135, z - -155);
  if (dAir < 56) {
    const blend = Math.max(0, 1 - dAir / 56);
    h = h * (1 - blend * 0.85) + 0.5 * blend;
  }

  return h - coastDrop;
}

export function isWaterAt(x: number, z: number): boolean {
  return groundHeightAt(x, z) < -0.55;
}

export function clampToIsland(x: number, z: number): { x: number; z: number } {
  const limit = WORLD_HALF_SIZE - 12;
  return {
    x: Math.max(-limit, Math.min(limit, x)),
    z: Math.max(-limit, Math.min(limit, z)),
  };
}

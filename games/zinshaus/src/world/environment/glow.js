/**
 * Lichtteppich der Nacht: eine Karte der Stadt mit warmen Lichtkegeln unter jeder Laterne und farbigem Licht am Jahrmarkt.
 * Boden, Wände, Bäume und Wasser lesen sie im Shader; echte Lichtquellen sind dafür nicht nötig.
 */
import * as THREE from 'three';

const SIZE = 1024, MARGIN = 60;

export function createGlowMap(plan, shared) {
  const { minX, maxX, minZ, maxZ } = plan.bounds, x0 = minX - MARGIN, z0 = minZ - MARGIN, w = maxX - minX + MARGIN * 2, h = maxZ - minZ + MARGIN * 2;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
  shared.uGlow.value = texture; shared.uGlowBox.value.set(x0, z0, w, h);
  return {
    /** Ständige Lichter (Laternen, Wahrzeichen); `paint` malt sie zusammen mit den zusätzlichen neu. */
    base: () => [],
    /** Lichter: { x, z, r Meter, power 0..1, color 'r,g,b' } */
    paint(extra) {
      const lights = [...this.base(), ...extra];
      c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, SIZE, SIZE); c.globalCompositeOperation = 'lighter';
      for (const { x, z, r, power, color = '255,186,108' } of lights) {
        c.save(); c.translate(((x - x0) / w) * SIZE, ((z - z0) / h) * SIZE); c.scale((r / w) * SIZE, (r / h) * SIZE);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${color},${power})`); g.addColorStop(0.3, `rgba(${color},${power * 0.62})`); g.addColorStop(0.65, `rgba(${color},${power * 0.2})`); g.addColorStop(1, `rgba(${color},0)`);
        c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
      }
      texture.needsUpdate = true;
    },
  };
}

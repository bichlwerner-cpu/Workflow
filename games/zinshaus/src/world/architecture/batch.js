/**
 * Hausstapel: alle Häuser liegen in einem THREE.BatchedMesh (ein Zeichenaufruf). Jede Instanz hat eine feste Nummer,
 * ihr Netz kann einzeln getauscht werden. Die Detailstufe bestimmt, wie viel vom Index gezeichnet wird.
 */
import * as THREE from 'three';

const M = new THREE.Matrix4();
const ATTR = [['position', 'pos', 3, false], ['normal', 'nrm', 4, true], ['aTint', 'tint', 4, true], ['aUv', 'uv', 2, false], ['aMat', 'mat', 4, false]];

function toGeometry(s) {
  const g = new THREE.BufferGeometry();
  for (const [name, key, size, normalized] of ATTR) g.setAttribute(name, new THREE.BufferAttribute(s[key], size, normalized));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(s.box[0], s.box[1], s.box[2]), new THREE.Vector3(s.box[3], s.box[4], s.box[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

export class HouseBatch {
  /** list: Schnappschüsse aus Geo.finish(), einer je Instanz. */
  constructor(material, list, depthMaterial) {
    const verts = list.reduce((a, s) => a + s.n, 0), indices = list.reduce((a, s) => a + s.index.length, 0);
    this.mesh = new THREE.BatchedMesh(list.length, Math.ceil(verts * 1.12) + 60000, Math.ceil(indices * 1.12) + 120000, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    if (depthMaterial) this.mesh.customDepthMaterial = depthMaterial;
    this.level = new Uint8Array(list.length); this.counts = [];
    this.mesh.setCustomSort((items) => {
      for (const it of items) it.count = this.counts[it.index][this.level[it.index]];
      items.sort((a, b) => a.z - b.z);
    });
    list.forEach((s) => this.add(s));
  }
  add(s) {
    const id = this.mesh.addInstance(this.mesh.addGeometry(toGeometry(s))); this.counts[id] = s.counts; return id;
  }
  /** Tauscht das Netz einer Instanz. Passt es nicht in den alten Platz, wandert es ans Ende; bei Bedarf wird aufgeräumt oder vergrößert. */
  replace(id, s) {
    const mesh = this.mesh, old = mesh.getGeometryIdAt(id), r = mesh.getGeometryRangeAt(old), g = toGeometry(s);
    this.counts[id] = s.counts;
    if (s.n <= r.reservedVertexCount && s.index.length <= r.reservedIndexCount) { mesh.setGeometryAt(old, g); return; }
    const nv = Math.ceil(s.n * 1.15), ni = Math.ceil(s.index.length * 1.15);
    if (mesh.unusedVertexCount < nv || mesh.unusedIndexCount < ni) {
      mesh.optimize();
      if (mesh.unusedVertexCount < nv || mesh.unusedIndexCount < ni) { const a = mesh.geometry.attributes.position.count, b = mesh.geometry.index.count; mesh.setGeometrySize(Math.ceil(a * 1.25) + nv, Math.ceil(b * 1.25) + ni); }
    }
    const next = mesh.addGeometry(g, nv, ni); mesh.setGeometryIdAt(id, next); mesh.deleteGeometry(old);
  }
  place(id, x, y, z, rot = 0, scaleY = 1) { M.makeRotationY(rot); if (scaleY !== 1) M.multiply(new THREE.Matrix4().makeScale(1, scaleY, 1)); M.setPosition(x, y, z); this.mesh.setMatrixAt(id, M); }
  /** Eigenständiges Netz einer Instanz (teilt die Puffer), z. B. für die Umrissmaske. */
  aliasInto(mesh, id) {
    const r = this.mesh.getGeometryRangeAt(this.mesh.getGeometryIdAt(id)), src = this.mesh.geometry, g = mesh.geometry;
    if (g.attributes.position !== src.attributes.position) { g.setAttribute('position', src.attributes.position); g.setIndex(src.index); }
    g.setDrawRange(r.start, this.counts[id][1]); this.mesh.getMatrixAt(id, mesh.matrix); mesh.matrixWorld.copy(mesh.matrix);
  }
}

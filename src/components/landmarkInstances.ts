import * as THREE from 'three';

type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

// Keep the source meshes for exact surface queries. Batch only static, opaque
// leaves, per building, so the renderer can still reject an entire landmark.
export function landmarkInstances(root: THREE.Group, moving: Set<THREE.Object3D | null>) {
  const instances = new Map<Surface, { batch: THREE.InstancedMesh; index: number }>();
  const batches: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const relative = new THREE.Matrix4();
  const inverse = new THREE.Matrix4();

  for (const structure of root.children) {
    const buckets = new Map<string, { mesh: Surface; size: THREE.Vector3 }[]>();
    structure.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child.children.length || !child.visible ||
          child.material.type !== 'MeshStandardMaterial' || child.material.transparent) return;
      for (let node: THREE.Object3D | null = child; node; node = node.parent) {
        if (moving.has(node)) return;
      }
      const m = child.material as THREE.MeshStandardMaterial;
      const g = child.geometry;
      let key: string;
      let size: THREE.Vector3;
      if (g instanceof THREE.BoxGeometry) {
        const p = g.parameters;
        key = ['box', p.widthSegments, p.heightSegments, p.depthSegments].join('/');
        size = new THREE.Vector3(p.width, p.height, p.depth);
      } else if (g instanceof THREE.CylinderGeometry) {
        const p = g.parameters;
        if (!p.radiusBottom) return;
        key = ['cylinder', p.radiusTop / p.radiusBottom, p.radialSegments, p.heightSegments,
          p.thetaStart, p.thetaLength, p.openEnded].join('/');
        size = new THREE.Vector3(p.radiusBottom, p.height, p.radiusBottom);
      } else return;
      key += [m.map?.id, m.normalMap?.id, m.roughnessMap?.id, m.roughness, m.metalness,
        m.emissive.getHex(), m.emissiveIntensity, m.side, child.castShadow, child.receiveShadow].join(':');
      const bucket = buckets.get(key) ?? [];
      bucket.push({ mesh: child, size });
      buckets.set(key, bucket);
    });
    inverse.copy(structure.matrixWorld).invert();
    for (const entries of buckets.values()) {
      if (entries.length < 2) continue;
      const first = entries[0];
      const mat = first.mesh.material.clone();
      mat.color.set(0xffffff);
      const batch = new THREE.InstancedMesh(first.mesh.geometry, mat, entries.length);
      batch.name = 'Landmark details';
      batch.castShadow = first.mesh.castShadow;
      batch.receiveShadow = first.mesh.receiveShadow;
      entries.forEach(({ mesh, size }, index) => {
        relative.multiplyMatrices(inverse, mesh.matrixWorld).scale(size.clone().divide(first.size));
        batch.setMatrixAt(index, relative);
        batch.setColorAt(index, mesh.material.color);
        mesh.visible = false;
        instances.set(mesh, { batch, index });
      });
      batch.computeBoundingSphere();
      batches.push(batch);
      structure.add(batch);
    }
  }
  return {
    update(mesh: Surface, destroyed: boolean, color: THREE.Color) {
      const entry = instances.get(mesh);
      if (!entry) return false;
      const { batch, index } = entry;
      if (destroyed) {
        batch.setMatrixAt(index, hidden);
        batch.instanceMatrix.needsUpdate = true;
      } else {
        batch.setColorAt(index, color);
        batch.instanceColor!.needsUpdate = true;
      }
      return true;
    },
    dispose() {
      for (const batch of batches) {
        batch.removeFromParent();
        batch.dispose();
        batch.material.dispose();
      }
      for (const mesh of instances.keys()) mesh.visible = true;
    },
  };
}

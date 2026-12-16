// Marcas de llanta cuando el carro del jugador derrapa o frena en seco.
// Un solo InstancedMesh con un búfer circular: cuesta una llamada de dibujo.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

const N = 360;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class Skids {
  constructor(scene) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: '#141414', transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
    this.mesh = new THREE.InstancedMesh(g, mat, N);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.i = 0;
    this.last = new Map(); // última posición de cada rueda
  }

  update(v) {
    if (!v) { this.last.clear(); return; }
    const sp = v.absSpeed;
    const skidding = (v.slip > 2.6 && sp > 5) || (v.braking && sp > 9 && v.accel < -10);
    if (!skidding || Math.abs(v.lift || 0) > 0.3) { this.last.clear(); return; }
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const back = -v.t.L / 2 + 0.85, side = v.t.W / 2 - 0.25;
    for (const s of [-1, 1]) {
      const x = v.pos.x + fx * back - fz * s * side, z = v.pos.z + fz * back + fx * s * side;
      const prev = this.last.get(s);
      if (prev) {
        const dx = x - prev.x, dz = z - prev.z, len = Math.hypot(dx, dz);
        if (len < 0.6) continue;
        if (len < 4) this.stamp((x + prev.x) / 2, (z + prev.z) / 2, len + 0.1, Math.atan2(dz, dx));
      }
      this.last.set(s, { x, z });
    }
  }

  stamp(x, z, len, ang) {
    _q.setFromAxisAngle(_up, -ang);
    _p.set(x, heightAt(x, z) + 0.16, z);
    _s.set(len, 1, 0.3);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(this.i, _m);
    this.i = (this.i + 1) % N;
    this.mesh.count = Math.min(N, this.mesh.count + 1);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

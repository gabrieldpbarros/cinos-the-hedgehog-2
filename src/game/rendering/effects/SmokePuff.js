import * as THREE from 'three';

const DURATION = 0.55;
const PARTICLE_COUNT = 9;
const SMOKE_GEOMETRY = new THREE.IcosahedronGeometry(0.16, 0);

export class SmokePuff {
  constructor(x, y, z) {
    this.age = 0;
    this.object = new THREE.Group();
    this.object.position.set(x, y, z);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xd7dde3,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });

    this.particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = (i / PARTICLE_COUNT) * Math.PI * 2;
      const mesh = new THREE.Mesh(SMOKE_GEOMETRY, this.material);
      const baseScale = 0.55 + Math.random() * 0.45;
      mesh.position.set(Math.cos(angle) * 0.15, (Math.random() - 0.5) * 0.2, Math.sin(angle) * 0.15);
      mesh.scale.setScalar(baseScale);
      this.particles.push({
        mesh,
        baseScale,
        vx: Math.cos(angle) * (0.8 + Math.random() * 0.6),
        vy: 0.5 + Math.random() * 0.8,
        vz: Math.sin(angle) * (0.8 + Math.random() * 0.6),
      });
      this.object.add(mesh);
    }
  }

  update(dt) {
    this.age += dt;
    const progress = Math.min(1, this.age / DURATION);
    for (const particle of this.particles) {
      particle.mesh.position.x += particle.vx * dt;
      particle.mesh.position.y += particle.vy * dt;
      particle.mesh.position.z += particle.vz * dt;
      particle.mesh.scale.setScalar(particle.baseScale * (1 + progress * 1.8));
    }
    this.material.opacity = 0.75 * (1 - progress);
    this.object.rotation.y += dt * 1.8;
    return progress >= 1;
  }

  dispose() {
    this.object.removeFromParent();
    this.material.dispose();
  }
}

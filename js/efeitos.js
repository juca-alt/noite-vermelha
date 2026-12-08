// Efeitos em código: faíscas e rastro de fogo. Uma "piscina" fixa de partículas,
// desenhada de uma vez só (barato pro iPad). Nada de brilho pintado em textura.
import * as THREE from 'three';

const MAXIMO = 320;

export class Efeitos {
  constructor(cena) {
    this.pos = new Float32Array(MAXIMO * 3);
    this.cor = new Float32Array(MAXIMO * 3);
    this.vel = new Float32Array(MAXIMO * 3);
    this.base = new Float32Array(MAXIMO * 3); // cor cheia de cada partícula
    this.vida = new Float32Array(MAXIMO);
    this.total = new Float32Array(MAXIMO);
    this.proxima = 0;
    for (let i = 0; i < MAXIMO; i++) this.pos[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.cor, 3));
    this.pontos = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.17, vertexColors: true, color: new THREE.Color(1.7, 1.7, 1.7), // aceso: ganha halo (ver brilho.js)
      transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
    }));
    this.pontos.frustumCulled = false;
    cena.add(this.pontos);
  }

  soltar(x, y, z, vx, vy, vz, vida, r, g, b) {
    const i = this.proxima;
    this.proxima = (i + 1) % MAXIMO;
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.base[k] = r; this.base[k + 1] = g; this.base[k + 2] = b;
    this.vida[i] = this.total[i] = vida;
  }

  // Estouro de faíscas num ponto. cor = [r, g, b] de 0 a 1
  faiscas(p, cor, quantas = 12, forca = 4) {
    for (let n = 0; n < quantas; n++) {
      const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random() * 0.7) * forca;
      this.soltar(p.x, p.y, p.z, Math.cos(a) * s, Math.random() * forca * 0.8, Math.sin(a) * s,
        0.25 + Math.random() * 0.3, cor[0], cor[1], cor[2]);
    }
  }

  // Rastro: partículas quase paradas, que sobem um pouco e somem
  rastro(p, cor, quantas = 2) {
    for (let n = 0; n < quantas; n++) {
      this.soltar(p.x + (Math.random() - 0.5) * 0.12, p.y + (Math.random() - 0.5) * 0.12, p.z + (Math.random() - 0.5) * 0.12,
        (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6,
        0.3 + Math.random() * 0.25, cor[0], cor[1], cor[2]);
    }
  }

  atualizar(dt) {
    for (let i = 0; i < MAXIMO; i++) {
      if (this.vida[i] <= 0) continue;
      const k = i * 3;
      this.vida[i] -= dt;
      if (this.vida[i] <= 0) { this.pos[k + 1] = -999; continue; }
      this.vel[k + 1] -= 5 * dt;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const f = this.vida[i] / this.total[i];
      this.cor[k] = this.base[k] * f; this.cor[k + 1] = this.base[k + 1] * f; this.cor[k + 2] = this.base[k + 2] * f;
    }
    this.pontos.geometry.attributes.position.needsUpdate = true;
    this.pontos.geometry.attributes.color.needsUpdate = true;
  }
}

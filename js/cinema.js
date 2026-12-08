// Câmera das cenas: enquadra os dois heróis de lado (diálogo) e gira em volta deles (final).
import * as THREE from 'three';
import { suave, raioNasCaixas } from './fisica.js';

export class Cinema {
  constructor(camera, colisores) {
    this.camera = camera;
    this.colisores = colisores;
    this.centro = new THREE.Vector3();
    this.angulo = Math.PI;   // de que lado a câmera fica (0 = do lado +Z dos heróis)
    this.raio = 4.3;
    this.raioAlvo = 4.3;
    this.altura = 1.6;
    this.alturaAlvo = 1.6;
    this.giro = 0;           // radianos por segundo (0 = parada)
    this.foco = 0;           // -1 = puxa o olhar pro herói A, +1 pro B, 0 = meio
    this.baixa = 0.5;        // olha um pouco pra baixo: os heróis sobem na tela e a caixa de fala não tampa
    this.baixaAlvo = 0.5;
    this._dir = new THREE.Vector3();
    this._olho = new THREE.Vector3();
    this._novo = true;
  }

  // Põe a câmera de lado pros dois, do lado mais perto de onde a câmera já estava (corte suave)
  enquadrar(a, b, posCameraAtual) {
    const dx = b.x - a.x, dz = b.z - a.z;
    let ang = Math.atan2(-dz, dx);  // perpendicular à linha entre os dois
    if (posCameraAtual) {
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const lado = (posCameraAtual.x - mx) * Math.sin(ang) + (posCameraAtual.z - mz) * Math.cos(ang);
      if (lado < 0) ang += Math.PI;
    }
    this.angulo = ang;
    this.giro = 0; this.foco = 0;
    this.raio = this.raioAlvo = 4.3;
    this.altura = this.alturaAlvo = 1.6;
    this.baixa = this.baixaAlvo = 0.5;
    this._novo = true;
  }

  atualizar(dt, a, b, focoAlvo = 0) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + 1.25, mz = (a.z + b.z) / 2;
    if (this._novo) { this.centro.set(mx, my, mz); this._novo = false; }
    this.centro.x = suave(this.centro.x, mx, 6, dt);
    this.centro.y = suave(this.centro.y, my, 6, dt);
    this.centro.z = suave(this.centro.z, mz, 6, dt);
    this.angulo += this.giro * dt;
    this.raio = suave(this.raio, this.raioAlvo, 0.8, dt);
    this.altura = suave(this.altura, this.alturaAlvo, 0.8, dt);
    this.foco = suave(this.foco, focoAlvo, 3, dt);
    this.baixa = suave(this.baixa, this.baixaAlvo, 0.8, dt);

    // Do centro até a câmera; se tiver parede/chaminé no caminho, chega mais perto
    const sobe = this.altura - 1.25;
    this._dir.set(Math.sin(this.angulo) * this.raio, sobe, Math.cos(this.angulo) * this.raio);
    const comprimento = this._dir.length();
    this._dir.multiplyScalar(1 / comprimento);
    const livre = raioNasCaixas(this.centro, this._dir, comprimento + 0.4, this.colisores) - 0.4;
    this.camera.position.copy(this.centro).addScaledVector(this._dir, Math.max(1.6, Math.min(comprimento, livre)));

    // Olha pro meio dos dois, puxando um pouco pra quem está falando
    const k = this.foco * 0.22;
    this._olho.set(mx + (b.x - a.x) * k, my + 0.1 - this.baixa, mz + (b.z - a.z) * k);
    this.camera.lookAt(this._olho);
  }
}

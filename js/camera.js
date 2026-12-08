// Câmera em terceira pessoa, num "braço" atrás do herói.
// O dedo gira; ela volta sozinha pra trás do Vlad; não atravessa parede; treme no impacto.
import * as THREE from 'three';
import { suave, difAngulo, raioNasCaixas } from './fisica.js';

const DISTANCIA = 5.4, ALTURA_ALVO = 1.45, SENSIBILIDADE = 0.0052;

export class CameraJogo {
  constructor(camera, colisores) {
    this.camera = camera;
    this.colisores = colisores;
    this.yaw = 0;            // pra onde a câmera olha (0 = +Z)
    this.inclinacao = 0.26;  // altura da câmera sobre o herói (radianos)
    this.distancia = DISTANCIA;
    this.semMexer = 9;       // segundos desde o último giro com o dedo
    this.forcaTremor = 0;
    this.alvo = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._primeira = true;
  }

  tremer(forca) { this.forcaTremor = Math.max(this.forcaTremor, forca); }

  atualizar(dt, entrada, jogador) {
    // Giro com o dedo (ou mouse)
    if (entrada.camDX !== 0 || entrada.camDY !== 0) {
      this.yaw -= entrada.camDX * SENSIBILIDADE;
      this.inclinacao += entrada.camDY * SENSIBILIDADE;
      this.inclinacao = Math.max(-0.2, Math.min(1.05, this.inclinacao));
      this.semMexer = 0;
    } else {
      this.semMexer += dt;
    }

    // Volta sozinha pra trás do herói quando ele anda e ninguém mexe na câmera
    if (this.semMexer > 1.4 && jogador.andando) {
      const dif = difAngulo(this.yaw, jogador.direcao);
      // Se ele corre na direção da câmera, não fica dando a volta
      if (Math.abs(dif) < 2.5) this.yaw += dif * (1 - Math.exp(-1.5 * dt));
      this.inclinacao = suave(this.inclinacao, 0.26, 0.8, dt);
    }

    // Ponto que a câmera olha: um pouco acima da cintura do herói
    const px = jogador.pos.x, py = jogador.pos.y + ALTURA_ALVO, pz = jogador.pos.z;
    if (this._primeira) { this.alvo.set(px, py, pz); this._primeira = false; }
    this.alvo.x = suave(this.alvo.x, px, 18, dt);
    this.alvo.z = suave(this.alvo.z, pz, 18, dt);
    this.alvo.y = suave(this.alvo.y, py, 9, dt);

    // Direção do braço (do herói pra câmera)
    const ci = Math.cos(this.inclinacao);
    this._dir.set(-Math.sin(this.yaw) * ci, Math.sin(this.inclinacao), -Math.cos(this.yaw) * ci);

    // Colisão do braço: encurta rápido, estica devagar
    const livre = raioNasCaixas(this.alvo, this._dir, DISTANCIA + 0.4, this.colisores) - 0.4;
    const desejada = Math.max(1.1, Math.min(DISTANCIA, livre));
    this.distancia = desejada < this.distancia ? desejada : suave(this.distancia, desejada, 4, dt);

    this.camera.position.copy(this.alvo).addScaledVector(this._dir, this.distancia);

    // Tremor de impacto (some sozinho)
    if (this.forcaTremor > 0.001) {
      const t = performance.now() * 0.06;
      this.camera.position.x += Math.sin(t * 1.7) * this.forcaTremor;
      this.camera.position.y += Math.sin(t * 2.3 + 1) * this.forcaTremor;
      this.forcaTremor *= Math.pow(0.002, dt);
    }
    this.camera.lookAt(this.alvo.x, this.alvo.y + 0.25, this.alvo.z);
  }
}

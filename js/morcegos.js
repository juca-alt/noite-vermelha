// Revoada de morcegos que cruza a tela nas transições (abertura → luta, luta → final).
// Um desenho só pra todos (InstancedMesh), presos à câmera: barato pro iPad.
import * as THREE from 'three';

const QUANTOS = 36, DURACAO = 1.5;

// Silhueta do morcego, chapada (olhando pra câmera): corpo + duas asas recortadas
function formaDoMorcego() {
  const p = [
    // corpo (losango)
    0, 0.07, 0,  -0.035, 0, 0,  0.035, 0, 0,
    0, -0.08, 0,  0.035, 0, 0,  -0.035, 0, 0,
    // orelhas
    -0.03, 0.05, 0,  -0.012, 0.11, 0,  0, 0.06, 0,
    0.03, 0.05, 0,  0, 0.06, 0,  0.012, 0.11, 0,
  ];
  // asa: contorno com a borda de baixo em "gomos", fechado em leque a partir do meio da asa
  const asa = [[0.03, 0.05], [0.15, 0.14], [0.38, 0.08], [0.30, 0.0], [0.24, 0.045], [0.17, -0.03], [0.10, 0.02], [0.03, -0.04]];
  for (const s of [-1, 1]) {
    for (let i = 0; i < asa.length; i++) {
      const a = asa[i], b = asa[(i + 1) % asa.length];
      p.push(0.15 * s, 0.05, 0,  a[0] * s, a[1], 0,  b[0] * s, b[1], 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return g;
}

// Número "sorteado" fixo pra cada morcego (sem Math.random no desenho: livro de erros nº 7)
const fixo = (i, n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };

export class Morcegos {
  constructor(camera) {
    this.malha = new THREE.InstancedMesh(formaDoMorcego(),
      new THREE.MeshBasicMaterial({ color: 0x05050a, side: THREE.DoubleSide, fog: false }), QUANTOS);
    this.malha.frustumCulled = false;
    this.malha.visible = false;
    this.malha.renderOrder = 5;
    camera.add(this.malha); // voam na frente da câmera, pra onde quer que ela olhe
    this.t = DURACAO;
    this.sentido = 1;
    this._m = new THREE.Object3D();
  }

  soltar() { this.t = 0; this.sentido = -this.sentido; this.malha.visible = true; }

  atualizar(dt) {
    if (this.t >= DURACAO) return;
    this.t += dt;
    if (this.t >= DURACAO) { this.malha.visible = false; return; }
    const m = this._m;
    for (let i = 0; i < QUANTOS; i++) {
      const atraso = fixo(i, 1) * 0.45, vel = 0.85 + fixo(i, 2) * 0.5;
      const k = Math.max(0, this.t - atraso) / (DURACAO - 0.45) * vel; // 0 = fora da tela de um lado, 1 = do outro
      const fundo = 2.6 + fixo(i, 3) * 4.2;                            // distância da câmera
      const largura = fundo * 1.25 + 0.8;
      m.position.set(
        (-largura + k * 2 * largura) * this.sentido,
        (fixo(i, 4) - 0.5) * fundo * 0.9 + Math.sin(this.t * 7 + i) * 0.09 + k * 0.4,
        -fundo);
      const bate = 0.45 + 0.55 * Math.abs(Math.sin(this.t * 22 + i * 1.7)); // bater de asas
      const tam = 0.7 + fixo(i, 5) * 0.6;
      m.scale.set(tam * bate, tam, tam);
      m.rotation.z = Math.sin(this.t * 5 + i * 2.1) * 0.3;
      m.updateMatrix();
      this.malha.setMatrixAt(i, m.matrix);
    }
    this.malha.instanceMatrix.needsUpdate = true;
  }
}

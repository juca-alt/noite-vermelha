// Arena do castelo (salão do Conde Edward) em 3D, pra luta de chefe.
// A parede pintada (aprovada no 2D) vira o fundo do salão; piso, tapete e colunas são peças 3D.
// Fica longe do telhado e escondida até a luta chegar nela. Sem sombra e sem luz nova (barato pro iPad).
import * as THREE from 'three';

export function criarCastelo(cena) {
  const centro = new THREE.Vector3(0, 0, -150); // meio da linha da luta
  const grupo = new THREE.Group();
  grupo.position.copy(centro);
  grupo.visible = false;
  cena.add(grupo);

  // Parede do fundo: a pintura repetida 2 vezes, espelhada pra emendar sem costura
  const parede = new THREE.TextureLoader().load('assets/cenarios/fase4_castelo/camada1_parede.png');
  parede.colorSpace = THREE.SRGBColorSpace;
  parede.wrapS = THREE.MirroredRepeatWrapping; parede.repeat.x = 2; parede.anisotropy = 4;
  const LARG = 27, ALT = LARG / 2 * 768 / 1376, FUNDO = 3.4;
  const mParede = new THREE.MeshBasicMaterial({ map: parede, color: 0xc9cfe6, fog: false });
  const fundo = new THREE.Mesh(new THREE.PlaneGeometry(LARG, ALT), mParede);
  fundo.position.set(0, ALT / 2, FUNDO); fundo.rotation.y = Math.PI; // de frente pra câmera da luta
  grupo.add(fundo);

  // Fechamento escuro (teto e lados), pra não aparecer o céu do telhado
  const mEscuro = new THREE.MeshBasicMaterial({ color: 0x07080d, fog: false, side: THREE.DoubleSide });
  const teto = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 16), mEscuro);
  teto.rotation.x = Math.PI / 2; teto.position.set(0, ALT, FUNDO - 8);
  grupo.add(teto);
  for (const lado of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(16, ALT), mEscuro);
    p.rotation.y = Math.PI / 2; p.position.set(lado * LARG / 2, ALT / 2, FUNDO - 8);
    grupo.add(p);
  }

  // Piso de pedra em xadrez (textura feita no código)
  const tela = document.createElement('canvas'); tela.width = tela.height = 128;
  const c = tela.getContext('2d');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    c.fillStyle = (i + j) % 2 ? '#8b90a8' : '#5d6178'; c.fillRect(j * 64, i * 64, 64, 64);
  }
  c.strokeStyle = 'rgba(20,22,34,.9)'; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); c.strokeRect(64, 64, 64, 64); c.strokeRect(64, 0, 64, 64); c.strokeRect(0, 64, 64, 64);
  const texPiso = new THREE.CanvasTexture(tela);
  texPiso.colorSpace = THREE.SRGBColorSpace; texPiso.wrapS = texPiso.wrapT = THREE.RepeatWrapping;
  texPiso.repeat.set(LARG / 2.4, 16 / 2.4); texPiso.anisotropy = 4;
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 16), new THREE.MeshLambertMaterial({ map: texPiso, color: 0x7f86a6, fog: false }));
  piso.rotation.x = -Math.PI / 2; piso.position.set(0, 0, FUNDO - 8);
  grupo.add(piso);

  // Tapete vermelho na linha da luta, com barra dourada
  const tapete = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 1.7), new THREE.MeshLambertMaterial({ color: 0x8a1626, fog: false }));
  tapete.rotation.x = -Math.PI / 2; tapete.position.set(0, 0.012, 0);
  grupo.add(tapete);
  const mOuro = new THREE.MeshLambertMaterial({ color: 0xb08a3a, fog: false });
  for (const z of [-0.8, 0.8]) {
    const barra = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 0.08), mOuro);
    barra.rotation.x = -Math.PI / 2; barra.position.set(0, 0.016, z);
    grupo.add(barra);
  }

  // Colunas de pedra na frente da parede (dão profundidade quando a câmera anda)
  const mColuna = new THREE.MeshLambertMaterial({ color: 0xa3abc9, fog: false });
  const fuste = new THREE.CylinderGeometry(0.3, 0.34, ALT - 0.9, 10), bloco = new THREE.BoxGeometry(0.95, 0.45, 0.95);
  const mChama = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.5), fog: false }); // acesa: ganha halo do brilho
  const chama = new THREE.SphereGeometry(0.06, 8, 6);
  for (let x = -10.4; x <= 10.5; x += 4.16) {
    const col = new THREE.Mesh(fuste, mColuna); col.position.set(x, ALT / 2, FUNDO - 1.1);
    const base = new THREE.Mesh(bloco, mColuna); base.position.set(x, 0.225, FUNDO - 1.1);
    const topo = new THREE.Mesh(bloco, mColuna); topo.position.set(x, ALT - 0.225, FUNDO - 1.1);
    // Uma vela acesa em cada coluna
    const vela = new THREE.Mesh(chama, mChama); vela.position.set(x, 2.35, FUNDO - 1.48);
    grupo.add(col, base, topo, vela);
  }

  return { centro, grupo, mostrar(sim) { grupo.visible = sim; } };
}

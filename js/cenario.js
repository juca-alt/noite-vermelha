// Cenário do piloto: telhado da cidade à noite (Fase 2 / Prólogo).
// O que foi pintado (aprovado pelo Gael) vira fundo distante; o que o herói pisa é caixa 3D.
import * as THREE from 'three';

const COR_NEBLINA = 0x1c2740;

// Sorteio com semente: o cenário sai igual toda vez (livro de erros nº 7)
function sorteador(semente) {
  let s = semente >>> 0;
  return () => {
    s += 0x6D2B79F5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function carregarPanorama(carregador, caminho) {
  const t = carregador.load(caminho);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = -1; // visto por dentro, a imagem não fica espelhada
  return t;
}

export function criarCenario(cena) {
  const colisores = [];
  const carregador = new THREE.TextureLoader();

  cena.background = new THREE.Color(COR_NEBLINA);
  cena.fog = new THREE.FogExp2(COR_NEBLINA, 0.016);

  // ---------- Fundo pintado ----------
  const fundo = new THREE.Group();
  cena.add(fundo);

  // Céu: meia esfera em volta de tudo. Usa só a metade de baixo da pintura (nuvens),
  // porque a lua já está pintada no fundo da cidade: assim nunca aparecem duas luas.
  const texCeu = carregarPanorama(carregador, 'assets/cenarios/_3d/ceu_noite_vermelha_panorama.jpg');
  texCeu.repeat.y = 0.5;
  const ceu = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshBasicMaterial({ map: texCeu, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  ceu.renderOrder = -2;
  fundo.add(ceu);

  // Cidade vista do alto: cilindro aberto, com o topo sumindo aos poucos no céu
  const RAIO = 500, ALTURA = RAIO * 2 * Math.PI * (1024 / 1432);
  const degrade = document.createElement('canvas');
  degrade.width = 4; degrade.height = 256;
  const g = degrade.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#000'); grad.addColorStop(0.14, '#fff'); grad.addColorStop(1, '#fff');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const cidade = new THREE.Mesh(
    new THREE.CylinderGeometry(RAIO, RAIO, ALTURA, 48, 1, true),
    new THREE.MeshBasicMaterial({
      map: carregarPanorama(carregador, 'assets/cenarios/_3d/fase2_telhados_panorama_fundo.jpg'),
      alphaMap: new THREE.CanvasTexture(degrade), transparent: true,
      side: THREE.BackSide, fog: false, depthWrite: false,
    })
  );
  cidade.position.y = -ALTURA * 0.18; // horizonte pintado um pouco acima da linha dos olhos: a cidade aparece por cima da mureta
  cidade.renderOrder = -1;
  fundo.add(cidade);

  // ---------- Luzes ----------
  cena.add(new THREE.HemisphereLight(0x9db4e6, 0x2a2436, 1.7));
  const lua = new THREE.DirectionalLight(0xbfd4ff, 2.1); // lua fria, na direção da lua pintada (+Z)
  lua.position.set(-10, 26, 30);
  lua.castShadow = true;
  lua.shadow.mapSize.set(1024, 1024);
  const sc = lua.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 90;
  lua.shadow.bias = -0.0015;
  cena.add(lua, lua.target);

  // ---------- Materiais (baratos, bons pro iPad) ----------
  const mPedra = new THREE.MeshLambertMaterial({ color: 0x566079 });
  const mPedraEscura = new THREE.MeshLambertMaterial({ color: 0x3b4359 });
  // Piso de lajes desenhado em código (dá noção de movimento quando o herói corre)
  const lajes = document.createElement('canvas');
  lajes.width = lajes.height = 256;
  const lc = lajes.getContext('2d');
  const rl = sorteador(77);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const tom = 150 + Math.floor(rl() * 60);
    lc.fillStyle = `rgb(${tom},${tom},${tom + 8})`;
    lc.fillRect(j * 64 + (i % 2) * 32 - 32, i * 64, 64, 64);
    lc.fillRect(j * 64 + (i % 2) * 32 + 224, i * 64, 64, 64);
  }
  lc.strokeStyle = 'rgba(40,44,60,.9)'; lc.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    lc.beginPath(); lc.moveTo(0, i * 64); lc.lineTo(256, i * 64); lc.stroke();
    for (let j = -1; j < 5; j++) { const x = j * 64 + (i % 2) * 32; lc.beginPath(); lc.moveTo(x, i * 64); lc.lineTo(x, i * 64 + 64); lc.stroke(); }
  }
  const texLajes = new THREE.CanvasTexture(lajes);
  texLajes.colorSpace = THREE.SRGBColorSpace;
  texLajes.wrapS = texLajes.wrapT = THREE.RepeatWrapping;
  texLajes.repeat.set(5, 4);
  texLajes.anisotropy = 4;
  const mPiso = new THREE.MeshLambertMaterial({ color: 0x6a7392, map: texLajes });
  const mTelha = new THREE.MeshLambertMaterial({ color: 0x5a3038 });
  const mMadeira = new THREE.MeshLambertMaterial({ color: 0x5c4630 });
  const mJanela = new THREE.MeshBasicMaterial({ color: 0xffc46b });
  mJanela.color.multiplyScalar(2.4); // aceso: cor acima de 1 ganha halo de brilho (ver brilho.js)
  const mFerro = new THREE.MeshLambertMaterial({ color: 0x15171f });

  // Caixa com colisão. x,z = centro; y = base
  function caixa(x, y, z, larg, alt, prof, material, colide = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(larg, alt, prof), material);
    m.position.set(x, y + alt / 2, z);
    m.castShadow = true; m.receiveShadow = true;
    cena.add(m);
    if (colide) colisores.push({
      min: { x: x - larg / 2, y, z: z - prof / 2 },
      max: { x: x + larg / 2, y: y + alt, z: z + prof / 2 },
    });
    return m;
  }

  // Luz âmbar pontual (janela / lampião)
  function luzAmbar(x, y, z, forca = 26, alcance = 15) {
    const l = new THREE.PointLight(0xffb060, forca, alcance, 2);
    l.position.set(x, y, z);
    cena.add(l);
  }

  // ---------- Telhado A (principal, onde a luta acontece) ----------
  // x de -11 a 11, z de -8 a 8, piso em y = 0
  caixa(0, -30, 0, 22, 30, 16, mPedraEscura);
  caixa(0, 0, 0, 22, 0.02, 16, mPiso, false);
  caixa(21.5, -0.8, 0, 14, 0.02, 12, mPiso, false);
  // Mureta (segura quem anda; dá pra pular por cima)
  caixa(0, 0, -8.25, 22.5, 0.6, 0.5, mPedra);
  caixa(0, 0, 8.25, 22.5, 0.6, 0.5, mPedra);
  caixa(-11.25, 0, 0, 0.5, 0.6, 17, mPedra);
  caixa(11.25, 0, -5.9, 0.5, 0.6, 4.7, mPedra);  // lado da ponte: mureta aberta no meio
  caixa(11.25, 0, 5.9, 0.5, 0.6, 4.7, mPedra);

  // Terraço mais alto com dois degraus
  caixa(-7.5, 0, -5, 6, 1.3, 5, mPedra);
  caixa(-4.1, 0, -5, 0.8, 0.9, 3, mPedra);
  caixa(-3.3, 0, -5, 0.8, 0.45, 3, mPedra);
  // Chaminés
  caixa(7, 0, -6, 1.2, 2.4, 1.2, mTelha);
  caixa(7, 2.4, -6, 1.5, 0.25, 1.5, mPedraEscura, false);
  caixa(-9, 1.3, -6.3, 1, 1.8, 1, mTelha);
  // Caixotes
  caixa(-9.6, 0, 6.6, 1.1, 1.1, 1.1, mMadeira);
  caixa(-8.4, 0, 6.9, 0.9, 0.9, 0.9, mMadeira);

  // Lampião a gás
  caixa(4, 0, 6.9, 0.14, 2.6, 0.14, mFerro, false);
  const chama = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mJanela);
  chama.position.set(4, 2.75, 6.9);
  cena.add(chama);
  luzAmbar(4, 2.6, 6.4);

  // ---------- Ponte de tábua e vão ----------
  caixa(12.75, -0.55, 2.2, 3.9, 0.15, 1.4, mMadeira);

  // ---------- Telhado B (mais baixo, depois do vão) ----------
  // x de 14.5 a 28.5, z de -6 a 6, piso em y = -0.8
  caixa(21.5, -30, 0, 14, 29.2, 12, mPedraEscura);
  caixa(21.5, -0.8, -6.25, 14.5, 0.6, 0.5, mPedra);
  caixa(21.5, -0.8, 6.25, 14.5, 0.6, 0.5, mPedra);
  caixa(28.75, -0.8, 0, 0.5, 0.6, 13, mPedra);
  // Torre com janela acesa
  caixa(25.5, -0.8, -3, 3.6, 9, 3.6, mPedra);
  const ponta = new THREE.Mesh(new THREE.ConeGeometry(3.1, 4.6, 4), mTelha);
  ponta.position.set(25.5, 10.5, -3); ponta.rotation.y = Math.PI / 4; ponta.castShadow = true;
  cena.add(ponta);
  const janela = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), mJanela);
  janela.position.set(23.69, 2.6, -3); janela.rotation.y = -Math.PI / 2;
  cena.add(janela);
  luzAmbar(22.6, 2.4, -3, 30, 16);
  // Lampião no telhado B
  caixa(17.5, -0.8, 5.2, 0.14, 2.6, 0.14, mFerro, false);
  const chama2 = chama.clone(); chama2.position.set(17.5, 1.95, 5.2); cena.add(chama2);
  luzAmbar(17.5, 1.8, 4.7, 22, 13);

  // ---------- Ameias (dentes da mureta) em uma peça só ----------
  const pontosAmeia = [];
  for (let x = -10.5; x <= 10.5; x += 2.1) { pontosAmeia.push([x, 0.6, -8.25], [x, 0.6, 8.25]); }
  for (let z = -6.3; z <= 6.3; z += 2.1) { pontosAmeia.push([-11.25, 0.6, z]); }
  for (const z of [-7.4, -5.3, 5.3, 7.4]) pontosAmeia.push([11.25, 0.6, z]);
  for (let x = 15.2; x <= 28; x += 2.1) { pontosAmeia.push([x, -0.2, -6.25], [x, -0.2, 6.25]); }
  for (let z = -4.2; z <= 4.2; z += 2.1) { pontosAmeia.push([28.75, -0.2, z]); }
  const ameias = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.5, 0.5), mPedra, pontosAmeia.length);
  const mtx = new THREE.Matrix4();
  pontosAmeia.forEach(([x, y, z], i) => { mtx.makeTranslation(x, y + 0.25, z); ameias.setMatrixAt(i, mtx); });
  ameias.castShadow = true; ameias.receiveShadow = true;
  cena.add(ameias);

  // ---------- Prédios vizinhos (só enfeite, sem colisão) ----------
  const rnd = sorteador(1897);
  const geoCorpo = new THREE.BoxGeometry(1, 1, 1);
  const geoTelhado = new THREE.ConeGeometry(0.72, 1, 4);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + rnd() * 0.25;
    const dist = 34 + rnd() * 34;
    const x = 8 + Math.sin(ang) * dist, z = Math.cos(ang) * dist;
    const larg = 8 + rnd() * 8, prof = 8 + rnd() * 8, topo = -3 - rnd() * 12, altT = 3 + rnd() * 4;
    const corpo = new THREE.Mesh(geoCorpo, mPedraEscura);
    corpo.scale.set(larg, 40, prof); corpo.position.set(x, topo - 20, z);
    const telhado = new THREE.Mesh(geoTelhado, mTelha);
    telhado.scale.set(larg, altT, prof); telhado.position.set(x, topo + altT / 2, z); telhado.rotation.y = Math.PI / 4;
    cena.add(corpo, telhado);
    if (i % 3 === 0) { // algumas janelas acesas ao longe
      const jan = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.3), mJanela);
      jan.position.set(x, topo - 2.5, z); jan.lookAt(8, topo - 2.5, 0);
      jan.translateZ(Math.min(larg, prof) / 2 + 0.05);
      cena.add(jan);
    }
  }
  // "Chão" lá embaixo: some na neblina
  const fundoRua = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: COR_NEBLINA }));
  fundoRua.rotation.x = -Math.PI / 2; fundoRua.position.y = -45;
  cena.add(fundoRua);

  return {
    colisores,
    // O fundo pintado anda junto com a câmera (parece infinitamente longe);
    // a sombra da lua acompanha o herói.
    atualizar(posCamera, posHeroi) {
      fundo.position.set(posCamera.x, 0, posCamera.z);
      lua.target.position.set(posHeroi.x, 0, posHeroi.z);
      lua.position.set(posHeroi.x - 10, 26, posHeroi.z + 30);
    },
  };
}

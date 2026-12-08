// Personagens: lê a configuração de personagens.json.
// Se tiver um .glb, carrega o modelo de verdade (com as animações do Mixamo).
// Se não tiver, desenha um boneco provisório feito de cápsulas, animado por código.
// Os dois têm a mesma "cara" pro resto do jogo:
//   { raiz, olhos, atualizar(dt, info), piscar(cor, forca), posMao(i, vetor) }
// info = { estado, velocidade, progresso (0..1 dentro do golpe) }
// Estados: parado, andar, correr, pular, cair, planar,
//          golpe1, golpe2, golpe3, especial, aviso, golpe, apanhou, nocaute
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { suave } from './fisica.js';

export async function criarPersonagem(cfg) {
  if (cfg.glb) {
    try {
      return await criarDeGlb(cfg);
    } catch (erro) {
      console.warn(`Não consegui carregar ${cfg.glb}; usando o boneco provisório.`, erro);
    }
  }
  return criarBoneco(cfg);
}

// ------------------------------------------------------------------
// Modelo definitivo (.glb)
// ------------------------------------------------------------------
const ACESO = 2.4; // multiplicador de cor do que é "aceso" (o mesmo de brilho.js)

async function criarDeGlb(cfg) {
  const gltf = await new GLTFLoader().loadAsync(cfg.glb);
  const raiz = new THREE.Group();
  const modelo = gltf.scene;
  modelo.scale.setScalar(cfg.escala ?? 1);
  modelo.rotation.y = cfg.giroY ?? 0;
  const materiais = [];
  modelo.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    for (const m of [].concat(o.material)) if (m.emissive && !materiais.includes(m)) materiais.push(m);
  });
  raiz.add(modelo);

  const mixer = new THREE.AnimationMixer(modelo);
  const acoes = {};
  for (const [estado, nomeClipe] of Object.entries(cfg.animacoes ?? {})) {
    const clipe = gltf.animations.find((c) => c.name.toLowerCase() === String(nomeClipe).toLowerCase());
    if (clipe) acoes[estado] = mixer.clipAction(clipe);
  }
  // Animações que tocam uma vez só e param no último quadro
  for (const e of ['golpe', 'apanhou', 'nocaute']) {
    if (acoes[e]) { acoes[e].setLoop(THREE.LoopOnce, 1); acoes[e].clampWhenFinished = true; }
  }
  let atual = null, estadoAnterior = '';

  return {
    raiz,
    olhos: null,
    atualizar(dt, info) {
      // Os golpes do jogo usam todos o clipe "golpe"; o aviso do inimigo usa o "parado".
      let e = info.estado;
      if (e === 'golpe1' || e === 'golpe2' || e === 'golpe3' || e === 'especial') e = 'golpe';
      // Estado sem clipe cai no "parado": sempre existe um quadro válido (livro de erros nº 12)
      const proxima = acoes[e] ?? acoes.parado ?? null;
      if (proxima && (proxima !== atual || (info.estado !== estadoAnterior && e === 'golpe'))) {
        proxima.reset().fadeIn(0.12).play();
        if (atual && atual !== proxima) atual.fadeOut(0.12);
        atual = proxima;
      }
      estadoAnterior = info.estado;
      mixer.update(dt);
    },
    piscar(cor, forca) {
      for (const m of materiais) { m.emissive.setHex(cor); m.emissiveIntensity = forca; }
    },
    posMao(i, v) { return v.copy(raiz.position).setY(raiz.position.y + 1.2); },
  };
}

// ------------------------------------------------------------------
// Boneco provisório
// ------------------------------------------------------------------
// Carrega a ficha recortada e pinta o fundo transparente com a cor do personagem mais
// próxima na mesma linha. Sem isso, a borda das peças pega o verde que sobrou do recorte.
async function carregarFichaSemFundo(caminho) {
  const img = await new THREE.ImageLoader().loadAsync(caminho);
  const tela = document.createElement('canvas');
  tela.width = img.width; tela.height = img.height;
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const dados = ctx.getImageData(0, 0, tela.width, tela.height), d = dados.data, W = tela.width;
  // "Miolo" = pixel do personagem longe da borda (a borda do recorte tem um halo esverdeado).
  // Tudo que não é miolo (fundo e borda) recebe a cor do miolo mais próximo na mesma linha.
  const MARGEM = 5;
  const miolo = new Uint8Array(W), de = new Int32Array(W), copia = new Uint8ClampedArray(W * 4);
  for (let y = 0; y < tela.height; y++) {
    const linha = y * W * 4;
    copia.set(d.subarray(linha, linha + W * 4));
    let seguidos = 0;
    miolo.fill(0);
    for (let x = 0; x < W; x++) {
      seguidos = copia[x * 4 + 3] > 200 ? seguidos + 1 : 0;
      if (seguidos > MARGEM * 2) miolo[x - MARGEM] = 1;
    }
    let ultimo = -1;
    for (let x = 0; x < W; x++) { if (miolo[x]) ultimo = x; de[x] = ultimo; }
    let proximo = -1;
    for (let x = W - 1; x >= 0; x--) {
      const i = linha + x * 4;
      d[i + 3] = 255;
      if (miolo[x]) { proximo = x; continue; }
      const e = de[x];
      let fonte = e;
      if (e < 0 || (proximo >= 0 && proximo - x < x - e)) fonte = proximo;
      if (fonte >= 0) { d[i] = copia[fonte * 4]; d[i + 1] = copia[fonte * 4 + 1]; d[i + 2] = copia[fonte * 4 + 2]; }
      else { d[i] = 14; d[i + 1] = 15; d[i + 2] = 20; }
    }
  }
  ctx.putImageData(dados, 0, 0);
  const tex = new THREE.CanvasTexture(tela);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// "Veste" peças do boneco com um pedaço da ficha aprovada do personagem.
// A ficha tem o personagem de frente e de costas: quem olha pra frente pega a vista
// da frente, quem olha pra trás pega a vista de costas. ret = [x0, y0, x1, y1] em pixels.
function projetarFicha(malhas, raiz, ficha, retFrente, retCostas, espelhar = false, sombraLado = 0.3) {
  raiz.updateWorldMatrix(true, true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const prontos = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const m of malhas) {
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const pos = geo.attributes.position, pontos = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      pontos[i * 3] = a.x; pontos[i * 3 + 1] = a.y; pontos[i * 3 + 2] = a.z;
      minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x);
      minY = Math.min(minY, a.y); maxY = Math.max(maxY, a.y);
    }
    prontos.push({ m, geo, pontos });
  }
  for (const { m, geo, pontos } of prontos) {
    const n = pontos.length / 3, uv = new Float32Array(n * 2), cor = new Float32Array(n * 3);
    // De lado a pintura "escorre" (ela só existe de frente e de costas): escurece as laterais pra disfarçar
    const normais = geo.attributes.normal, mn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), nv = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      nv.fromBufferAttribute(normais, i).applyMatrix3(mn).normalize();
      const f = Math.min(1, Math.max(0, (Math.abs(nv.z) - 0.12) / 0.5));
      const luz = sombraLado + (1 - sombraLado) * f * f * (3 - 2 * f);
      cor[i * 3] = cor[i * 3 + 1] = cor[i * 3 + 2] = luz;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    for (let t = 0; t < n; t += 3) {
      a.fromArray(pontos, t * 3); b.fromArray(pontos, t * 3 + 3); c.fromArray(pontos, t * 3 + 6);
      // O triângulo olha pra frente (+Z) ou pra trás?
      const frente = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) >= 0;
      const r = frente ? retFrente : retCostas;
      for (let k = 0; k < 3; k++) {
        const x = pontos[(t + k) * 3], y = pontos[(t + k) * 3 + 1];
        let u = 0.5 + ((x - minX) / (maxX - minX) - 0.5) * 0.84; // foge da borda do desenho
        if (frente === espelhar) u = 1 - u; // de costas (ou no membro do outro lado) a imagem é espelhada
        const v = (y - minY) / (maxY - minY);
        uv[(t + k) * 2] = (r[0] + u * (r[2] - r[0])) / ficha.W;
        uv[(t + k) * 2 + 1] = 1 - (r[1] + (1 - v) * (r[3] - r[1])) / ficha.H;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    m.geometry = geo;
  }
}

async function criarBoneco(cfg) {
  const c = cfg.cores;
  const materiais = [];

  // Ficha aprovada do personagem (se tiver): vira a "roupa" da cabeça, do tronco e do casaco
  let ficha = null;
  if (cfg.ficha) {
    try {
      const tex = await carregarFichaSemFundo(cfg.ficha.imagem);
      tex.anisotropy = 4;
      const novo = (extra) => {
        // Um pouco de luz própria: a pintura é escura e a cena é de noite
        // Cor acima de 1 clareia a pintura (ela é escura e a cena é de noite)
        const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, ...extra });
        m.color.setRGB(2.3, 2.3, 2.4);
        materiais.push(m);
        return m;
      };
      ficha = { tex, W: tex.image.width, H: tex.image.height, mat: novo(), matDupla: novo({ side: THREE.DoubleSide }), ...cfg.ficha };
    } catch (erro) {
      console.warn(`Não consegui carregar a ficha ${cfg.ficha.imagem}; boneco fica com cores lisas.`, erro);
    }
  }

  const mat = (cor, extra) => {
    const m = new THREE.MeshLambertMaterial({ color: cor, ...extra });
    materiais.push(m);
    return m;
  };
  const mPele = mat(c.pele), mRoupa = mat(c.roupa), mCalca = mat(c.calca);
  const mBota = mat(c.bota), mCabelo = mat(c.cabelo), mDetalhe = mat(c.detalhe);
  const mOlhos = new THREE.MeshBasicMaterial({ color: c.olhos }); // "acende" sem depender de luz
  mOlhos.color.multiplyScalar(ACESO); // cor acima de 1 = ganha halo de brilho (ver brilho.js)

  const raiz = new THREE.Group();   // origem = pés; frente = +Z
  const corpo = new THREE.Group();
  raiz.add(corpo);

  const peca = (geo, material, x, y, z, pai) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    pai.add(m);
    return m;
  };

  // Tronco (inclina na corrida, torce no golpe)
  const tronco = new THREE.Group();
  tronco.position.y = 0.95;
  corpo.add(tronco);
  const peito = peca(new THREE.CapsuleGeometry(0.2, 0.34, 6, 14), mRoupa, 0, 0.32, 0, tronco);
  peito.scale.set(1.08, 1, 0.72);
  const cintura = peca(new THREE.CylinderGeometry(0.19, 0.2, 0.2, 14), mCalca, 0, 0.02, 0, tronco);
  cintura.scale.z = 0.75;
  // Detalhe do peito (só no boneco de cores lisas): gravata / zíper
  if (!ficha) peca(new THREE.BoxGeometry(0.06, 0.26, 0.02), mDetalhe, 0, 0.36, 0.145, tronco);
  if (cfg.capa && !ficha) {
    // Saia do sobretudo
    const saia = peca(new THREE.CylinderGeometry(0.2, 0.3, 0.55, 10, 1, true),
      mat(c.roupa, { side: THREE.DoubleSide }), 0, -0.2, 0, tronco);
    saia.scale.z = 0.8;
  }

  // Cabeça
  const cabeca = new THREE.Group();
  cabeca.position.y = 0.73;
  tronco.add(cabeca);
  peca(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 8), mPele, 0, -0.1, 0, cabeca);
  let cranio = null;
  if (ficha) {
    // Cabeça inteira (rosto, cabelo, orelhas) vem da ficha, na proporção do desenho
    const r = ficha.frente.cabeca, larg = ficha.cabecaLargura ?? 0.25, alt = larg * (r[3] - r[1]) / (r[2] - r[0]);
    cranio = peca(new THREE.SphereGeometry(0.5, 22, 18), ficha.mat, 0, -0.1 + alt / 2, 0, cabeca);
    cranio.scale.set(larg, alt, larg * 0.92);
  } else {
    peca(new THREE.SphereGeometry(0.13, 14, 12), mPele, 0, 0.02, 0, cabeca).scale.y = 1.12;
    const cabelo = peca(new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mCabelo, 0, 0.035, -0.012, cabeca);
    cabelo.scale.y = 1.1;
    if (cfg.orelhasPontudas) {
      for (const lado of [1, -1]) {
        const orelha = peca(new THREE.ConeGeometry(0.03, 0.12, 6), mPele, lado * 0.135, 0.07, 0, cabeca);
        orelha.rotation.z = -lado * 0.5;
      }
    }
  }
  // Olhos acesos: no boneco liso ficam sempre; com ficha só aparecem quando mandam (Modo Fúria)
  const alturaOlhos = ficha ? (ficha.olhosAltura ?? 0.05) : 0.035, frenteOlhos = ficha ? (ficha.cabecaLargura ?? 0.25) * 0.44 : 0.118;
  const olhos = [1, -1].map((lado) => {
    const o = peca(new THREE.SphereGeometry(0.022, 6, 6), mOlhos, lado * 0.045, alturaOlhos, frenteOlhos, cabeca);
    o.castShadow = false; o.visible = !ficha;
    return o;
  });

  // Braços: ombro → cotovelo → mão (+ garras vermelhas, se o personagem tiver)
  const mGarra = new THREE.MeshBasicMaterial({ color: c.garras ?? 0xff2a2a });
  mGarra.color.multiplyScalar(ACESO);
  const bracos = [];
  for (const lado of [1, -1]) {
    const ombro = new THREE.Group();
    ombro.position.set(lado * 0.265, 0.5, 0);
    tronco.add(ombro);
    const pecas = [peca(new THREE.CapsuleGeometry(0.072, 0.2, 4, 10), mRoupa, 0, -0.15, 0, ombro)];
    const cotovelo = new THREE.Group();
    cotovelo.position.y = -0.3;
    ombro.add(cotovelo);
    pecas.push(peca(new THREE.CapsuleGeometry(0.064, 0.18, 4, 10), mRoupa, 0, -0.13, 0, cotovelo));
    const mao = peca(new THREE.SphereGeometry(0.058, 10, 8), mPele, 0, -0.3, 0, cotovelo);
    mao.scale.set(0.85, 1.25, 0.7);
    pecas.push(mao);
    let garras = null;
    if (cfg.garras) {
      garras = new THREE.Group();
      garras.position.y = -0.33;
      cotovelo.add(garras);
      for (const dx of [-0.04, 0, 0.04]) {
        const g = peca(new THREE.ConeGeometry(0.016, 0.24, 5), mGarra, dx, -0.1, 0.01, garras);
        g.rotation.x = Math.PI; g.castShadow = false;
      }
      garras.scale.setScalar(0.001);
    }
    bracos.push({ lado, ombro, cotovelo, mao, garras, pecas });
  }

  // Pernas: quadril → joelho → bota
  const pernas = [];
  for (const lado of [1, -1]) {
    const quadril = new THREE.Group();
    quadril.position.set(lado * 0.105, 0.95, 0);
    corpo.add(quadril);
    const pecas = [peca(new THREE.CapsuleGeometry(0.088, 0.28, 4, 10), mCalca, 0, -0.22, 0, quadril)];
    const joelho = new THREE.Group();
    joelho.position.y = -0.46;
    quadril.add(joelho);
    pecas.push(peca(new THREE.CapsuleGeometry(0.074, 0.26, 4, 10), mCalca, 0, -0.2, 0, joelho));
    const bota = peca(new THREE.BoxGeometry(0.14, 0.12, 0.28), mBota, 0, -0.43, 0.045, joelho);
    pernas.push({ lado, quadril, joelho, pecas, bota });
  }

  // Capa do Vlad: balança com a velocidade e abre pra planar
  let capa = null, casacoLongo = null;
  if (cfg.capa && ficha) {
    // Com a ficha: é o próprio sobretudo comprido do desenho, aberto na frente
    capa = new THREE.Group();
    capa.position.set(0, 0.05, 0);
    tronco.add(capa);
    const abertura = 1.5;
    casacoLongo = peca(new THREE.CylinderGeometry(0.215, 0.43, 0.8, 18, 4, true, abertura / 2, Math.PI * 2 - abertura),
      ficha.matDupla, 0, -0.4, 0, capa);
    casacoLongo.scale.z = 0.82;
  } else if (cfg.capa) {
    capa = new THREE.Group();
    capa.position.set(0, 0.6, -0.15);
    tronco.add(capa);
    // Recorte da capa: estreita no ombro, larga embaixo, com pontas de asa de morcego
    const molde = new THREE.Shape();
    molde.moveTo(-0.2, 0.6); molde.lineTo(0.2, 0.6); molde.lineTo(0.34, -0.6);
    molde.quadraticCurveTo(0.25, -0.44, 0.17, -0.56);
    molde.quadraticCurveTo(0.085, -0.42, 0, -0.54);
    molde.quadraticCurveTo(-0.085, -0.42, -0.17, -0.56);
    molde.quadraticCurveTo(-0.25, -0.44, -0.34, -0.6);
    molde.closePath();
    const geo = new THREE.ShapeGeometry(molde, 5);
    const fora = peca(geo, mat(c.capaFora), 0, -0.6, 0, capa);
    fora.rotation.y = Math.PI; // lado de fora olha pra trás
    peca(geo, mat(c.capaDentro), 0, -0.6, 0.004, capa);
  }

  // Veste as peças com a ficha (na pose de descanso, antes de qualquer animação)
  if (ficha) {
    projetarFicha([cranio], raiz, ficha, ficha.frente.cabeca, ficha.costas.cabeca, false, 0.6);
    peito.material = ficha.mat; cintura.material = ficha.mat;
    projetarFicha([peito, cintura], raiz, ficha, ficha.frente.tronco, ficha.costas.tronco);
    if (casacoLongo) projetarFicha([casacoLongo], raiz, ficha, ficha.frente.saia, ficha.costas.saia);
    // Braços: põe na mesma abertura do desenho, veste (manga + mão) e volta pro lugar
    if (ficha.frente.braco) {
      for (const b of bracos) {
        b.ombro.rotation.z = b.lado * (ficha.bracoAbre ?? 0.28);
        for (const m of b.pecas) m.material = ficha.mat;
        projetarFicha(b.pecas, raiz, ficha, ficha.frente.braco, ficha.costas.braco, b.lado < 0);
        b.ombro.rotation.z = 0;
      }
    }
    // Pernas (calça + cano da bota)
    if (ficha.frente.perna) {
      for (const p of pernas) {
        for (const m of p.pecas) m.material = ficha.mat;
        projetarFicha(p.pecas, raiz, ficha, ficha.frente.perna, ficha.costas.perna, p.lado < 0);
      }
    }
  }
  const garraMinima = ficha && cfg.garras ? 0.32 : 0.001; // unhas vermelhas sempre à mostra, como na ficha

  // Valores das juntas: "alvo" é pra onde vão; "agora" é onde estão
  const agora = { pernaE: 0, pernaD: 0, joelhoE: 0, joelhoD: 0, bracoE: 0, bracoD: 0, cotovelo: 0.25,
    abre: 0.08, inclina: 0, torce: 0, deita: 0, garra: 0, sobe: 0, capa: 0.12, capaAbre: 1 };
  const alvo = { ...agora };
  let fase = 0, tempo = 0;
  const mistura = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

  return {
    raiz,
    olhos: mOlhos,

    atualizar(dt, info) {
      tempo += dt;
      const e = info.estado;
      const p = info.progresso ?? 0;
      let rapidez = 12; // quão depressa as juntas chegam no alvo

      // Posição de descanso
      alvo.pernaE = alvo.pernaD = alvo.joelhoE = alvo.joelhoD = 0;
      alvo.bracoE = alvo.bracoD = 0;
      alvo.cotovelo = 0.25; alvo.abre = 0.08; alvo.inclina = 0; alvo.torce = 0; alvo.deita = 0; alvo.garra = 0;
      alvo.sobe = Math.sin(tempo * 2.2) * 0.008;
      alvo.capa = 0.12 + Math.min(info.velocidade / 7, 1) * 0.8;
      alvo.capaAbre = 1;

      if (e === 'andar' || e === 'correr') {
        const corre = e === 'correr';
        fase += dt * (corre ? 12.5 : 7.5);
        const s = Math.sin(fase), amp = corre ? 0.95 : 0.5;
        alvo.pernaE = s * amp;           alvo.pernaD = -s * amp;
        alvo.joelhoE = Math.max(0, Math.cos(fase)) * amp * 1.2;
        alvo.joelhoD = Math.max(0, -Math.cos(fase)) * amp * 1.2;
        alvo.bracoE = -s * amp * 0.85;   alvo.bracoD = s * amp * 0.85;
        alvo.cotovelo = corre ? 1.1 : 0.4;
        alvo.inclina = corre ? 0.24 : 0.06;
        alvo.sobe = Math.abs(Math.cos(fase)) * (corre ? 0.06 : 0.03);
        rapidez = 22;
      } else if (e === 'pular') {
        alvo.pernaE = -0.7; alvo.joelhoE = 1.2; alvo.pernaD = 0.25; alvo.joelhoD = 0.35;
        alvo.bracoE = -1.5; alvo.bracoD = -1.2; alvo.cotovelo = 0.5; alvo.inclina = 0.1;
      } else if (e === 'cair') {
        alvo.pernaE = -0.3; alvo.joelhoE = 0.6; alvo.pernaD = 0.15; alvo.joelhoD = 0.3;
        alvo.abre = 0.9; alvo.cotovelo = 0.3; alvo.capa = 1.5;
      } else if (e === 'planar') {
        // Corpo deitado pra frente, braços abertos, capa esticada feito asa
        alvo.pernaE = 0.45; alvo.pernaD = 0.6; alvo.joelhoE = 0.2; alvo.joelhoD = 0.35;
        alvo.abre = 1.4; alvo.cotovelo = 0.1; alvo.inclina = 0.75;
        alvo.capa = 1.05 + Math.sin(tempo * 9) * 0.05; alvo.capaAbre = 3.1;
      } else if (e === 'golpe1' || e === 'golpe2') {
        // Garra de um lado, depois do outro: o braço vem de trás e rasga pra frente
        const q = p * 2.4, lado = e === 'golpe1' ? 1 : -1;
        const bate = mistura(0.7, -1.9, q), outro = 0.5;
        alvo.bracoD = lado > 0 ? bate : outro;
        alvo.bracoE = lado > 0 ? outro : bate;
        alvo.torce = lado * mistura(-0.6, 0.7, q);
        alvo.cotovelo = 0.35; alvo.abre = 0.3; alvo.inclina = 0.18; alvo.garra = 1;
        alvo.pernaE = -0.35 * lado; alvo.pernaD = 0.35 * lado;
        rapidez = 32;
      } else if (e === 'golpe3') {
        // Golpe final: as duas garras de cima pra baixo
        const q = p * 2.2;
        alvo.bracoE = alvo.bracoD = mistura(-2.9, -0.6, q);
        alvo.inclina = mistura(-0.15, 0.5, q);
        alvo.abre = 0.25; alvo.cotovelo = 0.2; alvo.garra = 1.25;
        alvo.pernaE = -0.55; alvo.pernaD = 0.45; alvo.joelhoE = 0.5;
        rapidez = 32;
      } else if (e === 'especial') {
        // Garras de fogo: mergulho pra frente com os dois braços
        alvo.bracoE = alvo.bracoD = -1.55; alvo.abre = 0.4; alvo.cotovelo = 0.1;
        alvo.inclina = 0.6; alvo.garra = 1.6; alvo.capa = 1.45;
        alvo.pernaE = -0.6; alvo.pernaD = 0.55; alvo.joelhoD = 0.4;
        rapidez = 30;
      } else if (e === 'aviso') {
        // Inimigo avisando: levanta os braços antes de bater
        alvo.bracoE = alvo.bracoD = -2.8; alvo.cotovelo = 0.7; alvo.inclina = -0.2; alvo.abre = 0.3;
        rapidez = 16;
      } else if (e === 'golpe') {
        alvo.bracoE = alvo.bracoD = mistura(-2.8, -0.6, p * 2.5);
        alvo.inclina = 0.45; alvo.cotovelo = 0.2;
        rapidez = 32;
      } else if (e === 'apanhou') {
        alvo.inclina = -0.45; alvo.abre = 0.8; alvo.bracoE = 0.3; alvo.bracoD = 0.5; alvo.pernaE = -0.3;
        rapidez = 28;
      } else if (e === 'nocaute') {
        alvo.deita = 1; alvo.abre = 1.2; alvo.pernaE = -0.2; alvo.pernaD = 0.15; alvo.capa = 0.05;
        rapidez = 7;
      }

      for (const k in agora) agora[k] = suave(agora[k], alvo[k], rapidez, dt);

      corpo.position.y = agora.sobe + agora.deita * 0.14;
      corpo.rotation.x = -agora.deita * 1.45;
      tronco.rotation.set(agora.inclina, agora.torce, 0);
      pernas[0].quadril.rotation.x = agora.pernaE;  pernas[0].joelho.rotation.x = agora.joelhoE;
      pernas[1].quadril.rotation.x = agora.pernaD;  pernas[1].joelho.rotation.x = agora.joelhoD;
      bracos[0].ombro.rotation.set(agora.bracoE, 0, agora.abre);
      bracos[1].ombro.rotation.set(agora.bracoD, 0, -agora.abre);
      bracos[0].cotovelo.rotation.x = -agora.cotovelo;
      bracos[1].cotovelo.rotation.x = -agora.cotovelo;
      for (const b of bracos) if (b.garras) b.garras.scale.setScalar(Math.max(garraMinima, agora.garra));
      if (capa) {
        if (casacoLongo) {
          capa.rotation.x = (agora.capa - agora.inclina * 0.5) * 0.6;
          capa.scale.x = 1 + (agora.capaAbre - 1) * 0.6;
        } else {
          capa.rotation.x = agora.capa - agora.inclina * 0.5;
          capa.scale.x = agora.capaAbre;
        }
      }
    },

    // Brilho no corpo todo (aviso do inimigo, flash de quem apanhou).
    // Força zero = volta pro brilho normal da peça.
    piscar(cor, forca) {
      for (const m of materiais) {
        const base = m.userData.base;
        if (forca <= 0 && base) { m.emissive.setHex(base.cor); m.emissiveIntensity = base.forca; }
        else if (base) { m.emissive.setHex(cor); m.emissiveIntensity = Math.max(base.forca, forca * 1.6); }
        else { m.emissive.setHex(cor); m.emissiveIntensity = forca; }
      }
    },

    // Liga/desliga os olhos acesos (Modo Fúria)
    mostrarOlhos(liga) { for (const o of olhos) o.visible = liga || !ficha; },

    // Posição da mão no mundo (pra soltar faísca e rastro)
    posMao(i, v) {
      raiz.updateWorldMatrix(true, true);
      return bracos[i].mao.getWorldPosition(v);
    },
  };
}

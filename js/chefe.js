// Luta de chefe dentro do mundo 3D, com os personagens em "figuras": as poses aprovadas do jogo 2D
// viram cartões em pé no telhado, e a luta acontece numa linha, com a câmera de lado (como no 2D).
// A conta da luta é a mesma do Torneio de Chefes (jogo-2d/index.html): medidas em "unidades do 2D"
// (o herói tem 250 de altura). Só o desenho muda: aqui quem desenha é o Three.js.
import * as THREE from 'three';

const som = (nome) => window.Som?.tocar(nome);
export const U = 1.8 / 250;       // 1 unidade do 2D em metros (herói de 250 = 1,80 m)
const MUNDO_L = 1376, CHAO = 496;  // largura da arena e altura do chão, em unidades do 2D
const GRAVIDADE = 2500, FORCA_PULO = 930;
const QUER_NADA = { dir: 0, pular: false, segurandoPulo: false, bater: false };
const TINTA = new THREE.Color(0.8, 0.84, 0.97); // as figuras levam um leve azul da noite
const ESTADOS_BLINDADOS = ['aviso', 'ataque', 'sumir'];
const VIDA_DA_FURIA = 0.4;          // fração da vida do Vlad que liga a fúria do Aleksei (igual ao piloto)
const GOLPES_PRO_ESPECIAL = 6;      // golpes acertados pra encher a barra do especial

// ---------- Elenco (igual ao do 2D; cada pose é um PNG de assets/poses/<pasta>/) ----------
export const ELENCO = {
  vlad: {
    nome: 'Vlad', pasta: 'vlad', altura: 250, olha: 1, vel: 330, vida: 6,
    poses: { guarda: {}, andar1: {}, andar2: {}, garra: {}, apanhou: { k: 1.3 }, nocaute: { k: 1.25 }, planar: { k: 1.3 }, garras_fogo: { k: 1.3 } },
    andar: ['andar1', 'andar2'], noAr: 'guarda', planar: 'planar',
    golpe: { pose: 'garra', dur: 0.32, alcance: 165, dano: 1, cor: [1, 0.24, 0.2] },
    // Especial: rajada de garras de fogo. 3 arranhões seguidos que entram até no meio do ataque do chefe ("fura")
    especial: { tipo: 'rajada', nome: 'GARRAS DE FOGO', pose: 'garras_fogo', dur: 0.8, alcance: 215, dano: 1, golpes: 3, fura: true, avanco: 430, cor: [1, 0.43, 0.12] },
  },
  aleksei: {
    nome: 'Aleksei', pasta: 'aleksei', altura: 250, olha: 1, vel: 330, vida: 6,
    poses: { guarda: {}, andar1: {}, andar2: {}, soco: {}, apanhou: {}, nocaute: {}, furia: {} },
    andar: ['andar1', 'andar2'], noAr: 'andar1', planar: null,
    golpe: { pose: 'soco', dur: 0.3, alcance: 160, dano: 1, cor: [1, 0.94, 0.78] },
    // Modo Fúria (como no piloto: liga quando a vida do Vlad fica baixa): mais rápido e soco em dobro
    especial: { tipo: 'furia', nome: 'MODO FÚRIA', pose: 'furia', dur: 0.55, tempo: 6 }, // quando ele é o herói do jogador
    golpeFuria: { pose: 'soco', dur: 0.22, alcance: 170, dano: 2, cor: [1, 0.86, 0.24] }, velFuria: 1.3, poseFuria: 'furia',
  },
  dimitri: { // o gato ajudante: não é lutador, tem cabeça própria mais abaixo
    nome: 'Dimitri', pasta: 'dimitri', altura: 100, base: 'parado', olha: 1, vel: 460,
    poses: { parado: {}, correndo: {}, bote: {}, pulo: {}, poder: {} },
    arranhao: { dano: 1, cadaQuanto: 7, cor: [1, 0.6, 0.16] },
    raio: { dano: 3, dur: 1.15, enche: 15, cor: [1, 0.16, 0.16] }, // enche = segundos pra barra encher sozinha
  },
  // Chefes. Cada golpe tem "aviso" (segundos de "!" antes) e, se quiser, "poseAviso".
  // escolher(dist, ia) = que golpe ele decide dar (null = continua andando até o herói)
  lobisomem: {
    nome: 'Lobisomem', artigo: 'o', pasta: 'lobisomem', altura: 300, olha: -1, vel: 240, vida: 14,
    poses: { guarda: {}, andar: {}, garrada: {}, bote: {}, uivo: {}, nocaute: {} },
    andar: ['andar', 'guarda'], noAr: 'bote', planar: null,
    golpe: { pose: 'garrada', dur: 0.45, alcance: 200, dano: 1, cor: [1, 0.94, 0.78], aviso: 0.6 },
    bote: { pose: 'bote', dur: 1.2, alcance: 150, dano: 2, cor: [1, 0.94, 0.78], salto: [640, 620], continuo: true, aviso: 0.8, poseAviso: 'uivo' },
    escolher(dist, ia) { return dist <= 205 ? this.golpe : (ia.t > 1.5 && dist > 300 && dist < 600 ? this.bote : null); },
    revide(dist) { return dist < 260 ? this.golpe : this.bote; },
    dica: '! vermelho? Saia de perto!',
  },
  edward: {
    nome: 'Conde Edward', artigo: 'o', pasta: 'edward', altura: 290, olha: -1, vel: 200, vida: 16,
    poses: { guarda: {}, andar: {}, garra: {}, amuleto: {}, capa: {}, derrotado: {} },
    andar: ['andar', 'guarda'], noAr: 'guarda', planar: null, poseCaido: 'derrotado',
    golpe: { pose: 'garra', dur: 0.5, alcance: 235, dano: 1, cor: [1, 0.94, 0.78], aviso: 0.55, avanco: 330 },
    // Amuleto: solta uma bola vermelha que vem pelo chão. O jeito de escapar é pular.
    tiro: { tipo: 'tiro', pose: 'amuleto', dur: 0.5, dano: 1, cor: [1, 0.16, 0.24], aviso: 0.7, poseAviso: 'amuleto', vel: 560, raio: 30 },
    // Capa: some e reaparece atrás do herói, já preparando a garra
    sumir: { tipo: 'sumir', pose: 'capa', dur: 0.8 },
    escolher(dist, ia) {
      if (dist <= 235) return this.golpe;
      if (ia.t > 1.1) return (ia.vez++ % 2 === 0 && dist > 300) ? this.tiro : this.sumir;
      return null;
    },
    revide() { return this.sumir; },
    dica: 'Bola vermelha? PULE!',
  },
  forma_final: {
    nome: 'Forma Final', artigo: 'a', pasta: 'forma_final', prefixo: 'ff', base: 'parado', altura: 340, olha: 1, vel: 170, vida: 20, corpo: 150,
    poses: { parado: {}, voando: {}, mergulho: {}, grito: {}, derrotado: {} },
    andar: ['parado'], noAr: 'voando', planar: null, poseCaido: 'derrotado', poseEntrada: 'grito', descanso: 1.2,
    // Mergulho: sobe voando, marca um círculo vermelho no chão e cai em cima. Escapar = sair do círculo.
    mergulho: { tipo: 'mergulho', pose: 'mergulho', dur: 0.35, alcance: 170, dano: 2, cor: [1, 0.47, 0.24], aviso: 1.0, poseAviso: 'voando', altura: 120 },
    // Grito: onda vermelha pelo chão. Escapar = pular.
    grito: { tipo: 'tiro', pose: 'grito', dur: 0.6, dano: 1, cor: [1, 0.24, 0.47], aviso: 0.75, poseAviso: 'grito', vel: 480, raio: 40 },
    escolher(dist, ia) {
      if (ia.t > 0.9 || (dist <= 220 && ia.t > 0.35)) return ia.vez++ % 2 === 0 ? this.mergulho : this.grito;
      return null;
    },
    revide(dist, ia) { return ia.vez++ % 2 === 0 ? this.mergulho : this.grito; },
    dica: 'Círculo no chão? Saia! Onda? PULE!',
  },
};

// Carrega as poses de um personagem como texturas e calcula o tamanho de cada uma no mundo
async function carregarPersonagem(id) {
  const cfg = ELENCO[id];
  if (cfg.pronto) return;
  const carregador = new THREE.TextureLoader(), nomes = Object.keys(cfg.poses);
  const texs = await Promise.all(nomes.map((n) => carregador.loadAsync(`assets/poses/${cfg.pasta}/${cfg.prefixo ?? cfg.pasta}_${n}.png`)));
  const pxPorUnidade = texs[nomes.indexOf(cfg.base ?? 'guarda')].image.height / cfg.altura; // a pose de base define o tamanho
  nomes.forEach((n, i) => {
    const pose = cfg.poses[n], tex = texs[i], k = (pose.k ?? 1) / pxPorUnidade;
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    pose.tex = tex; pose.l = tex.image.width * k; pose.a = tex.image.height * k; // tamanho em unidades do 2D
  });
  cfg.pronto = true;
}

// Um cartão em pé, com o pé no meio da base (o mesmo pra todo mundo; cada um tem o seu material)
const CARTAO = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const DISCO = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);

// ---------- Lutador: serve pro herói, pro parceiro e pros chefes ----------
class Lutador {
  constructor(id, x, lado, grupo, fundo) {
    this.cfg = ELENCO[id];
    this.x = x; this.y = CHAO; this.vx = 0; this.vy = 0;
    this.lado = lado;          // 1 = olhando pra direita da tela
    this.noChao = true;
    this.acao = null;          // { tipo: 'golpe' | 'apanhou' | 'pose', t, dur, ... }
    this.relogio = 0;
    this.andando = false; this.planando = false;
    this.clarao = 0;           // pisca claro quando apanha
    this.pose = this.cfg.base ?? 'guarda';
    this.vida = this.cfg.vida;
    this.invencivel = 0; this.caido = false;
    this.poseExtra = null; this.treme = 0;
    this.alfa = 1; this.semGravidade = false;
    this.golpeQueAcertou = null;
    this.furia = false;        // Modo Fúria ligado (só quem tem golpeFuria)
    // Desenho: cartão + sombra redonda no chão. "fundo" afasta um pouco da câmera pra um não piscar no outro
    this.fundo = fundo;
    this.material = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, fog: false });
    this.cartao = new THREE.Mesh(CARTAO, this.material);
    this.cartao.rotation.y = Math.PI; // de frente pra câmera da luta (que olha pro +z)
    this.sombra = new THREE.Mesh(DISCO, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
    grupo.add(this.sombra, this.cartao);
  }

  bater(golpe) {
    if (this.acao || this.caido) return;
    golpe ??= this.furia && this.cfg.golpeFuria ? this.cfg.golpeFuria : this.cfg.golpe;
    this.acao = { tipo: 'golpe', t: 0, dur: golpe.dur, bateu: false, golpe, dados: 0 };
    som(golpe.tipo === 'rajada' ? 'fogo' : 'ar');
    if (golpe.salto) { this.vx = this.lado * golpe.salto[0]; this.vy = -golpe.salto[1]; this.noChao = false; }
    else this.vx = this.lado * (golpe.avanco ?? 260); // passinho pra frente no golpe
  }

  levarGolpe(lado, forca) {
    this.clarao = 0.14;
    this.vx = lado * forca;
    this.acao = { tipo: 'apanhou', t: 0, dur: 0.28 }; // troca o estado na hora (livro de erros nº 12)
  }

  // quer = { dir: -1..1, pular: apertou agora, segurandoPulo, bater: apertou agora }. Devolve quem o golpe acertou.
  atualizar(dt, quer, alvo) {
    this.relogio += dt;
    this.clarao = Math.max(0, this.clarao - dt);
    this.invencivel = Math.max(0, this.invencivel - dt);
    if (this.caido) { quer = QUER_NADA; if (this.acao?.tipo === 'golpe') this.acao = null; }
    const travado = this.acao?.tipo === 'apanhou' || this.acao?.tipo === 'pose';

    if (!travado && quer.bater) this.bater();

    this.andando = !travado && !this.acao && quer.dir !== 0;
    if (this.andando) { this.vx = quer.dir * this.cfg.vel * (this.furia ? this.cfg.velFuria ?? 1 : 1); this.lado = quer.dir > 0 ? 1 : -1; }
    else if (!(this.acao?.golpe?.salto && !this.noChao)) this.vx *= Math.pow(0.0008, dt); // freia; no meio do bote não

    if (!travado && quer.pular && this.noChao) { this.vy = -FORCA_PULO; this.noChao = false; som('pulo'); }
    this.planando = !this.noChao && !!this.cfg.planar && quer.segurandoPulo && this.vy > 0 && !this.acao;

    this.x = Math.max(70, Math.min(MUNDO_L - 70, this.x + this.vx * dt));
    if (!this.semGravidade) {
      this.vy += GRAVIDADE * dt;
      if (this.planando && this.vy > 150) this.vy = 150;
      this.y += this.vy * dt;
      if (this.y >= CHAO) { this.y = CHAO; this.vy = 0; this.noChao = true; }
    }

    let acertou = null;
    if (this.acao) {
      const a = this.acao;
      a.t += dt;
      if (a.tipo === 'golpe' && !a.bateu) {
        const g = a.golpe, d = (alvo.x - this.x) * this.lado;
        const perto = d > -30 && d < g.alcance + (alvo.cfg.corpo ?? 105) - 105 && Math.abs(alvo.y - this.y) < 170;
        if (g.continuo) { // bote: vale durante o voo todo, até pegar
          if (a.t >= 0.12 && perto) { a.bateu = true; acertou = alvo; }
        } else if (g.golpes) { // rajada: vários arranhões espalhados pelo golpe
          if (a.t >= a.dur * (0.22 + 0.5 * a.dados / (g.golpes - 1))) {
            if (++a.dados >= g.golpes) a.bateu = true;
            if (perto) acertou = alvo;
          }
        } else if (a.t >= a.dur * 0.4) { a.bateu = true; if (perto) acertou = alvo; }
      }
      if (acertou) this.golpeQueAcertou = a.golpe;
      if (a.t >= a.dur || (a.golpe?.salto && this.noChao && a.t > 0.15)) this.acao = null;
    }

    // Pose: sempre uma pose que existe (livro de erros nº 12)
    const c = this.cfg;
    let pose = c.base ?? 'guarda';
    if (this.caido) pose = c.poseCaido ?? 'nocaute';
    else if (this.acao?.tipo === 'golpe') pose = this.acao.golpe.pose;
    else if (this.acao?.tipo === 'pose') pose = this.acao.pose;
    else if (this.poseExtra) pose = this.poseExtra;
    else if (this.acao?.tipo === 'apanhou') pose = c.poses.apanhou ? 'apanhou' : 'guarda';
    else if (!this.noChao) pose = this.planando ? c.planar : c.noAr;
    else if (this.andando) pose = c.andar[Math.floor(this.relogio / 0.17) % c.andar.length];
    this.pose = c.poses[pose] ? pose : (c.base ?? 'guarda');
    return acertou;
  }

  // Põe o cartão e a sombra no lugar certo do mundo 3D
  desenhar(luta) {
    const c = this.cfg, pose = c.poses[this.pose];
    // Animação por código: respira parado, balança andando, estica no golpe
    let ex = 1, ey = 1, sobe = 0, gira = 0;
    if (this.caido) { /* deitado: sem animação */ }
    else if (this.acao?.tipo === 'golpe') { const p = this.acao.t / this.acao.dur; ex = 1 + Math.sin(p * Math.PI) * 0.07; }
    else if (this.acao?.tipo === 'apanhou') gira = 0.1 * this.lado;
    else if (this.andando && this.noChao) sobe = Math.abs(Math.sin(this.relogio * 18.5)) * 5;
    else if (this.noChao) ey = 1 + Math.sin(this.relogio * 2.6) * 0.012;
    const treme = this.treme > 0 ? Math.sin(this.relogio * 70) * 4 : 0;

    const m = this.cartao;
    if (this.material.map !== pose.tex) { this.material.map = pose.tex; this.material.needsUpdate = true; }
    luta.ponto(this.x + treme, this.y - sobe, m.position);
    m.position.z += this.fundo;
    m.scale.set(pose.l * U * ex * this.lado * c.olha, pose.a * U * ey, 1);
    m.rotation.z = gira;
    // Claro quando apanha (acima de 1 = ganha halo do brilho); piscando enquanto não pode apanhar
    if (this.clarao > 0) this.material.color.setScalar(1 + this.clarao * 12); else this.material.color.copy(TINTA);
    const pisca = this.invencivel > 0 && !this.caido && Math.floor(this.relogio * 14) % 2 ? 0.55 : 1;
    this.material.opacity = this.alfa * pisca;
    this.material.alphaTest = 0.3 * this.material.opacity; // sumindo na capa: o recorte acompanha
    m.visible = this.alfa > 0.02;

    // Sombra: encolhe quando ele sobe
    const s = Math.max(0.45, 1 - (CHAO - this.y) / 500) * c.altura * 0.26 * U;
    luta.ponto(this.x, CHAO, this.sombra.position);
    this.sombra.position.y += 0.025; this.sombra.position.z += this.fundo;
    this.sombra.scale.set(s, 1, s * 0.45);
    this.sombra.material.opacity = 0.4 * this.alfa;
  }
}

// ---------- A luta ----------
export class LutaDeChefe {
  // fx = { clarao(forca), lento(segundos) } pra tela; efeitos = faíscas do piloto
  constructor(cena, camera, efeitos, fx) {
    this.camera = camera; this.efeitos = efeitos; this.fx = fx;
    this.centro = new THREE.Vector3(0, 0, 2); // meio da arena no telhado: uma faixa livre, de x = -5 a 5
    this.grupo = new THREE.Group(); this.grupo.visible = false;
    cena.add(this.grupo);
    this.ativa = false;
    this.fim = null; this.fimT = 0;           // 'vitoria' | 'derrota'
    this.tremor = 0; this.pausa = 0; this.lento = 0; this.tempo = 0;
    this.ia = { estado: 'chegar', t: 0, golpe: null, seguidas: 0, vez: 0, alvoX: 0, x0: 0, y0: 0, trocou: false, pegou: false };
    this.querHeroi = { dir: 0, pular: false, segurandoPulo: false, bater: false };
    this.querChefe = { dir: 0, pular: false, segurandoPulo: false, bater: false };
    this.querParceiro = { dir: 0, pular: false, segurandoPulo: false, bater: false };
    this.esperaParceiro = 0;
    this.especial = 0; this.raio = 0;         // barras de 0 a 1: especial do Vlad e Raio Vermelho do Dimitri
    this.recado = null;                       // nome do especial pra tela mostrar (o main lê e apaga)
    this.gato = { x: 300, y: CHAO, lado: 1, estado: 'seguir', t: 0, pose: 'parado', espera: 2, x0: 0, y0: 0, relogio: 0, acertou: false };
    this.camX = MUNDO_L / 2;
    this._p = new THREE.Vector3(); this._olho = new THREE.Vector3();
    this.lutadores = [];

    // Aviso do ataque: "!" vermelho em cima do chefe (cor acima de 1 = ganha halo)
    const tela = document.createElement('canvas'); tela.width = tela.height = 128;
    const c2 = tela.getContext('2d');
    c2.fillStyle = '#ff2a2a'; c2.strokeStyle = '#fff'; c2.lineWidth = 9;
    c2.beginPath(); c2.arc(64, 64, 54, 0, Math.PI * 2); c2.fill(); c2.stroke();
    c2.fillStyle = '#fff'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    c2.font = '900 84px -apple-system, Helvetica, Arial'; c2.fillText('!', 64, 70);
    const tex = new THREE.CanvasTexture(tela); tex.colorSpace = THREE.SRGBColorSpace;
    this.aviso = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5), depthTest: false, fog: false }));
    this.aviso.renderOrder = 6; this.aviso.visible = false;
    cena.add(this.aviso);

    // Dimitri: um cartão e uma sombra só dele (ficam fora do grupo dos lutadores, que é refeito a cada luta)
    this.gatoMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, fog: false, color: TINTA });
    this.gatoCartao = new THREE.Mesh(CARTAO, this.gatoMat); this.gatoCartao.rotation.y = Math.PI;
    this.gatoSombra = new THREE.Mesh(DISCO, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false, fog: false }));
    // Auras (brilho redondo feito no código): amarela da fúria, vermelha do gato e do ponto onde o raio bate
    const telaAura = document.createElement('canvas'); telaAura.width = telaAura.height = 128;
    const ca = telaAura.getContext('2d'), grad = ca.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    ca.fillStyle = grad; ca.fillRect(0, 0, 128, 128);
    const texAura = new THREE.CanvasTexture(telaAura);
    const novaAura = (r, g, b) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texAura, color: new THREE.Color(r, g, b), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
      s.visible = false; return s;
    };
    // Tiros dos chefes (bola do amuleto): vêm pelo chão, o herói escapa pulando
    this.tiros = Array.from({ length: 4 }, () => ({ vivo: false, x: 0, vx: 0, golpe: null, bola: novaAura(2.6, 0.25, 0.3), miolo: novaAura(3, 2.2, 2.2) }));
    this.auraFuria = novaAura(1.6, 1.25, 0.2); this.auraGato = novaAura(1.8, 0.15, 0.15); this.auraRaio = novaAura(2.2, 0.4, 0.3);
    // O Raio Vermelho: duas faixas (vermelha grossa e miolo claro), cores acima de 1 pra ganhar halo
    const faixa = (r, g, b, alfa) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      color: new THREE.Color(r, g, b), transparent: true, opacity: alfa, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.raioFora = faixa(2.4, 0.15, 0.15, 0.75); this.raioMiolo = faixa(3, 2.5, 2.3, 0.95);
    this.raioFora.visible = this.raioMiolo.visible = false;
    this.extras = new THREE.Group(); this.extras.visible = false;
    this.extras.add(this.gatoSombra, this.gatoCartao, this.auraFuria, this.auraGato, this.auraRaio, this.raioFora, this.raioMiolo);
    for (const t of this.tiros) this.extras.add(t.bola, t.miolo);
    // Círculo vermelho no chão: onde a Forma Final vai cair
    this.circulo = new THREE.Mesh(DISCO, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.12, 0.12), transparent: true, opacity: 0.5, depthWrite: false, fog: false }));
    this.circulo.visible = false; this.extras.add(this.circulo);
    this.transforma = null; // segundos desde que o chefe caiu pra se transformar (null = não está)
    this.final = null;      // { t, soltou }: o último chefe está tonto, esperando o Raio Vermelho do Dimitri
    this.viraEm = null; this.ultimo = false;
    this.idHeroi = 'vlad';  // quem o jogador escolheu; o outro luta sozinho como parceiro
    this.furiaHeroi = 0;    // segundos de Modo Fúria que restam (quando o herói é o Aleksei)
    cena.add(this.extras);
    this.dicaDada = false;
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
  }

  async preparar(ids) { await Promise.all(ids.map(carregarPersonagem)); }

  // Passa um ponto do 2D (x pra direita da tela, y pra baixo) pro mundo 3D
  ponto(x, y, alvo) {
    return alvo.set(this.centro.x - (x - MUNDO_L / 2) * U, this.centro.y + (CHAO - y) * U, this.centro.z);
  }

  // centro = onde fica a arena no mundo; manterBarras = especial e Dimitri continuam de uma luta pra outra
  // opcoes: viraEm = id do chefe em que este se transforma ao cair; ultimo = é o último (o Dimitri dá o golpe final)
  comecar(idChefe, centro, manterBarras = false, opcoes = {}) {
    if (centro) this.centro.copy(centro);
    this.viraEm = opcoes.viraEm ?? null; this.ultimo = !!opcoes.ultimo;
    this.transforma = null; this.final = null; this.gato.final = false;
    for (const l of this.lutadores) { l.material.dispose(); l.sombra.material.dispose(); }
    this.grupo.clear();
    // O chefe fica no meio; o herói do jogador um pouco mais perto da câmera; o parceiro um pouco atrás
    this.chefe = new Lutador(idChefe, 900, -1, this.grupo, 0);
    this.parceiro = new Lutador(this.idHeroi === 'vlad' ? 'aleksei' : 'vlad', 1180, -1, this.grupo, 0.12);
    this.heroi = new Lutador(this.idHeroi, 430, 1, this.grupo, -0.12);
    this.furiaHeroi = 0;
    this.lutadores = [this.chefe, this.parceiro, this.heroi];
    Object.assign(this.ia, { estado: 'chegar', t: 0, golpe: null, seguidas: 0, vez: 0, pegou: false, trocou: false });
    this.fim = null; this.fimT = 0; this.tremor = 0; this.pausa = 0; this.lento = 0; this.tempo = 0;
    this.esperaParceiro = 1.5;
    if (!manterBarras) { this.especial = 0; this.raio = 0; }
    this.recado = null; this.dicaDada = false;
    for (const t of this.tiros) t.vivo = false;
    Object.assign(this.gato, { x: 300, y: CHAO, lado: 1, estado: 'seguir', t: 0, pose: 'parado', espera: 2, acertou: false });
    this.camX = (430 + 900) / 2;
    this.grupo.visible = true; this.extras.visible = true; this.ativa = true;
    this.atualizar(0.016, null);
  }

  encerrar() { this.grupo.visible = false; this.extras.visible = false; this.aviso.visible = false; this.ativa = false; }

  faiscas(x, y, cor, quantas) { this.efeitos.faiscas(this.ponto(x, y, this._p), cor, quantas, 4.5); }

  // Todo dano no chefe passa por aqui. fura = entra até no meio do aviso/ataque e cancela o golpe dele.
  ferirChefe(dano, lado, forca, fura, cor, x, y, faiscas = 14) {
    const c = this.chefe, ia = this.ia;
    if (c.caido || ia.estado === 'entrada' || ia.estado === 'tonto') return false; // caído, se transformando ou tonto: nada entra
    const blindado = ESTADOS_BLINDADOS.includes(ia.estado);
    if (blindado && !fura) { this.faiscas(x, y, [0.67, 0.7, 0.8], 6); som('bloqueio'); return false; }
    const cancela = blindado && fura !== 'leve'; // 'leve' (arranhão do gato) tira vida sem atrapalhar o chefe
    if (cancela) { ia.estado = 'descanso'; ia.t = 0; ia.seguidas = 0; c.semGravidade = false; c.alfa = 1; }
    c.vida -= dano;
    if (blindado && !cancela) c.clarao = 0.14; else c.levarGolpe(lado, forca);
    this.faiscas(x, y, cor, faiscas);
    this.tremor = Math.max(this.tremor, 7); this.pausa = 0.05; som(dano >= 2 ? 'golpe_forte' : 'golpe');
    if (c.vida <= 0) {
      c.vida = 0; c.semGravidade = false; c.alfa = 1;
      for (const t of this.tiros) t.vivo = false;
      if (this.ultimo) { // último chefe: fica tonto e quem dá o golpe final é o Dimitri, com o Raio Vermelho
        this.final = { t: 0, soltou: false }; ia.estado = 'tonto'; ia.t = 0; this.lento = 0.5; som('rugido');
      } else this.derrubarChefe(lado);
    }
    return true;
  }

  // O chefe cai de vez: câmera lenta, clarão e (se não for transformação) vitória
  derrubarChefe(lado) {
    const c = this.chefe;
    c.vida = 0; c.caido = true; c.semGravidade = false; c.alfa = 1; c.vx = lado * 420;
    this.tremor = 18; this.lento = 0.7; this.fx.clarao(0.5); som('queda');
    this.faiscas(c.x, c.y - c.cfg.altura * 0.5, [1, 0.9, 0.78], 30);
    if (this.viraEm) { this.transforma = 0; this.recado = 'Ele está se transformando…'; }
    else { this.fim = 'vitoria'; this.fimT = 0; window.Som?.musica(null); som('vitoria'); }
  }

  // O chefe caído vira outro (Conde Edward → Forma Final): clarão, vida do herói cheia de novo
  virarOutro() {
    const velho = this.chefe;
    this.grupo.remove(velho.cartao, velho.sombra); velho.material.dispose(); velho.sombra.material.dispose();
    this.chefe = new Lutador(this.viraEm, Math.max(240, Math.min(MUNDO_L - 240, velho.x)), velho.lado, this.grupo, 0);
    this.lutadores[0] = this.chefe;
    this.viraEm = null; this.ultimo = true; this.transforma = null;
    Object.assign(this.ia, { estado: 'entrada', t: 0, golpe: null, seguidas: 0, vez: 0, pegou: false });
    this.fx.clarao(1); this.tremor = 18; this.tempo = 0; this.dicaDada = false;
    this.heroi.vida = this.heroi.cfg.vida;
    this.recado = this.chefe.cfg.nome.toUpperCase() + '!'; som('transforma'); som('rugido');
  }

  ferirHeroi(dano, lado, cor) {
    const h = this.heroi;
    if (h.invencivel > 0 || h.caido || this.fim) return;
    h.vida -= dano;
    h.levarGolpe(lado, 520); h.invencivel = 1.0;
    this.faiscas(h.x, h.y - h.cfg.altura * 0.6, cor, 16);
    this.tremor = 13; this.pausa = 0.07; this.fx.clarao(0.16); som('ai');
    if (h.vida <= 0) { h.vida = 0; h.caido = true; this.fim = 'derrota'; this.fimT = 0; window.Som?.musica(null); som('derrota'); }
  }

  // Cabeça do chefe: chegar → aviso ("!") → ataque → descanso (hora de bater nele) → chegar…
  pensarChefe(dt) {
    const ia = this.ia, q = this.querChefe, c = this.chefe, h = this.heroi, cfg = c.cfg;
    q.dir = 0; c.poseExtra = null; c.treme = 0;
    if (c.caido || this.fim) return q;
    if (c.acao?.tipo === 'apanhou') return q; // cambaleando: o relógio dele espera

    const dist = Math.abs(h.x - c.x), praLa = h.x < c.x ? -1 : 1;
    const avisar = (golpe) => { ia.estado = 'aviso'; ia.t = 0; ia.golpe = golpe; ia.seguidas = 0; ia.alvoX = h.x; som('aviso'); if (golpe.poseAviso) som('rugido'); };
    const decidir = (golpe) => { if (golpe.tipo === 'sumir') { ia.estado = 'sumir'; ia.t = 0; ia.golpe = golpe; ia.seguidas = 0; ia.trocou = false; som('sumir'); } else avisar(golpe); };
    ia.t += dt;

    if (ia.estado === 'tonto') { c.treme = 1; if (Math.floor(ia.t * 8) % 2) c.clarao = 0.08; return q; } // esperando o golpe final
    if (ia.estado === 'entrada') { // acabou de se transformar: grita e a tela treme
      c.poseExtra = cfg.poseEntrada; c.treme = 1; this.tremor = Math.max(this.tremor, 5);
      if (ia.t >= 1.4) { ia.estado = 'chegar'; ia.t = 0; }
      return q;
    }

    // Apanhou 3 seguidas: fica bravo e já revida (não dá pra bater sem parar)
    if (ia.seguidas >= 3 && !ESTADOS_BLINDADOS.includes(ia.estado)) decidir(cfg.revide(dist, ia));

    if (ia.estado === 'chegar') {
      const golpe = cfg.escolher(dist, ia);
      if (golpe) decidir(golpe); else q.dir = praLa;
    } else if (ia.estado === 'aviso') {
      const g = ia.golpe;
      if (g.poseAviso) c.poseExtra = g.poseAviso;
      c.treme = 1;
      if (g.tipo === 'mergulho') { // sobe voando enquanto avisa
        c.semGravidade = true; c.noChao = false; c.vy = 0;
        c.y += (CHAO - g.altura - c.y) * (1 - Math.exp(-6 * dt));
      }
      if (ia.t >= g.aviso) {
        c.lado = praLa; ia.estado = 'ataque'; ia.t = 0;
        if (g.tipo === 'tiro') { c.acao = { tipo: 'pose', pose: g.pose, t: 0, dur: g.dur }; this.soltarTiro(c.x + praLa * 70, praLa * g.vel, g); }
        else if (g.tipo === 'mergulho') { ia.x0 = c.x; ia.y0 = c.y; }
        else c.bater(g);
      }
    } else if (ia.estado === 'ataque') {
      const g = ia.golpe;
      if (g.tipo === 'mergulho') { // cai em cima do círculo marcado
        const p = Math.min(1, ia.t / g.dur);
        c.x = ia.x0 + (ia.alvoX - ia.x0) * p; c.y = ia.y0 + (CHAO - ia.y0) * p * p;
        c.poseExtra = g.pose; c.lado = ia.alvoX < ia.x0 ? -1 : 1;
        if (p >= 1) {
          c.semGravidade = false; c.y = CHAO; c.noChao = true;
          this.tremor = 15; this.faiscas(c.x, CHAO - 20, g.cor, 22); som('queda');
          if (Math.abs(h.x - c.x) < g.alcance && h.y > CHAO - 120) ia.pegou = true;
          ia.estado = 'descanso'; ia.t = 0;
        }
      } else if (!c.acao) { ia.estado = 'descanso'; ia.t = 0; }
    } else if (ia.estado === 'sumir') { // some na capa e reaparece atrás do herói
      const g = ia.golpe, p = ia.t / g.dur;
      c.poseExtra = g.pose;
      c.alfa = Math.max(0, Math.min(1, p < 0.5 ? 1 - p * 2.4 : (p - 0.5) * 2.4));
      if (p >= 0.5 && !ia.trocou) {
        ia.trocou = true;
        let x = h.x - h.lado * 250;                               // nas costas do herói…
        if (x < 130 || x > MUNDO_L - 130) x = h.x + h.lado * 250; // …ou na frente, se atrás é parede
        c.x = x; c.vx = 0;
      }
      if (p >= 1) { c.alfa = 1; avisar(cfg.golpe); }
    } else if (ia.estado === 'descanso') {
      if (ia.t >= (cfg.descanso ?? 1.0)) {
        // Herói encostado na parede: o chefe dá espaço antes de voltar
        const naParede = h.x < 300 || h.x > MUNDO_L - 300;
        ia.estado = naParede && dist < 400 ? 'recuar' : 'chegar'; ia.t = 0;
      }
    } else if (ia.estado === 'recuar') {
      if (dist >= 430 || ia.t > 1.2) { ia.estado = 'chegar'; ia.t = 0.8; }
      else q.dir = -praLa;
    }
    return q;
  }

  soltarTiro(x, vx, golpe) {
    const t = this.tiros.find((t) => !t.vivo) ?? this.tiros[0];
    t.vivo = true; t.x = x; t.vx = vx; t.golpe = golpe; som('tiro');
  }

  // O parceiro luta sozinho: fica do outro lado do chefe, bate quando dá e se afasta no aviso
  pensarParceiro(dt) {
    const q = this.querParceiro, p = this.parceiro, c = this.chefe, h = this.heroi;
    q.dir = 0; q.bater = false;
    if (c.caido || this.fim) return q;
    // Modo Fúria: liga quando a vida do Vlad fica baixa (como no piloto)
    const furia = !!p.cfg.golpeFuria && !h.caido && h.vida <= h.cfg.vida * VIDA_DA_FURIA;
    if (furia && !p.furia) { p.acao = { tipo: 'pose', pose: p.cfg.poseFuria, t: 0, dur: 0.55 }; som('furia'); this.recado = 'Aleksei: MODO FÚRIA!'; }
    p.furia = furia;
    const outroLado = h.x < c.x ? 1 : -1, perigo = ESTADOS_BLINDADOS.includes(this.ia.estado) && !furia; // em fúria ele não recua
    const alvoX = Math.max(90, Math.min(MUNDO_L - 90, c.x + outroLado * (perigo ? 340 : 150)));
    const falta = alvoX - p.x;
    this.esperaParceiro -= dt;
    if (Math.abs(falta) > 26) q.dir = falta > 0 ? 1 : -1;
    else if (!p.acao) {
      p.lado = c.x > p.x ? 1 : -1;
      if (!perigo && this.esperaParceiro <= 0) { q.bater = true; this.esperaParceiro = furia ? 0.5 : 1.2; }
    }
    return q;
  }

  // Um quadro da luta. entrada = a dos controles do piloto (x do joystick, botões)
  atualizar(dt, entrada) {
    if (!this.ativa) return;
    if (this.pausa > 0) { this.pausa -= dt; dt = 0; }          // pausa de impacto
    else if (this.lento > 0) { this.lento -= dt; dt *= 0.25; } // câmera lenta
    if (dt > 0) this.passo(dt, entrada);
    for (const l of this.lutadores) l.desenhar(this);
    this.desenharExtras();
    this.desenharAvisoECamera(dt);
  }

  passo(dt, entrada) {
    const h = this.heroi, c = this.chefe, p = this.parceiro, q = this.querHeroi;
    this.tempo += dt;
    if (this.fim) this.fimT += dt;
    q.dir = entrada ? (entrada.x > 0.3 ? 1 : entrada.x < -0.3 ? -1 : 0) : 0;
    q.pular = !!entrada?.puloApertou; q.segurandoPulo = !!entrada?.pulo; q.bater = !!entrada?.ataqueApertou;

    if (this.transforma != null && (this.transforma += dt) >= 1.6) this.virarOutro();
    this.furiaHeroi = Math.max(0, this.furiaHeroi - dt); h.furia = this.furiaHeroi > 0;
    // Final: assim que o Dimitri estiver no chão, ele solta o Raio Vermelho sozinho
    if (this.final && !this.final.soltou && !this.fim) {
      this.final.t += dt;
      if (this.final.t >= 0.5 && this.gato.estado === 'seguir') {
        this.final.soltou = true; this.raio = 0;
        Object.assign(this.gato, { estado: 'raio', t: 0, acertou: false, final: true }); som('miau'); som('raio_final');
        this.recado = 'RAIO VERMELHO!';
      }
    }
    // Especial do Vlad e Raio Vermelho: só com a barra cheia
    if (!this.fim) {
      this.raio = Math.min(1, this.raio + dt / ELENCO.dimitri.raio.enche);
      if (entrada?.especialApertou && this.especial >= 1 && !h.acao && !h.caido) {
        const esp = h.cfg.especial;
        if (esp.tipo === 'furia') { // Aleksei: faz a pose e fica uns segundos mais rápido e batendo em dobro
          h.acao = { tipo: 'pose', pose: esp.pose, t: 0, dur: esp.dur }; this.furiaHeroi = esp.tempo + esp.dur;
          h.invencivel = Math.max(h.invencivel, esp.dur + 0.3); som('furia');
        } else h.bater(esp);
        this.especial = 0; this.recado = esp.nome + '!';
      }
      if (entrada?.dimitriApertou && this.raio >= 1 && this.gato.estado === 'seguir' && !this.final) {
        this.raio = 0; Object.assign(this.gato, { estado: 'raio', t: 0, acertou: false });
        som('miau'); som('raio'); this.recado = 'RAIO VERMELHO!';
      }
    }
    // Herói bate no chefe (golpe comum que entra enche o especial e conta pras "3 seguidas" do chefe)
    if (h.atualizar(dt, this.fim ? QUER_NADA : q, c) && !c.caido) {
      const g = h.golpeQueAcertou;
      const entrou = this.ferirChefe(g.dano, h.lado, 260, !!g.fura, g.cor, c.x - h.lado * 40, c.y - c.cfg.altura * 0.6);
      if (entrou && !g.fura) { this.ia.seguidas++; if (!h.furia) this.especial = Math.min(1, this.especial + 1 / GOLPES_PRO_ESPECIAL); } // em fúria não enche
    }
    this.atualizarGato(dt);
    // Parceiro bate no chefe (não conta pras "3 seguidas")
    if (p.atualizar(dt, this.pensarParceiro(dt), c) && !c.caido) {
      const g = p.golpeQueAcertou;
      this.ferirChefe(g.dano, p.lado, 200, false, g.cor, c.x - p.lado * 40, c.y - c.cfg.altura * 0.55, 9);
    }
    // Chefe pensa e bate no herói do jogador
    const acertouHeroi = c.atualizar(dt, this.pensarChefe(dt), h);
    if (!c.acao && !c.caido) c.lado = h.x < c.x ? -1 : 1; // fora do golpe, sempre de frente pro herói
    if (acertouHeroi) { const g = c.acao?.golpe ?? c.cfg.golpe; this.ferirHeroi(g.dano, c.lado, g.cor); }
    if (this.transforma != null) this.chefe.treme = 1;
    if (this.ia.pegou) { this.ia.pegou = false; this.ferirHeroi(this.ia.golpe.dano, h.x < this.chefe.x ? -1 : 1, this.ia.golpe.cor); }

    // Um não atravessa o outro (o pulo do herói não chega a passar por cima do chefe)
    const dx = h.x - c.x, junto = c.cfg.corpo ?? 105;
    if (!c.caido && !h.caido && c.alfa > 0.5 && !c.semGravidade && Math.abs(dx) < junto && Math.abs(h.y - c.y) < c.cfg.altura * 0.6) {
      const quero = c.x + (dx >= 0 ? junto : -junto);
      h.x = Math.max(70, Math.min(MUNDO_L - 70, quero));
      if (h.x !== quero) c.x = h.x - (dx >= 0 ? junto : -junto); // herói na parede: quem sai é o chefe
    }
    // Tiros pelo chão: pegam o herói se ele não estiver no alto do pulo
    for (const t of this.tiros) {
      if (!t.vivo) continue;
      t.x += t.vx * dt;
      if (t.x < -80 || t.x > MUNDO_L + 80) { t.vivo = false; continue; }
      this.efeitos.rastro(this.ponto(t.x, CHAO - t.golpe.raio, this._p), t.golpe.cor, 1);
      if (Math.abs(t.x - h.x) < t.golpe.raio + 22 && h.y > CHAO - 60 && h.invencivel <= 0 && !h.caido) {
        this.ferirHeroi(t.golpe.dano, t.vx > 0 ? 1 : -1, t.golpe.cor); t.vivo = false;
      }
    }
    // Dica do chefe, um pouco depois do começo
    if (!this.dicaDada && this.tempo > 2.8 && c.cfg.dica) { this.dicaDada = true; this.recado = c.cfg.dica; }
    this.tremor *= Math.pow(0.001, dt);
  }

  // Dimitri: seguir (anda atrás do herói) → bote (pula na cabeça do chefe e arranha, sozinho) → volta · raio = Raio Vermelho
  atualizarGato(dt) {
    const g = this.gato, cfg = ELENCO.dimitri, h = this.heroi, c = this.chefe, ia = this.ia;
    g.relogio += dt; g.t += dt;
    const cabecaY = c.y - c.cfg.altura * 0.86;
    if (g.estado === 'seguir') {
      const alvoX = Math.max(60, Math.min(MUNDO_L - 60, h.x - h.lado * 125)), falta = alvoX - g.x;
      if (Math.abs(falta) > 34) { g.lado = falta > 0 ? 1 : -1; g.x += g.lado * Math.min(Math.abs(falta), cfg.vel * dt); g.pose = 'correndo'; }
      else { g.pose = 'parado'; g.lado = c.x > g.x ? 1 : -1; }
      g.y = CHAO; g.espera += dt;
      const chefeLivre = ia.estado === 'chegar' || ia.estado === 'descanso' || ia.estado === 'recuar';
      if (!this.fim && g.espera >= cfg.arranhao.cadaQuanto && chefeLivre && c.noChao && Math.abs(c.x - g.x) < 620) {
        g.estado = 'bote'; g.t = 0; g.x0 = g.x; g.espera = 0; g.lado = c.x > g.x ? 1 : -1;
      }
    } else if (g.estado === 'bote') { // voa até a cabeça do chefe
      const p = Math.min(1, g.t / 0.45);
      g.x = g.x0 + (c.x - g.x0) * p; g.y = CHAO + (cabecaY - CHAO) * p - Math.sin(p * Math.PI) * 70; g.pose = 'bote';
      if (p >= 1) {
        som('miau');
        this.ferirChefe(cfg.arranhao.dano, g.lado, 120, 'leve', cfg.arranhao.cor, c.x, cabecaY + 30);
        g.estado = 'volta'; g.t = 0; g.x0 = g.x; g.y0 = g.y; g.lado = -g.lado;
      }
    } else if (g.estado === 'volta') { // pula de volta pro chão, pro lado de onde veio
      const p = Math.min(1, g.t / 0.5), alvoX = Math.max(60, Math.min(MUNDO_L - 60, g.x0 + g.lado * 230));
      g.x = g.x0 + (alvoX - g.x0) * p; g.y = g.y0 + (CHAO - g.y0) * p - Math.sin(p * Math.PI) * 60; g.pose = 'pulo';
      if (p >= 1) { g.estado = 'seguir'; g.y = CHAO; }
    } else if (g.estado === 'raio') {
      g.y = CHAO; g.pose = 'poder'; g.lado = c.x > g.x ? 1 : -1;
      const r = cfg.raio, peitoY = c.y - c.cfg.altura * 0.55, dur = g.final ? 2.0 : r.dur; // o raio do final é mais comprido
      if (g.t >= 0.3 && g.t < dur - 0.15) { // raio aceso: muita faísca no chefe
        this.faiscas(c.x, peitoY, r.cor, g.final ? 5 : 3);
        this.tremor = Math.max(this.tremor, g.final ? 10 : 6);
        if (!g.acertou && (!g.final || g.t >= 1.3)) { // no final, o raio queima um tempo antes de derrubar
          g.acertou = true;
          if (g.final) this.derrubarChefe(g.lado); else this.ferirChefe(r.dano, g.lado, 380, true, r.cor, c.x, peitoY, 26);
        }
      }
      if (g.t >= dur) { g.estado = 'seguir'; g.final = false; }
    }
  }

  // Põe no lugar o gato, as auras e o raio
  desenharExtras() {
    const g = this.gato, cfg = ELENCO.dimitri, pose = cfg.poses[g.pose] ?? cfg.poses.parado, c = this.chefe, p = this.parceiro;
    const zGato = g.estado === 'seguir' ? -0.2 : -0.3; // sempre na frente dos lutadores
    if (this.gatoMat.map !== pose.tex) { this.gatoMat.map = pose.tex; this.gatoMat.needsUpdate = true; }
    const sobe = g.pose === 'correndo' ? Math.abs(Math.sin(g.relogio * 20)) * 6 : 0;
    this.ponto(g.x, g.y - sobe, this.gatoCartao.position); this.gatoCartao.position.z += zGato;
    this.gatoCartao.scale.set(pose.l * U * g.lado * cfg.olha, pose.a * U, 1);
    this.ponto(g.x, CHAO, this.gatoSombra.position); this.gatoSombra.position.y += 0.025; this.gatoSombra.position.z += zGato;
    this.gatoSombra.scale.set(0.28, 1, 0.12);

    // Bolas do amuleto: halo vermelho com miolo claro, pulsando
    for (const t of this.tiros) {
      t.bola.visible = t.miolo.visible = t.vivo;
      if (!t.vivo) continue;
      const r = t.golpe.raio * U, pulso = 1 + Math.sin(this.tempo * 30) * 0.12;
      this.ponto(t.x, CHAO - t.golpe.raio, t.bola.position); t.bola.position.z -= 0.14;
      t.miolo.position.copy(t.bola.position); t.miolo.position.z -= 0.01;
      t.bola.scale.setScalar(r * 5 * pulso); t.miolo.scale.setScalar(r * 2.2);
    }
    // Aura vermelha do gato: fraca com a barra cheia, forte soltando o raio
    const noRaio = g.estado === 'raio';
    this.auraGato.visible = noRaio || this.raio >= 1;
    if (this.auraGato.visible) {
      this.ponto(g.x, g.y - 48, this.auraGato.position); this.auraGato.position.z += zGato + 0.03;
      this.auraGato.scale.setScalar(noRaio ? 1.7 : 1.1);
      this.auraGato.material.opacity = noRaio ? 0.8 : 0.35 + Math.sin(g.relogio * 6) * 0.12;
    }
    // Aura amarela da fúria do Aleksei
    const f = this.heroi.furia ? this.heroi : p.furia ? p : null; // quem está em fúria (herói ou parceiro)
    this.auraFuria.visible = !!f && !f.caido;
    if (this.auraFuria.visible) {
      this.ponto(f.x, f.y - f.cfg.altura * 0.5, this.auraFuria.position); this.auraFuria.position.z += f.fundo + 0.03;
      this.auraFuria.scale.setScalar(f.cfg.altura * U * 1.25);
      this.auraFuria.material.opacity = 0.5 + Math.sin(f.relogio * 16) * 0.12;
    }
    // O raio: da boca do gato até o peito do chefe, tremendo
    const r = cfg.raio, grosso = g.final ? 1.8 : 1, aceso = noRaio && g.t >= 0.3 && g.t < (g.final ? 2.0 : r.dur) - 0.15;
    this.raioFora.visible = this.raioMiolo.visible = this.auraRaio.visible = aceso;
    if (aceso) {
      const a = this.ponto(g.x + g.lado * 40, g.y - 62, this._a);
      const b = this.ponto(c.x, c.y - c.cfg.altura * 0.55 + Math.sin(g.relogio * 60) * 6, this._b);
      const comp = a.distanceTo(b), ang = Math.atan2(b.y - a.y, b.x - a.x), treme = Math.sin(g.relogio * 45) * 0.03;
      for (const [faixa, grossura] of [[this.raioFora, 0.3], [this.raioMiolo, 0.08]]) {
        faixa.position.lerpVectors(a, b, 0.5); faixa.position.z -= 0.35;
        faixa.rotation.z = ang; faixa.scale.set(comp, (grossura + treme) * grosso, 1);
      }
      this.auraRaio.position.copy(b); this.auraRaio.position.z -= 0.36; this.auraRaio.scale.setScalar(1.6 * grosso);
    }
    // Círculo do mergulho, pulsando no chão
    const ia = this.ia, noMergulho = ia.golpe?.tipo === 'mergulho' && (ia.estado === 'aviso' || ia.estado === 'ataque') && !this.fim;
    this.circulo.visible = noMergulho;
    if (noMergulho) {
      const raio = ia.golpe.alcance * U;
      this.ponto(ia.alvoX, CHAO, this.circulo.position); this.circulo.position.y += 0.03;
      this.circulo.scale.set(raio, 1, raio * 0.42);
      this.circulo.material.opacity = 0.42 + Math.sin(this.tempo * 18) * 0.18;
    }
  }

  desenharAvisoECamera(dt) {
    const c = this.chefe, h = this.heroi, cam = this.camera;
    // "!" pulsando em cima do chefe
    this.aviso.visible = this.ia.estado === 'aviso' && !this.fim;
    if (this.aviso.visible) {
      this.ponto(c.x, c.y - c.cfg.altura - 46, this.aviso.position);
      this.aviso.scale.setScalar(0.52 * (1 + Math.sin(this.tempo * 24) * 0.12));
    }
    // Câmera de lado: longe o bastante pra caber a altura da luta, acompanha o meio entre os dois
    const meiaAltura = Math.tan(cam.fov * Math.PI / 360);
    const dist = Math.max(5.0, 3.7 / (meiaAltura * cam.aspect)); // tela em pé: afasta pra caber a largura
    const meiaLargura = meiaAltura * cam.aspect * dist / U, folga = Math.max(0, MUNDO_L / 2 - meiaLargura);
    const alvo = Math.max(MUNDO_L / 2 - folga, Math.min(MUNDO_L / 2 + folga, (h.x + c.x) / 2));
    this.camX += (alvo - this.camX) * (1 - Math.exp(-5 * Math.max(dt, 0.001)));
    const t = this.tremor > 0.3 ? Math.sin(performance.now() * 0.09) * this.tremor * U : 0;
    this.ponto(this.camX, CHAO, this._p);
    cam.position.set(this._p.x + t, this._p.y + 1.75, this._p.z - dist);
    cam.lookAt(this._olho.set(this._p.x + t, this._p.y + 1.35, this._p.z));
  }
}

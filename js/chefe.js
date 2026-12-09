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

// ---------- Elenco (igual ao do 2D; cada pose é um PNG de assets/poses/<pasta>/) ----------
export const ELENCO = {
  vlad: {
    nome: 'Vlad', pasta: 'vlad', altura: 250, olha: 1, vel: 330, vida: 6,
    poses: { guarda: {}, andar1: {}, andar2: {}, garra: {}, apanhou: { k: 1.3 }, nocaute: { k: 1.25 }, planar: { k: 1.3 } },
    andar: ['andar1', 'andar2'], noAr: 'guarda', planar: 'planar',
    golpe: { pose: 'garra', dur: 0.32, alcance: 165, dano: 1, cor: [1, 0.24, 0.2] },
  },
  aleksei: {
    nome: 'Aleksei', pasta: 'aleksei', altura: 250, olha: 1, vel: 330, vida: 6,
    poses: { guarda: {}, andar1: {}, andar2: {}, soco: {}, apanhou: {}, nocaute: {} },
    andar: ['andar1', 'andar2'], noAr: 'andar1', planar: null,
    golpe: { pose: 'soco', dur: 0.3, alcance: 160, dano: 1, cor: [1, 0.94, 0.78] },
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
    golpe ??= this.cfg.golpe;
    this.acao = { tipo: 'golpe', t: 0, dur: golpe.dur, bateu: false, golpe, dados: 0 };
    som('ar');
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
    if (this.andando) { this.vx = quer.dir * this.cfg.vel; this.lado = quer.dir > 0 ? 1 : -1; }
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
  }

  async preparar(ids) { await Promise.all(ids.map(carregarPersonagem)); }

  // Passa um ponto do 2D (x pra direita da tela, y pra baixo) pro mundo 3D
  ponto(x, y, alvo) {
    return alvo.set(this.centro.x - (x - MUNDO_L / 2) * U, this.centro.y + (CHAO - y) * U, this.centro.z);
  }

  comecar(idChefe) {
    for (const l of this.lutadores) { l.material.dispose(); l.sombra.material.dispose(); }
    this.grupo.clear();
    // O chefe fica no meio; o herói do jogador um pouco mais perto da câmera; o parceiro um pouco atrás
    this.chefe = new Lutador(idChefe, 900, -1, this.grupo, 0);
    this.parceiro = new Lutador('aleksei', 1180, -1, this.grupo, 0.12);
    this.heroi = new Lutador('vlad', 430, 1, this.grupo, -0.12);
    this.lutadores = [this.chefe, this.parceiro, this.heroi];
    Object.assign(this.ia, { estado: 'chegar', t: 0, golpe: null, seguidas: 0, vez: 0, pegou: false, trocou: false });
    this.fim = null; this.fimT = 0; this.tremor = 0; this.pausa = 0; this.lento = 0; this.tempo = 0;
    this.esperaParceiro = 1.5;
    this.camX = (430 + 900) / 2;
    this.grupo.visible = true; this.ativa = true;
    this.atualizar(0.016, null);
  }

  encerrar() { this.grupo.visible = false; this.aviso.visible = false; this.ativa = false; }

  faiscas(x, y, cor, quantas) { this.efeitos.faiscas(this.ponto(x, y, this._p), cor, quantas, 4.5); }

  // Todo dano no chefe passa por aqui. fura = entra até no meio do aviso/ataque e cancela o golpe dele.
  ferirChefe(dano, lado, forca, fura, cor, x, y, faiscas = 14) {
    const c = this.chefe, ia = this.ia;
    if (c.caido) return false;
    const blindado = ESTADOS_BLINDADOS.includes(ia.estado);
    if (blindado && !fura) { this.faiscas(x, y, [0.67, 0.7, 0.8], 6); som('bloqueio'); return false; }
    if (blindado) { ia.estado = 'descanso'; ia.t = 0; ia.seguidas = 0; c.semGravidade = false; c.alfa = 1; }
    c.vida -= dano;
    c.levarGolpe(lado, forca);
    this.faiscas(x, y, cor, faiscas);
    this.tremor = Math.max(this.tremor, 7); this.pausa = 0.05; som(dano >= 2 ? 'golpe_forte' : 'golpe');
    if (c.vida <= 0) { // caiu: câmera lenta, clarão e vitória
      c.vida = 0; c.caido = true; c.semGravidade = false; c.alfa = 1; c.vx = lado * 420;
      this.tremor = 18; this.lento = 0.7; this.fx.clarao(0.5); som('queda');
      this.faiscas(c.x, c.y - c.cfg.altura * 0.5, [1, 0.9, 0.78], 30);
      this.fim = 'vitoria'; this.fimT = 0; window.Som?.musica(null); som('vitoria');
    }
    return true;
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
    ia.t += dt;

    // Apanhou 3 seguidas: fica bravo e já revida (não dá pra bater sem parar)
    if (ia.seguidas >= 3 && !ESTADOS_BLINDADOS.includes(ia.estado)) avisar(cfg.revide(dist, ia));

    if (ia.estado === 'chegar') {
      const golpe = cfg.escolher(dist, ia);
      if (golpe) avisar(golpe); else q.dir = praLa;
    } else if (ia.estado === 'aviso') {
      const g = ia.golpe;
      if (g.poseAviso) c.poseExtra = g.poseAviso;
      c.treme = 1;
      if (ia.t >= g.aviso) { c.lado = praLa; ia.estado = 'ataque'; ia.t = 0; c.bater(g); }
    } else if (ia.estado === 'ataque') {
      if (!c.acao) { ia.estado = 'descanso'; ia.t = 0; }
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

  // O parceiro luta sozinho: fica do outro lado do chefe, bate quando dá e se afasta no aviso
  pensarParceiro(dt) {
    const q = this.querParceiro, p = this.parceiro, c = this.chefe, h = this.heroi;
    q.dir = 0; q.bater = false;
    if (c.caido || this.fim) return q;
    const outroLado = h.x < c.x ? 1 : -1, perigo = ESTADOS_BLINDADOS.includes(this.ia.estado);
    const alvoX = Math.max(90, Math.min(MUNDO_L - 90, c.x + outroLado * (perigo ? 340 : 150)));
    const falta = alvoX - p.x;
    this.esperaParceiro -= dt;
    if (Math.abs(falta) > 26) q.dir = falta > 0 ? 1 : -1;
    else if (!p.acao) {
      p.lado = c.x > p.x ? 1 : -1;
      if (!perigo && this.esperaParceiro <= 0) { q.bater = true; this.esperaParceiro = 1.2; }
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
    this.desenharAvisoECamera(dt);
  }

  passo(dt, entrada) {
    const h = this.heroi, c = this.chefe, p = this.parceiro, q = this.querHeroi;
    this.tempo += dt;
    if (this.fim) this.fimT += dt;
    q.dir = entrada ? (entrada.x > 0.3 ? 1 : entrada.x < -0.3 ? -1 : 0) : 0;
    q.pular = !!entrada?.puloApertou; q.segurandoPulo = !!entrada?.pulo; q.bater = !!entrada?.ataqueApertou;

    // Herói bate no chefe (golpe que entra conta pras "3 seguidas" do chefe)
    if (h.atualizar(dt, this.fim ? QUER_NADA : q, c) && !c.caido) {
      const g = h.golpeQueAcertou;
      if (this.ferirChefe(g.dano, h.lado, 260, false, g.cor, c.x - h.lado * 40, c.y - c.cfg.altura * 0.6)) this.ia.seguidas++;
    }
    // Parceiro bate no chefe (não conta pras "3 seguidas")
    if (p.atualizar(dt, this.pensarParceiro(dt), c) && !c.caido) {
      const g = p.golpeQueAcertou;
      this.ferirChefe(g.dano, p.lado, 200, false, g.cor, c.x - p.lado * 40, c.y - c.cfg.altura * 0.55, 9);
    }
    // Chefe pensa e bate no herói do jogador
    const acertouHeroi = c.atualizar(dt, this.pensarChefe(dt), h);
    if (!c.acao && !c.caido) c.lado = h.x < c.x ? -1 : 1; // fora do golpe, sempre de frente pro herói
    if (acertouHeroi) { const g = c.acao?.golpe ?? c.cfg.golpe; this.ferirHeroi(g.dano, c.lado, g.cor); }

    // Um não atravessa o outro (o pulo do herói não chega a passar por cima do chefe)
    const dx = h.x - c.x, junto = c.cfg.corpo ?? 105;
    if (!c.caido && !h.caido && !c.semGravidade && Math.abs(dx) < junto && Math.abs(h.y - c.y) < c.cfg.altura * 0.6) {
      const quero = c.x + (dx >= 0 ? junto : -junto);
      h.x = Math.max(70, Math.min(MUNDO_L - 70, quero));
      if (h.x !== quero) c.x = h.x - (dx >= 0 ? junto : -junto); // herói na parede: quem sai é o chefe
    }
    this.tremor *= Math.pow(0.001, dt);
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

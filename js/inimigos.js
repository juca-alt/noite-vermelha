// Capangas do Conde Edward: andam até o herói, AVISAM (piscam) antes de bater
// e caem em 3 golpes. Chegam em 2 ondas.
import * as THREE from 'three';
import { criarPersonagem } from './personagem.js';
import { moverCorpo, suave, difAngulo } from './fisica.js';

const VEL = 2.7, GRAVIDADE = 26, DIST_ATAQUE = 1.6, ALCANCE_GOLPE = 1.95;
const TEMPO_AVISO = 0.6, MAX_ATACANDO = 2;

// Altura do chão num ponto (pra saber onde um capanga pode nascer)
function chaoEm(x, z, yRef, colisores) {
  let chao = -Infinity;
  for (const c of colisores) {
    if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) continue;
    if (c.max.y <= yRef + 0.5 && c.max.y > chao) chao = c.max.y;
  }
  return chao;
}

class Capanga {
  constructor(personagem, colisores) {
    this.personagem = personagem;
    this.colisores = colisores;
    this.pos = personagem.raiz.position;
    this.vel = new THREE.Vector3();
    this.raio = 0.35;
    this.altura = 1.8;
    this.noChao = false;
    this.direcao = 0;
    this.vida = 3;
    this.estado = 'fora';   // fora, chegando, aviso, golpe, apanhou, nocaute
    this.t = 0;
    this.espera = 0;        // descanso entre um ataque e outro
    this.flash = 0;
    this.preso = 0;         // há quanto tempo tenta andar e não sai do lugar
    this.bateu = false;
    personagem.raiz.visible = false;
  }

  get vivo() { return this.estado !== 'fora' && this.estado !== 'nocaute'; }
  get atacando() { return this.estado === 'aviso' || this.estado === 'golpe'; }

  // Nasce caindo do céu perto do herói (livro de erros nº 3 e nº 15: nunca longe demais)
  nascer(perto) {
    let x = perto.x, z = perto.z + 3;
    for (let n = 0; n < 14; n++) {
      const a = Math.random() * Math.PI * 2, d = 5 + Math.random() * 3;
      const tx = perto.x + Math.sin(a) * d, tz = perto.z + Math.cos(a) * d;
      const chao = chaoEm(tx, tz, perto.y, this.colisores);
      if (chao > perto.y - 1.2) { x = tx; z = tz; break; }
    }
    this.pos.set(x, perto.y + 7, z);
    this.vel.set(0, 0, 0);
    this.noChao = false;
    this.estado = 'chegando';
    this.t = 0; this.espera = 0.6; this.preso = 0;
    this.personagem.raiz.visible = true;
    this.personagem.piscar(0, 0);
  }

  reviver(perto) { this.vida = 3; this.nascer(perto); }

  levarGolpe(dano, dirX, dirZ, forte) {
    if (!this.vivo) return;
    this.vida -= dano;
    this.flash = 0.12;
    this.vel.x = dirX * (forte ? 7.5 : 3.5);
    this.vel.z = dirZ * (forte ? 7.5 : 3.5);
    if (forte) { this.vel.y = 4.5; this.noChao = false; }
    if (this.vida <= 0) {
      this.estado = 'nocaute'; this.t = 0;
      window.Som?.tocar('queda');
      this.aoCair?.();
    } else if (this.estado === 'aviso' && !forte) {
      // Quem já está avisando aguenta golpe fraco (livro de erros nº 13)
    } else {
      this.estado = 'apanhou'; this.t = 0;
    }
  }

  atualizar(dt, herois, todos) {
    if (this.estado === 'fora') return;
    this.t += dt;
    this.espera = Math.max(0, this.espera - dt);
    this.flash = Math.max(0, this.flash - dt);

    // Alvo: o herói em pé mais perto
    let alvo = null, dist = Infinity;
    for (const h of herois) {
      if (h.caido) continue;
      const d = Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z);
      if (d < dist) { dist = d; alvo = h; }
    }
    const ax = alvo ? (alvo.pos.x - this.pos.x) / Math.max(dist, 0.001) : 0;
    const az = alvo ? (alvo.pos.z - this.pos.z) / Math.max(dist, 0.001) : 0;
    const virar = () => {
      if (alvo) this.direcao += difAngulo(this.direcao, Math.atan2(ax, az)) * (1 - Math.exp(-10 * dt));
    };

    let alvoVx = 0, alvoVz = 0, progresso = 0, anim = 'parado';

    if (this.estado === 'chegando') {
      virar();
      if (alvo && dist > DIST_ATAQUE - 0.2) {
        alvoVx = ax * VEL; alvoVz = az * VEL;
        anim = 'andar';
        // Preso numa mureta ou degrau: pula (livro de erros nº 15)
        this.preso = Math.hypot(this.vel.x, this.vel.z) < 0.6 ? this.preso + dt : 0;
        if (this.preso > 0.5 && this.noChao) { this.vel.y = 9; this.noChao = false; this.preso = 0; }
      }
      const atacandoAgora = todos.reduce((n, c) => n + (c.atacando ? 1 : 0), 0);
      if (alvo && this.noChao && dist <= DIST_ATAQUE && this.espera <= 0 &&
          Math.abs(alvo.pos.y - this.pos.y) < 1.2 && atacandoAgora < MAX_ATACANDO) {
        this.estado = 'aviso'; this.t = 0; window.Som?.tocar('aviso');
      }
    } else if (this.estado === 'aviso') {
      virar();
      anim = 'aviso';
      if (this.t >= TEMPO_AVISO) { this.estado = 'golpe'; this.t = 0; this.bateu = false; }
    } else if (this.estado === 'golpe') {
      anim = 'golpe';
      progresso = Math.min(1, this.t / 0.4);
      if (!this.bateu && this.t >= 0.12) {
        this.bateu = true;
        if (alvo && dist < ALCANCE_GOLPE && Math.abs(alvo.pos.y - this.pos.y) < 1.5) alvo.levarDano(1, ax, az);
      }
      if (this.t >= 0.4) { this.estado = 'chegando'; this.t = 0; this.espera = 1.1 + Math.random() * 0.9; }
    } else if (this.estado === 'apanhou') {
      anim = 'apanhou';
      if (this.t >= 0.32) { this.estado = 'chegando'; this.t = 0; this.espera = Math.max(this.espera, 0.35); }
    } else if (this.estado === 'nocaute') {
      anim = 'nocaute';
      // Fica caído um instante, afunda e some
      if (this.t > 1.3) this.personagem.raiz.scale.setScalar(Math.max(0.01, 1 - (this.t - 1.3) * 3));
      if (this.t > 1.65) {
        this.estado = 'fora';
        this.personagem.raiz.visible = false;
        this.personagem.raiz.scale.setScalar(1);
        return;
      }
    }

    // Movimento
    const pega = this.noChao ? 8 : 1.5;
    this.vel.x = suave(this.vel.x, alvoVx, pega, dt);
    this.vel.z = suave(this.vel.z, alvoVz, pega, dt);
    this.vel.y = Math.max(-30, this.vel.y - GRAVIDADE * dt);
    moverCorpo(this, dt, this.colisores);

    // Não fica em cima dos outros capangas nem dos heróis
    for (const o of todos) {
      if (o === this || !o.vivo) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 0.001) { const e = (0.95 - d) * 0.5; this.pos.x += (dx / d) * e; this.pos.z += (dz / d) * e; }
    }
    for (const h of herois) {
      const dx = this.pos.x - h.pos.x, dz = this.pos.z - h.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.8 && d > 0.001 && Math.abs(h.pos.y - this.pos.y) < 1.5) {
        const e = 0.8 - d; this.pos.x += (dx / d) * e; this.pos.z += (dz / d) * e;
      }
    }

    // Caiu do telhado: nasce de novo perto do herói (não morre de graça)
    if (this.pos.y < -14 && alvo) {
      if (this.estado === 'nocaute') { this.estado = 'fora'; this.personagem.raiz.visible = false; return; }
      this.nascer(alvo.lugarSeguro ?? alvo.pos);
    }

    // Brilho: branco quando apanha; amarelo piscando = "vou bater!"
    if (this.flash > 0) this.personagem.piscar(0xffffff, 0.9);
    else if (this.estado === 'aviso') this.personagem.piscar(0xffc21a, Math.sin(this.t * 38) > 0 ? 1 : 0.1);
    else this.personagem.piscar(0, 0);

    this.personagem.raiz.rotation.y = this.direcao;
    this.personagem.atualizar(dt, { estado: anim, velocidade: Math.hypot(this.vel.x, this.vel.z), progresso });
  }
}

// Controla as ondas: 2 capangas, depois 3
export class Ondas {
  constructor(tamanhos = [2, 3]) {
    this.tamanhos = tamanhos;
    this.capangas = [];
    this.onda = -1;         // índice da onda em andamento
    this.espera = 2;        // segundos até a próxima onda
    this.terminou = false;
    this.aoMudar = () => {};  // avisa a tela (texto "Onda 1", etc.)
    this.aoUltimoGolpe = () => {}; // o golpe que derruba o último capanga da onda (câmera lenta)
  }

  async preparar(cena, cfgCapanga, colisores) {
    const maior = Math.max(...this.tamanhos);
    for (let i = 0; i < maior; i++) {
      const c = new Capanga(await criarPersonagem(cfgCapanga), colisores);
      cena.add(c.personagem.raiz);
      c.aoCair = () => { if (!this.capangas.some((o) => o.vivo)) this.aoUltimoGolpe(); };
      this.capangas.push(c);
    }
  }

  recomecar(espera = 2) {
    this.onda = -1; this.espera = espera; this.terminou = false;
    for (const c of this.capangas) { c.estado = 'fora'; c.personagem.raiz.visible = false; }
  }

  atualizar(dt, herois) {
    for (const c of this.capangas) c.atualizar(dt, herois, this.capangas);
    if (this.terminou) return;
    const sobrando = this.capangas.some((c) => c.estado !== 'fora');
    if (sobrando) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    this.onda++;
    if (this.onda >= this.tamanhos.length) {
      this.terminou = true;
      this.aoMudar('fim');
      return;
    }
    const perto = herois[0].lugarSeguro ?? herois[0].pos;
    for (let i = 0; i < this.tamanhos[this.onda]; i++) this.capangas[i].reviver(perto);
    this.espera = 1.8;
    this.aoMudar(this.onda);
  }
}

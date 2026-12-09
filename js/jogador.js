// Vlad controlado pelo jogador: andar, correr, pular, planar com a capa,
// garra (3 golpes em sequência) e garras de fogo (especial).
import * as THREE from 'three';
import { moverCorpo, suave, difAngulo } from './fisica.js';

const VEL_ANDAR = 2.8, VEL_CORRER = 6.6, VEL_PLANAR = 7.2;
const GRAVIDADE = 26, FORCA_PULO = 9.4, QUEDA_PLANANDO = 1.7;
const ALCANCE_GARRA = 2.0, ALCANCE_FOGO = 1.9, RECARGA_ESPECIAL = 4;
const VERMELHO = [1, 0.16, 0.1], LARANJA = [1, 0.55, 0.15], BRANCO = [0.9, 0.9, 1], AMARELO = [1, 0.8, 0.15];
const TEMPO_FURIA = 6, RECARGA_FURIA = 10;

export class Jogador {
  constructor(personagem, colisores, inicio) {
    this.personagem = personagem;
    this.colisores = colisores;
    this.pos = personagem.raiz.position;
    this.pos.copy(inicio);
    this.vel = new THREE.Vector3();
    this.raio = 0.35;
    this.altura = 1.8;
    this.noChao = true;
    this.direcao = 0;          // pra onde o corpo olha (radianos; 0 = +Z)
    this.estado = 'parado';
    this.planando = false;
    this.andando = false;
    this.tempoForaDoChao = 0;  // "tempo de coiote": perdoa o pulo logo depois da borda
    this.puloGuardado = 0;     // guarda o toque do pulo por um instante
    this.lugarSeguro = inicio.clone();
    this.relogioSeguro = 0;

    // Combate
    this.vidaMax = 10;
    this.vida = this.vidaMax;
    this.acao = null;          // golpe, especial, apanhou ou nocaute em andamento
    this.proximoGolpe = false; // apertou ataque no meio do golpe = emenda o próximo
    this.ultimoGolpe = 0;
    this.janelaCombo = 0;
    this.recargaEspecial = 0;
    this.invencivel = 0;
    this.mundo = { inimigos: [], efeitos: null, tremer() {} }; // o main.js preenche
    this._mao = new THREE.Vector3();
    // Jeito do herói. O padrão é o Vlad: plana com a capa e o especial são as garras de fogo.
    this.plana = true; this.especial = 'fogo'; this.furia = 0;
    this.corGolpe = VERMELHO; this.corForte = LARANJA;
  }

  // Troca o boneco e o jeito de lutar (escolha de herói). O Aleksei não plana e o especial dele é o Modo Fúria.
  virar(personagem, id) {
    const onde = this.pos.clone();
    this.personagem = personagem; this.pos = personagem.raiz.position; this.pos.copy(onde);
    const aleksei = id === 'aleksei';
    this.plana = !aleksei; this.especial = aleksei ? 'furia' : 'fogo';
    this.corGolpe = aleksei ? BRANCO : VERMELHO; this.corForte = aleksei ? AMARELO : LARANJA;
  }

  get caido() { return this.acao?.tipo === 'nocaute'; }

  // Vira pro inimigo mais perto (ajuda quem está aprendendo a mirar)
  mirar(alcance) {
    let melhor = null, menor = alcance;
    for (const i of this.mundo.inimigos) {
      if (!i.vivo) continue;
      const d = Math.hypot(i.pos.x - this.pos.x, i.pos.z - this.pos.z);
      if (d < menor && Math.abs(i.pos.y - this.pos.y) < 1.8) { menor = d; melhor = i; }
    }
    if (melhor) this.direcao = Math.atan2(melhor.pos.x - this.pos.x, melhor.pos.z - this.pos.z);
  }

  iniciarGolpe(n) {
    this.acao = { tipo: 'golpe', n, t: 0, dur: n === 3 ? 0.44 : 0.3, bateu: false };
    window.Som?.tocar('ar');
    this.proximoGolpe = false;
    this.mirar(3.6);
    const empurrao = n === 3 ? 4.5 : 2.6;
    this.vel.x = Math.sin(this.direcao) * empurrao;
    this.vel.z = Math.cos(this.direcao) * empurrao;
  }

  iniciarEspecial() {
    if (this.especial === 'furia') { // Modo Fúria: uns segundos mais rápido e batendo em dobro
      this.furia = TEMPO_FURIA; this.recargaEspecial = RECARGA_FURIA; this.invencivel = Math.max(this.invencivel, 0.6);
      window.Som?.tocar('furia'); this.aoFuria?.();
      return;
    }
    this.acao = { tipo: 'especial', t: 0, dur: 0.6, atingidos: new Set() };
    window.Som?.tocar('fogo');
    this.recargaEspecial = RECARGA_ESPECIAL;
    this.proximoGolpe = false;
    this.mirar(6);
  }

  // Acerta quem está na frente, dentro do alcance
  acertar(alcance, dano, forte, jaAtingidos) {
    const fx = Math.sin(this.direcao), fz = Math.cos(this.direcao);
    let acertou = false;
    for (const i of this.mundo.inimigos) {
      if (!i.vivo || (jaAtingidos && jaAtingidos.has(i))) continue;
      const dx = i.pos.x - this.pos.x, dz = i.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > alcance || Math.abs(i.pos.y - this.pos.y) > 1.7) continue;
      if (d > 0.8 && (dx * fx + dz * fz) / d < 0.15) continue; // está atrás
      i.levarGolpe(dano, d > 0.01 ? dx / d : fx, d > 0.01 ? dz / d : fz, forte);
      if (jaAtingidos) jaAtingidos.add(i);
      this._mao.set(i.pos.x, i.pos.y + 1.2, i.pos.z);
      this.mundo.efeitos?.faiscas(this._mao, forte ? this.corForte : this.corGolpe, forte ? 22 : 12, forte ? 6 : 4);
      acertou = true;
    }
    if (acertou) { this.mundo.tremer(forte ? 0.11 : 0.05); window.Som?.tocar(forte ? 'golpe_forte' : 'golpe'); }
    return acertou;
  }

  // Chamado pelo inimigo quando o golpe dele pega
  levarDano(dano, dirX, dirZ) {
    if (this.invencivel > 0 || this.caido || this.acao?.tipo === 'especial') return false;
    this.vida = Math.max(0, this.vida - dano);
    this.invencivel = 0.9;
    this.vel.x = dirX * 5; this.vel.z = dirZ * 5;
    this.proximoGolpe = false;
    // Troca o estado na hora (livro de erros nº 12)
    this.acao = this.vida <= 0 ? { tipo: 'nocaute', t: 0, dur: 2.0 } : { tipo: 'apanhou', t: 0, dur: 0.35 };
    this.mundo.tremer(0.13); window.Som?.tocar('ai');
    return true;
  }

  atualizar(dt, entrada, yawCamera) {
    this.invencivel = Math.max(0, this.invencivel - dt);
    this.recargaEspecial = Math.max(0, this.recargaEspecial - dt);
    this.janelaCombo = Math.max(0, this.janelaCombo - dt);
    if (this.furia > 0) { // brilho amarelo enquanto dura a fúria
      this.furia = Math.max(0, this.furia - dt);
      if (this.mundo.efeitos && Math.random() < dt * 14) this.mundo.efeitos.rastro(this._mao.set(this.pos.x, this.pos.y + 1 + Math.random() * 0.7, this.pos.z), AMARELO, 1);
      this.personagem.piscar?.(0xffb000, this.furia > 0 ? 0.06 + Math.sin(performance.now() * 0.012) * 0.03 : 0);
    }
    const travado = this.acao?.tipo === 'apanhou' || this.acao?.tipo === 'nocaute';

    // ---------- Botões de luta ----------
    if (!travado) {
      if (entrada.especialApertou && this.recargaEspecial <= 0) {
        this.iniciarEspecial();
      } else if (entrada.ataqueApertou) {
        if (!this.acao) this.iniciarGolpe(this.janelaCombo > 0 && this.ultimoGolpe < 3 ? this.ultimoGolpe + 1 : 1);
        else if (this.acao.tipo === 'golpe') this.proximoGolpe = true;
      }
    }

    // ---------- Andar ----------
    const mag = Math.min(1, Math.hypot(entrada.x, entrada.y));
    const fx = Math.sin(yawCamera), fz = Math.cos(yawCamera);   // frente da câmera
    const dx = -Math.cos(yawCamera), dz = Math.sin(yawCamera);  // direita da câmera
    let alvoX = 0, alvoZ = 0;
    this.andando = mag > 0.15 && !travado;
    if (this.andando) {
      const mx = (fx * entrada.y + dx * entrada.x) / mag;
      const mz = (fz * entrada.y + dz * entrada.x) / mag;
      // Empurrou o joystick até a borda = corre
      let velocidade = mag > 0.85 ? VEL_CORRER : VEL_ANDAR * Math.max(mag, 0.55);
      if (this.planando) velocidade = VEL_PLANAR;
      if (this.furia > 0) velocidade *= 1.15;
      if (this.acao) velocidade *= 0.2; // no meio do golpe quase não anda
      alvoX = mx * velocidade;
      alvoZ = mz * velocidade;
      if (!this.acao) {
        const angulo = Math.atan2(mx, mz);
        this.direcao += difAngulo(this.direcao, angulo) * (1 - Math.exp(-14 * dt));
      }
    }
    const pega = this.noChao ? (this.acao ? 7 : 14) : 4.5; // no ar muda de direção mais devagar
    this.vel.x = suave(this.vel.x, alvoX, pega, dt);
    this.vel.z = suave(this.vel.z, alvoZ, pega, dt);

    // ---------- Ação em andamento ----------
    let progresso = 0;
    if (this.acao) {
      const a = this.acao;
      a.t += dt;
      progresso = Math.min(1, a.t / a.dur);
      if (a.tipo === 'golpe') {
        if (!a.bateu && a.t >= a.dur * 0.38) {
          a.bateu = true;
          this.acertar(ALCANCE_GARRA, this.furia > 0 ? 2 : 1, a.n === 3 || this.furia > 0, null);
        }
        if (a.t >= a.dur) {
          this.ultimoGolpe = a.n;
          this.janelaCombo = 0.5;
          this.acao = null;
          if (this.proximoGolpe && a.n < 3) this.iniciarGolpe(a.n + 1);
        }
      } else if (a.tipo === 'especial') {
        // Mergulho pra frente soltando fogo vermelho pelas mãos
        if (a.t < 0.3) {
          this.vel.x = Math.sin(this.direcao) * 11;
          this.vel.z = Math.cos(this.direcao) * 11;
          if (this.vel.y < 0) this.vel.y = 0;
          this.acertar(ALCANCE_FOGO, 2, true, a.atingidos);
        }
        if (this.mundo.efeitos && a.t < 0.45) {
          for (const m of [0, 1]) {
            this.personagem.posMao(m, this._mao);
            this.mundo.efeitos.rastro(this._mao, VERMELHO, 4);
          }
        }
        if (a.t >= a.dur) this.acao = null;
      } else if (a.tipo === 'apanhou') {
        if (a.t >= a.dur) this.acao = null;
      } else if (a.tipo === 'nocaute') {
        // Piloto: o Vlad cai, levanta sozinho e volta com a vida cheia
        if (a.t >= a.dur) { this.acao = null; this.vida = this.vidaMax; this.invencivel = 1.8; }
      }
    }

    // ---------- Pulo (com perdão de borda e de toque adiantado) ----------
    this.tempoForaDoChao = this.noChao ? 0 : this.tempoForaDoChao + dt;
    this.puloGuardado = entrada.puloApertou ? 0.14 : Math.max(0, this.puloGuardado - dt);
    if (!travado && this.puloGuardado > 0 && this.tempoForaDoChao < 0.12 && this.vel.y <= 0.01) {
      this.vel.y = FORCA_PULO;
      this.noChao = false;
      window.Som?.tocar('pulo');
      this.tempoForaDoChao = 1;
      this.puloGuardado = 0;
    }

    // ---------- Gravidade; segurando o pulo na descida = plana com a capa ----------
    this.planando = this.plana && !this.noChao && !this.acao && entrada.pulo && this.vel.y < 0;
    if (this.planando && this.vel.y <= -QUEDA_PLANANDO) {
      // A capa segura a queda: a velocidade vai pra um valor baixinho e fica lá
      this.vel.y = suave(this.vel.y, -QUEDA_PLANANDO, 10, dt);
    } else {
      this.vel.y -= GRAVIDADE * dt;
    }
    if (this.vel.y < -30) this.vel.y = -30;

    moverCorpo(this, dt, this.colisores);

    // Caiu do telhado: volta pro último lugar seguro
    if (this.noChao && !this.acao) {
      this.relogioSeguro += dt;
      if (this.relogioSeguro > 0.4) { this.relogioSeguro = 0; this.lugarSeguro.copy(this.pos); }
    }
    if (this.pos.y < -14) {
      this.pos.copy(this.lugarSeguro);
      this.vel.set(0, 0, 0);
    }

    // ---------- Estado da animação (sempre um estado válido) ----------
    const velChao = Math.hypot(this.vel.x, this.vel.z);
    if (this.acao) {
      const a = this.acao;
      this.estado = a.tipo === 'golpe' ? 'golpe' + a.n : a.tipo;
    } else if (this.noChao) {
      this.estado = velChao > 4.3 ? 'correr' : velChao > 0.35 ? 'andar' : 'parado';
    } else {
      this.estado = this.planando ? 'planar' : this.vel.y > 0 ? 'pular' : 'cair';
    }

    // Pisca enquanto está invencível depois de apanhar
    this.personagem.raiz.visible = !(this.invencivel > 0 && !this.caido && Math.sin(this.invencivel * 40) > 0.3);
    this.personagem.raiz.rotation.y = this.direcao;
    this.personagem.atualizar(dt, { estado: this.estado, velocidade: velChao, progresso });
  }
}

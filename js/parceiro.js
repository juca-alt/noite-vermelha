// Aleksei, o parceiro controlado pelo computador.
// Segue o Vlad a 2–4 m, sai da frente da câmera, bate no inimigo mais perto
// e entra em MODO FÚRIA (olhos amarelos) quando a vida do Vlad fica baixa.
import * as THREE from 'three';
import { moverCorpo, suave, difAngulo } from './fisica.js';

const VEL_ANDAR = 2.8, VEL_CORRER = 7.0, VEL_FURIA = 7.8, GRAVIDADE = 26;
const PERTO = 2.2, LONGE = 3.8;           // faixa de distância do Vlad
const RAIO_DE_LUTA = 9;                   // só briga com inimigo até essa distância do Vlad
const VIDA_DA_FURIA = 0.4;                // fração da vida do Vlad que liga a fúria
const AMARELO = [1, 0.8, 0.15], BRANCO = [0.9, 0.9, 1];

export class Parceiro {
  constructor(personagem, colisores, lider) {
    this.personagem = personagem;
    this.colisores = colisores;
    this.lider = lider;                    // o Vlad
    this.pos = personagem.raiz.position;
    this.pos.set(lider.pos.x + 2.5, lider.pos.y, lider.pos.z + 0.5);
    this.vel = new THREE.Vector3();
    this.raio = 0.35;
    this.altura = 1.8;
    this.noChao = true;
    this.direcao = 0;
    this.caido = false;                    // no piloto o Aleksei não é nocauteado
    this.seguindo = false;
    this.acao = null;                      // { tipo: 'golpe'|'apanhou', ... }
    this.ladoDoSoco = 1;
    this.descanso = 0;                     // tempo entre um soco e outro
    this.preso = 0;
    this.longeDemais = 0;
    this.furia = false;
    this.temFuria = true;                  // só o Aleksei tem Modo Fúria (o Vlad de parceiro não)
    this.aoMudarFuria = () => {};
    this.mundo = { inimigos: [], efeitos: null, tremer() {} };

    // Olhos amarelos da fúria: cor + uma luzinha, tudo em código
    this.corOlhos = personagem.olhos ? personagem.olhos.color.clone() : null;
    this.luzFuria = new THREE.PointLight(0xffc21a, 0, 5, 2);
    this.luzFuria.position.set(0, 1.7, 0.25);
    personagem.raiz.add(this.luzFuria);
    this._p = new THREE.Vector3();
  }

  // Troca o boneco (escolha de herói): quando o jogador é o Aleksei, o parceiro é o Vlad
  virar(personagem, temFuria) {
    this.ligarFuria(false);
    const onde = this.pos.clone();
    this.personagem = personagem; this.pos = personagem.raiz.position; this.pos.copy(onde);
    this.temFuria = temFuria;
    this.corOlhos = personagem.olhos ? personagem.olhos.color.clone() : null;
    personagem.raiz.add(this.luzFuria);
  }

  // Os capangas também batem nele: só cambaleia
  levarDano(dano, dirX, dirZ) {
    if (this.furia) return false;          // em fúria ele não recua
    this.vel.x = dirX * 3.5; this.vel.z = dirZ * 3.5;
    this.acao = { tipo: 'apanhou', t: 0, dur: 0.3 };
    return true;
  }

  // Aparece ao lado do Vlad (quando cai do telhado ou fica pra trás)
  voltarProLider() {
    const s = this.lider.lugarSeguro;
    this.pos.set(s.x, s.y + 3, s.z);
    this.vel.set(0, 0, 0);
    this.noChao = false;
    this.longeDemais = 0;
    this.mundo.efeitos?.faiscas(this._p.set(s.x, s.y + 1.2, s.z), BRANCO, 14, 3);
  }

  ligarFuria(liga) {
    if (liga === this.furia) return;
    this.furia = liga;
    if (this.personagem.olhos) this.personagem.olhos.color.set(liga ? 0xffd21a : this.corOlhos);
    if (liga && this.personagem.olhos) this.personagem.olhos.color.multiplyScalar(2.4); // aceso = ganha halo
    this.luzFuria.intensity = liga ? 2.5 : 0;
    this.personagem.mostrarOlhos?.(liga);
    if (liga) window.Som?.tocar('furia');
    this.aoMudarFuria(liga);
  }

  // Nas cenas (diálogos e final) ele não pensa: fica parado, olhando pra quem conversa com ele
  atualizarEmCena(dt, olharX, olharZ) {
    this.ligarFuria(false);
    this.acao = null; this.seguindo = false; this.longeDemais = 0;
    this.direcao += difAngulo(this.direcao, Math.atan2(olharX - this.pos.x, olharZ - this.pos.z)) * (1 - Math.exp(-8 * dt));
    this.vel.x = suave(this.vel.x, 0, 10, dt);
    this.vel.z = suave(this.vel.z, 0, 10, dt);
    this.vel.y = Math.max(-30, this.vel.y - GRAVIDADE * dt);
    moverCorpo(this, dt, this.colisores);
    if (this.pos.y < -14) this.voltarProLider();
    this.personagem.piscar(0xffb000, 0);
    this.personagem.raiz.rotation.y = this.direcao;
    this.personagem.atualizar(dt, { estado: this.noChao ? 'parado' : 'cair', velocidade: 0, progresso: 0 });
  }

  atualizar(dt, posCamera) {
    const L = this.lider;
    this.descanso = Math.max(0, this.descanso - dt);

    // ---------- Modo Fúria automático ----------
    this.ligarFuria(this.temFuria && !L.caido && L.vida <= L.vidaMax * VIDA_DA_FURIA);
    if (this.furia && this.mundo.efeitos && Math.random() < dt * 14) {
      this.mundo.efeitos.rastro(this._p.set(this.pos.x, this.pos.y + 1.0 + Math.random() * 0.7, this.pos.z), AMARELO, 1);
    }

    // ---------- Escolhe o inimigo mais perto (que esteja perto do Vlad) ----------
    let inimigo = null, distInimigo = Infinity;
    for (const i of this.mundo.inimigos) {
      if (!i.vivo || Math.abs(i.pos.y - this.pos.y) > 2) continue;
      if (Math.hypot(i.pos.x - L.pos.x, i.pos.z - L.pos.z) > RAIO_DE_LUTA) continue;
      const d = Math.hypot(i.pos.x - this.pos.x, i.pos.z - this.pos.z);
      if (d < distInimigo) { distInimigo = d; inimigo = i; }
    }

    const dxL = L.pos.x - this.pos.x, dzL = L.pos.z - this.pos.z;
    const distLider = Math.hypot(dxL, dzL);
    let alvoVx = 0, alvoVz = 0, olharX = 0, olharZ = 0;
    const rapido = this.furia ? VEL_FURIA : VEL_CORRER;
    const travado = this.acao !== null;

    if (!travado) {
      if (inimigo) {
        // Vai até o inimigo e bate
        const ix = (inimigo.pos.x - this.pos.x) / Math.max(distInimigo, 0.001);
        const iz = (inimigo.pos.z - this.pos.z) / Math.max(distInimigo, 0.001);
        olharX = ix; olharZ = iz;
        if (distInimigo > 1.45) { alvoVx = ix * rapido; alvoVz = iz * rapido; }
        else if (this.descanso <= 0 && this.noChao) {
          this.acao = { tipo: 'golpe', t: 0, dur: this.furia ? 0.26 : 0.34, bateu: false, alvo: inimigo, lado: this.ladoDoSoco };
          this.ladoDoSoco = -this.ladoDoSoco;
          this.direcao = Math.atan2(ix, iz);
        }
      } else {
        // Segue o Vlad: anda quando passa de 3,8 m, para quando chega a 2,2 m
        if (distLider > LONGE) this.seguindo = true;
        // O lugar dele é AO LADO do Vlad (visto da câmera), nunca atrás: atrás é onde a câmera fica.
        const kx = L.pos.x - posCamera.x, kz = L.pos.z - posCamera.z, kc = Math.hypot(kx, kz) || 1;
        const ladoX = -kz / kc, ladoZ = kx / kc;
        const meuLado = ((this.pos.x - L.pos.x) * ladoX + (this.pos.z - L.pos.z) * ladoZ) >= 0 ? 1 : -1;
        const vagaX = L.pos.x + ladoX * meuLado * 2.3 + (kx / kc) * 0.4;
        const vagaZ = L.pos.z + ladoZ * meuLado * 2.3 + (kz / kc) * 0.4;
        const vx = vagaX - this.pos.x, vz = vagaZ - this.pos.z, distVaga = Math.hypot(vx, vz);
        if (distVaga < 0.7 || (distLider < PERTO && !L.andando)) this.seguindo = false;
        if (this.seguindo && distVaga > 0.01) {
          const v = distVaga > 4.5 ? rapido * 1.15 : distVaga > 1.6 ? rapido : VEL_ANDAR;
          alvoVx = (vx / distVaga) * v; alvoVz = (vz / distVaga) * v;
          olharX = vx; olharZ = vz;
        } else if (distLider < 1.3 && distLider > 0.001) {
          // Perto demais: dá espaço
          alvoVx = -(dxL / distLider) * VEL_ANDAR; alvoVz = -(dzL / distLider) * VEL_ANDAR;
        }
      }

      // ---------- Nunca fica entre a câmera e o Vlad ----------
      // Mede a distância dele até a linha câmera→Vlad; se estiver em cima da linha, sai pro lado.
      const cx = L.pos.x - posCamera.x, cz = L.pos.z - posCamera.z;
      const comp = Math.hypot(cx, cz);
      if (comp > 0.5) {
        const ux = cx / comp, uz = cz / comp;
        const ax = this.pos.x - posCamera.x, az = this.pos.z - posCamera.z;
        const ao_longo = ax * ux + az * uz;              // quanto ele está "pra dentro" da linha
        const lado = ax * -uz + az * ux;                 // quanto está pro lado da linha
        if (ao_longo > -0.5 && ao_longo < comp + 0.8 && Math.abs(lado) < 1.6) {
          const s = lado >= 0 ? 1 : -1;
          const forca = (1.6 - Math.abs(lado)) / 1.6 * 9 + 3;
          alvoVx += -uz * s * forca; alvoVz += ux * s * forca;
        }
      }
    }

    // ---------- Soco / cambaleio em andamento ----------
    let progresso = 0, anim = null;
    if (this.acao) {
      const a = this.acao;
      a.t += dt;
      progresso = Math.min(1, a.t / a.dur);
      if (a.tipo === 'golpe') {
        anim = a.lado > 0 ? 'golpe1' : 'golpe2';
        if (!a.bateu && a.t >= a.dur * 0.4) {
          a.bateu = true;
          const i = a.alvo;
          const dx = i.pos.x - this.pos.x, dz = i.pos.z - this.pos.z, d = Math.hypot(dx, dz);
          if (i.vivo && d < 2.1) {
            i.levarGolpe(this.furia ? 2 : 1, dx / Math.max(d, 0.001), dz / Math.max(d, 0.001), this.furia);
            window.Som?.tocar(this.furia ? 'golpe_forte' : 'golpe');
            this.mundo.efeitos?.faiscas(this._p.set(i.pos.x, i.pos.y + 1.2, i.pos.z), this.furia ? AMARELO : BRANCO, this.furia ? 18 : 9, this.furia ? 6 : 3.5);
            if (this.furia) this.mundo.tremer(0.07);
          }
        }
        if (a.t >= a.dur) { this.acao = null; this.descanso = this.furia ? 0.3 : 0.95; }
      } else {
        anim = 'apanhou';
        if (a.t >= a.dur) this.acao = null;
      }
    }

    // ---------- Movimento ----------
    if (!travado && (olharX !== 0 || olharZ !== 0)) {
      this.direcao += difAngulo(this.direcao, Math.atan2(olharX, olharZ)) * (1 - Math.exp(-12 * dt));
    }
    const querAndar = Math.hypot(alvoVx, alvoVz) > 0.5;
    const pega = this.noChao ? 10 : 2;
    this.vel.x = suave(this.vel.x, alvoVx, pega, dt);
    this.vel.z = suave(this.vel.z, alvoVz, pega, dt);
    // Preso numa mureta ou degrau, ou o Vlad está mais alto: pula
    this.preso = querAndar && Math.hypot(this.vel.x, this.vel.z) < 0.7 ? this.preso + dt : 0;
    if (this.noChao && !travado && (this.preso > 0.4 || (this.seguindo && L.noChao && L.pos.y - this.pos.y > 0.6 && distLider < 3))) {
      this.vel.y = 9.4; this.noChao = false; this.preso = 0;
    }
    this.vel.y = Math.max(-30, this.vel.y - GRAVIDADE * dt);
    moverCorpo(this, dt, this.colisores);

    // Não fica em cima do Vlad
    const d2 = Math.hypot(this.pos.x - L.pos.x, this.pos.z - L.pos.z);
    if (d2 < 0.85 && d2 > 0.001 && Math.abs(L.pos.y - this.pos.y) < 1.5) {
      const e = 0.85 - d2;
      this.pos.x += ((this.pos.x - L.pos.x) / d2) * e; this.pos.z += ((this.pos.z - L.pos.z) / d2) * e;
    }

    // Caiu do telhado ou ficou muito pra trás (ex.: o Vlad planou pro outro telhado): reaparece do lado dele
    const separado = distLider > 9 || Math.abs(L.pos.y - this.pos.y) > 3;
    this.longeDemais = separado && L.noChao ? this.longeDemais + dt : 0;
    if (this.pos.y < -14 || this.longeDemais > 2.2) this.voltarProLider();

    // ---------- Animação ----------
    const velChao = Math.hypot(this.vel.x, this.vel.z);
    if (!anim) {
      if (!this.noChao) anim = this.vel.y > 0 ? 'pular' : 'cair';
      else anim = velChao > 4.3 ? 'correr' : velChao > 0.35 ? 'andar' : 'parado';
    }
    // Em fúria o corpo ganha um brilho amarelo que pulsa
    this.personagem.piscar(0xffb000, this.furia ? 0.06 + Math.sin(performance.now() * 0.012) * 0.03 : 0);
    this.personagem.raiz.rotation.y = this.direcao;
    this.personagem.atualizar(dt, { estado: anim, velocidade: velChao, progresso });
  }
}

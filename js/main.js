// Noite Vermelha — Piloto 3D. Arquivo principal: monta tudo e roda o laço do jogo.
import * as THREE from 'three';
import { criarCenario } from './cenario.js';
import { criarPersonagem } from './personagem.js';
import { Jogador } from './jogador.js';
import { CameraJogo } from './camera.js';
import { Ondas } from './inimigos.js';
import { Efeitos } from './efeitos.js';
import { Parceiro } from './parceiro.js';
import { Dialogo } from './dialogo.js';
import { Cinema } from './cinema.js';
import { Brilho } from './brilho.js';
import { Morcegos } from './morcegos.js';
import { LutaDeChefe, ELENCO } from './chefe.js';
import { criarCastelo } from './castelo.js';
import { difAngulo } from './fisica.js';
import { entrada, iniciarControles, ligarControles, lerDirecao, fimDoQuadro } from './controles.js';

const tela = document.getElementById('jogo');
const msgInicio = document.getElementById('inicio-msg');

async function iniciar() {
  // ---------- Renderizador (ajustado pro iPad) ----------
  const renderizador = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
  renderizador.outputColorSpace = THREE.SRGBColorSpace;
  renderizador.shadowMap.enabled = true;
  renderizador.shadowMap.type = THREE.PCFSoftShadowMap;

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2000);

  cena.add(camera); // a câmera entra na cena pra carregar os morcegos presos nela
  const brilho = new Brilho(renderizador, cena, camera);
  const morcegos = new Morcegos(camera);
  let pixelRatio = Math.min(devicePixelRatio, 1.5);

  const ajustarTela = () => {
    renderizador.setPixelRatio(pixelRatio);
    renderizador.setSize(innerWidth, innerHeight, false);
    brilho.ajustarTela(innerWidth, innerHeight, pixelRatio);
    camera.aspect = innerWidth / innerHeight;
    // Tela em pé (celular): abre mais o campo de visão pra caber a cena
    camera.fov = camera.aspect < 1 ? 78 : 58;
    camera.updateProjectionMatrix();
  };
  ajustarTela();
  addEventListener('resize', ajustarTela);
  addEventListener('orientationchange', () => setTimeout(ajustarTela, 250));

  // ---------- Mundo ----------
  const cenario = criarCenario(cena);
  const config = await (await fetch('personagens.json', { cache: 'no-store' })).json();
  const falas = await (await fetch('falas.json', { cache: 'no-store' })).json();

  const vlad = await criarPersonagem(config.vlad);
  cena.add(vlad.raiz);
  const jogador = new Jogador(vlad, cenario.colisores, new THREE.Vector3(0, 0, -2));
  const cam = new CameraJogo(camera, cenario.colisores);

  // Luta: faíscas, capangas em 2 ondas e a "ponte" entre eles e o Vlad
  const efeitos = new Efeitos(cena);
  const ondas = new Ondas([2, 3]);
  await ondas.preparar(cena, config.capanga, cenario.colisores);
  // Impacto forte = tremor + clarão rápido na tela
  const elClarao = document.getElementById('clarao');
  let clarao = 0, claraoNaTela = 0, lento = 0;
  jogador.mundo = { inimigos: ondas.capangas, efeitos, tremer: (f) => { cam.tremer(f); if (f >= 0.1) clarao = Math.max(clarao, 0.16); } };
  // Último golpe de cada onda: 0,3 s de câmera lenta
  ondas.aoUltimoGolpe = () => { lento = 0.3; clarao = 0.3; cam.tremer(0.14); };

  // Aleksei, o parceiro do computador
  const aleksei = await criarPersonagem(config.aleksei);
  cena.add(aleksei.raiz);
  const parceiro = new Parceiro(aleksei, cenario.colisores, jogador);
  parceiro.mundo = jogador.mundo;
  const herois = [jogador, parceiro];

  // ---------- Cenas: diálogo de abertura → luta → diálogo final → giro + "Continua…" ----------
  const dialogo = new Dialogo();
  await dialogo.preparar(config);
  const cinema = new Cinema(camera, cenario.colisores);
  const SEM_TOQUE = { x: 0, y: 0, pulo: false, puloApertou: false, ataqueApertou: false, especialApertou: false, camDX: 0, camDY: 0 };
  let fase = 'abertura';   // abertura → luta → respiro → corteChefe → chefe → corte → conversa → giro
  let respiro = 0, tempoGiro = 0, tempoCorte = 0, focoCena = 0;
  // Emenda suave da câmera da cena pra câmera do jogo
  let emenda = 1;
  const emendaPos = new THREE.Vector3(), emendaGiro = new THREE.Quaternion();
  const jogoPos = new THREE.Vector3(), jogoGiro = new THREE.Quaternion();
  let idHeroi = 'vlad'; // quem o jogador escolheu na tela inicial
  dialogo.aoFalar = (quem) => { focoCena = quem === idHeroi ? -1 : 1; window.Som?.tocar('fala'); };

  // O "palco" das cenas: meio do telhado, os dois frente a frente (na tela: Vlad à esquerda, Aleksei à direita)
  function porNoPalco() {
    jogador.pos.set(0, 0, -2); jogador.vel.set(0, 0, 0); jogador.direcao = -Math.PI / 2;
    parceiro.pos.set(-2.7, 0, -2); parceiro.vel.set(0, 0, 0); parceiro.direcao = Math.PI / 2;
  }
  // Abertura: os dois rivais se encaram no telhado
  porNoPalco();
  cinema.enquadrar(jogador.pos, parceiro.pos, null);
  cinema.angulo = Math.PI; // câmera do lado de trás do telhado, olhando pra cidade

  function comecarLuta() {
    document.body.classList.remove('em-cena');
    morcegos.soltar(); window.Som?.tocar('morcegos'); window.Som?.musica('luta');
    fase = 'luta';
    ondas.recomecar(1.5);
    // A câmera do jogo assume a partir de onde a câmera da cena estava
    emendaPos.copy(camera.position); emendaGiro.copy(camera.quaternion); emenda = 0;
    cam.yaw = cinema.angulo + Math.PI;
    cam.inclinacao = 0.26; cam.semMexer = 0; cam._primeira = true;
  }

  // ---------- Luta de chefe: as figuras do jogo 2D dentro do telhado, com a câmera de lado ----------
  const luta = new LutaDeChefe(cena, camera, efeitos, {
    clarao: (f) => { clarao = Math.max(clarao, f); },
  });
  await luta.preparar(['vlad', 'aleksei', 'lobisomem', 'dimitri', 'edward', 'forma_final']);
  const castelo = criarCastelo(cena);
  // As lutas de chefe, em ordem: Lobisomem no telhado → Conde Edward no salão do castelo
  const LUTAS = [
    { chefe: 'lobisomem', centro: new THREE.Vector3(0, 0, 2), castelo: false },
    { chefe: 'edward', centro: castelo.centro, castelo: true, viraEm: 'forma_final' }, // ao cair, vira a Forma Final na hora
    { chefe: 'forma_final', centro: castelo.centro, castelo: true },                      // perdeu pra ela? repete só ela
  ];
  let lutaAtual = 0, manterBarras = false;
  // Aquecimento: manda as figuras e o castelo pra placa de vídeo já no carregamento,
  // pra não dar uma travadinha na primeira vez que cada chefe aparece
  for (const cfg of Object.values(ELENCO)) for (const pose of Object.values(cfg.poses)) if (pose.tex) renderizador.initTexture(pose.tex);
  castelo.mostrar(true); luta.comecar('lobisomem'); renderizador.compile(cena, camera); luta.encerrar(); castelo.mostrar(false);
  const botaoDimitri = document.getElementById('b-dimitri');
  const barraEspecial = document.getElementById('barra-especial'), cheiaEspecial = document.getElementById('especial-cheia');
  const barraDimitri = document.getElementById('barra-dimitri'), cheiaDimitri = document.getElementById('dimitri-cheia');
  botaoDimitri.classList.add('recarga'); // fora da luta de chefe o Dimitri fica apagado
  const barraChefe = document.getElementById('vida-chefe-cheia'), nomeChefe = document.getElementById('vida-chefe-nome');
  const centroDaLuta = new THREE.Vector3(0, 0, 2);
  // Corte pro preto com morcegos, e a luta de chefe é montada no escuro
  function comecarChefe(n = 0) {
    lutaAtual = n; manterBarras = n > 0; // especial e Dimitri continuam de uma luta pra outra
    fase = 'corteChefe'; tempoCorte = 0;
    morcegos.soltar(); window.Som?.tocar('morcegos');
  }
  let chefeJaVeio = false;
  function montarChefe(n = lutaAtual) {
    chefeJaVeio = true; lutaAtual = n;
    const L = LUTAS[n];
    castelo.mostrar(L.castelo);
    // Os bonecos do piloto saem; entram as figuras
    jogador.personagem.raiz.visible = false; parceiro.personagem.raiz.visible = false;
    for (const c of ondas.capangas) { c.estado = 'fora'; c.personagem.raiz.visible = false; }
    luta.comecar(L.chefe, L.centro, manterBarras, { viraEm: L.viraEm, ultimo: n === LUTAS.length - 1 && !L.viraEm }); manterBarras = false;
    rotuloDoChefe();
    fase = 'chefe';
    document.body.classList.remove('escuro', 'em-cena'); document.body.classList.add('chefe');
    window.Som?.musica('luta'); window.Som?.tocar('rugido');
    mostrarRecado(`CHEFE: ${luta.chefe.cfg.nome.toUpperCase()}!`, 2.4);
  }
  // Em cima da barra do chefe: "LUTA 2 DE 3 · CONDE EDWARD"
  let chefeNaTela = null;
  function rotuloDoChefe() {
    chefeNaTela = luta.chefe.cfg;
    nomeChefe.textContent = `LUTA ${lutaAtual + 1} DE ${LUTAS.length} · ${chefeNaTela.nome.toUpperCase()}`;
  }
  function sairDoChefe() {
    luta.encerrar(); castelo.mostrar(false);
    document.body.classList.remove('chefe');
    botaoDimitri.classList.add('recarga');
    jogador.personagem.raiz.visible = true; parceiro.personagem.raiz.visible = true;
  }
  // Derrota: um toque (ou tecla) repete a luta de chefe
  const tentarDeNovo = () => { if (fase === 'chefe' && luta.fim === 'derrota' && luta.fimT > 1.5) montarChefe(); };
  addEventListener('pointerdown', tentarDeNovo);
  addEventListener('keydown', (e) => { if (!e.repeat) tentarDeNovo(); });

  // Final: corte rápido pro preto, os dois voltam pro meio do telhado (lugar livre pra câmera girar)
  function comecarFinal() {
    fase = 'corte'; tempoCorte = 0;
    document.body.classList.add('em-cena');
    morcegos.soltar(); // a revoada passa e a tela escurece atrás dela
    window.Som?.tocar('morcegos'); window.Som?.musica('calma'); window.Som?.tocar('vitoria');
  }
  function montarFinal() {
    sairDoChefe();
    porNoPalco();
    jogador.vida = jogador.vidaMax; jogador.invencivel = 0; jogador.acao = null;
    jogador.personagem.raiz.visible = true;
    cinema.enquadrar(jogador.pos, parceiro.pos, null);
    cinema.angulo = Math.PI;
    fase = 'conversa';
    document.body.classList.remove('escuro');
    dialogo.abrir(falas.final, () => {
      // Fim do piloto: a câmera gira devagar em volta dos dois
      fase = 'giro'; tempoGiro = 0; focoCena = 0;
      cinema.giro = 0.32; cinema.raioAlvo = 6.2; cinema.alturaAlvo = 2.5; cinema.baixaAlvo = 0;
    });
  }

  document.getElementById('cena-toque').addEventListener('pointerdown', () => {
    if (fase === 'giro' && tempoGiro > 6) location.reload(); // jogar de novo
  });

  // Tela: vida, recarga do especial e recados
  const barraVida = document.getElementById('vida-cheia');
  const botaoEspecial = document.getElementById('b-especial');
  const recado = document.getElementById('recado');
  let tempoRecado = 0;
  const mostrarRecado = (texto, segundos = 2.2) => {
    recado.textContent = texto; recado.classList.add('aparece'); tempoRecado = segundos;
  };
  parceiro.aoMudarFuria = (liga) => { if (liga) mostrarRecado('Aleksei: MODO FÚRIA!', 2.4); };
  jogador.aoFuria = () => mostrarRecado('MODO FÚRIA!', 1.6);
  // Escolha de herói: o jogador fica com o boneco escolhido e o outro vira o parceiro do computador
  function escolherHeroi(id) {
    idHeroi = id === 'aleksei' ? 'aleksei' : 'vlad';
    if (idHeroi === 'aleksei') { jogador.virar(aleksei, 'aleksei'); parceiro.virar(vlad, false); }
    luta.idHeroi = idHeroi;
    document.getElementById('vida-nome').textContent = idHeroi.toUpperCase();
    porNoPalco();
    cinema.enquadrar(jogador.pos, parceiro.pos, null);
  }
  ondas.aoMudar = (o) => {
    if (o === 'fim') {
      // Um respiro e entra o chefe
      mostrarRecado('Ondas vencidas!', 1.8);
      fase = 'respiro'; respiro = 1.8;
    } else {
      mostrarRecado(`Onda ${o + 1}`);
    }
  };

  iniciarControles();

  // ---------- Medidor de FPS escondido: toque triplo no canto de cima, à esquerda ----------
  const caixaFps = document.getElementById('fps');
  let toquesCanto = 0, ultimoToqueCanto = 0, fpsLigado = false;
  document.getElementById('canto-fps').addEventListener('pointerdown', () => {
    const agora = performance.now();
    toquesCanto = agora - ultimoToqueCanto < 600 ? toquesCanto + 1 : 1;
    ultimoToqueCanto = agora;
    if (toquesCanto >= 3) {
      toquesCanto = 0;
      fpsLigado = !fpsLigado;
      caixaFps.style.display = fpsLigado ? 'block' : 'none';
    }
  });
  let quadros = 0, somaTempo = 0, piorQuadro = 0;
  let vigiaQuadros = 0, vigiaTempo = 0, segundosLentos = 0, economia = '';
  // Toque triplo no canto de cima, à DIREITA: liga/desliga o brilho na mão (pra comparar o FPS)
  let toquesBrilho = 0, ultimoToqueBrilho = 0;
  document.getElementById('canto-brilho').addEventListener('pointerdown', () => {
    const agora = performance.now();
    toquesBrilho = agora - ultimoToqueBrilho < 600 ? toquesBrilho + 1 : 1;
    ultimoToqueBrilho = agora;
    if (toquesBrilho >= 3) {
      toquesBrilho = 0; brilho.ligar(!brilho.ligado); economia = ''; segundosLentos = 0;
      mostrarRecado(brilho.ligado ? 'Brilho ligado' : 'Brilho desligado', 1.2);
    }
  });

  // ---------- Um passo do jogo ----------
  function passo(dt) {
    morcegos.atualizar(dt);
    if (clarao > 0 || claraoNaTela > 0) {
      clarao = Math.max(0, clarao - dt * 1.6);
      const v = Math.round(clarao * 100) / 100;
      if (v !== claraoNaTela) { claraoNaTela = v; elClarao.style.opacity = v; }
    }
    // Câmera lenta: o mundo anda a 1/4 da velocidade por um instante
    if (lento > 0) { lento -= dt; dt *= 0.25; }
    lerDirecao();
    if (fase === 'luta' || fase === 'respiro') {
      jogador.atualizar(dt, entrada, cam.yaw);
      parceiro.atualizar(dt, camera.position);
      ondas.atualizar(dt, herois);
      efeitos.atualizar(dt);
      cam.atualizar(dt, entrada, jogador);
      if (emenda < 1) {
        // Primeiro instante depois da cena: mistura a câmera da cena com a do jogo
        emenda = Math.min(1, emenda + dt / 0.8);
        const k = emenda * emenda * (3 - 2 * emenda);
        jogoPos.copy(camera.position); jogoGiro.copy(camera.quaternion);
        camera.position.lerpVectors(emendaPos, jogoPos, k);
        camera.quaternion.slerpQuaternions(emendaGiro, jogoGiro, k);
      }
      if (fase === 'respiro') {
        respiro -= dt;
        const prontos = jogador.noChao && !jogador.acao && parceiro.noChao;
        if ((respiro <= 0 && prontos) || respiro < -3) comecarChefe();
      }
    } else if (fase === 'corteChefe') {
      // Tela escurecendo antes do chefe (vindo dos capangas ou de outra luta de chefe)
      if (luta.ativa) luta.atualizar(dt, null);
      else { jogador.atualizar(dt, SEM_TOQUE, cam.yaw); parceiro.atualizarEmCena(dt, jogador.pos.x, jogador.pos.z); }
      efeitos.atualizar(dt);
      tempoCorte += dt;
      if (tempoCorte > 0.4) document.body.classList.add('escuro');
      if (tempoCorte > 0.9) montarChefe();
    } else if (fase === 'chefe') {
      luta.atualizar(dt, entrada);
      efeitos.atualizar(dt);
      if (chefeNaTela !== luta.chefe.cfg) { // transformou: passa a valer a luta seguinte
        lutaAtual = Math.min(lutaAtual + 1, LUTAS.length - 1); rotuloDoChefe();
      }
      if (luta.recado) { mostrarRecado(luta.recado, luta.recado === luta.chefe.cfg.dica ? 3 : 1.3); luta.recado = null; }
      if (luta.fim === 'derrota' && luta.fimT > 1.5 && tempoRecado <= 0) mostrarRecado('Toque para tentar de novo', 60);
      if (luta.fim === 'vitoria' && luta.fimT > 2.2) { if (lutaAtual + 1 < LUTAS.length) comecarChefe(lutaAtual + 1); else comecarFinal(); }
    } else if (fase === 'corte') {
      // Tela escurecendo: o jogo segue um instante e então a cena final é montada
      if (luta.ativa) luta.atualizar(dt, null);
      jogador.atualizar(dt, SEM_TOQUE, cam.yaw);
      parceiro.atualizarEmCena(dt, jogador.pos.x, jogador.pos.z);
      efeitos.atualizar(dt);
      tempoCorte += dt;
      if (tempoCorte > 0.4) document.body.classList.add('escuro');
      if (tempoCorte > 0.9) montarFinal();
    } else {
      // Cena: ninguém anda; os dois se olham e a câmera é a de cinema
      jogador.direcao += difAngulo(jogador.direcao, Math.atan2(parceiro.pos.x - jogador.pos.x, parceiro.pos.z - jogador.pos.z)) * (1 - Math.exp(-8 * dt));
      jogador.atualizar(dt, SEM_TOQUE, cam.yaw);
      parceiro.atualizarEmCena(dt, jogador.pos.x, jogador.pos.z);
      if (fase !== 'abertura' && !chefeJaVeio) ondas.atualizar(dt, herois); // depois do chefe não há mais capangas
      efeitos.atualizar(dt);
      dialogo.atualizar(dt);
      cinema.atualizar(dt, jogador.pos, parceiro.pos, focoCena);
      if (fase === 'giro') {
        tempoGiro += dt;
        if (tempoGiro > 2.5) document.getElementById('continua').classList.add('aparece');
        if (tempoGiro > 6) document.getElementById('de-novo').classList.add('aparece');
      }
    }

    const naLuta = luta.ativa;
    barraVida.style.width = (naLuta ? luta.heroi.vida / luta.heroi.cfg.vida : jogador.vida / jogador.vidaMax) * 100 + '%';
    if (naLuta) barraChefe.style.width = (luta.chefe.vida / luta.chefe.cfg.vida * 100) + '%';
    botaoEspecial.classList.toggle('recarga', naLuta ? luta.especial < 1 : jogador.recargaEspecial > 0);
    if (naLuta) { // barras e botões do especial e do Dimitri
      botaoDimitri.classList.toggle('recarga', luta.raio < 1);
      cheiaEspecial.style.width = (luta.especial * 100) + '%'; barraEspecial.classList.toggle('pronta', luta.especial >= 1);
      cheiaDimitri.style.width = (luta.raio * 100) + '%'; barraDimitri.classList.toggle('pronta', luta.raio >= 1);
    }
    if (tempoRecado > 0) { tempoRecado -= dt; if (tempoRecado <= 0) recado.classList.remove('aparece'); }
    cenario.atualizar(camera.position, naLuta ? luta.centro : jogador.pos);
    fimDoQuadro();
  }

  let ultimo = performance.now(), rodando = false;
  function quadro(agora) {
    requestAnimationFrame(quadro);
    const real = (agora - ultimo) / 1000;
    ultimo = agora;
    const dt = Math.min(real, 0.05); // trava: aba que ficou parada não vira um salto gigante
    if (window.__nv.congelado) return; // só pra teste: congela a cena pra tirar foto
    if (rodando) passo(dt);
    brilho.desenhar();

    // Vigia do desempenho: abaixo de 40 fps por 3 s seguidos, desliga o brilho; se continuar, baixa a nitidez
    if (rodando && real < 0.25) {
      vigiaQuadros++; vigiaTempo += real;
      if (vigiaTempo >= 1) {
        segundosLentos = vigiaQuadros / vigiaTempo < 40 ? segundosLentos + 1 : 0;
        vigiaQuadros = 0; vigiaTempo = 0;
        if (segundosLentos >= 3) {
          segundosLentos = 0;
          if (brilho.ligado) { brilho.ligar(false); economia = 'brilho desligado sozinho'; }
          else if (pixelRatio > 1) { pixelRatio = 1; ajustarTela(); economia = 'brilho desligado + nitidez menor'; }
        }
      }
    }

    if (fpsLigado) {
      quadros++; somaTempo += real; piorQuadro = Math.max(piorQuadro, real);
      if (somaTempo >= 0.5) {
        const info = renderizador.info.render;
        caixaFps.textContent =
          `${Math.round(quadros / somaTempo)} fps  (pior ${Math.round(1 / piorQuadro)})\n` +
          `${(info.triangles / 1000).toFixed(1)} mil triângulos · ${info.calls} desenhos\n` +
          `${tela.width}×${tela.height}\n` +
          `brilho: ${brilho.ligado ? 'ligado' : 'desligado'}${economia ? ' (' + economia + ')' : ''}`;
        quadros = 0; somaTempo = 0; piorQuadro = 0;
      }
    }
  }

  // Primeiro quadro já com a câmera no lugar (fundo da tela inicial)
  passo(0.016);
  requestAnimationFrame(quadro);

  // ---------- Tela inicial ----------
  msgInicio.textContent = 'Escolha seu herói';
  document.getElementById('inicio').classList.add('pronto');
  let jaComecou = false;
  for (const cartao of document.querySelectorAll('.heroi')) cartao.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (jaComecou) return; jaComecou = true;
    escolherHeroi(cartao.dataset.heroi);
    document.getElementById('inicio').style.display = 'none';
    // Tela cheia quando o navegador deixa (no iPad, "Adicionar à Tela de Início" também abre em tela cheia)
    try {
      const raiz = document.documentElement;
      const pedir = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
      if (pedir && e.pointerType !== 'mouse') Promise.resolve(pedir.call(raiz)).catch(() => {});
    } catch (_) {}
    rodando = true;
    ligarControles();
    // Começa pelo diálogo de abertura (barras de cinema); a luta vem depois
    // Atalho de teste: abrir com ?chefe no endereço pula direto pra luta de chefe
    const atalho = new URLSearchParams(location.search);
    if (atalho.has('chefe')) { montarChefe(Math.max(0, Math.min(LUTAS.length - 1, (Number(atalho.get('chefe')) || 1) - 1))); return; }
    document.body.classList.add('em-cena');
    window.Som?.musica('calma');
    dialogo.abrir(falas.abertura, comecarLuta);
  });

  // Porta de teste (livro de erros nº 8: aba escondida não roda requestAnimationFrame)
  window.__nv = { jogador, cam, entrada, passo, cenario, renderizador, cena, camera, ondas, efeitos, parceiro, dialogo, cinema, brilho, morcegos, luta, montarChefe, castelo, desenhar: () => brilho.desenhar(), get lento() { return lento; }, get fase() { return fase; } };
}

iniciar().catch((erro) => {
  console.error(erro);
  msgInicio.classList.add('erro');
  msgInicio.textContent = 'Não consegui abrir o jogo: ' + (erro?.message ?? erro);
});

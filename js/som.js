// Som dos dois jogos (piloto 3D e Torneio de Chefes 2D), feito no código, sem nenhum arquivo de áudio.
// Uso: Som.tocar('golpe') · Som.musica('luta' | 'calma' | null) · botão 🔊 no pé da tela liga/desliga.
// É um script comum (não módulo) pra servir aos dois jogos: fica em window.Som.
(function () {
  'use strict';
  let ctx = null, mestre = null, ruido = null;
  let mudo = false;
  try { mudo = localStorage.getItem('nv-mudo') === '1'; } catch (_) {}
  let musicaAtual = null, relogioMusica = null, proximaNota = 0, passoDaMusica = 0;

  // O navegador só deixa tocar som depois do primeiro toque: liga tudo nesse toque
  function ligar() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    mestre = ctx.createGain(); mestre.gain.value = mudo ? 0 : 0.8; mestre.connect(ctx.destination);
    // 1 segundo de chiado pronto, usado em golpes, fogo e vento
    ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (musicaAtual) comecarMusica();
  }
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, ligar, { capture: true, passive: true });
  // Aba escondida ou tela apagada: silêncio
  document.addEventListener('visibilitychange', () => { if (ctx) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });

  // Uma nota: onda (sine, square, sawtooth, triangle) que vai de f0 até f1 e some
  function tom(onda, f0, f1, dur, vol, atraso = 0) {
    const t = ctx.currentTime + atraso, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = onda; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(mestre); o.start(t); o.stop(t + dur + 0.02);
  }
  // Um chiado filtrado que vai de f0 até f1 (golpe, vento, fogo)
  function chiado(f0, f1, dur, vol, atraso = 0, tipo = 'bandpass', q = 1) {
    const t = ctx.currentTime + atraso, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruido; s.loop = true;
    f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(mestre); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // ---------- Os sons do jogo ----------
  const SONS = {
    ar() { chiado(900, 2600, 0.13, 0.16); },                                        // golpe cortando o ar
    golpe() { chiado(1800, 300, 0.12, 0.5, 0, 'lowpass'); tom('sine', 170, 55, 0.16, 0.6); }, // golpe que acerta
    golpe_forte() { chiado(2400, 200, 0.2, 0.6, 0, 'lowpass'); tom('sine', 140, 40, 0.28, 0.8); tom('square', 90, 45, 0.18, 0.18); },
    bloqueio() { tom('square', 1500, 1100, 0.07, 0.12); tom('triangle', 2300, 1900, 0.09, 0.1); }, // golpe que não entra
    pulo() { tom('sine', 300, 620, 0.16, 0.22); },
    ai() { tom('sawtooth', 420, 150, 0.24, 0.26); chiado(1200, 300, 0.14, 0.3, 0, 'lowpass'); }, // herói apanhou
    aviso() { tom('square', 880, 880, 0.08, 0.16); tom('square', 1180, 1180, 0.1, 0.16, 0.11); }, // "!" do chefe
    rugido() { tom('sawtooth', 150, 70, 0.7, 0.3); tom('sawtooth', 157, 62, 0.7, 0.22); chiado(500, 200, 0.7, 0.22, 0, 'lowpass'); },
    tiro() { tom('sawtooth', 900, 180, 0.3, 0.2); chiado(3000, 600, 0.3, 0.14); },   // bola do amuleto / onda do grito
    sumir() { chiado(400, 3200, 0.4, 0.2); tom('sine', 700, 180, 0.4, 0.12); },      // Edward some na capa
    queda() { tom('sine', 110, 32, 0.5, 0.9); chiado(900, 80, 0.45, 0.55, 0, 'lowpass'); }, // alguém grande cai
    fogo() { chiado(500, 2800, 0.5, 0.4); chiado(2500, 700, 0.5, 0.25, 0.1); tom('sawtooth', 220, 440, 0.4, 0.12); }, // garras de fogo
    furia() { tom('sawtooth', 110, 440, 0.5, 0.25); tom('square', 220, 880, 0.5, 0.12); chiado(300, 2400, 0.5, 0.2); }, // Modo Fúria
    miau() { tom('triangle', 700, 1150, 0.09, 0.2); tom('triangle', 1150, 520, 0.2, 0.2, 0.09); },  // Dimitri arranha
    raio() { // Raio Vermelho: um zumbido que treme por 1 segundo
      for (let i = 0; i < 9; i++) tom('sawtooth', 300 + (i % 3) * 140, 260 + (i % 2) * 220, 0.14, 0.16, i * 0.11);
      chiado(1800, 3600, 1.0, 0.22); tom('sine', 90, 60, 1.0, 0.35);
    },
    raio_final() { // o raio do final: mais comprido e subindo
      for (let i = 0; i < 16; i++) tom('sawtooth', 280 + i * 34, 320 + i * 40, 0.14, 0.17, i * 0.11);
      chiado(1500, 4200, 1.8, 0.26); tom('sine', 80, 130, 1.8, 0.4);
    },
    transforma() { tom('sawtooth', 60, 300, 1.5, 0.3); chiado(200, 3000, 1.5, 0.3); tom('sine', 45, 90, 1.5, 0.5); },
    morcegos() { for (let i = 0; i < 10; i++) chiado(2600 + (i % 4) * 500, 1500, 0.07, 0.12, i * 0.09); },
    fala() { tom('square', 520, 480, 0.05, 0.07); },                                  // letrinhas do diálogo
    escolha() { tom('triangle', 520, 520, 0.09, 0.22); tom('triangle', 780, 780, 0.14, 0.22, 0.09); },
    vitoria() { [523, 659, 784, 1047, 1319].forEach((f, i) => tom('triangle', f, f, i === 4 ? 0.6 : 0.16, 0.26, i * 0.13)); },
    derrota() { [392, 349, 311, 233].forEach((f, i) => tom('triangle', f, f * 0.97, i === 3 ? 0.7 : 0.24, 0.24, i * 0.22)); },
  };

  // ---------- Música: um arpejo sombrio que se repete, feito nota a nota ----------
  // Cada compasso tem um baixo e 4 notas; "luta" é mais rápida que "calma"
  const COMPASSOS = [
    [110.0, [220.0, 261.6, 329.6, 261.6]],  // lá menor
    [87.3, [174.6, 220.0, 261.6, 220.0]],   // fá
    [98.0, [196.0, 246.9, 293.7, 246.9]],   // sol
    [82.4, [164.8, 207.7, 246.9, 329.6]],   // mi (tensão)
  ];
  function agendarMusica() {
    if (!ctx || !musicaAtual || ctx.state !== 'running') return;
    const passoS = musicaAtual === 'luta' ? 0.17 : 0.3, volume = musicaAtual === 'luta' ? 0.075 : 0.055;
    if (proximaNota < ctx.currentTime) proximaNota = ctx.currentTime + 0.05;
    while (proximaNota < ctx.currentTime + 0.4) {
      const [baixo, notas] = COMPASSOS[Math.floor(passoDaMusica / 8) % COMPASSOS.length], n = passoDaMusica % 8;
      const atraso = proximaNota - ctx.currentTime;
      if (n === 0 || (n === 4 && musicaAtual === 'luta')) tom('triangle', baixo, baixo, passoS * 3.5, volume * 2.2, atraso);
      if (musicaAtual === 'luta' || n % 2 === 0) tom('square', notas[n % 4] * (n >= 4 ? 2 : 1), notas[n % 4] * (n >= 4 ? 2 : 1), passoS * 0.9, volume, atraso);
      if (musicaAtual === 'luta' && n % 2 === 0) chiado(5000, 3000, 0.04, volume * 0.9, atraso, 'highpass');
      proximaNota += passoS; passoDaMusica++;
    }
  }
  function comecarMusica() {
    clearInterval(relogioMusica);
    proximaNota = 0; passoDaMusica = 0;
    if (musicaAtual) relogioMusica = setInterval(agendarMusica, 120);
  }

  // ---------- Botão de som (o mesmo nos dois jogos) ----------
  const botao = document.createElement('div');
  botao.id = 'b-som';
  botao.style.cssText = 'position:fixed;z-index:19;left:50%;bottom:calc(8px + env(safe-area-inset-bottom));transform:translateX(-50%);' +
    'width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;' +
    'background:rgba(20,26,48,.5);border:2px solid rgba(255,255,255,.35);touch-action:none;-webkit-user-select:none;user-select:none;';
  const pintarBotao = () => { botao.textContent = mudo ? '🔇' : '🔊'; botao.style.opacity = mudo ? '.55' : '.8'; };
  pintarBotao();
  botao.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    mudo = !mudo;
    try { localStorage.setItem('nv-mudo', mudo ? '1' : '0'); } catch (_) {}
    ligar();
    if (mestre) mestre.gain.value = mudo ? 0 : 0.8;
    pintarBotao();
  });
  const porBotao = () => document.body.appendChild(botao);
  if (document.body) porBotao(); else addEventListener('DOMContentLoaded', porBotao);

  window.Som = {
    tocar(nome) { if (!ctx || mudo || ctx.state !== 'running') return; try { SONS[nome]?.(); } catch (_) {} },
    // 'luta', 'calma' ou null (silêncio)
    musica(tipo) { if (tipo === musicaAtual) return; musicaAtual = tipo; comecarMusica(); },
    get mudo() { return mudo; },
    nomes: Object.keys(SONS),
  };
})();

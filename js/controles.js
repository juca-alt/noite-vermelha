// Controles: joystick virtual à esquerda, botões redondos à direita,
// 2º dedo no lado direito gira a câmera. Teclado e mouse pra testar no Mac.

export const entrada = {
  x: 0, y: 0,            // direção (-1..1); y positivo = pra frente
  pulo: false,           // botão de pulo segurado
  puloApertou: false,    // apertou neste quadro
  ataqueApertou: false,
  especialApertou: false,
  dimitriApertou: false,
  camDX: 0, camDY: 0,    // quanto o dedo arrastou a câmera neste quadro (px)
};

const RAIO_JOY = 60;
const teclas = {};
let joyId = null, joyCx = 0, joyCy = 0, joyX = 0, joyY = 0;
let camId = null, camUx = 0, camUy = 0;
let ativo = false;

export function ligarControles() { ativo = true; }

// Chamar no fim de cada quadro: zera o que vale só por um quadro
export function fimDoQuadro() {
  entrada.puloApertou = false;
  entrada.ataqueApertou = false;
  entrada.especialApertou = false;
  entrada.dimitriApertou = false;
  entrada.camDX = 0;
  entrada.camDY = 0;
}

// Junta joystick + teclado em entrada.x / entrada.y
export function lerDirecao() {
  let x = joyX, y = joyY;
  if (teclas.KeyA || teclas.ArrowLeft) x -= 1;
  if (teclas.KeyD || teclas.ArrowRight) x += 1;
  if (teclas.KeyW || teclas.ArrowUp) y += 1;
  if (teclas.KeyS || teclas.ArrowDown) y -= 1;
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  entrada.x = x;
  entrada.y = y;
}

export function iniciarControles() {
  const camada = document.getElementById('toque');
  const base = document.getElementById('joy-base');
  const pino = document.getElementById('joy-pino');

  // Posição de descanso do joystick (canto de baixo, à esquerda)
  const descansar = () => {
    base.style.left = '110px';
    base.style.top = (innerHeight - 120) + 'px';
    pino.style.transform = 'translate(0px,0px)';
    base.classList.remove('ativo');
  };
  descansar();
  addEventListener('resize', descansar);

  camada.addEventListener('pointerdown', (e) => {
    if (!ativo) return;
    e.preventDefault();
    const ladoEsquerdo = e.clientX < innerWidth * 0.45;
    if (e.pointerType !== 'mouse' && ladoEsquerdo && joyId === null) {
      joyId = e.pointerId; joyCx = e.clientX; joyCy = e.clientY; joyX = 0; joyY = 0;
      base.style.left = joyCx + 'px';
      base.style.top = joyCy + 'px';
      base.classList.add('ativo');
    } else if (camId === null) {
      camId = e.pointerId; camUx = e.clientX; camUy = e.clientY;
    }
    // Livro de erros nº 6: capturar o ponteiro DEPOIS da ação, protegido
    try { camada.setPointerCapture(e.pointerId); } catch (_) {}
  });

  camada.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) {
      let dx = e.clientX - joyCx, dy = e.clientY - joyCy;
      const d = Math.hypot(dx, dy);
      if (d > RAIO_JOY) { dx *= RAIO_JOY / d; dy *= RAIO_JOY / d; }
      pino.style.transform = `translate(${dx}px,${dy}px)`;
      joyX = dx / RAIO_JOY;
      joyY = -dy / RAIO_JOY;
    } else if (e.pointerId === camId) {
      entrada.camDX += e.clientX - camUx;
      entrada.camDY += e.clientY - camUy;
      camUx = e.clientX; camUy = e.clientY;
    }
  });

  const soltar = (e) => {
    if (e.pointerId === joyId) { joyId = null; joyX = 0; joyY = 0; descansar(); }
    if (e.pointerId === camId) camId = null;
  };
  camada.addEventListener('pointerup', soltar);
  camada.addEventListener('pointercancel', soltar);

  // Botões redondos
  const botao = (id, aoApertar, aoSoltar) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!ativo) return;
      el.classList.add('apertado');
      aoApertar();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    const fim = (e) => { e.preventDefault(); el.classList.remove('apertado'); if (aoSoltar) aoSoltar(); };
    el.addEventListener('pointerup', fim);
    el.addEventListener('pointercancel', fim);
  };
  botao('b-pulo', () => { entrada.pulo = true; entrada.puloApertou = true; }, () => { entrada.pulo = false; });
  botao('b-ataque', () => { entrada.ataqueApertou = true; });
  botao('b-especial', () => { entrada.especialApertou = true; });
  botao('b-dimitri', () => { entrada.dimitriApertou = true; }); // só vale na luta de chefe

  // Teclado (Mac): WASD ou setas + espaço + J/K
  addEventListener('keydown', (e) => {
    if (!ativo) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    teclas[e.code] = true;
    if (e.code === 'Space') { entrada.pulo = true; entrada.puloApertou = true; }
    if (e.code === 'KeyJ') entrada.ataqueApertou = true;
    if (e.code === 'KeyK') entrada.especialApertou = true;
    if (e.code === 'KeyL') entrada.dimitriApertou = true;
  });
  addEventListener('keyup', (e) => {
    teclas[e.code] = false;
    if (e.code === 'Space') entrada.pulo = false;
  });
  addEventListener('blur', () => { for (const k in teclas) teclas[k] = false; entrada.pulo = false; });

  // Livro de erros nº 1: iOS dá zoom no toque duplo e no gesto de pinça
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
  document.addEventListener('touchend', (e) => { if (ativo) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
}

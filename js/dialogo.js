// Diálogo com retrato: caixa de fala embaixo, retrato ao lado, toque pra avançar.
// As barras pretas de cinema entram junto (classe "em-cena" no <body>).

const LETRAS_POR_SEGUNDO = 48;
const TRAVA_DO_TOQUE = 0.3; // segundos: evita pular a fala com um toque que já vinha vindo

// Recorta o rosto da ficha aprovada e devolve uma imagem pronta pro retrato
async function fazerRetrato(cfg) {
  if (!cfg?.retrato) return null;
  const img = new Image();
  img.src = cfg.retrato.imagem;
  await img.decode();
  const [x0, y0, x1, y1] = cfg.retrato.recorte;
  const tela = document.createElement('canvas');
  tela.width = tela.height = 256;
  tela.getContext('2d').drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, 256, 256);
  return tela.toDataURL('image/png');
}

export class Dialogo {
  constructor() {
    this.caixa = document.getElementById('fala');
    this.elRetrato = document.getElementById('fala-retrato');
    this.elNome = document.getElementById('fala-nome');
    this.elTexto = document.getElementById('fala-texto');
    this.elSeta = document.getElementById('fala-seta');
    this.retratos = {};
    this.nomes = {};
    this.cores = {};
    this.falas = null;   // lista em andamento
    this.indice = 0;
    this.tempo = 0;      // segundos desde o começo da fala atual
    this.aoFim = null;
    this.aoFalar = () => {};

    const toque = (e) => { e.preventDefault(); this.avancar(); };
    document.getElementById('cena-toque').addEventListener('pointerdown', toque);
    addEventListener('keydown', (e) => {
      if (this.ativo && !e.repeat && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ')) this.avancar();
    });
  }

  get ativo() { return this.falas !== null; }
  get quemFala() { return this.falas ? this.falas[this.indice].quem : null; }

  async preparar(config) {
    for (const id of Object.keys(config)) {
      const cfg = config[id];
      if (!cfg || typeof cfg !== 'object') continue;
      this.nomes[id] = cfg.nome ?? id;
      this.cores[id] = cfg.cores?.detalhe ?? '#ffffff';
      try { this.retratos[id] = await fazerRetrato(cfg); } catch (_) { this.retratos[id] = null; }
    }
  }

  abrir(falas, aoFim) {
    this.falas = falas;
    this.indice = 0;
    this.aoFim = aoFim;
    this.caixa.classList.add('aparece');
    this.mostrarFala();
  }

  mostrarFala() {
    const f = this.falas[this.indice];
    this.tempo = 0;
    this.elNome.textContent = this.nomes[f.quem] ?? f.quem;
    this.elTexto.textContent = '';
    this.elSeta.style.visibility = 'hidden';
    const retrato = this.retratos[f.quem];
    this.elRetrato.style.backgroundImage = retrato ? `url(${retrato})` : 'none';
    // O retrato muda de lado conforme quem fala (o primeiro da conversa fica à esquerda)
    this.caixa.classList.toggle('direita', f.quem !== this.falas[0].quem);
    this.aoFalar(f.quem);
  }

  avancar() {
    if (!this.ativo || this.tempo < TRAVA_DO_TOQUE) return;
    const f = this.falas[this.indice];
    // Primeiro toque no meio da escrita = mostra a fala inteira
    if (this.tempo * LETRAS_POR_SEGUNDO < f.texto.length) { this.tempo = f.texto.length / LETRAS_POR_SEGUNDO; return; }
    this.indice++;
    if (this.indice < this.falas.length) { this.mostrarFala(); return; }
    this.falas = null;
    this.caixa.classList.remove('aparece');
    const fim = this.aoFim; this.aoFim = null;
    fim?.();
  }

  atualizar(dt) {
    if (!this.ativo) return;
    this.tempo += dt;
    const f = this.falas[this.indice];
    const letras = Math.min(f.texto.length, Math.floor(this.tempo * LETRAS_POR_SEGUNDO));
    if (this.elTexto.textContent.length !== letras) this.elTexto.textContent = f.texto.slice(0, letras);
    if (letras >= f.texto.length) this.elSeta.style.visibility = 'visible';
  }
}

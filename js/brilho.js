// Brilho de filme (bloom) só no que é aceso: garras, olhos, faíscas, janelas e lampião.
// Funciona assim: as coisas acesas são pintadas com cor "mais forte que o branco" (acima de 1)
// e só o que passa de 1 ganha o halo. O resto da cena fica igual.
// É desligável: se o iPad não aguentar, o jogo desenha direto, sem essa etapa.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const FORCA_DO_ACESO = 2.4; // multiplicador de cor das coisas acesas

export class Brilho {
  constructor(renderizador, cena, camera) {
    this.renderizador = renderizador;
    this.cena = cena;
    this.camera = camera;
    this.ligado = true;
    this.funciona = true;
    try {
      const tamanho = renderizador.getDrawingBufferSize(new THREE.Vector2());
      // Alvo com suavização de serrilhado (4 amostras), como a tela normal
      const alvo = new THREE.WebGLRenderTarget(tamanho.x, tamanho.y, { type: THREE.HalfFloatType, samples: 4 });
      this.compositor = new EffectComposer(renderizador, alvo);
      this.compositor.addPass(new RenderPass(cena, camera));
      // força, raio, limite: só o que passa de 1 (o "aceso") ganha halo
      this.passe = new UnrealBloomPass(new THREE.Vector2(tamanho.x, tamanho.y), 0.6, 0.5, 1.0);
      this.compositor.addPass(this.passe);
      this.compositor.addPass(new OutputPass());
    } catch (erro) {
      console.warn('Sem brilho neste aparelho; o jogo segue sem ele.', erro);
      this.funciona = false; this.ligado = false;
    }
  }

  ajustarTela(largura, altura, pixelRatio) {
    if (!this.funciona) return;
    this.compositor.setPixelRatio(pixelRatio);
    this.compositor.setSize(largura, altura);
  }

  ligar(liga) { this.ligado = liga && this.funciona; }

  desenhar() {
    if (this.ligado) this.compositor.render();
    else this.renderizador.render(this.cena, this.camera);
  }
}

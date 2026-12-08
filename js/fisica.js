// Física simples do piloto: um corpo (cilindro em pé) contra caixas retas.
// Tudo recebe dt (livro de erros nº 4: nada de física por quadro).

export const DEGRAU = 0.45; // altura que o herói sobe sem pular

// Suavização que não depende da taxa de quadros
export function suave(atual, alvo, k, dt) {
  return atual + (alvo - atual) * (1 - Math.exp(-k * dt));
}

// Menor diferença entre dois ângulos (em radianos)
export function difAngulo(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// corpo: { pos (Vector3 = pés), vel (Vector3), raio, altura, noChao }
// colisores: lista de { min:{x,y,z}, max:{x,y,z} }
export function moverCorpo(corpo, dt, colisores) {
  const p = corpo.pos, v = corpo.vel, r = corpo.raio;
  const yAntes = p.y;

  // 1) Anda na horizontal e é empurrado pra fora das paredes
  p.x += v.x * dt;
  p.z += v.z * dt;
  for (const c of colisores) {
    // Só é parede se for mais alta que um degrau e estiver na altura do corpo
    if (c.max.y <= p.y + DEGRAU || c.min.y >= p.y + corpo.altura) continue;
    const px = Math.max(c.min.x, Math.min(p.x, c.max.x));
    const pz = Math.max(c.min.z, Math.min(p.z, c.max.z));
    let dx = p.x - px, dz = p.z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = px + (dx / d) * r;
      p.z = pz + (dz / d) * r;
    } else {
      // Centro dentro da caixa: sai pelo lado mais perto
      const e = p.x - c.min.x, dd = c.max.x - p.x, f = p.z - c.min.z, t = c.max.z - p.z;
      const m = Math.min(e, dd, f, t);
      if (m === e) p.x = c.min.x - r;
      else if (m === dd) p.x = c.max.x + r;
      else if (m === f) p.z = c.min.z - r;
      else p.z = c.max.z + r;
    }
  }

  // 2) Cai / sobe e acha o chão embaixo dos pés
  p.y += v.y * dt;
  let chao = -Infinity;
  const folga = 0.12;
  for (const c of colisores) {
    if (p.x < c.min.x - folga || p.x > c.max.x + folga || p.z < c.min.z - folga || p.z > c.max.z + folga) continue;
    if (c.max.y <= yAntes + DEGRAU && c.max.y > chao) chao = c.max.y;
  }
  if (v.y <= 0 && p.y <= chao + 0.001) {
    p.y = chao;
    v.y = 0;
    corpo.noChao = true;
  } else if (corpo.noChao && v.y <= 0 && p.y - chao < DEGRAU) {
    // Descendo um degrau: gruda no chão em vez de "flutuar"
    p.y = chao;
    v.y = 0;
  } else {
    corpo.noChao = false;
  }
  return chao;
}

// Raio contra as caixas (usado pela câmera pra não atravessar parede).
// Devolve a distância até a primeira batida, ou 'max' se não bater.
export function raioNasCaixas(origem, dir, max, colisores) {
  let menor = max;
  for (const c of colisores) {
    let t0 = 0, t1 = menor, ok = true;
    for (const e of ['x', 'y', 'z']) {
      const o = origem[e], d = dir[e];
      if (Math.abs(d) < 1e-6) {
        if (o < c.min[e] || o > c.max[e]) { ok = false; break; }
      } else {
        let a = (c.min[e] - o) / d, b = (c.max[e] - o) / d;
        if (a > b) { const x = a; a = b; b = x; }
        if (a > t0) t0 = a;
        if (b < t1) t1 = b;
        if (t0 > t1) { ok = false; break; }
      }
    }
    if (ok && t0 < menor) menor = t0;
  }
  return menor;
}

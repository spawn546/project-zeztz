// Worker de lotes: junta várias peças estáticas numa geometria só, fora da linha principal.
// Recebe as peças já com a matriz relativa à raiz da instância; devolve buffers transferíveis.
// Matemática pura em typed arrays (sem three.js): sobe em milissegundos e roda em paralelo
// com os outros workers do pool, um por núcleo livre do processador.

self.onmessage = (e) => {
  const { id, itens, atributos } = e.data;
  try {
    let nv = 0, ni = 0;
    for (const it of itens) { nv += it.attr.position.length / 3; ni += it.idx ? it.idx.length : it.attr.position.length / 3; }
    const saida = {};
    for (const [nome, tam] of atributos) saida[nome] = new Float32Array(nv * tam);
    const idx = new Uint32Array(ni);
    const faixas = new Uint32Array(itens.length + 1);
    let v0 = 0, i0 = 0;
    itens.forEach((it, k) => {
      faixas[k] = v0; // primeiro vértice da peça: vértices nunca mudam de ordem (BVH só reordena o índice)
      const m = it.m, n = it.attr.position.length / 3;
      // matriz normal: inversa transposta do 3x3 (escala não uniforme entorta a normal se usar a matriz direta)
      // Mrc = linha r, coluna c (a matriz 4x4 vem em colunas)
      const M00 = m[0], M10 = m[1], M20 = m[2], M01 = m[4], M11 = m[5], M21 = m[6], M02 = m[8], M12 = m[9], M22 = m[10];
      const C00 = M11 * M22 - M12 * M21, C01 = -(M10 * M22 - M12 * M20), C02 = M10 * M21 - M11 * M20;
      const C10 = -(M01 * M22 - M02 * M21), C11 = M00 * M22 - M02 * M20, C12 = -(M00 * M21 - M01 * M20);
      const C20 = M01 * M12 - M02 * M11, C21 = -(M00 * M12 - M02 * M10), C22 = M00 * M11 - M01 * M10;
      const det = M00 * C00 + M01 * C01 + M02 * C02, s = det < 0 ? -1 : 1;
      // (M⁻¹)ᵀ = cofatores / det; só o sinal do det importa porque a normal é renormalizada
      const nm = [C00 * s, C01 * s, C02 * s, C10 * s, C11 * s, C12 * s, C20 * s, C21 * s, C22 * s];
      const P = it.attr.position, Po = saida.position;
      for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], o = (v0 + i) * 3;
        Po[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
        Po[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        Po[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      if (saida.normal) {
        const N = it.attr.normal, No = saida.normal;
        for (let i = 0; i < n; i++) {
          const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], o = (v0 + i) * 3;
          let nx = nm[0] * x + nm[1] * y + nm[2] * z, ny = nm[3] * x + nm[4] * y + nm[5] * z, nz = nm[6] * x + nm[7] * y + nm[8] * z;
          const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          No[o] = nx; No[o + 1] = ny; No[o + 2] = nz;
        }
      }
      for (const [nome, tam] of atributos) {
        if (nome === 'position' || nome === 'normal') continue;
        saida[nome].set(it.attr[nome], v0 * tam);
      }
      if (it.idx) { const I = it.idx; for (let i = 0; i < I.length; i++) idx[i0 + i] = I[i] + v0; i0 += I.length; }
      else { for (let i = 0; i < n; i++) idx[i0 + i] = v0 + i; i0 += n; }
      v0 += n;
    });
    faixas[itens.length] = v0;
    const transfer = [idx.buffer, faixas.buffer, ...Object.values(saida).map((a) => a.buffer)];
    self.postMessage({ id, saida, idx, faixas }, transfer);
  } catch (err) {
    self.postMessage({ id, erro: String(err?.message || err) });
  }
};

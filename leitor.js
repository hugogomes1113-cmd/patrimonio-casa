// Abre PDF e imagens e procura o código QR fiscal. Corre num Web Worker, para não prender os ecrãs;
// se o navegador não o permitir, a app carrega este mesmo ficheiro na página.
const noWorker = typeof document === 'undefined';
if (noWorker) importScripts('lib/pdf.min.js', 'lib/pdf.worker.min.js', 'lib/jsQR.js');
const Leitor = (() => {
  const tela = (w, h) => { w = Math.ceil(w); h = Math.ceil(h); if (noWorker) return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c };
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  const telas = { create: (w, h) => { const c = tela(w, h); return { canvas: c, context: ctx(c) } }, reset: (o, w, h) => { o.canvas.width = Math.ceil(w); o.canvas.height = Math.ceil(h) }, destroy: o => { o.canvas.width = o.canvas.height = 0; o.canvas = o.context = null } };
  const fiscal = s => /^A:\d{9}\*/.test(s || '');
  // se aparecer outro QR (MB WAY, publicidade), tapa-o e continua
  const qrDe = c => { const x = ctx(c); for (let k = 0; k < 4; k++) { const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); if (!r) return null; if (fiscal(r.data)) return r.data; const l = Object.values(r.location).filter(p => p && p.x != null), a = l.map(p => p.x), b = l.map(p => p.y); x.fillStyle = '#fff'; x.fillRect(Math.min(...a) - 8, Math.min(...b) - 8, Math.max(...a) - Math.min(...a) + 16, Math.max(...b) - Math.min(...b) + 16) } return null };
  const pdf = async buf => {
    const d = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: noWorker, canvasFactory: telas }).promise;
    let texto = '', qr = null;
    try { for (let i = 1; i <= Math.min(4, d.numPages); i++) {
      const p = await d.getPage(i), t = await p.getTextContent(); texto += t.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('') + '\n';
      if (!qr) { const v = p.getViewport({ scale: 2.5 }), c = tela(v.width, v.height); await p.render({ canvasContext: ctx(c), viewport: v }).promise; qr = qrDe(c); c.width = c.height = 0 }
      p.cleanup();
    } } finally { d.destroy() }
    return { texto: texto.slice(0, 20000), qr };
  };
  const imagem = async buf => { const b = await createImageBitmap(new Blob([buf])), k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = tela(b.width * k, b.height * k); ctx(c).drawImage(b, 0, 0, c.width, c.height); return { texto: '', qr: qrDe(c) } };
  return { ler: (buf, nome) => /\.pdf$/i.test(nome) ? pdf(buf) : imagem(buf) };
})();
if (noWorker) onmessage = async e => { const { id, buf, nome } = e.data; try { postMessage({ id, r: await Leitor.ler(buf, nome) }) } catch (x) { postMessage({ id, erro: x?.name || 'Error', msg: String(x?.message || x) }) } };

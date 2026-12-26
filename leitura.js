// Leitura de faturas. 1.º o código QR obrigatório das faturas portuguesas (valores exatos), 2.º o texto do documento.
const Leitura = (() => {
  const CAT = ['Água', 'Eletricidade', 'Gás', 'Telecomunicações', 'Habitação', 'Supermercado', 'Transportes', 'Saúde', 'Seguros', 'Educação', 'Restaurantes', 'Lazer', 'Subscrições', 'Impostos', 'Outros'];
  const UN = { 'Água': 'm³', 'Eletricidade': 'kWh', 'Gás': 'kWh' };
  const FORN = [[/\bedp\b/, 'EDP', 1], [/endesa/, 'Endesa', 1], [/iberdrola/, 'Iberdrola', 1], [/goldenergy/, 'Goldenergy', 1], [/su eletricidade/, 'SU Eletricidade', 1], [/coopernico/, 'Coopérnico', 1], [/luzboa/, 'Luzboa', 1], [/plenitude/, 'Plenitude', 1], [/\bepal\b/, 'EPAL', 0], [/indaqua/, 'Indaqua', 0], [/\bsmas\b/, 'SMAS', 0], [/\badra\b|aguas d[aeo]s? [a-z]+/, null, 0], [/lisboagas|floene|portgas/, null, 2], [/\bmeo\b/, 'MEO', 3], [/\bnos comunicacoes|@nos\.pt|\bnos\.pt/, 'NOS', 3], [/vodafone/, 'Vodafone', 3], [/\bnowo\b/, 'NOWO', 3], [/\bdigi\b/, 'DIGI', 3], [/condominio/, null, 4], [/continente|modelo continente/, 'Continente', 5], [/pingo doce/, 'Pingo Doce', 5], [/\blidl\b/, 'Lidl', 5], [/auchan/, 'Auchan', 5], [/mercadona/, 'Mercadona', 5], [/via verde/, 'Via Verde', 6], [/\bgalp\b/, 'Galp', 6], [/repsol/, 'Repsol', 6], [/\bprio\b/, 'PRIO', 6], [/\bcp\.pt|comboios de portugal/, 'CP', 6], [/\buber\b/, 'Uber', 6], [/\bbolt\b/, 'Bolt', 6], [/farmacia/, null, 7], [/\bcuf\b/, 'CUF', 7], [/lusiadas/, 'Lusíadas', 7], [/fidelidade/, 'Fidelidade', 8], [/tranquilidade|generali/, 'Tranquilidade', 8], [/\bageas\b/, 'Ageas', 8], [/\ballianz\b/, 'Allianz', 8], [/ok seguros|ok! seguros/, 'OK! Seguros', 8], [/netflix/, 'Netflix', 12], [/spotify/, 'Spotify', 12], [/disney/, 'Disney+', 12], [/icloud|apple\.com/, 'Apple', 12], [/youtube|google play/, 'Google', 12], [/portal das financas|@at\.gov\.pt/, 'Finanças', 13]];
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const okD = d => { if (!/^\d{4}-\d\d-\d\d$/.test(d || '')) return false; const x = new Date(d + 'T12:00'); return !isNaN(x) && iso(x) === d };
  const num = s => { if (typeof s === 'number') return isFinite(s) ? s : null; s = String(s ?? '').replace(/[€\s\u00a0]/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DT = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})|(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})|(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s+(?:de\s+)?(\d{4})/;
  const data = s => { const m = DT.exec(s); if (!m) return null; const [a, b, c] = m[1] ? [m[1], m[2], m[3]] : m[4] ? [m[6], m[5], m[4]] : [m[9], MES.indexOf(m[8]) + 1, m[7]]; const d = a + '-' + String(b).padStart(2, '0') + '-' + String(c).padStart(2, '0'); return okD(d) ? d : null };
  const perto = (t, rx, f, n = 90) => { for (const m of t.matchAll(rx)) { const r = f(t.slice(m.index + m[0].length, m.index + m[0].length + n)); if (r != null) return r } return null };
  const VAL = /(?:€|eur)?\s*(-?\d{1,3}(?:[. \u00a0]\d{3})+,\d{2}|-?\d+[.,]\d{2})(?!\d|[.,\/-]\d|\s*%|\s*kwh|\s*m3)/;
  const euros = s => { const m = VAL.exec(s); return m ? num(/,\d\d$/.test(m[1]) ? m[1] : m[1].replace('.', ',')) : null };

  const lerQR = s => {
    if (!/^A:\d{9}\*/.test(s || '')) return null;
    const c = Object.fromEntries(s.split('*').map(x => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)]));
    const v = /^-?\d+\.\d\d$/.test(c.O) ? +c.O : null, F = c.F || '', d = F.slice(0, 4) + '-' + F.slice(4, 6) + '-' + F.slice(6, 8);
    return v == null ? null : { nif: c.A, tipo: c.D, valor: c.D === 'NC' ? -v : v, data: okD(d) ? d : null, numero: c.G || null, anulada: c.E === 'A' };
  };
  // o: {texto, qr, de, assunto, data, regras}
  const analisa = o => {
    const t = norm(o.texto).replace(/m³/g, 'm3').replace(/[ \t\u00a0]+/g, ' '), cab = norm(o.de + ' ' + o.assunto), q = lerQR(o.qr);
    let valor = q?.valor ?? null, aviso = null;
    if (valor == null) {
      for (const rx of [/(?:total|valor|montante|importancia|quantia) (?:total )?(?:a|por) (?:pagar|debitar|cobrar|liquidar)|valor do debito/g, /total (?:da |do )?(?:fatura|factura|documento|recibo)|valor (?:da |total da )?(?:fatura|factura)|montante (?:total|da fatura)|valor total/g, /(?:total pago|valor pago|amount (?:due|paid)|total due|order total|total paid)/g, /\btotal\b(?! de\b)/g]) if ((valor = perto(t, rx, euros)) != null) break;
      if (valor == null) { const l = [...t.matchAll(/(?:€|eur)\s*(\d[\d. ]*,\d\d)|(\d[\d. ]*,\d\d)\s*(?:€|eur\b)/g)].map(m => num(m[1] || m[2])).filter(x => x > 0); if (l.length) valor = Math.max(...l) }
      aviso = valor == null ? 'Não encontrei o valor. Vejam o documento.' : 'Valor lido do texto. Confirmem antes de anotar.';
    }
    const dia = q?.data || perto(t, /data (?:de )?(?:emissao|da fatura|fatura|do documento)|emitid[ao] (?:em|a)|issue date|invoice date/g, data, 40) || (okD(o.data) ? o.data : null);
    const venc = perto(t, /(?:data[ -])?limite (?:de |para )?pagamento|data de vencimento|vencimento|pagar ate|pagamento ate|sera debitad[ao]|data (?:do |de )?debito|due date/g, data, 60);
    const mail = (/[\w.+-]+@([\w.-]+)/.exec(norm(o.de)) || [])[1] || '';
    const chaves = [q?.nif && 'nif-' + q.nif, mail && !/^(gmail|hotmail|outlook|icloud|sapo|live)\./.test(mail) && 'de-' + mail].filter(Boolean);
    const regra = chaves.map(k => o.regras?.[k]).find(Boolean);
    const f = FORN.find(x => x[0].test(cab)) || FORN.find(x => x[0].test(t.slice(0, 1500)));
    const rem = String(o.de || '').replace(/<.*>/, '').replace(/"/g, '').trim();
    let categoria = regra?.categoria || (f ? CAT[f[2]] : /\bkwh\b/.test(t) ? 'Eletricidade' : /\bagua\b/.test(t) && /\bm3\b/.test(t) ? 'Água' : 'Outros');
    if (!regra && f && ['Galp', 'Repsol'].includes(f[1]) && /\bkwh\b/.test(t)) categoria = /eletricidade|electricidade/.test(t) ? 'Eletricidade' : 'Gás';
    const un = UN[categoria];
    const consumo = un && perto(t, /consumo(?:s)?(?: total| faturado| medido| real| estimado| do periodo| de agua| de eletricidade| de gas)*/g, s => { const m = (un === 'm³' ? /(\d[\d.]*(?:,\d+)?) ?m3/ : /(\d[\d.]*(?:,\d+)?) ?kwh/).exec(s); const v = m && num(m[1]); return v > 0 ? v : null }, 60);
    const nm = /(?:fatura|factura|recibo)(?:[ -]recibo)?\s*(?:n\.?[º°o]\.?|numero|:)*\s*((?:ft|fr|fs|rc|rg|fac|fat)[ .]?[\w.-]*\/?\w+)/.exec(t);
    return { nome: regra?.nome || f?.[1] || rem.slice(0, 60) || 'Fornecedor por identificar', categoria, quem: regra?.quem || null, valor, data: dia, vencimento: venc, numero: q?.numero || (nm && /\d/.test(nm[1]) ? nm[1].toUpperCase() : null), consumo: consumo || null, unidade: consumo ? un : null, aviso: q?.anulada ? 'O documento está marcado como anulado.' : /^R[CG]$/.test(q?.tipo) ? 'É um recibo de pagamento: vejam se a fatura já está anotada.' : q?.tipo === 'NC' ? 'É uma nota de crédito: entra com valor negativo.' : aviso, qr: !!q, chaves };
  };

  // --- ficheiros ---
  let pr; const lib = u => new Promise((r, j) => { const s = document.createElement('script'); s.src = u; s.onload = r; s.onerror = () => { s.remove(); j(Error('Não foi possível carregar o leitor de documentos.')) }; document.head.append(s) });
  const libs = () => pr ??= Promise.all([lib('lib/pdf.min.js'), lib('lib/jsQR.js')]).then(() => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js' }).catch(e => { pr = null; throw e });
  const abrePdf = async buf => { await libs(); return pdfjsLib.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise };
  const pinta = async (doc, n, esc) => { const p = await doc.getPage(n), v = p.getViewport({ scale: esc }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: v }).promise; return c };
  // procura o QR fiscal; se aparecer outro (MB WAY, publicidade), tapa-o e continua
  const qrDe = c => { const x = c.getContext('2d', { willReadFrequently: true }); for (let k = 0; k < 4; k++) { const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (!r) return null; if (lerQR(r.data)) return r.data; const l = Object.values(r.location).filter(p => p && p.x != null), a = l.map(p => p.x), b = l.map(p => p.y); x.fillStyle = '#fff'; x.fillRect(Math.min(...a) - 8, Math.min(...b) - 8, Math.max(...a) - Math.min(...a) + 16, Math.max(...b) - Math.min(...b) + 16) } return null };
  const pdf = async buf => { const d = await abrePdf(buf); let texto = '', qr = null; for (let i = 1; i <= Math.min(4, d.numPages); i++) { const c = await (await d.getPage(i)).getTextContent(); texto += c.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('') + '\n'; if (!qr) qr = qrDe(await pinta(d, i, 2.5)) } d.destroy(); return { texto: texto.slice(0, 20000), qr } };
  const imagem = async blob => { await libs(); const b = await createImageBitmap(blob), k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, c.width, c.height); return { texto: '', qr: qrDe(c) } };
  const ficheiro = async (buf, nome) => { try { return /\.pdf$/i.test(nome) ? await pdf(buf) : await imagem(new Blob([buf])) } catch (e) { return { texto: '', qr: null, erro: e?.name === 'PasswordException' ? 'O PDF tem palavra-passe. Vejam o valor no original.' : 'Não consegui ler o anexo. Vejam o original.' } } };
  return { CAT, UN, norm, iso, okD, num, lerQR, analisa, ficheiro, abrePdf, pinta };
})();

// Leitura de faturas. 1.º o código QR obrigatório das faturas portuguesas (valores exatos), 2.º o texto do documento.
const Leitura = (() => {
  const CAT = ['Água', 'Eletricidade', 'Gás', 'Telecomunicações', 'Habitação', 'Supermercado', 'Transportes', 'Saúde', 'Seguros', 'Educação', 'Restaurantes', 'Lazer', 'Subscrições', 'Impostos', 'Obras', 'Portagens', 'Viagens', 'Crédito habitação', 'Outros'];
  const UN = { 'Água': 'm³', 'Eletricidade': 'kWh', 'Gás': 'kWh' };
  const FORN = [[/\bedp\b/, 'EDP', 1], [/endesa/, 'Endesa', 1], [/iberdrola/, 'Iberdrola', 1], [/goldenergy/, 'Goldenergy', 1], [/su eletricidade/, 'SU Eletricidade', 1], [/coopernico/, 'Coopérnico', 1], [/luzboa/, 'Luzboa', 1], [/plenitude/, 'Plenitude', 1], [/\bepal\b/, 'EPAL', 0], [/indaqua/, 'Indaqua', 0], [/\bsmas\b/, 'SMAS', 0], [/\badra\b|aguas d[aeo]s? [a-z]+/, null, 0], [/lisboagas|floene|portgas/, null, 2], [/\bmeo\b/, 'MEO', 3], [/\bnos comunicacoes|@nos\.pt|\bnos\.pt/, 'NOS', 3], [/vodafone/, 'Vodafone', 3], [/\bnowo\b/, 'NOWO', 3], [/\bdigi\b/, 'DIGI', 3], [/condominio/, null, 4], [/continente|modelo continente/, 'Continente', 5, 1], [/pingo doce/, 'Pingo Doce', 5], [/\blidl\b/, 'Lidl', 5], [/auchan/, 'Auchan', 5], [/mercadona/, 'Mercadona', 5], [/via verde/, 'Via Verde', 15], [/\bgalp\b/, 'Galp', 6], [/repsol/, 'Repsol', 6], [/\bprio\b/, 'PRIO', 6, 1], [/\bcp\.pt|comboios de portugal/, 'CP', 6], [/\buber\b/, 'Uber', 6, 1], [/\bbolt\b/, 'Bolt', 6, 1], [/farmacia/, null, 7], [/\bcuf\b/, 'CUF', 7], [/lusiadas/, 'Lusíadas', 7], [/fidelidade/, 'Fidelidade', 8], [/\btranquilidade\b|\bgenerali\b/, 'Tranquilidade', 8, 1], [/\bageas\b/, 'Ageas', 8], [/\ballianz\b/, 'Allianz', 8], [/ok seguros|ok! seguros/, 'OK! Seguros', 8], [/netflix/, 'Netflix', 12], [/spotify/, 'Spotify', 12], [/disney/, 'Disney+', 12, 1], [/icloud|apple\.com/, 'Apple', 12, 1], [/youtube|google play/, 'Google', 12, 1], [/portal das financas|@at\.gov\.pt/, 'Finanças', 13]];
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const okD = d => { if (!/^\d{4}-\d\d-\d\d$/.test(d || '')) return false; const x = new Date(d + 'T12:00'); return !isNaN(x) && iso(x) === d };
  const num = s => { if (typeof s === 'number') return isFinite(s) ? s : null; s = String(s ?? '').replace(/[€\s\u00a0]/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DT = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})|(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})|(\d{1,2})\s+(?:de\s+)?(jan|ene|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec|dic)[a-z]*\.?\s+(?:de\s+)?(\d{4})/;
  const data = s => { const m = DT.exec(s); if (!m) return null; const [a, b, c] = m[1] ? [m[1], m[2], m[3]] : m[4] ? [m[6], m[5], m[4]] : [m[9], MES.indexOf({ ene: 'jan', feb: 'fev', apr: 'abr', may: 'mai', aug: 'ago', sep: 'set', oct: 'out', dec: 'dez', dic: 'dez' }[m[8]] || m[8]) + 1, m[7]]; const d = a + '-' + String(b).padStart(2, '0') + '-' + String(c).padStart(2, '0'); return okD(d) ? d : null };
  const perto = (t, rx, f, n = 90) => { for (const m of t.matchAll(rx)) { const r = f(t.slice(m.index + m[0].length, m.index + m[0].length + n)); if (r != null) return r } return null };
  // um valor em dinheiro; não junta números vizinhos ("5 5 64,02" é 64,02)
  const DIN = '(-?\\d{1,3}(?:\\.\\d{3})+,\\d{2}|-?\\d{1,3}(?:,\\d{3})+\\.\\d{2}|-?\\d{1,3}(?: \\d{3})+,\\d{2}|-?\\d+[.,]\\d{2})(?!\\d|[.,\\/-]\\d|\\s*%|\\s*kwh|\\s*m3)';
  const din = x => { x = x.replace(/ /g, ''); return /,\d\d$/.test(x) ? +x.replace(/\./g, '').replace(',', '.') : +x.replace(/,/g, '') };
  const euros = s => { const m = new RegExp(DIN).exec(s); return m ? din(m[1]) : null };
  const comMoeda = t => [...t.matchAll(new RegExp('(?:€|\\beur)\\s*' + DIN + '|' + DIN + '\\s*(?:€|eur\\b)', 'g'))].filter(m => !PROMO.test(t.slice(Math.max(0, m.index - 45), m.index))).map(m => din(m[1] || m[2]));
  // o maior dos valores à frente de "total": deixa para trás subtotais, impostos e colunas de tabelas
  const maiorTotal = t => { const l = []; for (const m of t.matchAll(/(^|[^a-z-])total\b/g)) { const r = t.slice(m.index + m[0].length), fim = r.indexOf('\n') < 0 ? r.length : r.indexOf('\n'), v = euros(r.slice(0, Math.min(fim, 90))); if (v != null) l.push(v); else { const n = new RegExp('^\\s*(?:€\\s*' + DIN + '|' + DIN + '\\s*(?:€|eur\\b))').exec(r.slice(fim, fim + 60)); if (n) l.push(din(n[1] || n[2])) } } return !l.length ? null : Math.max(...l) > 0 ? Math.max(...l) : Math.min(...l) };

  // o capital social, obrigatório no rodapé das empresas, não é um valor a pagar
  const semRodape = t => t.replace(/capital (?:social|estatutario|share)[^\n]{0,60}?\d[\d., ]*(?:\s*(?:€|eur\w*))?/g, ' ').replace(/(?:€|eur)?\s*\d[\d., ]*\s*(?:€|eur\w*)?\s*(?:de |of )?(?:capital social|share capital)/g, ' ');
  // valores de campanhas, limites e saldos, quando não há nenhum "total" por onde escolher
  const PROMO = /(?:superior|acima|a partir|minim|desconto|vale de|saldo|plafond|limite|poup|ganh|oferta|cashback|ate|gratis em|gratuitos? em)[^\n\d]{0,30}$/;
  // avisos de pagamento com cartão enviados pelo banco: "No dia 29-09-2026, fez um pagamento com o seu cartão de débito no valor de 6.30 EUR em FARMACIA X."
  const BANCO = /(^|\.)(bancobpi|cgd|millenniumbcp|santander|novobanco|montepio|bancomontepio|activobank|creditoagricola|bankinter|bancoctt|revolut|wise|moey|n26)\.(pt|com)$/;
  const INTERMEDIARIO = /(^|\.)(paypal|stripe|klarna|sibs|mbway|easypay|ifthenpay|eupago|hipay)\.\w+$/;
  const LOJAS = [[/ryanair|easyjet|vueling|transavia|lufthansa|\biberia\b|^tap\b|booking\.?com|\bbooking\b|airbnb|edreams|expedia|\bhotel\b|\bhoteis\b|agencia de viagens/, 16], [/^(?!.*(?:estaciona|parque)).*(?:via verde|portage|\bbrisa\b|\bascendi\b)/, 15], [/restaurant|\bcafe|cafetaria|pastelaria|padaria|pizz|mcdonald|burger|snack|\bbar\b|churrasq|tasca|gelat|glovo|uber ?eats/, 10], [/supermerc|minipreco|intermarche|\bmercado\b|\btalho|frutaria|\baldi\b|\bspar\b|meu super|froiz/, 5], [/combust|gasolin|\bposto\b|\bbp\b|cepsa|estaciona|parque|\bmetro\b|\bstcp\b|carris|\btaxi/, 6], [/farmac|clinica|dentar|dentist|hospital|\botica|laborator|fisio|wells/, 7], [/ginasio|fitness|cinema|\bfnac\b|decathlon|sport|teatro|museu/, 11], [/leroy|\baki\b|bricomarche|bricodepot|maxmat|materiais de construcao|\btintas\b|ferragens|drogaria/, 14], [/\bikea\b|conforama|\bjom\b/, 4], [/escola|colegio|creche|livraria|papelaria|universidade/, 9]];
  const titulo = s => s.replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s\-/(.])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase());
  const cartao = (o, t, mail) => {
    if (!BANCO.test(mail)) return null;
    const m = /(?:no dia|em) (\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}),? (?:fez|efetuou|efectuou|realizou) (?:um pagamento|uma compra)[^€]{0,90}? (?:no valor|no montante) de (\d[\d.,]*\d) ?(eur\w*|€|[a-z]{3}) em (.{2,200})/.exec(t.replace(/\s+/g, ' ').trim());
    if (!m) return null;
    const cru = (m[4].match(/^(.{2,60}?)\.? (?:caso|se) nao reconhec/) || m[4].match(/^(.{2,60}?)(?:\. |\.?$)/) || [0, m[4].slice(0, 60)])[1].trim(), k = 'loja-' + cru.replace(/[^a-z]+/g, ' ').trim().replace(/ /g, '-').slice(0, 60), regra = o.regras?.[k], f = FORN.find(x => x[0].test(cru)), l = LOJAS.find(x => x[0].test(cru)), eur = /^(eur|€)/.test(m[3]);
    return { nome: regra?.nome || titulo(cru), categoria: regra?.categoria || (l ? CAT[l[1]] : f ? CAT[f[2]] : 'Outros'), quem: regra?.quem || null, valor: din(m[2]), data: data(m[1]) || o.data, vencimento: null, numero: null, consumo: null, unidade: null, aviso: eur ? null : 'O pagamento foi em ' + m[3].toUpperCase() + '. Ponham o valor em euros.', qr: false, cartao: true, chaves: [k] };
  };
  // de quem é a fatura: NIF do cliente (no QR ou no texto) e número de cliente ou contrato
  const deQuem = (t, q) => { const r = { cliente: q?.cliente || (/(?:nif|contribuinte)(?: n\.?[ºo.]*)? (?:do |de )?cliente\D{0,12}(\d{9})(?!\d)/.exec(t) || [])[1] || null, contrato: (/(?:n\.?[ºo°]\.?|numero|codigo)?\s*(?:de |do )?(?:cliente|contrato|conta(?: de)? cliente|conta contrato|conta)\s*(?:n\.?[ºo°]\.?)?\s*[:.-]?\s*(\d{5,14})(?!\d)/.exec(t) || [])[1] || null }; if (r.contrato === r.cliente) r.contrato = null; return r };
  // a mesma loja escrita de maneiras diferentes: "MODELO CONTINENTE MAIA" e "Continente"
  const VAGAS = /^(farmacia|aguas|restaurante|cafe|supermercado|padaria|pastelaria|clinica|posto|loja|banco|casa|hotel|centro)$/;
  const loja = n => { n = norm(n); const f = FORN.find(x => x[1] && x[0].test(n)); if (f) return f[1]; const p = n.split(/[^a-z0-9]+/).filter(x => x.length > 2); return !p.length ? '' : VAGAS.test(p[0]) ? p.slice(0, 2).join(' ') : p[0] };
  const MAXIMO = 100000;
  const lerQR = s => {
    if (!/^A:\d{9}\*/.test(s || '')) return null;
    const c = Object.fromEntries(s.split('*').map(x => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)]));
    const v = /^-?\d+\.\d\d$/.test(c.O) ? +c.O : null, F = c.F || '', d = F.slice(0, 4) + '-' + F.slice(4, 6) + '-' + F.slice(6, 8);
    return v == null ? null : { nif: c.A, cliente: /^\d{9}$/.test(c.B || '') && c.B !== '999999990' ? c.B : null, tipo: c.D, valor: c.D === 'NC' ? -v : v, data: okD(d) ? d : null, numero: c.G || null, anulada: c.E === 'A' };
  };
  // o: {texto, qr, de, assunto, data, regras}
  const analisa = o => {
    const t = semRodape(norm(o.texto).replace(/m³/g, 'm3').replace(/[ \t\u00a0\u202f\u2009]+/g, ' ')), cab = norm(o.de + ' ' + o.assunto), q = lerQR(o.qr), mail = (/[\w.+-]+@([\w.-]+)/.exec(norm(o.de)) || [])[1] || '', pag = q ? null : cartao(o, t, mail);
    if (pag) return pag;
    let valor = q?.valor ?? null, aviso = null;
    if (valor == null) {
      for (const rx of [/(?:total|valor|montante|importancia|quantia|importe) (?:total )?(?:a|por) (?:pagar|debitar|cobrar|liquidar|abonar)|valor do debito/g, /total (?:da |do |de la )?(?:fatura|factura|documento|recibo|encomenda|pedido)\b|valor (?:da |total da )?(?:fatura|factura)|montante (?:total|da fatura)|importe total|valor total/g, /total pago|total pagado|valor pago|importe pagado|amount (?:due|paid)|total (?:due|paid)|(?:order|grand) total/g]) if ((valor = perto(t, rx, euros)) != null) break;
      valor ??= maiorTotal(t); if (valor == null) { const l = comMoeda(t).filter(x => x > 0 && x < MAXIMO); if (l.length) valor = Math.max(...l) }
      if (valor != null && Math.abs(valor) >= MAXIMO) valor = null;
      aviso = valor == null ? 'Não encontrei o valor. Vejam o documento.' : !/€|\beur/.test(t) && /\$|\busd\b|£|\bgbp\b/.test(t) ? 'O valor não parece estar em euros. Confirmem no documento.' : 'Valor lido do texto. Confirmem antes de anotar.';
    }
    const dia = q?.data || perto(t, /data (?:de )?(?:emissao|da fatura|fatura|do documento)|fecha (?:de )?(?:la )?(?:factura|emision|expedicion)|emitid[ao] (?:em|a)|issue date|invoice date/g, data, 40) || (okD(o.data) ? o.data : null);
    const venc = perto(t, /(?:data[ -])?limite (?:de |para )?pagamento|data de vencimento|vencimento|pagar ate|pagamento ate|sera debitad[ao]|data (?:do |de )?debito|due date/g, data, 60);
    const chaves = [q?.nif && 'nif-' + q.nif, mail && !/^(gmail|hotmail|outlook|icloud|sapo|live)\./.test(mail) && !BANCO.test(mail) && !INTERMEDIARIO.test(mail) && 'de-' + mail].filter(Boolean);
    const regra = chaves.map(k => o.regras?.[k]).find(Boolean);
    const pessoal = !mail || /^(gmail|hotmail|outlook|icloud|sapo|live|yahoo)\./.test(mail), limpo = t.replace(/portugal continente[^\n]*|continente e ilhas/g, '');
    const f = FORN.find(x => x[0].test(cab)) || (pessoal ? FORN.find(x => !x[3] && x[0].test(limpo.slice(0, 1500))) : null);
    const entre = /^\s*\[([^\]]{2,40})\]/.exec(o.assunto || '')?.[1];
    let rem = String(o.de || '').replace(/<.*>/, '').replace(/"/g, '').trim(); if (/@|^(no-?reply|nao-?responder|info|geral|faturas?|facturas?|billing|clientes?|apoio)$/i.test(rem)) rem = '';
    if (pessoal && (o.proprias || []).includes((/[\w.+-]+@[\w.-]+/.exec(norm(o.de)) || [])[0])) rem = '';
    const dom = !pessoal && mail.split('.').slice(/\.(com|co|org)\.\w\w$/.test(mail) ? -3 : -2)[0], doDom = dom ? dom[0].toUpperCase() + dom.slice(1) : '';
    let categoria = regra?.categoria || (f ? CAT[f[2]] : /\bkwh\b/.test(t) ? 'Eletricidade' : /\bagua\b/.test(t) && /\bm3\b/.test(t) ? 'Água' : 'Outros');
    if (!regra && f && ['Galp', 'Repsol'].includes(f[1]) && /\bkwh\b/.test(t)) categoria = /eletricidade|electricidade/.test(t) ? 'Eletricidade' : 'Gás';
    const un = UN[categoria];
    const consumo = un && perto(t, /consumo(?:s)?(?: total| faturado| medido| real| estimado| do periodo| de agua| de eletricidade| de gas)*/g, s => { const m = (un === 'm³' ? /(\d[\d.]*(?:,\d+)?) ?m3/ : /(\d[\d.]*(?:,\d+)?) ?kwh/).exec(s); const v = m && num(m[1]); return v > 0 ? v : null }, 60);
    const nm = /(?:fatura|factura|recibo)(?:[ -]recibo)?\s*(?:n\.?[º°o]\.?|numero|:)*\s*#?((?:ft|fr|fs|rc|rg|fac|fat|fa)[ .]?[\w.-]*\/?\w+)/.exec(t);
    return { nome: regra?.nome || f?.[1] || entre || rem.slice(0, 60) || doDom || 'Fornecedor por identificar', categoria, quem: regra?.quem || null, valor, data: dia, vencimento: venc, numero: q?.numero || (nm && /\d/.test(nm[1]) ? nm[1].toUpperCase() : null), consumo: consumo || null, unidade: consumo ? un : null, aviso: q?.anulada ? 'O documento está marcado como anulado.' : /^R[CG]$/.test(q?.tipo) ? 'É um recibo de pagamento: vejam se a fatura já está anotada.' : q?.tipo === 'NC' ? 'É uma nota de crédito: entra com valor negativo.' : aviso && valor < 0 ? 'É um valor a receber: entra com valor negativo. Confirmem antes de anotar.' : aviso, qr: !!q, chaves, ...deQuem(t, q) };
  };

  // --- ficheiros ---
  let pr; const lib = u => new Promise((r, j) => { const s = document.createElement('script'); s.src = u; s.onload = r; s.onerror = () => { s.remove(); j(Error('Não foi possível carregar o leitor de documentos.')) }; document.head.append(s) });
  const libs = () => pr ??= Promise.all([lib('lib/pdf.min.js'), lib('lib/jsQR.js')]).then(() => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js' }).catch(e => { pr = null; throw e });
  const abrePdf = async buf => { await libs(); return pdfjsLib.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise };
  const pinta = async (doc, n, esc) => { const p = await doc.getPage(n), v = p.getViewport({ scale: esc }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: v }).promise; return c };
  let tr = null, nid = 0; const esperas = new Map();
  const fimT = () => { tr?.terminate(); tr = false; for (const f of esperas.values()) f.mal(Object.assign(Error('worker'), { semWorker: true })); esperas.clear() };
  const naPagina = async (buf, nome) => { await libs(); if (typeof Leitor === 'undefined') await lib('leitor.js'); return Leitor.ler(buf, nome) };
  const emFundo = (buf, nome, img) => new Promise((bem, mal) => {
    if (tr === null) try { tr = new Worker('leitor.js'); tr.onmessage = e => { const f = esperas.get(e.data.id); if (!f) return; esperas.delete(e.data.id); clearTimeout(f.t); e.data.erro ? f.mal(Object.assign(Error(e.data.msg), { name: e.data.erro })) : f.bem(e.data.r) }; tr.onerror = fimT } catch { tr = false }
    if (!tr) return mal(Object.assign(Error('worker'), { semWorker: true }));
    const id = ++nid; esperas.set(id, { bem, mal, t: setTimeout(() => { esperas.delete(id); mal(Error('demorou')) }, 45000) }); tr.postMessage({ id, buf, nome, img });
  });
  const quadro = async img => { try { return (await emFundo(null, '', img)).qr } catch (e) { if (!e.semWorker) return null; await libs(); if (typeof Leitor === 'undefined') await lib('leitor.js'); return Leitor.quadro(img).qr } };
  const ficheiro = async (buf, nome) => { try { try { return await emFundo(buf, nome) } catch (e) { if (!e.semWorker && !/OffscreenCanvas|document|not defined|undefined/i.test(e.message)) throw e; return await naPagina(buf.slice(0), nome) } } catch (e) { return { texto: '', qr: null, erro: e?.name === 'PasswordException' ? 'O PDF tem palavra-passe. Vejam o valor no original.' : 'Não consegui ler o anexo. Vejam o original.' } } };
  return { VERSAO: 7, loja, CAT, UN, norm, iso, okD, num, lerQR, analisa, ficheiro, quadro, abrePdf, pinta };
})();

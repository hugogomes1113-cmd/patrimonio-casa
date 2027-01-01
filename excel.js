// Lê gastos de um ficheiro .xlsx no próprio dispositivo. Nada sai da app.
const Excel = (() => {
  const td = new TextDecoder(), tags = (x, n) => [...x.getElementsByTagNameNS('*', n)];
  const abre = async buf => { // zip: índice no fim, cada entrada guardada ou comprimida com deflate
    const d = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('Este ficheiro não é um Excel .xlsx. No Excel, guardem-no como .xlsx e tentem de novo.');
    const f = {}; let p = d.getUint32(e + 16, true);
    for (let n = d.getUint16(e + 10, true); n--;) { const t = d.getUint16(p + 28, true); f[td.decode(u.subarray(p + 46, p + 46 + t))] = { m: d.getUint16(p + 10, true), c: d.getUint32(p + 20, true), o: d.getUint32(p + 42, true) }; p += 46 + t + d.getUint16(p + 30, true) + d.getUint16(p + 32, true) }
    return async nome => { const x = f[nome]; if (!x) return null; const i = x.o + 30 + d.getUint16(x.o + 26, true) + d.getUint16(x.o + 28, true), b = u.subarray(i, i + x.c), t = x.m ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : td.decode(b); return new DOMParser().parseFromString(t, 'application/xml') };
  };
  const texto = x => tags(x, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const { norm, num, okD } = Leitura, iso = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const COL = { data: /^data/, nome: /^(loja|nome|fornecedor|onde)/, valor: /^(valor|preco|custo|montante)/, nota: /^(descri|nota|artigo|observ)/, fatura: /^(fatura|documento)/, categoria: /^categoria/, tipo: /^tipo/, conta: /^(conta|quem|pessoa)/ };
  // categoria sugerida pela descrição, escrita à mão e às vezes com gralhas; a ordem conta
  const PAL = [['Restaurantes', /^(almoco|jantar|lanche|bebidas|comida\b|bolo|chocolates)|restaurant|churrasc|gelat|padaria|pastelaria|pizz|\bcafe\b/], ['Seguros', /seguro/], ['Impostos', /imposto|\bimi\b|\biuc\b/], ['Eletricidade', /^luz\b|eletricidade|endesa|\bedp\b|iberdrola/], ['Água', /^aguas?$|^agua (da )?casa|aguas de/], ['Gás', /^gas( natural)?$/], ['Telecomunicações', /\bmeo\b|vodafone|\bnos\b|internet|telemovel/], ['Portagens', /portage|via verde/], ['Transportes', /gasol|gasoleo|^gado|gasleo|gasoil|combust|lava(r|gem) (o )?carro|oficina|pneus|estaciona/], ['Saúde', /f[a-z]?rmac|consul|fisio|wells|vacina|vitamina|dentist|hospital|clinica|trofa saude/],
    ['Crédito habitação', /emprestimo|prestacao (da )?casa|credito (a )?habitacao/], ['Habitação', /cond?o[mn]t?[a-z]*nio|escritura|advogado|\brenda\b|sofa|colchao|\bmesa\b|estante|arrum|\bikea\b|\bjom\b|\bhoma\b|espaco casa|aspirador|maquina|engomar|passar a ferro|varinha|estendal|cofre|louca|loica|\bhall\b/], ['Obras', /leroy|maxmat|torneira|tomadas|\bobras?\b|tinta/], ['Supermercado', /continente|pingo|\blidl\b|\baldi\b|auchan|mercadona|leclerc|intermar?che|supermer?cado|mini.?mercado|froiz|talho|frutaria|^compras( casa)?$/], ['Viagens', /booking|airbnb|\bhotel\b|ryanair|\bvoo\b|viagem/], ['Lazer', /festival|sporting|parque infantil|grutas|cinema|decath?l?on|ginasio|museu/], ['Subscrições', /claude|netflix|spotify|icloud|hbo|disney/]];
  const categoria = n => { n = norm(n).replace(/\s+/g, ' ').trim(); return PAL.find(x => x[1].test(n))?.[0] || 'Outros' };
  // colunas formatadas como data, para apanhar um "20.02" que o Excel transformou em 20 de fevereiro
  const estilosData = x => { if (!x) return []; const f = Object.fromEntries(tags(x, 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute('formatCode') || ''])), xf = tags(x, 'cellXfs')[0]; return xf ? tags(xf, 'xf').map(e => { const id = +e.getAttribute('numFmtId'), c = (f[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); return (id >= 14 && id <= 17) || id === 22 || (/[dy]/i.test(c) && !/[#0]/.test(c)) }) : [] };
  const deSerie = (n, d1904) => new Date(Date.UTC(1899, 11, 30) + Math.floor(n + (d1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10);
  const le = async buf => {
    const f = await abre(buf), wb = await f('xl/workbook.xml'), rel = await f('xl/_rels/workbook.xml.rels');
    if (!wb || !rel) throw Error('Não consegui abrir este Excel. Se tiver palavra-passe, retirem-na.');
    const ss = tags(await f('xl/sharedStrings.xml') || wb, 'si').map(texto), d1904 = tags(wb, 'workbookPr').some(x => /^(1|true)$/.test(x.getAttribute('date1904') || ''));
    const cam = Object.fromEntries(tags(rel, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const datas = estilosData(await f('xl/styles.xml'));
    for (const s of tags(wb, 'sheet')) {
      const alvo = cam[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')] || '', x = await f(alvo[0] === '/' ? alvo.slice(1) : 'xl/' + alvo); if (!x) continue;
      const ehData = new Set(), ls = tags(x, 'row').map(r => Object.fromEntries(tags(r, 'c').map(c => { const t = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent; if (datas[+c.getAttribute('s')]) ehData.add(c.getAttribute('r')); return [(c.getAttribute('r') || '').replace(/\d/g, ''), t === 's' ? ss[+v] : t === 'inlineStr' ? texto(c) : v == null || t === 'e' ? null : t === 'str' ? v : +v] }).filter(a => a[1] != null && a[1] !== '').concat([['linha', r.getAttribute('r')]])));
      const ic = ls.findIndex(l => ['data', 'valor'].every(k => Object.values(l).some(v => typeof v === 'string' && COL[k].test(norm(v))))); if (ic < 0) continue;
      const c = {}; for (const [k, v] of Object.entries(ls[ic])) for (const n in COL) if (!c[n] && typeof v === 'string' && COL[n].test(norm(v))) { c[n] = k; break }
      const GASTO = /^(gasto|despesa|saida)/, temTipo = !!c.tipo && ls.slice(ic + 1).some(l => GASTO.test(norm(l[c.tipo]))), str = v => v == null ? '' : String(v).trim(), out = [], ids = {}, hoje = new Date().toLocaleDateString('sv');
      for (const l of ls.slice(ic + 1)) {
        const cru = l[c.data], bv = l[c.valor], trocado = typeof bv === 'number' && bv > 20000 && ehData.has(c.valor + l.linha), dv = trocado && deSerie(bv, d1904), valor = trocado ? +dv.slice(8) + +dv.slice(5, 7) / 100 : typeof bv === 'number' ? bv : num(str(bv)); if (cru == null && !l[c.nome] && !l[c.nota]) continue; if (/^total/.test(norm(str(cru) || str(l[c.nome])))) continue; if (temTipo && !GASTO.test(norm(l[c.tipo]))) { const t = str(l[c.tipo]) || 'sem tipo'; out.fora = out.fora || {}; out.fora[t] = (out.fora[t] || 0) + 1; continue } if (valor == null) { out.saltadas = (out.saltadas || 0) + 1; continue }
        let data = '', m; if (typeof cru === 'number') data = deSerie(cru, d1904); else if (m = str(cru).match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)) data = iso(m[3], m[2], m[1]); else if (/^\d{4}-\d\d-\d\d/.test(str(cru))) data = str(cru).slice(0, 10);
        const nome = str(l[c.nome]), nota = str(l[c.nota]), fatura = str(l[c.fatura]), id0 = 'xl-' + norm([cru, nome, Math.round(valor * 100), nota].join(' ')).replace(/[^a-z0-9]+/g, '-').slice(0, 110), n = ids[id0] = (ids[id0] || 0) + 1;
        out.push({ id: id0 + (n > 1 ? '-' + n : ''), cru: typeof cru === 'number' ? '' : str(cru), data, certa: okD(data) && data >= '2000' && data <= hoje, nome: nome || nota || 'Sem nome', nota: [nome ? nota : '', fatura].filter(Boolean).join(' · '), valor: Math.round(valor * 100) / 100, categoria: str(l[c.categoria]), conta: str(l[c.conta]), ...(trocado ? { valorTrocado: dv } : {}) });
      }
      // data impossível: propõe o ano da linha certa mais próxima, para a pessoa confirmar
      out.forEach((o, i) => { if (o.certa) return; const v = out.map((x, j) => [Math.abs(i - j), x]).filter(a => a[1].certa).sort((a, b) => a[0] - b[0])[0]?.[1], d = v && (o.data ? v.data.slice(0, 4) + o.data.slice(4) : out.slice(0, i).reverse().find(x => x.certa)?.data); o.data = d && okD(d) && d <= hoje ? d : '' });
      out.agrupa = temTipo || (!c.categoria && out.length > 80); if (out.length) return out;
    }
    throw Error('Não encontrei gastos neste Excel. Tem de haver uma linha de títulos com, pelo menos, Data e Valor.');
  };
  return { le, categoria };
})();

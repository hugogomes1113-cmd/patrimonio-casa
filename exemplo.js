// Dados inventados para experimentar a app. Não são guardados.
const Exemplo = () => {
  const r = [], h = new Date(), mes = n => { const d = new Date(h.getFullYear(), h.getMonth() - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') };
  const on = [1.28, 1.2, 1.08, .95, .84, .8, .86, .9, .85, .92, 1.08, 1.22];
  for (let n = 23; n >= 0; n--) { const m = mes(n), k = on[+m.slice(5) - 1], y = 1 + (23 - n) * .004;
    for (const [nome, c, v, q, u, quem] of [['EPAL', 'Água', 21, 9, 'm³', 'c'], ['Endesa', 'Eletricidade', 62, 310, 'kWh', 'c'], ['Lisboagás', 'Gás', 29, 220, 'kWh', 'a'], ['MEO', 'Telecomunicações', 44.99, 0, null, 'b'], ['Continente', 'Supermercado', 286, 0, null, 'a'], ['Condomínio', 'Habitação', 48, 0, null, 'c'], ['Via Verde', 'Transportes', 37, 0, null, 'b'], ['Netflix', 'Subscrições', 12.99, 0, null, 'a']]) {
      const f = q ? (c === 'Água' ? 2.1 - k : k) * y : c === 'Supermercado' ? .9 + (n * 7 % 5) / 20 : 1; r.push({ t: 'd', nome, categoria: c, valor: Math.round(v * f * 100) / 100, data: m + '-0' + (1 + r.length % (n ? 9 : Math.min(9, h.getDate()))), quem, consumo: q ? Math.round(q * f) : null, unidade: u }) } }
  const it = (nome, classe, a, b, quem = 'c') => r.push({ t: 'i', nome, classe, quem, ...(classe === 'investimentos' ? { aplicado: a, desde: mes(23) + '-05' } : {}), valores: Object.fromEntries(Array.from({ length: 24 }, (_, j) => [mes(23 - j), Math.round(a + b * j + (classe === 'investimentos' ? Math.sin(j) * 400 : 0))])) });
  it('Conta à ordem', 'contas', 3100, 40); it('Poupança', 'contas', 9000, 250); it('PPR', 'investimentos', 11000, 260, 'a'); it('Certificados de Aforro', 'investimentos', 8000, 150, 'b'); it('Apartamento', 'bens', 205000, 600); it('Carro', 'bens', 16500, -190); it('Crédito habitação', 'creditos', 142000, -390);
  const d = String(Math.max(1, h.getDate() - 1)).padStart(2, '0');
  r.push({ t: 'f', estado: 'pendente', nome: 'Endesa', categoria: 'Eletricidade', valor: 71.36, data: mes(0) + '-' + d, consumo: 342, unidade: 'kWh', conta: 'exemplo@gmail.com', assunto: 'A sua fatura de eletricidade', anexos: [], criada: 3 }, { t: 'f', estado: 'pendente', nome: 'Farmácia Central', categoria: 'Saúde', valor: 18.4, data: mes(0) + '-' + d, conta: 'exemplo@gmail.com', assunto: 'Fatura-recibo', anexos: [], criada: 2 }, { t: 'f', estado: 'pendente', nome: 'Oficina do Bairro', categoria: 'Transportes', valor: 132.5, data: mes(0) + '-' + d, conta: 'exemplo@gmail.com', assunto: 'Fatura da revisão', anexos: [], criada: 1 }, { t: 'c', id: 'casa', a: 'Ana', b: 'Rui' });
  return r;
};

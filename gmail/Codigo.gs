// Programa da app Património da casa. Monta-se uma vez; depois cada conta Gmail liga-se abrindo o link.
// De 15 em 15 minutos, em cada conta ligada: procura faturas e entrega-as à app, pela pasta dela no Dropbox.
// Na conta escolhida, guarda também os anexos das faturas anotadas na Drive, em Faturas / ano / mês.
// Só lê emails, e na Drive só mexe nos ficheiros que ele próprio cria.
// Copiem este código a partir da app (Definições, Contas Gmail), que preenche a ligação.
const PROGRAMA = 6; // a app usa este número para saber se o programa precisa de ser atualizado
const LIGACAO = '__CODIGO__';
const DIAS_INICIAIS = 90;
const PESQUISA = '{fatura factura "fatura-recibo" recibo invoice receipt "débito direto" "valor a pagar"} -in:sent -in:drafts {has:attachment -category:promotions}';
// avisos do banco sobre pagamentos com cartão
const CARTAO = '"pagamento com o seu cartão" from:(bancobpi.pt) -in:sent -in:drafts';
const DIAS_CARTAO = 30;
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// --- página que cada conta abre uma vez ---
function doGet() {
  todasPermissoes();
  const conta = minhaConta(), ligada = ScriptApp.getProjectTriggers().length > 0, drive = contaDrive(tokenDropbox());
  const e = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  return HtmlService.createHtmlOutput('<style>body{font:18px/1.5 system-ui,sans-serif;max-width:460px;margin:0 auto;padding:28px 18px;color:#2b1f45}h1{font-size:28px;line-height:1.15}label{display:flex;gap:10px;align-items:center;padding:8px 0}input{width:22px;height:22px}button{font:inherit;font-weight:700;border:0;border-radius:99px;padding:14px 26px;background:#d63f1d;color:#fff;margin-top:14px}button:disabled{opacity:.5}.d{margin-top:16px;padding-top:12px;border-top:2px solid #e0d9ec}</style>'
    + '<h1>' + (ligada ? 'Esta conta já está ligada' : 'Ligar esta conta') + '</h1><p><b>' + e(conta) + '</b></p><p>De quem é?</p>'
    + [['a', 'Primeira pessoa'], ['b', 'Segunda pessoa'], ['c', 'Dos dois']].map(x => '<label><input type="radio" name="q" value="' + x[0] + '"' + (x[0] === (props().getProperty('quem') || 'c') ? ' checked' : '') + '>' + x[1] + '</label>').join('')
    + '<label class="d"><input type="checkbox" id="d"' + (!drive || drive === conta ? ' checked' : '') + '>Guardar as faturas na Drive desta conta</label>' + (drive && drive !== conta ? '<p>Agora estão a ir para ' + e(drive) + '.</p>' : '')
    + '<button id="b">' + (ligada ? 'Guardar e procurar agora' : 'Ligar') + '</button><p id="r" role="status"></p>'
    + '<script>var b=document.getElementById("b"),r=document.getElementById("r");function mal(x){r.textContent="Não resultou: "+x.message;b.disabled=false}b.onclick=function(){b.disabled=true;r.textContent="A ligar…";google.script.run.withFailureHandler(mal).withSuccessHandler(function(){r.textContent="Conta ligada. A procurar faturas dos últimos meses, pode demorar uns minutos. Já podem fechar esta página se quiserem.";google.script.run.withFailureHandler(mal).withSuccessHandler(function(n){r.textContent="Pronto: "+n+(n===1?" email enviado":" emails enviados")+" para a app. Podem fechar esta página.";b.disabled=false}).correr()}).ligar(document.querySelector("[name=q]:checked").value,document.getElementById("d").checked)}</script>')
    .setTitle('Ligar conta Gmail').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// se faltar alguma permissão, a Google volta a pedi-la; sem todas, a procura automática não arranca
function todasPermissoes() { if (ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); }

function ligar(quem, naDrive) {
  todasPermissoes();
  const conta = minhaConta(), token = tokenDropbox();
  props().setProperty('quem', /^[abc]$/.test(quem) ? quem : 'c');
  if (naDrive) enviar(token, '/drive.json', json({ conta: conta }));
  else if (contaDrive(token) === conta) enviar(token, '/drive.json', json({ conta: '' }));
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('correr').timeBased().everyMinutes(15).create();
  presenca(token, conta, { aLer: Date.now() });
}

function correr() {
  const tranca = LockService.getUserLock();
  if (!tranca.tryLock(1000)) return 0;
  try {
    const token = tokenDropbox(), conta = minhaConta(), novas = procurar(token, conta, PESQUISA, '', DIAS_INICIAIS) + procurar(token, conta, CARTAO, 'Cartao', DIAS_CARTAO) + reler(token, conta);
    try { avisar(token); } catch (e) { console.log('Aviso não enviado: ' + e.message); } // um aviso que falha nunca pára a procura
    if (contaDrive(token) === conta) arquivar(token, conta);
    props().setProperty('visto', String(Date.now()));
    presenca(token, conta);
    return novas;
  } finally { tranca.releaseLock(); }
}

// --- arquivo na Drive: a app deixa pedidos em /arquivar e lê as respostas em /arquivadas ---
function arquivar(token, conta) {
  const inicio = Date.now();
  for (const f of listar(token, '/arquivar')) {
    if (Date.now() - inicio > 60000) break;
    let p;
    try { p = JSON.parse(baixar(token, f.path_lower).getDataAsString('UTF-8')); } catch (e) { continue; }
    const chave = f.name.replace(/\.json$/, ''), resposta = { f: p.f, n: p.n, caminho: p.caminho, conta: conta };
    const jaLa = procurarDrive(chave);
    if (jaLa) resposta.id = jaLa;
    else {
      const dados = baixar(token, p.caminho);
      if (!dados) resposta.falta = true;
      else {
        const m = Number(p.mes), raiz = pasta('Faturas', null, 'faturas'), ano = pasta(String(p.ano), raiz, 'faturas-' + p.ano);
        const mes = pasta(('0' + m).slice(-2) + ' ' + MESES[m - 1], ano, 'faturas-' + p.ano + '-' + m);
        dados.setName(p.nome).setContentType(/\.pdf$/i.test(p.nome) ? 'application/pdf' : /\.png$/i.test(p.nome) ? 'image/png' : 'image/jpeg');
        resposta.id = Drive.Files.create({ name: p.nome, parents: [mes], appProperties: { casa: chave } }, dados, { fields: 'id' }).id;
      }
    }
    enviar(token, '/arquivadas/' + f.name, json(resposta));
    dropbox(token, 'files/delete_v2', { path: f.path_lower });
  }
}
function procurarDrive(chave) {
  const r = Drive.Files.list({ q: "appProperties has { key='casa' and value='" + chave.replace(/[^\w-]/g, '') + "' } and trashed = false", fields: 'files(id)' });
  return r.files && r.files.length ? r.files[0].id : null;
}
function pasta(nome, dentro, chave) {
  return procurarDrive(chave) || Drive.Files.create({ name: nome, mimeType: 'application/vnd.google-apps.folder', parents: dentro ? [dentro] : undefined, appProperties: { casa: chave } }, null, { fields: 'id' }).id;
}

// --- procura no Gmail ---
// cada pesquisa guarda onde ficou, com o seu próprio sufixo
function procurar(token, conta, pesquisa, sufixo, dias) {
  const inicio = Date.now(), quem = props().getProperty('quem') || 'c';
  let desde = Number(props().getProperty('desde' + sufixo)) || Math.floor(inicio / 1000) - dias * 86400;
  let vistos = JSON.parse(props().getProperty('vistos' + sufixo) || '[]'), novas = 0, pagina;
  const ids = [];
  do {
    // uma hora de sobreposição, para não perder emails que chegam fora de ordem
    const r = Gmail.Users.Messages.list('me', { q: pesquisa + ' after:' + (desde - 3600), maxResults: 100, pageToken: pagina });
    (r.messages || []).forEach(m => ids.push(m.id));
    pagina = r.nextPageToken;
  } while (pagina);
  const porLer = ids.reverse().filter(id => vistos.indexOf(id) < 0);
  // do mais antigo para o mais recente: se o tempo acabar, a próxima vez continua daqui
  for (const id of porLer) {
    if (novas % 8 === 0) presenca(token, conta, { aLer: Date.now(), feitos: novas, total: porLer.length }); // a app mostra que está a procurar
    if (Date.now() - inicio > (sufixo ? 60000 : 130000)) break;
    const quando = tratar(id, conta, quem, token, !sufixo);
    desde = Math.max(desde, Math.floor(quando / 1000));
    vistos = vistos.concat(id).slice(-300);
    props().setProperties({ ['desde' + sufixo]: String(desde), ['vistos' + sufixo]: JSON.stringify(vistos) });
    novas++;
  }
  return novas;
}

// a app pede para ler outra vez alguns emails, quando a leitura das faturas melhora
function reler(token, conta) {
  const inicio = Date.now(), ficheiro = '/reler/' + conta.replace(/[^\w.@+-]/g, '_') + '.json', b = baixar(token, ficheiro);
  if (!b) return 0;
  let ids = [];
  try { ids = JSON.parse(b.getDataAsString('UTF-8')).ids.filter(i => /^[0-9a-f]+$/i.test(i)); } catch (e) { }
  const quem = props().getProperty('quem') || 'c', total = ids.length;
  while (ids.length && Date.now() - inicio < 60000) {
    if ((total - ids.length) % 8 === 0) presenca(token, conta, { aLer: Date.now(), feitos: total - ids.length, total: total });
    try { tratar(ids[0], conta, quem, token); } catch (e) { console.log('Email não lido: ' + e.message); }
    ids.shift();
  }
  if (ids.length) enviar(token, ficheiro, json({ ids: ids })); else dropbox(token, 'files/delete_v2', { path: ficheiro });
  return total - ids.length;
}

function tratar(id, conta, quem, token, avisa) {
  const m = Gmail.Users.Messages.get('me', id, { format: 'full' });
  const cab = nome => ((m.payload.headers || []).filter(h => h.name.toLowerCase() === nome)[0] || {}).value || '';
  let simples = '', html = '';
  const anexos = [];
  (function ver(p) {
    const nome = p.filename || '', b = p.body || {};
    const disp = ((p.headers || []).filter(h => h.name.toLowerCase() === 'content-disposition')[0] || {}).value || '';
    const pdf = p.mimeType === 'application/pdf' || /\.pdf$/i.test(nome);
    const foto = /^image\/(jpeg|png)$/.test(p.mimeType) && /^attachment/i.test(disp);
    if (nome && (pdf || foto) && (b.attachmentId || b.data) && anexos.length < 6) {
      const dados = b.attachmentId ? Gmail.Users.Messages.Attachments.get('me', id, b.attachmentId).data : b.data;
      const caminho = '/entrada/' + id + '__' + anexos.length + (pdf ? '.pdf' : p.mimeType === 'image/png' ? '.png' : '.jpg');
      enviar(token, caminho, bytes(dados));
      anexos.push({ caminho: caminho, nome: nome.slice(0, 120) });
    } else if (b.data && p.mimeType === 'text/plain') simples += texto(b.data) + '\n';
    else if (b.data && p.mimeType === 'text/html') html += texto(b.data) + '\n';
    (p.parts || []).forEach(ver);
  })(m.payload);
  const corpo = html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/div|\/tr|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&euro;|&#8364;/gi, '€').replace(/&amp;/gi, '&').replace(/[ \t\u00a0\u200c]+/g, ' ').replace(/\s*\n\s*/g, '\n');
  const quando = Number(m.internalDate);
  const registo = { id: id, conta: conta, quem: quem, de: cab('from'), assunto: cab('subject').slice(0, 200), data: Utilities.formatDate(new Date(quando), 'Europe/Lisbon', 'yyyy-MM-dd'), texto: (simples.trim().length > 80 || !corpo.trim() ? simples : corpo).slice(0, 12000), anexos: anexos };
  // o registo vai no fim: a app só olha para a fatura quando os anexos já lá estão
  enviar(token, '/entrada/' + id + '.json', json(registo));
  // só se avisa do que chegou há pouco e parece mesmo uma fatura
  if (avisa && Date.now() - quando < 2 * 86400000 && (anexos.length || (/fatura|factura|recibo|invoice|receipt|pagamento/i.test(registo.assunto) && /\d[.,]\d{2}\s*(€|eur)|€\s*\d/i.test(registo.texto)))) porAvisar.push({ de: registo.de, assunto: registo.assunto });
  return quando;
}

// --- avisos nos telemóveis (Web Push) ---
// A app deixa em /avisos a chave desta casa e a morada de cada telemóvel. O texto vai cifrado: só o telemóvel o lê.
const porAvisar = [];
function avisar(token) {
  const ficheiros = listar(token, '/avisos'), aps = ficheiros.filter(f => /^ap-[\w-]+\.json$/.test(f.name));
  if (!aps.length) return;
  const ler = c => { const b = baixar(token, c); try { return b ? JSON.parse(b.getDataAsString('UTF-8')) : null; } catch (e) { return null; } };
  let novas = porAvisar.splice(0);
  if (novas.length) { const d = ler('/dados.json'), f = Object.values((d && d.registos) || {}).filter(r => r.t === 'f'); novas = novas.filter(n => !alheia(n.de, f)); }
  const nome = n => (n.de.replace(/<[^>]*>/, '').replace(/["']/g, '').trim() || (/@([\w.-]+)/.exec(n.de) || [])[1] || 'Fatura').slice(0, 60);
  const nomes = novas.map(nome).filter((x, i, a) => a.indexOf(x) === i);
  const aviso = !novas.length ? null : novas.length === 1 ? { titulo: 'Chegou uma fatura', texto: nomes[0] + (novas[0].assunto ? ': ' + novas[0].assunto.slice(0, 120) : '') } : { titulo: 'Chegaram ' + novas.length + ' faturas', texto: nomes.slice(0, 4).join(', ') + (nomes.length > 4 ? ' e outras' : '') };
  let chave = null;
  for (const f of aps) {
    try {
      const a = ler(f.path_lower), m = aviso || (a && a.teste ? { titulo: 'Avisos ligados', texto: 'Quando chegar uma fatura, avisamos aqui.' } : null);
      if (!m) continue;
      chave = chave || ler('/avisos/chave.json');
      if (!chave) return;
      const c = empurrar(a, chave, m);
      if (c === 404 || c === 410) dropbox(token, 'files/delete_v2', { path: f.path_lower }); // a app foi apagada desse telemóvel
      else if (c >= 200 && c < 300) { if (a.teste) { delete a.teste; enviar(token, f.path_lower, json(a)); } }
      else console.log('Aviso recusado: ' + c);
    } catch (e) { console.log('Aviso não enviado: ' + e.message); }
  }
}
// remetente de que a casa só tem faturas marcadas como "não é nossa"
function alheia(de, faturas) {
  const d = ((/@([\w.-]+)/.exec(de) || [])[1] || '').toLowerCase(), dele = d ? faturas.filter(f => (f.chaves || []).some(k => k.slice(0, 3) === 'de-' && (d === k.slice(3) || d.slice(-k.length + 2) === '.' + k.slice(3)))) : [];
  return dele.some(f => f.motivo === 'não é nossa') && !dele.some(f => f.estado === 'pendente' || f.estado === 'aprovada');
}
function empurrar(ap, chave, m) {
  const destino = /^https:\/\/([\w.-]+\.(?:push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com))\//.exec(ap.endpoint);
  if (!destino) throw new Error('morada desconhecida');
  const u = Utilities.newBlob(JSON.stringify(m)).getBytes().map(b => b & 255);
  const r = UrlFetchApp.fetch(ap.endpoint, { method: 'post', contentType: 'application/octet-stream', payload: assinado(cifrar(u, de64(ap.p256dh), de64(ap.auth))), headers: { TTL: '86400', Urgency: 'high', 'Content-Encoding': 'aes128gcm', Authorization: 'vapid t=' + passe('https://' + destino[1], chave) + ', k=' + chave.pub }, muteHttpExceptions: true });
  return r.getResponseCode();
}
const assinado = l => l.map(b => b > 127 ? b - 256 : b), semSinal = l => Array.from(l, b => b & 255);
const de64 = t => semSinal(Utilities.base64DecodeWebSafe(t + '==='.slice((t.length + 3) % 4)));
const em64 = l => Utilities.base64EncodeWebSafe(assinado(l)).replace(/=+$/, '');
const letras = t => t.split('').map(c => c.charCodeAt(0));
const hmac = (chave, dados) => semSinal(Utilities.computeHmacSha256Signature(assinado(dados), assinado(chave)));
const resumo = dados => semSinal(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, assinado(dados)));
const acaso = () => resumo(letras([1, 2, 3, 4].map(() => Utilities.getUuid()).join('')));
const grande = l => BigInt('0x' + l.map(b => ('0' + b.toString(16)).slice(-2)).join(''));
const emBytes = (n, t) => { const h = n.toString(16).padStart(t * 2, '0'), l = []; for (let i = 0; i < h.length; i += 2) l.push(parseInt(h.substr(i, 2), 16)); return l; };
// curva P-256
const Z = BigInt(0), U = BigInt(1), D2 = BigInt(2), D3 = BigInt(3), D4 = BigInt(4), D8 = BigInt(8);
const CP = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), CN = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'), CB = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
const CG = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
const mod = (a, m) => { const r = a % m; return r < Z ? r + m : r; };
function inverso(a, m) { let r0 = m, r1 = mod(a, m), t0 = Z, t1 = U; while (r1 > Z) { const q = r0 / r1, r = r0 - q * r1, t = t0 - q * t1; r0 = r1; r1 = r; t0 = t1; t1 = t; } return mod(t0, m); }
function dobro(p) { const x = p[0], y = p[1], z = p[2]; if (z === Z || y === Z) return [U, U, Z]; const d = mod(z * z, CP), g = mod(y * y, CP), b = mod(x * g, CP), a = mod(D3 * (x - d) * (x + d), CP), x3 = mod(a * a - D8 * b, CP); return [x3, mod(a * (D4 * b - x3) - D8 * g * g, CP), mod(D2 * y * z, CP)]; }
function soma(p, q) { if (p[2] === Z) return q; if (q[2] === Z) return p; const a = mod(p[2] * p[2], CP), b = mod(q[2] * q[2], CP), u1 = mod(p[0] * b, CP), u2 = mod(q[0] * a, CP), s1 = mod(p[1] * q[2] * b, CP), s2 = mod(q[1] * p[2] * a, CP); if (u1 === u2) return s1 === s2 ? dobro(p) : [U, U, Z]; const h = u2 - u1, r = s2 - s1, hh = mod(h * h, CP), c = mod(h * hh, CP), v = mod(u1 * hh, CP), x3 = mod(r * r - c - D2 * v, CP); return [x3, mod(r * (v - x3) - s1 * c, CP), mod(h * p[2] * q[2], CP)]; }
function vezes(k, ponto) { let r = [U, U, Z]; const p = [ponto[0], ponto[1], U], b = k.toString(2); for (let i = 0; i < b.length; i++) { r = dobro(r); if (b[i] === '1') r = soma(r, p); } const z = inverso(r[2], CP), z2 = mod(z * z, CP); return [mod(r[0] * z2, CP), mod(r[1] * z2 * z, CP)]; }
const escalar = () => mod(grande(acaso()), CN - U) + U;
// autorização assinada (VAPID, ES256)
function passe(destino, chave) {
  const t = em64(letras('{"typ":"JWT","alg":"ES256"}')) + '.' + em64(letras(JSON.stringify({ aud: destino, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://hugogomes1113-cmd.github.io/patrimonio-casa/' })));
  const e = grande(resumo(letras(t))), d = grande(de64(chave.d));
  let r = Z, s = Z;
  while (r === Z || s === Z) { const k = escalar(); r = mod(vezes(k, CG)[0], CN); s = mod(inverso(k, CN) * (e + r * d), CN); }
  return t + '.' + em64(emBytes(r, 32).concat(emBytes(s, 32)));
}
// cifra do texto (RFC 8291, aes128gcm)
function cifrar(claro, publica, segredo) {
  const dele = [grande(publica.slice(1, 33)), grande(publica.slice(33, 65))];
  if (publica.length !== 65 || publica[0] !== 4 || mod(dele[1] * dele[1] - dele[0] * dele[0] * dele[0] + D3 * dele[0] - CB, CP) !== Z) throw new Error('chave do telemóvel inválida');
  const k = escalar(), g = vezes(k, CG), minha = [4].concat(emBytes(g[0], 32), emBytes(g[1], 32)), comum = emBytes(vezes(k, dele)[0], 32), sal = acaso().slice(0, 16);
  const ikm = hmac(hmac(segredo, comum), letras('WebPush: info\0').concat(publica, minha, [1])), prk = hmac(sal, ikm);
  const cek = hmac(prk, letras('Content-Encoding: aes128gcm\0').concat([1])).slice(0, 16), iv = hmac(prk, letras('Content-Encoding: nonce\0').concat([1])).slice(0, 12);
  return sal.concat([0, 0, 16, 0, 65], minha, gcm(cek, iv, claro.concat([2])));
}
function gcm(chave, iv, claro) {
  const aes = aes128(chave), h = grande(aes(new Array(16).fill(0))), R = BigInt('0xe1000000000000000000000000000000'), ct = [];
  const conta = n => iv.concat([0, 0, n >> 8 & 255, n & 255]);
  for (let i = 0, n = 2; i < claro.length; i += 16, n++) { const f = aes(conta(n)); for (let j = i; j < Math.min(i + 16, claro.length); j++) ct.push(claro[j] ^ f[j - i]); }
  const mult = (x, y) => { let z = Z, v = y; for (let i = 127; i >= 0; i--) { if ((x >> BigInt(i)) & U) z ^= v; v = v & U ? (v >> U) ^ R : v >> U; } return z; };
  let s = Z;
  for (let i = 0; i < ct.length; i += 16) { const b = ct.slice(i, i + 16); while (b.length < 16) b.push(0); s = mult(s ^ grande(b), h); }
  s = mult(s ^ BigInt(ct.length * 8), h);
  return ct.concat(emBytes(s ^ grande(aes(conta(1))), 16));
}
function aes128(chave) {
  const x2 = a => (a << 1 ^ (a & 128 ? 27 : 0)) & 255, S = [];
  for (let p = 1, q = 1, i = 0; i < 255; i++) { p = p ^ x2(p); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const r = n => (q << n | q >> 8 - n) & 255; S[p] = q ^ r(1) ^ r(2) ^ r(3) ^ r(4) ^ 99; }
  S[0] = 99;
  const w = chave.slice();
  for (let i = 16, c = 1; i < 176; i += 4) { let t = w.slice(i - 4, i); if (i % 16 === 0) { t = [S[t[1]] ^ c, S[t[2]], S[t[3]], S[t[0]]]; c = x2(c); } for (let j = 0; j < 4; j++) w.push(w[w.length - 16] ^ t[j]); }
  return bloco => {
    let s = bloco.map((b, i) => b ^ w[i]);
    for (let r = 1; r < 11; r++) {
      const t = s.map((_, i) => S[s[(i + 4 * (i % 4)) % 16]]);
      if (r < 10) for (let c = 0; c < 16; c += 4) { const a = t.slice(c, c + 4), u = a[0] ^ a[1] ^ a[2] ^ a[3]; for (let j = 0; j < 4; j++) t[c + j] = a[j] ^ u ^ x2(a[j] ^ a[(j + 1) % 4]); }
      s = t.map((b, i) => b ^ w[r * 16 + i]);
    }
    return s;
  };
}

function bytes(d) { return typeof d === 'string' ? Utilities.base64DecodeWebSafe(d) : d; }
function texto(d) { return Utilities.newBlob(bytes(d)).getDataAsString('UTF-8'); }

function tokenDropbox() {
  const l = JSON.parse(Utilities.newBlob(Utilities.base64Decode(LIGACAO)).getDataAsString());
  const r = UrlFetchApp.fetch('https://api.dropboxapi.com/oauth2/token', { method: 'post', payload: { grant_type: 'refresh_token', refresh_token: l.r, client_id: l.k } });
  return JSON.parse(r.getContentText()).access_token;
}

// --- Dropbox ---
function props() { return PropertiesService.getUserProperties(); }
function minhaConta() { return Gmail.Users.getProfile('me').emailAddress; }
function json(o) { return Utilities.newBlob(JSON.stringify(o)).getBytes(); }
function presenca(token, conta, extra) { enviar(token, '/contas/' + conta.replace(/[^\w.@+-]/g, '_') + '.json', json({ conta: conta, programa: PROGRAMA, quem: props().getProperty('quem') || 'c', visto: Number(props().getProperty('visto')) || 0, ...extra })); }
function contaDrive(token) { const b = baixar(token, '/drive.json'); try { return b ? JSON.parse(b.getDataAsString('UTF-8')).conta || '' : ''; } catch (e) { return ''; } }
function ascii(o) { return JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)); }
// devolve null se o ficheiro não existir
function baixar(token, caminho) {
  const r = UrlFetchApp.fetch('https://content.dropboxapi.com/2/files/download', { method: 'post', contentType: 'text/plain', headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': ascii({ path: caminho }) }, muteHttpExceptions: true });
  if (r.getResponseCode() === 409) return null;
  if (r.getResponseCode() !== 200) throw new Error('Dropbox: ' + r.getContentText().slice(0, 200));
  return r.getBlob();
}
function dropbox(token, chamada, dados) {
  const r = UrlFetchApp.fetch('https://api.dropboxapi.com/2/' + chamada, { method: 'post', contentType: 'application/json', payload: JSON.stringify(dados), headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  if (r.getResponseCode() === 409) return null;
  if (r.getResponseCode() !== 200) throw new Error('Dropbox: ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
function listar(token, caminho) {
  const r = dropbox(token, 'files/list_folder', { path: caminho, limit: 200 });
  return r ? r.entries.filter(e => e['.tag'] === 'file') : [];
}
function enviar(token, caminho, conteudo) {
  UrlFetchApp.fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'post', contentType: 'application/octet-stream', payload: conteudo,
    headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': ascii({ path: caminho, mode: 'overwrite', mute: true }) }
  });
}

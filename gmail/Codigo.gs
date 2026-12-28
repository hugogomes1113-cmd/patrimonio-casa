// Programa da app Património da casa. Monta-se uma vez; depois cada conta Gmail liga-se abrindo o link.
// De 15 em 15 minutos, em cada conta ligada: procura faturas e entrega-as à app, pela pasta dela no Dropbox.
// Na conta escolhida, guarda também os anexos das faturas anotadas na Drive, em Faturas / ano / mês.
// Só lê emails, e na Drive só mexe nos ficheiros que ele próprio cria.
// Copiem este código a partir da app (Definições, Contas Gmail), que preenche a ligação.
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
    const quando = tratar(id, conta, quem, token);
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

function tratar(id, conta, quem, token) {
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
  return quando;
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
function presenca(token, conta, extra) { enviar(token, '/contas/' + conta.replace(/[^\w.@+-]/g, '_') + '.json', json({ conta: conta, quem: props().getProperty('quem') || 'c', visto: Number(props().getProperty('visto')) || 0, ...extra })); }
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

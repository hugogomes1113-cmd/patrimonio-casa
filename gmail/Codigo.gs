// Procura faturas nesta conta Gmail, de hora a hora, e põe-nas (com o anexo) na pasta da app no Dropbox.
// Só lê emails: não os altera, não os apaga e não envia nada.
// Copiem este código a partir da app (Definições, Adicionar conta Gmail), que preenche a ligação.
const LIGACAO = '__CODIGO__';
const QUEM = '__QUEM__';
const DIAS_INICIAIS = 90;
const PESQUISA = '{fatura factura "fatura-recibo" recibo invoice receipt "débito direto" "valor a pagar"} -in:sent -in:drafts {has:attachment -category:promotions}';

function instalar() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('procurar').timeBased().everyHours(1).create();
  procurar();
}

function procurar() {
  const tranca = LockService.getUserLock();
  if (!tranca.tryLock(1000)) return;
  try {
    const inicio = Date.now(), props = PropertiesService.getUserProperties(), token = tokenDropbox();
    const conta = Gmail.Users.getProfile('me').emailAddress;
    let desde = Number(props.getProperty('desde')) || Math.floor(inicio / 1000) - DIAS_INICIAIS * 86400;
    let vistos = JSON.parse(props.getProperty('vistos') || '[]');
    const ids = [];
    let pagina;
    do {
      // uma hora de sobreposição, para não perder emails que chegam fora de ordem
      const r = Gmail.Users.Messages.list('me', { q: PESQUISA + ' after:' + (desde - 3600), maxResults: 100, pageToken: pagina });
      (r.messages || []).forEach(m => ids.push(m.id));
      pagina = r.nextPageToken;
    } while (pagina);
    let novas = 0;
    // do mais antigo para o mais recente: se o tempo acabar, a próxima hora continua daqui
    for (const id of ids.reverse()) {
      if (vistos.indexOf(id) >= 0) continue;
      if (Date.now() - inicio > 240000) break;
      const quando = tratar(id, conta, token);
      desde = Math.max(desde, Math.floor(quando / 1000));
      vistos = vistos.concat(id).slice(-300);
      props.setProperties({ desde: String(desde), vistos: JSON.stringify(vistos) });
      novas++;
    }
    enviar(token, '/contas/' + conta.replace(/[^\w.@+-]/g, '_') + '.json', Utilities.newBlob(JSON.stringify({ conta: conta, quem: QUEM, visto: Date.now() })).getBytes());
    console.log(conta + ': ' + novas + ' emails enviados para a app.');
  } finally {
    tranca.releaseLock();
  }
}

function tratar(id, conta, token) {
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
  const registo = { id: id, conta: conta, quem: QUEM, de: cab('from'), assunto: cab('subject').slice(0, 200), data: Utilities.formatDate(new Date(quando), 'Europe/Lisbon', 'yyyy-MM-dd'), texto: (simples.trim().length > 80 || !corpo.trim() ? simples : corpo).slice(0, 12000), anexos: anexos };
  // o registo vai no fim: a app só olha para a fatura quando os anexos já lá estão
  enviar(token, '/entrada/' + id + '.json', Utilities.newBlob(JSON.stringify(registo)).getBytes());
  return quando;
}

function bytes(d) { return typeof d === 'string' ? Utilities.base64DecodeWebSafe(d) : d; }
function texto(d) { return Utilities.newBlob(bytes(d)).getDataAsString('UTF-8'); }

function tokenDropbox() {
  const l = JSON.parse(Utilities.newBlob(Utilities.base64Decode(LIGACAO)).getDataAsString());
  const r = UrlFetchApp.fetch('https://api.dropboxapi.com/oauth2/token', { method: 'post', payload: { grant_type: 'refresh_token', refresh_token: l.r, client_id: l.k } });
  return JSON.parse(r.getContentText()).access_token;
}

function enviar(token, caminho, conteudo) {
  UrlFetchApp.fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'post', contentType: 'application/octet-stream', payload: conteudo,
    headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': JSON.stringify({ path: caminho, mode: 'overwrite', mute: true }) }
  });
}

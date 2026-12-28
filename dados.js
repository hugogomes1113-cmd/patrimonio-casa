// Dados: guardados neste dispositivo e sincronizados com /dados.json na pasta da app no Dropbox.
// Cada registo tem id, t (d=despesa, f=fatura, i=conta ou bem, r=regra, c=definições) e m (hora da alteração).
// Quando dois dispositivos mudam coisas ao mesmo tempo, junta-se registo a registo: ganha a alteração mais recente.
const Dados = (() => {
  const K = 'pc-dados', KL = 'pc-ligacao', KV = 'pc-verificador';
  const le = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
  const esc = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } };
  let reg = le(K, {}), lig = le(KL, null), demo = false, tok = null, estado = 'local', erro = '', ultima = 0, tentativas = 0, aSinc = null, outra = false, tm, ouvir = () => {};
  const muda = (e, m = '') => { estado = e; erro = m; ouvir(false) };

  const todos = t => Object.values(reg).filter(r => r.t === t && !r.x);
  const obter = id => reg[id] && !reg[id].x ? reg[id] : null;
  const guarda = (...rs) => {
    for (const r of rs) { const id = r.id || crypto.randomUUID(); reg[id] = { ...r, id, m: Math.max(Date.now(), (reg[id]?.m || 0) + 1) } }
    const ok = demo || esc(K, reg); ouvir(true); agenda();
    if (!ok) throw Error('Este dispositivo não tem espaço para guardar.');
  };
  const apaga = id => reg[id] && guarda({ id, t: reg[id].t, x: 1 });
  const agenda = () => { if (demo || !lig) return; clearTimeout(tm); tm = setTimeout(sincroniza, 1500) };

  // --- Dropbox ---
  const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const morada = () => location.origin + location.pathname.replace(/index\.html$/, '');
  // falha de rede é só quando o pedido não chega a sair; o resto é erro e mostra-se como tal
  const vai = (u, o) => fetch(u, o).catch(e => { throw Object.assign(Error('Sem resposta do Dropbox'), { rede: true }) });
  const pedeToken = async p => {
    const r = await vai('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams(p) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(Error(j.error_description || j.error || 'token'), { auth: r.status < 500 });
    return j;
  };
  const liga = async chave => {
    const v = b64u(crypto.getRandomValues(new Uint8Array(48))), st = b64u(crypto.getRandomValues(new Uint8Array(12)));
    esc(KV, { v, st, k: chave });
    const d = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
    location.href = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({ client_id: chave, response_type: 'code', token_access_type: 'offline', code_challenge: d, code_challenge_method: 'S256', state: st, redirect_uri: morada() });
  };
  const regresso = async () => {
    const q = new URLSearchParams(location.search); if (!q.has('code') && !q.has('error')) return false;
    const g = le(KV, null); history.replaceState(null, '', location.pathname + location.hash); esc(KV, null);
    if (!q.has('code')) throw Error('A ligação ao Dropbox foi cancelada.');
    if (!g || g.st !== q.get('state')) throw Error('A ligação ao Dropbox não foi concluída. Tentem outra vez.');
    const j = await pedeToken({ code: q.get('code'), grant_type: 'authorization_code', client_id: g.k, code_verifier: g.v, redirect_uri: morada() });
    lig = { k: g.k, r: j.refresh_token }; esc(KL, lig); tok = { a: j.access_token, ate: Date.now() + (j.expires_in - 120) * 1000 };
    return true;
  };
  const codigo = () => lig && btoa(JSON.stringify(lig));
  const usaCodigo = async c => {
    let l; try { l = JSON.parse(atob(c.replace(/\s/g, ''))) } catch {}
    if (!l?.k || !l?.r) throw Error('O código não está completo. Copiem-no outra vez no outro dispositivo.');
    const j = await pedeToken({ grant_type: 'refresh_token', refresh_token: l.r, client_id: l.k });
    lig = { k: l.k, r: l.r }; esc(KL, lig); tok = { a: j.access_token, ate: Date.now() + (j.expires_in - 120) * 1000 };
  };
  const desliga = () => { lig = tok = null; esc(KL, null); clearTimeout(tm); muda('local') };
  const token = async () => {
    if (tok && tok.ate > Date.now()) return tok.a;
    const j = await pedeToken({ grant_type: 'refresh_token', refresh_token: lig.r, client_id: lig.k });
    tok = { a: j.access_token, ate: Date.now() + (j.expires_in - 120) * 1000 }; return tok.a;
  };
  const ascii = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const falha = async r => { const t = await r.text(); let j = {}; try { j = JSON.parse(t) } catch {} if (r.status === 401) tok = null; return Object.assign(Error(j.error_summary || t || r.status), { s: r.status, tag: j.error_summary || '', perm: /missing_scope|required scope/.test(t), auth: r.status === 401 }) };
  const api = async (c, a) => { const r = await vai('https://api.dropboxapi.com/2/' + c, { method: 'POST', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body: JSON.stringify(a) }); if (!r.ok) throw await falha(r); return r.json() };
  const baixa = async path => { const r = await vai('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { Authorization: 'Bearer ' + await token(), 'Dropbox-API-Arg': ascii({ path }) } }); if (!r.ok) throw await falha(r); return { buf: await r.arrayBuffer(), rev: JSON.parse(r.headers.get('dropbox-api-result') || '{}').rev } };
  const envia = async (path, corpo, mode = 'add', autorename = false) => { const r = await vai('https://content.dropboxapi.com/2/files/upload', { method: 'POST', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': ascii({ path, mode, autorename, mute: true }) }, body: corpo }); if (!r.ok) throw await falha(r); return r.json() };
  const lista = async path => { let r; try { r = await api('files/list_folder', { path, limit: 1000 }) } catch (e) { if (/not_found/.test(e.tag)) return []; throw e } const l = r.entries; while (r.has_more) { r = await api('files/list_folder/continue', { cursor: r.cursor }); l.push(...r.entries) } return l };

  const junta = (a, b) => { const o = { ...a }; for (const id in b) if (!o[id] || b[id].m > o[id].m) o[id] = b[id]; return o };
  const troca = async () => {
    for (let n = 0; n < 5; n++) {
      let rem = {}, rev = null;
      try { const f = await baixa('/dados.json'); rev = f.rev; rem = JSON.parse(new TextDecoder().decode(f.buf)).registos; if (!rem || typeof rem !== 'object') throw Error('O ficheiro dados.json do Dropbox está danificado. Recuperem uma versão anterior no Dropbox.') }
      catch (e) { if (!/not_found/.test(e.tag || '')) throw e instanceof SyntaxError ? Error('O ficheiro dados.json do Dropbox está danificado. Recuperem uma versão anterior no Dropbox.') : e }
      if (Object.keys(rem).some(id => !reg[id] || rem[id].m > reg[id].m)) { reg = junta(reg, rem); esc(K, reg); ouvir(true) }
      if (rev && Object.keys(reg).every(id => rem[id] && rem[id].m === reg[id].m)) return;
      try { await envia('/dados.json', JSON.stringify({ versao: 1, registos: reg }), rev ? { '.tag': 'update', update: rev } : 'add'); return }
      catch (e) { if (!/conflict/.test(e.tag || '')) throw e }
    }
    throw Error('Outro dispositivo está a gravar. Tentamos de novo daqui a pouco.');
  };
  let depois = async () => {};
  const sincroniza = () => {
    if (demo || !lig) return Promise.resolve();
    if (aSinc) { outra = true; return aSinc }
    muda('sinc');
    return aSinc = (async () => {
      try { await troca(); if (await depois()) await troca(); ultima = Date.now(); tentativas = 0; muda('ok') }
      catch (e) { console.error(e); muda(e.perm ? 'perm' : e.auth ? 'auth' : e.rede || !navigator.onLine ? 'rede' : 'erro', e.message); if (e.rede && tentativas++ < 5) setTimeout(sincroniza, 4000 * tentativas) }
      finally { aSinc = null; if (outra) { outra = false; agenda() } }
    })();
  };
  return { todos, obter, guarda, apaga, liga, regresso, codigo, usaCodigo, desliga, sincroniza, api, baixa, envia, lista, morada, junta,
    get chave() { return lig?.k || '' }, get ligado() { return !!lig }, get estado() { return estado }, get ultima() { return ultima }, get erro() { return erro }, get demo() { return demo }, get vazio() { return !Object.keys(reg).length },
    aoMudar(f) { ouvir = f }, aoSincronizar(f) { depois = f }, exemplo(l) { demo = true; reg = Object.fromEntries(l.map((r, i) => [r.id || 'e' + i, { ...r, id: r.id || 'e' + i, m: i }])) } };
})();

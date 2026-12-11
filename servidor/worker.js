// PDV Sôffi — servidor (Cloudflare Workers, plano gratuito)
// 1) Ponte travada com o Bling: só o que o caixa da loja precisa.
// 2) Dados compartilhados dos caixas (vales, caixas, retaguarda) no banco D1.
// Segredos (Configurações do Worker): BLING_ID e BLING_SECRET. Banco D1 ligado com o nome DB.
// A chave do PDV não fica aqui: só a "impressão digital" (SHA-256) dela.
const ORIGIN = "https://denismarquespc-del.github.io";
const KEY_SHA = "95008695775c0e6ff53bc0d14953e3001bb15c4bda70eca52e443fdf9de9948c";
const API = "https://api.bling.com.br/Api/v3/";
const OAUTH = "https://www.bling.com.br/Api/v3/oauth/";
const READ = /^(produtos\?|produtos\/\d+$|estoques\/saldos\?|pedidos\/vendas\?|pedidos\/vendas\/\d+$|vendedores\?|formas-pagamentos\?)/;
const WRITE = /^(post produtos|patch produtos\/\d+|post pedidos\/vendas|post pedidos\/vendas\/\d+\/lancar-estoque\/14888864311|post pedidos\/vendas\/\d+\/estornar-estoque|patch pedidos\/vendas\/\d+\/situacoes\/\d+)$/;
const MOVE = /^\{"produto":\{"id":\d+\},"deposito":\{"id":(14888864311|14888865345|14889291672)\},"operacao":"[ES]","quantidade":[1-9]\d{0,2},"observacoes":"PDV[^"\\]{0,200}"\}$/;
const DOCKEY = /^(meta|vales|site|cx-[A-Za-z0-9_-]{1,60}|rem-[A-Za-z0-9_-]{1,60}|prod-[A-Za-z0-9_-]{1,60}|mv-[A-Za-z0-9_-]{1,60}|hist-\d{4}-\d{2}-[A-Za-z0-9]{1,40})$/;

let ready = false;
async function init(env){
  if(ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS d2 (k TEXT PRIMARY KEY, su INTEGER NOT NULL, du INTEGER NOT NULL, dev TEXT, v TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT, m TEXT, e TEXT, s INTEGER, r TEXT, c TEXT)"),
    // índice pela hora do servidor: cada consulta lê só o que mudou, mesmo com anos de histórico (limite do plano gratuito)
    env.DB.prepare("CREATE INDEX IF NOT EXISTS d2_su ON d2 (su)")
  ]);
  ready = true;
}
const kvGet = async (env, k) => { const r = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first(); return r ? JSON.parse(r.v) : null; };
const kvPut = (env, k, o) => env.DB.prepare("INSERT INTO kv (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, JSON.stringify(o)).run();
async function sha(t){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
const cors = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" };
const out = (status, resposta) => new Response(JSON.stringify({ status, resposta: resposta === undefined ? null : resposta }), { headers: { "Content-Type": "application/json; charset=utf-8", ...cors } });
const page = (t, s) => new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><body style='font:600 20px/1.5 system-ui;padding:48px 24px;text-align:center'>" + t, { status: s || 200, headers: { "Content-Type": "text/html; charset=utf-8" } });

// ---------- Bling: chave de acesso (renova sozinha) ----------
async function tokenCall(env, body){
  const r = await fetch(OAUTH + "token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "1.0", "Authorization": "Basic " + btoa(env.BLING_ID + ":" + env.BLING_SECRET) }, body });
  const j = await r.json().catch(() => null);
  if(!r.ok || !j || !j.access_token) return null;
  const tok = { a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 21600) * 1000 };
  await kvPut(env, "tok", tok);
  return tok;
}
async function token(env, force){
  let tok = await kvGet(env, "tok");
  if(!tok) return null;
  if(!force && tok.exp - Date.now() > 600000) return tok.a;
  const novo = await tokenCall(env, "grant_type=refresh_token&refresh_token=" + encodeURIComponent(tok.r));
  if(novo) return novo.a;
  const again = await kvGet(env, "tok");                       // outra chamada pode ter renovado ao mesmo tempo
  return again && again.a !== tok.a ? again.a : (tok.exp > Date.now() && !force ? tok.a : null);
}
async function bling(env, method, path, body){
  for(let i = 0; i < 2; i++){
    const t = await token(env, i === 1);
    if(!t) return { status: 599, text: JSON.stringify({ error: { description: "O servidor não está ligado ao Bling" } }) };
    const init = { method: method.toUpperCase(), headers: { "Accept": "application/json", "Authorization": "Bearer " + t } };
    if(method !== "get"){ init.headers["Content-Type"] = "application/json"; init.body = body || "{}"; }
    let r; try{ r = await fetch(API + path, init); }catch(e){ return { status: 599, text: JSON.stringify({ error: { description: "O servidor não conseguiu falar com o Bling" } }) }; }
    if(r.status === 401 && i === 0) continue;
    return { status: r.status, text: await r.text() };
  }
}
const parse = t => { if(!t || !t.trim()) return null; try{ return JSON.parse(t); }catch(e){ return { raw: t.slice(0, 500) }; } };
const logIt = (env, m, e, s, r, c) => env.DB.prepare("INSERT INTO log (t,m,e,s,r,c) VALUES (?,?,?,?,?,?)").bind(new Date().toISOString(), m, e.slice(0, 300), s, (r || "").slice(0, 1500), (c || "").slice(0, 1500)).run().catch(() => {});

async function api(env, ctx, m, e, c){
  // ---- dados compartilhados dos caixas ----
  // "su" é a hora do servidor (os relógios dos computadores podem estar diferentes); "du" é a data que o próprio documento traz.
  if(m === "docs"){
    // "cut": caixas mais antigos que isso não vêm inteiros (o aparelho usa os resumos por mês). Resumos (hist-) só saem por "pre".
    const [a, dev, c2] = e.split("|"), since = Number(a) || 0, cutCx = Number(c2) || 0, N = 6;
    const rs = await env.DB.prepare("SELECT k,su,v FROM d2 WHERE su>? AND (dev IS NULL OR dev!=?) AND k NOT LIKE 'hist-%' AND (k NOT LIKE 'cx-%' OR su>?) ORDER BY su LIMIT " + N).bind(since, dev || "", cutCx).all();
    const rows = rs.results || [];
    const body = '{"status":200,"resposta":{"now":' + Date.now() + ',"more":' + (rows.length >= N) + ',"docs":[' + rows.map(x => '{"k":' + JSON.stringify(x.k) + ',"u":' + x.su + ',"v":' + x.v + '}').join(",") + ']}}';
    return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", ...cors } });
  }
  if(m === "put"){
    if(!DOCKEY.test(e) || !c || c.length > 900000) return out(400, { error: { description: "documento recusado" } });
    let o; try{ o = JSON.parse(c); }catch(x){ return out(400, { error: { description: "documento inválido" } }); }
    const du = Number(o && o.u) || 0; if(!du) return out(400, { error: { description: "documento sem data" } });
    const cur = await env.DB.prepare("SELECT du,v FROM d2 WHERE k=?").bind(e).first();
    const mx = await env.DB.prepare("SELECT MAX(su) m FROM d2").first();
    const su = Math.max(Date.now(), ((mx && mx.m) || 0) + 1);
    let v = c, dev = typeof o.dev === "string" ? o.dev.slice(0, 40) : null;
    if(e === "vales"){
      // vales: o servidor junta as listas pelo código; vale a alteração de número mais alto (r). "w" = data da última limpeza de testes.
      const old = cur ? JSON.parse(cur.v) : { list: [] }, wi = Number(o.w) || 0, wo = Number(old.w) || 0;
      let list;
      if(wi > wo) list = o.list || [];
      else if(wi < wo) list = old.list || [];
      else {
        const map = {}; (old.list || []).forEach(x => { map[x.code] = x; });
        (o.list || []).forEach(x => { const y = map[x.code]; if(!y || (x.r || 0) > (y.r || 0) || ((x.r || 0) === (y.r || 0) && (x.canceled || x.saldo < y.saldo))) map[x.code] = x; });
        list = Object.values(map);
      }
      v = JSON.stringify({ list, w: Math.max(wi, wo), u: du }); dev = null;
    } else if(cur && cur.du > du) return out(200, { velho: true, du: cur.du });
    await env.DB.prepare("INSERT INTO d2 (k,su,du,dev,v) VALUES (?,?,?,?,?) ON CONFLICT(k) DO UPDATE SET su=excluded.su, du=excluded.du, dev=excluded.dev, v=excluded.v").bind(e, su, du, dev, v).run();
    return out(200, { su });
  }
  if(m === "pre"){   // resumos de um mês: hist-AAAA-MM-
    if(!/^hist-\d{4}-\d{2}-$/.test(e)) return null;
    const rs = await env.DB.prepare("SELECT k,su,v FROM d2 WHERE k LIKE ?").bind(e + "%").all();
    const body = '{"status":200,"resposta":{"docs":[' + (rs.results || []).map(x => '{"k":' + JSON.stringify(x.k) + ',"u":' + x.su + ',"v":' + x.v + '}').join(",") + ']}}';
    return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", ...cors } });
  }
  if(m === "one"){   // um caixa antigo inteiro, para abrir o relatório dele
    if(!/^cx-[A-Za-z0-9_-]{1,60}$/.test(e)) return null;
    const x = await env.DB.prepare("SELECT k,su,v FROM d2 WHERE k=?").bind(e).first();
    if(!x) return out(404, null);
    return new Response('{"status":200,"resposta":{"k":' + JSON.stringify(x.k) + ',"u":' + x.su + ',"v":' + x.v + '}}', { headers: { "Content-Type": "application/json; charset=utf-8", ...cors } });
  }
  if(m === "del"){
    if(!/^cx-[A-Za-z0-9_-]{1,60}$/.test(e)) return out(400, { error: { description: "recusado" } });
    await env.DB.prepare("DELETE FROM d2 WHERE k=?").bind(e).run();
    return out(200, {});
  }
  if(m === "log"){
    const rs = await env.DB.prepare("SELECT * FROM log ORDER BY id DESC LIMIT 100").all();
    return out(200, rs.results || []);
  }
  // ---- Bling ----
  if(m === "item"){
    if(!/^\d{5,20}$/.test(e)) return null;
    const [p, s] = await Promise.all([bling(env, "get", "produtos?criterio=5&idsProdutos[]=" + e), bling(env, "get", "estoques/saldos?idsProdutos[]=" + e)]);
    return out(p.status, { p: parse(p.text), ss: s.status, s: parse(s.text) });
  }
  if(m === "ligar"){   // religar ao Bling (por exemplo depois de dar uma permissão nova): devolve o endereço de autorização, sem chave no endereço
    const st = crypto.randomUUID().replace(/-/g, "");
    await kvPut(env, "state", { st, t: Date.now() });
    return out(200, { url: OAUTH + "authorize?response_type=code&client_id=" + encodeURIComponent(env.BLING_ID) + "&state=" + st });
  }
  if(m === "mv"){   // movimento de estoque com chave: se chegar duas vezes (internet caiu, energia caiu), o Bling recebe uma vez só
    if(!/^[A-Za-z0-9|#_-]{5,140}$/.test(e) || !MOVE.test(c || "")) return null;
    const key = "mv:" + e, cur = await kvGet(env, key);
    if(cur && cur.st === "ok") return out(200, { ja: true });
    if(cur && cur.st === "go"){
      if(Date.now() - cur.t < 60000) return out(409, { error: { description: "Ainda lançando, tenta de novo já já" } });
      return out(409, { duvida: true, error: { description: "O servidor caiu no meio deste lançamento" } });
    }
    const tk = crypto.randomUUID();
    await kvPut(env, key, { st: "go", t: Date.now(), tk });
    const mine = await kvGet(env, key);
    if(!mine || mine.tk !== tk) return out(409, { error: { description: "Ainda lançando, tenta de novo já já" } });   // dois pedidos iguais ao mesmo tempo: só um passa
    // continua mesmo se o aparelho desligar no meio: o resultado fica anotado
    const job = (async () => { const x = await bling(env, "post", "estoques", c); await kvPut(env, key, x.status < 400 ? { st: "ok", t: Date.now() } : { st: "no", t: Date.now(), s: x.status }); return x; })();
    ctx.waitUntil(job.catch(() => {}));
    const r = await job;
    ctx.waitUntil(logIt(env, m, e, r.status, r.text, c));
    return out(r.status, parse(r.text));
  }
  if(m === "cat"){   // catálogo: uma página de 100 produtos do Bling, só o necessário (código, nome, preço, situação, formato, id)
    const pg = parseInt(e, 10); if(!(pg >= 1 && pg <= 2000)) return null;
    const r = await bling(env, "get", "produtos?pagina=" + pg + "&limite=100&criterio=1");
    if(r.status !== 200) return out(r.status, parse(r.text));
    const L = (parse(r.text) || {}).data || [];
    return out(200, { d: L.map(x => [String(x.codigo || ""), String(x.nome || ""), +x.preco || 0, x.situacao || "", x.formato || "", x.id || 0]) });
  }
  if(m === "get"){
    if(!READ.test(e)) return null;
    const r = await bling(env, "get", e);
    if(r.status >= 400) ctx.waitUntil(logIt(env, m, e, r.status, r.text, ""));
    return out(r.status, parse(r.text));
  }
  const sig = m + " " + e;
  const move = sig === "post estoques" && MOVE.test(c || "");
  if(!WRITE.test(sig) && !move) return null;
  const r = await bling(env, m, e, c);
  if(r.status >= 400 || move) ctx.waitUntil(logIt(env, m, e, r.status, r.text, c));
  return out(r.status, parse(r.text));
}

export default {
  async fetch(req, env, ctx){
    const url = new URL(req.url);
    if(req.method === "OPTIONS") return new Response(null, { headers: cors });
    try{
      await init(env);
      // ---- ligar ao Bling (uma vez) ----
      if(req.method === "GET" && url.pathname === "/ligar"){
        const tem = await kvGet(env, "tok");
        if(tem && (await sha(url.searchParams.get("k") || "")) !== KEY_SHA) return page("Este servidor já está ligado ao Bling.");
        const st = crypto.randomUUID().replace(/-/g, "");
        await kvPut(env, "state", { st, t: Date.now() });
        return Response.redirect(OAUTH + "authorize?response_type=code&client_id=" + encodeURIComponent(env.BLING_ID) + "&state=" + st, 302);
      }
      if(req.method === "GET" && url.pathname === "/retorno"){
        const st = await kvGet(env, "state"), code = url.searchParams.get("code");
        if(!st || !code || st.st !== url.searchParams.get("state") || Date.now() - st.t > 900000) return page("Pedido de ligação inválido ou vencido. Abra /ligar de novo.", 400);
        await kvPut(env, "state", {});
        const tok = await tokenCall(env, "grant_type=authorization_code&code=" + encodeURIComponent(code));
        return tok ? page("Pronto: servidor do PDV ligado ao Bling. Pode fechar esta aba.") : page("O Bling não aceitou a ligação. Confira o Client ID e o Client Secret.", 400);
      }
      if(req.method === "GET") return page("PDV Sôffi — servidor no ar.");
      if(req.method !== "POST") return new Response("Accepted");
      const f = new URLSearchParams(await req.text());
      if((await sha(f.get("k") || "")) !== KEY_SHA) return new Response("Accepted", { headers: cors });
      const r = await api(env, ctx, (f.get("m") || "").toLowerCase(), f.get("e") || "", f.get("c") || "");
      return r || new Response("Accepted", { headers: cors });
    }catch(err){
      return out(599, { error: { description: "Erro no servidor do PDV: " + String(err && err.message || err).slice(0, 200) } });
    }
  }
};

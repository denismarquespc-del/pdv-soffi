  var LOGO = document.querySelector(".brand img").src;
  // Padrões de teste. Os logins e as vendedoras de verdade ficam no banco (pdv/cfg) e quem muda é o Claude, a pedido do Denis.
  var DEF_SELLERS = ["Shirley", "Ana Júlia", "Talita", "Geovana Regina", "Isabella", "Milena", "Emili", "Geovana Aguiar", "Rebeca", "Dayanne", "Juliana", "Manuela", "Nayara"];
  var DEF_USERS = [];   // preenchido na montagem (src/build.py), sem senha em texto
  /* ---------- Bling ---------- */
  var LOJA = 14888864311, CANAL = 205959504, CONSUMIDOR = 17976017943, CATEG = 14726238448, SIT_OK = 9, SIT_CANC = 12;
  var VEND = {"Shirley":15596864536,"Kamilla":15596864537,"Ana Júlia":15596864538,"Talita":15596864539,"Rebeca":15596864540,"Geovana Regina":15596864541,"Isabella":15596864543,"Dayanne":15596864544,"Milena":15596864546,"Emili":15596918803,"Geovana Aguiar":15596923650,"Juliana":15597005402,"Manuela":15597005403,"Nayara":15597005404};
  var FORMA = {pix:9422011, debito:9380204, credito:9380205, dinheiro:9369882, link:9380135, vale:11806555};
  var PONTE_ENC = null;   // preenchido na montagem: endereço e chave da ponte, cifrados com o código de ativação
  var BL = {busy:false, day:null, pid:{}};
  var SERVER = "https://pdv-soffi.denismarquespc.workers.dev/";   // servidor do PDV (Cloudflare, gratuito)
  var VERSION = "dev";   // preenchido na montagem
  var LSFAIL = false, DUP = false;
  var CAN_PRINT = false; try{ CAN_PRINT = window.self===window.top; }catch(e){}
  // Senha: o site publicado guarda só um embaralhado (h). É provisório: a conferência de verdade vai para o servidor.
  function hp(s){ s="soffi-pdv|"+s; var h1=0xdeadbeef, h2=0x41c6ce57; for(var i=0,ch;i<s.length;i++){ ch=s.charCodeAt(i); h1=Math.imul(h1^ch,2654435761); h2=Math.imul(h2^ch,1597334677); }
    h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909); h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
    return (4294967296*(2097151&h2)+(h1>>>0)).toString(36); }
  function okPw(u, pw){ return !!u && (u.h ? hp(String(pw))===u.h : String(u.senha)===String(pw)); }
  function isBack(u){ return !!u && (u.papel==="denis" || u.papel==="gerente"); }
  var WHATS_SELLER = "Geovana Aguiar";
  var REASONS = ["Tamanho","Modelo ou cor"];
  var METHODS = [{id:"pix",nome:"Pix"},{id:"debito",nome:"Débito"},{id:"credito",nome:"Crédito"},{id:"dinheiro",nome:"Dinheiro"},{id:"link",nome:"Link"}];
  var MNAME = {pix:"Pix",debito:"Débito",credito:"Crédito",dinheiro:"Dinheiro",link:"Link de pagamento",vale:"Vale-presente"};
  var CONF = [{id:"dinheiro",nome:"Dinheiro na gaveta"},{id:"pix",nome:"Pix"},{id:"debito",nome:"Débito"},{id:"credito",nome:"Crédito"},{id:"link",nome:"Link de pagamento"}];
  var DISC_MAX = 0.30, DAY = 86400000;

  function p2(n){ return String(n).padStart(2,"0"); }
  function fd(ms){ var d=new Date(ms); return p2(d.getDate())+"/"+p2(d.getMonth()+1)+"/"+d.getFullYear(); }
  function ft(ms){ var d=new Date(ms); return p2(d.getHours())+":"+p2(d.getMinutes()); }
  function fdt(ms){ return fd(ms)+" "+ft(ms); }
  function plus3m(ms){ var d=new Date(ms); d.setMonth(d.getMonth()+3); return d.getTime(); }
  function $(id){ return document.getElementById(id); }
  function brl(n){ return n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}); }
  function num(n){ return n.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function r2(n){ return Math.round(n*100)/100; }
  function esc(s){ return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
  function money(t){ var v=parseFloat(String(t).replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",",".")); return isFinite(v)&&v>=0 ? r2(v) : null; }
  function sum(list, f){ return r2(list.reduce(function(a,x){ return a+f(x); },0)); }
  function clone(o){ return JSON.parse(JSON.stringify(o)); }
  function plural(n, one, many){ return n+" "+(n===1?one:many); }
  var SKU_IX=null, SKU_N=-1;   // índice por código: a busca não fica lenta quando o histórico cresce
  function bySku(sku){ if(SKU_N!==CATALOG.length){ SKU_IX={}; CATALOG.forEach(function(p){ if(!SKU_IX[p.sku]) SKU_IX[p.sku]=p; }); SKU_N=CATALOG.length; } return SKU_IX[sku]; }
  function line(it){
    var l={sku:it.p.sku, label:it.p.label, price:it.p.preco, qty:it.qty};
    if(it.rel){ var have=it.chk && it.chk.st==="ok" ? Math.max(it.chk.loja,0) : 0, ns=Math.min(it.qty, it.qty-have); if(ns>0){ l.ns=ns; l.nsBy=it.rel.by; } }
    return l;
  }

  /* ---------- dados: ficam no aparelho e, quando a nuvem responde, também no banco do artefato ---------- */
  var LSP = "soffi-pdv2:";
  var DB = {cfg:null, meta:{wipedAt:0}, vales:{list:[]}, site:null, cx:{}, rem:{}, prod:{}, hist:{}};
  var remote = null;
  function lsGet(k){ try{ var v=localStorage.getItem(LSP+k); return v ? JSON.parse(v) : null; }catch(e){ return null; } }
  function lsSet(k,o){
    var s=JSON.stringify(o);
    try{ localStorage.setItem(LSP+k, s); }
    catch(e){ try{ if(lsFree()){ localStorage.setItem(LSP+k, s); return; } }catch(e2){} LSFAIL=true; }
  }
  // Memória do computador cheia: tira os caixas fechados mais antigos que a nuvem já confirmou (continuam guardados no servidor).
  function lsFree(){
    if(typeof HW!=="object" || !HW || !DEV) return false;
    var L=allCx().filter(function(c){ return c.dev===DEV && c.status==="fechado" && c.closed && c.sv===c.u && localStorage.getItem(LSP+"cx-"+c.id)!==null; }).sort(function(x,y){ return x.closed.at-y.closed.at; });
    if(L.length<3) return false;
    L.slice(0, Math.ceil(L.length/2)).forEach(function(c){ c.sales.forEach(function(s){ if(s.n>(HW.sale||0)) HW.sale=s.n; }); if(c.n>(HW.cx||0)) HW.cx=c.n; localStorage.removeItem(LSP+"cx-"+c.id); });
    try{ localStorage.setItem(LSP+"hw", JSON.stringify(HW)); }catch(e){}
    return true;
  }
  function lsSize(){ var n=0; try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); n+=k.length+(localStorage.getItem(k)||"").length; } }catch(e){} return n; }
  function lsDel(k){ try{ localStorage.removeItem(LSP+k); }catch(e){} }
  function lsKeys(){ var out=[]; try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k && k.indexOf(LSP)===0) out.push(k.slice(LSP.length)); } }catch(e){} return out; }
  function isDocKey(k){ return k==="cfg" || k==="meta" || k==="vales" || k==="site" || k.indexOf("rem-")===0 || k.indexOf("prod-")===0 || k.indexOf("hist-")===0 || k.indexOf("cx-")===0; }
  function getDoc(k){ return k==="cfg" ? DB.cfg : k==="meta" ? DB.meta : k==="vales" ? DB.vales : k==="site" ? DB.site : k.indexOf("rem-")===0 ? DB.rem[k.slice(4)] : k.indexOf("prod-")===0 ? DB.prod[k.slice(5)] : k.indexOf("hist-")===0 ? DB.hist[k.slice(5)] : DB.cx[k.slice(3)]; }
  function putDoc(k,o){
    if(k==="cfg") DB.cfg=o; else if(k==="meta") DB.meta=o; else if(k==="site") DB.site=o;
    else if(k==="vales"){ if(!o.list) o.list=[]; DB.vales=o; }
    else if(k.indexOf("rem-")===0){ if(!o.items) o.items=[]; DB.rem[k.slice(4)]=o; }
    else if(k.indexOf("prod-")===0){ if(!o.sizes) o.sizes=[]; DB.prod[k.slice(5)]=o; cadSync(); }
    else if(k.indexOf("hist-")===0){ if(!o.cx) o.cx={}; DB.hist[k.slice(5)]=o; }
    else if(k.indexOf("cx-")===0){ if(!o.sales) o.sales=[]; if(!o.moves) o.moves=[]; if(!o.tries) o.tries=[]; if(!o.counted) o.counted={}; DB.cx[k.slice(3)]=o; }
  }
  function loadLocal(){ lsKeys().forEach(function(k){ if(!isDocKey(k)) return; var o=lsGet(k); if(o && typeof o==="object") putDoc(k,o); }); }
  function setSync(s){
    var el=$("sync"); if(!el) return;
    el.textContent = s==="on" ? "Dados salvos na nuvem." : "Dados salvos só neste aparelho.";
  }
  var DEV = null, SY = {since:0, q:{}, fl:false, busy:false, at:0, rec:{}, recP:{}};
  function devInit(){
    DEV=lsGet("dev"); if(!DEV){ DEV="d"+Date.now().toString(36)+Math.floor(Math.random()*46656).toString(36); lsSet("dev", DEV); }
    Object.keys(DB.cx).forEach(function(id){ var c=DB.cx[id]; if(!c.dev){ c.dev=DEV; lsSet("cx-"+id, c); } });   // o que já estava neste computador é dele
  }
  function mine(c){ if(!DEV) devInit(); return !!c && c.dev===DEV; }
  function push(k){
    if(k==="cfg" || k==="site") return;
    if(k.indexOf("cx-")===0){ var o=getDoc(k); if(o && !mine(o)) return; }     // caixa de outro computador: só leitura
    SY.q[k]=1; clearTimeout(SY.t); SY.t=setTimeout(flush, k==="vales" ? 50 : 1500);
  }
  function own(k, o){ return k.indexOf("cx-")===0 ? mine(o) : (k.indexOf("hist-")===0 && !!DEV && k.slice(-DEV.length-1)==="-"+DEV); }
  // Queda de energia: o que este computador gravou por último pode não ter chegado ao disco, e o servidor pode ter mais.
  // Antes do primeiro envio de cada caixa meu, confere com o servidor e fica com o mais completo.
  function recOne(id){
    if(SY.recP[id]) return SY.recP[id];
    var u0=SY.rec[id]; if(u0===undefined) return Promise.resolve();
    return (SY.recP[id]=bcall("one", "cx-"+id).then(function(r){
      delete SY.rec[id]; delete SY.recP[id];
      var S=r.status===200 && r.resposta && r.resposta.v, L=DB.cx[id]; if(!S || !L || (S.u||0)<=u0) return;
      S.sv=S.u;
      if(S.dev!==DEV){ putDoc("cx-"+id, S); lsDel("cx-"+id); }             // a retaguarda fechou este caixa de outro aparelho
      else if(L.u===u0){ putDoc("cx-"+id, S); lsSet("cx-"+id, S); }        // nada novo aqui: fica com o do servidor
      else {                                                                 // já houve venda aqui antes de a internet voltar: junta os dois
        var have={}, mv={}; L.sales.forEach(function(s){ have[s.key]=1; }); L.moves.forEach(function(m){ mv[m.at]=1; });
        (S.sales||[]).forEach(function(s){ if(!have[s.key]) L.sales.push(s); }); L.sales.sort(function(x,y){ return y.ts-x.ts; });
        (S.moves||[]).forEach(function(m){ if(!mv[m.at]) L.moves.push(m); }); L.moves.sort(function(x,y){ return x.at-y.at; });
        save("cx-"+id);
      }
      refresh();
    }, function(e){ delete SY.recP[id]; throw e; }));
  }
  function flush(){
    if(SY.fl || !ponte()) return;
    var k=Object.keys(SY.q)[0]; if(!k) return;
    delete SY.q[k];
    if(!getDoc(k)){ flush(); return; }
    SY.fl=true;
    var id=k.indexOf("cx-")===0 ? k.slice(3) : null;
    (id && SY.rec[id]!==undefined ? recOne(id) : Promise.resolve()).then(function(){
      var o=getDoc(k); if(!o || (id && !mine(o))) return;
      var u0=o.u;
      return bcall("put", k, o).then(function(r){
        var R=r && r.resposta;
        if(!r || r.status!==200 || getDoc(k)!==o) return;
        if(R && R.velho){
          // o servidor tem uma data mais nova para este registro
          SY.vel=SY.vel||{}; SY.vel[k]=(SY.vel[k]||0)+1;
          if(!own(k, o) || SY.vel[k]>5) return;
          if(!id){ if(R.du){ o.u=Math.max(o.u, R.du)+1; lsSet(k, o); SY.q[k]=1; } return; }
          return bcall("one", k).then(function(x){
            var S=x.status===200 && x.resposta && x.resposta.v; if(!S || getDoc(k)!==o) return;
            if(S.dev!==DEV){ if((S.u||0)>o.u){ S.sv=S.u; putDoc(k, S); lsDel(k); refresh(); } return; }   // a retaguarda fechou de outro aparelho
            o.u=Math.max(o.u, S.u||0, R.du||0)+1; lsSet(k, o); SY.q[k]=1;                                          // relógio deste computador voltou no tempo: o meu é o certo
          });
        }
        if(o.u===u0){ o.sv=u0; if(k==="vales" || lsGet(k)) lsSet(k,o); }
      });
    }).then(function(){ SY.fl=false; setSync("on"); flush(); }, function(){ SY.q[k]=1; SY.fl=false; setTimeout(flush, 20000); });
  }
  // Vales: o servidor é quem junta as listas. Aqui só fica o que este computador mexeu e o servidor ainda não tem (r mais alto).
  function mergeVales(rem){
    var wl=DB.vales.w||0, wr=rem.w||0;
    if(wr>wl){ DB.vales={list:rem.list||[], w:wr, u:DB.vales.u}; lsSet("vales", DB.vales); return true; }
    if(wr<wl){ save("vales"); return false; }
    var map={}, pend=false, ch=false, old=JSON.stringify(DB.vales.list);
    (rem.list||[]).forEach(function(v){ map[v.code]=v; });
    DB.vales.list.forEach(function(v){ var x=map[v.code]; if(!x || (v.r||0)>(x.r||0)){ map[v.code]=v; pend=true; } });
    var list=Object.keys(map).map(function(c){ return map[c]; }).sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
    if(JSON.stringify(list)!==old){ DB.vales.list=list; lsSet("vales", DB.vales); ch=true; }
    if(pend) save("vales");
    return ch;
  }
  function pull(){
    if(!ponte() || SY.busy || DUP) return Promise.resolve();
    if(!DEV) devInit();
    SY.busy=true; SY.at=Date.now();
    return bcall("docs", SY.since+"|"+DEV+"|"+(Date.now()-CX_PULL)).then(function(r){
      SY.busy=false; var R=r.resposta; if(r.status!==200 || !R || !R.docs) return;
      var ch=false, wp=(DB.meta && DB.meta.wipedAt) || 0;
      R.docs.forEach(function(d){
        if(d.u>SY.since) SY.since=d.u;
        if(!isDocKey(d.k) || d.k==="cfg" || !d.v) return;
        if(wp && (d.v.u||0)<wp && /^(cx|rem|prod)-/.test(d.k)) return;   // teste apagado: não volta
        if(d.k==="vales"){ if(mergeVales(d.v)) ch=true; return; }
        var loc=getDoc(d.k);
        if(d.k.indexOf("cx-")===0){
          // só chegam caixas de outros computadores (ou um caixa meu que a retaguarda fechou de outro aparelho)
          if(!loc || (d.v.u||0)>(loc.u||0)){ var wasMine=loc && mine(loc); d.v.sv=d.v.u; putDoc(d.k, d.v); if(wasMine){ if(d.v.dev===DEV) lsSet(d.k, d.v); else lsDel(d.k); } ch=true; }
          return;
        }
        if(!loc || (d.v.u||0)>(loc.u||0)){ d.v.sv=d.v.u; putDoc(d.k, d.v); lsSet(d.k, d.v); ch=true; }   // veio do servidor: já está confirmado
      });
      applyWipe(); setSync("on");
      if(ch) refresh();
      if(R.more) return pull();
    }, function(){ SY.busy=false; });
  }
  function pullMaybe(){ if(Date.now()-SY.at>10000) pull(); }
  function save(k){ var o=getDoc(k); if(!o) return; o.u=Math.max(Date.now(), (o.u||0)+1); lsSet(k,o); push(k); }   // a data nunca anda para trás, mesmo se o relógio do computador mudar
  function saveNow(k){ save(k); clearTimeout(SY.t); flush(); }   // venda fechada: sobe para a nuvem na hora
  function applyWipe(){   // testes apagados: caixas, remessas, cadastros e resumos de antes somem de todos os aparelhos
    var w=(DB.meta && DB.meta.wipedAt) || 0; if(!w) return;
    Object.keys(DB.cx).forEach(function(id){ if((DB.cx[id].u||0)<w){ delete DB.cx[id]; lsDel("cx-"+id); } });
    Object.keys(DB.rem).forEach(function(id){ if((DB.rem[id].u||0)<w){ delete DB.rem[id]; lsDel("rem-"+id); } });
    var ch=false; Object.keys(DB.prod).forEach(function(id){ if((DB.prod[id].u||0)<w){ delete DB.prod[id]; lsDel("prod-"+id); ch=true; } });
    if(ch) cadSync();
    Object.keys(DB.hist).forEach(function(key){
      var H=DB.hist[key], n=0; if(H.dev==="bling" || key.slice(0,7)==="0000-00") return;
      Object.keys(H.cx).forEach(function(id){ var x=H.cx[id]; if(x.h && x.h.at<w){ delete H.cx[id]; n++; } });
      if(n) save("hist-"+key);
    });
    if(typeof HW==="object" && HW && HW.w!==w){ HW={sale:0, cx:0, rem:0, w:w}; lsSet("hw", HW); }
  }
  function connect(){
    if(!DEV) devInit();
    SY.since=Date.now()-35*86400000;
    Object.keys(DB.cx).forEach(function(id){ var c=DB.cx[id]; if(c.dev && c.dev!==DEV) lsDel("cx-"+id); });   // caixa de outro computador não mora aqui: vem do servidor
    if(!ponte()){ setSync("local"); return; }
    SY.rec={}; allCx().forEach(function(c){ if(mine(c) && (c.status==="aberto" || (c.closed && Date.now()-c.closed.at<3*DAY))) SY.rec[c.id]=c.u||0; });
    // só reenvia o que o servidor ainda não confirmou
    allCx().forEach(function(c){ if(mine(c) && c.sv!==c.u) SY.q["cx-"+c.id]=1; }); if(DB.vales.list.length) SY.q.vales=1;
    Object.keys(DB.rem).forEach(function(id){ if(DB.rem[id].sv!==DB.rem[id].u) SY.q["rem-"+id]=1; });
    Object.keys(DB.prod).forEach(function(id){ if(DB.prod[id].sv!==DB.prod[id].u) SY.q["prod-"+id]=1; });
    Object.keys(DB.hist).forEach(function(id){ if(DB.hist[id].sv!==DB.hist[id].u) SY.q["hist-"+id]=1; });
    histDocs(Date.now()-40*DAY, Date.now());
    setTimeout(archiveRun, 8000); setInterval(archiveRun, 6*3600000);
    setTimeout(function(){ catSyncBling(); siteLoad(); }, 5000); setInterval(function(){ catSyncBling(); siteLoad(); }, 120000);
    var rec=Promise.resolve();
    Object.keys(SY.rec).forEach(function(id){ rec=rec.then(function(){ return recOne(id); }).catch(function(){}); });
    rec.then(pull).then(function(){ flush(); });
    setInterval(pull, 30000);
  }

  /* ---------- quem, caixas, números ---------- */
  function users(){ return (DB.cfg && DB.cfg.users && DB.cfg.users.length) ? DB.cfg.users : DEF_USERS; }
  function sellers(){ return (DB.cfg && DB.cfg.sellers && DB.cfg.sellers.length) ? DB.cfg.sellers : DEF_SELLERS; }
  function allCx(){ return Object.keys(DB.cx).map(function(id){ return DB.cx[id]; }); }
  function curCx(){ var u=UI.user; if(!u) return null; return allCx().filter(function(c){ return c.status==="aberto" && c.user===u.id && mine(c); })[0] || null; }
  // A gaveta é uma só: quem abre recebe o que ficou no último fechamento, seja de quem for.
  // A loja tem duas gavetas: Caixa 1 e Caixa 2. Cada uma abre com o que ficou no seu último fechamento, seja de quem for.
  function gavOf(k){ return k.gav||1; }
  function cxName(k){ return "Caixa "+gavOf(k); }
  function gavNow(){ if(!UI.gav){ var g=+lsGet("gav"); UI.gav = g===2 ? 2 : 1; } return UI.gav; }
  function openBy(g){ return allCx().filter(function(c){ return c.status==="aberto" && gavOf(c)===g; })[0] || null; }
  function lastClosed(g){
    var l=allCx().filter(function(c){ return c.status==="fechado" && c.closed && gavOf(c)===g; }).sort(function(a,b){ return b.closed.at-a.closed.at; })[0] || null;
    if(l) return l;
    var h=histHeads().filter(function(x){ return x.gav===g; }).sort(function(a,b){ return b.at-a.at; })[0];
    return h ? {id:h.id, stub:true, userNome:h.userNome, gav:h.gav, closed:{at:h.at, leave:h.leave}} : null;
  }
  function liberaBy(pw){ return users().filter(function(u){ return (isBack(u) || u.libera) && okPw(u, pw); })[0] || null; }
  function managerBy(pw){ return users().filter(function(u){ return isBack(u) && okPw(u, pw); })[0] || null; }
  function nextSaleN(g){ var m=Math.max(1000, HW.sale||0); allCx().forEach(function(c){ c.sales.forEach(function(s){ if(s.n>m) m=s.n; }); }); var n=m+1; if((n%2===1) !== (g!==2)) n++; return n; }   // Caixa 1: ímpar · Caixa 2: par
  function nextCxN(){ var m=HW.cx||0; allCx().forEach(function(c){ if(c.n>m) m=c.n; }); return m+1; }
  function valeCode(){
    var A="ABCDEFGHJKMNPQRSTUVWXYZ23456789", c;
    do{ c="VP-"; for(var i=0;i<6;i++) c+=A.charAt(Math.floor(Math.random()*A.length)); }while(DB.vales.list.some(function(x){ return x.code===c; }));
    return c;
  }
  function findVale(code){ return DB.vales.list.filter(function(x){ return x.code===code; })[0]; }

  function newCart(){ return {out:[], vps:[], vales:[], back:[], seller:null, canal:"loja", frete:0, disc:null, pays:[], backOpen:false, backMode:"troca", refund:false, refundM:null}; }
  var UI = {user:null, pick:null, view:"login", cart:newCart(), uid:1, last:null, askCancel:null, mv:null, cashErr:null, cashFail:null,
            rm:{mode:"home", id:null, draft:[], ask:false}, report:null, repText:"", force:null, stale:false, histFrom:null, rk:null, ap:null, pc:null, gav:0, ns:null, printNow:false};

  /* ---------- contas ---------- */
  function totals(c){
    var out = sum(c.out, function(it){ return it.p.preco*it.qty; });
    var vp = sum(c.vps, function(v){ return v.v; });
    var back = sum(c.back, function(it){ return it.value; });
    var disc = c.disc ? Math.min(c.disc.v, r2(out*DISC_MAX)) : 0;
    var frete = c.canal==="whats" ? (c.frete||0) : 0;
    var gross = r2(out + vp + frete - back - disc);
    var vale = sum(c.vales||[], function(v){ return v.saldo; });
    var due = r2(gross - vale);   // o que falta pagar depois do vale-presente
    var paid = sum(c.pays, function(p){ return p.v; });
    var cash = sum(c.pays.filter(function(p){ return p.m==="dinheiro"; }), function(p){ return p.v; });
    var troco = due>0 && paid>due ? r2(paid-due) : 0;
    return {out:out, vp:vp, frete:frete, back:back, disc:disc, gross:gross, vale:vale, due:due, paid:paid, cash:cash, troco:troco,
            nOut: c.out.reduce(function(a,it){return a+it.qty;},0), hasDef: c.back.some(function(b){ return b.kind==="defeito"; })};
  }
  function stats(k){
    var st = {n:0, trocas:0, by:{pix:0,debito:0,credito:0,dinheiro:0,link:0}, loja:0, whats:0, nWhats:0, vpSold:0, vpUsed:0,
              backN:0, backV:0, outN:0, outV:0, diff:0, defects:0, refunds:[], discs:[], discV:0, canc:[], lines:[]};
    k.sales.forEach(function(s){
      if(s.canceled){ st.canc.push(s); return; }
      st.n++;
      var got = 0;
      s.pays.forEach(function(p){ if(p.m==="vale"){ st.vpUsed = r2(st.vpUsed+p.v); } else { st.by[p.m] = r2(st.by[p.m]+p.v); got = r2(got+p.v); } });
      if(s.troco){ st.by.dinheiro = r2(st.by.dinheiro - s.troco); got = r2(got - s.troco); }
      if(s.refund){ st.by[s.refund.m] = r2(st.by[s.refund.m] - s.refund.v); got = r2(got - s.refund.v); st.refunds.push(s); }
      if(s.canal==="whats"){ st.whats = r2(st.whats+got); st.nWhats++; } else st.loja = r2(st.loja+got);
      st.vpSold = r2(st.vpSold + s.t.vp);
      if(s.disc && s.t.disc){ st.discs.push(s); st.discV = r2(st.discV + s.t.disc); }
      if(s.back.length){
        st.trocas++; st.lines.push({s:s, got:got});
        st.backN += s.back.length; st.backV = r2(st.backV + s.t.back);
        st.outN += s.out.reduce(function(a,l){return a+l.qty;},0); st.outV = r2(st.outV + s.t.out);
        if(got>0) st.diff = r2(st.diff + got);
        s.back.forEach(function(b){ if(b.kind==="defeito") st.defects++; });
      }
    });
    st.fat = r2(st.by.pix+st.by.debito+st.by.credito+st.by.dinheiro+st.by.link);
    st.sup = sum(k.moves.filter(function(m){return m.t==="suprimento";}), function(m){return m.v;});
    st.san = sum(k.moves.filter(function(m){return m.t==="sangria";}), function(m){return m.v;});
    st.drawer = r2(k.float + st.by.dinheiro + st.sup - st.san);
    return st;
  }
  /* ---------- período: ranking de vendedoras e relatório da retaguarda ---------- */
  var PRESETS = [{id:"hoje",nome:"Hoje"},{id:"ontem",nome:"Ontem"},{id:"7d",nome:"7 dias"},{id:"mes",nome:"Este mês"},{id:"mesant",nome:"Mês passado"}];
  function d0(ms){ var d=new Date(ms); d.setHours(0,0,0,0); return d.getTime(); }
  function iso(ms){ var d=new Date(ms); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
  function fromIso(s){ var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||""); return m ? new Date(+m[1],+m[2]-1,+m[3]).getTime() : null; }
  function presetRange(id){
    var t=d0(Date.now()), d=new Date(t), x;
    if(id==="ontem"){ x=new Date(t); x.setDate(x.getDate()-1); return [x.getTime(), x.getTime()]; }
    if(id==="7d"){ x=new Date(t); x.setDate(x.getDate()-6); return [x.getTime(), t]; }
    if(id==="mes") return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), t];
    if(id==="mesant") return [new Date(d.getFullYear(), d.getMonth()-1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 0).getTime()];
    return [t, t];
  }
  function newPeriod(){ var r=presetRange("hoje"); return {p:"hoje", from:r[0], to:r[1]}; }
  function renderPeriod(pre, P){
    if(P.p!=="custom"){ var r=presetRange(P.p); P.from=r[0]; P.to=r[1]; }
    $(pre+"-p").innerHTML = PRESETS.map(function(x){ return '<button type="button" class="chip" data-p="'+x.id+'" aria-pressed="'+(P.p===x.id)+'">'+x.nome+'</button>'; }).join("");
    $(pre+"-from").value=iso(P.from); $(pre+"-to").value=iso(P.to);
    $(pre+"-when").textContent = P.from===P.to ? fd(P.from) : fd(P.from)+" a "+fd(P.to);
  }
  function bindPeriod(pre, get, cb){
    $(pre+"-p").addEventListener("click", function(e){ var b=e.target.closest("[data-p]"); if(!b) return; var P=get(), r=presetRange(b.dataset.p); P.p=b.dataset.p; P.from=r[0]; P.to=r[1]; cb(); });
    [pre+"-from", pre+"-to"].forEach(function(id){
      $(id).addEventListener("change", function(){
        var a=fromIso($(pre+"-from").value), b=fromIso($(pre+"-to").value), P=get(); if(a===null || b===null) return;
        if(a>b){ if(id===pre+"-from") b=a; else a=b; }
        P.p="custom"; P.from=a; P.to=b; cb();
      });
    });
  }
  function saleGot(s){
    var by={pix:0,debito:0,credito:0,dinheiro:0,link:0}, got=0, vale=0, parc={};
    s.pays.forEach(function(p){
      if(p.m==="vale"){ vale=r2(vale+p.v); return; }
      by[p.m]=r2(by[p.m]+p.v); got=r2(got+p.v);
      if(p.m==="credito"){ var n=p.parc||1; parc[n]=r2((parc[n]||0)+p.v); }
    });
    if(s.troco){ by.dinheiro=r2(by.dinheiro-s.troco); got=r2(got-s.troco); }
    if(s.refund){ by[s.refund.m]=r2(by[s.refund.m]-s.refund.v); got=r2(got-s.refund.v); }
    return {by:by, got:got, vale:vale, parc:parc};
  }
  function aggSale(A, S, M, s){
    if(s.canceled){ A.canc++; A.cancV=r2(A.cancV+Math.max(s.t.due,0)); return; }
    var g=saleGot(s), pcs=s.out.reduce(function(x,l){ return x+l.qty; },0);
    A.n++; A.fat=r2(A.fat+g.got); A.vale=r2(A.vale+g.vale); A.pecas+=pcs; A.vpSold=r2(A.vpSold+s.t.vp);
    Object.keys(g.by).forEach(function(m){ A.by[m]=r2(A.by[m]+g.by[m]); });
    Object.keys(g.parc).forEach(function(n){ A.parc[n]=r2((A.parc[n]||0)+g.parc[n]); });
    if(s.canal==="whats"){ A.whats=r2(A.whats+g.got); A.nWhats++; } else A.loja=r2(A.loja+g.got);
    if(s.back.length) A.trocas++;
    s.out.forEach(function(l){ if(l.ns){ A.ns.push({l:l, s:s}); A.nsN+=l.ns; } });
    ((s.bl && s.bl.ent) || []).forEach(function(e){ if(!e.lib){ A.ns.push({l:{label:e.label, sku:e.sku, ns:e.q, nsBy:"ninguém (sem estoque sem liberação)"}, s:s}); A.nsN+=e.q; } });
    if(s.t.disc){ A.discN++; A.discV=r2(A.discV+s.t.disc); A.discs.push(s); }
    if(s.chg && s.chg.length) A.chg.push(s);
    var e=S[s.seller] || (S[s.seller]={nome:s.seller, n:0, v:0, pecas:0, vale:0, tr:0});
    e.n++; e.v=r2(e.v+g.got); e.pecas+=pcs; e.vale=r2(e.vale+g.vale); if(s.back.length) e.tr++;
    s.out.forEach(function(l){
      var p=bySku(l.sku), nome=(p && p.nome) || l.label, vr=(p && p.nome && l.label.indexOf(p.nome)===0 ? l.label.slice(p.nome.length).trim() : "") || "único";
      var m=M[nome] || (M[nome]={nome:nome, n:0, v:0, vars:{}});
      m.n+=l.qty; m.v=r2(m.v+l.price*l.qty); m.vars[vr]=(m.vars[vr]||0)+l.qty;
    });
  }
  var AGG_NUM=["n","fat","vale","loja","whats","nWhats","trocas","pecas","discN","discV","canc","cancV","vpSold","nsN"];
  function aggNew(){ return {n:0, fat:0, by:{pix:0,debito:0,credito:0,dinheiro:0,link:0}, parc:{}, vale:0, loja:0, whats:0, nWhats:0, trocas:0, pecas:0, discN:0, discV:0, canc:0, cancV:0, vpSold:0, ns:[], nsN:0, discs:[], chg:[]}; }
  function aggMerge(A, S, M, d){   // soma um dia já resumido
    var x=d.a||{};
    AGG_NUM.forEach(function(k){ A[k]=r2((A[k]||0)+(x[k]||0)); });
    Object.keys(x.by||{}).forEach(function(m){ A.by[m]=r2((A.by[m]||0)+x.by[m]); });
    Object.keys(x.parc||{}).forEach(function(n){ A.parc[n]=r2((A.parc[n]||0)+x.parc[n]); });
    Object.keys(d.s||{}).forEach(function(nm){ var y=d.s[nm], e=S[nm] || (S[nm]={nome:nm, n:0, v:0, pecas:0, vale:0, tr:0}); e.n+=y.n; e.v=r2(e.v+y.v); e.pecas+=y.pecas; e.vale=r2(e.vale+(y.vale||0)); e.tr+=y.tr||0; });
    Object.keys(d.m||{}).forEach(function(nm){ var y=d.m[nm], m=M[nm] || (M[nm]={nome:nm, n:0, v:0, vars:{}}); m.n+=y.n; m.v=r2(m.v+y.v); Object.keys(y.vars||{}).forEach(function(v){ m.vars[v]=(m.vars[v]||0)+y.vars[v]; }); });
  }
  function cxDays(k){   // resumo de um caixa, dia por dia
    var D={}, out={};
    k.sales.forEach(function(s){ var day=iso(s.ts), d=D[day] || (D[day]={A:aggNew(), S:{}, M:{}}); aggSale(d.A, d.S, d.M, s); });
    Object.keys(D).forEach(function(day){ var d=D[day], x={by:d.A.by, parc:d.A.parc}; AGG_NUM.forEach(function(n){ x[n]=d.A[n]; }); out[day]={a:x, s:d.S, m:d.M}; });
    return out;
  }
  function periodAgg(P){
    var a=P.from, b=P.to+DAY, S={}, M={}, A=aggNew(), here={}, seen={};
    allCx().forEach(function(k){ here[k.id]=1; k.sales.forEach(function(s){ if(s.ts<a || s.ts>=b) return; aggSale(A, S, M, s); }); });
    histDocs(a, b).forEach(function(H){ Object.keys(H.cx||{}).forEach(function(id){
      if(here[id] || seen[id] || !histOk(H, H.cx[id])) return; seen[id]=1;
      var d=H.cx[id].d||{}; Object.keys(d).forEach(function(day){ var t=fromIso(day); if(t!==null && t>=a && t<b) aggMerge(A, S, M, d[day]); });
    }); });
    A.pieces=Object.keys(M).map(function(x){ return M[x]; }).sort(function(x,y){ return y.n-x.n || x.nome.localeCompare(y.nome); });
    A.rank=Object.keys(S).map(function(x){ return S[x]; }).sort(function(x,y){ return y.v-x.v || x.nome.localeCompare(y.nome); });
    return A;
  }

  /* ---------- histórico para sempre: o servidor guarda um resumo por mês; o computador fica só com o recente ---------- */
  var CX_PULL=10*DAY, HIST_AFTER=DAY, KEEP_LOCAL=21*DAY, HM={}, HW=lsGet("hw")||{sale:0, cx:0};
  function ym(ms){ var d=new Date(ms); return d.getFullYear()+"-"+p2(d.getMonth()+1); }
  function histMonths(a, b){ var out=[], d=new Date(a-7*DAY), end=b+7*DAY; d=new Date(d.getFullYear(), d.getMonth(), 1); while(d.getTime()<end && out.length<240){ out.push(ym(d.getTime())); d=new Date(d.getFullYear(), d.getMonth()+1, 1); } return out; }
  function histEnsure(ms){
    if(!ponte()) return;
    ms.forEach(function(m){
      var h=HM[m], now=Date.now(), cur = m>=ym(now-40*DAY);
      if(h && (h.pend || !cur || now-h.at<600000)) return;
      HM[m]={at:now, pend:true, docs:(h && h.docs) || {}};
      bcall("pre", "hist-"+m+"-").then(function(r){
        var docs={}; ((r.resposta && r.resposta.docs) || []).forEach(function(x){ if(x && x.v) docs[x.k]=x.v; });
        HM[m]={at:Date.now(), docs:docs}; refresh();
      }, function(){ HM[m].pend=false; HM[m].at=Date.now()-540000; });
    });
  }
  function histDocs(a, b){
    var ms=histMonths(a, b), out={};
    if(a < Date.now()-(CX_PULL-DAY)) histEnsure(ms);   // só pergunta ao servidor quando o período passa do que está no aparelho
    ms.forEach(function(m){ var h=HM[m]; if(h) Object.keys(h.docs).forEach(function(k){ out[k]=h.docs[k]; }); });
    Object.keys(DB.hist).forEach(function(key){ if(ms.indexOf(key.slice(0,7))>=0) out["hist-"+key]=DB.hist[key]; });
    return Object.keys(out).map(function(k){ return out[k]; });
  }
  function histOk(H, X){ var w=(DB.meta && DB.meta.wipedAt) || 0; return !(w && H.dev!=="bling" && X && X.h && X.h.at<w); }   // resumo de teste apagado não conta
  function histHeads(){   // caixas fechados que já não estão inteiros neste aparelho
    var out={}, now=Date.now();
    histDocs(now-62*DAY, now).forEach(function(H){ Object.keys(H.cx||{}).forEach(function(id){ if(!DB.cx[id] && H.cx[id].h && histOk(H, H.cx[id])) out[id]=H.cx[id].h; }); });
    return Object.keys(out).map(function(id){ return out[id]; });
  }
  function histEntry(c){
    var st=stats(c);
    return {h:{id:c.id, u:c.u, n:c.n, gav:gavOf(c), user:c.user, userNome:c.userNome, openAt:c.openAt, at:c.closed.at, leave:c.closed.leave, forced:!!c.closed.forced, fat:st.fat, ns:st.n,
               flags:flagsOf(c, st).slice(0,80).map(function(f){ return {txt:f.txt, val:f.val||"", neg:!!f.neg}; })}, d:cxDays(c)};
  }
  // Antes de gravar o resumo do mês, junta com o que o servidor já tem deste aparelho: nunca grava por cima com menos.
  function histPush(key){
    var w=(DB.meta && DB.meta.wipedAt) || 0;
    bcall("pre", "hist-"+key.slice(0,7)+"-").then(function(r){
      var H=DB.hist[key]; if(r.status!==200 || !H) return;
      ((r.resposta && r.resposta.docs) || []).forEach(function(x){
        if(x.k!=="hist-"+key || !x.v || !x.v.cx) return;
        Object.keys(x.v.cx).forEach(function(id){ var e=x.v.cx[id]; if(!H.cx[id] && !(w && e.h && e.h.at<w)) H.cx[id]=e; });
      });
      delete H.pend; save("hist-"+key);
    }, function(){});
  }
  function histAdopt(){
    if(!ponte() || !DEV) return;
    var now=Date.now();
    allCx().forEach(function(c){
      if(mine(c) || c.tmp || c.status!=="fechado" || !c.closed || now-c.closed.at<3*DAY) return;
      var mo=ym(c.openAt), h=HM[mo]; if(!h || h.pend || now-h.at>600000) return;
      var key=mo+"-"+DEV, H=DB.hist[key];
      if((H && H.cx[c.id]) || Object.keys(h.docs).some(function(k){ var x=h.docs[k].cx; return !!(x && x[c.id]); })) return;
      H=H || (DB.hist[key]={dev:DEV, cx:{}});
      H.cx[c.id]=histEntry(c); H.pend=1;
    });
    Object.keys(DB.hist).forEach(function(key){ if(DB.hist[key].pend) histPush(key); });
  }
  function archiveRun(){
    if(!ponte()) return; if(!DEV) devInit();
    var now=Date.now();
    // 1) sai do computador o caixa antigo que o servidor já tem inteiro e resumido
    Object.keys(DB.hist).forEach(function(key){
      var H=DB.hist[key]; if(!H.sv || H.sv!==H.u) return;
      Object.keys(H.cx).forEach(function(id){
        var c=DB.cx[id]; if(!c || !mine(c) || c.status!=="fechado" || !c.closed) return;
        if(now-c.closed.at<KEEP_LOCAL || c.sv!==c.u || H.cx[id].h.u!==c.u) return;
        var lc=lastClosed(gavOf(c)); if(lc && lc.id===c.id) return;   // o último fechamento de cada gaveta fica
        c.sales.forEach(function(s){ if(s.n>(HW.sale||0)) HW.sale=s.n; }); if(c.n>(HW.cx||0)) HW.cx=c.n; lsSet("hw", HW);
        delete DB.cx[id]; lsDel("cx-"+id);
      });
    });
    // 2) resume os caixas fechados há mais de um dia
    allCx().forEach(function(c){
      if(!mine(c) || c.tmp || c.status!=="fechado" || !c.closed || now-c.closed.at<HIST_AFTER) return;
      if(c.sales.some(function(s){ return s.bl && (s.bl.st==="fila" || s.bl.st==="cancelar"); })) return;
      var mo=ym(c.openAt), key=mo+"-"+DEV;
      if(!DB.hist[key] && mo<ym(now-45*DAY)) return;   // mês antigo já saiu deste computador: não recria por cima
      var H=DB.hist[key] || (DB.hist[key]={dev:DEV, cx:{}}), old=H.cx[c.id];
      if(old && old.h.u===c.u) return;
      H.cx[c.id]=histEntry(c); H.pend=1;
    });
    Object.keys(DB.hist).forEach(function(key){ if(DB.hist[key].pend) histPush(key); });
    // caixa de outro computador que ficou sem resumo (computador quebrou ou foi trocado): confere daqui a pouco e resume no lugar dele
    histEnsure([ym(now), ym(now-31*DAY)]); setTimeout(histAdopt, 20000);
    // 3) resumo de mês antigo, já confirmado, também sai do computador (fica no servidor)
    Object.keys(DB.hist).forEach(function(key){
      var H=DB.hist[key];
      if(!H.pend && H.sv===H.u && key.slice(0,7)<ym(now-45*DAY) && !Object.keys(H.cx).some(function(id){ return !!DB.cx[id]; })){ delete DB.hist[key]; lsDel("hist-"+key); }
    });
  }

  /* ---------- histórico antigo: vendas feitas no caixa do Bling (pedidos sem número do PDV próprio), lidas uma a uma ---------- */
  var IMP_VER=2, IMP=lsGet("imp")||{}, IMP_END="2026-02-01", IMP_T=null, IMP_BUSY=false;
  if(IMP.ver!==IMP_VER) IMP={ver:IMP_VER, st:"", day:"", top:"", end:"", n:0, tot:0, cur:null};   // regra nova de pagamento: recomeça do zero
  // formas de pagamento do caixa do Bling que o PDV novo não usa
  var FORMA_OLD={9421459:"pix", 9369888:"pix", 9369884:"credito", 9369887:"troca", 9936510:"troca", 9369886:"crediario", 9380000:"boleto"};
  var VEND_ID={}; Object.keys(VEND).forEach(function(n){ VEND_ID[VEND[n]]=n; });
  var FORMA_ID={}; Object.keys(FORMA).forEach(function(m){ FORMA_ID[FORMA[m]]=m; });
  function impSave(){ lsSet("imp", IMP); }
  function impDayNew(){ var x={by:{pix:0,debito:0,credito:0,dinheiro:0,link:0}, parc:{}}; AGG_NUM.forEach(function(k){ x[k]=0; }); return {a:x, s:{}, m:{}}; }
  function impAdd(D, o){   // soma um pedido do Bling no dia
    var A=D.a, tot=+o.total||0, pcs=0, nc=0, vc=0;
    (o.itens||[]).forEach(function(it){
      var q=+it.quantidade||0, p=bySku(String(it.codigo||"")), raw=String(it.descricao||""), full=clean(raw.replace(/Cor:|Tamanhos?:|;/gi," "));
      var nome=(p && p.nome) || clean(raw.split(/\s-\s|\sCor:|\sTamanhos?:/i)[0]) || "Sem nome", vr=(full.indexOf(nome)===0 ? full.slice(nome.length).trim() : "") || "único";
      pcs+=q; var m=D.m[nome] || (D.m[nome]={nome:nome, n:0, v:0, vars:{}}); m.n+=q; m.v=r2(m.v+(+it.valor||0)*q); m.vars[vr]=(m.vars[vr]||0)+q;
    });
    var cred=0;   // vale-presente e crédito de devolução não são dinheiro novo
    (o.parcelas||[]).forEach(function(p){
      var v=+p.valor||0, fid=p.formaPagamento && p.formaPagamento.id, f=FORMA_ID[fid] || FORMA_OLD[fid] || "outros";
      if(f==="vale" || f==="troca"){ cred=r2(cred+v); return; }
      A.by[f]=r2((A.by[f]||0)+v); if(f==="credito"){ nc++; vc=r2(vc+v); }
    });
    var troca = cred>0 || tot<1; tot=Math.max(0, r2(tot-cred));
    if(tot>=1) A.n++; if(troca) A.trocas++;
    A.fat=r2(A.fat+tot); A.loja=r2(A.loja+tot); A.vale=r2(A.vale+cred); A.pecas+=pcs;
    if(nc>1) A.parc[nc]=r2((A.parc[nc]||0)+vc);
    var dv=o.desconto ? (+o.desconto.valor||0) : 0; if(dv>0 && o.desconto.unidade!=="REAL") dv=r2((+o.totalProdutos||0)*dv/100);
    if(dv>0){ A.discN++; A.discV=r2(A.discV+dv); }
    var vid=o.vendedor && o.vendedor.id, nm=VEND_ID[vid] || (vid ? "Outra ("+String(vid).slice(-4)+")" : "Sem vendedora");
    var e=D.s[nm] || (D.s[nm]={nome:nm, n:0, v:0, pecas:0, vale:0, tr:0}); if(tot>=1) e.n++; if(troca) e.tr++; e.v=r2(e.v+tot); e.vale=r2(e.vale+cred); e.pecas+=pcs;
  }
  function impFlush(done){   // junta o mês em andamento com o que o servidor já tem e grava
    var c=IMP.cur; done=done||function(){};
    if(!c || !Object.keys(c.cx).length){ done(true); return; }
    bcall("pre", "hist-"+c.mo+"-").then(function(r){
      if(r.status!==200){ done(false); return; }
      var all={}; ((r.resposta && r.resposta.docs) || []).forEach(function(x){ if(x.k==="hist-"+c.mo+"-bling" && x.v && x.v.cx) all=x.v.cx; });
      Object.keys(c.cx).forEach(function(id){ all[id]=c.cx[id]; });
      DB.hist[c.mo+"-bling"]={dev:"bling", cx:all}; save("hist-"+c.mo+"-bling"); delete HM[c.mo]; done(true);
    }, function(){ done(false); });
  }
  function impStep(){
    if(IMP_BUSY || IMP.st!=="run" || !ponte() || !isBack(UI.user)) return;
    var later=function(){ IMP_BUSY=false; clearTimeout(IMP_T); IMP_T=setTimeout(impStep, 20000); };
    if(IMP.day<(IMP.end||IMP_END)){
      IMP_BUSY=true; impFlush(function(ok){ if(!ok){ later(); return; } IMP_BUSY=false; IMP.st="done"; IMP.cur=null; IMP.sh=0; impSave(); refresh(); });
      return;
    }
    IMP_BUSY=true;
    var day=IMP.day, ids=[], D=impDayNew(), k=0, fail=later;
    var put=function(){
      var mo=day.slice(0,7); if(!IMP.cur) IMP.cur={mo:mo, cx:{}};
      if(ids.length) IMP.cur.cx["bl-"+day]={d:(function(){ var o={}; o[day]=D; return o; })()};
      IMP.n+=k; IMP.tot=r2(IMP.tot+D.a.fat); IMP.day=iso(fromIso(day)-12*3600000); impSave();
      IMP_BUSY=false; if(UI.view==="admin") impText(); clearTimeout(IMP_T); IMP_T=setTimeout(impStep, 350);
    };
    var endDay=function(){
      if(IMP.cur && IMP.cur.mo!==day.slice(0,7)){ impFlush(function(ok){ if(!ok){ fail(); return; } IMP.cur=null; put(); }); return; }
      put();
    };
    var det=function(){
      if(IMP.st!=="run"){ IMP_BUSY=false; return; }
      if(k>=ids.length){ endDay(); return; }
      bcall("get", "pedidos/vendas/"+ids[k]).then(function(r){
        var o=r.resposta && r.resposta.data; if(r.status!==200 || !o){ if(r.status===404){ k++; det(); } else fail(); return; }
        impAdd(D, o); k++; setTimeout(det, 380);
      }, fail);
    };
    (function pg(p){
      bcall("get", "pedidos/vendas?pagina="+p+"&limite=100&idLoja="+CANAL+"&dataInicial="+day+"&dataFinal="+day).then(function(r){
        if(r.status!==200){ fail(); return; }
        var L=(r.resposta && r.resposta.data) || [];
        L.forEach(function(o){ if(String(o.numeroLoja||"")!=="" || (o.situacao && (o.situacao.id===SIT_CANC || o.situacao.valor===2))) return; ids.push(o.id); });
        if(L.length>=100 && p<20){ setTimeout(function(){ pg(p+1); }, 380); return; }
        det();
      }, fail);
    })(1);
  }
  function impShare(){
    if(!ponte() || !isBack(UI.user)) return;
    if(IMP.st==="done" && !IMP.sh){ DB.hist["0000-00-imp"]={dev:"imp", cx:{}, st:"done", top:IMP.top, n:IMP.n, tot:IMP.tot}; save("hist-0000-00-imp"); IMP.sh=1; impSave(); }
    if((IMP.st==="" || IMP.st==="done") && !impShare.asked){
      impShare.asked=1;
      bcall("pre", "hist-0000-00-").then(function(r){
        var x=((r.resposta && r.resposta.docs) || []).filter(function(d){ return d.k==="hist-0000-00-imp"; })[0], v=x && x.v;
        if(!v || v.st!=="done" || !v.top || (IMP.st!=="" && IMP.st!=="done") || (IMP.st==="done" && IMP.top>=v.top)) return;
        IMP={ver:IMP_VER, st:"done", day:"", top:v.top, end:"", n:v.n||0, tot:v.tot||0, cur:null, sh:1}; impSave(); if(UI.view==="admin") impText();
      }, function(){ impShare.asked=0; });
    }
  }
  function impText(){
    var c=$("ad-imp-card"); if(!c) return; c.hidden = !isBack(UI.user) || !ponte(); impShare();
    var t=$("ad-imp-txt"), b=$("ad-imp"), d=IMP.day ? fd(fromIso(IMP.day)) : "";
    b.hidden=false;
    if(IMP.st==="done"){ t.textContent="Pronto: "+plural(IMP.n,"venda antiga guardada","vendas antigas guardadas")+" · "+brl(IMP.tot)+" · até "+fd(fromIso(IMP.top))+"."; b.textContent="Importar o que falta"; b.hidden = IMP.top>=iso(Date.now()-DAY); }
    else if(IMP.st==="run"){ t.textContent="Importando… já em "+d+" · "+plural(IMP.n,"venda","vendas")+". Deixe a Retaguarda aberta."; b.textContent="Pausar"; }
    else if(IMP.st==="pause"){ t.textContent="Parado em "+d+" · "+plural(IMP.n,"venda","vendas")+"."; b.textContent="Continuar"; }
    else { t.textContent="Traz as vendas antigas do caixa do Bling para os relatórios. Leva algumas horas. Deixe a Retaguarda aberta."; b.textContent="Importar do Bling"; }
  }
  function impToggle(){
    var y=iso(Date.now()-DAY);
    if(IMP.st==="run"){ IMP.st="pause"; impFlush(); }
    else if(IMP.st==="done"){ if(IMP.top>=y) return; IMP.end=iso(fromIso(IMP.top)+36*3600000); IMP.top=y; IMP.day=y; IMP.st="run"; }   // só os dias que ainda não entraram
    else { if(!IMP.day){ IMP.day=y; IMP.top=y; } IMP.st="run"; }
    impSave(); impText(); impStep();
  }

  /* ---------- vendas do site hoje (lidas no Bling a cada 30 minutos; número aproximado) ---------- */
  var SITE_LOJA=205958810;
  function siteLoad(){
    if(!ponte() || !isBack(UI.user) || siteLoad.busy) return;
    var s=DB.site, day=iso(Date.now()); if(s && s.day===day && Date.now()-s.at<30*60000) return;
    siteLoad.busy=true; var paid=0, n=0;
    (function pg(p){
      bcall("get", "pedidos/vendas?pagina="+p+"&limite=100&idLoja="+SITE_LOJA+"&dataInicial="+day+"&dataFinal="+day).then(function(r){
        var L=(r.resposta && r.resposta.data) || [];
        L.forEach(function(o){ if(o.situacao && o.situacao.valor===2) return; n++; paid=r2(paid+(+o.total||0)); });   // 2 = cancelado
        if(L.length>=100 && p<10){ pg(p+1); return; }
        DB.site={day:day, paid:paid, n:n, nPend:0, at:Date.now()}; lsSet("site", DB.site); siteLoad.busy=false;
        if(UI.view==="admin") refresh();
      }, function(){ siteLoad.busy=false; });
    })(1);
  }

  /* ---------- peças novas: a lista se atualiza sozinha pelo Bling, de hora em hora ---------- */
  var CAT=lsGet("cat")||{at:0, chk:0, it:{}, q:[]}, CAT_BASE=new Date(2026,10,25).getTime();
  function catParse(d){ var raw=String(d.nome||""); return [clean(raw.replace(/Cor:|Tamanhos?:|;/gi," ")), +d.preco||0, clean(raw.split(/\s-\s|\sCor:|\sTamanhos?:/i)[0])]; }
  function catApply(){
    if(typeof CATALOG==="undefined") return;
    var ix={}; CATALOG.forEach(function(p, i){ if(ix[p.sku]===undefined) ix[p.sku]=i; });
    Object.keys(CAT.it||{}).forEach(function(sku){
      var v=CAT.it[sku], i=ix[sku]; if(!v){ if(i!==undefined) CATALOG[i].off=1; return; }
      var p={sku:sku, nome:v[2]||v[0], label:v[0], preco:v[1], k:norm(sku+" "+v[0])};
      if(i!==undefined) CATALOG[i]=p; else { ix[sku]=CATALOG.length; CATALOG.push(p); }
    });
    for(var j=CATALOG.length-1;j>=0;j--) if(CATALOG[j].off) CATALOG.splice(j,1);
    SKU_N=-1;
  }
  function catSyncBling(){
    if(!ponte() || catSyncBling.busy) return;
    var now=Date.now(); if(!CAT.q) CAT.q=[]; if(!CAT.it) CAT.it={};
    if(now-(CAT.chk||0) < (CAT.q.length ? 110000 : 3600000)) return;
    catSyncBling.busy=true;
    var one=function(d){ var sku=String((d && d.codigo)||""); if(!/^\d{5,}$/.test(sku)) return; CAT.it[sku] = d.situacao==="A" ? catParse(d) : 0; if(d.id && d.situacao==="A") setPid(sku, d.id); };
    var end=function(){ CAT.chk=Date.now(); lsSet("cat", CAT); catApply(); catSyncBling.busy=false; };
    var det=function(left){
      if(!left || !CAT.q.length){ end(); return; }
      var id=CAT.q[0];
      bcall("get", "produtos/"+id).then(function(r){ var P=r.resposta && r.resposta.data; ((P && P.variacoes) || []).forEach(one); CAT.q.shift(); setTimeout(function(){ det(left-1); }, 400); },
                                         function(){ end(); });
    };
    if(CAT.q.length){ det(40); return; }
    var since=new Date((CAT.at||CAT_BASE)-2*3600000), stamp=now, ids=[];
    var f=since.getFullYear()+"-"+p2(since.getMonth()+1)+"-"+p2(since.getDate())+" "+p2(since.getHours())+":"+p2(since.getMinutes())+":00";
    (function pg(p){
      bcall("get", "produtos?pagina="+p+"&limite=100&criterio=2&tipo=P&dataAlteracaoInicial="+encodeURIComponent(f)).then(function(r){
        if(r.status!==200){ CAT.chk=Date.now()-3000000; catSyncBling.busy=false; return; }
        var L=(r.resposta && r.resposta.data) || [];
        L.forEach(function(d){ if(d.formato==="V") ids.push(d.id); else if(d.formato==="S") one(d); });
        if(L.length>=100 && p<40){ setTimeout(function(){ pg(p+1); }, 400); return; }
        CAT.q=ids; CAT.at=stamp; det(40);
      }, function(){ CAT.chk=Date.now()-3000000; catSyncBling.busy=false; });
    })(1);
  }

  function rankHTML(A){
    return A.rank.length ? A.rank.map(function(e,i){
      return '<div class="kv-row"><span class="rk"><span class="pos">'+(i+1)+'º</span><span>'+esc(e.nome)+'<span class="sub">'+plural(e.n,"venda","vendas")+' · '+plural(e.pecas,"peça","peças")+(e.tr ? ' · '+plural(e.tr,"troca","trocas") : '')+(e.vale ? ' · '+brl(e.vale)+' pagos com vale' : '')+'</span></span></span><b>'+brl(e.v)+'</b></div>';
    }).join("") : '<p class="none">Nenhuma venda neste período.</p>';
  }
  function piecesHTML(A, max){
    return A.pieces.length ? A.pieces.slice(0, max).map(function(m,i){
      var vs=Object.keys(m.vars).sort(function(x,y){ return m.vars[y]-m.vars[x] || x.localeCompare(y); }).map(function(v){ return v+" ("+m.vars[v]+")"; }).join(" · ");
      return '<div class="kv-row"><span class="rk"><span class="pos">'+(i+1)+'º</span><span>'+esc(m.nome)+'<span class="sub">'+esc(vs)+'</span></span></span><b>'+plural(m.n,"peça","peças")+'<span class="sub">'+brl(m.v)+'</span></b></div>';
    }).join("") : '<p class="none">Nenhuma peça vendida neste período.</p>';
  }
  function renderPecas(){
    var P=UI.pc || (UI.pc=newPeriod()); renderPeriod("pc", P);
    $("pc-list").innerHTML = piecesHTML(periodAgg(P), 30);
  }
  function row(a, b, neg){ return '<div class="kv-row"><span>'+esc(a)+'</span><b class="'+(neg?"neg":"")+'">'+esc(b)+'</b></div>'; }
  function renderRank(){
    var P=UI.rk || (UI.rk=newPeriod()); renderPeriod("rk", P);
    var A=periodAgg(P);
    $("rk-list").innerHTML = rankHTML(A);
    $("rk-note").textContent = A.n ? "Loja inteira: "+brl(A.fat)+" · "+plural(A.n,"venda","vendas") : "";
  }
  function renderToday(){
    var t=d0(Date.now()), A=periodAgg({from:t, to:t}), s=DB.site;
    $("td-date").textContent = fd(t);
    $("td-loja").textContent = brl(A.fat);
    $("td-loja-sub").textContent = plural(A.n,"venda","vendas")+(A.nWhats ? " · WhatsApp "+brl(A.whats) : "")+" · neste aparelho";
    blDayMaybe(); pullMaybe(); siteLoad(); $("td-bling").textContent = blDayText();
    if(s && s.day===iso(t)){
      $("td-site").textContent = brl(s.paid);
      $("td-site-sub").textContent = plural(s.n,"pedido","pedidos")+" · atualizado às "+ft(s.at);
    } else { $("td-site").textContent = "—"; $("td-site-sub").textContent = "Ainda sem número de hoje."; }
  }
  /* ---------- ponte com o Bling: fila de vendas, estoque e total da loja ---------- */
  function ponte(){ var p=lsGet("ponte"); return p && p.k ? {u:SERVER || p.u, k:p.k} : null; }
  function bcall(m, e, c){
    var p=ponte(); if(!p) return Promise.reject(new Error("off"));
    var body=new URLSearchParams(); body.set("k",p.k); body.set("m",m); body.set("e",e); body.set("c", c ? JSON.stringify(c) : "");
    var ac=window.AbortController ? new AbortController() : null, late=false, tm=setTimeout(function(){ late=true; if(ac) ac.abort(); }, 25000);
    return fetch(p.u, {method:"POST", body:body, signal:ac ? ac.signal : undefined}).then(function(r){ if(!r.ok) throw new Error("fora"); return r.text(); }).then(function(t){
      clearTimeout(tm);
      var o; try{ o=JSON.parse(t); }catch(x){ throw new Error("recusa"); }
      if(!o || typeof o.status!=="number") throw new Error("recusa");
      if(o.status===429 || o.status>=500) throw new Error("ocupado");   // Bling ocupado ou fora do ar: a fila tenta de novo
      return o;
    }, function(err){ clearTimeout(tm); throw (late ? new Error("tempo") : err); });
  }
  function setPid(sku, id){ if(BL.pid[sku]!==id){ BL.pid[sku]=id; clearTimeout(BL.pidT); BL.pidT=setTimeout(function(){ lsSet("pid", BL.pid); }, 1500); } }
  function keep(){ if(BL.cur) save("cx-"+BL.cur); }
  // Movimento de estoque que não pode repetir: fica marcado antes de sair. Se a página fechar no meio, não repete e avisa.
  function mvOnce(b, key, label, run){
    if(b.mv===key){ b.mv=null; (b.doubt=b.doubt||[]).push(label); keep(); return Promise.resolve(); }
    b.mv=key; keep();
    return run().then(function(){ b.mv=null; }, function(e){ if(!(e && e.message==="tempo")) b.mv=null; throw e; });
  }
  function blNeed(s){ return s.out.length>0 || s.back.some(function(b){ return b.kind!=="defeito"; }); }
  function obsTxt(t){ return String(t).replace(/["\\]/g,"").replace(/[\u0000-\u001f\u2028\u2029]/g," ").slice(0,190); }
  function blPill(s){
    var b=s.bl; if(!b) return "";
    if(b.st==="ok") return '<span class="pill ok">Bling '+(b.num ? "nº "+b.num : "ok")+'</span>';
    if(b.st==="fila") return '<span class="pill off">Bling: na fila</span>';
    if(b.st==="cancelar") return '<span class="pill off">Bling: cancelando</span>';
    if(b.st==="cancelada") return '<span class="pill off">Bling: cancelada</span>';
    if(b.st==="erro") return '<span class="pill bad">Bling: erro</span>';
    if(b.st==="manual") return '<span class="pill warn">Bling: lançar à mão</span>';
    return "";
  }
  function blErr(r){
    var e=r && r.resposta && r.resposta.error; if(!e) return "Bling respondeu "+(r ? r.status : "?");
    var f=(e.fields||[]).map(function(x){ return x.msg || x.element; }).filter(Boolean).join("; ");
    return (e.description || e.message || e.type || "erro")+(f ? ": "+f : "");
  }
  function blBody(s){
    var d=iso(s.ts), itens=s.out.map(function(l){ return {produto:{id:BL.pid[l.sku]}, codigo:l.sku, descricao:l.label, unidade:"UN", quantidade:l.qty, valor:l.price}; });
    var out=s.t.out, frete=s.t.frete||0, D=r2(Math.min(out, (s.t.back||0)+(s.t.disc||0))), total=r2(out+frete-D);
    var P=[]; s.pays.forEach(function(p){ var v=p.m==="dinheiro" ? r2(p.v-(s.troco||0)) : p.v; if(v>0) P.push({m:p.m, v:v, parc:p.parc, code:p.code}); });
    // o que foi pago a mais que o pedido (vale-presente comprado junto) não entra no pedido
    var ex=r2(sum(P,function(p){ return p.v; })-total);
    for(var i=P.length-1;i>=0 && ex>0;i--){ var t=Math.min(P[i].v, ex); P[i].v=r2(P[i].v-t); ex=r2(ex-t); }
    var parc=P.filter(function(p){ return p.v>0; }).map(function(p){ return {dataVencimento:d, valor:p.v, formaPagamento:{id:FORMA[p.m]}, observacoes:p.m==="credito" && p.parc>1 ? p.parc+"x" : (p.m==="vale" ? p.code : "")}; });
    var ob="PDV Sôffi · venda nº "+s.n+" · caixa "+(String(s.key||"").split("-")[1]||"")+" · "+s.by+(s.canal==="whats" ? " · WhatsApp" : "")+(s.disc && s.t && s.t.disc ? " · desconto "+discTxt(s) : "");
    if(s.back.length) ob+=" · TROCA, voltou: "+s.back.map(function(x){ return x.label+" cód. "+x.sku+" R$ "+num(x.value)+(x.kind==="defeito" ? " (defeito, não volta ao estoque)" : ""); }).join("; ");
    s.pays.forEach(function(p){ if(p.m==="vale") ob+=" · vale usado "+p.code+" R$ "+num(p.v); });
    s.vps.forEach(function(v){ ob+=" · vale-presente vendido "+v.code+" R$ "+num(v.v)+" (fora do pedido)"; });
    var o={numeroLoja:s.key, data:d, dataSaida:d, contato:{id:CONSUMIDOR}, loja:{id:CANAL}, categoria:{id:CATEG}, itens:itens, parcelas:parc, observacoesInternas:ob};
    if(VEND[s.seller]) o.vendedor={id:VEND[s.seller]};
    if(D>0) o.desconto={valor:D, unidade:"REAL"};
    if(frete) o.transporte={frete:frete};
    return o;
  }
  // Entrada/saída avulsa no depósito Loja (só o que a ponte deixa: até 5 peças, observação começando por "PDV").
  function blMove(pid, op, q, txt){
    var steps=Promise.resolve(), left=q;
    while(left>0){ (function(n){ steps=steps.then(function(){ return bcall("post","estoques",{produto:{id:pid}, deposito:{id:LOJA}, operacao:op, quantidade:n, observacoes:obsTxt(txt)}).then(function(r){ if(r.status>=400) throw {bl:"Estoque: "+blErr(r)}; }); }); })(Math.min(5,left)); left-=5; }
    return steps;
  }
  function blPids(skus){
    var need=skus.filter(function(c,i){ return !BL.pid[c] && skus.indexOf(c)===i; });
    if(!need.length) return Promise.resolve();
    return bcall("get","produtos?"+need.map(function(c){ return "codigos[]="+encodeURIComponent(c); }).join("&")+"&criterio=5").then(function(r){
      ((r.resposta && r.resposta.data) || []).forEach(function(d){ setPid(String(d.codigo), d.id); });
      var miss=need.filter(function(c){ return !BL.pid[c]; })[0];
      if(miss) throw {bl:"Peça não existe no Bling: cód. "+miss};
    });
  }
  // Peça vendida que o Bling diz não ter: entra 1 na Loja (com o motivo) e sai na venda. Nunca fica negativo, nunca trava.
  function blFill(s, strict){
    var b=s.bl, q={}; s.out.forEach(function(l){ q[l.sku]=(q[l.sku]||0)+l.qty; });
    var skus=Object.keys(q);
    return bcall("get","estoques/saldos?"+skus.map(function(c){ return "idsProdutos[]="+BL.pid[c]; }).join("&")).then(function(r){
      var fis={}; ((r.resposta && r.resposta.data) || []).forEach(function(x){ var dep=(x.depositos||[]).filter(function(y){ return y.id===LOJA; })[0]; fis[String(x.produto.codigo)]=dep ? Math.max(strict ? Math.min(dep.saldoFisico, dep.saldoVirtual) : dep.saldoFisico, 0) : 0; });
      var chain=Promise.resolve();
      skus.forEach(function(c){
        var falta=q[c]-(fis[c]||0); if(falta<=0) return;
        var l=s.out.filter(function(x){ return x.sku===c; })[0], lib=l.nsBy || null;
        chain=chain.then(function(){
          return blMove(BL.pid[c], "E", falta, "PDV · "+(lib ? "liberada sem estoque · liberou "+lib : "sem estoque sem liberação")+" · venda nº "+s.n+" · caixa "+s.by)
            .then(function(){ (b.ent=b.ent||[]).push({sku:c, label:l.label, q:falta, lib:lib}); });
        });
      });
      return chain;
    });
  }
  // Uma venda por vez. Cada passo fica gravado, então se a internet cair ele continua de onde parou e não duplica.
  function blSend(s){
    var b=s.bl, backIn=s.back.map(function(x,i){ return {x:x, i:i}; }).filter(function(o){ return o.x.kind!=="defeito"; });
    var fail=function(e){ if(e && e.bl){ b.st="erro"; b.msg=e.bl; throw new Error("stop"); } throw e; };
    if(b.st==="cancelar"){
      var c=Promise.resolve();
      if(b.id && !b.undoOrd) c=c.then(function(){ return bcall("post","pedidos/vendas/"+b.id+"/estornar-estoque"); })
        .then(function(){ return bcall("patch","pedidos/vendas/"+b.id+"/situacoes/"+SIT_CANC); })
        .then(function(r){ if(r.status>=400 && !/mesma situa/i.test(blErr(r))) throw {bl:"Cancelar: "+blErr(r)}; b.undoOrd=true; keep(); });
      (b.bk||[]).forEach(function(i){ c=c.then(function(){ if((b.bkUndo=b.bkUndo||[]).indexOf(i)>=0) return; var x=s.back[i];
        return blPids([x.sku]).then(function(){ return mvOnce(b, "un"+i, "cancelamento da troca: saída da peça cód. "+x.sku, function(){ return blMove(BL.pid[x.sku], "S", 1, "PDV · troca nº "+s.n+" cancelada · peça sai de novo"); }); }).then(function(){ b.bkUndo.push(i); keep(); }); }); });
      return c.then(function(){ b.st="cancelada"; }).catch(fail);
    }
    var step=blPids(s.out.map(function(l){ return l.sku; }).concat(backIn.map(function(o){ return o.x.sku; })));
    if(s.out.length){
      step=step.then(function(){
        if(b.id) return;
        var look = b.sent ? bcall("get","pedidos/vendas?numerosLojas[]="+encodeURIComponent(s.key)) : Promise.resolve(null);
        return look.then(function(r){
          var f=r && r.resposta && r.resposta.data && r.resposta.data[0];
          if(f){ b.id=f.id; b.num=f.numero; return; }
          b.sent=true; keep();
          var cria=function(n){
            return bcall("post","pedidos/vendas", blBody(s)).then(function(r2_){
              var d=r2_.resposta && r2_.resposta.data;
              if(r2_.status<400 && d && d.id){ b.id=d.id; b.num=d.numero || ""; keep(); return; }
              // o Bling recusa o pedido inteiro quando falta saldo na Loja: entra a peça que falta (com o motivo) e tenta de novo
              if(r2_.status>=400 && JSON.stringify(r2_.resposta||"").indexOf("insuficiente")>=0 && n<2) return blFill(s, n===1).then(function(){ return cria(n+1); });
              throw {bl:blErr(r2_)};
            });
          };
          return cria(0);
        });
      }).then(function(){
        if(b.est) return;
        var low=function(r){ return r.status>=400 && JSON.stringify(r.resposta||"").indexOf("insuficiente")>=0; };
        var lanca=function(){ return bcall("post","pedidos/vendas/"+b.id+"/lancar-estoque/"+LOJA); };
        return lanca().then(function(r){ return low(r) ? blFill(s).then(lanca) : r; })
          .then(function(r){ return low(r) ? blFill(s, true).then(lanca) : r; })
          .then(function(r){
            // o Bling não baixa duas vezes o mesmo pedido: se responder que o estoque já foi lançado, está feito
            if(r.status>=400 && !/j[aá] possui estoque lan[cç]ado|estoque j[aá] foi lan[cç]ado/i.test(blErr(r))) throw {bl:"Estoque: "+blErr(r)};
            b.est=true; keep();
          });
      }).then(function(){
        return bcall("patch","pedidos/vendas/"+b.id+"/situacoes/"+SIT_OK).then(function(r){ if(r.status>=400 && !/mesma situa/i.test(blErr(r))) throw {bl:"Situação: "+blErr(r)}; });
      });
    }
    backIn.forEach(function(o){
      step=step.then(function(){
        if((b.bk=b.bk||[]).indexOf(o.i)>=0) return;
        return mvOnce(b, "bk"+o.i, "troca: entrada da peça cód. "+o.x.sku, function(){ return blMove(BL.pid[o.x.sku], "E", 1, "PDV · troca · venda nº "+s.n+" · peça volta ao estoque · caixa "+s.by); }).then(function(){ b.bk.push(o.i); keep(); });
      });
    });
    return step.then(function(){
      b.st="ok"; b.at=Date.now(); b.msg="";
    }).catch(fail);
  }
  function blQueue(){
    var out=[]; allCx().forEach(function(k){ if(!mine(k)) return; k.sales.forEach(function(s){ if(s.bl && (s.bl.st==="fila" || s.bl.st==="cancelar")) out.push({k:k, s:s}); }); });
    var late=function(x){ var b=x.s.bl; return ((b.tries||0)+(b.net||0))>=2 ? 1e13 : 0; };
    return out.sort(function(a,b){ return (a.s.ts+late(a))-(b.s.ts+late(b)); });
  }
  function pump(){
    if(DUP || BL.busy || !ponte()) { blFoot(); return; }
    var q=blQueue(); if(!q.length){ blFoot(); return; }
    var x=q[0]; BL.busy=true; BL.cur=x.k.id; blFoot();
    blSend(x.s).catch(function(e){
      if(e && e.message==="stop") return;                     // erro do Bling já gravado na venda
      var b=x.s.bl;
      if(e && e.message==="recusa"){ b.tries=(b.tries||0)+1; if(b.tries>=8){ b.st="erro"; b.msg="A ponte recusou este envio. Avise o Denis."; b.tries=0; return; } return "net"; }
      b.net=(b.net||0)+1; BL.down=Date.now(); return "net";   // sem internet, Bling ocupado ou fora do ar: fica guardada e tenta de novo, sem limite
    }).then(function(net){
      BL.busy=false; if(net!=="net") BL.down=0; save("cx-"+x.k.id); blFoot();
      if(["day","admin","cash"].indexOf(UI.view)>=0){ var a=document.activeElement; if(!(a && (a.tagName==="INPUT"))) go(UI.view, true); }
      if(net==="net") setTimeout(pump, (x.s.bl.net||0)>4 ? 60000 : 15000); else setTimeout(pump, 400);
    });
  }
  // Venda com erro tenta de novo sozinha uma vez por dia (ao abrir o aplicativo ou entrar), sem depender da retaguarda.
  function blAuto(){
    var d=iso(Date.now()), any=false;
    allCx().forEach(function(k){ if(!mine(k)) return; var ch=false; k.sales.forEach(function(s){ var b=s.bl; if(b && b.st==="erro" && b.auto!==d && Date.now()-s.ts<3*DAY){ b.auto=d; b.st = s.canceled ? "cancelar" : "fila"; b.tries=0; b.net=0; ch=true; } }); if(ch){ save("cx-"+k.id); any=true; } });
    if(any) setTimeout(pump, 200);
  }
  function blFoot(){
    var el=$("bl-foot"); if(!el) return;
    if(!ponte()){ el.textContent="Bling: este computador ainda não está ligado. · versão "+VERSION; return; }
    var q=blQueue().length, er=0; allCx().forEach(function(k){ k.sales.forEach(function(s){ if(s.bl && s.bl.st==="erro") er++; }); });
    var now=Date.now(); if(!BL.lsAt || now-BL.lsAt>300000){ BL.lsAt=now; BL.lsN=lsSize(); }
    el.textContent = "Bling: ligado"+(q ? " · "+plural(q,"venda","vendas")+" na fila" : " · tudo enviado")+(er ? " · "+plural(er,"erro","erros") : "")+(navigator.onLine===false ? " · sem internet" : (q && BL.down && Date.now()-BL.down<180000 ? " · Bling sem resposta: as vendas ficam guardadas e vão sozinhas" : ""))+" · versão "+VERSION
      +(LSFAIL ? " · ATENÇÃO: este computador não conseguiu gravar. Avise o Denis agora." : (BL.lsN>3500000 ? " · memória do computador quase cheia: avise o Denis" : ""));
    el.style.color = LSFAIL ? "#b42318" : "";
  }
  // Total da loja no Bling (os dois caixas juntos). Só busca quando a tela do caixa ou da retaguarda aparece, no máximo a cada 5 minutos.
  function blDayMaybe(){ var now=Date.now(); if(!ponte() || (BL.dayTry && now-BL.dayTry<300000)) return; BL.dayTry=now; blDay(); }
  function blDay(){
    if(!ponte()) return;
    var d=iso(Date.now()), tot=0, n=0;
    (function page(pg){
      return bcall("get","pedidos/vendas?idLoja="+CANAL+"&dataInicial="+d+"&dataFinal="+d+"&limite=100&pagina="+pg).then(function(r){
        var L=(r.resposta && r.resposta.data) || [];
        L.forEach(function(o){ if(o.situacao && o.situacao.id===SIT_CANC) return; tot=r2(tot+(o.total||0)); n++; });
        if(L.length===100 && pg<20) return page(pg+1);
      });
    })(1).then(function(){ BL.day={d:d, at:Date.now(), total:tot, n:n}; if(UI.view==="admin") renderToday(); if(UI.view==="cash") renderCash(); }).catch(function(){});
  }
  function blDayText(){ var x=BL.day; return x && x.d===iso(Date.now()) ? "Loja inteira no Bling: "+brl(x.total)+" · "+plural(x.n,"venda","vendas")+" · "+ft(x.at) : (ponte() ? "" : ""); }
  function renderBling(){
    var rows=[]; allCx().forEach(function(k){ k.sales.forEach(function(s){ if(s.bl && ["fila","erro","manual","cancelar"].indexOf(s.bl.st)>=0 && !(s.canceled && s.bl.st==="manual")) rows.push({k:k, s:s}); }); });
    rows.sort(function(a,b){ return b.s.ts-a.s.ts; });
    $("bl-n").textContent = rows.length ? plural(rows.length,"pendente","pendentes") : "";
    var nErr=rows.filter(function(x){ return x.s.bl.st==="erro" && mine(x.k); }).length;
    $("ad-bl").innerHTML = rows.length ? (nErr>1 ? '<div class="kv-row"><span>'+nErr+' com erro</span><b><button type="button" class="sm line" data-blretry="*">Tentar todas de novo</button></b></div>' : '') + rows.map(function(x){
      var s=x.s, b=s.bl, why = b.st==="manual" ? (s.back.length ? "troca" : "vale-presente")+": lançar à mão no Bling" : b.st==="erro" ? b.msg+(mine(x.k) ? "" : " · Para tentar de novo: abrir o PDV no computador do "+cxName(x.k)+".") : b.st==="cancelar" ? "cancelando" : "na fila";
      return '<div class="kv-row"><span>nº '+s.n+' · '+fdt(s.ts)+' · '+esc(s.seller)+' · '+brl(Math.max(s.t.due,0))+'<span class="sub" style="display:block">'+esc(why||"")+'</span></span>'+
        (b.st==="erro" && mine(x.k) ? '<b><button type="button" class="sm line" data-blretry="'+esc(s.key)+'">Tentar de novo</button></b>' : '<b></b>')+'</div>';
    }).join("") : '<p class="none">'+(ponte() ? "Tudo enviado ao Bling." : "Este computador ainda não está ligado ao Bling.")+'</p>';
  }
  $("ad-bl").addEventListener("click", function(e){
    var b=e.target.closest("[data-blretry]"); if(!b) return;
    allCx().forEach(function(k){ if(!mine(k)) return; k.sales.forEach(function(s){ if((b.dataset.blretry==="*" || s.key===b.dataset.blretry) && s.bl && s.bl.st==="erro"){ s.bl.st = s.canceled ? "cancelar" : "fila"; s.bl.msg=""; s.bl.tries=0; s.bl.net=0; save("cx-"+k.id); } }); });
    renderBling(); pump();
  });
  // Ativação: o endereço e a chave da ponte ficam cifrados no site. O código de ativação abre e guarda neste computador.
  function b64(s){ var bin=atob(s), a=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return a; }
  function activate(code){
    if(!PONTE_ENC || !window.crypto || !crypto.subtle) return Promise.reject(new Error("x"));
    var enc=new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey"]).then(function(km){
      return crypto.subtle.deriveKey({name:"PBKDF2", salt:b64(PONTE_ENC.s), iterations:PONTE_ENC.n, hash:"SHA-256"}, km, {name:"AES-GCM", length:256}, false, ["decrypt"]);
    }).then(function(key){ return crypto.subtle.decrypt({name:"AES-GCM", iv:b64(PONTE_ENC.iv)}, key, b64(PONTE_ENC.ct)); })
      .then(function(buf){ var o=JSON.parse(new TextDecoder().decode(buf)); if(!o.u || !o.k) throw new Error("x"); lsSet("ponte", o); });
  }
  function renderAct(){ var on=!!ponte(); $("act-open").hidden = on || !PONTE_ENC || !$("act-card").hidden; if(on) $("act-card").hidden=true; blFoot(); }
  $("act-open").addEventListener("click", function(){ $("act-card").hidden=false; renderAct(); $("act-code").focus(); });
  function actGo(){
    var er=$("act-err"), code=$("act-code").value.trim().toUpperCase(); if(!code) return;
    er.hidden=true; $("act-ok").disabled=true;
    activate(code).then(function(){ $("act-code").value=""; $("act-ok").disabled=false; renderAct(); location.reload(); },
      function(){ $("act-ok").disabled=false; er.textContent="Código errado."; er.hidden=false; });
  }
  $("act-ok").addEventListener("click", actGo);
  $("act-code").addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); actGo(); } });

  function renderAdminPeriod(){
    var P=UI.ap || (UI.ap=newPeriod()); renderPeriod("ap", P);
    var A=periodAgg(P);
    $("ap-fat").textContent = brl(A.fat);
    $("ap-sub").textContent = plural(A.n,"venda","vendas")+" · "+plural(A.pecas,"peça","peças")+(A.n ? " · ticket médio "+brl(r2(A.fat/A.n)) : "");
    var pay = row("Pix", brl(A.by.pix)) + row("Débito", brl(A.by.debito)) + row("Crédito", brl(A.by.credito));
    Object.keys(A.parc).sort(function(x,y){ return x-y; }).forEach(function(n){ pay += row("  · crédito em "+n+"x", brl(A.parc[n])); });
    pay += row("Dinheiro", brl(A.by.dinheiro)) + row("Link de pagamento", brl(A.by.link));
    if(A.vale) pay += row("Pago com vale-presente (não entra no faturamento)", brl(A.vale));
    $("ap-pay").innerHTML = pay;
    $("ap-canal").innerHTML = row("Loja", brl(A.loja)) + row("WhatsApp · "+plural(A.nWhats,"venda","vendas"), brl(A.whats));
    $("ap-rank").innerHTML = rankHTML(A);
    $("ap-pecas").innerHTML = piecesHTML(A, 10);
    $("ap-extra").innerHTML = row("Trocas", String(A.trocas)) + row("Descontos · "+A.discN, A.discV ? "− "+brl(A.discV) : brl(0), !!A.discV) +
      row("Vendas canceladas · "+A.canc, brl(A.cancV), !!A.canc) + row("Vale-presente vendido", brl(A.vpSold));
    A.discs.sort(function(x,y){ return y.ts-x.ts; });
    $("ap-disc").innerHTML = A.discs.length ? A.discs.map(function(s){
      return '<div class="kv-row"><span>'+discPct(s)+'% · '+esc((s.disc.emp?"Funcionária: ":"")+s.disc.why)+'<span class="sub" style="display:block">venda nº '+s.n+' · '+fdt(s.ts)+' · '+esc(s.seller)+' · caixa '+esc(s.by)+(s.disc.by?' · autorizou '+esc(s.disc.by):'')+'</span></span><b class="neg">− '+brl(s.t.disc)+'</b></div>';
    }).join("") : '<p class="none">Nenhum desconto neste período.</p>';
    A.chg.sort(function(x,y){ return y.ts-x.ts; });
    $("ap-chg").innerHTML = A.chg.length ? A.chg.map(function(s){ var c=s.chg[s.chg.length-1];
      return '<div class="kv-row"><span>Venda nº '+s.n+' · '+fdt(s.ts)+'<span class="sub" style="display:block">de '+esc(s.chg[0].from)+' para '+esc(s.seller)+' · autorizou '+esc(c.by)+' às '+ft(c.at)+'</span></span><b>'+brl(Math.max(s.t.due,0))+'</b></div>';
    }).join("") : '<p class="none">Nenhuma troca de vendedora neste período.</p>';
    A.ns.sort(function(x,y){ return y.s.ts-x.s.ts; });
    $("ns-n").textContent = A.nsN ? plural(A.nsN,"peça","peças") : "";
    $("ad-ns").innerHTML = A.ns.length ? A.ns.map(function(x){
      return '<div class="kv-row"><span>'+esc(x.l.label)+'<span class="sub" style="display:block">cód. '+esc(x.l.sku)+' · venda nº '+x.s.n+' · '+fdt(x.s.ts)+' · liberou '+esc(x.l.nsBy)+'</span></span><b>'+plural(x.l.ns,"peça","peças")+'</b></div>';
    }).join("") : '<p class="none">Nenhuma peça vendida sem estoque neste período.</p>';
  }
  bindPeriod("rk", function(){ return UI.rk || (UI.rk=newPeriod()); }, renderRank);
  bindPeriod("pc", function(){ return UI.pc || (UI.pc=newPeriod()); }, renderPecas);
  bindPeriod("ap", function(){ return UI.ap || (UI.ap=newPeriod()); }, renderAdminPeriod);

  function expected(st, id){ return id==="dinheiro" ? st.drawer : st.by[id]; }
  function diffText(diffs){
    return CONF.filter(function(c){ return diffs && diffs[c.id]; }).map(function(c){ var d=diffs[c.id]; return c.nome+(d>0?" sobra ":" falta ")+brl(Math.abs(d)); }).join(" · ");
  }
  // O que o Denis precisa ver de um caixa. Vai no relatório do fechamento e na retaguarda.
  function flagsOf(k, st){
    var F=[];
    if(k.expFloat!==null && k.expFloat!==undefined && r2(k.float-k.expFloat)!==0){
      var od=r2(k.float-k.expFloat);
      F.push({txt:"Abertura com diferença · abriu com "+brl(k.float)+", tinha ficado "+brl(k.expFloat), val:(od>0?"sobra ":"falta ")+brl(Math.abs(od)), neg:true});
    }
    if(k.openNote) F.push({txt:"Abertura: o dinheiro não batia · sistema "+brl(k.float)+", contou "+brl(k.openNote.counted), val:(k.openNote.counted>k.float?"sobra ":"falta ")+brl(Math.abs(r2(k.openNote.counted-k.float))), neg:true});
    k.sales.forEach(function(s){ if(s.canceled) return; s.out.forEach(function(l){ if(l.ns) F.push({txt:"Vendida sem estoque · "+l.label+" · cód. "+l.sku+" · nº "+s.n+" · liberou "+l.nsBy, val:plural(l.ns,"peça","peças"), neg:true}); });
      ((s.bl && s.bl.ent) || []).forEach(function(e){ if(!e.lib) F.push({txt:"Vendida sem estoque SEM liberação · "+e.label+" · cód. "+e.sku+" · nº "+s.n, val:plural(e.q,"peça","peças"), neg:true}); });
      ((s.bl && s.bl.doubt) || []).forEach(function(t){ F.push({txt:"Conferir no Bling · nº "+s.n+" · "+t, val:"conferir", neg:true}); }); });
    st.discs.forEach(function(s){ F.push({txt:"Desconto "+discTxt(s)+" · nº "+s.n+" · "+s.seller, val:"− "+brl(s.t.disc), neg:true}); });
    k.sales.forEach(function(s){ if(!s.canceled && s.chg && s.chg.length){ var c=s.chg[s.chg.length-1]; F.push({txt:"Vendedora trocada · nº "+s.n+" · de "+s.chg[0].from+" para "+s.seller+" · autorizou "+c.by, val:"trocada", neg:true}); } });
    st.refunds.forEach(function(s){ F.push({txt:"Dinheiro devolvido (defeito) · nº "+s.n+" · "+MNAME[s.refund.m], val:"− "+brl(s.refund.v), neg:true}); });
    k.sales.forEach(function(s){
      if(s.canceled) return;
      s.vps.forEach(function(v){ F.push({txt:"Vale-presente vendido · "+v.code+" · nº "+s.n, val:brl(v.v)}); });
      s.pays.forEach(function(p){ if(p.m==="vale") F.push({txt:"Vale-presente usado · "+p.code+" · nº "+s.n, val:brl(p.v)}); });
    });
    st.canc.forEach(function(s){ F.push({txt:"Venda cancelada · nº "+s.n+" · "+s.seller+" · "+s.canceled.why+" · por "+(s.canceled.by||"caixa")+" às "+ft(s.canceled.at), val:brl(Math.max(s.t.due,0)), neg:true}); });
    if(k.tries.length){ var l=k.tries[k.tries.length-1]; F.push({txt:"Tentou fechar com diferença · "+plural(k.tries.length,"vez","vezes")+" · última às "+ft(l.at), val:diffText(l.diffs), neg:true}); }
    if(k.closed && k.closed.forced) F.push({txt:(k.closed.forced.semConf ? "Fechado pela retaguarda sem conferência · " : "Fechado pela retaguarda com diferença · ")+k.closed.forced.why, val:diffText(k.closed.forced.diffs), neg:true});
    return F;
  }

  /* ---------- busca ---------- */
  function search(q, max){
    var t = norm(q).split(/\s+/).filter(Boolean);
    if(!t.length) return [];
    var hits = CATALOG.filter(function(p){ return t.every(function(w){ return p.k.indexOf(w)>=0; }); });
    hits.sort(function(a,b){ return (b.sku.indexOf(t[0])===0) - (a.sku.indexOf(t[0])===0); });
    return hits.slice(0, max||8);
  }
  function resHTML(list, attr){
    return list.map(function(p){
      return '<button type="button" class="res" '+attr+'="'+esc(p.sku)+'"><span><b>'+esc(p.label)+'</b><span class="sub" style="display:block">cód. '+esc(p.sku)+'</span></span><span class="price">'+brl(p.preco)+'</span></button>';
    }).join("");
  }
  function renderResults(){
    var q = $("q").value.trim(), box = $("results");
    if(!q){ box.innerHTML=""; return; }
    var hits = search(q);
    box.innerHTML = hits.length ? resHTML(hits,"data-add") : '<p class="none">Não achei essa peça.</p>';
  }
  function renderBResults(){
    var q = $("bq").value.trim(), box = $("bresults");
    if(!q){ box.innerHTML=""; return; }
    var hits = search(q, 6);
    box.innerHTML = hits.length ? resHTML(hits,"data-badd") : '<p class="none">Não achei essa peça.</p>';
  }

  /* ---------- carrinho ---------- */
  function discPct(s){ return s.t && s.t.out ? Math.round(s.t.disc/s.t.out*100) : 0; }
  function discTxt(s){ return discPct(s)+"% · "+(s.disc.emp ? "Funcionária: " : "")+s.disc.why+(s.disc.by ? " · autorizou "+s.disc.by : ""); }
  function changed(){ var c=UI.cart; c.pays=[]; hideErr(); renderSell(); }
  function addOut(p){
    var c=UI.cart, ex=c.out.filter(function(it){ return it.p.sku===p.sku; })[0];
    if(ex) ex.qty++; else { ex={id:UI.uid++, p:p, qty:1, rel:null, chk:null}; c.out.push(ex); }
    UI.ns=null; renderNs(); changed(); checkItem(ex);
  }
  // Confere no Bling, por trás, o preço e o estoque da Loja. A peça entra na hora; o aviso chega depois.
  function checkItem(it){
    if(!ponte() || (it.chk && it.chk.st==="wait")) return;
    it.chk={st:"wait"};
    var sku=it.p.sku, pid=BL.pid[sku];
    function apply(d, row){
      if(typeof d.preco==="number" && d.preco>0 && d.preco!==it.p.preco){ it.p={sku:it.p.sku, nome:it.p.nome, label:it.p.label, preco:d.preco, k:it.p.k}; UI.cart.pays=[]; }
      var dep=((row && row.depositos)||[]).filter(function(x){ return x.id===LOJA; })[0];
      it.chk={st:"ok", loja:dep ? dep.saldoVirtual : 0}; if(UI.view==="sell") renderSell();
    }
    function two(){
      return bcall("get","produtos?codigos[]="+encodeURIComponent(sku)+"&criterio=5").then(function(r){
        var d=r.resposta && r.resposta.data && r.resposta.data[0];
        if(!d){ it.chk={st:"nf"}; renderSell(); return; }
        setPid(sku, d.id);
        return bcall("get","estoques/saldos?idsProdutos[]="+d.id).then(function(x){ apply(d, (x.resposta && x.resposta.data && x.resposta.data[0]) || {}); });
      });
    }
    (pid ? bcall("item", String(pid)).then(function(r){
      var R=r.resposta||{}, d=R.p && R.p.data && R.p.data[0], row=R.s && R.s.data && R.s.data[0];
      if(r.status>=400 || !d || String(d.codigo)!==sku || !row) return two();
      apply(d, row);
    }, function(){ return two(); }) : two()).catch(function(){ it.chk={st:"off"}; if(UI.view==="sell") renderSell(); });
  }
  function lacking(){ return UI.cart.out.filter(function(it){ return it.chk && it.chk.st==="ok" && it.chk.loja<it.qty && !it.rel; })[0] || null; }
  function renderNs(){
    var it=UI.ns && UI.cart.out.filter(function(x){ return x.p.sku===UI.ns; })[0]; $("ns-box").hidden=!it; $("ns-err").hidden=true;
    if(!it){ $("ns-pw").value=""; return; }
    $("ns-t").textContent = it.p.label+": sem estoque na Loja (o Bling tem "+(it.chk ? it.chk.loja : 0)+").";
  }
  $("ns-no").addEventListener("click", function(){ var c=UI.cart; c.out=c.out.filter(function(x){ return x.p.sku!==UI.ns; }); UI.ns=null; renderNs(); changed(); $("q").focus(); });
  function nsOk(){
    var it=UI.ns && UI.cart.out.filter(function(x){ return x.p.sku===UI.ns; })[0], m=liberaBy($("ns-pw").value), er=$("ns-err"); if(!it) return;
    if(!m){ er.textContent="Senha errada."; er.hidden=false; return; }
    it.rel={by:m.nome}; UI.ns=null; renderNs(); hideErr(); renderSell(); $("q").focus();
  }
  $("ns-ok").addEventListener("click", nsOk);
  $("ns-pw").addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); nsOk(); } });
  function renderOut(){
    var c=UI.cart, until=fd(plus3m(Date.now()));
    $("out").innerHTML = c.out.map(function(it){
      return '<div class="it"><div class="it-main"><div class="it-name">'+esc(it.p.label)+'<span class="sub">cód. '+esc(it.p.sku)+' · '+brl(it.p.preco)+(it.chk && it.chk.st==="ok" ? ' · Loja: '+it.chk.loja : '')+'</span>'+(it.chk && it.chk.st==="nf" ? '<span><span class="pill bad">não existe no Bling</span></span>' : '')+(!it.rel && it.chk && it.chk.st==="ok" && it.chk.loja<it.qty ? '<span><span class="pill bad">sem estoque na Loja</span></span>' : '')+(it.rel ? '<span><span class="pill warn">liberada sem estoque · '+esc(it.rel.by)+'</span></span>' : '')+'</div>'+
        '<div class="it-r"><div class="qty"><button type="button" data-q="-1" data-id="'+it.id+'" aria-label="Tirar uma">−</button><span>'+it.qty+'</span>'+
        '<button type="button" data-q="1" data-id="'+it.id+'" aria-label="Pôr mais uma">+</button></div><span class="price">'+brl(r2(it.p.preco*it.qty))+'</span></div></div></div>';
    }).join("") + c.vps.map(function(v){
      return '<div class="it"><div class="it-main"><div class="it-name">Vale-presente<span class="sub">vale até '+until+'</span></div>'+
        '<div class="it-r"><span class="price">'+brl(v.v)+'</span><button type="button" class="x" data-vx="'+v.id+'" aria-label="Tirar o vale-presente">×</button></div></div></div>';
    }).join("");
  }
  function renderBack(){
    var c=UI.cart, t=totals(c);
    $("back-open").hidden = c.backOpen;
    $("back-body").hidden = !c.backOpen;
    document.querySelectorAll("#back-mode button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.m===c.backMode)); });
    $("back-hint").textContent = c.backMode==="troca" ? "A peça volta para o estoque da Loja pelo preço da loja." : "A peça com defeito não volta para o estoque. A cliente leva outra peça de valor igual ou maior.";
    $("back").innerHTML = c.back.map(function(b){
      var chips = b.kind==="troca" ? '<div class="chips" role="group" aria-label="Motivo">'+REASONS.map(function(r){ return '<button type="button" class="chip" data-reason="'+esc(r)+'" data-id="'+b.id+'" aria-pressed="'+(b.reason===r)+'">'+esc(r)+'</button>'; }).join("")+'</div>' : "";
      var tag = b.kind==="defeito" ? '<span class="pill warn">defeito · não volta ao estoque</span>' : '<span class="pill ok">troca · volta ao estoque</span>';
      return '<div class="it"><div class="it-main"><div class="it-name">'+esc(b.label)+'<span class="sub">cód. '+esc(b.sku)+'</span></div>'+
        '<div class="it-r"><span class="price neg">− '+brl(b.value)+'</span><button type="button" class="x" data-bx="'+b.id+'" aria-label="Tirar esta peça">×</button></div></div>'+
        chips+'<div class="tags">'+tag+'</div></div>';
    }).join("");
  }
  function lowMsg(c, t){
    return c.vales.length ? "O vale-presente tem que ser usado inteiro. Escolha mais "+brl(-t.due)+" em peças."
      : "A troca tem que ser de valor igual ou maior. Escolha mais "+brl(-t.due)+" em peças.";
  }
  function renderVales(){
    $("vales").innerHTML = UI.cart.vales.map(function(v){
      return '<div class="payrow"><span class="nm">'+esc(v.code)+'<span class="sub" style="display:block;font-weight:400">vale até '+fd(v.until)+'</span></span><b class="price">Crédito '+brl(v.saldo)+'</b>'+
        '<button type="button" class="x" data-valx="'+esc(v.code)+'" aria-label="Tirar este vale">×</button></div>';
    }).join("");
  }
  function renderSum(){
    var c=UI.cart, t=totals(c), rows="";
    rows += '<div class="kv-row"><span>Compra'+(t.nOut?" · "+plural(t.nOut,"peça","peças"):"")+'</span><b>'+brl(t.out)+'</b></div>';
    if(t.vp) rows += '<div class="kv-row"><span>Vale-presente</span><b>'+brl(t.vp)+'</b></div>';
    if(t.frete) rows += '<div class="kv-row"><span>Frete</span><b>'+brl(t.frete)+'</b></div>';
    if(c.back.length) rows += '<div class="kv-row"><span>'+(t.hasDef && c.back.length===1 ? "Defeito" : "Troca")+' · '+plural(c.back.length,"peça","peças")+'</span><b class="neg">− '+brl(t.back)+'</b></div>';
    if(t.disc) rows += '<div class="kv-row"><span>Desconto '+(t.out?Math.round(t.disc/t.out*100):0)+'% · '+esc((c.disc.emp?"Funcionária: ":"")+c.disc.why)+'</span><b class="neg">− '+brl(t.disc)+'</b></div>';
    c.vales.forEach(function(v){ rows += '<div class="kv-row"><span>Crédito do vale '+esc(v.code)+'</span><b class="neg">− '+brl(v.saldo)+'</b></div>'; });
    $("sum").innerHTML = rows;
    var lbl=$("due-lbl"), n=$("due");
    n.classList.toggle("back", t.due<0);
    if(t.due<0){ lbl.textContent = c.vales.length ? "Sobra no vale" : "Falta em peças"; n.textContent=brl(-t.due); }
    else { lbl.textContent = c.vales.length ? "Falta pagar" : "Total"; n.textContent=brl(t.due); }
    var over=$("over");
    if(t.due<0){
      over.innerHTML = '<div class="box warn"><p class="t">'+lowMsg(c, t)+'</p></div>'; over.hidden=false;
    } else { over.hidden=true; over.innerHTML=""; }
    $("disc-open").textContent = c.disc ? "Mudar o desconto" : "Desconto";
    $("disc-open").hidden = !$("disc-box").hidden;
    var has = c.out.length || c.vps.length || c.back.length;
    $("pay-box").hidden = !!has && !(t.due>0);
    $("finish").textContent = c.back.length ? "Finalizar troca" : "Finalizar venda";
  }
  function renderSellers(){
    var c=UI.cart;
    $("sellers").innerHTML = sellers().map(function(x){ return '<button type="button" class="chip" data-v="'+esc(x)+'" aria-pressed="'+(c.seller===x)+'">'+esc(x)+'</button>'; }).join("");
    document.querySelectorAll("#canal button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.c===c.canal)); });
    $("frete-box").hidden = c.canal!=="whats";
  }
  function renderPays(){
    var c=UI.cart, t=totals(c), rest=r2(t.due-t.paid);
    $("paybtns").innerHTML = METHODS.filter(function(m){ return m.id!=="link" || c.canal==="whats"; }).map(function(m){ return '<button type="button" class="pay" data-m="'+m.id+'">'+m.nome+'</button>'; }).join("");
    $("pays").innerHTML = c.pays.map(function(p){
      var extra = p.m==="credito" ? '<select data-parc="'+p.id+'" aria-label="Parcelas">'+[1,2,3,4,5,6].map(function(k){ return '<option value="'+k+'"'+(p.parc===k?" selected":"")+'>'+k+'x</option>'; }).join("")+'</select>' : "";
      var nm = p.m==="vale" ? "Vale "+esc(p.code) : MNAME[p.m];
      var inp = p.m==="vale" ? '<b class="price">'+brl(p.v)+'</b>' : '<input class="field" type="text" inputmode="decimal" value="'+num(p.v)+'" data-pv="'+p.id+'" aria-label="Valor em '+MNAME[p.m]+'">';
      return '<div class="payrow"><span class="nm">'+nm+'</span>'+extra+inp+'<button type="button" class="x" data-px="'+p.id+'" aria-label="Tirar este pagamento">×</button></div>';
    }).join("");
    var st=$("pay-status");
    if(!c.pays.length){ st.hidden=true; }
    else {
      st.hidden=false;
      if(rest>0){ st.className="verdict wait"; st.textContent="Falta "+brl(rest); }
      else if(t.troco>0 && t.cash>=t.troco){ st.className="verdict ok"; st.textContent="Troco "+brl(t.troco); }
      else if(t.troco>0){ st.className="verdict no"; st.textContent="Passou "+brl(t.troco)+" do total. Acerte os valores."; }
      else { st.className="verdict ok"; st.textContent="Pagamento completo"; }
    }
  }
  function renderSell(){ renderOut(); renderBack(); renderSum(); renderSellers(); renderVales(); renderPays(); }

  function showErr(m){ var e=$("err"); e.textContent=m; e.hidden=false; }
  function hideErr(){ $("err").hidden=true; }

  /* ---------- eventos: vender ---------- */
  $("q").addEventListener("input", renderResults);
  $("q").addEventListener("keydown", function(e){
    if(e.key!=="Enter") return;
    var v=$("q").value.trim(), hits = search(v);
    var exact = hits.filter(function(p){ return p.sku===v; })[0] || (hits.length===1 ? hits[0] : null);
    if(exact){ e.preventDefault(); addOut(exact); $("q").value=""; renderResults(); return; }
    if(!hits.length && /^\d{5,}$/.test(v) && ponte()){
      e.preventDefault(); $("results").innerHTML='<p class="none">Procurando no Bling…</p>';
      bcall("get","produtos?codigos[]="+v+"&criterio=5").then(function(r){
        var d=r.resposta && r.resposta.data && r.resposta.data[0];
        if(!d || $("q").value.trim()!==v){ renderResults(); return; }
        var nome=clean(String(d.nome).replace(/Tamanhos?:/i," ")), p={sku:String(d.codigo), nome:nome, label:nome, preco:d.preco, k:norm(d.codigo+" "+nome)};
        CATALOG.push(p); setPid(p.sku, d.id); addOut(p); $("q").value=""; renderResults();
      }).catch(function(){ renderResults(); });
    }
  });
  $("results").addEventListener("click", function(e){
    var b=e.target.closest("[data-add]"); if(!b) return;
    addOut(bySku(b.dataset.add)); $("q").value=""; renderResults(); $("q").focus();
  });
  $("out").addEventListener("click", function(e){
    var c=UI.cart, b=e.target.closest("[data-q]"), v=e.target.closest("[data-vx]");
    if(v){ c.vps=c.vps.filter(function(x){ return x.id!==+v.dataset.vx; }); changed(); return; }
    if(!b) return;
    var it=c.out.filter(function(x){ return x.id===+b.dataset.id; })[0]; if(!it) return;
    if(+b.dataset.q>0){ addOut(it.p); return; }
    if(UI.ns===it.p.sku){ UI.ns=null; renderNs(); }
    it.qty -= 1; if(it.qty<=0) c.out = c.out.filter(function(x){ return x!==it; });
    changed();
  });
  $("vp-open").addEventListener("click", function(){ $("vp-box").hidden=!$("vp-box").hidden; if(!$("vp-box").hidden) $("vp-v").focus(); });
  $("vp-ok").addEventListener("click", function(){
    var v=money($("vp-v").value);
    if(v===null || v<=0){ showErr("Digite o valor do vale-presente."); return; }
    UI.cart.vps.push({id:UI.uid++, v:v}); $("vp-v").value=""; $("vp-box").hidden=true; changed();
  });

  $("back-open").addEventListener("click", function(){ UI.cart.backOpen=true; renderSell(); $("bq").focus(); });
  $("back-close").addEventListener("click", function(){ var c=UI.cart; c.backOpen=false; c.back=[]; $("bq").value=""; renderBResults(); changed(); });
  $("back-mode").addEventListener("click", function(e){ var b=e.target.closest("button"); if(!b) return; UI.cart.backMode=b.dataset.m; renderSell(); $("bq").focus(); });
  $("bq").addEventListener("input", renderBResults);
  $("bresults").addEventListener("click", function(e){
    var b=e.target.closest("[data-badd]"); if(!b) return;
    var p=bySku(b.dataset.badd), c=UI.cart, kind=c.backMode; $("bq").value=""; renderBResults();
    c.back.push({id:UI.uid++, sku:p.sku, label:p.label, value:p.preco, kind:kind, reason:kind==="defeito"?"Defeito":null});
    changed();
  });
  $("back").addEventListener("click", function(e){
    var c=UI.cart, t=e.target, b;
    if((b=t.closest("[data-reason]"))){ c.back.filter(function(x){ return x.id===+b.dataset.id; })[0].reason=b.dataset.reason; hideErr(); renderSell(); return; }
    if((b=t.closest("[data-bx]"))){ c.back=c.back.filter(function(x){ return x.id!==+b.dataset.bx; }); changed(); }
  });

  $("disc-open").addEventListener("click", function(){ if(!UI.cart.disc) discKind("cli"); $("disc-box").hidden=false; $("disc-open").hidden=true; $("disc-v").focus(); });
  $("disc-ok").addEventListener("click", function(){
    var raw=$("disc-v").value.trim(), t=totals(UI.cart), max=r2(t.out*DISC_MAX), emp=UI.discEmp, w=$("disc-why").value.trim();
    var v = /%\s*$/.test(raw) ? (function(p){ return p===null ? null : r2(t.out*p/100); })(money(raw.replace("%",""))) : money(raw);
    if(!(t.out>0)){ showErr("Escolha a peça primeiro."); return; }
    if(v===null || v<=0){ showErr("Digite o valor do desconto."); return; }
    if(v>max){ showErr("Esse desconto não pode. Fale com a retaguarda."); return; }
    if(!w){ showErr(emp ? "Escreva o nome da funcionária." : "Escreva o motivo do desconto."); return; }
    var g=liberaBy($("disc-pw").value);
    if(!g){ showErr("Senha errada. O desconto só entra com a senha da gerente."); return; }
    UI.cart.disc={v:v, why:w, emp:!!emp, by:g.nome}; $("disc-pw").value=""; $("disc-box").hidden=true; changed();
  });
  function discKind(k){ UI.discEmp = k==="func"; [].forEach.call($("disc-kind").children, function(b){ b.setAttribute("aria-pressed", String(b.dataset.k===k)); });
    $("disc-why").placeholder = UI.discEmp ? "Nome da funcionária" : "Motivo";
    if(UI.discEmp){ $("disc-v").value="30%"; $("disc-why").focus(); } else { $("disc-v").value=""; $("disc-v").focus(); } }
  $("disc-kind").addEventListener("click", function(e){ var b=e.target.closest("[data-k]"); if(b) discKind(b.dataset.k); });
  $("disc-off").addEventListener("click", function(){ discKind("cli"); UI.cart.disc=null; $("disc-v").value=""; $("disc-why").value=""; $("disc-pw").value=""; $("disc-box").hidden=true; changed(); });

  $("sellers").addEventListener("click", function(e){
    var b=e.target.closest("button"); if(!b) return; var c=UI.cart, was=c.canal;
    c.seller=b.dataset.v; c.canal = c.seller===WHATS_SELLER ? "whats" : (was==="whats" && c.seller!==WHATS_SELLER ? "loja" : was);
    if(c.canal!==was){ c.pays=[]; } hideErr(); renderSell();
  });
  $("canal").addEventListener("click", function(e){ var b=e.target.closest("button"); if(!b) return; UI.cart.canal=b.dataset.c; changed(); });
  $("frete").addEventListener("change", function(){ var v=money($("frete").value); UI.cart.frete = v===null ? 0 : v; changed(); });

  $("paybtns").addEventListener("click", function(e){
    var b=e.target.closest("button"); if(!b) return;
    var c=UI.cart, t=totals(c), rest=r2(t.due-t.paid);
    if(!(t.due>0)){ showErr("Escolha a peça primeiro."); return; }
    if(rest<=0){ showErr("O pagamento já está completo."); return; }
    c.pays.push({id:UI.uid++, m:b.dataset.m, v:rest, parc:1}); hideErr(); renderPays();
  });
  function useVale(){
    var code=$("vale-code").value.trim().toUpperCase().replace(/\s+/g,"");
    if(!code){ showErr("Digite o código do vale-presente."); return; }
    if(!ponte() || UI.valeBusy){ useVale2(); return; }
    UI.valeBusy=true; SY.busy=false;
    var done=function(){ UI.valeBusy=false; if(UI.view==="sell") useVale2(); }, tm=setTimeout(function(){ if(UI.valeBusy) done(); }, 4000);
    pull().then(function(){ clearTimeout(tm); if(UI.valeBusy) done(); }, function(){ clearTimeout(tm); if(UI.valeBusy) done(); });
  }
  function useVale2(){
    var c=UI.cart, code=$("vale-code").value.trim().toUpperCase().replace(/\s+/g,"");
    if(!code) return;
    if(code.indexOf("VP-")!==0) code="VP-"+code.replace(/^VP/,"");
    var v=findVale(code);
    if(!v){ showErr("Não achei esse vale-presente. Confira o código."); return; }
    if(v.canceled){ showErr("Esse vale-presente foi cancelado."); return; }
    if(v.saldo<=0){ showErr("Esse vale-presente já foi usado."); return; }
    if(v.until && Date.now()>v.until){ showErr("Esse vale-presente venceu em "+fd(v.until)+"."); return; }
    if(c.vales.some(function(x){ return x.code===code; })){ showErr("Esse vale já está nesta venda."); return; }
    c.vales.push({code:code, saldo:v.saldo, until:v.until});
    $("vale-code").value=""; changed();
  }
  $("vales").addEventListener("click", function(e){ var b=e.target.closest("[data-valx]"); if(!b) return; UI.cart.vales=UI.cart.vales.filter(function(x){ return x.code!==b.dataset.valx; }); changed(); });
  $("vale-ok").addEventListener("click", useVale);
  $("vale-code").addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); useVale(); } });
  $("pays").addEventListener("click", function(e){ var b=e.target.closest("[data-px]"); if(!b) return; UI.cart.pays=UI.cart.pays.filter(function(p){ return p.id!==+b.dataset.px; }); hideErr(); renderPays(); });
  $("pays").addEventListener("change", function(e){
    var c=UI.cart, t=e.target, p;
    if(t.dataset.pv){ p=c.pays.filter(function(x){ return x.id===+t.dataset.pv; })[0]; var v=money(t.value); if(v!==null && v>0) p.v=v; renderPays(); }
    if(t.dataset.parc){ p=c.pays.filter(function(x){ return x.id===+t.dataset.parc; })[0]; p.parc=+t.value; }
  });

  $("finish").addEventListener("click", function(){
    var k=curCx(), c=UI.cart, t=totals(c);
    if(!k){ showErr("O caixa está fechado. Abra o caixa antes de vender."); return; }
    if(!c.out.length && !c.back.length && !c.vps.length){ showErr("Escolha a peça."); return; }
    if(LSFAIL && navigator.onLine===false){ showErr("Este computador não está conseguindo gravar e está sem internet. Não venda aqui: avise o Denis."); return; }
    if(c.vales.length && ponte() && !(UI.vfin && Date.now()-UI.vfin<8000)){
      // vale-presente: confere na nuvem agora, para o mesmo vale não ser aceito nos dois caixas
      showErr("Conferindo o vale-presente…");
      var vdone=false, vtm=null, vgo=function(){ if(vdone) return; vdone=true; clearTimeout(vtm); UI.vfin=Date.now(); if(UI.view==="sell") $("finish").click(); };
      vtm=setTimeout(vgo, 4000); SY.busy=false; pull().then(vgo, vgo); return;
    }
    var old=c.vales.filter(function(x){ var v=findVale(x.code); return !v || v.canceled || v.saldo!==x.saldo; })[0];
    if(old){ showErr("O vale "+old.code+" mudou depois que foi digitado. Tire e digite de novo."); return; }
    if(c.back.some(function(b){ return !b.reason; })){ showErr("Marque o motivo da troca."); return; }
    if(t.due<0){ showErr(lowMsg(c, t)); return; }
    if(!c.seller){ showErr("Escolha a vendedora."); return; }
    if(c.out.some(function(it){ return it.chk && it.chk.st==="wait"; })){
      var nw=Date.now(); if(!UI.chk0 || nw-UI.chk0>6000) UI.chk0=nw;
      if(nw-UI.chk0<4000){ showErr("Conferindo a peça no Bling…"); clearTimeout(UI.chkT); UI.chkT=setTimeout(function(){ if(UI.view==="sell") $("finish").click(); }, 200); return; }
    }
    UI.chk0=0;
    var lack=lacking();
    if(lack){ UI.ns=lack.p.sku; renderNs(); showErr("Peça sem estoque na Loja. Libere com a senha da Dai ou da retaguarda, ou tire a peça."); $("ns-pw").focus(); return; }
    if(t.due>0){
      if(t.paid<t.due){ showErr(c.pays.length ? "Falta receber "+brl(r2(t.due-t.paid))+"." : "Escolha a forma de pagamento."); return; }
      if(t.troco>0 && t.cash<t.troco){ showErr("O valor passou do total. Acerte o pagamento."); return; }
    }
    var now=Date.now(), valesChanged=false;
    var sale = {n:nextSaleN(gavOf(k)), ts:now, at:ft(now), seller:c.seller, by:UI.user.nome, canal:c.canal,
      out:c.out.map(line),
      vps:c.vps.map(function(v){ return {code:valeCode(), v:v.v, until:plus3m(now)}; }), frete:t.frete,
      back:c.back.map(function(b){ return {sku:b.sku,label:b.label,value:b.value,kind:b.kind,reason:b.reason}; }),
      disc:c.disc, pays:c.vales.map(function(x){ return {m:"vale", v:x.saldo, code:x.code}; }).concat(t.due>0 ? c.pays.map(function(p){ return {m:p.m,v:p.v,parc:p.parc||1}; }) : []),
      troco:t.due>0 ? t.troco : 0, refund:null,
      t:{out:t.out,vp:t.vp,frete:t.frete,back:t.back,disc:t.disc,due:t.gross,vale:t.vale}, canceled:null,
      key:"PDV-"+gavOf(k)+"-"+now.toString(36), bl:null};
    sale.bl = {st: blNeed(sale) ? "fila" : "nao", tries:0};
    sale.pays.forEach(function(p){ if(p.m==="vale"){ var v=findVale(p.code); if(v){ v.saldo=r2(v.saldo-p.v); v.r=(v.r||0)+1; valesChanged=true; } } });
    sale.vps.forEach(function(v){ DB.vales.list.push({code:v.code, v:v.v, saldo:v.v, from:sale.n, ts:now, r:1, until:v.until}); valesChanged=true; });
    k.sales.unshift(sale); saveNow("cx-"+k.id); if(valesChanged) save("vales"); setTimeout(pump, 50); UI.vfin=0;
    UI.last=sale; UI.cart=newCart(); UI.ns=null; UI.printNow=true; renderNs();
    ["q","bq","disc-v","disc-why","disc-pw","frete","vp-v","vale-code"].forEach(function(i){ $(i).value=""; });
    $("disc-box").hidden=true; $("vp-box").hidden=true;
    renderResults(); renderBResults(); hideErr(); go("done");
  });

  /* ---------- cupom ---------- */
  function cupomHTML(s){
    var h = '<img src="'+LOGO+'" alt="Use Sôffi"><p class="c">Loja · Embu das Artes</p><p class="c">'+fd(s.ts)+' '+esc(s.at)+'</p><hr>'+
      '<p class="r"><span>Venda nº</span><span class="b">'+s.n+'</span></p><p class="r"><span>Vendedora</span><span>'+esc(s.seller)+'</span></p>'+
      (s.canal==="whats" ? '<p class="r"><span>Venda</span><span>WhatsApp</span></p>' : '')+'<hr>';
    if(s.out.length || s.vps.length){ h += '<p class="b">COMPRA</p>' + s.out.map(function(l){ return '<p class="r"><span>'+l.qty+'x '+esc(l.label)+'</span><span>'+num(r2(l.price*l.qty))+'</span></p>'; }).join("") +
      s.vps.map(function(v){ return '<p class="r"><span>Vale-presente</span><span>'+num(v.v)+'</span></p>'; }).join(""); }
    if(s.frete){ h += '<p class="r"><span>Frete</span><span>'+num(s.frete)+'</span></p>'; }
    if(s.back.length){ h += '<p class="b">TROCA</p>' + s.back.map(function(b){ return '<p class="r"><span>1x '+esc(b.label)+(b.kind==="defeito"?" (defeito)":"")+'</span><span>-'+num(b.value)+'</span></p>'; }).join(""); }
    if(s.t.disc){ h += '<p class="r"><span>Desconto</span><span>-'+num(s.t.disc)+'</span></p>'; }
    h += '<hr><p class="r b"><span>'+(s.refund ? "DEVOLVIDO À CLIENTE" : "TOTAL")+'</span><span>'+num(Math.abs(s.t.due))+'</span></p>';
    if(s.refund){ h += '<p class="r"><span>'+MNAME[s.refund.m]+'</span><span>'+num(s.refund.v)+'</span></p>'; }
    s.pays.forEach(function(p){ h += '<p class="r"><span>'+(p.m==="vale" ? "Vale "+esc(p.code) : MNAME[p.m]+(p.m==="credito" ? " "+p.parc+"x" : ""))+'</span><span>'+num(p.v)+'</span></p>'; });
    if(s.troco){ h += '<p class="r"><span>Troco</span><span>'+num(s.troco)+'</span></p>'; }
    s.vps.forEach(function(v){ h += '<div class="vale"><p class="b">VALE-PRESENTE '+esc(v.code)+'</p><p class="b">'+brl(v.v)+'</p><p>vale até '+fd(v.until)+'</p></div>'; });
    h += '<hr><p class="c">Obrigada pela preferência</p>';
    return h;
  }
  function renderDone(){
    var s=UI.last; if(!s){ go("sell"); return; }
    var kind = s.back.length ? (s.refund && !s.out.length ? "Devolução" : "Troca") : "Venda";
    $("done-msg").textContent = kind+" nº "+s.n+" finalizada." + (s.refund ? " Devolva "+brl(s.refund.v)+" à cliente ("+MNAME[s.refund.m]+")." : (s.troco ? " Troco "+brl(s.troco)+"." : "")) + (s.vps.length ? " Entregue o vale-presente: o código está no cupom." : "");
    $("cupom").innerHTML = cupomHTML(s);
    $("done-vales").innerHTML = s.vps.map(function(v, i){
      return '<div class="box warn"><div class="between"><span class="lbl">Vale-presente · '+brl(v.v)+'</span><span class="sub">vale até '+fd(v.until)+'</span></div>'+
        '<p class="big" style="font-size:30px;letter-spacing:.06em;user-select:all">'+esc(v.code)+'</p>'+
        '<div class="btns"><button type="button" class="sm go" data-vcopy="'+i+'">Copiar código</button>'+
        '<a class="sm line" style="text-decoration:none;display:inline-flex;align-items:center;color:inherit" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent(valeMsg(v))+'">Mandar no WhatsApp</a></div></div>';
    }).join("");
    $("print").hidden = !CAN_PRINT; $("print-note").hidden = CAN_PRINT;
    if(CAN_PRINT && UI.printNow){ UI.printNow=false; setTimeout(function(){ try{ window.print(); }catch(e){} }, 60); }
  }
  function valeMsg(v){ return "Vale-presente Sôffi\nValor: "+brl(v.v)+"\nCódigo: "+v.code+"\nVale até "+fd(v.until)+"\nPara usar, mostre este código no caixa da loja."; }
  $("done-vales").addEventListener("click", function(e){
    var b=e.target.closest("[data-vcopy]"); if(!b || !UI.last) return;
    var v=UI.last.vps[+b.dataset.vcopy]; if(!v) return;
    var ok=function(){ b.textContent="Código copiado"; setTimeout(function(){ b.textContent="Copiar código"; }, 1800); };
    var fb=function(){ try{ var p=b.closest(".box").querySelector(".big"), r=document.createRange(); r.selectNodeContents(p); var s=getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent="Selecionado: copie"; }catch(x){} };
    try{ navigator.clipboard.writeText(v.code).then(ok, fb); }catch(x){ fb(); }
  });
  $("print").addEventListener("click", function(){ try{ window.print(); }catch(e){} });
  $("again").addEventListener("click", function(){ go("sell"); $("q").focus(); });

  /* ---------- hoje ---------- */
  function payText(s){
    if(s.refund) return "Devolvido "+brl(s.refund.v)+" · "+MNAME[s.refund.m];
    if(s.t.due===0) return "Sem diferença";
    return s.pays.map(function(p){ return brl(p.v)+" "+(p.m==="vale" ? "vale "+p.code : MNAME[p.m]+(p.m==="credito" ? " "+p.parc+"x" : "")); }).join(" + ") + (s.troco ? " · troco "+brl(s.troco) : "");
  }
  function renderDay(){
    var k=curCx(); if(!k) return;
    var ok = k.sales.filter(function(s){ return !s.canceled; }).length;
    $("day-count").textContent = plural(ok,"venda","vendas");
    $("day").innerHTML = k.sales.length ? k.sales.map(function(s){
      var tags = (s.canal==="whats" ? '<span class="pill ink">WhatsApp</span>' : "") + (s.back.length ? '<span class="pill off">'+(s.back.some(function(b){return b.kind==="defeito";})?"Defeito":"Troca")+'</span>' : "") + (s.canceled ? '<span class="pill bad">Cancelada</span>' : "") + blPill(s);
      var h = '<li class="'+(s.canceled?"canc":"")+'"><div class="d1"><span class="cd">nº '+s.n+' · '+esc(s.at)+' · '+esc(s.seller)+'</span><span class="tags">'+tags+'</span></div>';
      if(s.back.length) h += '<p class="ln"><span class="k">Voltou</span> '+s.back.map(function(b){ return esc(b.label)+" ("+brl(b.value)+")"; }).join(", ")+'</p>';
      if(s.out.length) h += '<p class="ln"><span class="k">'+(s.back.length?"Saiu":"Compra")+'</span> '+s.out.map(function(l){ return (l.qty>1?l.qty+"x ":"")+esc(l.label)+" ("+brl(r2(l.price*l.qty))+")"; }).join(", ")+'</p>';
      if(s.vps.length) h += '<p class="ln"><span class="k">Vale</span> '+s.vps.map(function(v){ return esc(v.code)+" ("+brl(v.v)+")"; }).join(", ")+'</p>';
      if(s.frete) h += '<p class="ln"><span class="k">Frete</span> '+brl(s.frete)+'</p>';
      if(s.t.disc) h += '<p class="ln"><span class="k">Desc.</span> '+brl(s.t.disc)+' · '+esc(discTxt(s))+'</p>';
      if(s.chg && s.chg.length) h += '<p class="ln"><span class="k">Vend.</span> trocada de '+esc(s.chg[0].from)+' · autorizou '+esc(s.chg[s.chg.length-1].by)+'</p>';
      h += '<p class="ln"><span class="k">Pagou</span> <b>'+esc(payText(s))+'</b></p>';
      if(s.canceled) h += '<p class="ln"><span class="k">Motivo</span> '+esc(s.canceled.why)+'</p>';
      else if(UI.askCancel===s.n) h += '<div class="box bad"><p class="t">Cancelar a venda nº '+s.n+'? As peças voltam para o estoque, o valor sai do caixa e o cancelamento aparece na retaguarda.</p><input class="field" type="text" id="cancel-why" placeholder="Motivo" autocomplete="off" aria-label="Motivo do cancelamento">'+
        '<div class="btns"><button type="button" class="sm danger" data-cok="'+s.n+'">Cancelar a venda</button><button type="button" class="sm" data-cno="1">Voltar</button></div><p class="err" id="cancel-err" hidden></p></div>';
      else if(UI.askSeller===s.n) h += '<div class="box warn"><p class="t">Trocar a vendedora da venda nº '+s.n+'</p><div class="chips" id="chg-sel">'+sellers().filter(function(x){ return x!==s.seller; }).map(function(x){ return '<button type="button" class="chip" data-chs="'+esc(x)+'" aria-pressed="'+(UI.chgTo===x)+'">'+esc(x)+'</button>'; }).join("")+'</div>'+
        '<input class="field" type="password" inputmode="numeric" id="chg-pw" placeholder="Senha da gerente" autocomplete="off" aria-label="Senha da gerente">'+
        '<div class="btns"><button type="button" class="sm go" data-chok="'+s.n+'">Trocar</button><button type="button" class="sm" data-cno="1">Voltar</button></div><p class="err" id="chg-err" hidden></p></div>';
      else h += '<div class="btns"><button type="button" class="alt-link" data-chask="'+s.n+'">Trocar vendedora</button><button type="button" class="alt-link" data-cask="'+s.n+'">Cancelar esta venda</button></div>';
      return h+'</li>';
    }).join("") : '<li><p class="none">Nenhuma venda neste caixa ainda.</p></li>';
  }
  $("day").addEventListener("click", function(e){
    var b, k=curCx(); if(!k) return;
    if((b=e.target.closest("[data-cask]"))){ UI.askSeller=null; UI.askCancel=+b.dataset.cask; renderDay(); $("cancel-why").focus(); return; }
    if(e.target.closest("[data-cno]")){ UI.askCancel=null; UI.askSeller=null; renderDay(); return; }
    if((b=e.target.closest("[data-chask]"))){ UI.askCancel=null; UI.askSeller=+b.dataset.chask; UI.chgTo=null; renderDay(); return; }
    if((b=e.target.closest("[data-chs]"))){ var pw=$("chg-pw").value; UI.chgTo=b.dataset.chs; renderDay(); $("chg-pw").value=pw; $("chg-pw").focus(); return; }
    if((b=e.target.closest("[data-chok]"))){
      var sx=k.sales.filter(function(x){ return x.n===+b.dataset.chok; })[0], ce=$("chg-err"), g=liberaBy($("chg-pw").value);
      if(!UI.chgTo){ ce.textContent="Escolha a vendedora certa."; ce.hidden=false; return; }
      if(!g){ ce.textContent="Senha errada. Só troca com a senha da gerente."; ce.hidden=false; return; }
      (sx.chg || (sx.chg=[])).push({from:sx.seller, to:UI.chgTo, by:g.nome, at:Date.now()});
      sx.seller=UI.chgTo; UI.askSeller=null; UI.chgTo=null; save("cx-"+k.id); renderDay(); return;
    }
    if((b=e.target.closest("[data-cok]"))){
      var why=$("cancel-why").value.trim(), s=k.sales.filter(function(x){ return x.n===+b.dataset.cok; })[0], er=$("cancel-err"), vch=false;
      if(!why){ er.textContent="Escreva o motivo."; er.hidden=false; return; }
      var used = s.vps.some(function(v){ var x=findVale(v.code); return x && x.saldo<x.v; });
      if(used){ er.textContent="O vale-presente desta venda já foi usado. Não dá para cancelar."; er.hidden=false; return; }
      s.vps.forEach(function(v){ var x=findVale(v.code); if(x){ x.saldo=0; x.canceled=true; x.r=(x.r||0)+1; vch=true; } });
      s.pays.forEach(function(p){ if(p.m==="vale"){ var u=findVale(p.code); if(u){ u.saldo=r2(u.saldo+p.v); u.r=(u.r||0)+1; vch=true; } } });
      s.canceled={why:why, at:Date.now(), by:UI.user.nome}; UI.askCancel=null;
      if(s.bl){ if(s.bl.id || (s.bl.bk && s.bl.bk.length)) s.bl.st="cancelar"; else if(s.bl.st==="fila" || s.bl.st==="erro") s.bl.st="nao"; } setTimeout(pump, 50);
      save("cx-"+k.id); if(vch) save("vales"); renderDay(); $("tab-n").textContent=k.sales.length;
    }
  });

  /* ---------- caixa ---------- */
  function renderCash(){
    var k=curCx(); if(!k) return;
    var st=stats(k);
    blDayMaybe(); $("cash-bling").textContent = blDayText();
    $("cash-info").textContent = cxName(k)+" · "+k.userNome+" · aberto em "+fdt(k.openAt)+" com "+brl(k.float)+" na gaveta";
    $("moves").innerHTML = k.moves.map(function(m){ return '<div class="kv-row"><span>'+(m.t==="sangria"?"Sangria":"Suprimento")+' · '+ft(m.at)+' · '+esc(m.why)+'</span><b class="'+(m.t==="sangria"?"neg":"")+'">'+(m.t==="sangria"?"− ":"+ ")+brl(m.v)+'</b></div>'; }).join("");
    $("fat").textContent = brl(st.fat);
    $("fat-sub").textContent = plural(st.n,"venda","vendas")+" · "+plural(st.trocas,"troca","trocas");
    $("fat-split").innerHTML = '<div class="kv-row"><span>Loja</span><b>'+brl(st.loja)+'</b></div><div class="kv-row"><span>WhatsApp · '+plural(st.nWhats,"venda","vendas")+'</span><b>'+brl(st.whats)+'</b></div>';
    $("conf").innerHTML = CONF.map(function(c){
      var exp=expected(st,c.id), raw=k.counted[c.id]||"", v=raw===""?null:money(raw), pill='<span class="pill off">falta conferir</span>';
      if(v!==null){ var d=r2(v-exp); pill = d===0 ? '<span class="pill ok">bateu</span>' : '<span class="pill bad">'+(d>0?"sobra ":"falta ")+brl(Math.abs(d))+'</span>'; }
      return '<div class="conf-row"><div class="nm">'+c.nome+'<span class="sub">sistema: '+brl(exp)+'</span></div>'+
        '<input class="field" type="text" inputmode="decimal" placeholder="R$" value="'+esc(raw)+'" data-conf="'+c.id+'" id="conf-'+c.id+'" aria-label="Contado em '+c.nome+'">'+pill+'</div>';
    }).join("");
    if(!$("leave").value) $("leave").value = num(k.float);

    $("trocas").innerHTML = st.lines.length ? st.lines.map(function(x){
      var s=x.s;
      return '<div class="tr"><p class="sub">nº '+s.n+' · '+esc(s.at)+' · '+esc(s.seller)+'</p>'+
        '<p class="ln"><span class="k">Voltou</span> '+s.back.map(function(b){ return esc(b.label)+" · <b>"+brl(b.value)+"</b>"+(b.kind==="defeito"?' <span class="pill warn">defeito</span>':""); }).join(", ")+'</p>'+
        (s.out.length ? '<p class="ln"><span class="k">Saiu</span> '+s.out.map(function(l){ return esc(l.label)+" · <b>"+brl(r2(l.price*l.qty))+"</b>"; }).join(", ")+'</p>' : "")+
        '<p class="ln"><span class="k">Difer.</span> <b>'+(s.refund ? "devolvido "+brl(s.refund.v) : brl(x.got)+(x.got>0 ? " · entra no faturamento" : ""))+'</b></p></div>';
    }).join("") : '<p class="none">Nenhuma troca neste caixa.</p>';
    $("tr-sum").innerHTML = st.lines.length ?
      '<div class="kv-row"><span>Peças que voltaram · '+st.backN+'</span><b>'+brl(st.backV)+'</b></div>'+
      '<div class="kv-row"><span>Peças que saíram em troca · '+st.outN+'</span><b>'+brl(st.outV)+'</b></div>'+
      '<div class="kv-row"><span>Diferença paga (já está no faturamento)</span><b>'+brl(st.diff)+'</b></div>'+
      (st.defects ? '<div class="kv-row"><span>Com defeito (não voltam ao estoque)</span><b>'+st.defects+'</b></div>' : "") : "";

    var msg=$("close-msg");
    if(UI.cashFail){ msg.hidden=false; msg.className="verdict no"; msg.textContent="O caixa não fechou: "+diffText(UI.cashFail)+". Confira de novo: pode ser venda que não foi lançada, sangria esquecida ou valor digitado errado. O caixa continua aberto e a diferença fica marcada na retaguarda."; }
    else if(UI.cashErr){ msg.hidden=false; msg.className="verdict wait"; msg.textContent=UI.cashErr; }
    else msg.hidden=true;
  }
  $("conf").addEventListener("change", function(e){
    var t=e.target, k=curCx(); if(!t.dataset.conf || !k) return;
    k.counted[t.dataset.conf]=t.value.trim(); UI.cashErr=null; UI.cashFail=null; save("cx-"+k.id); renderCash();
  });
  $("close-cash").addEventListener("click", function(){
    var k=curCx(); if(!k) return;
    var st=stats(k);
    var miss = CONF.filter(function(c){ var raw=k.counted[c.id]; return raw===undefined || raw==="" || money(raw)===null; });
    UI.cashFail=null;
    if(miss.length){ UI.cashErr="Falta conferir: "+miss.map(function(c){ return c.nome; }).join(", ")+"."; renderCash(); return; }
    var diffs={}, any=false, counted={};
    CONF.forEach(function(c){ counted[c.id]=money(k.counted[c.id]); var d=r2(counted[c.id]-expected(st,c.id)); if(d!==0){ diffs[c.id]=d; any=true; } });
    if(any){
      k.tries.push({at:Date.now(), by:UI.user.nome, diffs:diffs, counted:counted});
      save("cx-"+k.id); UI.cashErr=null; UI.cashFail=diffs; renderCash(); return;
    }
    var leave=money($("leave").value);
    if(leave===null){ UI.cashErr="Digite quanto fica na gaveta para o próximo caixa."; renderCash(); return; }
    if(leave>counted.dinheiro){ UI.cashErr="Não dá para deixar mais do que tem na gaveta ("+brl(counted.dinheiro)+")."; renderCash(); return; }
    k.status="fechado";
    k.closed={at:Date.now(), by:UI.user.nome, counted:counted, leave:leave, withdraw:r2(counted.dinheiro-leave), forced:null};
    save("cx-"+k.id);
    UI.cashErr=null; UI.cart=newCart(); UI.last=null; $("leave").value=""; UI.gav=gavOf(k); lsSet("gav", UI.gav);
    UI.report={id:k.id, from:"close"}; go("report");
  });
  document.querySelectorAll("[data-mv]").forEach(function(b){
    b.addEventListener("click", function(){ UI.mv=b.dataset.mv; $("mv-title").textContent = UI.mv==="sangria" ? "Sangria: tirar dinheiro da gaveta" : "Suprimento: pôr dinheiro na gaveta"; $("mv-box").hidden=false; $("mv-err").hidden=true; $("mv-v").focus(); });
  });
  $("mv-no").addEventListener("click", function(){ $("mv-box").hidden=true; });
  $("mv-ok").addEventListener("click", function(){
    var k=curCx(), v=money($("mv-v").value), w=$("mv-why").value.trim(), er=$("mv-err"); if(!k) return;
    if(v===null || v<=0){ er.textContent="Digite o valor."; er.hidden=false; return; }
    if(!w){ er.textContent="Escreva o motivo."; er.hidden=false; return; }
    k.moves.push({t:UI.mv, v:v, why:w, at:Date.now(), by:UI.user.nome}); save("cx-"+k.id);
    $("mv-v").value=""; $("mv-why").value=""; $("mv-box").hidden=true; UI.cashFail=null; renderCash();
  });

  /* ---------- entrar e abrir o caixa ---------- */
  function renderLogin(){
    renderAct();
    $("users").innerHTML = users().map(function(u){
      return '<button type="button" class="chip" data-u="'+esc(u.id)+'" aria-pressed="'+(UI.pick===u.id)+'">'+esc(u.nome)+'</button>';
    }).join("");
  }
  function doLogin(){
    var er=$("login-err"), u=users().filter(function(x){ return x.id===UI.pick; })[0];
    if(!u){ er.textContent="Escolha quem é você."; er.hidden=false; return; }
    if(!okPw(u, $("pw").value)){ er.textContent="Senha errada."; er.hidden=false; return; }
    er.hidden=true; $("pw").value=""; UI.user=u; UI.pick=null; UI.gav=0; UI.cart=newCart(); UI.last=null;
    try{ sessionStorage.setItem(LSP+"user", u.id); }catch(e){}
    blAuto(); route();
  }
  $("users").addEventListener("click", function(e){ var b=e.target.closest("button"); if(!b) return; UI.pick=b.dataset.u; $("login-err").hidden=true; renderLogin(); $("pw").focus(); });
  $("login-ok").addEventListener("click", doLogin);
  $("pw").addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); doLogin(); } });
  $("logout").addEventListener("click", function(){
    UI.user=null; UI.cart=newCart(); UI.last=null; UI.report=null; UI.force=null; UI.cashErr=null; UI.cashFail=null;
    try{ sessionStorage.removeItem(LSP+"user"); }catch(e){}
    ["open-v","leave","pw","open-bad-v"].forEach(function(i){ $(i).value=""; }); $("open-bad-box").hidden=true;
    route();
  });

  function renderOpen(){
    $("open-rem").hidden = !canRec(UI.user);
    var g=gavNow(), last=lastClosed(g), busy=openBy(g);
    document.querySelectorAll("#open-gav button").forEach(function(b){ b.setAttribute("aria-pressed", String(+b.dataset.g===g)); });
    $("open-last").innerHTML = busy
      ? '<p class="t">Caixa '+g+' já está aberto</p><p class="ln">'+esc(busy.userNome)+' abriu em '+fdt(busy.openAt)+'.</p>'
      : last
      ? '<p class="t">Caixa '+g+' abre com '+brl(last.closed.leave)+'</p><p class="ln">Ficou na gaveta no último fechamento: '+esc(last.userNome)+', '+fdt(last.closed.at)+'.</p><p class="ln">Conte o dinheiro. Se estiver certo, abra o caixa.</p>'
      : '<p class="t">Primeiro uso do Caixa '+g+'</p><p class="ln">Conte o dinheiro da gaveta e digite o valor.</p>';
    $("open-first").hidden = !!last || !!busy;
    $("open-ok").hidden = !!busy;
    if(busy) $("open-bad-box").hidden=true;
    $("open-bad").hidden = !last || !!busy || !$("open-bad-box").hidden;
    $("open-err").hidden=true;
  }
  $("open-gav").addEventListener("click", function(e){ var b=e.target.closest("button"); if(!b) return; UI.gav=+b.dataset.g; $("open-bad-box").hidden=true; renderOpen(); });
  $("open-cancel").addEventListener("click", function(){ $("logout").click(); });
  $("open-v").addEventListener("input", function(){ $("open-err").hidden=true; });
  function openCx(note){
    var g=gavNow(), last=lastClosed(g), v=last ? last.closed.leave : money($("open-v").value), er=$("open-err");
    if(curCx()){ route(); return; }
    if(openBy(g)){ renderOpen(); return; }
    if(v===null || (!last && $("open-v").value.trim()==="")){ er.textContent="Conte o dinheiro da gaveta e digite o valor."; er.hidden=false; return; }
    var id="c"+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
    if(!DEV) devInit();
    DB.cx[id]={id:id, dev:DEV, n:nextCxN(), gav:g, user:UI.user.id, userNome:UI.user.nome, status:"aberto", openAt:Date.now(), float:v,
               expFloat:last ? last.closed.leave : null, openNote:note||null, sales:[], moves:[], counted:{}, tries:[], closed:null};
    save("cx-"+id); lsSet("gav", g);
    $("open-v").value=""; $("open-bad-v").value=""; $("open-bad-box").hidden=true; $("leave").value=""; UI.cashErr=null; UI.cashFail=null; UI.cart=newCart();
    go("sell");
  }
  $("open-ok").addEventListener("click", function(){ openCx(null); });
  $("open-bad").addEventListener("click", function(){ $("open-bad-box").hidden=false; $("open-bad").hidden=true; $("open-bad-v").focus(); });
  $("open-bad-no").addEventListener("click", function(){ $("open-bad-box").hidden=true; renderOpen(); });
  $("open-bad-ok").addEventListener("click", function(){
    var v=money($("open-bad-v").value), er=$("open-err");
    if(v===null || $("open-bad-v").value.trim()===""){ er.textContent="Digite quanto você contou na gaveta."; er.hidden=false; return; }
    er.hidden=true; openCx({counted:v});
  });
  $("open-hist").addEventListener("click", function(){ go("hist"); });
  $("hist-back").addEventListener("click", function(){ route(); });

  /* ---------- caixas anteriores e relatório ---------- */
  function cxLi(k){
    var st=k.stub ? {fat:k.h.fat, n:k.h.ns} : stats(k), c=k.closed;
    return '<li><div class="d1"><span class="cd">'+cxName(k)+' · '+esc(k.userNome)+'</span><span class="tags">'+(c.forced?'<span class="pill bad">fechado pela retaguarda</span>':'<span class="pill ok">bateu</span>')+'</span></div>'+
      '<p class="ln"><span class="k">Aberto</span> '+fdt(k.openAt)+'</p><p class="ln"><span class="k">Fechado</span> '+fdt(c.at)+'</p>'+
      '<p class="ln"><span class="k">Faturou</span> <b>'+brl(st.fat)+'</b> · '+plural(st.n,"venda","vendas")+' · ficou '+brl(c.leave)+' na gaveta</p>'+
      '<div><button type="button" class="sm line" data-rep="'+esc(k.id)+'">Ver relatório</button></div></li>';
  }
  function closedList(uid){
    var old=histHeads().filter(function(h){ return !uid || h.user===uid; }).map(function(h){ return {id:h.id, stub:true, h:h, user:h.user, userNome:h.userNome, gav:h.gav, openAt:h.openAt, closed:{at:h.at, leave:h.leave, forced:h.forced}}; });
    return allCx().filter(function(c){ return c.status==="fechado" && c.closed && (!uid || c.user===uid); }).concat(old).sort(function(a,b){ return b.closed.at-a.closed.at; });
  }
  function renderHist(){
    var list=closedList(UI.user.id);
    $("hist-count").textContent = list.length ? plural(list.length,"caixa","caixas") : "";
    $("hist").innerHTML = list.length ? list.map(cxLi).join("") : '<li><p class="none">Você ainda não fechou nenhum caixa. Os fechamentos aparecem aqui.</p></li>';
    $("hist-back-box").hidden = !!curCx();
  }
  function openReport(id, from){
    if(DB.cx[id]){ UI.report={id:id, from:from}; go("report"); return; }
    if(!ponte()) return;   // caixa antigo: busca inteiro no servidor só para mostrar
    bcall("one", "cx-"+id).then(function(r){ var d=r.resposta; if(r.status!==200 || !d || !d.v) return; putDoc("cx-"+id, d.v); DB.cx[id].tmp=1; UI.report={id:id, from:from}; go("report"); }, function(){});
  }
  $("hist").addEventListener("click", function(e){ var b=e.target.closest("[data-rep]"); if(b) openReport(b.dataset.rep, "hist"); });

  function reportLines(k){
    var st=stats(k), c=k.closed, L=[];
    function H(t){ L.push({b:true, t:t}); } function T(t){ L.push({t:t}); } function S(){ L.push({t:""}); }
    H("FECHAMENTO DE CAIXA · USE SÔFFI");
    T(cxName(k)+" · "+k.userNome);
    T("Aberto: "+fdt(k.openAt));
    T(c ? "Fechado: "+fdt(c.at)+(c.forced ? " (pela retaguarda)" : "") : "Ainda aberto · parcial de "+fdt(Date.now()));
    S(); H("FATURAMENTO: "+brl(st.fat));
    T(plural(st.n,"venda","vendas")+" · "+plural(st.trocas,"troca","trocas"));
    T("Loja: "+brl(st.loja));
    T("WhatsApp ("+st.nWhats+"): "+brl(st.whats));
    S(); H("RECEBIDO");
    T("Pix: "+brl(st.by.pix)); T("Débito: "+brl(st.by.debito)); T("Crédito: "+brl(st.by.credito)); T("Dinheiro: "+brl(st.by.dinheiro)); T("Link: "+brl(st.by.link));
    S(); H("GAVETA");
    T("Abriu com: "+brl(k.float));
    T("Dinheiro das vendas: "+brl(st.by.dinheiro));
    k.moves.forEach(function(m){ T((m.t==="sangria" ? "Sangria: − " : "Suprimento: + ")+brl(m.v)+" · "+ft(m.at)+" · "+m.why); });
    T("Deveria ter: "+brl(st.drawer));
    if(c){ T("Contado: "+brl(c.counted.dinheiro)); T("Retirado no fechamento: "+brl(c.withdraw)); T("Fica para o próximo caixa: "+brl(c.leave)); }
    S(); H("CONFERÊNCIA");
    if(!c) T("O caixa ainda não foi fechado.");
    else if(!c.forced) T("Tudo bateu.");
    else if(c.forced.semConf){ T("Fechado pela retaguarda sem conferência (caixa esquecido aberto)."); T("Motivo: "+c.forced.why); }
    else { T("Fechado pela retaguarda com diferença."); T(diffText(c.forced.diffs)); T("Motivo: "+c.forced.why); }
    if(st.lines.length){
      S(); H("TROCAS E DEFEITOS");
      T("Voltaram: "+plural(st.backN,"peça","peças")+" · "+brl(st.backV));
      T("Saíram em troca: "+plural(st.outN,"peça","peças")+" · "+brl(st.outV));
      T("Diferença paga: "+brl(st.diff));
      if(st.defects) T("Com defeito: "+st.defects);
    }
    var F=flagsOf(k, st);
    S(); H("ATENÇÃO");
    if(!F.length) T("Nada fora do normal.");
    F.forEach(function(f){ T("• "+f.txt+(f.val ? ": "+f.val : "")); });
    return L;
  }
  function renderReport(){
    var r=UI.report, k=r && DB.cx[r.id]; if(!k){ route(); return; }
    var L=reportLines(k);
    UI.repText = L.map(function(l){ return l.b ? "*"+l.t+"*" : l.t; }).join("\n");
    $("rep").innerHTML = L.map(function(l){ return '<p class="'+(l.b?"b":"")+'">'+esc(l.t)+'</p>'; }).join("");
    $("rep-wa").href = "https://wa.me/?text="+encodeURIComponent(UI.repText);
    var m=$("rep-msg");
    if(r.from==="close"){ m.hidden=false; m.textContent=cxName(k)+" fechado. Tudo bateu. Envie o relatório no WhatsApp."; } else m.hidden=true;
    $("rep-back").textContent = r.from==="close" ? "Concluir" : "Voltar";
    $("rep-copy").textContent = "Copiar relatório";
  }
  $("rep-copy").addEventListener("click", function(){
    var b=$("rep-copy");
    var done=function(){ b.textContent="Relatório copiado"; setTimeout(function(){ b.textContent="Copiar relatório"; }, 1800); };
    var fallback=function(){ try{ var r=document.createRange(); r.selectNodeContents($("rep")); var s=getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent="Selecionado: copie com Ctrl+C"; }catch(e){} };
    try{ navigator.clipboard.writeText(UI.repText).then(done, fallback); }catch(e){ fallback(); }
  });
  $("rep-back").addEventListener("click", function(){
    var from=UI.report && UI.report.from; UI.report=null;
    if(from==="hist") go("hist"); else route();
  });

  /* ---------- retaguarda (Denis) ---------- */
  function renderAdmin(){
    var boss = isBack(UI.user);
    renderToday(); renderAdminPeriod(); renderBling(); impText(); impStep();
    var rw=remWay().length, ro=remOpen(); $("ad-rem-n").textContent = [rw ? rw+" a caminho" : "", ro ? plural(ro,"diferença aberta","diferenças abertas") : ""].filter(Boolean).join(" · ");
    var live=false; $("ad-cfg").hidden = !boss; $("wipe-foot").hidden = !boss || live; if(!boss || live) $("wipe-box").hidden=true;
    var all=allCx();
    var open=all.filter(function(c){ return c.status==="aberto"; }).sort(function(a,b){ return b.openAt-a.openAt; });
    var closed=closedList(null);
    $("ad-open-n").textContent = open.length ? plural(open.length,"aberto","abertos") : "";
    $("ad-open").innerHTML = open.length ? open.map(function(k){
      var st=stats(k), last=k.tries[k.tries.length-1];
      var h='<div class="grp"><div class="d1"><span class="cd">'+cxName(k)+' · '+esc(k.userNome)+'</span><span class="tags">'+(last?'<span class="pill bad">tentou fechar com diferença</span>':'<span class="pill ok">aberto</span>')+'</span></div>'+
        '<p class="ln"><span class="k">Abriu</span> '+fdt(k.openAt)+' · com '+brl(k.float)+'</p>'+
        '<p class="ln"><span class="k">Vendeu</span> <b>'+brl(st.fat)+'</b> · '+plural(st.n,"venda","vendas")+'</p>';
      if(last) h+='<p class="ln"><span class="k">Difer.</span> '+esc(diffText(last.diffs))+' · às '+ft(last.at)+' · '+plural(k.tries.length,"tentativa","tentativas")+'</p>';
      h+='<div class="btns"><button type="button" class="sm line" data-rep="'+esc(k.id)+'">Ver parcial</button>'+(boss && UI.force!==k.id ? '<button type="button" class="sm line" data-force="'+esc(k.id)+'">'+(last ? "Fechar com diferença" : "Fechar caixa esquecido")+'</button>' : '')+'</div>';
      if(UI.force===k.id) h+='<div class="box bad"><p class="t">'+(last ? 'Fechar o '+cxName(k)+' mesmo com diferença?' : 'Fechar o '+cxName(k)+' sem conferência? Use só quando a operadora esqueceu o caixa aberto.')+'</p><div class="stack">'+
        '<input class="field" id="force-leave" type="text" inputmode="decimal" placeholder="Quanto ficou na gaveta (R$)" autocomplete="off" aria-label="Quanto ficou na gaveta">'+
        '<input class="field" id="force-why" type="text" placeholder="Motivo" autocomplete="off" aria-label="Motivo"></div>'+
        '<div class="btns"><button type="button" class="sm danger" data-forceok="'+esc(k.id)+'">Fechar caixa</button><button type="button" class="sm" data-forceno="1">Voltar</button></div><p class="err" id="force-err" hidden></p></div>';
      return h+'</div>';
    }).join("") : '<p class="none">Nenhum caixa aberto agora.</p>';

    var since=Date.now()-30*DAY;
    var blocks=all.filter(function(c){ return c.openAt>=since; }).sort(function(a,b){ return b.openAt-a.openAt; }).map(function(k){
      var F=flagsOf(k, stats(k)); if(!F.length) return "";
      return '<div class="grp"><p class="sub">'+cxName(k)+' · '+esc(k.userNome)+' · '+fd(k.openAt)+'</p><div class="kv">'+F.map(function(f){
        return '<div class="kv-row"><span>'+esc(f.txt)+'</span><b class="'+(f.neg?"neg":"")+'">'+esc(f.val||"")+'</b></div>'; }).join("")+'</div></div>';
    }).join("");
    blocks += histHeads().filter(function(h){ return h.openAt>=since && h.flags && h.flags.length; }).sort(function(a,b){ return b.openAt-a.openAt; }).map(function(h){
      return '<div class="grp"><p class="sub">Caixa '+h.gav+' · '+esc(h.userNome)+' · '+fd(h.openAt)+'</p><div class="kv">'+h.flags.map(function(f){
        return '<div class="kv-row"><span>'+esc(f.txt)+'</span><b class="'+(f.neg?"neg":"")+'">'+esc(f.val||"")+'</b></div>'; }).join("")+'</div></div>';
    }).join("");
    $("ad-flags").innerHTML = blocks || '<p class="none">Nada fora do normal.</p>';

    $("ad-closed-n").textContent = closed.length ? plural(closed.length,"caixa","caixas") : "";
    $("ad-closed").innerHTML = closed.length ? closed.map(cxLi).join("") : '<li><p class="none">Nenhum caixa fechado ainda. Cada fechamento aparece aqui com o relatório.</p></li>';

    var vs=DB.vales.list.slice().sort(function(a,b){ return (b.ts||0)-(a.ts||0); });
    $("ad-vales").innerHTML = vs.length ? vs.map(function(v){
      var stt = v.canceled ? "cancelado" : v.saldo<=0 ? "usado" : (v.until && Date.now()>v.until) ? "vencido" : "saldo "+brl(v.saldo);
      return '<div class="kv-row"><span>'+esc(v.code)+' · '+brl(v.v)+' · venda nº '+v.from+' · vale até '+fd(v.until)+'</span><b>'+esc(stt)+'</b></div>';
    }).join("") : '<p class="none">Nenhum vale-presente vendido ainda.</p>';

    $("ad-users").innerHTML = users().map(function(u){ return '<span class="pill '+(isBack(u)?"ink":"off")+'">'+esc(u.nome)+(isBack(u) ? "" : u.papel==="envio" ? " · envio" : " · caixa")+'</span>'; }).join("");
    $("ad-sellers").innerHTML = sellers().map(function(s){ return '<span class="pill off">'+esc(s)+'</span>'; }).join("");
  }
  $("ad-closed").addEventListener("click", function(e){ var b=e.target.closest("[data-rep]"); if(b) openReport(b.dataset.rep, "admin"); });
  $("ad-open").addEventListener("click", function(e){
    var b;
    if((b=e.target.closest("[data-rep]"))){ openReport(b.dataset.rep, "admin"); return; }
    if((b=e.target.closest("[data-force]"))){ UI.force=b.dataset.force; renderAdmin(); $("force-leave").focus(); return; }
    if(e.target.closest("[data-forceno]")){ UI.force=null; renderAdmin(); return; }
    if((b=e.target.closest("[data-forceok]"))){
      var k=DB.cx[b.dataset.forceok], er=$("force-err"), leave=money($("force-leave").value), why=$("force-why").value.trim();
      if(!k || k.status!=="aberto" || !isBack(UI.user)){ UI.force=null; renderAdmin(); return; }
      if(!mine(k)){ k.dev=DEV; }     // fechado pela retaguarda de outro aparelho: este aparelho passa a ser o dono do registro
      var last=k.tries[k.tries.length-1];
      if(leave===null || $("force-leave").value.trim()===""){ er.textContent="Digite quanto ficou na gaveta."; er.hidden=false; return; }
      if(!why){ er.textContent="Escreva o motivo."; er.hidden=false; return; }
      var cnt=last ? last.counted : null;
      if(!cnt){ var fst=stats(k); cnt={}; CONF.forEach(function(c){ cnt[c.id]=expected(fst, c.id); }); }   // sem conferência: fica o que o sistema esperava
      k.status="fechado";
      k.closed={at:Date.now(), by:UI.user.nome, counted:cnt, leave:leave, withdraw:Math.max(0, r2(cnt.dinheiro-leave)), forced:{why:why, diffs:last ? last.diffs : {}, semConf:!last}};
      save("cx-"+k.id); UI.force=null; renderAdmin();
    }
  });
  $("wipe").addEventListener("click", function(){
    // venda de teste que foi para o Bling e não foi cancelada no caixa continua lá: avisa quais são
    var left=[]; allCx().forEach(function(k){ k.sales.forEach(function(s){ if(!s.canceled && s.bl && s.bl.st==="ok" && s.bl.id) left.push(s.bl.num || s.bl.id); }); });
    var el=$("wipe-bl"); el.hidden=!left.length;
    el.textContent = left.length ? "Atenção: "+plural(left.length,"venda de teste ficou","vendas de teste ficaram")+" no Bling sem cancelar (pedido nº "+left.slice(0,30).join(", ")+"). Apagar aqui não cancela no Bling: cancele no caixa antes, ou peça para cancelar no Bling." : "";
    $("wipe-box").hidden=false;
  });
  $("wipe-no").addEventListener("click", function(){ $("wipe-box").hidden=true; });
  $("wipe-ok").addEventListener("click", function(){
    var er=$("wipe-err"), now=Date.now();
    if(!managerBy($("wipe-pw").value)){ er.textContent="Senha errada."; er.hidden=false; return; }
    if($("wipe-word").value.trim().toUpperCase()!=="APAGAR"){ er.textContent="Escreva APAGAR para confirmar."; er.hidden=false; return; }
    if(blQueue().length){ er.textContent="Ainda há venda indo para o Bling. Espere terminar."; er.hidden=false; return; }
    Object.keys(DB.cx).forEach(function(id){
      lsDel("cx-"+id);
      if(ponte()) bcall("del", "cx-"+id).catch(function(){});
    });
    Object.keys(DB.rem).forEach(function(id){ lsDel("rem-"+id); });
    Object.keys(DB.prod).forEach(function(id){ lsDel("prod-"+id); });
    DB.cx={}; DB.rem={}; DB.prod={}; DB.vales={list:[], w:now}; DB.meta={wipedAt:now, live:now};
    Object.keys(DB.hist).forEach(function(key){ var H=DB.hist[key]; if(H.dev==="bling" || key.slice(0,7)==="0000-00") return; H.cx={}; delete H.pend; save("hist-"+key); });
    HW={sale:0, cx:0, rem:0, w:now}; lsSet("hw", HW);
    save("meta"); save("vales"); cadSync();
    $("wipe-pw").value=""; $("wipe-word").value=""; er.hidden=true; $("wipe-box").hidden=true; UI.force=null; renderAdmin();
  });

  /* ---------- telas ---------- */


  /* ---------- cadastro simples de produto novo (E-commerce cadastra; Retaguarda conserta). Em teste: ainda não mexe no Bling. ---------- */
  // NCM por tipo. Conferidos no Bling em 08/12/2026: Blusa, Camisa e Calça. Os outros são proposta e precisam do ok do contador.
  var TIPOS = [["Blusa","6106.10.00"],["Body","6114.30.00"],["Camisa","6206.40.00"],["Calça","6204.69.00"],["Short","6204.69.00"],["Saia","6204.53.00"],["Vestido","6204.43.00"],["Conjunto","6204.23.00"],["Casaco","6204.33.00"],["Tricô","6110.30.00"]];
  var GRADES = {letras:["PP","P","M","G","GG"], numeros:["34","36","38","40","42","44","46"], unico:["Único"]};
  function cadAll(){ return Object.keys(DB.prod).map(function(id){ return DB.prod[id]; }).sort(function(a,b){ return b.at-a.at; }); }
  function cadNome(p){ return p.nome+" - "+p.cor; }
  function cadPcs(p, dep){ return p.sizes.reduce(function(a,s){ return a+(dep ? s[dep] : s.site+s.loja); },0); }
  function cadSync(){   // põe as peças novas na busca do PDV e das remessas
    if(typeof CATALOG==="undefined") return;
    SKU_N=-1;
    for(var i=CATALOG.length-1;i>=0;i--) if(CATALOG[i].novo) CATALOG.splice(i,1);
    cadAll().forEach(function(p){ if(p.st==="cancelado") return; p.sizes.forEach(function(s){
      var label=p.nome+" "+p.cor+" "+s.t; CATALOG.push({sku:s.sku, nome:p.nome, label:label, preco:p.preco, k:norm(s.sku+" "+label), novo:p.id});
    }); });
  }
  function cadCode(){   // código de barras de 9 números, sem repetir
    var used={}; CATALOG.forEach(function(p){ used[p.sku]=1; }); cadAll().forEach(function(p){ p.sizes.forEach(function(s){ used[s.sku]=1; }); });
    for(;;){ var c=String(100000000+Math.floor(Math.random()*900000000)); if(!used[c]) return c; }
  }
  function cadNew(){ return {tipo:"", nome:"", cor:"", preco:"", grade:"letras", q:{}}; }
  function cadRead(){   // guarda o que está digitado antes de redesenhar
    var C=UI.rm.cad; if(!C || !$("cad-nome")) return;
    C.nome=$("cad-nome").value; C.cor=$("cad-cor").value; C.preco=$("cad-preco").value;
    [].forEach.call(document.querySelectorAll("#v-rem [data-cz]"), function(el){ var t=el.dataset.cz; if(!C.q[t]) C.q[t]={site:"", loja:""}; C.q[t][el.dataset.dep]=el.value; });
  }
  function cadForm(C, fix){
    var chips='<div class="chips" role="group" aria-label="Tipo de peça">'+TIPOS.map(function(t){ return '<button type="button" class="chip" data-ctipo="'+t[0]+'" aria-pressed="'+(C.tipo===t[0])+'">'+t[0]+'</button>'; }).join("")+'</div>';
    var ncm=TIPOS.filter(function(t){ return t[0]===C.tipo; })[0];
    var grades = fix ? '' : '<div class="chips" role="group" aria-label="Tamanhos">'+[["letras","P · M · G"],["numeros","36 · 38 · 40"],["unico","Único"]].map(function(g){ return '<button type="button" class="chip" data-cgrade="'+g[0]+'" aria-pressed="'+(C.grade===g[0])+'">'+g[1]+'</button>'; }).join("")+'</div>';
    var sizes = fix ? C.sizes.map(function(s){ return s.t; }) : GRADES[C.grade];
    var num=function(t, dep, ro){ var v=(C.q[t] && C.q[t][dep])||""; return ro ? '<span class="sub" style="align-self:center;text-align:center">'+(v||0)+'</span>' : '<input class="field" type="text" inputmode="numeric" data-cz="'+esc(t)+'" data-dep="'+dep+'" value="'+esc(String(v))+'" placeholder="0" aria-label="'+esc(t)+' '+dep+'" style="text-align:center">'; };
    return '<span class="lbl">Tipo</span>'+chips+(ncm ? '<p class="sub">NCM '+ncm[1]+'</p>' : '')+
      '<label class="lbl" for="cad-nome">Nome</label><input class="field" id="cad-nome" type="text" autocomplete="off" placeholder="Ex.: Blusa Victoria" value="'+esc(C.nome)+'">'+
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="group"><label class="lbl" for="cad-cor">Cor</label><input class="field" id="cad-cor" type="text" autocomplete="off" placeholder="Ex.: Rosa" value="'+esc(C.cor)+'"></div>'+
      '<div class="group"><label class="lbl" for="cad-preco">Preço</label><input class="field" id="cad-preco" type="text" inputmode="decimal" autocomplete="off" placeholder="R$" value="'+esc(String(C.preco))+'"></div></div>'+
      '<span class="lbl">Quantidade</span>'+grades+
      '<div style="display:grid;grid-template-columns:64px repeat(2,minmax(0,1fr));gap:8px;align-items:center"><span></span><span class="lbl" style="text-align:center">Site</span><span class="lbl" style="text-align:center">Loja</span>'+
      sizes.map(function(t){ return '<b>'+esc(t)+'</b>'+num(t,"site")+num(t,"loja",fix); }).join("")+'</div>';
  }
  function cadCheck(C, sizes){
    var pr=money(C.preco), n=0;
    if(!C.tipo) return "Escolha o tipo da peça.";
    if(!C.nome.trim()) return "Escreva o nome.";
    if(!C.cor.trim()) return "Escreva a cor.";
    if(!pr) return "Escreva o preço.";
    sizes.forEach(function(t){ var q=C.q[t]||{}; n+=(parseInt(q.site,10)||0)+(parseInt(q.loja,10)||0); });
    return n ? "" : "Ponha a quantidade de pelo menos um tamanho.";
  }
  function cadSave(u){
    var C=UI.rm.cad, sizes=GRADES[C.grade], er=cadCheck(C, sizes); if(er) return er;
    var ncm=TIPOS.filter(function(t){ return t[0]===C.tipo; })[0][1];
    var p={id:"p"+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36), st:"ativo", tipo:C.tipo, ncm:ncm, nome:clean(C.nome), cor:clean(C.cor), preco:money(C.preco), by:u.nome, at:Date.now(), sizes:[]};
    sizes.forEach(function(t){ var q=C.q[t]||{}, si=parseInt(q.site,10)||0, lo=parseInt(q.loja,10)||0; if(si+lo>0) p.sizes.push({t:t, sku:"", site:si, loja:lo}); });
    DB.prod[p.id]=p; p.sizes.forEach(function(s){ s.sku=cadCode(); });
    var loja=p.sizes.filter(function(s){ return s.loja>0; });
    if(loja.length){   // a parte da loja vai por remessa, para a loja conferir quando chegar
      var r={id:"r"+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36), n:remNextN("loja"), st:"caminho", to:"loja", by:u.nome, at:Date.now(), prod:p.id,
             items:loja.map(function(s){ return {sku:s.sku, label:p.nome+" "+p.cor+" "+s.t, qty:s.loja, rec:0, price:p.preco}; })};
      DB.rem[r.id]=r; p.rem=r.id; save("rem-"+r.id);
    }
    save("prod-"+p.id); cadSync(); UI.rm.id=p.id; UI.rm.mode="cadver"; UI.rm.just=true; UI.rm.cad=null;
    return "";
  }
  function cadFixSave(u){
    var p=DB.prod[UI.rm.id], C=UI.rm.cad; if(!p || !isBack(u)) return "Sem permissão.";
    var names=p.sizes.map(function(s){ return s.t; }); p.sizes.forEach(function(s){ if(!C.q[s.t]) C.q[s.t]={}; C.q[s.t].loja=s.loja; });
    var er=cadCheck(C, names); if(er) return er;
    p.tipo=C.tipo; p.ncm=TIPOS.filter(function(t){ return t[0]===C.tipo; })[0][1]; p.nome=clean(C.nome); p.cor=clean(C.cor); p.preco=money(C.preco);
    p.sizes.forEach(function(s){ s.site=parseInt(C.q[s.t].site,10)||0; });
    p.fixBy=u.nome; p.fixAt=Date.now(); save("prod-"+p.id); cadSync();
    var r=p.rem && DB.rem[p.rem]; if(r && r.st==="caminho"){ r.items.forEach(function(i){ var s=p.sizes.filter(function(x){ return x.sku===i.sku; })[0]; if(s){ i.label=p.nome+" "+p.cor+" "+s.t; i.price=p.preco; } }); save("rem-"+r.id); }
    UI.rm.mode="cadver"; UI.rm.cad=null; return "";
  }
  function cadLine(p){
    return '<button type="button" class="res" data-cver="'+esc(p.id)+'"><span><b>'+esc(cadNome(p))+'</b><span class="sub" style="display:block">'+plural(cadPcs(p),"peça","peças")+' · '+brl(p.preco)+' · '+fd(p.at)+'</span></span>'+(p.st==="cancelado" ? '<span class="pill bad">Cancelado</span>' : p.fixAt ? '<span class="pill off">Corrigido</span>' : '')+'</button>';
  }
  function cadScreens(u, R){
    var h="", p=R.id ? DB.prod[R.id] : null, back=isBack(u);
    if(R.mode==="cad"){
      if(!R.cad) R.cad=cadNew();
      h+='<div class="card"><h2>Cadastrar produto</h2>'+cadForm(R.cad, false)+'<p class="err" id="rem-err" role="alert" hidden></p><button type="button" class="btn pri" data-cad="save">Cadastrar</button></div>';
    }
    if(R.mode==="cadver" && p){
      var r=p.rem && DB.rem[p.rem];
      if(R.just) h+='<p class="verdict ok" role="status">Cadastrado.'+(r ? ' '+remNo(r)+' criada para a loja conferir.' : '')+'</p>';
      h+='<div class="card"><div class="between"><h2>'+esc(cadNome(p))+'</h2>'+(p.st==="cancelado" ? '<span class="pill bad">Cancelado</span>' : '')+'</div>'+
        '<p class="sub">'+esc(p.tipo)+' · NCM '+esc(p.ncm)+' · '+brl(p.preco)+'<br>Cadastrou '+esc(p.by)+' · '+fdt(p.at)+(p.fixAt ? '<br>Corrigiu '+esc(p.fixBy)+' · '+fdt(p.fixAt) : '')+'</p>'+
        '<div>'+p.sizes.map(function(s){ return '<div class="it"><div class="it-main"><div class="it-name">'+esc(s.t)+'<span class="sub">cód. '+esc(s.sku)+'</span></div><div class="it-r"><span class="sub">Site '+s.site+' · Loja '+s.loja+'</span></div></div></div>'; }).join("")+'</div>'+
        '<div class="between"><span class="lbl">Total</span><span><b>'+plural(cadPcs(p),"peça","peças")+'</b></span></div>'+
        (back && p.st!=="cancelado" ? '<button type="button" class="btn pri" data-cad="fix">Corrigir</button>' : '')+'</div>';
    }
    if(R.mode==="cadfix" && p && back){
      if(!R.cad){ R.cad={tipo:p.tipo, nome:p.nome, cor:p.cor, preco:String(p.preco).replace(".",","), grade:"", q:{}, sizes:p.sizes}; p.sizes.forEach(function(s){ R.cad.q[s.t]={site:s.site, loja:s.loja}; }); }
      h+='<div class="card"><h2>Corrigir cadastro</h2>'+cadForm(R.cad, true)+'<p class="err" id="rem-err" role="alert" hidden></p><button type="button" class="btn pri" data-cad="fixsave">Salvar</button>'+
        (R.ask ? '<div class="box warn"><p class="t">Cancelar este cadastro?</p><div class="btns"><button type="button" class="sm go" data-cad="del2">Cancelar cadastro</button><button type="button" class="sm" data-cad="nodel">Voltar</button></div></div>' : '<button type="button" class="alt-link" data-cad="del" style="justify-self:center">Cancelar este cadastro</button>')+'</div>';
    }
    return h;
  }
  function cadClick(e, u, R){
    var b;
    if((b=e.target.closest("[data-ctipo]"))){ cadRead(); R.cad.tipo=b.dataset.ctipo; renderRem(); return true; }
    if((b=e.target.closest("[data-cgrade]"))){ cadRead(); R.cad.grade=b.dataset.cgrade; renderRem(); return true; }
    if((b=e.target.closest("[data-cver]"))){ goRem("cadver", b.dataset.cver); return true; }
    if(!(b=e.target.closest("[data-cad]"))) return false;
    var k=b.dataset.cad, er;
    if(k==="new"){ if(u.papel==="envio" || isBack(u)) goRem("cad"); return true; }
    if(k==="save"){ if(!(u.papel==="envio" || isBack(u))) return true; cadRead(); er=cadSave(u); if(er) remErr(er); else { renderRem(); window.scrollTo(0,0); } return true; }
    if(k==="fix"){ if(isBack(u)){ R.mode="cadfix"; R.cad=null; R.ask=false; R.just=false; renderRem(); } return true; }
    if(k==="fixsave"){ cadRead(); er=cadFixSave(u); if(er) remErr(er); else { renderRem(); window.scrollTo(0,0); } return true; }
    if(k==="del"){ cadRead(); R.ask=true; renderRem(); return true; }
    if(k==="nodel"){ cadRead(); R.ask=false; renderRem(); return true; }
    if(k==="del2"){
      var p=DB.prod[R.id]; if(!p || !isBack(u)) return true;
      p.st="cancelado"; p.fixBy=u.nome; p.fixAt=Date.now(); save("prod-"+p.id); cadSync();
      var r=p.rem && DB.rem[p.rem]; if(r && r.st==="caminho"){ r.st="cancelada"; save("rem-"+r.id); }
      R.mode="cadver"; R.cad=null; R.ask=false; renderRem(); return true;
    }
    return true;
  }

  /* ---------- remessas: mercadoria que sai do Site e chega na Loja. Em teste: ainda não mexe no Bling. ---------- */
  var LOJA_REM = ["kamilla","dai"];   // quem cuida das remessas na loja
  function remSide(u){ return !u ? null : u.papel==="envio" ? "site" : LOJA_REM.indexOf(u.id)>=0 ? "loja" : null; }
  function remTo(r){ return r.to==="site" ? "site" : "loja"; }
  function remFrom(r){ return remTo(r)==="loja" ? "site" : "loja"; }
  function canRec(u, r){ var s=remSide(u); return !!s && (!r || remTo(r)===s); }   // só confere quem está no lado que recebe
  function pNome(p){ return p==="site" ? "E-commerce" : "Loja"; }
  function pEm(p){ return p==="site" ? "no e-commerce" : "na loja"; }
  function pDe(p){ return p==="site" ? "do e-commerce" : "da loja"; }
  function pPara(p){ return p==="site" ? "para o e-commerce" : "para a loja"; }
  function remDir(r){ return pNome(remFrom(r))+" → "+pNome(remTo(r)); }
  function remAll(){ return Object.keys(DB.rem).map(function(id){ return DB.rem[id]; }); }
  function canSend(u){ return !!u && (isBack(u) || !!remSide(u)); }
  function remBy(id){ return DB.rem[id]; }
  function remPcs(r){ return r.items.reduce(function(a,i){ return a+i.qty; },0); }
  function remGot(r){ return r.items.reduce(function(a,i){ return a+i.rec; },0); }
  function remDiffs(r){ return r.st==="conferida" ? r.items.filter(function(i){ return i.rec!==i.qty; }) : []; }
  function remOpen(){ var n=0; remAll().forEach(function(r){ remDiffs(r).forEach(function(i){ if(!i.res) n++; }); }); return n; }
  function remPrune(){   // remessa antiga e resolvida sai da memória deste aparelho (continua guardada no servidor)
    var now=Date.now();
    Object.keys(DB.rem).forEach(function(id){ var r=DB.rem[id], old = r.st==="cancelada" ? now-(r.u||r.at)>7*DAY : (r.st==="conferida" && !remDiffs(r).some(function(i){ return !i.res; }) && now-(r.confAt||0)>45*DAY);
      if(old){ delete DB.rem[id]; lsDel("rem-"+id); } });
  }
  function remWay(){ return remAll().filter(function(r){ return r.st==="caminho"; }); }
  function remNextN(to){   // E-commerce → Loja: número ímpar · Loja → E-commerce: par. Dois aparelhos nunca criam o mesmo número.
    var m=HW.rem||0; remAll().forEach(function(x){ if(x.n>m) m=x.n; });
    var n=m+1; if((n%2===1) !== (to!=="site")) n++;
    HW.rem=n; lsSet("hw", HW); return n;
  }
  function remLock(r){ if(!DEV) devInit(); return !!(r && r.cdev && r.cdev!==DEV); }   // outra pessoa está conferindo em outro aparelho
  function remNo(r){ return "Remessa "+String(r.n).padStart(4,"0"); }
  function remPill(i){ var d=i.rec-i.qty; return d===0 ? '<span class="pill ok">Certo</span>' : d<0 ? '<span class="pill bad">'+(-d)+' a menos</span>' : '<span class="pill warn">'+d+' a mais</span>'; }
  function remStPill(r){
    if(r.st==="cancelada") return '<span class="pill bad">Cancelada</span>';
    if(r.st==="caminho") return '<span class="pill warn">A caminho</span>';
    var d=remDiffs(r), o=d.filter(function(i){ return !i.res; }).length;
    return !d.length ? '<span class="pill ok">Tudo certo</span>' : o ? '<span class="pill bad">'+plural(o,"pendência","pendências")+'</span>' : '<span class="pill off">Resolvida</span>';
  }
  function remIt(label, sku, sub, right){ return '<div class="it"><div class="it-main"><div class="it-name">'+esc(label)+'<span class="sub">cód. '+esc(sku)+(sub ? ' · '+esc(sub) : '')+'</span></div><div class="it-r">'+right+'</div></div></div>'; }
  function remStep(attr, sku, n){ return '<div class="qty"><button type="button" '+attr+'="-1" data-k="'+esc(sku)+'" aria-label="Tirar uma">−</button><span>'+n+'</span><button type="button" '+attr+'="1" data-k="'+esc(sku)+'" aria-label="Pôr mais uma">+</button></div>'; }
  function remDraftN(){ return UI.rm.draft.reduce(function(a,i){ return a+i.qty; },0); }
  function remDraftHTML(){
    var d=UI.rm.draft;
    return (d.length ? d.map(function(i){ return remIt(i.label, i.sku, "", remStep("data-dq", i.sku, i.qty)); }).join("") : '<p class="none">Nenhuma peça ainda.</p>')+
      '<div class="between" style="padding-top:12px"><span class="lbl">Total</span><span class="big" style="font-size:34px">'+plural(remDraftN(),"peça","peças")+'</span></div>';
  }
  function remResHTML(){
    var q=($("rem-q") ? $("rem-q").value : "").trim(); if(!q) return "";
    var hits=search(q, 60);
    return hits.length ? hits.map(function(p){ return '<button type="button" class="res" data-dadd="'+esc(p.sku)+'"><span><b>'+esc(p.label)+'</b><span class="sub" style="display:block">cód. '+esc(p.sku)+'</span></span><span class="price">Adicionar</span></button>'; }).join("") : '<p class="none">Não achei essa peça.</p>';
  }
  function remAdd(p){ var d=UI.rm.draft, it=d.filter(function(x){ return x.sku===p.sku; })[0]; if(it) it.qty++; else d.push({sku:p.sku, label:p.label, qty:1, price:p.preco||0}); }
  function remConfHTML(r, ro){
    return r.items.map(function(i){
      var f=i.qty-i.rec;
      var st = i.extra ? '<b style="color:var(--warn)">Não estava na remessa</b>' : f===0 ? '<b style="color:var(--ok)">Completo</b>' : f>0 ? '<b style="color:var(--bad)">'+(f===1 ? "Falta 1" : "Faltam "+f)+'</b>' : '<b style="color:var(--warn)">'+(-f)+' a mais</b>';
      return '<div class="it"><div class="it-main"><div class="it-name">'+esc(i.label)+'<span class="sub">'+(i.extra ? '' : 'Tem que ter '+i.qty+' · ')+st+'</span></div><div class="it-r">'+(ro ? '<span class="price">'+i.rec+'</span>' : remStep("data-cq", i.sku, i.rec))+'</div></div></div>';
    }).join("")+
      '<div class="between" style="padding-top:12px"><span class="lbl">Contei</span><span class="big" style="font-size:34px">'+remGot(r)+' de '+remPcs(r)+'</span></div>';
  }
  function remReport(r){
    var L=[], tot=0, done=r.st==="conferida";
    L.push(remNo(r).toUpperCase()+" · "+remDir(r));
    L.push("Enviou: "+r.by+" · "+fdt(r.at));
    if(r.st==="cancelada") L.push("CANCELADA por "+(r.cancBy||"")+" · "+fdt(r.cancAt||r.at));
    if(done) L.push("Conferiu: "+r.confBy+" · "+fdt(r.confAt));
    L.push("");
    r.items.forEach(function(i){
      var d=i.rec-i.qty;
      L.push(i.qty+"x "+i.label+" · "+brl(i.price||0)+" cada"+(done ? " · chegou "+i.rec+(d ? " ("+Math.abs(d)+(d<0 ? " a menos" : " a mais")+")" : "") : ""));
    });
    L.push("");
    L.push("Enviadas: "+plural(remPcs(r),"peça","peças"));
    if(done){ L.push("Chegaram: "+plural(remGot(r),"peça","peças")); var n=remDiffs(r).length; L.push(n ? plural(n,"peça com diferença","peças com diferença") : "Tudo certo"); }
    return L.join("\n");
  }
  function remOpts(r, it){
    var de=remFrom(r), pa=remTo(r);
    return it.rec<it.qty
      ? [{k:"achou", t:"Achou "+pEm(pa)}, {k:"origem", t:"Ficou "+pEm(de)}, {k:"perda", t:"Perdida"}]
      : [{k:"fica", t:"Fica "+pEm(pa)}, {k:"volta", t:"Devolver "+pPara(de)}];
  }
  function remLine(r){
    var rec = r.st==="caminho" && canRec(UI.user, r);
    return '<button type="button" class="res" '+(rec ? 'data-conf' : 'data-ver')+'="'+esc(r.id)+'"><span><b>'+remNo(r)+'</b><span class="sub" style="display:block">'+remDir(r)+' · '+plural(remPcs(r),"peça","peças")+' · '+fd(r.at)+'</span></span>'+(rec ? '<span class="pill warn">Conferir</span>' : remStPill(r))+'</button>';
  }
  function renderRem(){
    var u=UI.user, R=UI.rm, back=isBack(u), snd=canSend(u), side=remSide(u), h="", r=R.id ? remBy(R.id) : null;
    if((R.mode==="conf" || R.mode==="ver") && !r) R.mode="home";
    if(/^cad/.test(R.mode) && R.mode!=="cad" && !DB.prod[R.id]) R.mode="home";
    if(R.mode==="cad" && !(back || (u && u.papel==="envio"))) R.mode="home";
    if(R.mode==="conf" && (r.st!=="caminho" || !canRec(u, r))) R.mode="ver";
    if(R.mode==="nova" && !snd) R.mode="home";
    var only = !!u && u.papel==="envio" && R.mode==="home";
    h+='<div class="between">'+(only ? '<span></span>' : '<button type="button" class="alt-link" data-rm="'+(R.mode==="home" ? "exit" : "home")+'">Voltar</button>')+(/^cad/.test(R.mode) ? '<span class="pill warn">Teste · ainda não vai para o Bling</span>' : '<span></span>')+'</div>';
    var list=function(title, arr, empty, pill){ return '<div class="card"><div class="between"><h2>'+title+'</h2>'+(pill||'')+'</div><div>'+(arr.length ? arr.map(remLine).join("") : '<p class="none">'+empty+'</p>')+'</div></div>'; };
    if(R.mode==="home"){
      var way=remWay().sort(function(a,b){ return b.at-a.at; }), done=remAll().filter(function(x){ return x.st==="conferida"; }).sort(function(a,b){ return b.confAt-a.confAt; }).slice(0,20);
      if(snd) h+='<button type="button" class="btn pri" data-rm="nova">Nova remessa</button>';
      if(u && u.papel==="envio") h+='<button type="button" class="btn sec" data-cad="new">Cadastrar produto</button>';
      if(back){
        var df=[]; remAll().forEach(function(x){ remDiffs(x).forEach(function(i){ if(!i.res) df.push({r:x, i:i}); }); });
        h+='<div class="card"><div class="between"><h2>Pendências</h2>'+(df.length ? '<span class="pill bad">'+plural(df.length,"pendência","pendências")+'</span>' : '<span class="pill ok">Nenhuma</span>')+'</div>'+(df.length ? '<div>'+df.map(function(d){
          var n=Math.abs(d.i.rec-d.i.qty), menos=d.i.rec<d.i.qty;
          return '<div class="grp"><p class="ln"><b>'+esc(d.i.label)+'</b></p>'+
            '<p class="ln" style="color:var(--'+(menos ? "bad" : "warn")+')"><b>Chegou '+n+' a '+(menos ? "menos" : "mais")+' '+pEm(remTo(d.r))+'</b></p>'+
            '<p class="sub">'+remNo(d.r)+' · enviou '+d.i.qty+' · chegou '+d.i.rec+'</p>'+
            '<div class="btns">'+remOpts(d.r, d.i).map(function(o){ return '<button type="button" class="sm line" data-res="'+o.k+'" data-id="'+esc(d.r.id)+'" data-k="'+esc(d.i.sku)+'">'+esc(o.t)+'</button>'; }).join("")+'</div></div>';
        }).join("")+'</div>' : '')+'</div>';
        h+=list("A caminho", way, "Nenhuma.");
      } else {
        var inc=way.filter(function(x){ return canRec(u, x); }), oth=way.filter(function(x){ return !canRec(u, x); });
        h+=list("Para receber", inc, "Nada para receber.", inc.length ? '<span class="pill warn">'+plural(inc.length,"remessa","remessas")+'</span>' : '');
        h+=list("Enviadas", oth, "Nenhuma a caminho.");
      }
      h+=list("Conferidas", done, "Nenhuma ainda.");
      if(back || (u && u.papel==="envio")){ var cads=cadAll().slice(0,20); h+='<div class="card"><div class="between"><h2>Produtos cadastrados</h2></div><div>'+(cads.length ? cads.map(cadLine).join("") : '<p class="none">Nenhum ainda.</p>')+'</div></div>'; }
    }
    h+=cadScreens(u, R);
    if(R.mode==="nova"){
      if(side) R.to = side==="loja" ? "site" : "loja"; else if(R.to!=="site") R.to="loja";
      h+='<div class="card"><div class="between"><h2>Nova remessa</h2><span class="pill ink">'+remDir({to:R.to})+'</span></div>'+
        (side ? '' : '<div class="btns"><button type="button" class="sm '+(R.to==="loja" ? "go" : "line")+'" data-rm="to-loja">E-commerce → Loja</button><button type="button" class="sm '+(R.to==="site" ? "go" : "line")+'" data-rm="to-site">Loja → E-commerce</button></div>')+
        '<div class="group"><input class="search" id="rem-q" type="text" autocomplete="off" placeholder="Bipe ou busque a peça" aria-label="Bipe ou busque a peça"><div class="results" id="rem-res"></div></div>'+
        scanBtn()+
        '<div id="rem-draft">'+remDraftHTML()+'</div><p class="err" id="rem-err" role="alert" hidden></p>'+
        '<button type="button" class="btn pri" data-rm="send">Enviar</button></div>';
    }
    if(R.mode==="conf"){
      var lock=remLock(r);
      h+='<div class="card"><div class="between"><h2>'+remNo(r)+'</h2><span class="pill ink">'+remDir(r)+'</span></div>'+
        '<div class="box"><div class="between"><span class="lbl">Tem que chegar</span><span class="big" style="font-size:34px">'+plural(remPcs(r),"peça","peças")+'</span></div></div>'+
        (lock ? '<div class="box warn"><p class="t">'+esc(r.cby||"Outra pessoa")+' está conferindo esta remessa em outro aparelho.</p><div class="btns"><button type="button" class="sm go" data-rm="take">Conferir aqui</button></div></div>'
              : '<input class="search" id="rem-bip" type="text" autocomplete="off" placeholder="Bipe a peça" aria-label="Bipe a peça que chegou">'+scanBtn())+
        '<p class="err" id="rem-err" role="alert" hidden></p><div id="rem-conf">'+remConfHTML(r, lock)+'</div>'+
        (lock ? '' : R.ask ? '<div class="box warn"><p class="t">Contei '+remGot(r)+' de '+remPcs(r)+'. Fechar assim mesmo?</p><div class="btns"><button type="button" class="sm go" data-rm="done2">Fechar</button><button type="button" class="sm" data-rm="noask">Voltar</button></div></div>' : '<button type="button" class="btn pri" data-rm="done">Terminei de conferir</button>')+'</div>';
    }
    if(R.mode==="ver"){
      var cf=r.st==="conferida", canc=r.st==="caminho" && remGot(r)===0 && (back || side===remFrom(r));
      if(R.just) h+='<p class="verdict ok" role="status">Conferência fechada. Copie o relatório e mande no WhatsApp.</p>';
      h+='<div class="card"><div class="between"><h2>'+remNo(r)+'</h2>'+remStPill(r)+'</div>'+
        '<p class="sub">'+remDir(r)+'<br>Enviou '+esc(r.by)+' · '+fdt(r.at)+(cf ? '<br>Conferiu '+esc(r.confBy)+' · '+fdt(r.confAt) : '')+(r.st==="cancelada" ? '<br>Cancelou '+esc(r.cancBy||"")+' · '+fdt(r.cancAt||r.at) : '')+'</p>'+
        '<div>'+r.items.map(function(i){
          return '<div class="it"><div class="it-main"><div class="it-name">'+esc(i.label)+'<span class="sub">'+(cf ? 'Enviou '+i.qty+' · Chegou '+i.rec+(i.res ? ' · '+esc(i.res) : '') : brl(i.price||0)+' cada')+'</span></div><div class="it-r">'+(cf ? remPill(i) : '<span class="price">× '+i.qty+'</span>')+'</div></div></div>';
        }).join("")+'</div>'+
        '<div class="between"><span class="lbl">Total</span><span><b>'+plural(remPcs(r),"peça","peças")+'</b></span></div>'+
        (r.st==="caminho" && canRec(u, r) ? '<button type="button" class="btn pri" data-conf="'+esc(r.id)+'">Conferir</button>' : '')+
        '<button type="button" class="btn sec" data-rm="copy">Copiar relatório</button>'+
        (canc ? (R.ask ? '<div class="box warn"><p class="t">Cancelar esta remessa? Ela some da lista de quem ia receber.</p><div class="btns"><button type="button" class="sm danger" data-rm="canc2">Cancelar remessa</button><button type="button" class="sm" data-rm="noask">Voltar</button></div></div>' : '<button type="button" class="alt-link" data-rm="canc" style="justify-self:center">Cancelar esta remessa</button>') : '')+
        '<pre id="rem-rep" hidden style="white-space:pre-wrap;font:inherit;font-size:14px;margin:0;user-select:all">'+esc(remReport(r))+'</pre></div>';
    }
    $("v-rem").innerHTML=h;
    if(scanCan() && (R.mode==="conf" || R.mode==="nova" || R.mode==="home")) scanWarm();
    var fine=false; try{ fine=window.matchMedia("(pointer:fine)").matches; }catch(e){}
    if(fine){ var f=$("rem-q") || $("rem-bip"); if(f) f.focus(); }
  }
  function goRem(mode, id){ UI.rm={mode:mode||"home", id:id||null, draft:[], ask:false, to:"loja"}; if(mode==="conf") pullMaybe(); go("rem"); }
  function remErr(m){ var e=$("rem-err"); if(!e) return; e.textContent=m||""; e.hidden=!m; }
  function remCount(sku, n){
    var r=remBy(UI.rm.id); if(!r || r.st!=="caminho") return;
    if(remLock(r)){ renderRem(); return; }
    var it=r.items.filter(function(x){ return x.sku===sku; })[0];
    if(!it){ var p=bySku(sku); if(!p || n<0){ remErr("Não achei essa peça."); return; } it={sku:p.sku, label:p.label, qty:0, rec:0, extra:true, price:p.preco||0}; r.items.push(it); }
    it.rec=Math.max(0, it.rec+n);
    if(it.extra && it.rec===0) r.items=r.items.filter(function(x){ return x!==it; });
    r.cdev=DEV; r.cby=UI.user.nome; r.cAt=Date.now();
    UI.rm.ask=false; save("rem-"+r.id); remErr(""); $("rem-conf").innerHTML=remConfHTML(r);
  }
  function remFinish(){
    var r=remBy(UI.rm.id); if(!r || r.st!=="caminho" || !canRec(UI.user, r)) return;
    if(remLock(r)){ renderRem(); return; }
    r.st="conferida"; r.confBy=UI.user.nome; r.confAt=Date.now(); save("rem-"+r.id); UI.rm.mode="ver"; UI.rm.ask=false; UI.rm.just=true; renderRem(); window.scrollTo(0,0);
  }
  $("v-rem").addEventListener("click", function(e){
    var b, R=UI.rm, u=UI.user;
    if(cadClick(e, u, R)) return;
    if((b=e.target.closest("[data-rm]"))){
      var k=b.dataset.rm;
      if(k==="scan"){ scanOpen(); return; }
      if(k==="exit"){ route(); return; }
      if(k==="home"){ goRem(); return; }
      if(k==="nova"){ if(canSend(u)) goRem("nova"); return; }
      if(k==="to-loja" || k==="to-site"){ R.to = k==="to-site" ? "site" : "loja"; renderRem(); return; }
      if(k==="send"){
        if(!canSend(u)) return;
        if(!R.draft.length){ remErr("Ponha pelo menos uma peça."); return; }
        var r={id:"r"+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36), n:remNextN(R.to==="site" ? "site" : "loja"), st:"caminho", to:(R.to==="site" ? "site" : "loja"), by:u.nome, at:Date.now(), items:R.draft.map(function(i){ return {sku:i.sku, label:i.label, qty:i.qty, rec:0, price:i.price||0}; })};
        DB.rem[r.id]=r; save("rem-"+r.id); goRem("ver", r.id); return;
      }
      if(k==="done"){ var rr=remBy(R.id); if(rr && remGot(rr)!==remPcs(rr)){ R.ask=true; renderRem(); } else remFinish(); return; }
      if(k==="done2"){ remFinish(); return; }
      if(k==="noask"){ R.ask=false; renderRem(); return; }
      if(k==="take"){ var tr=remBy(R.id); if(tr && tr.st==="caminho" && canRec(u, tr)){ if(!DEV) devInit(); tr.cdev=DEV; tr.cby=u.nome; tr.cAt=Date.now(); save("rem-"+tr.id); renderRem(); } return; }
      if(k==="canc"){ R.ask=true; renderRem(); return; }
      if(k==="canc2"){
        var xr=remBy(R.id); R.ask=false;
        if(xr && xr.st==="caminho" && remGot(xr)===0 && (isBack(u) || remSide(u)===remFrom(xr))){ xr.st="cancelada"; xr.cancBy=u.nome; xr.cancAt=Date.now(); save("rem-"+xr.id); }
        renderRem(); return;
      }
      if(k==="copy"){
        var cr=remBy(R.id); if(!cr) return; var txt=remReport(cr);
        var okc=function(){ b.textContent="Relatório copiado"; setTimeout(function(){ b.textContent="Copiar relatório"; }, 1800); };
        var fbc=function(){ try{ var pre=$("rem-rep"); pre.hidden=false; var rg=document.createRange(); rg.selectNodeContents(pre); var sl=getSelection(); sl.removeAllRanges(); sl.addRange(rg); b.textContent="Selecionado: copie"; }catch(x){} };
        try{ navigator.clipboard.writeText(txt).then(okc, fbc); }catch(x){ fbc(); }
        return;
      }
    }
    if((b=e.target.closest("[data-conf]"))){ if(canRec(u, remBy(b.dataset.conf))) goRem("conf", b.dataset.conf); return; }
    if((b=e.target.closest("[data-ver]"))){ goRem("ver", b.dataset.ver); return; }
    if((b=e.target.closest("[data-dadd]"))){ var p=bySku(b.dataset.dadd); if(p){ remAdd(p); remErr(""); $("rem-draft").innerHTML=remDraftHTML(); } return; }
    if((b=e.target.closest("[data-dq]"))){
      var it=R.draft.filter(function(x){ return x.sku===b.dataset.k; })[0]; if(!it) return;
      it.qty+= +b.dataset.dq; if(it.qty<=0) R.draft=R.draft.filter(function(x){ return x!==it; });
      $("rem-draft").innerHTML=remDraftHTML(); return;
    }
    if((b=e.target.closest("[data-cq]"))){ remCount(b.dataset.k, +b.dataset.cq); return; }
    if((b=e.target.closest("[data-res]"))){
      if(!isBack(u)) return;
      var x=remBy(b.dataset.id), i=x && x.items.filter(function(y){ return y.sku===b.dataset.k; })[0]; if(!i) return;
      var op=remOpts(x, i).filter(function(o){ return o.k===b.dataset.res; })[0]; if(!op) return;
      i.res=op.t; i.resK=op.k; i.resBy=u.nome; i.resAt=Date.now(); save("rem-"+x.id); renderRem();
    }
  });
  $("v-rem").addEventListener("input", function(e){ if(e.target.id==="rem-q") $("rem-res").innerHTML=remResHTML(); });
  $("v-rem").addEventListener("keydown", function(e){
    if(e.key!=="Enter") return;
    var t=e.target, v=t.value.trim(); if(!v) return;
    if(t.id==="rem-q"){ var p=bySku(v); if(p){ e.preventDefault(); remAdd(p); t.value=""; $("rem-res").innerHTML=""; remErr(""); $("rem-draft").innerHTML=remDraftHTML(); } return; }
    if(t.id==="rem-bip"){ e.preventDefault(); t.value=""; remCount(v, 1); }
  });
  $("ad-rem").addEventListener("click", function(){ goRem(); });
  $("ad-imp").addEventListener("click", impToggle);
  $("rem-alert").addEventListener("click", function(){ if(canRec(UI.user)) goRem(); });
  $("open-rem").addEventListener("click", function(){ goRem(); });

  // ---------- Leitor pela câmera do celular (Remessas) ----------
  // Só carrega quando a pessoa entra em Remessas num celular. Os botões + e − e o bip do leitor continuam iguais.
  var SC = {on:false, gen:0, st:null, tk:null, eng:null, lib:null, busy:false, arm:false, pause:false, ask:null, seen:{}, last:null, vt:0, prev:0,
            cost:0, frames:0, hits:0, fails:0, re:0, maxW:1100, geo:null, cv:null, cx:null, cams:[], ci:-1, dev:null, torch:false, ac:null, wl:null, err:false, lastFrame:0, lastHit:0, ov:""};
  var SC_OPTS = {formats:["Code128","Code39","Code93","Codabar","ITF","EAN13","EAN8","UPCA","UPCE"], tryHarder:true, tryRotate:true, tryInvert:false, tryDownscale:true, maxNumberOfSymbols:4, textMode:"Plain"};
  var SC_TIP = "Aponte para o código de barras";
  function scanCan(){
    if(SC.can!==undefined) return SC.can;
    var ok=false;
    try{ ok=!!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.WebAssembly && window.self===window.top && window.matchMedia("(pointer:coarse)").matches); }catch(e){}
    return (SC.can=ok);
  }
  function scanBtn(){ return scanCan() ? '<button type="button" class="btn sec" data-rm="scan">Ler com a câmera</button>' : ''; }
  // o leitor (2 arquivos na pasta zx) só é baixado uma vez; depois fica guardado no aparelho
  function scanLib(){
    if(SC.lib) return SC.lib;
    var p=new Promise(function(ok, no){
      if(window.ZXingWASM){ ok(); return; }
      var s=document.createElement("script"), t=setTimeout(function(){ no(new Error("lib")); }, 25000);
      s.src="zx/reader.js"; s.async=true;
      s.onload=function(){ clearTimeout(t); if(window.ZXingWASM) ok(); else no(new Error("lib")); };
      s.onerror=function(){ clearTimeout(t); try{ s.remove(); }catch(e){} no(new Error("lib")); };
      document.head.appendChild(s);
    }).then(function(){
      return window.ZXingWASM.prepareZXingModule({overrides:{locateFile:function(f, pre){ return /\.wasm$/.test(f) ? "zx/zxing_reader.wasm" : pre+f; }}, fireImmediately:true});
    }).then(function(){ SC.eng=window.ZXingWASM; });
    SC.lib=p; p.catch(function(){ if(SC.lib===p) SC.lib=null; });
    return p;
  }
  function scanWarm(){ if(SC.lib || SC.warm) return; SC.warm=setTimeout(function(){ SC.warm=0; scanLib().catch(function(){}); }, 400); }
  function scanOk(){
    var R=UI.rm, u=UI.user; if(!u || UI.view!=="rem" || !R) return false;
    if(R.mode==="conf"){ var r=remBy(R.id); return !!(r && r.st==="caminho" && canRec(u, r) && !remLock(r)); }
    return R.mode==="nova" && canSend(u);
  }
  function scanMsg(m, cls, ms){
    var e=$("scan-msg"); clearTimeout(SC.msgT);
    e.textContent=m||SC_TIP; e.className="scan-msg"+(m && cls ? " "+cls : "");
    if(m && ms) SC.msgT=setTimeout(function(){ if(SC.on) scanUI(); }, ms);
  }
  function scanFlash(c){ var b=$("scan-box"); clearTimeout(SC.flT); b.className="scan-box "+c; SC.flT=setTimeout(function(){ b.className="scan-box"; }, 380); }
  function scanSound(){ try{ var A=window.AudioContext||window.webkitAudioContext; if(!A) return; if(!SC.ac) SC.ac=new A(); if(SC.ac.state!=="running") SC.ac.resume(); }catch(e){} }
  function scanBeep(ok){
    try{ if(navigator.vibrate) navigator.vibrate(ok ? 70 : [70,70,70]); }catch(e){}
    try{
      var a=SC.ac; if(!a || a.state!=="running") return;
      var o=a.createOscillator(), g=a.createGain(), t=a.currentTime, d=ok ? 0.09 : 0.26;
      o.type="square"; o.frequency.value=ok ? 1568 : 311;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t+0.01); g.gain.exponentialRampToValueAtTime(0.0001, t+d);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+d+0.02);
    }catch(e){}
  }
  // o que aparece em cima (total) e embaixo (última peça lida)
  function scanUI(){
    if(!SC.on) return;
    var R=UI.rm, conf=R.mode==="conf", r=conf ? remBy(R.id) : null, it=null, all=false;
    if(conf && r){
      $("scan-l").textContent="Contei"; $("scan-n").textContent=remGot(r)+" de "+remPcs(r);
      it=r.items.filter(function(x){ return x.sku===SC.last; })[0];
      all=remGot(r)===remPcs(r) && r.items.every(function(x){ return x.rec===x.qty; });
    } else {
      $("scan-l").textContent="Nesta remessa"; $("scan-n").textContent=plural(remDraftN(),"peça","peças");
      it=R.draft.filter(function(x){ return x.sku===SC.last; })[0];
    }
    $("scan-x").className="scan-btn"+(all ? " go" : "");
    $("scan-last").hidden=SC.pause || SC.err; $("scan-last").classList.toggle("none", !it);   // o lugar fica reservado: o quadro não pula
    if(it){ $("scan-name").textContent=it.label; $("scan-c").textContent = conf ? (it.extra ? String(it.rec) : it.rec+" de "+it.qty) : "× "+it.qty; }
    $("scan-ask").hidden=!SC.pause; $("scan-tools").hidden=SC.pause || SC.err;
    $("scan-err").hidden=!SC.err; $("scan-box").classList.toggle("off", SC.err);
    $("scan-msg").hidden=SC.pause || SC.err;
    if(!SC.pause && !SC.err){ clearTimeout(SC.msgT); if(all) scanMsg("Contei tudo. Pode voltar.", "ok"); else scanMsg(SC.wait || ""); }
  }
  function scanStopCam(){
    var v=$("scan-v");
    try{ if(SC.tk) SC.tk.onended=null; }catch(e){}
    try{ if(SC.st) SC.st.getTracks().forEach(function(t){ t.stop(); }); }catch(e){}
    SC.st=null; SC.tk=null; SC.torch=false; SC.cg=(SC.cg||0)+1; $("scan-torch").classList.remove("on");
    try{ v.pause(); v.srcObject=null; }catch(e){}
  }
  function scanWant(dev){ var v={width:{ideal:1920}, height:{ideal:1080}}; if(dev) v.deviceId={exact:dev}; else v.facingMode={ideal:"environment"}; return {audio:false, video:v}; }
  function scanCam(){
    var v=$("scan-v"), md=navigator.mediaDevices, my;
    scanStopCam(); my=SC.cg; SC.err=false; SC.wait="Ligando a câmera…"; SC.geo=null; scanUI();
    var libP=scanLib(); libP.catch(function(){});
    md.getUserMedia(scanWant(SC.dev)).catch(function(e){
      if(!SC.dev) throw e;
      SC.dev=null; try{ localStorage.removeItem("soffi-cam"); }catch(x){}   // a câmera guardada sumiu: volta para a de trás padrão
      return md.getUserMedia(scanWant(null));
    }).then(function(st){
      if(my!==SC.cg || !SC.on || document.hidden){ try{ st.getTracks().forEach(function(t){ t.stop(); }); }catch(e){} return; }   // pedido antigo: desliga na hora
      SC.st=st; SC.tk=st.getVideoTracks()[0];
      if(SC.tk) SC.tk.onended=function(){ if(SC.on && my===SC.cg && !document.hidden) scanRestart(); };
      v.muted=true; v.setAttribute("playsinline",""); v.srcObject=st;
      try{ var pl=v.play(); if(pl && pl.catch) pl.catch(function(){}); }catch(e){}
      scanTune(); scanCams(); scanWake();
      SC.wait="Ligando o leitor…"; scanUI();
      var slow=new Promise(function(ok, no){ setTimeout(function(){ no(new Error("lib")); }, 30000); });
      return Promise.race([libP, slow]).then(function(){
        if(my!==SC.cg || !SC.on) return;
        SC.wait=""; SC.lastFrame=Date.now(); SC.lastHit=Date.now(); SC.prev=Date.now(); scanUI(); scanNext(0);
      }, function(){ if(my===SC.cg && SC.on) scanFail("lib"); });
    }, function(e){ if(my===SC.cg && SC.on) scanFail(e); });
  }
  function scanRestart(){ if(++SC.re>3){ scanFail(null); return; } scanCam(); }
  // foco contínuo, um pouco de zoom (para não precisar chegar perto demais) e lanterna, quando o aparelho deixa
  function scanTune(){
    var t=SC.tk, caps={}, adv={};
    try{ caps=(t && t.getCapabilities) ? (t.getCapabilities()||{}) : {}; }catch(e){ caps={}; }
    try{ if(caps.focusMode && caps.focusMode.indexOf("continuous")>=0) adv.focusMode="continuous"; }catch(e){}
    try{ if(caps.zoom && caps.zoom.max>=1.5) adv.zoom=Math.max(caps.zoom.min||1, Math.min(2, caps.zoom.max)); }catch(e){}
    try{ if(Object.keys(adv).length){ var p=t.applyConstraints({advanced:[adv]}); if(p && p.catch) p.catch(function(){}); } }catch(e){}
    $("scan-torch").hidden=!caps.torch;
  }
  function scanCams(){
    var md=navigator.mediaDevices; if(!md.enumerateDevices) return;
    md.enumerateDevices().then(function(L){
      var cur=""; try{ cur=SC.tk.getSettings().deviceId||""; }catch(e){}
      var all=L.filter(function(d){ return d.kind==="videoinput" && d.deviceId; });
      var back=all.filter(function(d){ return !/front|frontal|user|selfie|facetime|anterior/i.test(d.label||""); });
      if(!back.some(function(d){ return d.deviceId===cur; })) back=all;
      SC.cams=back.map(function(d){ return d.deviceId; }); SC.ci=SC.cams.indexOf(cur);
      $("scan-cam").hidden=SC.cams.length<2;
    }, function(){});
  }
  function scanWake(){ try{ if(navigator.wakeLock && !SC.wl) navigator.wakeLock.request("screen").then(function(w){ if(SC.on) SC.wl=w; else w.release(); }, function(){}); }catch(e){} }
  function scanFail(e){
    var n=e && e.name, m;
    if(e==="lib") m="Não consegui ligar o leitor. Veja a internet e tente de novo.";
    else if(n==="NotAllowedError" || n==="SecurityError") m="A câmera está bloqueada. Libere a câmera para este aplicativo nos ajustes do celular.";
    else if(n==="NotFoundError" || n==="OverconstrainedError") m="Não achei câmera neste aparelho.";
    else if(n==="NotReadableError" || n==="AbortError") m="A câmera está ocupada em outro aplicativo. Feche o outro e tente de novo.";
    else m="Não consegui ligar a câmera. Tente de novo.";
    if(e==="lib" && !SC.eng) SC.lib=null;   // da próxima vez tenta baixar o leitor de novo
    scanStopCam(); SC.err=true; SC.pause=false; SC.ask=null; SC.wait="";
    $("scan-et").textContent=m+" Você pode conferir pelos botões + e −."; scanUI();
  }
  function scanOpen(){
    if(SC.on || !scanCan() || !scanOk()) return;
    SC.on=true; SC.gen++; SC.seen={}; SC.last=null; SC.ask=null; SC.pause=false; SC.busy=false; SC.arm=false; SC.err=false; SC.fails=0; SC.re=0; SC.frames=0; SC.hits=0; SC.vt=0; SC.cost=0; SC.miss=0; SC.ang=0; SC.wait="";
    try{ SC.dev=localStorage.getItem("soffi-cam")||null; }catch(e){ SC.dev=null; }
    SC.ov=document.documentElement.style.overflow; document.documentElement.style.overflow="hidden";
    try{ if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); }catch(e){}   // some o teclado
    $("scan").hidden=false; $("scan-cam").hidden=true; $("scan-torch").hidden=true; $("scan-box").className="scan-box";
    scanSound(); scanUI(); scanCam();
    clearInterval(SC.tick); SC.tick=setInterval(scanWatch, 1000);
  }
  function scanClose(quiet){
    if(!SC.on) return;
    SC.on=false; SC.gen++; clearInterval(SC.tick); clearTimeout(SC.tm); clearTimeout(SC.msgT); clearTimeout(SC.flT);
    SC.arm=false; SC.busy=false; SC.pause=false; SC.ask=null; SC.err=false;
    scanStopCam(); $("scan").hidden=true; document.documentElement.style.overflow=SC.ov||"";
    try{ if(SC.wl){ SC.wl.release(); SC.wl=null; } }catch(e){ SC.wl=null; }
    try{ if(SC.ac && SC.ac.state==="running") SC.ac.suspend(); }catch(e){}
    if(!quiet && UI.view==="rem") renderRem();
  }
  // pedaço da imagem que está dentro do quadro (só ele é lido: fica rápido e não pega etiqueta de fora)
  function scanGeo(v){
    var vr=v.getBoundingClientRect(), br=$("scan-box").getBoundingClientRect(), vw=v.videoWidth, vh=v.videoHeight;
    if(!vr.width || !vr.height || !vw || !vh || !br.width) return null;
    var k=Math.max(vr.width/vw, vr.height/vh), ox=(vr.width-vw*k)/2, oy=(vr.height-vh*k)/2;
    var w=br.width/k, h=br.height/k, x=(br.left-vr.left-ox)/k-w*0.06, y=(br.top-vr.top-oy)/k-h*0.1; w*=1.12; h*=1.2;
    if(x<0){ w+=x; x=0; } if(y<0){ h+=y; y=0; }
    w=Math.min(w, vw-x); h=Math.min(h, vh-y);
    if(w<60 || h<40) return null;
    return {x:Math.round(x), y:Math.round(y), w:Math.round(w), h:Math.round(h), vw:vw, vh:vh};
  }
  function scanGrab(v, ang){
    var g=SC.geo; if(!g || g.vw!==v.videoWidth || g.vh!==v.videoHeight){ g=SC.geo=scanGeo(v); if(!g) return null; }
    var s=Math.min(1, SC.maxW/g.w), dw=Math.max(1, Math.round(g.w*s)), dh=Math.max(1, Math.round(g.h*s));
    if(!SC.cv){ SC.cv=document.createElement("canvas"); SC.cx=null; }
    if(SC.cv.width!==dw || SC.cv.height!==dh){ SC.cv.width=dw; SC.cv.height=dh; SC.cx=null; }
    if(!SC.cx) SC.cx=SC.cv.getContext("2d", {willReadFrequently:true, alpha:false});
    if(!SC.cx) return null;
    var cx=SC.cx;
    if(ang){   // etiqueta torta: endireita a imagem antes de ler
      var a=ang*Math.PI/180, co=Math.cos(a), si=Math.sin(a);
      cx.setTransform(1,0,0,1,0,0); cx.fillStyle="#808080"; cx.fillRect(0,0,dw,dh);
      cx.setTransform(co,si,-si,co,dw/2,dh/2); cx.drawImage(v, g.x, g.y, g.w, g.h, -dw/2, -dh/2, dw, dh); cx.setTransform(1,0,0,1,0,0);
    } else cx.drawImage(v, g.x, g.y, g.w, g.h, 0, 0, dw, dh);
    return cx.getImageData(0, 0, dw, dh);
  }
  function scanNext(ms){ if(!SC.on || SC.arm) return; SC.arm=true; clearTimeout(SC.tm); SC.tm=setTimeout(scanLoop, ms||0); }
  function scanLoop(){
    SC.arm=false; if(!SC.on) return;
    var v=$("scan-v"), img=null, gen=SC.gen, t0, ang=SC.miss>=4 ? [0,30,0,-30][SC.miss%4] : (SC.ang||0);
    if(SC.pause || SC.err || SC.busy || !SC.eng || !SC.st || document.hidden || v.readyState<2){ if(!SC.pause && !SC.err) scanNext(80); return; }
    try{ img=scanGrab(v, ang); }catch(e){ img=null; }
    if(!img){ scanNext(80); return; }
    t0=performance.now(); SC.busy=true; SC.busyAt=Date.now();
    SC.eng.readBarcodes(img, SC_OPTS).then(function(res){
      if(gen!==SC.gen || !SC.on) return;
      SC.busy=false;
      var c=performance.now()-t0, now=Date.now();
      SC.cost=SC.cost ? SC.cost*0.8+c*0.2 : c; SC.frames++; SC.fails=0; SC.re=0; SC.lastFrame=now;
      SC.vt+=Math.min(Math.max(now-SC.prev, 0), 200); SC.prev=now;   // relógio que só anda enquanto a câmera está lendo
      if(SC.cost>45 && SC.maxW>820) SC.maxW=820; else if(SC.cost>70 && SC.maxW>640) SC.maxW=640;
      var hit=0; try{ hit=scanSee(res||[]); }catch(e){ try{ console.error(e); }catch(x){} }
      if(hit){ SC.miss=0; SC.ang=ang; } else if(++SC.miss>=4) SC.ang=0;   // nada lido: alterna reto / inclinado para pegar etiqueta torta
      scanNext(Math.max(8, 33-c, SC.cost*0.35));
    }, function(){
      if(gen!==SC.gen || !SC.on) return;
      SC.busy=false; if(++SC.fails>25){ scanFail("lib"); return; }
      scanNext(150);
    });
  }
  // a mesma etiqueta só conta de novo depois de sair da frente da câmera
  function scanSee(res){
    var gap=UI.rm.mode==="nova" ? 1500 : 1000, i, c, s, hit=0;
    for(i=0;i<res.length;i++){
      if(!res[i] || res[i].isValid===false) continue;
      c=String(res[i].text||"").replace(/\s+/g,""); if(res[i].format==="Codabar") c=c.replace(/^[A-Da-d]|[A-Da-d]$/g,"");
      if(!/^\d{6,14}$/.test(c)) continue;
      hit++;
      s=SC.seen[c];
      if(!s || SC.vt-s.last>gap) s=SC.seen[c]={last:SC.vt, n:0, done:false};
      s.last=SC.vt; s.n++;
      if(!s.done && !SC.pause && SC.on) scanTry(c, s);
    }
    return hit;
  }
  function scanTry(c, s){
    var R=UI.rm, p=bySku(c);
    if(!scanOk()){ scanClose(); return; }
    if(R.mode==="conf"){
      var r=remBy(R.id), it=r.items.filter(function(x){ return x.sku===c; })[0];
      if(it && !it.extra && it.rec<it.qty){ s.done=true; scanCount(c, 1, true); return; }
      if(it || p){ if(s.n>=2){ s.done=true; scanAsk(c, it, p); } return; }
    } else if(p){ s.done=true; scanCount(c, 1, true); return; }
    if(s.n>=3){ s.done=true; SC.lastHit=Date.now(); scanFlash("bad"); scanBeep(false); scanMsg("Não achei essa peça · "+c, "bad", 2600); }
  }
  function scanCount(c, n, cam){
    var R=UI.rm, it;
    if(!scanOk()){ scanClose(); return; }
    if(R.mode==="conf"){ remCount(c, n); if(!scanOk()){ scanClose(); return; } }
    else {
      it=R.draft.filter(function(x){ return x.sku===c; })[0];
      if(n>0){ var p=bySku(c); if(!p) return; remAdd(p); }
      else if(it){ it.qty--; if(it.qty<=0) R.draft=R.draft.filter(function(x){ return x!==it; }); }
      remErr(""); var d=$("rem-draft"); if(d) d.innerHTML=remDraftHTML();
    }
    SC.last=c; SC.lastHit=Date.now();
    if(cam){ SC.hits++; scanFlash("ok"); scanBeep(true); }
    scanUI();
  }
  function scanAsk(c, it, p){
    var nm=esc(it ? it.label : p.label), t;
    if(it && !it.extra) t="Já contei "+it.rec+" de "+it.qty+". Chegou mais uma?";
    else if(it) t="Essa peça não estava na remessa. Contar mais uma?";
    else t="Essa peça não está na remessa. Contar assim mesmo?";
    SC.pause=true; SC.ask=c; SC.lastHit=Date.now();
    $("scan-at").innerHTML="<b>"+nm+"</b><br>"+t; $("scan-ay").textContent = it ? "Contar mais uma" : "Contar";
    scanFlash("warn"); scanBeep(false); scanUI();
  }
  function scanAnswer(yes){
    var c=SC.ask; if(!SC.on || !SC.pause) return;
    SC.pause=false; SC.ask=null; SC.prev=Date.now();
    if(yes && c) scanCount(c, 1, false); else scanUI();
    if(SC.on) scanNext(0);
  }
  // de segundo em segundo: fecha se a remessa mudou, religa a câmera se travou, dá a dica se não está lendo
  function scanWatch(){
    if(!SC.on) return;
    if(!scanOk()){ scanClose(); return; }
    if(document.hidden || SC.err) return;
    SC.geo=null;
    var now=Date.now(), k;
    if(SC.busy && now-(SC.busyAt||now)>6000) SC.busy=false;
    if(SC.st && SC.eng && !SC.pause){
      if(now-SC.lastFrame>4500){ SC.lastFrame=now; scanRestart(); return; }
      if(!SC.arm && !SC.busy) scanNext(0);
      if(now-SC.lastHit>9000 && $("scan-msg").textContent===SC_TIP) scanMsg("Deixe o código dentro do quadro. Se ficar embaçado, afaste um pouco o celular."+(SC.cams.length>1 ? " Se não ler, toque em Trocar câmera." : ""));
    }
    for(k in SC.seen) if(SC.vt-SC.seen[k].last>60000) delete SC.seen[k];
  }
  $("scan").addEventListener("click", function(){ if(SC.on) scanSound(); });
  $("scan-x").addEventListener("click", function(){ scanClose(); });
  $("scan-retry").addEventListener("click", function(){ if(!SC.on) return; SC.re=0; SC.fails=0; scanSound(); scanCam(); });
  $("scan-ay").addEventListener("click", function(){ scanAnswer(true); });
  $("scan-an").addEventListener("click", function(){ scanAnswer(false); });
  $("scan-p").addEventListener("click", function(){ if(SC.on && SC.last && !SC.pause) scanCount(SC.last, 1, false); });
  $("scan-m").addEventListener("click", function(){ if(SC.on && SC.last && !SC.pause) scanCount(SC.last, -1, false); });
  $("scan-torch").addEventListener("click", function(){
    var t=SC.tk, on=!SC.torch; if(!t) return;
    try{ t.applyConstraints({advanced:[{torch:on}]}).then(function(){ SC.torch=on; $("scan-torch").classList.toggle("on", on); }, function(){}); }catch(e){}
  });
  $("scan-cam").addEventListener("click", function(){
    if(!SC.on || SC.cams.length<2) return;
    SC.ci=(SC.ci+1)%SC.cams.length; SC.dev=SC.cams[SC.ci]; SC.re=0;
    try{ localStorage.setItem("soffi-cam", SC.dev); }catch(e){}
    scanCam(); SC.wait="Câmera "+(SC.ci+1)+" de "+SC.cams.length; scanUI();
  });
  document.addEventListener("visibilitychange", function(){
    if(!SC.on) return;
    if(document.hidden){ scanStopCam(); try{ if(SC.wl){ SC.wl.release(); } }catch(e){} SC.wl=null; }
    else if(!SC.err){ SC.re=0; scanSound(); scanCam(); }
  });
  window.addEventListener("pagehide", function(){ if(SC.on) scanStopCam(); });
  window.addEventListener("resize", function(){ SC.geo=null; });

  var VIEWS = ["login","open","sell","done","day","cash","rank","pecas","hist","report","rem","admin"];
  function go(v, keep){
    var u=UI.user, k=curCx(), isCx = !!u && !isBack(u);
    if(SC.on && v!=="rem") scanClose(true);
    UI.view=v; UI.stale=false;
    VIEWS.forEach(function(x){ $("v-"+x).hidden = x!==v; });
    $("tabs").hidden = !(isCx && k && ["sell","done","day","cash","rank","pecas","hist","report","rem"].indexOf(v)>=0);
    document.querySelector('#tabs [data-t="rem"]').hidden = !canRec(u);
    var rw=remWay().filter(function(r){ return canRec(u, r); }), ra=$("rem-alert");
    ra.hidden = !rw.length || v==="rem" || v==="login";
    if(rw.length) ra.textContent = plural(rw.length,"remessa","remessas")+" para receber · "+plural(rw.reduce(function(a,r){ return a+remPcs(r); },0),"peça","peças")+" · Tocar para conferir";
    document.querySelector('#tabs [data-t="rem"]').textContent = "Remessas"+(rw.length ? " · "+rw.length : "");
    document.querySelectorAll("#tabs button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.t===v || (v==="done" && b.dataset.t==="sell") || (v==="report" && b.dataset.t==="hist"))); });
    $("who").hidden = !u;
    $("who-n").textContent = u ? (isBack(u) ? (u.nome==="Retaguarda" ? u.nome : "Retaguarda · "+u.nome) : u.nome+(k ? " · "+cxName(k) : "")) : "";
    $("where").textContent = isBack(u) ? "Retaguarda" : (u && u.papel==="envio") ? "Remessas · Site" : "PDV · Loja";
    $("tab-n").textContent = k ? k.sales.length : 0;
    if(v==="login") renderLogin(); if(v==="open") renderOpen(); if(v==="sell") renderSell(); if(v==="done") renderDone();
    if(v==="day") renderDay(); if(v==="rank") renderRank(); if(v==="pecas") renderPecas(); if(v==="cash") renderCash(); if(v==="hist") renderHist(); if(v==="report") renderReport(); if(v==="rem") renderRem(); if(v==="admin") renderAdmin();
    if(!keep) window.scrollTo(0,0);
  }
  function route(){
    var u=UI.user;
    if(!u){ go("login"); return; }
    if(isBack(u)){ go("admin"); return; }
    if(u.papel==="envio"){ goRem(); return; }
    go(curCx() ? "sell" : "open");
  }
  // Chegou dado novo de outro aparelho: redesenha sem atrapalhar quem está digitando.
  function refresh(){
    var a=document.activeElement, u0=UI.user;
    // o caixa deste computador foi fechado de outro aparelho (retaguarda): sai da tela de venda na hora
    if(u0 && !isBack(u0) && u0.papel!=="envio" && !curCx() && ["sell","done","day","cash"].indexOf(UI.view)>=0){ rerender(); return; }
    if(a && (a.tagName==="INPUT" || a.tagName==="SELECT" || a.tagName==="TEXTAREA")){ UI.stale=true; return; }
    rerender();
  }
  function rerender(){
    var u=UI.user, v=UI.view;
    if(u){
      var fresh=users().filter(function(x){ return x.id===u.id; })[0];
      if(!fresh){ UI.user=null; route(); return; }
      UI.user=fresh;
      if(!isBack(fresh)){
        var open=!!curCx();
        if(!open && ["sell","done","day","cash","rank","pecas"].indexOf(v)>=0){ go("open", true); return; }
        if(open && v==="open"){ go("sell", true); return; }
      }
    }
    go(v, true);
  }
  document.addEventListener("focusout", function(){ if(UI.stale) setTimeout(function(){ if(UI.stale) refresh(); }, 50); });
  $("tabs").addEventListener("click", function(e){ var b=e.target.closest("button"); if(!b) return; if(b.dataset.t==="rem") goRem(); else go(b.dataset.t); });

  loadLocal(); applyWipe(); catApply(); cadSync(); remPrune();
  window.addEventListener("online", function(){ pump(); blFoot(); }); window.addEventListener("offline", blFoot);
  BL.pid = lsGet("pid") || {};
  setInterval(pump, 30000); setTimeout(pump, 800); setTimeout(blAuto, 1500);
  try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist(); }catch(e){}
  // Uma janela só por computador: duas janelas abertas gravariam uma por cima da outra.
  try{ if(navigator.locks && navigator.locks.request) navigator.locks.request("soffi-pdv-janela", {ifAvailable:true}, function(lock){
    if(lock) return new Promise(function(){});
    DUP=true; document.body.innerHTML='<div style="padding:64px 24px;text-align:center;font:600 20px/1.5 system-ui,sans-serif">O PDV já está aberto em outra janela deste computador.<br>Feche esta e use a outra.</div>';
  }); }catch(e){}
  // Versão nova: o aplicativo se atualiza sozinho quando está parado (tela de entrada ou venda vazia).
  function verCheck(){
    if(DUP || VERSION==="dev" || location.protocol==="file:" || BL.busy) return;
    var c=UI.cart, idle = UI.view==="login" || UI.view==="open" || (UI.view==="sell" && !c.out.length && !c.back.length && !c.vps.length && !c.vales.length);
    if(!idle) return;
    fetch("version.json?"+Date.now(), {cache:"no-store"}).then(function(r){ return r.json(); }).then(function(o){
      if(!o || !o.v || o.v===VERSION) return;
      var k=LSP+"ver-try", t=null; try{ t=JSON.parse(sessionStorage.getItem(k)||"null"); }catch(e){}
      if(t && t.v===o.v && Date.now()-t.t<1800000) return;
      try{ sessionStorage.setItem(k, JSON.stringify({v:o.v, t:Date.now()})); }catch(e){ return; }
      location.reload();
    }).catch(function(){});
  }
  setInterval(verCheck, 300000); setTimeout(verCheck, 4000);
  try{ var sid=sessionStorage.getItem(LSP+"user"); if(sid) UI.user=users().filter(function(x){ return x.id===sid; })[0] || null; }catch(e){}
  window.__pdv = {sc:function(){ return SC; }, scanSee:function(r){ scanSee(r); }, scanTune:function(){ scanTune(); }, db:function(){ return DB; }, ui:function(){ return UI; }, stats:stats, bl:function(){ return BL; }, pump:pump, pull:pull, sy:function(){ return SY; }, save:save, archiveRun:archiveRun, periodAgg:periodAgg, catSync:catSyncBling, siteLoad:siteLoad, imp:function(){ return IMP; }, lsfail:function(){ return LSFAIL; }, hw:function(){ return HW; }, dev:function(){ return DEV; }, histAdopt:histAdopt, hm:function(){ return HM; }, cat:function(){ return CAT; }};
  route();
  connect();
})();

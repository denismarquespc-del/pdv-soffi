# Monta o index.html do aplicativo a partir de src/. Rodar na raiz do repositório: python3 src/build.py
import re, json, subprocess, sys
L=open('src/base.html',encoding='utf-8').read().split('\n')
head=L[1:184]
assert head[0].startswith('<title>') and L[184].strip()=='</style>'
extra=[l for l in open('src/extra.css',encoding='utf-8').read().split('\n') if l.strip() and 'white-space:nowrap' not in l]
full='\n'.join(L)
m=re.search(r'<img src="data:image/png;base64,[^"]+"[^>]*>', full); assert m
body=open('src/body.html',encoding='utf-8').read().replace('%%LOGO%%', m.group(0))
keep=L[385:393]
assert keep[0].startswith('(function(){') and keep[-1].strip()=='});'
keep=[l.replace('return {sku:a[0], label:label,','return {sku:a[0], nome:clean(a[1]), label:label,') for l in keep]
js=open('src/app.js',encoding='utf-8').read()
# senhas: nunca em texto no site. Vêm do ambiente (PDV_USERS, JSON) e viram embaralhado.
import os
users=json.loads(os.environ['PDV_USERS'])
hp=js[js.index('  function hp(s){'):js.index('  function okPw(')]
node="%s\nvar U=%s; U.forEach(function(u){ u.h=hp(String(u.senha)); delete u.senha; }); console.log(JSON.stringify(U));" % (hp, json.dumps(users))
hashed=subprocess.run(['node','-e',node],capture_output=True,text=True,check=True).stdout.strip()
# ponte do Bling: endereço e chave vêm do ambiente e entram cifrados com o código de ativação
if os.environ.get('PDV_PONTE') and os.environ.get('PDV_ATIVACAO'):
    enc_js = """
const c=require('crypto').webcrypto; (async()=>{
  const code=process.env.PDV_ATIVACAO, data=process.env.PDV_PONTE, n=310000;
  const s=c.getRandomValues(new Uint8Array(16)), iv=c.getRandomValues(new Uint8Array(12)), e=new TextEncoder();
  const km=await c.subtle.importKey('raw', e.encode(code), 'PBKDF2', false, ['deriveKey']);
  const k=await c.subtle.deriveKey({name:'PBKDF2',salt:s,iterations:n,hash:'SHA-256'}, km, {name:'AES-GCM',length:256}, false, ['encrypt']);
  const ct=new Uint8Array(await c.subtle.encrypt({name:'AES-GCM',iv}, k, e.encode(data)));
  const b=x=>Buffer.from(x).toString('base64');
  console.log(JSON.stringify({s:b(s), iv:b(iv), ct:b(ct), n}));
})();"""
    pe=subprocess.run(['node','-e',enc_js],capture_output=True,text=True,check=True).stdout.strip()
    assert js.count('  var PONTE_ENC = null;')==1
    js=js.replace('  var PONTE_ENC = null;','  var PONTE_ENC = '+pe+';')
# versão: carimbo da montagem (hora de Brasília). O aplicativo compara com version.json e se atualiza sozinho.
import datetime
ver=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).strftime('%d/%m %H:%M')
assert js.count('  var VERSION = "dev";')==1
js=js.replace('  var VERSION = "dev";','  var VERSION = "'+ver+'";')
open('version.json','w',encoding='utf-8').write(json.dumps({"v":ver}))
a=js.index('  var DEF_USERS = '); b=js.index('\n',a)
js=js[:a]+'  var DEF_USERS = '+hashed+';'+js[b:]
assert '"senha"' not in js[a:a+len(hashed)+40]
css='\n'.join(head[1:]+extra)   # sem a linha do <title>; o resto é <meta>/<link>/<style>
page='''<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>PDV Sôffi</title>
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#141414">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-192.png">
<style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
'''+css+'''
</style>
</head><body>
'''+body.rstrip('\n')+'''
<script>
'''+'\n'.join(keep)+'\n'+js.rstrip('\n')+'''
</script>
<script>if("serviceWorker" in navigator){ window.addEventListener("load", function(){ navigator.serviceWorker.register("sw.js").catch(function(){}); }); }</script>
</body></html>
'''
open('index.html','w',encoding='utf-8').write(page)
print('index.html', len(page))

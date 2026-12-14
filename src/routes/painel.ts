import type { FastifyInstance } from 'fastify';

// Painel da agência (HENRIQUECER Assessoria Digital).
// Identidade: preto + dourado. Servido como página única.
// Autentica com a ADMIN_API_KEY e consome as rotas /admin/*.

const HTML = /* html */ `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>HENRIQUECER · Painel Júria</title>
<link rel="manifest" href="/painel/manifest.json"/>
<meta name="theme-color" content="#0b0a07"/>
<link rel="icon" type="image/png" href="/crm/icone-192.png"/>
<link rel="apple-touch-icon" href="/crm/icone-180.png"/>
<meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-title" content="Central H"/>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&display=swap');
  /* ===== design system v2 — mesmo do CRM: preto-café quente + latão ===== */
  :root{
    --bg:#0e0d0a; --sup1:#14130f; --sup2:#1a1914; --sup3:#211f18;
    --preto:#0b0a08; --card:var(--sup2); --card-2:var(--sup1);
    --dourado:#e8b84b; --dourado-2:#d1a238;
    --texto:#f4f2ec; --t2:#cdc8bc; --muted:#9b968c; --t4:#6e6a60;
    --linha:rgba(244,242,236,.09); --linha2:rgba(244,242,236,.16);
    --ok:#3ecf8e; --off:#6b6b6b; --erro:#ff6b5e;
    --foco:rgba(232,184,75,.55);
    --sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
    --display:'Poppins',var(--sans);
  }
  *{box-sizing:border-box}
  html{color-scheme:dark}
  body{margin:0;background:var(--bg);color:var(--texto);font-family:var(--sans);font-size:14.5px;line-height:1.5;-webkit-font-smoothing:antialiased}
  .hidden{display:none!important}
  h2,h3,.brand b{font-family:var(--display)}
  ::-webkit-scrollbar{width:9px;height:9px}
  ::-webkit-scrollbar-thumb{background:rgba(244,242,236,.12);border-radius:99px;border:2px solid transparent;background-clip:content-box}
  ::-webkit-scrollbar-track{background:transparent}
  /* Marca */
  .brand{display:flex;align-items:center;gap:11px;line-height:1.15}
  .brand img{width:30px;height:30px;border-radius:8px;border:1px solid rgba(232,184,75,.35)}
  .brand b{font-size:17px;font-weight:700;letter-spacing:2.5px;display:block}
  .brand b i{color:var(--dourado);font-style:normal}
  .brand span{font-size:9px;letter-spacing:3.5px;color:var(--dourado);text-transform:uppercase;margin-top:1px;display:block}
  /* Header */
  header{background:var(--bg);color:#fff;padding:13px 22px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--linha2);position:sticky;top:0;z-index:30;backdrop-filter:blur(10px)}
  header .sair{background:transparent;border:1px solid var(--linha2);color:var(--dourado);padding:7px 14px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;transition:background .15s ease}
  header .sair:hover{background:rgba(232,184,75,.1)}
  /* Layout */
  main{max-width:1020px;margin:0 auto;padding:24px 18px 60px}
  .tabs{display:flex;gap:4px;margin-bottom:22px;border-bottom:1px solid var(--linha)}
  .tabs button{background:none;border:none;padding:11px 16px;cursor:pointer;font-size:14px;color:var(--muted);border-bottom:2px solid transparent;font-weight:700;margin-bottom:-1px;transition:color .15s ease}
  .tabs button:hover{color:var(--t2)}
  .tabs button.on{color:var(--dourado);border-color:var(--dourado)}
  .tabbadge{background:var(--dourado);color:#171310;border-radius:999px;font-size:10.5px;font-weight:800;padding:1px 7px;margin-left:7px;display:inline-block;vertical-align:1px;animation:sgPulsa 1.6s ease infinite}
  @keyframes sgPulsa{0%,100%{box-shadow:0 0 0 0 rgba(232,184,75,.4)}50%{box-shadow:0 0 0 5px rgba(232,184,75,0)}}
  h2{font-weight:700;margin:0;font-size:21px;letter-spacing:-.3px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px;flex-wrap:wrap}
  /* Botões */
  .btn{background:linear-gradient(180deg,#f2c65f,#d9a838);color:#171310;border:none;padding:10px 17px;border-radius:9px;cursor:pointer;font-weight:800;font-size:13.5px;box-shadow:0 1px 6px rgba(232,184,75,.18);transition:transform .13s cubic-bezier(.23,1,.32,1),background .15s ease}
  .btn:hover{background:linear-gradient(180deg,#f6cd6e,#e0b044)}
  .btn:active{transform:scale(.97)}
  .btn:disabled{opacity:.6;cursor:default;transform:none!important}
  .btn.ghost{background:transparent;border:1px solid var(--linha2);color:var(--dourado);font-weight:700;box-shadow:none}
  .btn.ghost:hover{background:rgba(244,242,236,.05)}
  .btn.danger{background:transparent;border:1px solid rgba(255,107,94,.4);color:var(--erro);font-weight:700;box-shadow:none}
  .btn.danger:hover{background:rgba(255,107,94,.1);border-color:var(--erro)}
  .btn.sm{padding:7px 12px;font-size:12.5px}
  /* Cards */
  .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
  .card{background:var(--sup2);border:1px solid var(--linha);border-radius:14px;padding:17px 18px;position:relative}
  .editIco{position:absolute;top:12px;right:12px;background:none;border:none;color:var(--muted);cursor:pointer;padding:5px;border-radius:7px;line-height:0}
  .editIco:hover{color:var(--dourado);background:rgba(232,184,75,.12)}
  .card h3{margin:0 0 2px;font-size:16.5px;font-weight:600}
  .card .adv{color:var(--muted);font-size:13px;margin-bottom:10px}
  .card .adv b{color:var(--dourado)}
  .card .meta{font-size:12px;color:var(--muted);margin:2px 0}
  .badge{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:999px}
  .badge .dot{width:7px;height:7px;border-radius:50%}
  .badge.ok{background:rgba(62,207,142,.13);color:var(--ok)} .badge.ok .dot{background:var(--ok)}
  .badge.off{background:rgba(244,242,236,.07);color:var(--muted)} .badge.off .dot{background:var(--off)}
  .card .acoes{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
  /* Tabela leads */
  .tabela{width:100%;border-collapse:collapse;background:var(--sup2);border:1px solid var(--linha);border-radius:14px;overflow:hidden}
  .tabela th,.tabela td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--linha);font-size:13px;vertical-align:top}
  .tabela td{font-variant-numeric:tabular-nums}
  .tabela th{background:var(--sup1);color:var(--muted);text-transform:uppercase;font-size:10px;letter-spacing:.8px;font-weight:700}
  .tabela tr:last-child td{border-bottom:none}
  .tabela tbody tr{cursor:pointer;transition:background .12s ease}
  .tabela tbody tr:hover{background:var(--sup3)}
  .chatbox{display:flex;flex-direction:column;gap:7px;max-height:300px;overflow:auto;background:var(--sup1);border:1px solid var(--linha);border-radius:10px;padding:10px;margin-top:10px}
  .balaoP{max-width:82%;padding:7px 11px;border-radius:11px;font-size:12.5px;white-space:pre-wrap;line-height:1.45}
  .balaoP.lead{background:rgba(244,242,236,.08);align-self:flex-start;border-bottom-left-radius:3px}
  .balaoP.ia{background:rgba(232,184,75,.14);border:1px solid rgba(232,184,75,.22);align-self:flex-end;border-bottom-right-radius:3px}
  .balaoP small{display:block;font-size:9px;color:var(--muted);margin-top:2px}
  .fichaL{font-size:13px;line-height:1.8;margin-top:6px}
  .fichaL b{color:var(--dourado)}
  .urg{font-weight:800;font-size:11px;padding:2px 8px;border-radius:6px;text-transform:uppercase}
  .urg.alta{background:rgba(255,107,94,.16);color:#ff8a80} .urg.media{background:rgba(232,184,75,.16);color:var(--dourado)} .urg.baixa{background:rgba(244,242,236,.07);color:var(--muted)}
  .pill{font-size:11px;font-weight:800;padding:2px 8px;border-radius:6px;background:rgba(232,184,75,.14);color:var(--dourado)}
  .vazio{color:var(--muted);padding:40px;text-align:center}
  select,input,textarea{font-family:inherit;font-size:14px;padding:10px 12px;border:1px solid var(--linha2);border-radius:8px;width:100%;background:rgba(0,0,0,.28);color:var(--texto);transition:border-color .15s ease,box-shadow .15s ease}
  input::placeholder,textarea::placeholder{color:var(--t4)}
  input:focus-visible,select:focus-visible,textarea:focus-visible{outline:none;border-color:var(--foco);box-shadow:0 0 0 3px rgba(232,184,75,.12)}
  button:focus-visible{outline:2px solid var(--foco);outline-offset:2px}
  label{display:block;font-size:12px;font-weight:600;margin:13px 0 5px;color:var(--t2);letter-spacing:.2px}
  /* Modal */
  .overlay{position:fixed;inset:0;background:rgba(8,7,5,.72);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:18px;z-index:50;animation:ovIn .16s ease}
  .overlay.priv{background:#0a0a0a}
  .modal{background:var(--sup3);border:1px solid var(--linha2);border-radius:18px;max-width:460px;width:100%;padding:22px 24px;max-height:92vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.55);animation:mdIn .2s cubic-bezier(.23,1,.32,1)}
  .modal h3{margin:0 0 4px;font-size:17px;font-weight:600}
  .modal .fechar{float:right;background:none;border:none;font-size:20px;cursor:pointer;color:var(--muted);line-height:1;width:32px;height:32px;border-radius:8px;margin:-4px -8px 0 0}
  .modal .fechar:hover{background:rgba(244,242,236,.07);color:var(--texto)}
  @keyframes ovIn{from{opacity:0}to{opacity:1}}
  @keyframes mdIn{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
  .qrbox{text-align:center;padding:8px}
  .qrbox img{width:260px;max-width:100%;border:6px solid #fff;border-radius:12px;background:#fff}
  .aviso{background:rgba(232,184,75,.08);border:1px solid rgba(232,184,75,.3);color:#e8cf95;padding:10px 12px;border-radius:9px;font-size:13px;margin:10px 0}
  /* Login (mesma linguagem da tela do CRM: escuro premium + latão) */
  .login{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:#070604;position:relative;overflow:hidden}
  .login::before{content:'';position:absolute;inset:0;pointer-events:none;background:
    radial-gradient(ellipse 70% 45% at 50% -12%,rgba(232,184,75,.14),transparent 62%),
    radial-gradient(circle at 50% 118%,rgba(232,184,75,.08),transparent 55%)}
  .login .box{position:relative;background:linear-gradient(180deg,rgba(23,21,14,.96),rgba(13,12,9,.97));border:1px solid rgba(232,184,75,.3);border-radius:20px;padding:34px 32px;max-width:380px;width:100%;text-align:center;box-shadow:0 0 42px rgba(232,184,75,.1),0 26px 60px rgba(0,0,0,.6)}
  .logoH{width:64px;height:64px;margin:0 auto 14px;border:1px solid rgba(232,184,75,.45);border-radius:15px;display:block;box-shadow:0 6px 18px rgba(0,0,0,.45)}
  .login b{font-size:22px;font-weight:700;letter-spacing:3px;color:#fff;font-family:var(--display)}
  .login .sub{display:block;font-size:10px;letter-spacing:4px;color:var(--dourado);text-transform:uppercase;margin:2px 0 22px}
  .erroMsg{color:var(--erro);font-size:13px;margin-top:10px;min-height:16px}
  .muted{color:var(--muted);font-size:12px}
  /* Central */
  .cgrid{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
  @media(max-width:900px){.cgrid{grid-template-columns:1fr}}
  .pushl{display:flex;gap:9px;align-items:flex-start;margin:8px 0;cursor:pointer;font-weight:400;font-size:12.5px}
  .pushl input{width:auto;margin-top:3px;accent-color:var(--dourado)}
  .pushl small{display:block;color:var(--muted);font-size:11px}
  @media (prefers-reduced-motion:reduce){.overlay,.modal,.btn{animation:none!important;transition:none!important}}
</style>
</head>
<body>

<!-- LOGIN -->
<div id="login" class="login">
  <div class="box">
    <img class="logoH" src="/crm/icone-192.png" alt="HENRIQUECER"/>
    <b>HENRIQUECER</b><span class="sub">Assessoria Digital</span>
    <label style="text-align:left">Chave de acesso (administrador)</label>
    <input id="chave" type="password" placeholder="Cole sua ADMIN_API_KEY" />
    <button class="btn" style="width:100%;margin-top:12px" onclick="entrar()">Entrar com chave</button>
    <div style="margin:16px 0 2px;color:var(--muted);font-size:12px">— ou entre com seu login de equipe —</div>
    <label style="text-align:left">E-mail</label>
    <input id="lem" type="text" placeholder="voce@henriquecer.com" />
    <label style="text-align:left">Senha</label>
    <input id="lse" type="password" placeholder="••••••••" />
    <div class="erroMsg" id="loginErro"></div>
    <button class="btn ghost" style="width:100%;margin-top:10px" onclick="entrarEmail()">Entrar com e-mail</button>
  </div>
</div>

<!-- APP -->
<div id="app" class="hidden">
  <header>
    <div class="brand"><img src="/crm/icone-192.png" alt=""/><div><b><i>H</i>ENRIQUECER</b><span>Assessoria Digital · Painel Júria</span></div></div>
    <div style="display:flex;gap:8px">
      <button class="sair" onclick="abrirVerCrm()">Ver CRM</button>
      <button class="sair hidden" id="btnEquipe" onclick="abrirEquipe()">Equipe</button>
      <button class="sair" onclick="sair()">Sair</button>
    </div>
  </header>
  <main>
    <div class="tabs">
      <button id="tabCentral" onclick="mostrar('central')">🎯 Central</button>
      <button id="tabAdv" class="on" onclick="mostrar('adv')">Advogados</button>
      <button id="tabLeads" onclick="mostrar('leads')">Leads</button>
      <button id="tabSug" onclick="mostrar('sug')">Sugestões<span id="sugBadge" class="tabbadge hidden"></span></button>
      <button id="tabSup" onclick="mostrar('suporte')">Suporte<span id="supBadge" class="tabbadge hidden"></span></button>
    </div>

    <section id="secCentral" class="hidden"><div id="centralRoot"></div></section>

    <section id="secSug" class="hidden">
      <div class="row"><h2>Sugestões dos escritórios</h2></div>
      <div id="sugRoot"></div>
    </section>

    <section id="secSup" class="hidden">
      <div class="row"><h2>Suporte aos escritórios</h2></div>
      <div id="supRoot"></div>
    </section>

    <section id="secAdv">
      <div class="row">
        <h2>Advogados</h2>
        <button class="btn" onclick="abrirNovo()">+ Novo advogado</button>
      </div>
      <div id="listaAdv" class="cards"></div>
    </section>

    <section id="secLeads" class="hidden">
      <div class="row">
        <h2>Leads capturados</h2>
        <div style="display:flex;gap:8px;align-items:center">
          <select id="filtroLead" style="max-width:260px" onchange="carregarLeads()"></select>
          <button class="btn ghost sm" onclick="verCriativos(30)">Por criativo</button>
        </div>
      </div>
      <div id="listaLeads"></div>
    </section>
  </main>
</div>

<div id="modal"></div>

<script>
const KEY='henriquecer_admin_key';
const TOK='henriquecer_admin_tok';
const PAP='henriquecer_papel';
let TENANTS=[];
function chave(){return localStorage.getItem(KEY)||''}
function tok(){return localStorage.getItem(TOK)||''}
function papel(){return chave()?'dono':(localStorage.getItem(PAP)||'operador')}
async function api(path,opts={}){
  const h={'Content-Type':'application/json',...(opts.headers||{})};
  if(chave())h['x-admin-key']=chave(); else if(tok())h['x-admin-token']=tok();
  // POST/PATCH sem corpo: manda {} — senão o servidor recusa com Bad Request
  if(opts.method&&opts.method!=='GET'&&!opts.body)opts.body='{}';
  const r=await fetch(path,{...opts,headers:h});
  if(r.status===401){sair();throw new Error('não autorizado')}
  const t=await r.text(); let d; try{d=t?JSON.parse(t):{}}catch{d=t}
  if(!r.ok)throw new Error((d&&d.error)||('erro '+r.status));
  return d;
}
async function entrar(){
  const k=document.getElementById('chave').value.trim();
  if(!k)return;
  localStorage.setItem(KEY,k);
  try{ await api('/admin/tenants'); iniciar(); }
  catch(e){ document.getElementById('loginErro').textContent='Chave inválida. Tente de novo.'; localStorage.removeItem(KEY); }
}
async function entrarEmail(){
  const email=document.getElementById('lem').value.trim();
  const senha=document.getElementById('lse').value;
  if(!email||!senha){document.getElementById('loginErro').textContent='Preencha e-mail e senha.';return}
  try{
    const r=await fetch('/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email,senha:senha})});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error||'erro');
    localStorage.setItem(TOK,d.token);
    localStorage.setItem(PAP,d.papel||'operador');
    iniciar();
  }catch(e){document.getElementById('loginErro').textContent=e.message}
}
function sair(){localStorage.removeItem(KEY);localStorage.removeItem(TOK);localStorage.removeItem(PAP);document.getElementById('app').classList.add('hidden');document.getElementById('login').classList.remove('hidden')}
function mostrar(t){
  document.getElementById('secAdv').classList.toggle('hidden',t!=='adv');
  document.getElementById('secLeads').classList.toggle('hidden',t!=='leads');
  document.getElementById('secCentral').classList.toggle('hidden',t!=='central');
  document.getElementById('secSug').classList.toggle('hidden',t!=='sug');
  document.getElementById('secSup').classList.toggle('hidden',t!=='suporte');
  document.getElementById('tabAdv').classList.toggle('on',t==='adv');
  document.getElementById('tabLeads').classList.toggle('on',t==='leads');
  document.getElementById('tabCentral').classList.toggle('on',t==='central');
  document.getElementById('tabSug').classList.toggle('on',t==='sug');
  document.getElementById('tabSup').classList.toggle('on',t==='suporte');
  if(t==='leads')carregarLeads();
  if(t==='central')carregarCentral();
  if(t==='sug')carregarSugestoes();
  if(t==='suporte')carregarSuporteAdm();
}
// =============== SUPORTE AOS ESCRITÓRIOS (canal do CRM) ===============
var SUPTHREADS=[];var SUP_ATUAL=null;
async function carregarSuporteAdm(){
  const el=document.getElementById('supRoot');
  el.innerHTML='<div class="vazio">Carregando…</div>';
  try{
    const d=await api('/admin/suporte');
    if(d.pendenteMigracao){el.innerHTML='<div class="vazio">Rode a migração v2.4 (chat interno) no Supabase pra ativar o canal de suporte.</div>';return}
    SUPTHREADS=d.threads||[];
    renderSuporteAdm();
    atualizarSupBadge(true);
  }catch(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'}
}
function renderSuporteAdm(){
  const el=document.getElementById('supRoot');
  if(!SUPTHREADS.length){el.innerHTML='<div class="vazio">Nenhuma conversa ainda — quando um escritório escrever na aba Suporte do CRM, aparece aqui.</div>';return}
  let h='<table class="tabela"><thead><tr><th>Escritório</th><th>Última mensagem</th><th>Quando</th><th></th></tr></thead><tbody>';
  SUPTHREADS.forEach(function(t){
    const ult=t.ultima||{};
    h+='<tr style="cursor:pointer" onclick="abrirSuporteAdm(\\''+t.tenant_id+'\\')"><td><b>'+esc(t.escritorio)+'</b>'+(t.nao_lidas?' <span class="tabbadge">'+t.nao_lidas+'</span>':'')+'</td>'+
      '<td style="max-width:420px">'+(ult.autor==='henriquecer'?'<span class="muted">Você: </span>':'')+esc(String(ult.texto||'').slice(0,90))+'</td>'+
      '<td class="muted" style="white-space:nowrap">'+(ult.created_at?new Date(ult.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—')+'</td>'+
      '<td><button class="btn ghost sm">Abrir</button></td></tr>';
  });
  el.innerHTML=h+'</tbody></table>';
}
async function abrirSuporteAdm(tid){
  SUP_ATUAL=tid;
  const t=SUPTHREADS.find(function(x){return x.tenant_id===tid})||{};
  const el=document.getElementById('supRoot');
  el.innerHTML='<div class="row"><button class="btn ghost sm" onclick="carregarSuporteAdm()">← Voltar</button><h2 style="font-size:16px">'+esc(t.escritorio||'Escritório')+'</h2></div>'+
   '<div class="card" style="max-width:680px;padding:0;overflow:hidden;display:flex;flex-direction:column;height:55vh;min-height:340px">'+
   '<div id="supAdmMsgs" style="flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px"><div class="muted">Carregando…</div></div>'+
   '<div style="display:flex;gap:8px;padding:10px;border-top:1px solid var(--linha)">'+
   '<input id="supAdmTx" placeholder="Responder como Suporte HENRIQUECER…" style="flex:1" onkeydown="if(event.key===\\'Enter\\')responderSuporteAdm()"/>'+
   '<button class="btn sm" onclick="responderSuporteAdm()">Enviar</button></div></div>';
  try{
    const d=await api('/admin/suporte/'+tid);
    const bx=document.getElementById('supAdmMsgs');if(!bx)return;
    const ms=d.mensagens||[];
    bx.innerHTML=ms.length?ms.map(function(m){
      const meu=m.autor==='henriquecer';
      return '<div style="align-self:'+(meu?'flex-end':'flex-start')+';max-width:80%;background:'+(meu?'rgba(232,184,75,.13)':'rgba(244,242,236,.05)')+';border:1px solid var(--linha);border-radius:11px;padding:8px 11px;font-size:13px;white-space:pre-wrap">'+renderSupP(m.texto,tid)+
        '<div class="muted" style="font-size:10px;margin-top:3px">'+esc(m.autor_nome||(meu?'HENRIQUECER':'Escritório'))+' · '+new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'</div></div>';
    }).join(''):'<div class="muted">Sem mensagens.</div>';
    bx.scrollTop=bx.scrollHeight;
    const th=SUPTHREADS.find(function(x){return x.tenant_id===tid});if(th)th.nao_lidas=0;
    atualizarSupBadge(true);
  }catch(e){const bx=document.getElementById('supAdmMsgs');if(bx)bx.innerHTML='<div class="muted">Erro: '+esc(e.message)+'</div>'}
}
// Reporte do escritório: print, áudio e anexos ficam na pasta de SUPORTE dele —
// o painel baixa só de lá (documentos dos clientes continuam exclusivos do CRM).
function renderSupP(texto,tid){
  var t=String(texto||'');var bts='';
  t=t.replace(/\\[(arquivo|audio):([A-Za-z0-9._\\/-]{1,200})\\]/g,function(_,tipo,path){
    if(path.indexOf(tid+'/suporte/')!==0)return '';
    var rot=tipo==='audio'?'▶ Ouvir áudio':(/print/.test(path)?'Ver print da tela':'Abrir anexo');
    bts+='<button class="btn ghost sm" style="margin:6px 6px 0 0" onclick="verArqSup(\\''+tid+'\\',\\''+path+'\\',\\''+tipo+'\\')">'+rot+'</button>';
    return '';
  });
  return esc(t.trim())+(bts?'<div>'+bts+'</div>':'');
}
async function verArqSup(tid,path,tipo){
  try{
    var h={};if(chave())h['x-admin-key']=chave();else if(tok())h['x-admin-token']=tok();
    var r=await fetch('/admin/suporte/'+encodeURIComponent(tid)+'/arquivo?path='+encodeURIComponent(path),{headers:h});
    if(!r.ok)throw new Error('erro '+r.status);
    var url=URL.createObjectURL(await r.blob());
    if(tipo==='audio'){new Audio(url).play()}else{window.open(url,'_blank','noopener')}
  }catch(e){alert('Não consegui abrir o arquivo: '+e.message)}
}
async function responderSuporteAdm(){
  const inp=document.getElementById('supAdmTx');
  const t=(inp&&inp.value||'').trim();
  if(!t||!SUP_ATUAL)return;
  try{
    await api('/admin/suporte/'+SUP_ATUAL,{method:'POST',body:JSON.stringify({texto:t})});
    inp.value='';
    abrirSuporteAdm(SUP_ATUAL);
  }catch(e){alert('Erro: '+e.message)}
}
async function atualizarSupBadge(local){
  try{
    if(!local){const d=await api('/admin/suporte');if(!d.pendenteMigracao)SUPTHREADS=d.threads||[]}
    const n=SUPTHREADS.reduce(function(a,t){return a+(t.nao_lidas||0)},0);
    const b=document.getElementById('supBadge');
    if(b){b.textContent=n;b.classList.toggle('hidden',!n)}
  }catch(e){}
}
// =============== SUGESTÕES DOS ESCRITÓRIOS ===============
var SUGS=[];
var SG_TIPOS={crm:'Melhoria no CRM',juria:'Júria / atendimento',nova_funcao:'Função nova',outro:'Outro'};
async function carregarSugestoes(){
  const el=document.getElementById('sugRoot');
  el.innerHTML='<div class="vazio">Carregando…</div>';
  try{
    const d=await api('/admin/sugestoes');
    SUGS=d.sugestoes||[];
    if(d.pendenteMigracao){el.innerHTML='<div class="vazio">Rode a migração v2.2 no Supabase pra ativar a caixa de sugestões.</div>';return}
    renderSugestoes();
  }catch(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'}
}
function renderSugestoes(){
  const el=document.getElementById('sugRoot');
  if(!SUGS.length){el.innerHTML='<div class="vazio">Nenhuma sugestão ainda — quando um advogado enviar pela aba Novidades do CRM, aparece aqui.</div>';return}
  let h='<table class="tabela"><thead><tr><th>Escritório</th><th>Sugestão</th><th>Tipo</th><th>Quando</th><th>Status</th><th></th></tr></thead><tbody>';
  SUGS.forEach(function(s){
    const esc2=(s.tenants&&s.tenants.nome_escritorio)||'—';
    h+='<tr style="cursor:default"><td><b>'+esc(esc2)+'</b>'+(s.autor?'<div class="muted">'+esc(s.autor)+'</div>':'')+'</td>'+
      '<td style="max-width:360px">'+esc(s.texto)+(s.resposta?'<div class="muted" style="margin-top:4px">↳ '+esc(s.resposta)+'</div>':'')+'</td>'+
      '<td>'+esc(SG_TIPOS[s.tipo]||s.tipo)+'</td>'+
      '<td class="muted" style="white-space:nowrap">'+new Date(s.created_at).toLocaleDateString('pt-BR')+'</td>'+
      '<td><select style="min-width:130px" onchange="mudarSugestao(\\''+s.id+'\\',this.value)">'+
        [['recebida','Recebida'],['em_analise','Em análise'],['feita','Feita'],['descartada','Arquivada']].map(function(o){
          return '<option value="'+o[0]+'"'+(s.status===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></td>'+
      '<td><button class="btn ghost sm" onclick="responderSugestao(\\''+s.id+'\\')">Responder</button></td></tr>';
  });
  el.innerHTML=h+'</tbody></table>';
}
async function mudarSugestao(id,status){
  try{await api('/admin/sugestoes/'+id,{method:'PATCH',body:JSON.stringify({status:status})});
    const s=SUGS.find(function(x){return x.id===id});if(s)s.status=status;
    const novas=SUGS.filter(function(x){return x.status==='recebida'}).length;
    const b=document.getElementById('sugBadge');
    if(b){b.textContent=novas;b.classList.toggle('hidden',!novas)}
  }catch(e){alert('Erro: '+e.message)}
}
function responderSugestao(id){
  const s=SUGS.find(function(x){return x.id===id});if(!s)return;
  const r=prompt('Resposta pro escritório (aparece na aba Sugerir do CRM deles):',s.resposta||'');
  if(r===null)return;
  api('/admin/sugestoes/'+id,{method:'PATCH',body:JSON.stringify({resposta:r})})
    .then(function(){s.resposta=r;renderSugestoes()})
    .catch(function(e){alert('Erro: '+e.message)});
}
function esc(s){return (s==null?'':String(s)).replace(/[&<>"'\x60]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','\x60':'&#96;'}[c]))}

// =============== CENTRAL HENRIQUECER ===============
if('serviceWorker' in navigator){try{navigator.serviceWorker.register('/painel-sw.js',{scope:'/'}).catch(function(){})}catch(e){}}
var CENTRAL=null;
function gv(id){var e=document.getElementById(id);return e?String(e.value).trim():''}
function brlC(v){return (Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0})}
function tempoRel(iso){var m=Math.floor((Date.now()-new Date(iso).getTime())/60000);if(m<1)return 'agora';if(m<60)return m+' min';var h=Math.floor(m/60);if(h<24)return h+'h';return Math.floor(h/24)+'d'}
async function carregarCentral(){
  var el=document.getElementById('centralRoot');
  el.innerHTML='<div class="vazio">Carregando a Central…</div>';
  try{
    if(!TENANTS.length){try{const d=await api('/admin/tenants');TENANTS=d.tenants||[]}catch(e){}}
    CENTRAL=await api('/admin/central');
    desenharCentral();
  }catch(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'}
}
function desenharCentral(){
  var d=CENTRAL||{};var h='';
  var meta=d.meta||{};var hon=d.honorarios||{};
  var pct=meta.valor>0?Math.min(100,Math.round((hon.ano||0)/meta.valor*100)):0;
  h+='<div class="row"><h2>🎯 Central HENRIQUECER</h2><div style="display:flex;gap:8px;flex-wrap:wrap">'+
     '<button class="btn sm" onclick="modalVendaManual()">+ Lançar venda</button>'+
     '<button class="btn ghost sm" onclick="modalReuniaoManual()">+ Lançar reunião</button>'+
     '<button class="btn ghost sm" onclick="modalRelatorio()">📄 Relatório</button>'+
     '</div></div>';
  h+='<div class="card" style="border-color:rgba(232,184,75,.5);margin-bottom:14px">'+
     '<div class="muted" style="letter-spacing:2px;font-size:10px;text-transform:uppercase">💰 Honorariômetro — honorários gerados pelos clientes HENRIQUECER</div>'+
     '<div style="display:flex;gap:28px;flex-wrap:wrap;align-items:baseline;margin-top:8px">'+
     '<div><div style="font-size:36px;font-weight:800;color:var(--dourado);line-height:1.1">'+brlC(hon.ano)+'</div><div class="muted" style="font-size:11px">em '+(new Date().getFullYear())+' · '+(hon.contratos_ano||0)+' contrato(s)</div></div>'+
     '<div><div style="font-size:19px;font-weight:800">'+brlC(hon.mes)+'</div><div class="muted" style="font-size:11px">neste mês</div></div>'+
     '<div><div style="font-size:19px;font-weight:800">'+brlC(hon.total)+'</div><div class="muted" style="font-size:11px">desde o início · '+(hon.contratos_total||0)+' contratos</div></div>'+
     '<div><div style="font-size:19px;font-weight:800">'+brlC(hon.finais_estimados_ano)+'</div><div class="muted" style="font-size:11px">finais estimados (ano)</div></div>'+
     '</div>';
  if(meta.valor>0){
    h+='<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;font-size:11.5px" class="muted"><span>Meta '+esc(meta.ano)+': '+brlC(meta.valor)+'</span><b style="color:var(--dourado)">'+pct+'%</b></div>'+
       '<div style="height:11px;border-radius:7px;background:#242014;border:1px solid var(--linha);overflow:hidden;margin-top:4px"><div style="height:100%;width:'+pct+'%;background:linear-gradient(90deg,#8a6b1f,var(--dourado))"></div></div></div>';
  }
  if(papel()==='dono'){h+='<button class="btn ghost sm" style="margin-top:12px" onclick="modalMeta()">🎯 '+(meta.valor>0?'Editar meta':'Definir meta do ano')+'</button>'}
  h+='</div>';
  h+='<div class="cgrid">';
  var r=d.radar||{};
  h+='<div><div class="card" style="margin-bottom:14px"><h3 style="margin:0 0 8px">🚨 Radar</h3>';
  if(r.erro_views)h+='<div class="muted" style="margin-bottom:6px">⚠️ Rode a migração da Central no Supabase pra ligar o radar completo.</div>';
  var pend=r.pendencias||[];
  h+='<div style="font-weight:800;margin:4px 0 4px">'+(pend.length?'⏳ '+pend.length+' lead(s) sem resposta há +1h':'✅ Nenhum lead sem resposta há +1h')+'</div>';
  pend.slice(0,8).forEach(function(p){h+='<div class="muted" style="font-size:12px;padding:2px 0">'+esc(p.esc)+' · '+esc(p.contato)+' · há '+tempoRel(p.desde)+'</div>'});
  var bar=r.barrados||[];
  if(bar.length){h+='<div style="font-weight:800;margin:10px 0 4px">🚧 Barrados pelo filtro (7 dias)</div>';bar.slice(0,6).forEach(function(b){h+='<div class="muted" style="font-size:12px;padding:2px 0">'+esc(b.esc)+': '+b.total+' contato(s)</div>'})}
  var ina=r.inativos||[];
  if(ina.length){h+='<div style="font-weight:800;margin:10px 0 4px">😴 Sem abrir o CRM há 14+ dias (risco de churn)</div>';ina.slice(0,8).forEach(function(i){h+='<div class="muted" style="font-size:12px;padding:2px 0">'+esc(i.esc)+(i.ultimo?' · último acesso: '+new Date(i.ultimo).toLocaleDateString('pt-BR'):' · nunca entrou')+'</div>'})}
  h+='</div>';
  h+='<div class="card"><h3 style="margin:0 0 8px">🔔 Notificações da operação (este aparelho)</h3><div id="agPushBox" class="muted" style="font-size:12.5px">Verificando…</div></div></div>';
  h+='<div class="card"><h3 style="margin:0 0 8px">📡 Feed da operação</h3>';
  var feed=d.feed||[];var ICO={venda:'💰',reuniao:'📅',qualificado:'✅',lead:'🚀'};
  if(!feed.length)h+='<div class="muted">Sem eventos ainda.</div>';
  feed.forEach(function(f){h+='<div style="display:flex;gap:8px;padding:5px 0;border-bottom:1px solid #1e1b13;font-size:12.5px"><span>'+(ICO[f.tipo]||'•')+'</span><div style="min-width:0"><b>'+esc(f.esc||'—')+'</b> · '+esc(f.texto)+' <span class="muted">· '+tempoRel(f.t)+'</span></div></div>'});
  h+='</div></div>';
  document.getElementById('centralRoot').innerHTML=h;
  renderAgPush();
}
function selEscritorios(id){
  return '<label>Escritório</label><select id="'+id+'">'+TENANTS.map(function(t){return '<option value="'+esc(t.evolution_instance)+'">'+esc(t.nome_escritorio)+'</option>'}).join('')+'</select>';
}
function modalVendaManual(){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Lançar venda (manual)</h3>'+
  '<p class="muted">Pro escritório que fechou mas não registrou no CRM — entra no honorariômetro, no CRM dele e nos relatórios.</p>'+
  selEscritorios('mv_esc')+
  '<label>Nome do cliente</label><input id="mv_nome" placeholder="Maria Souza"/>'+
  '<div class="duo"><div><label>Honorário inicial (R$)</label><input id="mv_hi" type="number" placeholder="2500"/></div><div><label>Já recebido (R$)</label><input id="mv_rec" type="number" placeholder="1000"/></div></div>'+
  '<div class="duo"><div><label>Data do fechamento</label><input id="mv_data" type="date"/></div><div><label>Origem</label><select id="mv_orig"><option>anúncio</option><option>indicação</option><option>outro</option></select></div></div>'+
  '<label>Parcelamento (texto, opcional)</label><input id="mv_parc" placeholder="3x de R$ 500"/>'+
  '<label>Honorários finais estimados (R$, opcional)</label><input id="mv_fin" type="number"/>'+
  '<div class="erroMsg" id="mv_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarVendaManual()">Lançar no honorariômetro 💰</button>');
}
async function salvarVendaManual(){
  var b={instance:gv('mv_esc'),nome_lead:gv('mv_nome'),honorario_inicial:gv('mv_hi'),inicial_recebido:gv('mv_rec'),data:gv('mv_data'),origem:gv('mv_orig'),parcelas:gv('mv_parc'),honorario_final_estimado:gv('mv_fin')};
  if(!b.nome_lead){document.getElementById('mv_erro').textContent='Informe o nome do cliente.';return}
  if(!b.honorario_inicial){document.getElementById('mv_erro').textContent='Informe o honorário inicial.';return}
  try{await api('/admin/central/venda',{method:'POST',body:JSON.stringify(b)});fecharModal();carregarCentral()}
  catch(e){document.getElementById('mv_erro').textContent=e.message}
}
function modalReuniaoManual(){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Lançar reunião (manual)</h3>'+
  '<p class="muted">Reunião que o cliente marcou por fora do CRM. Data passada entra como realizada.</p>'+
  selEscritorios('mr_esc')+
  '<label>Título / cliente</label><input id="mr_tit" placeholder="Reunião — Maria Souza"/>'+
  '<div class="duo"><div><label>Data e hora</label><input id="mr_dt" type="datetime-local"/></div><div><label>Local</label><select id="mr_loc"><option>Meet</option><option>Presencial</option><option>Telefone</option></select></div></div>'+
  '<div class="erroMsg" id="mr_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarReuniaoManual()">Lançar reunião 📅</button>');
}
async function salvarReuniaoManual(){
  var b={instance:gv('mr_esc'),titulo:gv('mr_tit'),inicio:gv('mr_dt'),local:gv('mr_loc')};
  if(!b.titulo||!b.inicio){document.getElementById('mr_erro').textContent='Informe o título e a data/hora.';return}
  try{await api('/admin/central/reuniao',{method:'POST',body:JSON.stringify(b)});fecharModal();carregarCentral()}
  catch(e){document.getElementById('mr_erro').textContent=e.message}
}
function modalMeta(){
  var m=(CENTRAL&&CENTRAL.meta)||{};
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>🎯 Meta do honorariômetro</h3>'+
  '<p class="muted">A barra de progresso da Central acompanha os honorários do ano contra esta meta.</p>'+
  '<div class="duo"><div><label>Meta (R$)</label><input id="mt_val" type="number" value="'+(m.valor||'')+'" placeholder="1000000"/></div>'+
  '<div><label>Ano</label><input id="mt_ano" type="number" value="'+(m.ano||new Date().getFullYear()+1)+'"/></div></div>'+
  '<div class="erroMsg" id="mt_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarMetaC()">Salvar meta</button>');
}
async function salvarMetaC(){
  try{await api('/admin/central/meta',{method:'POST',body:JSON.stringify({valor:gv('mt_val'),ano:gv('mt_ano')})});fecharModal();carregarCentral()}
  catch(e){document.getElementById('mt_erro').textContent=e.message}
}
// ---------- relatório pro grupo (sexta-feira) ----------
function modalRelatorio(){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>📄 Relatório do escritório</h3>'+
  '<p class="muted">Gera o texto pronto pra colar no grupo (os lançamentos manuais já entram na conta).</p>'+
  selEscritorios('rl_esc')+
  '<label>Período</label><select id="rl_per"><option value="semana">Esta semana (seg → agora)</option><option value="semana_passada">Semana passada</option><option value="mes">Este mês</option></select>'+
  '<div class="erroMsg" id="rl_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="gerarRelatorio()">Gerar texto</button>'+
  '<div id="rl_saida"></div>');
}
function inicioSemana(d){var x=new Date(d);var dia=(x.getDay()+6)%7;x.setHours(0,0,0,0);x.setDate(x.getDate()-dia);return x}
async function gerarRelatorio(){
  var per=gv('rl_per');var agora=new Date();var de,ate=new Date(),rotulo;
  if(per==='semana'){de=inicioSemana(agora);rotulo='Semana de '+de.toLocaleDateString('pt-BR')}
  else if(per==='semana_passada'){ate=inicioSemana(agora);de=new Date(ate.getTime()-7*86400000);rotulo='Semana de '+de.toLocaleDateString('pt-BR')+' a '+new Date(ate.getTime()-86400000).toLocaleDateString('pt-BR')}
  else{de=new Date(agora.getFullYear(),agora.getMonth(),1);rotulo=agora.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}
  try{
    var r=await api('/admin/tenants/'+gv('rl_esc')+'/relatorio?de='+de.toISOString()+'&ate='+ate.toISOString());
    var tx='📊 *RELATÓRIO — '+r.escritorio+'*\\n🗓 '+rotulo+'\\n\\n'+
      '🚀 Leads novos: *'+r.leads+'*\\n'+
      '✅ Qualificados: *'+r.qualificados+'*\\n'+
      '📅 Reuniões: *'+r.reunioes+'* (realizadas: '+r.realizadas+')\\n'+
      '💰 Vendas fechadas: *'+r.vendas+'*\\n'+
      '🏆 Honorários gerados: *'+brlC(r.honorarios)+'*\\n\\n'+
      '_Central HENRIQUECER_';
    document.getElementById('rl_saida').innerHTML='<label style="margin-top:12px">Texto pronto</label><textarea id="rl_txt" rows="9" style="font-size:12.5px">'+esc(tx)+'</textarea>'+
      '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="copiarRelatorio(this)">📋 Copiar</button>';
  }catch(e){document.getElementById('rl_erro').textContent=e.message}
}
function copiarRelatorio(bt){
  var t=document.getElementById('rl_txt');t.select();
  try{navigator.clipboard.writeText(t.value)}catch(e){document.execCommand('copy')}
  bt.textContent='✓ Copiado!';setTimeout(function(){bt.textContent='📋 Copiar'},1500);
}
// ---------- push da agência ----------
var AG_TIPOS=[
 ['reuniao','📅 Reunião agendada','Qualquer escritório marcou reunião'],
 ['venda','💰 Venda fechada','Cliente fechou contrato — com o valor no honorariômetro'],
 ['marco','🏆 Marcos do ano','A cada R$ 50 mil gerados no ano'],
 ['suporte','🆘 Suporte: mensagem nova','Um escritório escreveu no canal de suporte do CRM'],
 ['sugestao','💡 Sugestão nova','Um escritório enviou sugestão pela caixa do CRM']
];
function u8Chave(b64){var pad='='.repeat((4-b64.length%4)%4);var base=(b64+pad).replace(/-/g,'+').replace(/_/g,'/');var raw=atob(base);var arr=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);return arr}
function agPrefs(){try{return JSON.parse(localStorage.getItem('ag_push_prefs')||'{}')}catch(e){return{}}}
function renderAgPush(){
  var bx=document.getElementById('agPushBox');if(!bx)return;
  if(!('Notification' in window)||!('PushManager' in window)||!('serviceWorker' in navigator)){bx.innerHTML='Este navegador não suporta notificações. No iPhone: instale o painel como app (Compartilhar → Adicionar à Tela de Início).';return}
  if(Notification.permission==='denied'){bx.innerHTML='Notificações bloqueadas nas configurações do navegador.';return}
  navigator.serviceWorker.getRegistration('/').then(function(reg){
    if(!reg)return navigator.serviceWorker.register('/painel-sw.js',{scope:'/'});
    return reg;
  }).then(function(reg){
    return reg.pushManager.getSubscription().then(function(sub){
      if(!sub){bx.innerHTML='<button class="btn sm" onclick="ativarAgPush()">Ativar neste aparelho</button><div class="muted" style="margin-top:6px">Reunião marcada, venda fechada e marcos do ano — de qualquer escritório.</div>';return}
      var p=agPrefs();var h='<div style="color:var(--ok);font-weight:800;font-size:12px">✓ Ativas neste aparelho</div>';
      AG_TIPOS.forEach(function(t){var on=p[t[0]]!==false;
        h+='<label class="pushl"><input type="checkbox" '+(on?'checked':'')+' onchange="mudarAgPref(\\''+t[0]+'\\',this.checked)"/> <span><b>'+t[1]+'</b><small>'+t[2]+'</small></span></label>'});
      h+='<div style="display:flex;gap:8px;margin-top:8px"><button class="btn ghost sm" onclick="testarAgPush(this)">Enviar teste</button><button class="btn ghost sm" style="color:var(--erro)" onclick="desativarAgPush()">Desativar</button></div>';
      bx.innerHTML=h;
    });
  }).catch(function(){bx.innerHTML='Não consegui verificar as notificações aqui.'});
}
function ativarAgPush(){
  Notification.requestPermission().then(function(perm){
    if(perm!=='granted'){renderAgPush();return}
    navigator.serviceWorker.register('/painel-sw.js',{scope:'/'}).then(function(){return navigator.serviceWorker.ready})
    .then(function(reg){return api('/admin/push/chave').then(function(d){return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8Chave(d.publicKey)})})})
    .then(function(sub){
      var j=sub.toJSON();var prefs={};AG_TIPOS.forEach(function(t){prefs[t[0]]=true});
      localStorage.setItem('ag_push_prefs',JSON.stringify(prefs));
      localStorage.setItem('ag_push_endpoint',sub.endpoint);
      return api('/admin/push/sub',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint,keys:j.keys,prefs:prefs})});
    })
    .then(function(){renderAgPush();return api('/admin/push/teste',{method:'POST',body:'{}'})})
    .catch(function(e){alert('Não consegui ativar: '+e.message)});
  });
}
function mudarAgPref(tipo,on){
  var p=agPrefs();p[tipo]=!!on;localStorage.setItem('ag_push_prefs',JSON.stringify(p));
  var ep=localStorage.getItem('ag_push_endpoint');
  if(ep)api('/admin/push/sub',{method:'PATCH',body:JSON.stringify({endpoint:ep,prefs:p})}).catch(function(){});
}
function testarAgPush(bt){bt.disabled=true;api('/admin/push/teste',{method:'POST',body:'{}'}).then(function(){bt.disabled=false;bt.textContent='Teste enviado ✓'}).catch(function(){bt.disabled=false})}
function desativarAgPush(){
  navigator.serviceWorker.getRegistration('/').then(function(reg){if(!reg)return null;return reg.pushManager.getSubscription()})
  .then(function(sub){if(sub){api('/admin/push/sub',{method:'DELETE',body:JSON.stringify({endpoint:sub.endpoint})}).catch(function(){});return sub.unsubscribe()}return null})
  .then(function(){localStorage.removeItem('ag_push_endpoint');renderAgPush()});
}

async function carregarAdv(){
  const el=document.getElementById('listaAdv');
  el.innerHTML='<div class="vazio">Carregando…</div>';
  try{
    const {tenants}=await api('/admin/tenants'); TENANTS=tenants;
    preencherFiltro();
    if(!tenants.length){el.innerHTML='<div class="vazio">Nenhum advogado cadastrado ainda. Clique em “+ Novo advogado”.</div>';return}
    const dono=papel()==='dono';
    el.innerHTML=tenants.map(t=>{
      const soCrm=t.modo_atendimento==='somente_crm';
      return \`
      <div class="card">
        <button class="editIco" title="Editar dados do escritório" onclick="abrirEditar('\${esc(t.evolution_instance)}')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg></button>
        <h3>\${esc(t.nome_escritorio)}</h3>
        <div class="adv">\${esc(t.nome_advogado)}\${soCrm?'':\` · assistente <b>\${esc(t.nome_assistente||'Júria')}</b>\`}</div>
        <div class="meta">Áreas: \${(t.areas&&t.areas.length)?esc(t.areas.join(', ')):'todas'}</div>
        <div class="meta">Aviso p/ advogado: \${esc(t.whatsapp_advogado||'—')}</div>
        <div class="meta" style="margin-top:8px" id="st-\${esc(t.evolution_instance)}">\${soCrm?'<span class="badge ok"><span class="dot"></span>Somente CRM (sem Júria)':'<span class="badge off"><span class="dot"></span>verificando…'}</span></div>
        <div class="acoes">
          \${soCrm?'':\`<button class="btn sm" onclick="verQR('\${esc(t.evolution_instance)}')">Conectar / QR</button>\`}
          <button class="btn ghost sm" onclick="verLeads('\${t.id}')">Ver leads</button>
          <button class="btn ghost sm" onclick="verResumo('\${esc(t.evolution_instance)}',30)">Resumo</button>
          <button class="btn ghost sm" onclick="abrirCrm('\${esc(t.evolution_instance)}')">Acesso CRM</button>
          \${dono?\`\${soCrm?'':\`<button class="btn ghost sm" onclick="desconectar('\${esc(t.evolution_instance)}')">Desconectar</button>\`}
          <button class="btn danger sm" onclick="abrirExcluir('\${esc(t.evolution_instance)}')">Excluir</button>\`:''}
        </div>
      </div>\`}).join('');
    tenants.filter(t=>t.modo_atendimento!=='somente_crm').forEach(t=>verificarStatus(t.evolution_instance));
  }catch(e){el.innerHTML='<div class="vazio">Erro ao carregar: '+esc(e.message)+'</div>'}
}
async function verificarStatus(inst){
  const box=document.getElementById('st-'+inst); if(!box)return;
  try{
    const d=await api('/admin/tenants/'+encodeURIComponent(inst)+'/status');
    const state=(d&&d.instance&&d.instance.state)||d.state||'';
    const ok=state==='open';
    box.innerHTML=ok?'<span class="badge ok"><span class="dot"></span>WhatsApp conectado</span>':'<span class="badge off"><span class="dot"></span>Desconectado</span>';
  }catch{box.innerHTML='<span class="badge off"><span class="dot"></span>Desconectado</span>'}
}

function preencherFiltro(){
  const s=document.getElementById('filtroLead');
  s.innerHTML='<option value="">Todos os advogados</option>'+TENANTS.map(t=>\`<option value="\${t.id}">\${esc(t.nome_escritorio)}</option>\`).join('');
}
async function carregarLeads(){
  const tid=document.getElementById('filtroLead').value;
  const el=document.getElementById('listaLeads');
  el.innerHTML='<div class="vazio">Carregando…</div>';
  try{
    const {leads}=await api('/admin/leads'+(tid?('?tenant_id='+tid):''));
    LEADS_ADMIN=leads;
    if(!leads.length){el.innerHTML='<div class="vazio">Nenhum lead ainda. Assim que a Júria atender, eles aparecem aqui.</div>';return}
    el.innerHTML=\`<table class="tabela"><thead><tr>
      <th>Chegada</th><th>Nome</th><th>Área</th><th>Urgência</th><th>Resumo</th><th>Contato</th><th>Status</th></tr></thead><tbody>\`+
      leads.map(l=>{
        const c=l.conversations||{}; const u=(l.urgencia||'').toLowerCase();
        const chegada=l.created_at?new Date(l.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
        return \`<tr onclick="verLead('\${l.id}')">
          <td style="white-space:nowrap">\${chegada}</td>
          <td>\${esc(l.nome||'—')}</td>
          <td>\${esc(l.area_juridica||'—')}</td>
          <td>\${u?'<span class="urg '+esc(u)+'">'+esc(u)+'</span>':'—'}</td>
          <td style="max-width:280px">\${esc(l.resumo_caso||'—')}</td>
          <td>\${esc(c.contato||'—')}</td>
          <td>\${l.encaminhado?'<span class="pill">encaminhado</span>':(l.qualificado?'<span class="pill">qualificado</span>':'em triagem')}</td>
        </tr>\`}).join('')+'</tbody></table>';
  }catch(e){el.innerHTML='<div class="vazio">Erro ao carregar: '+esc(e.message)+'</div>'}
}
function verLeads(tid){document.getElementById('filtroLead').value=tid;mostrar('leads')}

let LEADS_ADMIN=[];

// ---- Relatório por criativo (CPL/CPO calculados ao digitar o gasto) ----
let GRUPOS_CRIATIVO=[];
let APELIDOS_CRIATIVO=null;
// Período do relatório: atalho em dias OU intervalo livre de datas (de/até).
let PERIODO_CRIATIVO={dias:30,de:null,ate:null};
function verCriativos(dias){
  PERIODO_CRIATIVO={dias:Number(dias)||30,de:null,ate:null};
  renderCriativos();
}
function verCriativosCustom(){
  const de=document.getElementById('crDe').value, ate=document.getElementById('crAte').value;
  if(!de||!ate){alert('Preencha as duas datas do período.');return}
  if(de>ate){alert('A data inicial precisa vir antes da final.');return}
  PERIODO_CRIATIVO={dias:null,de:de,ate:ate};
  renderCriativos();
}
async function renderCriativos(){
  if(!APELIDOS_CRIATIVO){
    try{APELIDOS_CRIATIVO=(await api('/admin/criativos/apelidos')).apelidos||{}}
    catch(e){APELIDOS_CRIATIVO={}}
  }
  const p=PERIODO_CRIATIVO;
  let deMs, ateMs;
  if(p.de&&p.ate){
    deMs=new Date(p.de+'T00:00:00').getTime();
    ateMs=new Date(p.ate+'T23:59:59').getTime();
  }else{
    ateMs=Date.now();
    deMs=ateMs-(p.dias||30)*86400000;
  }
  const noPeriodo=function(l){
    if(!l.created_at)return false;
    const t=new Date(l.created_at).getTime();
    return t>=deMs&&t<=ateMs;
  };
  const mapa={};
  LEADS_ADMIN.forEach(function(l){
    if(!noPeriodo(l))return;
    const chave=l.criativo||l.criativo_titulo||(l.primeira_msg?('msg:'+String(l.primeira_msg).slice(0,60)):'(sem identificação)');
    const original=l.criativo_titulo||l.criativo||(l.primeira_msg?('“'+String(l.primeira_msg).slice(0,60)+'”'):'(sem identificação)');
    if(!mapa[chave])mapa[chave]={leads:0,ops:0,conv:0,resp:0,id:null,original:original};
    if(!mapa[chave].id&&l.criativo)mapa[chave].id=l.criativo;
    mapa[chave].leads++;
    // Aproveitamento do 1º contato (só leads com conversa da Júria)
    if(l.engajou===true||l.engajou===false){mapa[chave].conv++;if(l.engajou)mapa[chave].resp++}
    const op=l.qualificado===true||['qualificado','reuniao','followup','proposta','negociacao','fechado'].indexOf(l.etapa)>=0;
    if(op)mapa[chave].ops++;
  });
  GRUPOS_CRIATIVO=Object.keys(mapa).map(function(k){
    const m=mapa[k];
    return {chave:k,rotulo:APELIDOS_CRIATIVO[k]||m.original,original:m.original,
      renomeado:!!APELIDOS_CRIATIVO[k],leads:m.leads,ops:m.ops,conv:m.conv,resp:m.resp,id:m.id};
  }).sort(function(a,b){return b.leads-a.leads});
  const totConv=GRUPOS_CRIATIVO.reduce(function(a,g){return a+g.conv},0);
  const totResp=GRUPOS_CRIATIVO.reduce(function(a,g){return a+g.resp},0);

  // Chegadas por dia (períodos longos são agrupados por semana pra caber)
  const porDia={};
  LEADS_ADMIN.forEach(function(l){
    if(!noPeriodo(l))return;
    const d=new Date(l.created_at); const k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
    porDia[k]=(porDia[k]||0)+1;
  });
  const dia0=new Date(deMs); dia0.setHours(0,0,0,0);
  const totalDias=Math.max(1,Math.round((ateMs-dia0.getTime())/86400000));
  const porSemana=totalDias>95;
  const fmtDia=function(d){return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)};
  let barras=''; let maxB=1; const seq=[];
  for(let n=0;n<totalDias;n++){
    const d=new Date(dia0.getTime()+n*86400000);
    if(d.getTime()>ateMs)break;
    const k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
    const qtd=porDia[k]||0;
    if(porSemana){
      const s=Math.floor(n/7);
      if(!seq[s])seq[s]={rotulo:'semana de '+fmtDia(d),qtd:0};
      seq[s].qtd+=qtd;
    }else{
      seq.push({rotulo:fmtDia(d),qtd:qtd});
    }
  }
  seq.forEach(function(x){if(x.qtd>maxB)maxB=x.qtd});
  const totalPeriodo=seq.reduce(function(a,x){return a+x.qtd},0);
  seq.forEach(function(x){
    const alt=Math.max(4,Math.round(x.qtd/maxB*100));
    barras+='<div title="'+x.rotulo+' — '+x.qtd+' lead(s)" style="flex:1;height:'+alt+'%;min-height:3px;border-radius:2px 2px 0 0;background:'+(x.qtd?'var(--dourado)':'#242424')+'"></div>';
  });
  const rotuloFim=p.ate?fmtDia(new Date(p.ate+'T12:00:00')):'hoje';

  let h='<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Desempenho dos anúncios</h3>'+
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px">'+
    '<select style="max-width:170px" onchange="verCriativos(this.value)">'+
    (p.dias?'':'<option selected>Personalizado</option>')+
    [[7,'Últimos 7 dias'],[30,'Últimos 30 dias'],[90,'Últimos 90 dias']].map(function(o){
      return '<option value="'+o[0]+'"'+(p.dias===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+
    '</select>'+
    '<span class="muted" style="font-size:12px">ou de</span>'+
    '<input type="date" id="crDe" value="'+(p.de||'')+'" style="max-width:150px;padding:6px 8px"/>'+
    '<span class="muted" style="font-size:12px">até</span>'+
    '<input type="date" id="crAte" value="'+(p.ate||'')+'" style="max-width:150px;padding:6px 8px"/>'+
    '<button class="btn ghost sm" style="padding:6px 12px" onclick="verCriativosCustom()">Aplicar</button>'+
    '</div>'+
    '<div style="background:#141414;border:1px solid var(--linha);border-radius:12px;padding:12px 14px;margin:14px 0">'+
      '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;gap:10px;flex-wrap:wrap">'+
        '<span class="muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.6px">Chegada de leads por '+(porSemana?'semana':'dia')+'</span>'+
        '<span style="font-size:13px"><b style="color:var(--dourado)">'+totalPeriodo+'</b> <span class="muted">no período</span>'+
        (totConv>0?' · <b style="color:'+(totResp/totConv>=0.5?'#35c46f':'var(--dourado)')+'">'+Math.round(totResp/totConv*100)+'%</b> <span class="muted">responderam o 1º contato</span>':'')+
        '</span>'+
      '</div>'+
      '<div style="display:flex;align-items:flex-end;gap:2px;height:64px">'+barras+'</div>'+
      '<div style="display:flex;justify-content:space-between;margin-top:5px" class="muted"><span style="font-size:11px">'+(seq.length?seq[0].rotulo:'')+'</span><span style="font-size:11px">'+rotuloFim+'</span></div>'+
    '</div>'+
    '<p class="muted" style="margin:0 0 10px;font-size:12px">Oportunidade = lead qualificado pela Júria ou avançado no CRM. Digite o gasto do período de cada criativo pra ver CPL e CPO na hora.</p>';
  if(!GRUPOS_CRIATIVO.length){
    h+='<div class="muted" style="padding:14px 0">Nenhum lead no período (no filtro de advogado selecionado). Os dados de criativo passam a ser gravados a partir de agora.</div>';
  }
  GRUPOS_CRIATIVO.forEach(function(g,i){
    const pct=Math.round(g.ops/g.leads*100);
    const cor=pct>=30?'#35c46f':(pct>=10?'var(--dourado)':'#6f6a60');
    h+='<div style="background:#141414;border:1px solid var(--linha);border-radius:12px;padding:12px 14px;margin-bottom:10px">'+
      '<div style="display:flex;gap:8px;align-items:baseline">'+
        '<span style="color:var(--dourado);font-weight:800;font-size:13px">#'+(i+1)+'</span>'+
        '<b style="font-size:13px;line-height:1.35">'+esc(g.rotulo)+'</b>'+
        '<button class="btn ghost sm" style="margin-left:auto;padding:4px 9px;font-size:11px;white-space:nowrap" onclick="renomearCriativo('+i+')">✎ Renomear</button>'+
      '</div>'+
      (g.renomeado&&g.original!==g.rotulo?'<div class="muted" style="font-size:11px;margin-top:3px">Anúncio: '+esc(g.original)+'</div>':'')+
      (g.id&&g.id!==g.rotulo?'<div class="muted" style="font-size:11px;margin-top:3px">ID do anúncio no Meta: '+esc(g.id)+' <span style="opacity:.7">(cole na busca do Gerenciador pra achar o criativo)</span></div>':'')+
      '<div style="display:flex;gap:22px;margin:10px 0 6px;flex-wrap:wrap">'+
        '<div><div style="font-size:20px;font-weight:800">'+g.leads+'</div><div class="muted" style="font-size:10px;text-transform:uppercase;letter-spacing:.5px">Leads</div></div>'+
        (g.conv>0?(function(){var pr=Math.round(g.resp/g.conv*100);var cr=pr>=50?'#35c46f':(pr>=30?'var(--dourado)':'#6f6a60');
          return '<div><div style="font-size:20px;font-weight:800;color:'+cr+'">'+pr+'%</div><div class="muted" style="font-size:10px;text-transform:uppercase;letter-spacing:.5px">Resp. 1º contato</div></div>'})():'')+
        '<div><div style="font-size:20px;font-weight:800">'+g.ops+'</div><div class="muted" style="font-size:10px;text-transform:uppercase;letter-spacing:.5px">Oportunidades</div></div>'+
        '<div><div style="font-size:20px;font-weight:800;color:'+cor+'">'+pct+'%</div><div class="muted" style="font-size:10px;text-transform:uppercase;letter-spacing:.5px">Conversão</div></div>'+
      '</div>'+
      '<div style="height:5px;background:#242424;border-radius:3px;overflow:hidden;margin-bottom:10px">'+
        '<div style="height:100%;width:'+pct+'%;background:'+cor+'"></div>'+
      '</div>'+
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'+
      '<input type="number" placeholder="Gasto R$" style="max-width:110px;padding:6px 8px" oninput="calcCriativo('+i+',this.value)"/>'+
      '<span id="cpl'+i+'" style="background:#1c1c1c;border:1px solid var(--linha);border-radius:8px;padding:6px 10px;font-size:12px;color:var(--muted)">CPL —</span>'+
      '<span id="cpo'+i+'" style="background:#1c1c1c;border:1px solid var(--linha);border-radius:8px;padding:6px 10px;font-size:12px;color:var(--muted)">CPO —</span>'+
      '</div></div>';
  });
  abrirModal(h);
}
async function renomearCriativo(i){
  const g=GRUPOS_CRIATIVO[i]; if(!g)return;
  const novo=prompt('Apelido do criativo (ex: AD 01 — vídeo no carro).\\nDeixe vazio pra voltar ao nome original:', g.renomeado?g.rotulo:'');
  if(novo===null)return;
  try{
    await api('/admin/criativos/apelido',{method:'POST',body:JSON.stringify({chave:g.chave,apelido:novo})});
    APELIDOS_CRIATIVO=null; // recarrega do servidor
    renderCriativos(); // mantém o período que estava selecionado
  }catch(e){alert('Não consegui salvar o apelido: '+e.message)}
}
function calcCriativo(i,gasto){
  const g=GRUPOS_CRIATIVO[i]; const v=Number(gasto);
  const fmt=function(x){return 'R$ '+x.toLocaleString('pt-BR',{maximumFractionDigits:2})};
  const pinta=function(id,txt,ligado){
    const el=document.getElementById(id); if(!el)return;
    el.textContent=txt;
    el.style.color=ligado?'var(--texto)':'var(--muted)';
    el.style.borderColor=ligado?'rgba(232,184,75,.55)':'var(--linha)';
    el.style.fontWeight=ligado?'700':'400';
  };
  pinta('cpl'+i,'CPL '+(v>0&&g.leads?fmt(v/g.leads):'—'),v>0&&g.leads>0);
  pinta('cpo'+i,'CPO '+(v>0&&g.ops?fmt(v/g.ops):'—'),v>0&&g.ops>0);
}

// O caminho interno do anexo ([arquivo:...]) não aparece no painel da
// agência — o download do arquivo é exclusivo do CRM do escritório.
function renderMsgP(content){
  return esc(String(content||'').replace(/\\[arquivo:[^\\]]+\\]/g,'').trim()||content);
}
async function verLead(id){
  const l=LEADS_ADMIN.find(function(x){return x.id===id});
  if(!l)return;
  const c=l.conversations||{};
  const obs=(l.dados&&l.dados.observacoes)||'';
  const status=l.encaminhado?'encaminhado':(l.qualificado?'qualificado':'em triagem');
  let h='<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>'+esc(l.nome||c.nome_contato||'(sem nome)')+'</h3>'+
    '<div class="muted">'+esc(c.contato||'')+' · '+status+'</div>'+
    '<div class="fichaL">'+
    '<b>Área:</b> '+esc(l.area_juridica||'—')+'<br/>'+
    '<b>Urgência:</b> '+esc(l.urgencia||'—')+'<br/>'+
    '<b>Resumo:</b> '+esc(l.resumo_caso||'— (triagem em andamento)')+
    (obs?'<br/><b>Observações:</b> '+esc(obs):'')+
    '</div>'+
    '<div class="chatbox" id="chatL"><div class="muted" style="padding:8px">Carregando conversa…</div></div>';
  abrirModal(h);
  try{
    const d=await api('/admin/leads/'+id+'/mensagens');
    const box=document.getElementById('chatL');
    if(!box)return;
    if(!d.mensagens.length){box.innerHTML='<div class="muted" style="padding:8px">Sem conversa registrada.</div>';return}
    box.innerHTML=d.mensagens.map(function(m){
      const hora=m.created_at?new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
      return '<div class="balaoP '+(m.role==='user'?'lead':'ia')+'">'+renderMsgP(m.content)+'<small>'+hora+(m.role==='assistant'?' · Júria':(m.role==='advogado'?' · Advogado':''))+'</small></div>';
    }).join('');
    box.scrollTop=box.scrollHeight;
  }catch(e){
    const box=document.getElementById('chatL');
    if(box)box.innerHTML='<div class="muted" style="padding:8px">Erro ao carregar: '+esc(e.message)+'</div>';
  }
}

function fecharModal(){document.getElementById('modal').innerHTML=''}
function abrirModal(html,privado){document.getElementById('modal').innerHTML='<div class="overlay'+(privado?' priv':'')+'" onclick="if(event.target===this)fecharModal()"><div class="modal">'+html+'</div></div>'}

function abrirNovo(){
  abrirModal(\`
    <button class="fechar" onclick="fecharModal()">×</button>
    <h3>Novo advogado</h3>
    <p class="muted">Ao cadastrar, geramos o WhatsApp e o QR Code para conectar.</p>
    <label>Nome do escritório *</label><input id="f_esc" placeholder="Ex: Silva Advocacia"/>
    <label>Nome do advogado(a) *</label><input id="f_adv" placeholder="Ex: Dra. Ana Silva"/>
    <label>Áreas (separadas por vírgula, opcional)</label><input id="f_areas" placeholder="previdenciário, trabalhista"/>
    <label>WhatsApp p/ receber leads (DDI+DDD, opcional)</label><input id="f_wpp" placeholder="5511999998888"/>
    <label style="display:flex;align-items:center;gap:8px;margin-top:12px;cursor:pointer">
      <input type="checkbox" id="f_socrm" style="width:auto" onchange="document.getElementById('f_btn').textContent=this.checked?'Cadastrar (somente CRM)':'Cadastrar e gerar QR'"/>
      Somente CRM — cliente sem Júria (não conecta WhatsApp)
    </label>
    <div class="erroMsg" id="f_erro"></div>
    <button class="btn" style="width:100%;margin-top:16px" id="f_btn" onclick="salvarNovo()">Cadastrar e gerar QR</button>\`);
}
async function salvarNovo(){
  const b=document.getElementById('f_btn'); b.disabled=true; b.textContent='Criando…';
  document.getElementById('f_erro').textContent='';
  const areas=document.getElementById('f_areas').value.split(',').map(s=>s.trim()).filter(Boolean);
  const soCrm=document.getElementById('f_socrm').checked;
  const body={
    nome_escritorio:document.getElementById('f_esc').value.trim(),
    nome_advogado:document.getElementById('f_adv').value.trim(),
    areas, whatsapp_advogado:document.getElementById('f_wpp').value.trim()||undefined,
    somente_crm:soCrm||undefined,
  };
  if(!body.nome_escritorio||!body.nome_advogado){document.getElementById('f_erro').textContent='Preencha escritório e advogado.';b.disabled=false;b.textContent=soCrm?'Cadastrar (somente CRM)':'Cadastrar e gerar QR';return}
  try{
    const d=await api('/admin/tenants',{method:'POST',body:JSON.stringify(body)});
    if(d.somente_crm){
      abrirModal('<button class="fechar" onclick="fecharModal()">×</button>'+
        '<h3>Escritório criado (Somente CRM)</h3>'+
        '<p class="muted">Sem WhatsApp e sem Júria — o escritório usa apenas o CRM.</p>'+
        '<div class="aviso">Próximo passo: clique em <b>Acesso CRM</b> no card do escritório pra gerar o link de convite e mandar pro advogado criar o login dele.</div>'+
        '<button class="btn" style="width:100%;margin-top:10px" onclick="fecharModal()">Entendi</button>');
    }else{
      mostrarQR(d.qrcode,'Advogado cadastrado! Escaneie para conectar o WhatsApp:');
    }
    carregarAdv();
  }catch(e){document.getElementById('f_erro').textContent='Erro: '+e.message;b.disabled=false;b.textContent=soCrm?'Cadastrar (somente CRM)':'Cadastrar e gerar QR'}
}
async function verQR(inst){
  abrirModal('<div class="qrbox" style="color:var(--muted)">Gerando QR…</div>',true);
  try{const d=await api('/admin/tenants/'+encodeURIComponent(inst)+'/qrcode');mostrarQR(d.qrcode,'Escaneie no WhatsApp do escritório:');}
  catch(e){abrirModal('<button class="fechar" onclick="fecharModal()">×</button><p>Erro: '+esc(e.message)+'</p>',true)}
}
function mostrarQR(qr,titulo){
  const img=qr&&(qr.base64||(qr.qrcode&&qr.qrcode.base64));
  const body=\`<button class="fechar" onclick="fecharModal()">×</button>
    <h3>Conectar WhatsApp</h3><p class="muted">\${esc(titulo)}</p>
    \${img?'<div class="qrbox"><img src="'+img+'"/></div>':'<div class="aviso">QR não disponível. Tente “Conectar / QR” novamente em alguns segundos.</div>'}
    <div class="aviso">No celular do escritório: WhatsApp → Aparelhos conectados → Conectar aparelho → aponte a câmera.</div>
    <button class="btn ghost" style="width:100%" onclick="fecharModal()">Fechar</button>\`;
  abrirModal(body,true);
}

function abrirEditar(inst){
  const t=TENANTS.find(function(x){return x.evolution_instance===inst});
  if(!t)return;
  const soCrm=t.modo_atendimento==='somente_crm';
  abrirModal(
    '<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Editar escritório</h3>'+
    '<p class="muted">'+(soCrm?'Cliente Somente CRM (sem Júria).':'A conexão do WhatsApp não é afetada — só os dados do cadastro.')+'</p>'+
    '<label>Nome do escritório</label><input id="e_esc" value="'+esc(t.nome_escritorio||'')+'"/>'+
    '<label>Nome do advogado(a)</label><input id="e_adv" value="'+esc(t.nome_advogado||'')+'"/>'+
    '<label>Áreas (separadas por vírgula)</label><input id="e_areas" value="'+esc((t.areas||[]).join(', '))+'"/>'+
    '<label>WhatsApp p/ receber leads (DDD+número)</label><input id="e_wpp" value="'+esc(t.whatsapp_advogado||'')+'"/>'+
    (soCrm?'':(
    '<label>Como a Júria se apresenta</label><select id="e_apres">'+
      '<option value="advogado"'+((t.apresentacao||'advogado')==='advogado'?' selected':'')+'>Assistente do advogado(a) — cita o nome desde a abertura (padrão)</option>'+
      '<option value="escritorio"'+(t.apresentacao==='escritorio'?' selected':'')+'>Assistente do ESCRITÓRIO — o advogado só é citado no encaminhamento</option>'+
    '</select>'+
    '<label>Quem a Júria atende</label><select id="e_modo">'+
      '<option value="todos"'+((t.modo_atendimento||'todos')==='todos'?' selected':'')+'>Todos os contatos novos (padrão)</option>'+
      '<option value="so_anuncio"'+(t.modo_atendimento==='so_anuncio'?' selected':'')+'>Só quem vem de anúncio (WhatsApp misto com clientes)</option>'+
    '</select>'+
    '<label>Frases dos anúncios (separadas por vírgula — detecção reserva do modo "só anúncio")</label><input id="e_frases" placeholder="vi o anúncio, indenização da samarco" value="'+esc(t.frases_anuncio||'')+'"/>'))+
    '<div class="erroMsg" id="e_erro"></div>'+
    '<button class="btn" style="width:100%;margin-top:14px" id="e_btn" onclick="salvarEdicao(\\''+esc(inst)+'\\')">Salvar alterações</button>'+
    (soCrm?'':'<button class="btn ghost" style="width:100%;margin-top:8px" id="e_imp" onclick="importarOutrosPainel(\\''+esc(inst)+'\\')">📥 Importar conversas antigas (aba Outros do CRM)</button>'+
    '<p class="muted" style="margin:6px 0 0;font-size:11px">Puxa da Evolution os contatos e mensagens que ela já guarda e preenche a aba Outros. Custo de IA: zero. Rode uma vez por escritório.</p>'));
}
async function importarOutrosPainel(inst){
  if(!confirm('Importar as conversas antigas do WhatsApp deste escritório pra aba Outros do CRM?\\n\\nContatos que já são leads não são tocados. Pode rodar mais de uma vez sem duplicar.'))return;
  const b=document.getElementById('e_imp');
  if(b){b.disabled=true;b.textContent='Disparando importação…'}
  try{
    await api('/admin/tenants/'+encodeURIComponent(inst)+'/importar-outros',{method:'POST'});
    if(b){b.disabled=false;b.textContent='📥 Importar conversas antigas (aba Outros do CRM)'}
    alert('✅ Importação começou!\\n\\nEla roda nos bastidores no servidor — em contas grandes leva alguns minutos.\\n\\nPra conferir: Ver CRM deste escritório → Conversas → aba "Do celular". Os contatos vão aparecendo lá.');
  }catch(e){
    if(b){b.disabled=false;b.textContent='📥 Importar conversas antigas (aba Outros do CRM)'}
    alert('Não consegui disparar: '+e.message);
  }
}
async function salvarEdicao(inst){
  const b=document.getElementById('e_btn');b.disabled=true;b.textContent='Salvando…';
  const areas=document.getElementById('e_areas').value.split(',').map(function(s){return s.trim()}).filter(Boolean);
  const body={
    nome_escritorio:document.getElementById('e_esc').value.trim(),
    nome_advogado:document.getElementById('e_adv').value.trim(),
    areas:areas,
    whatsapp_advogado:document.getElementById('e_wpp').value.trim(),
  };
  // Campos da Júria não existem no modal de um cliente Somente CRM.
  const modoEl=document.getElementById('e_modo');
  if(modoEl){
    body.modo_atendimento=modoEl.value;
    body.frases_anuncio=document.getElementById('e_frases').value.trim();
    body.apresentacao=document.getElementById('e_apres').value;
  }
  try{
    await api('/admin/tenants/'+inst,{method:'PATCH',body:JSON.stringify(body)});
    fecharModal();
    carregarAdv();
  }catch(e){
    document.getElementById('e_erro').textContent='Erro: '+e.message;
    b.disabled=false;b.textContent='Salvar alterações';
  }
}

async function verResumo(inst,dias){
  dias=Number(dias)||30;
  const t=TENANTS.find(function(x){return x.evolution_instance===inst})||{};
  abrirModal(
    '<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Resumo do CRM — '+esc(t.nome_escritorio||'')+'</h3>'+
    '<select style="max-width:180px;margin-top:6px" onchange="verResumo(\\''+esc(inst)+'\\',this.value)">'+
    [[7,'Últimos 7 dias'],[30,'Últimos 30 dias'],[90,'Últimos 90 dias']].map(function(o){
      return '<option value="'+o[0]+'"'+(dias===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+
    '</select>'+
    '<div id="rsBox" class="muted" style="margin-top:10px">Carregando…</div>');
  try{
    const d=await api('/admin/tenants/'+encodeURIComponent(inst)+'/crm-resumo?dias='+dias);
    const box=document.getElementById('rsBox'); if(!box)return;
    const dinheiro=function(v){return 'R$ '+Number(v||0).toLocaleString('pt-BR')};
    box.innerHTML='<div class="fichaL">'+
      '<b>Leads no período:</b> '+d.leads+' ('+d.qualificados+' qualificados)<br/>'+
      '<b>Reuniões:</b> '+d.reunioes_realizadas+' realizadas · '+d.reunioes_agendadas+' agendadas<br/>'+
      '<b>Vendas fechadas:</b> '+d.fechamentos+'<br/>'+
      '<b>Honorários iniciais:</b> '+dinheiro(d.honorarios_iniciais)+' ('+dinheiro(d.honorarios_recebidos)+' recebidos)<br/>'+
      '<b>Estimativa de êxito:</b> '+dinheiro(d.honorarios_finais_estimados)+
      '</div>'+
      '<p class="muted" style="margin-top:10px">Dados do CRM do escritório — reuniões e fechamentos dependem do advogado usar o sistema.</p>';
  }catch(e){
    const box=document.getElementById('rsBox');
    if(box)box.innerHTML='Erro: '+esc(e.message);
  }
}
function abrirCrm(inst){
  const t=TENANTS.find(function(x){return x.evolution_instance===inst})||{};
  abrirModal(
    '<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Acesso ao CRM</h3>'+
    '<p class="muted">Cria o login de '+esc(t.nome_escritorio||'')+' no CRM. Se já existir, gera uma senha nova (serve como "esqueci a senha").</p>'+
    '<label>E-mail de acesso do advogado</label><input id="c_email" placeholder="advogado@escritorio.com"/>'+
    '<div class="erroMsg" id="c_erro"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" id="c_btn" onclick="criarCrm(\\''+esc(inst)+'\\')">Gerar acesso</button>'+
    '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="gerarLinkCrm(\\''+esc(inst)+'\\')">Ou gerar link p/ o advogado se cadastrar sozinho</button>'+
    '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="verCrmAgora(\\''+esc(inst)+'\\',this)">👁 Entrar no CRM agora (ver como está)</button>');
}
function abrirVerCrm(){
  if(!TENANTS||!TENANTS.length){alert('Os escritórios ainda estão carregando — tenta de novo em 2 segundos.');return}
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Ver CRM de qual escritório?</h3>'+
    '<p class="muted">Abre o CRM do cliente numa aba nova, já logado como HENRIQUECER · Suporte.</p>';
  TENANTS.slice().sort(function(a,b){return String(a.nome_escritorio||'').localeCompare(String(b.nome_escritorio||''))}).forEach(function(t){
    h+='<button class="btn ghost" style="width:100%;margin-top:8px;text-align:left" onclick="verCrmAgora(\\''+esc(t.evolution_instance)+'\\',this)">👁 '+esc(t.nome_escritorio||t.nome_advogado||t.evolution_instance)+'</button>';
  });
  abrirModal(h);
}
async function verCrmAgora(inst,bt){
  var rotulo=bt?bt.textContent:'';
  if(bt){bt.disabled=true;bt.textContent='Abrindo…'}
  try{
    const d=await api('/admin/tenants/'+encodeURIComponent(inst)+'/crm-link');
    window.open(d.link,'_blank');
    fecharModal();
  }catch(e){alert('Erro: '+e.message)}
  if(bt){bt.disabled=false;bt.textContent=rotulo}
}
async function gerarLinkCrm(inst){
  const t=TENANTS.find(function(x){return x.evolution_instance===inst})||{};
  try{
    const d=await api('/admin/tenants/'+encodeURIComponent(inst)+'/convite');
    CRMTXT='Seu CRM está pronto! 🎉\\n\\nCrie seu acesso neste link (válido por 7 dias):\\n'+d.link+
      '\\n\\nVocê escolhe seu e-mail e senha e já entra direto. Lá você acompanha os leads qualificados pela Júria, o funil de vendas, a agenda e os resultados do escritório.';
    abrirModal(
      '<button class="fechar" onclick="fecharModal()">×</button>'+
      '<h3>Link de cadastro</h3>'+
      '<p class="muted">'+esc(t.nome_escritorio||'')+' — o advogado escolhe o próprio e-mail e senha. Link válido por 7 dias; pode ser reaberto para redefinir a senha.</p>'+
      '<label>Link</label><input readonly value="'+esc(d.link)+'"/>'+
      '<button class="btn" style="width:100%;margin-top:14px" onclick="copiarCrm(this)">Copiar mensagem pronta p/ enviar</button>'+
      '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="fecharModal()">Fechar</button>');
  }catch(e){alert('Erro: '+e.message)}
}
let CRMTXT='';
async function criarCrm(inst){
  const email=document.getElementById('c_email').value.trim();
  if(!email){document.getElementById('c_erro').textContent='Informe o e-mail.';return}
  const b=document.getElementById('c_btn');b.disabled=true;b.textContent='Gerando…';
  try{
    const d=await api('/admin/tenants/'+encodeURIComponent(inst)+'/crm-user',{method:'POST',body:JSON.stringify({email:email})});
    const url='https://'+location.host+'/crm';
    CRMTXT='Seu CRM já está no ar! 🎉\\n\\nAcesse: '+url+'\\nE-mail: '+d.crm.email+'\\nSenha: '+d.crm.senha+
      '\\n\\nLá você acompanha os leads que a Júria qualifica, o funil de vendas, a agenda de reuniões e os resultados do escritório.';
    abrirModal(
      '<button class="fechar" onclick="fecharModal()">×</button>'+
      '<h3>Acesso criado!</h3>'+
      '<div class="aviso">Anote a senha agora — por segurança ela não fica salva em lugar nenhum. Se perder, é só gerar de novo (cria outra senha).</div>'+
      '<label>Endereço</label><input readonly value="'+url+'"/>'+
      '<label>E-mail</label><input readonly value="'+esc(d.crm.email)+'"/>'+
      '<label>Senha</label><input readonly value="'+esc(d.crm.senha)+'"/>'+
      '<button class="btn" style="width:100%;margin-top:14px" onclick="copiarCrm(this)">Copiar mensagem pronta p/ enviar ao advogado</button>'+
      '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="fecharModal()">Fechar</button>');
  }catch(e){
    document.getElementById('c_erro').textContent='Erro: '+e.message;
    b.disabled=false;b.textContent='Gerar acesso';
  }
}
function copiarCrm(btn){
  navigator.clipboard.writeText(CRMTXT).then(function(){btn.textContent='Copiado! ✓'});
}

async function desconectar(inst){
  const t=TENANTS.find(function(x){return x.evolution_instance===inst})||{};
  const nome=t.nome_escritorio||inst;
  if(!confirm('Desconectar o WhatsApp de "'+nome+'"?\\n\\nA Júria para de atender esse escritório até alguém conectar de novo pelo QR Code.'))return;
  try{
    await api('/admin/tenants/'+encodeURIComponent(inst)+'/disconnect',{method:'POST',body:'{}'});
    verificarStatus(inst);
  }catch(e){alert('Erro ao desconectar: '+e.message)}
}

let EXCLUIR=null;
function abrirExcluir(inst){
  EXCLUIR=inst;
  const t=TENANTS.find(function(x){return x.evolution_instance===inst})||{};
  const nome=t.nome_escritorio||inst;
  abrirModal(
    '<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Excluir escritório</h3>'+
    '<div class="aviso" style="border-color:rgba(255,107,94,.5);background:rgba(255,107,94,.08);color:#ffb3ab">Isso desconecta o WhatsApp e remove <b>'+esc(nome)+'</b> do painel. A Júria deixa de atender esse escritório. O histórico de leads e conversas fica guardado.</div>'+
    '<div class="erroMsg" id="x_erro"></div>'+
    '<button class="btn danger" style="width:100%;margin-top:14px" id="x_btn" onclick="confirmarExclusao()">Excluir definitivamente</button>'+
    '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="fecharModal()">Cancelar</button>');
}
async function confirmarExclusao(){
  const b=document.getElementById('x_btn');b.disabled=true;b.textContent='Excluindo…';
  try{
    await api('/admin/tenants/'+EXCLUIR,{method:'DELETE',body:'{}'});
    fecharModal();
    carregarAdv();
  }catch(e){
    document.getElementById('x_erro').textContent='Erro: '+e.message;
    b.disabled=false;b.textContent='Excluir definitivamente';
  }
}

function iniciar(){
  document.getElementById('login').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  document.getElementById('btnEquipe').classList.toggle('hidden',papel()!=='dono');
  carregarAdv();
  atualizarSugBadge();
  atualizarSupBadge();
}
// selo dourado na aba Sugestões: quantas ainda estão como "Recebida"
async function atualizarSugBadge(){
  try{
    const d=await api('/admin/sugestoes');
    SUGS=d.sugestoes||[];
    const novas=SUGS.filter(function(s){return s.status==='recebida'}).length;
    const b=document.getElementById('sugBadge');
    if(b){b.textContent=novas;b.classList.toggle('hidden',!novas)}
  }catch(e){}
}

// ---- Gestão de equipe (somente dono) ----
async function abrirEquipe(){
  abrirModal(
    '<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Equipe</h3>'+
    '<p class="muted">Operadores entram com e-mail e senha: podem cadastrar escritórios, conectar QR, editar e ver leads — não podem excluir nem desconectar.</p>'+
    '<div id="eqLista" class="muted" style="margin:8px 0">Carregando…</div>'+
    '<label>Nome</label><input id="eq_nome" placeholder="Ex: Messias"/>'+
    '<label>E-mail</label><input id="eq_email" placeholder="operador@henriquecer.com"/>'+
    '<div class="erroMsg" id="eq_erro"></div>'+
    '<button class="btn" style="width:100%;margin-top:10px" id="eq_btn" onclick="criarEq()">Criar acesso / redefinir senha</button>');
  carregarEq();
}
async function carregarEq(){
  try{
    const d=await api('/admin/equipe');
    const el=document.getElementById('eqLista'); if(!el)return;
    if(!d.equipe.length){el.innerHTML='Nenhum operador cadastrado ainda.';return}
    el.innerHTML=d.equipe.map(function(u){
      return '<div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--linha);font-size:13px">'+
        '<div style="flex:1"><b style="color:var(--texto)">'+esc(u.nome||u.email)+'</b><div>'+esc(u.email)+' · '+esc(u.papel)+'</div></div>'+
        '<button class="btn danger sm" onclick="removerEq(\\''+u.id+'\\')">Remover</button></div>';
    }).join('');
  }catch(e){
    const el=document.getElementById('eqLista');
    if(el)el.innerHTML='Erro: '+esc(e.message);
  }
}
async function criarEq(){
  const nome=document.getElementById('eq_nome').value.trim();
  const email=document.getElementById('eq_email').value.trim();
  if(!email){document.getElementById('eq_erro').textContent='Informe o e-mail.';return}
  const b=document.getElementById('eq_btn');b.disabled=true;b.textContent='Criando…';
  try{
    const d=await api('/admin/equipe',{method:'POST',body:JSON.stringify({email:email,nome:nome})});
    abrirModal(
      '<button class="fechar" onclick="fecharModal()">×</button>'+
      '<h3>Acesso criado!</h3>'+
      '<div class="aviso">Anote a senha — ela não fica salva. Pra trocar, é só criar de novo com o mesmo e-mail.</div>'+
      '<label>Endereço</label><input readonly value="https://'+location.host+'"/>'+
      '<label>E-mail</label><input readonly value="'+esc(d.email)+'"/>'+
      '<label>Senha</label><input readonly value="'+esc(d.senha)+'"/>'+
      '<button class="btn ghost" style="width:100%;margin-top:12px" onclick="abrirEquipe()">Voltar à equipe</button>');
  }catch(e){
    document.getElementById('eq_erro').textContent='Erro: '+e.message;
    b.disabled=false;b.textContent='Criar acesso / redefinir senha';
  }
}
async function removerEq(id){
  if(!confirm('Remover este acesso? A pessoa perde a entrada no painel imediatamente.'))return;
  try{await api('/admin/equipe/'+id,{method:'DELETE',body:'{}'});carregarEq()}
  catch(e){alert('Erro: '+e.message)}
}

if(chave()||tok()){ api('/admin/tenants').then(iniciar).catch(sair); }
document.getElementById('chave').addEventListener('keydown',e=>{if(e.key==='Enter')entrar()});
</script>
</body>
</html>`;

// PWA do painel (Central HENRIQUECER no celular do time)
const MANIFEST_PAINEL = JSON.stringify({
  name: 'Central HENRIQUECER',
  short_name: 'Central H',
  start_url: '/painel',
  scope: '/',
  display: 'standalone',
  background_color: '#0b0a07',
  theme_color: '#0b0a07',
  icons: [
    { src: '/crm/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: '/crm/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
});

const SW_PAINEL = `self.addEventListener('install',function(e){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(clients.claim())});
self.addEventListener('fetch',function(){});
self.addEventListener('push',function(e){
  var d={};try{d=e.data?e.data.json():{}}catch(err){}
  e.waitUntil(self.registration.showNotification(d.titulo||'Central HENRIQUECER',{
    body:d.corpo||'',icon:'/crm/icone-192.png',badge:'/crm/icone-192.png',
    tag:(d.tipo||'ag')+Date.now(),data:{url:'/painel'}}));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(function(ws){
    for(var i=0;i<ws.length;i++){if(ws[i].url.indexOf('/painel')>-1)return ws[i].focus()}
    return clients.openWindow('/painel');
  }));
});`;

export async function painelRoutes(app: FastifyInstance): Promise<void> {
  const serve = async (_req: unknown, reply: any) => {
    reply.header('Content-Type', 'text/html; charset=utf-8').send(HTML);
  };
  app.get('/', serve);
  app.get('/painel', serve);
  app.get('/painel/manifest.json', async (_req, reply) => {
    reply.header('Content-Type', 'application/manifest+json').send(MANIFEST_PAINEL);
  });
  app.get('/painel-sw.js', async (_req, reply) => {
    reply.header('Content-Type', 'text/javascript; charset=utf-8').send(SW_PAINEL);
  });
}

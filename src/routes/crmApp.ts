import type { FastifyInstance } from 'fastify';
import { ICONE_512, ICONE_192, ICONE_180 } from './pwaIcons.js';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { prepararTexto, enviarTexto } from './comprimido.js';

// html2canvas (MIT) servido do próprio servidor — o print do "Reportar problema"
// não depende de CDN de terceiros. Carregado só quando alguém clica no botão.
let HTML2CANVAS = '';
try {
  HTML2CANVAS = readFileSync(createRequire(import.meta.url).resolve('html2canvas/dist/html2canvas.min.js'), 'utf8');
} catch {
  HTML2CANVAS = '';
}

// CRM HENRIQUECER — aplicação do advogado, servida em /crm.
// Página única que consome /api/crm/*. Identidade: preto + dourado.

const HTML = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>CRM · HENRIQUECER</title>
<link rel="manifest" href="/crm/manifest.json"/>
<meta name="theme-color" content="#0b0a07"/>
<link rel="icon" type="image/png" href="/crm/icone-192.png"/>
<link rel="apple-touch-icon" href="/crm/icone-180.png"/>
<meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
<meta name="apple-mobile-web-app-title" content="Henriquecer"/>
<style>
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&display=swap');
/* ===== design system v2 — "escritório premium": preto-café quente + latão ===== */
:root{
  /* superfícies em escala (base → flutuante), um só matiz quente */
  --bg:#0e0d0a;--sup1:#14130f;--sup2:#1a1914;--sup3:#211f18;
  --preto:#0b0a08;--card:var(--sup2);--card2:var(--sup1);
  /* latão HENRIQUECER */
  --dourado:#e8b84b;--dourado2:#d1a238;
  /* texto em 4 níveis (marfim → apagado) */
  --texto:#f4f2ec;--t2:#cdc8bc;--muted:#9b968c;--t4:#6e6a60;
  /* bordas hairline (desaparecem quando você não procura) */
  --linha:rgba(244,242,236,.09);--linha2:rgba(244,242,236,.16);
  --ok:#3ecf8e;--erro:#ff6b5e;--azul:#6db3f2;--roxo:#b58ce6;--fin-in:#33a57a;--fin-out:#e04a42;
  --foco:rgba(232,184,75,.55);
  --r1:8px;--r2:11px;--r3:14px;--r4:18px;
  --sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
  --display:'Poppins',var(--sans)}
*{box-sizing:border-box}
html{color-scheme:dark}
body{margin:0;background:var(--bg);color:var(--texto);font-family:var(--sans);font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
.hidden{display:none!important}
button{font-family:inherit}
h1,h2,h3,h4{font-family:var(--display);text-wrap:balance}
::-webkit-scrollbar{width:9px;height:9px}
::-webkit-scrollbar-thumb{background:rgba(244,242,236,.12);border-radius:99px;border:2px solid transparent;background-clip:content-box}
::-webkit-scrollbar-thumb:hover{background:rgba(244,242,236,.2);background-clip:content-box;border:2px solid transparent}
::-webkit-scrollbar-track{background:transparent}
/* ---------- login (premium: feixes dourados + borda viva) ---------- */
/* A tela de entrada é sempre escura, mesmo no tema claro: */
.login{--dourado:#e8b84b;--dourado2:#f2c65f;--muted:#8d8468;--texto:#f0ead8;--linha:#2b2817;--card2:#14130e;
  color-scheme:dark;color:#f0ead8;min-height:100vh;display:flex;align-items:center;justify-content:center;
  background:#070604;padding:20px;position:relative;overflow:hidden}
.lgbeams{position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(ellipse 70% 45% at 50% -12%,rgba(232,184,75,.16),transparent 62%),
  linear-gradient(118deg,transparent 28%,rgba(232,184,75,.12) 38%,transparent 46%),
  linear-gradient(118deg,transparent 52%,rgba(255,228,150,.07) 60%,transparent 67%),
  linear-gradient(118deg,transparent 70%,rgba(232,184,75,.10) 80%,transparent 88%)}
.lgbeams::after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 118%,rgba(232,184,75,.09),transparent 55%)}
@property --lga{syntax:'<angle>';initial-value:210deg;inherits:false}
.lgwrap{position:relative;max-width:396px;width:100%;border-radius:23px;padding:1.6px;z-index:1;
  background:conic-gradient(from var(--lga,210deg),rgba(232,184,75,.07),#e8b84b 13%,rgba(255,238,185,.75) 21%,rgba(232,184,75,.07) 40%,rgba(232,184,75,.07) 56%,rgba(232,184,75,.55) 70%,rgba(232,184,75,.07) 85%);
  box-shadow:0 0 46px rgba(232,184,75,.15),0 26px 60px rgba(0,0,0,.65);
  animation:lgGira 7s linear infinite}
@keyframes lgGira{to{--lga:570deg}}
.login .box{background:linear-gradient(180deg,rgba(23,21,14,.96),rgba(13,12,9,.97));backdrop-filter:blur(10px);
  border-radius:21px;padding:36px 32px 28px;width:100%;text-align:center}
.lgin{position:relative;margin-top:2px}
.lgin .ic{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#8d8468;pointer-events:none;display:flex}
.lgin input{padding:0 40px 0 38px;height:44px;background:#14130e;border:1px solid #2b2817;border-radius:11px}
.lgin input:focus-visible{border-color:rgba(232,184,75,.65);box-shadow:0 0 0 3px rgba(232,184,75,.12)}
.olho{position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:none;color:#8d8468;cursor:pointer;padding:7px;display:flex}
.olho:hover{color:var(--dourado)}
.lgbt{width:100%;margin-top:14px;height:46px;font-size:14.5px;border-radius:11px;display:flex;align-items:center;justify-content:center;gap:8px}
.lgbt .seta{transition:transform .15s ease;font-weight:900}
.lgbt:hover .seta{transform:translateX(3px)}
.login label{color:#cfcabd}
.logoH{width:64px;height:64px;margin:0 auto 12px;border-radius:15px;border:1px solid rgba(232,184,75,.45);display:block;box-shadow:0 6px 18px rgba(0,0,0,.45)}
.login b{font-size:22px;font-weight:800;letter-spacing:3px}
.login .sub{display:block;font-size:10px;letter-spacing:4px;color:var(--dourado);text-transform:uppercase;margin:2px 0 20px}
label{display:block;font-size:12px;font-weight:600;margin:13px 0 5px;color:var(--t2);text-align:left;letter-spacing:.2px}
input,select,textarea{font-family:inherit;font-size:14px;padding:10px 12px;border:1px solid var(--linha2);border-radius:var(--r1);width:100%;
  background:rgba(0,0,0,.28);color:var(--texto);transition:border-color .15s ease,box-shadow .15s ease}
input::placeholder,textarea::placeholder{color:var(--t4)}
.erroMsg{color:var(--erro);font-size:13px;margin-top:10px;min-height:16px}
.btn{background:var(--dourado);color:#171310;border:none;padding:10px 16px;border-radius:9px;cursor:pointer;font-weight:800;font-size:13.5px}
.btn:hover{background:var(--dourado2)}
.btn:disabled{opacity:.55;cursor:default;transform:none!important}
.btn:active{transform:scale(.97)}
.btn.ghost{background:transparent;border:1px solid var(--linha2);color:var(--dourado);font-weight:700}
.btn.ghost:hover{background:rgba(244,242,236,.05)}
.btn.sm{padding:7px 11px;font-size:12.5px}
.btn.danger{background:transparent;border:1px solid rgba(255,107,94,.4);color:var(--erro);box-shadow:none;font-weight:700}
.btn.danger:hover{background:rgba(255,107,94,.1);border-color:var(--erro)}
/* ---------- layout sidebar ---------- */
.app{display:flex;min-height:100vh}
aside{width:216px;background:var(--bg);border-right:1px solid var(--linha);padding:14px 12px 0;display:flex;flex-direction:column;gap:1px;position:sticky;top:0;height:100vh;overflow-y:auto;overflow-x:hidden;scrollbar-width:none}
aside::-webkit-scrollbar{display:none}
aside .perfilbt{padding-right:6px}
aside .perfilbt>span:nth-child(2){min-width:0;flex:1 1 auto;overflow:hidden}
aside .perfilbt>span:nth-child(2) b,aside .perfilbt .cargo{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
aside .marca{min-height:48px}
aside button.mi{line-height:16px;height:30px}
.mrecolhe{min-height:34px;flex-shrink:0}
aside .marca{display:flex;align-items:center;gap:9px;padding:2px 8px 10px;flex-shrink:0}
aside .marca img{width:28px;height:28px;border-radius:8px;border:1px solid rgba(232,184,75,.35)}
aside .marca b{font-size:13.5px;font-weight:700;letter-spacing:1.6px;font-family:var(--display)}
aside .marca b i{color:var(--dourado);font-style:normal}
aside .marca span{display:block;font-size:8px;letter-spacing:3px;color:var(--dourado);text-transform:uppercase;margin-top:1px}
aside button.mi{position:relative;display:flex;align-items:center;gap:11px;background:none;border:none;color:var(--muted);font-weight:600;font-size:13.5px;padding:7px 12px;border-radius:var(--r1);cursor:pointer;text-align:left;width:100%;flex-shrink:0;transition:background .15s ease,color .15s ease}
aside button.mi.on{color:var(--texto);background:rgba(232,184,75,.09)}
aside button.mi.on svg{color:var(--dourado)}
aside button.mi.on::before{content:'';position:absolute;left:-12px;top:7px;bottom:7px;width:3px;border-radius:0 3px 3px 0;background:var(--dourado)}
aside button.mi:hover{background:rgba(244,242,236,.05);color:var(--t2)}
aside .rodape{margin-top:auto;padding:10px 6px 10px;font-size:11px;color:var(--muted);border-top:1px solid var(--linha);position:sticky;bottom:0;background:var(--bg);flex-shrink:0;z-index:2}
@media(max-height:760px){aside button.mi{padding-top:5px;padding-bottom:5px;height:26px!important}aside .marca{padding-bottom:6px;min-height:44px!important}.mgrp{padding-top:6px!important}}
aside .rodape b{color:var(--texto);display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}
aside .sair{color:var(--erro);background:none;border:none;font-size:12px;cursor:pointer;padding:4px 0;font-weight:700}
.conteudo{flex:1;padding:26px 28px 70px;max-width:1180px;min-width:0;margin:0 auto}
/* mobile: navegação vira barra fixa no rodapé, estilo app */
@media(max-width:760px){
  .app{flex-direction:column}
  aside{width:100%;height:auto;position:fixed;left:0;right:0;bottom:0;top:auto;z-index:40;flex-direction:row;align-items:stretch;gap:0;
    padding:4px 6px calc(4px + env(safe-area-inset-bottom));border-right:none;border-top:1px solid var(--linha2);
    background:rgba(14,13,10,.96);backdrop-filter:blur(14px);overflow-x:auto;scrollbar-width:none}
  aside::-webkit-scrollbar{display:none}
  aside .marca{display:none}
  aside button.mi{flex-direction:column;gap:3px;font-size:9px;font-weight:700;padding:7px 9px;width:auto;min-width:64px;justify-content:center;align-items:center;text-align:center;flex-shrink:0;white-space:nowrap}
  aside button.mi.on::before{left:50%;transform:translateX(-50%);top:auto;bottom:0;width:22px;height:3px;border-radius:3px 3px 0 0}
  aside button.mi svg{width:19px;height:19px}
  aside .rodape{margin:0;padding:0;border:none;display:flex;align-items:center;flex-shrink:0}
  aside .rodape b,aside .rodape .cargo,aside .sair{display:none}
  aside .perfilbt{margin:0;padding:7px 9px;width:auto}
  .conteudo{padding:18px 14px 96px;width:100%;box-sizing:border-box} /* margem auto no flex em coluna encolhia pro conteúdo — gráfico largo estourava */
  body.claro aside{background:rgba(255,255,255,.95)}
}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px}
h2{font-weight:700;font-size:21px;margin:0;letter-spacing:-.3px}
.mini{font-size:11.5px;color:var(--muted)}
.chip{background:var(--sup1);border:1px solid var(--linha);padding:8px 12px;border-radius:var(--r1);font-weight:700;font-size:12.5px}
/* KPIs / cards */
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.kpi{background:var(--sup2);border:1px solid var(--linha);border-radius:var(--r3);padding:14px 15px 13px;display:flex;flex-direction:column-reverse;gap:4px;justify-content:flex-end}
.kpi .n{font-size:27px;font-weight:600;color:var(--texto);font-variant-numeric:tabular-nums;font-family:var(--display);line-height:1.1;letter-spacing:-.5px}
.kpi .l{font-size:10px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.9px}
.kpi .n.din{font-size:20px;letter-spacing:-.2px}
.g2{display:grid;grid-template-columns:1.4fr 1fr;gap:12px;margin-top:12px}
.g2>*{min-width:0}
@media(max-width:900px){.g2{grid-template-columns:1fr}}
.card{background:var(--sup2);border:1px solid var(--linha);border-radius:var(--r3);padding:16px 18px}
.card h3{margin:0 0 12px;font-size:13px;font-weight:600;letter-spacing:.1px}
.card h3 small{color:var(--muted);font-weight:500}
.chart{display:flex;align-items:flex-end;gap:5px;height:120px;padding-top:16px}
.bar{flex:1;background:linear-gradient(180deg,var(--dourado),#8a6a1f);border-radius:5px 5px 2px 2px;position:relative;min-width:6px}
.bar span{position:absolute;top:-17px;left:0;right:0;text-align:center;font-size:10px;font-weight:800;color:var(--dourado)}
.bar i{position:absolute;bottom:-17px;left:0;right:0;text-align:center;font-size:9px;color:var(--muted);font-style:normal;white-space:nowrap;overflow:hidden}
.chartwrap{padding-bottom:20px}
.pop{background:rgba(232,184,75,.1);border:1px solid rgba(232,184,75,.4);border-radius:12px;padding:11px 13px;margin:12px 0;font-size:13px}
.pop b{color:var(--dourado)}
.meet{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--linha);font-size:13px}
.meet:last-child{border-bottom:none}
.audcard{margin-bottom:12px;border-left:3px solid var(--dourado)}
.audrow{cursor:pointer}
.audrow:hover b{color:var(--dourado)}
.audrow b{overflow-wrap:anywhere}
.chip.audq{flex-shrink:0;font-size:10.5px;white-space:nowrap}
.chip.audq.perto{border-color:rgba(255,107,94,.6);color:var(--erro);font-weight:700}
.meet .dt{background:var(--card2);border:1px solid var(--linha);border-radius:9px;padding:5px 8px;text-align:center;min-width:50px}
.meet .dt b{display:block;font-size:14px;color:var(--dourado)}
.meet .dt small{font-size:9.5px;color:var(--muted);text-transform:uppercase}
.hono{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}
.hono .h{background:var(--card2);border:1px solid var(--linha);border-radius:11px;padding:11px}
.hono .h .v{font-size:18px;font-weight:900;font-variant-numeric:tabular-nums}
.hono .h.gold .v{color:var(--dourado)}.hono .h.green .v{color:var(--ok)}
.hono .h .t{font-size:10px;color:var(--muted);font-weight:700;text-transform:uppercase}
.orig{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
.orig .o{flex:1;min-width:88px;background:var(--card2);border:1px solid var(--linha);border-radius:10px;padding:10px;text-align:center}
.orig .o b{font-size:16px;display:block;color:var(--dourado)}
.orig .o small{color:var(--muted);font-size:11px}
/* kanban */
.kb{display:flex;gap:10px;overflow-x:auto;padding-bottom:10px}
.col{min-width:216px;background:var(--sup1);border:1px solid var(--linha);border-radius:var(--r3);padding:10px;flex-shrink:0}
.kb .col{min-height:min(56vh,440px)}
/* Funil: as 8 etapas cabem na tela do computador (antes as últimas ficavam fora e não dava pra arrastar até elas) */
#vw-funil .kb{gap:8px}
#vw-funil .kb .col{flex:1 1 0;min-width:124px;padding:8px}
#vw-funil .kb .col h4{margin:2px 2px 8px;letter-spacing:.3px;line-height:1.3;min-height:28px}
#vw-funil .kb .col h4 .ct{margin-left:4px}
#vw-funil .leadc{padding:8px 9px;overflow-wrap:anywhere}
#vw-funil .leadc .m{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
@media(max-width:1000px){#vw-funil .kb .col{flex:0 0 210px}}
/* em tela grande o Funil usa a largura toda (as outras telas seguem com a coluna de leitura) */
.conteudo:has(#vw-funil:not(.hidden)){max-width:1760px}
.leadc[draggable]{-webkit-touch-callout:none}
body.arrastando{user-select:none;-webkit-user-select:none}
.colvz{border:1.5px dashed var(--linha2);border-radius:10px;padding:22px 10px;text-align:center;font-size:12.5px;color:var(--muted);margin:2px}
.colvz small{display:block;font-size:11px;opacity:.75;margin-top:3px}
.col.drag{border-color:var(--dourado)}
.col h4{margin:2px 4px 10px;font-size:10.5px;letter-spacing:.8px;text-transform:uppercase;color:var(--muted);font-family:var(--sans)}
.col h4 b{color:var(--t2);font-weight:700}
.col h4 .ct{float:right;color:var(--dourado);background:rgba(232,184,75,.12);border-radius:99px;padding:1px 7px;font-size:10px;margin-top:-2px;font-variant-numeric:tabular-nums}
.leadc{background:var(--sup2);border:1px solid var(--linha);border-radius:var(--r2);padding:10px 11px;margin-bottom:8px;cursor:grab}
.leadc:hover{border-color:var(--linha2)}
.leadc b{font-size:13px;font-weight:600}
.leadc .a{display:inline-block;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;margin:5px 4px 0 0;background:rgba(232,184,75,.14);color:var(--dourado)}
.leadc .a.urg{background:rgba(255,107,94,.15);color:var(--erro)}
.leadc .m{font-size:11px;color:var(--muted);margin-top:5px;line-height:1.45}
/* tabela */
.twrap{overflow-x:auto;border:1px solid var(--linha);border-radius:var(--r3);background:var(--sup2)}
table{width:100%;border-collapse:collapse;background:var(--sup2);min-width:680px}
th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--linha);font-size:12.5px}
td{font-variant-numeric:tabular-nums}
th{background:var(--sup1);color:var(--muted);text-transform:uppercase;font-size:10px;letter-spacing:.8px;font-weight:700}
tr:last-child td{border-bottom:none}
tbody tr{cursor:pointer}
tbody tr:hover{background:var(--sup3)}
.st{font-size:10px;font-weight:800;padding:3px 8px;border-radius:6px;white-space:nowrap;background:#2a2a2a;color:#ccc}
.st.qualificado{background:rgba(109,179,242,.14);color:var(--azul)}
.st.reuniao{background:rgba(232,184,75,.16);color:var(--dourado)}
.st.followup{background:rgba(109,179,242,.14);color:var(--azul)}
.st.proposta,.st.negociacao{background:rgba(181,140,230,.16);color:var(--roxo)}
.st.fechado{background:rgba(62,207,142,.16);color:var(--ok)}
.st.perdido{background:rgba(255,107,94,.13);color:var(--erro)}
.vazio{color:var(--muted);padding:38px;text-align:center}
/* conversas */
.convgrid{display:grid;grid-template-columns:340px 1fr;gap:0;min-height:420px;border:1px solid var(--linha);border-radius:14px;overflow:hidden;box-shadow:0 12px 34px rgba(0,0,0,.3)}
@media(max-width:800px){.convgrid{grid-template-columns:1fr}.walist{border-right:none;border-bottom:1px solid rgba(134,150,160,.16)}.walist,.wachat{height:auto;max-height:62vh;min-height:320px}}
/* celular: uma coisa de cada vez — a lista OU a conversa aberta, ocupando a tela (antes a conversa abria embaixo da lista, fora da vista) */
.wvoltar{display:none;width:40px;height:40px;margin:-3px -4px -3px -8px;align-items:center;justify-content:center;background:none;border:0;border-radius:50%;color:#aebac1;cursor:pointer;flex-shrink:0}
.wvoltar:active{background:rgba(134,150,160,.18)}
body.claro .wvoltar{color:#54656f}
@media(max-width:800px){
  .convgrid .walist,.convgrid .wachat{max-height:none;min-height:320px;height:calc(100vh - 142px);height:calc(100dvh - 142px);border-bottom:none}
  .convgrid:not(.aberta) .wachat{display:none}
  .convgrid.aberta .walist{display:none}
  .wvoltar{display:inline-flex}
}
@media(max-width:560px){.wahd .wtx{display:none}.wahd .wagrbt{padding:8px}#wtransfBt{display:none}}
.convlist{background:var(--card);border:1px solid var(--linha);border-radius:14px;overflow:auto;max-height:70vh}
.convitem{padding:11px 13px;border-bottom:1px solid var(--linha);cursor:pointer}
.convitem:hover,.convitem.on{background:#1d1d1d}
.convitem b{font-size:13px;display:block}
.convitem small{color:var(--muted);font-size:11px}
.chat{background:var(--card);border:1px solid var(--linha);border-radius:14px;padding:14px;overflow:auto;max-height:70vh;display:flex;flex-direction:column;gap:8px}
.balao{max-width:78%;padding:8px 12px;border-radius:12px;font-size:13px;white-space:pre-wrap}
.balao.lead{background:#242424;align-self:flex-start;border-bottom-left-radius:3px}
.balao.ia{background:rgba(232,184,75,.15);border:1px solid rgba(232,184,75,.25);align-self:flex-end;border-bottom-right-radius:3px}
.balao small{display:block;font-size:9.5px;color:var(--muted);margin-top:3px}
/* agenda */
.vsw{display:inline-flex;background:var(--card);border:1px solid var(--linha);border-radius:9px;overflow:hidden}
.vsw button{background:none;border:none;color:var(--muted);font-weight:800;font-size:12.5px;padding:8px 13px;cursor:pointer}
.vsw button.on{background:rgba(232,184,75,.14);color:var(--dourado)}
.wkhd{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-bottom:6px}
.wkhd div{text-align:center;font-size:10px;letter-spacing:1px;color:var(--muted);text-transform:uppercase;font-weight:800}
.mes{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.mdia{background:var(--card2);border:1px solid var(--linha);border-radius:9px;min-height:74px;padding:5px;min-width:0;overflow:hidden}
.mdia.fds{background:#101010}
.mdia.vazio2{background:transparent;border-color:transparent}
.mdia.hoje{border-color:var(--dourado);box-shadow:0 0 0 1px var(--dourado)}
.mdia .num{font-size:10.5px;font-weight:800;color:var(--muted)}
.mdia.hoje .num{color:var(--dourado)}
.evm{display:block;font-size:9px;font-weight:700;border-radius:5px;padding:2px 5px;margin-top:3px;background:rgba(232,184,75,.16);color:var(--dourado);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.evm.f{background:rgba(109,179,242,.14);color:var(--azul)}
.evm.au{background:rgba(181,140,230,.16);color:var(--roxo)}
.ev.au{border-left-color:var(--roxo)}
.sem7{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}
@media(max-width:820px){.sem7{grid-template-columns:repeat(2,1fr)}.mdia{min-height:54px}}
.dia7{background:var(--card2);border:1px solid var(--linha);border-radius:11px;padding:8px;min-height:105px}
.dia7.fds{background:#101010}
.dia7 h5{margin:0 0 7px;font-size:10px;color:var(--muted);text-transform:uppercase}
.dia7 h5 b{color:var(--texto);font-size:12.5px;display:block}
.ev{background:var(--card);border-left:3px solid var(--dourado);border-radius:7px;padding:5px 8px;font-size:11px;margin-bottom:6px;cursor:pointer}
.ev b{display:block;font-size:11px}
.ev.f{border-left-color:var(--azul)}
/* modal / drawer */
.overlay{position:fixed;inset:0;background:rgba(8,7,5,.72);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;z-index:50}
.modal{max-width:460px;width:100%;background:var(--sup3);border:1px solid var(--linha2);border-radius:var(--r4);padding:20px 22px;max-height:92vh;overflow:auto}
.modal h3{margin:0 0 4px;font-size:16.5px;font-weight:600}
.modal .fechar{float:right;background:none;border:none;font-size:20px;cursor:pointer;color:var(--muted);line-height:1;width:32px;height:32px;border-radius:8px;margin:-6px -8px 0 0}
.modal .fechar:hover{background:rgba(244,242,236,.07);color:var(--texto)}
.menscard{margin-bottom:14px}
.atcom{margin-top:6px;font-size:11.5px;line-height:1.45;color:var(--muted)}
.atcom svg{vertical-align:-2px;margin-right:3px;color:var(--dourado)}
.atcom b{color:var(--texto);font-weight:600}
.wcom{display:inline-block;padding:0 6px;border-radius:999px;background:rgba(0,168,132,.2);color:#7ee0c6;font-size:10.5px;font-weight:600;line-height:16px;vertical-align:1px}
body.claro .wcom{background:rgba(0,128,105,.14);color:#075e54}
.cmtclip{flex-shrink:0;width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;color:var(--muted)}
.cmtclip:hover{color:var(--dourado)}
.cmtarqs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}
.cmtchip{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:4px 4px 4px 9px;border:1px solid var(--linha2);border-radius:999px;font-size:12px;color:var(--texto)}
.cmtchip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px}
.cmtchip button{background:none;border:none;color:var(--muted);font-size:16px;line-height:1;cursor:pointer;width:22px;height:22px;border-radius:50%}
.cmtchip button:hover{color:var(--texto);background:rgba(244,242,236,.08)}
.dhi>div{min-width:0}
.cmtanxs{display:flex;flex-direction:column;gap:5px;margin-top:6px;align-items:flex-start;min-width:0;max-width:100%}
.cmtanx{display:inline-flex;align-items:center;gap:7px;max-width:100%;padding:6px 10px;background:none;border:1px solid var(--linha2);border-radius:8px;color:var(--texto);font:inherit;font-size:12.5px;cursor:pointer;text-align:left}
.cmtanx:hover{border-color:var(--dourado)}
.cmtanx:disabled{opacity:.6;cursor:wait}
.cmtanx svg{color:var(--dourado);flex-shrink:0}
.cmtanx span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.cmtanx small{color:var(--muted);flex-shrink:0}
.msrow{display:flex;gap:12px;align-items:center;padding:11px 0;border-top:1px solid var(--linha2);flex-wrap:wrap}
.menscard h3+.msrow{border-top:none}
.msval{font-weight:600;font-size:15px;white-space:nowrap}
.msval small{font-weight:500;font-size:11.5px;color:var(--muted);margin-left:2px}
.msbts{display:flex;gap:6px}
.msaviso{color:var(--erro);margin-top:3px}
@media(max-width:700px){.modal>.fechar{position:sticky;top:-10px;z-index:3;background:var(--sup3)}}
.duo{display:flex;gap:8px}.duo>*{flex:1}
/* ícones / novidades / login extra / status agenda */
aside button.mi svg{flex-shrink:0;opacity:.9}
.novdot{width:8px;height:8px;border-radius:50%;background:var(--erro);display:inline-block;margin-left:auto;animation:pisca 1.1s infinite}
@keyframes pisca{0%,100%{opacity:1}50%{opacity:.15}}
.tagline{font-size:12.5px;color:var(--muted);margin:2px 0 18px}
.lgfoot{margin-top:18px;font-size:11px;color:var(--muted);line-height:2}
.lgfoot .online{color:var(--ok);font-weight:800;display:inline-flex;align-items:center;gap:6px;font-size:12px}
.lgfoot .online i{width:7px;height:7px;border-radius:50%;background:var(--ok);display:inline-block;font-style:normal}
.novlist{margin:0;padding-left:18px;font-size:13px}
.novlist li{margin:5px 0}
/* status com cor própria: pendente = dourado (padrão) · realizada = verde · no-show = vermelho */
.evm.re,.ev.re{background:rgba(74,222,128,.15);color:var(--ok);opacity:1}
.ev.re{border-left-color:var(--ok)}
.evm.re::before,.ev.re::before{content:'✓ '}
.evm.nc,.ev.nc{background:rgba(255,107,94,.15);color:var(--erro);text-decoration:line-through;opacity:1}
.ev.nc{border-left-color:var(--erro)}
.dotleg{width:9px;height:9px;border-radius:3px;display:inline-block;vertical-align:middle;margin-right:4px}
.mibadge{margin-left:auto;background:rgba(232,163,61,.18);color:#e8a33d;border:1px solid rgba(232,163,61,.45);font-size:10px;font-weight:800;padding:0 6px;border-radius:9px;line-height:16px}
@media(max-width:760px){.mibadge{position:absolute;top:2px;right:6px;margin:0}}
/* página de intimações */
.ipacoes{display:flex;gap:8px;flex-wrap:wrap}
.ipabas{display:flex;gap:4px;flex-wrap:wrap;margin:0 0 12px;border-bottom:1px solid var(--linha)}
.ipabas button{background:none;border:none;border-bottom:2px solid transparent;color:var(--muted);font:inherit;font-size:13px;font-weight:700;padding:8px 12px;cursor:pointer;margin-bottom:-1px}
.ipabas button.on{color:var(--texto);border-bottom-color:var(--dourado)}
.ipn{display:inline-block;background:var(--sup1);border:1px solid var(--linha);border-radius:9px;font-size:10.5px;padding:0 6px;margin-left:3px;color:var(--t2)}
.ipn.am{background:rgba(232,163,61,.16);border-color:rgba(232,163,61,.5);color:#e8a33d}
.ipfiltros{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
.ipfiltros>input{flex:1;min-width:220px}
.ipfiltros select{max-width:190px}
.ipdt{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);margin:0}
.ipdt input{max-width:150px}
.iplote{position:sticky;top:8px;z-index:5;display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--sup3);border:1px solid var(--dourado);border-radius:var(--r3,12px);padding:9px 12px;margin-bottom:10px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.iplote b{font-size:13px;margin-right:auto}
.iphead{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:8px;border-bottom:1px solid var(--linha);font-size:12.5px}
.iphead label{display:flex;gap:7px;align-items:center;margin:0;font-size:12.5px;color:var(--t2)}
.iprow{display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--linha);align-items:flex-start}
.iprow:last-of-type{border-bottom:none}
.iprow.lida .ipcorpo{opacity:.72}
.ipdata{font-variant-numeric:tabular-nums;font-weight:700;font-size:13px;min-width:44px;line-height:1.15}
.ipdata small{display:block;font-size:10px;color:var(--muted);font-weight:500}
.ipcorpo{flex:1;min-width:0;cursor:pointer;font-size:13px}
.ipcorpo:hover b{color:var(--dourado)}
.ipteor{font-size:12px;color:var(--t2);margin-top:4px;line-height:1.5;overflow-wrap:anywhere}
.ipbts{display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;max-width:240px}
.ipbts .btn{padding:4px 10px;font-size:11.5px}
.ipnm{color:var(--muted)}
.chip.ipc{font-size:9.5px;padding:1px 7px;white-space:nowrap}
.chip.ipc.am{border-color:rgba(232,163,61,.6);color:#e8a33d}
.chip.ipc.oabtag{font-weight:600;color:var(--muted);max-width:150px;overflow:hidden;text-overflow:ellipsis;display:inline-block;vertical-align:middle}
.oabrow{display:flex;gap:8px;align-items:center;padding:10px 0;border-top:1px solid var(--linha2)}
.oabrow:first-child{border-top:0}
.oabid{flex:1;min-width:0}
.oabid .mini{margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mkst{font-size:12.5px;color:var(--t2);margin:-4px 0 12px;min-height:18px}
#vw-inpi .card+.card{margin-top:12px}
.mkdesp{font-size:13px;color:var(--texto);margin-top:2px}
.mkform{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:4px}
.mkform input{flex:1;min-width:200px}
.mkform #mk_num{flex:0 1 240px}
.mkrow{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--linha);flex-wrap:wrap}
.mkid{flex:1;min-width:180px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.mkid b{font-variant-numeric:tabular-nums;font-size:13.5px;overflow-wrap:anywhere}
.mkid span{font-size:13px;color:var(--t2);overflow-wrap:anywhere}
.mkcampos{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin:10px 0 4px}
.mkcampo span{display:block;font-size:11px;font-weight:500;color:var(--muted);letter-spacing:.02em}
.mkcampo b{display:block;font-size:13px;font-weight:600;overflow-wrap:anywhere}
@media(max-width:560px){.mkcampos{grid-template-columns:1fr}.mkform input,.mkform #mk_num{flex:1 1 100%;min-width:0}.mkform .btn{width:100%;justify-content:center}}
.iphist{margin-bottom:12px;border-color:rgba(232,184,75,.45)}
.ipbar{height:6px;border-radius:4px;background:var(--sup1);overflow:hidden;margin:8px 0 6px}
.ipbar i{display:block;height:100%;background:var(--dourado);transition:width .4s}
@media(max-width:760px){.ipacoes{width:100%}.ipacoes .btn{flex:1;justify-content:center}.iprow{flex-wrap:wrap}.ipbts{max-width:none;width:100%;justify-content:flex-start;padding-left:30px}.ipfiltros>input{min-width:100%}}
/* módulos */
.modgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.modc{display:flex;gap:12px;align-items:flex-start;background:var(--card);border:1px solid var(--linha);border-radius:var(--r3,12px);padding:14px 16px}
.modc b{font-size:14px}
.modc p{margin:4px 0 0;line-height:1.5}
.modc.breve{opacity:.7}
.modi{width:38px;height:38px;border-radius:10px;background:rgba(232,184,75,.1);color:var(--dourado);display:flex;align-items:center;justify-content:center;flex-shrink:0}
.sw{position:relative;width:40px;height:23px;flex-shrink:0;margin:0;cursor:pointer}
.sw input{opacity:0;width:0;height:0;position:absolute}
.sw i{position:absolute;inset:0;background:var(--sup1);border:1px solid var(--linha2);border-radius:20px;transition:.2s}
.sw i::after{content:'';position:absolute;width:17px;height:17px;left:2px;top:2px;border-radius:50%;background:var(--muted);transition:.2s}
.sw input:checked+i{background:rgba(232,184,75,.25);border-color:var(--dourado)}
.sw input:checked+i::after{transform:translateX(17px);background:var(--dourado)}
.sw input:disabled+i{opacity:.5}
.finabas{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.finabas::-webkit-scrollbar{display:none}.finabas button{white-space:nowrap}
.fingraf{width:100%;height:auto;display:block;margin:4px 0 8px}
#vw-financeiro .kpi.fk{padding:15px 16px 14px;background:linear-gradient(180deg,var(--sup2) 35%,color-mix(in srgb,var(--kc,var(--sup2)) 7%,var(--sup2)));border-color:color-mix(in srgb,var(--kc,var(--linha)) 14%,var(--linha))}
#vw-financeiro .kpi.fk::before{display:none}
#vw-financeiro .kpi.fk .n.din{font-size:20px;font-weight:600;letter-spacing:-.3px;white-space:nowrap}
#vw-financeiro .kpi.fk .l{font-size:10.5px;letter-spacing:.7px;display:flex;align-items:center;font-weight:600}
#vw-financeiro .kpi.fk.sp{padding-bottom:40px}
.fkspark{position:absolute;left:0;right:0;bottom:0;width:100%;height:34px;display:block;pointer-events:none}
.fkico{display:inline-flex;margin-right:6px;color:var(--dourado);opacity:.9}
.fkx .finvar{margin:0}
.kpisfin{grid-template-columns:repeat(6,minmax(0,1fr))}
.asgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}
@media(max-width:900px){.asgrid{grid-template-columns:1fr}}
.asst{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--linha)}
.asst:first-of-type{border-top:none}
.asst>i{flex:0 0 8px;height:8px;border-radius:50%;margin-top:6px;background:var(--fin-in)}
.asst.av>i{background:var(--dourado)}
.asst b{display:block;font-size:13.5px;font-weight:600}
.asst span{display:block;font-size:12px;color:var(--muted);line-height:1.45;margin-top:1px}
.asvig{margin:2px 0 8px 18px;font-size:11.5px;color:var(--muted);line-height:1.45;overflow-wrap:anywhere}
.aslinha{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--linha)}
.aslinha b{display:block;font-size:13px;font-weight:600}
.aslinha small{display:block;font-size:11.5px;color:var(--muted);line-height:1.45;margin-top:2px}
.asbts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.asalerta{display:flex;gap:9px;align-items:flex-start;background:color-mix(in srgb,var(--dourado) 9%,var(--sup2));border:1px solid color-mix(in srgb,var(--dourado) 30%,var(--linha));border-radius:var(--r2,10px);padding:10px 12px;font-size:12.5px;line-height:1.45;margin-bottom:12px}
.asalerta svg{flex-shrink:0;color:var(--dourado);margin-top:1px}
.asopc{display:flex;gap:18px;flex-wrap:wrap;align-items:center;margin-bottom:10px;font-size:13px}
.asopc select{width:auto;display:inline-block;margin:0 0 0 6px;padding:6px 8px}
.asopc>label{margin:0;font-size:13px;color:var(--texto);text-transform:none;letter-spacing:0;font-weight:500}
.asck{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--texto);text-transform:none;letter-spacing:0;font-weight:500;cursor:pointer}
.asck input{width:auto;margin:0;accent-color:var(--dourado)}
.fhsec{font-size:13px;font-weight:700;color:var(--texto);margin:16px 0 0;padding-top:13px;border-top:1px solid var(--linha)}
.fhsec.pri{border-top:0;padding-top:0;margin-top:12px}
.duo.fhd{align-items:flex-end}
.aslinha.asfm{padding:8px 0;border-top:0}
.aslinha.asfm+.aslinha.asfm{border-top:1px solid var(--linha)}
.pop.fhres{margin:10px 0 0;font-variant-numeric:tabular-nums}
.aset{display:grid;grid-template-columns:230px minmax(0,1fr);gap:12px;align-items:start;padding:10px 0;border-top:1px solid var(--linha)}
.asetc{display:flex;align-items:center;gap:9px;padding-top:6px}
.asetc b{font-size:13px;font-weight:600}
.asetc input[type=number]{width:58px;margin:0;padding:6px 8px;text-align:center}
.aset textarea{margin:0;font-size:12.5px;line-height:1.45;min-height:84px;resize:vertical}
@media(max-width:700px){.aset{grid-template-columns:1fr;gap:6px}}
.asprev{margin-top:14px;border-top:1px solid var(--linha);padding-top:12px;font-size:13px}
.asprl{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:7px 0;border-top:1px solid var(--linha);font-size:12.5px;margin-top:6px}
.aspt{white-space:pre-wrap;font:inherit;font-size:12.5px;background:var(--sup1);border:1px solid var(--linha);border-radius:8px;padding:10px 12px;margin:0 0 4px;line-height:1.5}
.aschip{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted);border:1px solid var(--linha);border-radius:5px;padding:1px 5px;vertical-align:1px;white-space:nowrap}
.aschip.av{color:var(--dourado);border-color:color-mix(in srgb,var(--dourado) 35%,var(--linha))}
.asqr{display:flex;justify-content:center;padding:14px;background:#fff;border-radius:10px;margin:10px 0}
.asqr img{width:230px;height:230px;image-rendering:pixelated}
.wcob{font-weight:700;color:#e8b84b}
body.claro .wcob{color:#8f6a15}
.wcanal{flex-basis:100%;display:flex;align-items:center;gap:6px;font-size:11.5px;color:#aebac1;min-width:0;flex-wrap:wrap}
.wcanal button{background:none;border:1px solid rgba(134,150,160,.35);color:inherit;border-radius:999px;padding:3px 10px;font:inherit;cursor:pointer}
.wcanal button.on{background:rgba(232,184,75,.16);border-color:#e8b84b;color:#e8b84b;font-weight:600}
body.claro .wcanal{color:#54656f}
body.claro .wcanal button.on{color:#8f6a15;border-color:#b98a1c;background:rgba(185,138,28,.12)}
@media(max-width:1280px){.kpisfin{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:640px){.kpisfin{grid-template-columns:repeat(2,minmax(0,1fr))}}
.fintot{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid var(--linha);font-size:12.5px;color:var(--muted)}.fintot b{color:var(--texto);font-size:14px;font-variant-numeric:tabular-nums}
.cth{margin:0;display:flex;align-items:center;gap:9px}.cth svg{color:var(--dourado);flex-shrink:0}
.finh2{display:flex;align-items:center;gap:10px}.finh2 span{display:inline-flex;color:var(--dourado)}
#vw-financeiro .fincat i{height:5px;border-radius:3px}#vw-financeiro .fincat u{border-radius:3px}
#vw-financeiro table td{font-variant-numeric:tabular-nums}
.bico.fx{color:var(--t4)}.bico.fx:hover{color:var(--fin-out)}
.fdot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;vertical-align:1px;flex-shrink:0}
.finvar{display:block;font-size:10.5px;font-weight:700;margin-top:2px}.finvar.up{color:var(--fin-in)}.finvar.dn{color:var(--fin-out)}
.fincat{margin-bottom:10px;font-size:12.5px}.fincat div{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px}.fincat span{color:var(--t2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fincat i{display:block;height:6px;border-radius:4px;background:var(--sup1);overflow:hidden}.fincat u{display:block;height:100%;background:var(--dourado);border-radius:4px}
.finbarra{height:6px;border-radius:3px;background:var(--sup1);overflow:hidden}.finbarra i{display:block;height:100%;border-radius:3px}.finbarra i.pos{background:var(--dourado)}.finbarra i.neg{background:var(--fin-out)}
.finmes{display:flex;align-items:center;gap:8px}.finmes b{min-width:64px;text-align:center;text-transform:capitalize}
#finConteudo .g2>*{min-width:0}
@media(max-width:900px){#finConteudo .g2{grid-template-columns:1fr!important}}
.mgrp{font-size:9.5px;letter-spacing:1.8px;text-transform:uppercase;color:var(--t4,var(--muted));font-weight:800;padding:9px 10px 2px;opacity:.8;flex-shrink:0}
.mmais{display:none!important}
.mrecolhe{display:flex;align-items:center;gap:10px;background:none;border:none;color:var(--muted);font:inherit;font-size:12px;padding:8px 10px;margin-top:6px;border-radius:9px;cursor:pointer;text-align:left}
.mrecolhe:hover{background:rgba(244,242,236,.05);color:var(--t2)}
.pfhint{display:block;font-size:10px;color:var(--muted);margin-top:2px}
.perfilbt .pfgear{margin-left:-4px;color:var(--muted);flex-shrink:0}
.perfilbt:hover .pfgear{color:var(--dourado)}
/* barra recolhida (só computador) */
@media(min-width:761px){
  body.sbmini aside{width:64px;padding-left:8px;padding-right:8px}
  body.sbmini aside .mtx,body.sbmini aside .marca div,body.sbmini .pfhint,body.sbmini .pfgear,body.sbmini aside .rodape b,body.sbmini aside .cargo,body.sbmini aside .sair{display:none}
  body.sbmini aside button.mi{justify-content:center;padding-left:0;padding-right:0}
  body.sbmini aside .mgrp{color:transparent;overflow:hidden;white-space:nowrap;position:relative;padding-left:0;padding-right:0}
  body.sbmini aside .mgrp::after{content:'';position:absolute;left:14px;right:14px;top:60%;height:1px;background:var(--linha)}
  body.sbmini aside .mibadge{position:absolute;top:2px;right:2px;margin:0;font-size:9px;padding:0 4px}
  body.sbmini aside .novdot{position:absolute;top:8px;right:10px;margin:0}
  body.sbmini aside .mrecolhe{justify-content:center}
  body.sbmini aside .mrecolhe svg{transform:scaleX(-1)}
  body.sbmini aside .marca{justify-content:center;padding-left:0;padding-right:0}
}
@media(max-width:760px){
  .mgrp,.mrecolhe,aside .mx{display:none!important}
  .mmais{display:flex!important}
  aside button.mi{flex:1 1 0;min-width:0;padding:7px 2px}
  aside .mtx{max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:8.5px;letter-spacing:-.1px}
  aside .mtx[data-c]{font-size:0}aside .mtx[data-c]::after{content:attr(data-c);font-size:8.5px}
  .pfhint,.pfgear{display:none}
}
.maisgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.maisgrid button{display:flex;flex-direction:column;align-items:center;gap:6px;background:var(--sup2);border:1px solid var(--linha);border-radius:12px;padding:14px 6px;color:var(--texto);font:inherit;font-size:12px;font-weight:700;cursor:pointer;position:relative}
.maisgrid button svg{width:20px;height:20px;color:var(--dourado)}
.maisgrid .mibadge{position:absolute;top:6px;right:6px;margin:0}
.eqvagas{margin-bottom:14px}.eqvagas b{font-size:22px;font-family:var(--display);display:block;margin:2px 0 6px}
.eqp{display:flex;gap:10px;align-items:center}.eqp b{display:block;font-size:13px}.eqp small{color:var(--muted);font-size:11.5px}
.eqava{width:34px;height:34px;border-radius:50%;background:rgba(232,184,75,.14);color:var(--dourado);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0}
.eqtab td{vertical-align:middle}
.bico{background:none;border:1px solid transparent;color:var(--muted);border-radius:8px;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.bico:hover{color:var(--texto);border-color:var(--linha2);background:rgba(244,242,236,.04)}
.popmenu{position:absolute;z-index:80;background:var(--sup3);border:1px solid var(--linha2);border-radius:12px;padding:6px;min-width:190px;box-shadow:0 14px 34px rgba(0,0,0,.4)}
.popmenu button{display:flex;align-items:center;gap:8px;width:100%;background:none;border:none;color:var(--texto);font:inherit;font-size:13px;padding:9px 10px;border-radius:8px;cursor:pointer;text-align:left}
.popmenu button:hover{background:rgba(244,242,236,.06)}.popmenu .perigo{color:var(--erro)}
/* painel lateral */
.drawerov{position:fixed;inset:0;background:rgba(8,7,5,.55);z-index:60;opacity:0;transition:opacity .18s}
.drawerov.on{opacity:1}
.drawer{position:absolute;top:0;right:0;bottom:0;width:min(460px,100vw);background:var(--sup3);border-left:1px solid var(--linha2);display:flex;flex-direction:column;transform:translateX(30px);transition:transform .2s}
.drawerov.on .drawer{transform:none}
.drhead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:18px 20px;border-bottom:1px solid var(--linha)}
.drhead h3{margin:0 0 3px;font-size:16.5px}.drhead .fechar{background:none;border:none;color:var(--muted);font-size:22px;cursor:pointer}
.drbody{flex:1;overflow:auto;padding:6px 20px 16px}
.drfoot{display:flex;justify-content:flex-end;gap:8px;padding:14px 20px;border-top:1px solid var(--linha)}
body.claro .drawer,body.claro .popmenu{background:#fff}
/* financeiro só consulta: some com os botões de lançar/editar */
body.finro #vw-financeiro > .row .btn,body.finro #finConteudo td .btn,body.finro #finConteudo td .bico{display:none!important}
.kpis7{grid-template-columns:repeat(auto-fit,minmax(124px,1fr))}
.kpi .kvar{min-height:14px;line-height:14px}.kpi .kvar .finvar{margin:0;font-size:10.5px}
.kpi .l{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eqdots{display:inline-flex;gap:4px}.eqdots i{width:9px;height:9px;border-radius:50%;display:inline-block;border:1.5px solid var(--linha2)}
.eqdots i.edita{background:var(--dourado);border-color:var(--dourado)}.eqdots i.ve{border-color:var(--dourado)}.eqdots i.nao{opacity:.45}
.eqacc{border:1px solid var(--linha);border-radius:12px;padding:4px 10px;margin-top:6px}
.eqrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--linha);font-size:13px}
.eqrow:last-child{border-bottom:none}
.eqseg{display:inline-flex;background:var(--sup1);border:1px solid var(--linha);border-radius:9px;padding:2px;flex-shrink:0}
.eqseg button{background:none;border:none;color:var(--muted);font:inherit;font-size:11.5px;font-weight:700;padding:5px 9px;border-radius:7px;cursor:pointer;white-space:nowrap}
.eqseg button.on{color:#1a1408;background:var(--dourado)}.eqseg button.on.nao{background:var(--sup3);color:var(--erro)}.eqseg button.on.ve{background:rgba(232,184,75,.25);color:var(--dourado)}
.eqseg button:disabled{cursor:default;opacity:.7}
@media(max-width:520px){.eqrow{flex-direction:column;align-items:flex-start}}
.bugbt{right:146px}
[data-tip]:hover::after,[data-tip]:focus-visible::after{content:attr(data-tip);position:absolute;top:calc(100% + 8px);right:0;white-space:nowrap;background:var(--sup3);border:1px solid var(--linha2);color:var(--texto);font:600 11.5px var(--sans);letter-spacing:0;padding:5px 9px;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.45);pointer-events:none;z-index:60}
@media(hover:none){[data-tip]::after{display:none!important}}
body:has(.drawerov) #toasts{right:auto;left:20px;align-items:flex-start} /* não tampa os botões do painel lateral */
.rpprint{display:block;max-width:100%;max-height:220px;border-radius:10px;border:1px solid var(--linha2);margin:6px 0}
.rpitem{display:flex;align-items:center;gap:8px;font-size:12.5px;padding:6px 0}
.rpitem .bico{margin-left:auto}
.cmt{position:relative}.cmt .cmtx{position:absolute;top:2px;right:0;width:26px;height:26px;opacity:.0;transition:opacity .15s}.cmt:hover .cmtx{opacity:1}
@media(hover:none){.cmt .cmtx{opacity:.7}}
/* agenda no celular: mês cabe na tela; cada compromisso vira um tracinho colorido (toque no dia abre a lista) */
.mdia .evm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:760px){.mes,.wkhd{gap:3px}.mdia{padding:3px;border-radius:7px}.mdia .evm{font-size:0!important;height:5px;padding:0!important;margin:2px 0!important;border-radius:3px;min-height:0}.wkhd div,.wkhd span{font-size:9px}}
/* demandas */
.prz{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:800;padding:2px 7px;border-radius:6px;margin-top:6px;background:#242424;color:var(--muted)}
.prz.hj{background:rgba(232,184,75,.16);color:var(--dourado)}
.prz.atr{background:rgba(255,107,94,.16);color:var(--erro)}
.leadc.atrasada{border-color:rgba(255,107,94,.55)}
.leadc.feita{opacity:.55}
.resp{display:inline-block;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;margin:5px 4px 0 0;background:rgba(109,179,242,.14);color:var(--azul)}
/* financeiro */
.stp{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--t2);white-space:nowrap}
.stp::before{content:'';width:7px;height:7px;border-radius:50%;background:var(--t4);flex-shrink:0}
.stp.pago::before{background:var(--fin-in)}
.stp.pendente::before{background:var(--dourado)}
.stp.atrasado::before{background:var(--fin-out)}.stp.atrasado{color:var(--texto)}
/* notificações push (perfil) */
.pushl{display:flex;gap:9px;align-items:flex-start;margin:9px 0;cursor:pointer;font-weight:400;font-size:12.5px}
.pushl input{width:auto;margin-top:3px;accent-color:var(--dourado)}
.pushl span{display:block;line-height:1.3}
.pushl small{display:block;color:var(--muted);font-size:11px;font-weight:400}
/* ===== acabamento: uma única estratégia de profundidade (superfície + hairline) ===== */
.btn{background:linear-gradient(180deg,#f2c65f,#d9a838);box-shadow:0 1px 6px rgba(232,184,75,.18);transition:transform .13s cubic-bezier(.23,1,.32,1),box-shadow .15s ease,background .15s ease}
.btn:hover{background:linear-gradient(180deg,#f6cd6e,#e0b044);box-shadow:0 3px 12px rgba(232,184,75,.26)}
.btn.ghost,.btn.danger{background:transparent;box-shadow:none}
.btn.ghost:hover{background:rgba(244,242,236,.05)}
.kpi{position:relative;overflow:hidden}
.kpi.clik{cursor:pointer;transition:transform .15s cubic-bezier(.23,1,.32,1),border-color .15s ease}
.kpi.clik:hover{border-color:var(--linha2);transform:translateY(-1px)}
.kpi::before{content:'';position:absolute;top:0;left:0;width:100%;height:2px;background:linear-gradient(90deg,transparent,rgba(232,184,75,.55),transparent)}
.leadc{transition:transform .16s cubic-bezier(.23,1,.32,1),border-color .16s ease}
.leadc:hover{transform:translateY(-1px)}
.leadc:active{cursor:grabbing}
.col.drag{box-shadow:0 0 0 1px var(--dourado)}
/* toasts — feedback sem travar a tela */
#toasts{position:fixed;bottom:20px;right:20px;z-index:90;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none;width:min(92vw,400px)}
.toast{background:var(--sup3);border:1px solid var(--linha2);color:var(--texto);border-radius:var(--r2);padding:11px 16px;font-size:13px;font-weight:600;
  box-shadow:0 12px 32px rgba(0,0,0,.5);display:flex;gap:9px;align-items:center;max-width:100%;
  animation:ttIn .22s cubic-bezier(.23,1,.32,1)}
.toast.ok{border-color:rgba(62,207,142,.4)}
.toast.ok .tic{color:var(--ok)}
.toast.erro{border-color:rgba(255,107,94,.45)}
.toast.erro .tic{color:var(--erro)}
.toast .tic{font-weight:900;flex-shrink:0}
.toast.some{animation:ttOut .25s ease forwards}
@keyframes ttIn{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
@keyframes ttOut{to{opacity:0;transform:translateY(8px)}}
@media(max-width:760px){#toasts{bottom:92px;right:50%;transform:translateX(50%);align-items:center}}
/* tour guiado (novidades por versão) */
.tourov{position:fixed;inset:0;background:rgba(8,7,5,.55);z-index:80;animation:ovIn .2s ease}
.tourring{position:fixed;z-index:81;border:2px solid var(--dourado);border-radius:12px;pointer-events:none;
  box-shadow:0 0 0 4px rgba(232,184,75,.18),0 0 28px rgba(232,184,75,.25);transition:all .28s cubic-bezier(.23,1,.32,1)}
.tourcard{position:fixed;z-index:82;background:var(--sup3);border:1px solid var(--linha2);border-radius:var(--r3);
  padding:16px 18px;width:min(92vw,330px);box-shadow:0 20px 50px rgba(0,0,0,.55);animation:mdIn .22s cubic-bezier(.23,1,.32,1)}
.tourcard b{display:block;font-size:14.5px;font-family:var(--display);margin-bottom:5px}
.tourcard p{margin:0 0 13px;font-size:12.5px;color:var(--t2);line-height:1.5}
.tourcard .trfoot{display:flex;align-items:center;gap:8px}
.tourcard .trdots{display:flex;gap:4px;margin-right:auto}
.tourcard .trdots i{width:6px;height:6px;border-radius:50%;background:var(--linha2)}
.tourcard .trdots i.on{background:var(--dourado)}
body.claro .tourcard{box-shadow:0 20px 50px rgba(50,38,12,.3)}
/* resumo do dia (o painel que te recebe) */
.diares{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px}
.dia-i{display:flex;gap:11px;align-items:center;background:var(--sup2);border:1px solid var(--linha);border-radius:var(--r3);padding:12px 14px;cursor:pointer;transition:border-color .15s ease,transform .15s cubic-bezier(.23,1,.32,1)}
.dia-i:hover{border-color:var(--linha2);transform:translateY(-1px)}
.dia-i .ic{font-size:19px;flex-shrink:0}
.dia-i b{font-size:13.5px;display:block;line-height:1.3}
.dia-i small{color:var(--muted);font-size:11px;display:block;margin-top:1px;line-height:1.35}
.dia-i.alerta{border-color:rgba(255,107,94,.4)}
.dia-i.alerta b{color:var(--erro)}
.dia-ok{display:flex;gap:9px;align-items:center;color:var(--ok);font-weight:700;font-size:12.5px;background:rgba(62,207,142,.07);border:1px solid rgba(62,207,142,.28);border-radius:var(--r2);padding:10px 14px;margin-bottom:12px}
.ulinks{display:flex;gap:7px;flex-wrap:wrap;margin:0 0 16px;align-items:center}
.ulinks .ult{font-size:9.5px;letter-spacing:1.6px;text-transform:uppercase;color:var(--t4);font-weight:800;margin-right:3px}
.ulinks .ul{font-size:11.5px;font-weight:700;color:var(--t2);background:var(--sup1);border:1px solid var(--linha);border-radius:999px;padding:5px 12px;text-decoration:none;transition:color .12s ease,border-color .12s ease}
.ulinks .ul:hover{color:var(--dourado);border-color:rgba(232,184,75,.5)}
body.claro .dia-ok{background:rgba(30,158,99,.08)}
/* gravação de áudio */
.wagbt.rec{background:var(--erro);color:#fff;animation:recPulsa 1.2s ease infinite;width:auto;min-width:34px;padding:0 10px;border-radius:999px;font-size:11.5px;font-weight:800;font-variant-numeric:tabular-nums}
@keyframes recPulsa{0%,100%{box-shadow:0 0 0 0 rgba(255,107,94,.45)}50%{box-shadow:0 0 0 7px rgba(255,107,94,0)}}
/* refinos v2 por view */
.chart{border-bottom:1px solid var(--linha)}
.bar{border-radius:4px 4px 0 0;background:linear-gradient(180deg,var(--dourado),rgba(232,184,75,.35))}
.hono .h{background:var(--sup1)}
.hono .h .v{font-family:var(--display);font-weight:600;letter-spacing:-.3px}
.meet .dt b{font-family:var(--display)}
.vsw{background:var(--sup1);border:1px solid var(--linha);border-radius:var(--r1)}
.vsw button{font-weight:700}
.vsw button.on{background:rgba(232,184,75,.13);color:var(--dourado)}
.novlist li::marker{color:var(--dourado)}
.pop{background:rgba(232,184,75,.08);border:1px solid rgba(232,184,75,.3)}
.st{letter-spacing:.3px}
.wbadge,.whora,.kpi .n,.col h4 .ct{font-variant-numeric:tabular-nums}
.ava{width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,var(--dourado),#8a6a1f);color:#171717;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:14px;flex-shrink:0}
.rodape2{display:flex;gap:9px;align-items:center;margin-bottom:4px}
.overlay{animation:ovIn .16s ease}
.modal{animation:mdIn .2s cubic-bezier(.23,1,.32,1);box-shadow:0 24px 60px rgba(0,0,0,.55)}
@keyframes ovIn{from{opacity:0}to{opacity:1}}
@keyframes mdIn{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
.conteudo>div{animation:vwIn .22s cubic-bezier(.23,1,.32,1)}
@keyframes vwIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
.bar{transition:filter .15s ease}
.bar:hover{filter:brightness(1.25)}
tbody tr{transition:background .12s ease}
.convitem{transition:background .12s ease}
.vazio{display:flex;flex-direction:column;align-items:center;gap:7px;padding:44px 20px}
.vazio svg{opacity:.45;color:var(--dourado)}
.vazio b{color:var(--texto);font-size:14px}
.skl{border-radius:12px;background:linear-gradient(90deg,#1a1815 25%,#242017 37%,#1a1815 63%);background-size:400% 100%;animation:sklA 1.2s ease infinite}
/* perfil na sidebar (v1.4) */
.perfilbt{display:flex;gap:10px;align-items:center;background:none;border:none;color:inherit;font:inherit;padding:6px;margin:-6px -6px 2px;cursor:pointer;text-align:left;border-radius:10px;width:calc(100% + 12px)}
.perfilbt:hover{background:#151515}
.avaW{position:relative;flex-shrink:0}
.ava{width:38px;height:38px;font-size:16px;background-size:cover;background-position:center}
.dotON{position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;background:var(--ok);border:2.5px solid var(--preto)}
.cargo{display:block;font-size:8.5px;letter-spacing:2px;text-transform:uppercase;color:var(--muted);font-weight:800;margin-top:2px}
#pf_prev{width:84px;height:84px;font-size:34px;margin:10px auto}
/* comentários (v1.4) */
.cmt{border-top:1px solid var(--linha);padding:9px 0;font-size:13px}
.cmt:first-child{border-top:none}
.cmt b{color:var(--dourado);font-size:12px}
.cmt small{color:var(--muted);font-size:10.5px;margin-left:7px}
.cmt p{margin:3px 0 0;white-space:pre-wrap}
.cmtform{display:flex;gap:8px;margin-top:8px}
.cmtform input{flex:1}
.recb{display:inline-block;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;margin:5px 4px 0 0;background:rgba(181,140,230,.16);color:var(--roxo)}
.leadc.pri-urgente{border-left:3px solid var(--erro)}
.leadc.pri-alta{border-left:3px solid #e8a33d}
.leadc.pri-baixa{border-left:3px solid rgba(150,160,180,.35)}
.prib{display:inline-block;font-size:9.5px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;padding:2px 7px;border-radius:999px;margin:5px 4px 0 0}
.prib.u{background:rgba(255,107,94,.14);color:var(--erro);border:1px solid rgba(255,107,94,.35)}
.prib.cf{background:rgba(232,184,75,.16);color:var(--dourado);border:1px solid rgba(232,184,75,.45)}
.prib.ag{background:var(--sup2);color:var(--muted);border:1px solid var(--linha)}
.lockb{display:inline-flex;align-items:center;justify-content:center;width:18px;height:17px;border-radius:6px;margin:5px 4px 0 0;background:var(--sup2);color:var(--muted);vertical-align:bottom}
.deb{display:inline-block;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;margin:5px 4px 0 0;background:var(--sup2);color:var(--muted)}
.pqwrap{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
.pq{background:var(--sup1);border:1px solid var(--linha);color:var(--texto);font:inherit;font-size:12.5px;font-weight:600;padding:6px 11px;border-radius:999px;cursor:pointer}
.pq.off{opacity:.45;border-style:dashed}
.pq.on{background:rgba(232,184,75,.16);border-color:rgba(232,184,75,.6);color:var(--dourado)}
.lqwrap{position:relative}
.lqres{display:flex;flex-direction:column;gap:2px;margin-top:4px;max-height:220px;overflow:auto}
.lqres:empty{display:none}
.lqres button{text-align:left;background:var(--sup1);border:1px solid var(--linha);color:var(--texto);font:inherit;font-size:13px;padding:7px 10px;border-radius:8px;cursor:pointer}
.lqres button:hover{border-color:rgba(232,184,75,.5)}
.lqres small{display:block;color:var(--muted);font-size:11px;margin-top:1px}
.lqvz{font-size:12px;color:var(--muted);padding:4px 2px}
.dhtit{font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin:16px 0 6px}
.dhres{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;padding:7px 10px;border-radius:8px;margin-bottom:8px}
.dhres.atr{background:rgba(255,107,94,.1);color:var(--erro);border:1px solid rgba(255,107,94,.3)}
.dhres.ok{background:rgba(62,207,142,.08);color:var(--ok);border:1px solid rgba(62,207,142,.3)}
.dhl{border-left:2px solid var(--linha);margin-left:5px;padding-left:0}
.dhi{position:relative;display:flex;gap:10px;padding:5px 0 7px 14px;font-size:12.5px;color:var(--texto);line-height:1.45}
.dhi>i{position:absolute;left:-6px;top:10px;width:10px;height:10px;border-radius:50%;background:var(--sup3);border:2px solid var(--bg)}
.dhi.c>i{background:var(--azul)}.dhi.ok>i{background:var(--ok)}.dhi.v>i{background:var(--erro)}.dhi.dv>i{background:#e8a33d}
.dhi.v{color:var(--erro);font-weight:700}
.dhi small{color:var(--muted);font-size:11px;white-space:nowrap}
.dhi p{margin:3px 0 0;padding:7px 10px;background:var(--sup1);border:1px solid var(--linha);border-radius:4px 10px 10px 10px;white-space:pre-wrap;word-break:break-word}
.dhi.c{padding-right:26px}.dhi .cmtx{position:absolute;right:0;top:4px}
.dmfoot{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.dmfoot .btn{flex:1 1 auto;white-space:nowrap}
.pqro{font-size:13px;color:var(--t2);background:var(--sup1);border:1px solid var(--linha);border-radius:9px;padding:9px 11px}
.rpcorte{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.3);cursor:crosshair;touch-action:none;user-select:none;-webkit-user-select:none}
.rpcorte.arr{background:transparent}
.rpcsel{position:fixed;border:2px solid var(--dourado);border-radius:3px;box-shadow:0 0 0 9999px rgba(0,0,0,.38);pointer-events:none}
.rpcbar{position:fixed;top:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;background:var(--sup3);border:1px solid var(--linha2);border-radius:12px;padding:8px 12px;font-size:13px;color:var(--texto);cursor:default;box-shadow:0 8px 30px rgba(0,0,0,.5);max-width:calc(100vw - 24px);z-index:1}
.rpcorte.arr .rpcbar{opacity:.25}
.pnlsec{font-size:10.5px;letter-spacing:1.8px;text-transform:uppercase;color:var(--muted);font-weight:800;margin:16px 2px 8px}
.pnlsec small{font-weight:600;letter-spacing:.3px;text-transform:none;opacity:.8}
.kpisop{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}
.kpi .n.neg{color:var(--erro)}.kpi .n.at{color:var(--dourado)}
.casoint{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--sup2);border:1px solid rgba(232,163,61,.4);border-radius:12px;padding:10px 14px;margin-bottom:14px;font-size:13px;cursor:pointer}
.casoint b{color:#e8a33d}
.grrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--linha);border-radius:9px;margin-bottom:6px}
.grrow small{display:block;color:var(--muted);font-size:11.5px}
.prib.a2{background:rgba(232,163,61,.12);color:#e8a33d;border:1px solid rgba(232,163,61,.35)}
.ckchip{display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;border:1px solid var(--linha);color:var(--muted);margin:5px 4px 0 0}
.ckchip.full{color:var(--ok);border-color:rgba(62,207,142,.4)}
.ckrow{display:flex;gap:6px;align-items:center;border-bottom:1px dashed var(--linha);padding:3px 0}
/* ===== conversas estilo WhatsApp (v1.5) ===== */
.wachat{display:flex;flex-direction:column;border:none;border-radius:0;overflow:hidden;height:calc(100vh - 210px);min-height:460px;background:#0b141a}
.wahd{display:flex;align-items:center;gap:10px;padding:9px 14px;background:#1f2c34;flex-shrink:0}
.wava{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#6a7175,#4a5155);color:#fff;font-weight:800;font-size:15px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.wahd b{font-size:13.5px;color:#e9edef;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.2;overflow-wrap:anywhere}
.wahd small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wahd small{color:#8696a0;font-size:11px}
.wabody{flex:1;overflow:auto;padding:16px 14px;display:flex;flex-direction:column;gap:4px;background-color:#0b141a;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260' viewBox='0 0 260 260'><g fill='none' stroke='%23e9edef' stroke-opacity='.05' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><path d='M34 40c-5-7-15-5-15 3 0 7 8 12 15 17 7-5 15-10 15-17 0-8-10-10-15-3z'/><path d='M198 24l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z'/><path d='M118 58V36l14-4v22'/><circle cx='113' cy='58' r='5'/><circle cx='127' cy='54' r='5'/><path d='M30 142q22-24 44 0-22 24-44 0z'/><path d='M34 142h36'/><path d='M160 150h34v16q0 10-17 10t-17-10z'/><path d='M194 153q10 0 10 7t-10 7'/><circle cx='226' cy='120' r='14'/><path d='M226 112l7 5-3 8h-8l-3-8z'/><circle cx='70' cy='210' r='5'/><circle cx='81' cy='218' r='5'/><circle cx='77' cy='231' r='5'/><circle cx='63' cy='231' r='5'/><circle cx='59' cy='218' r='5'/><path d='M150 210l-12 20h10l-8 18 20-24h-10l8-14z'/><circle cx='222' cy='210' r='12'/><path d='M222 202v8l6 4'/><circle cx='90' cy='90' r='12'/><path d='M85 87h.1M95 87h.1M84 94q6 5 12 0'/><path d='M180 176l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'/></g></svg>")}
.wam{max-width:72%;padding:7px 10px 5px;border-radius:7.5px;font-size:14px;line-height:1.38;color:#e9edef;white-space:pre-wrap;box-shadow:0 1px 1px rgba(0,0,0,.35);margin-bottom:3px}
.wam.lead{background:#202c33;align-self:flex-start;border-top-left-radius:2px}
.wam.ia{background:#005c4b;align-self:flex-end;border-top-right-radius:2px}
.wmeta{float:right;margin:8px -3px -2px 10px;font-size:10px;color:rgba(233,237,239,.55);white-space:nowrap}
.wtick{color:#8696a0;letter-spacing:-2px}
.wam .btn.ghost{color:#8fd3c7;border-color:rgba(255,255,255,.25)}
body.claro .wachat{background:#efeae2}
body.claro .wahd{background:#f0f2f5}
body.claro .wahd b{color:#111b21}
body.claro .wabody{background-color:#efeae2;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260' viewBox='0 0 260 260'><g fill='none' stroke='%23917a5e' stroke-opacity='.16' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><path d='M34 40c-5-7-15-5-15 3 0 7 8 12 15 17 7-5 15-10 15-17 0-8-10-10-15-3z'/><path d='M198 24l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z'/><path d='M118 58V36l14-4v22'/><circle cx='113' cy='58' r='5'/><circle cx='127' cy='54' r='5'/><path d='M30 142q22-24 44 0-22 24-44 0z'/><path d='M34 142h36'/><path d='M160 150h34v16q0 10-17 10t-17-10z'/><path d='M194 153q10 0 10 7t-10 7'/><circle cx='226' cy='120' r='14'/><path d='M226 112l7 5-3 8h-8l-3-8z'/><circle cx='70' cy='210' r='5'/><circle cx='81' cy='218' r='5'/><circle cx='77' cy='231' r='5'/><circle cx='63' cy='231' r='5'/><circle cx='59' cy='218' r='5'/><path d='M150 210l-12 20h10l-8 18 20-24h-10l8-14z'/><circle cx='222' cy='210' r='12'/><path d='M222 202v8l6 4'/><circle cx='90' cy='90' r='12'/><path d='M85 87h.1M95 87h.1M84 94q6 5 12 0'/><path d='M180 176l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'/></g></svg>")}
body.claro .walist{border-right-color:#e0dcd4}
body.claro .wam{color:#111b21;box-shadow:0 1px 1px rgba(0,0,0,.1)}
body.claro .wam.lead{background:#ffffff}
body.claro .wam.ia{background:#d9fdd3}
body.claro .wmeta{color:rgba(17,27,33,.45)}
body.claro .wtick{color:#8a989f}
body.claro .wtick.azul{color:#34a5d8}
body.claro .wam .btn.ghost{color:#1a7f6b;border-color:rgba(0,0,0,.2)}
/* lista de conversas estilo WhatsApp Web (v1.5.1) */
.walist{background:#111b21;border:none;border-right:1px solid rgba(134,150,160,.16);border-radius:0;overflow:hidden;display:flex;flex-direction:column;height:calc(100vh - 210px);min-height:460px}
.wlhd{padding:10px 12px;background:#1f2c34;display:flex;flex-direction:column;gap:8px;flex-shrink:0}
.wbusca{display:flex;align-items:center;gap:8px;background:#202c33;border-radius:8px;padding:5px 10px}
.wbusca input{background:none;border:none;padding:2px;font-size:12.5px;color:#e9edef;width:100%}
.wbusca input:focus-visible{outline:none}
.wchips{display:flex;gap:6px;flex-wrap:wrap}
.wchip{background:#202c33;color:#8696a0;border:none;border-radius:999px;padding:4px 12px;font-size:11.5px;font-weight:600;cursor:pointer}
.wchip.on{background:rgba(0,168,132,.18);color:#00a884}
.wlitens{flex:1;overflow:auto}
.witem{display:flex;gap:12px;align-items:center;padding:10px 13px;cursor:pointer;border-bottom:1px solid rgba(134,150,160,.1)}
.witem:hover,.witem.on{background:#202c33}
.witem .wava{width:46px;height:46px;font-size:18px;background-size:cover;background-position:center}
.witem .wtx{flex:1;min-width:0}
.witem b{display:block;font-size:14px;color:#e9edef;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.witem small{display:block;font-size:12px;color:#8696a0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.witem small .wtick{font-size:11px}
.witem .whora{font-size:10.5px;color:#8696a0;flex-shrink:0}
.witem .whora.nv{color:#00a884;font-weight:800}
.wmeta2{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;align-self:flex-start;padding-top:3px}
.wbadge{background:#00a884;color:#0b141a;border-radius:999px;min-width:19px;height:19px;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;padding:0 5px}
.wpinbt{background:none;border:none;font-size:13px;cursor:pointer;padding:1px 2px;opacity:0;filter:grayscale(1) brightness(1.4);transition:opacity .12s ease}
.witem:hover .wpinbt{opacity:.65}
.wpinbt.on{opacity:1!important;filter:none}
.wpinbt:hover{opacity:1}
@media(hover:none){.wpinbt{opacity:.5}}
.wpinico{font-size:11px;filter:grayscale(1) brightness(1.5)}
.witem.fx{background:rgba(32,44,51,.55)}
body.claro .witem.fx{background:#f7f5f0}
body.claro .wpinico,body.claro .wpinbt{filter:grayscale(1) brightness(.8)}
body.claro .wpinbt.on{filter:none}
.wdia{align-self:center;background:#1f2c34;color:#8696a0;font-size:10.5px;font-weight:600;border-radius:7px;padding:4px 11px;margin:8px 0 4px;box-shadow:0 1px 1px rgba(0,0,0,.25)}
.wam{position:relative}
.wam.lead.ini{border-top-left-radius:0}
.wam.lead.ini::before{content:'';position:absolute;left:-7px;top:0;border:7px solid transparent;border-top-color:#202c33;border-right:0;border-left:0}
.wam.ia.ini{border-top-right-radius:0}
.wam.ia.ini::after{content:'';position:absolute;right:-7px;top:0;border:7px solid transparent;border-top-color:#005c4b;border-left:0;border-right:0}
.wfoot{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#1f2c34;color:#8696a0;font-size:12px;flex-shrink:0}
.wfoot input,.wfoot textarea{flex:1;background:#2a3942;border:none;border-radius:999px;padding:10px 16px;color:#e9edef;font-size:14px}
.wfoot input::placeholder,.wfoot textarea::placeholder{color:#8696a0}
.wfoot input:focus-visible,.wfoot textarea:focus-visible{outline:none}
.wfoot textarea{resize:none;max-height:110px;line-height:1.45;font-family:inherit;border-radius:18px;overflow-y:auto}
.wagbt.on{background:#00a884;color:#fff}
.asspill{display:inline-flex;align-items:center;background:var(--sup2,#1a1710);border:1px solid var(--linha);border-radius:999px;padding:7px 6px 7px 13px;font-size:13px;cursor:pointer;user-select:none}
.asspill.on{border-color:var(--dourado);color:var(--dourado);background:rgba(232,184,75,.09);font-weight:700}
.wtick.azul{color:#53bdeb}
.wam .wtick{color:rgba(233,237,239,.6)}
.wam .wtick.azul{color:#53bdeb}
body.claro .wam .wtick{color:#8a989f}
body.claro .wam .wtick.azul{color:#34a5d8}
.card h3 svg{color:var(--dourado);margin-right:3px}
.bic{color:var(--dourado)}
.dia-i .ic svg{display:block}
.btn svg{margin-right:4px}
.wam{position:relative}
.wreply{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;border:none;background:rgba(11,20,26,.55);color:#cfd8dc;font-size:12px;cursor:pointer;display:none;align-items:center;justify-content:center;z-index:2}
.wam:hover .wreply{display:flex}
@media (hover:none){.wreply{display:flex;opacity:.55}}
/* tela de toque: os botões da mensagem ficam sempre à vista, então o texto abre espaço pra eles */
@media (hover:none){.wam{padding-right:32px}.wam:has(.wmais){padding-right:58px}}
@media(max-width:560px){.wam{max-width:86%}}
.wreply.wmais{right:30px;font-size:15px;line-height:1;font-weight:700}
.wapag{display:block;font-style:italic;font-size:12px;opacity:.78;margin-bottom:4px}
.wam.apag .wcont{opacity:.62}
.wedit{font-style:italic;opacity:.8}
.wagrbt.wfechbt{background:transparent;color:#aebac1;border:1px solid rgba(134,150,160,.35);padding:7px 11px;font-weight:600}
.wagrbt.wfechbt:hover{background:rgba(134,150,160,.14);color:#e9edef}
.wagrbt.wfechbt.on{background:rgba(0,168,132,.18);border-color:#00a884;color:#e9edef}
body.claro .wagrbt.wfechbt.on{color:#075e54}
.wachat{position:relative}
.wficha{position:absolute;top:58px;right:10px;z-index:6;width:min(350px,calc(100% - 20px));max-height:calc(100% - 72px);overflow:auto;background:#1f2c34;border:1px solid rgba(134,150,160,.28);border-radius:12px;padding:12px 14px 14px;box-shadow:0 14px 34px rgba(0,0,0,.5);color:#e9edef;font-size:13px}
.wficha .wfhd{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}
.wficha .wfhd b{font-size:13.5px}
.wficha .wfx{background:none;border:none;color:#aebac1;font-size:20px;line-height:1;cursor:pointer;padding:2px 6px}
.wficha .wfmeta{font-size:11.5px;color:#8696a0;margin-bottom:6px;overflow-wrap:anywhere}
.wficha label{display:block;font-size:11px;font-weight:600;color:#8696a0;margin:10px 0 4px;letter-spacing:.02em}
.wficha .wfres{font-size:12.5px;line-height:1.5;color:#d1d7db;overflow-wrap:anywhere;white-space:pre-wrap}
.wficha select,.wficha textarea{width:100%;background:#0b141a;border:1px solid rgba(134,150,160,.3);border-radius:8px;color:#e9edef;font:inherit;font-size:13px;padding:8px 10px;box-sizing:border-box}
.wficha textarea{resize:vertical;line-height:1.5;min-height:96px}
.wficha textarea[readonly]{opacity:.8}
.wficha .wfbts{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}
.wficha .wfst{font-size:11.5px;color:#8696a0}
.wficha .wfmais{margin-top:12px;padding-top:10px;border-top:1px solid rgba(134,150,160,.2)}
.wficha .wfmais button{background:none;border:1px solid rgba(134,150,160,.35);color:#d1d7db;border-radius:8px;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer}
.wficha .wfmais button:hover{background:rgba(134,150,160,.14)}
@media(max-width:560px){.wagrbt.wfechbt span{display:none}.wagrbt.wfechbt{padding:8px}}
.wquote{border-left:4px solid #06cf9c;background:rgba(11,20,26,.28);border-radius:6px;padding:5px 9px;margin-bottom:5px;font-size:12px;cursor:default}
.wam.lead .wquote{border-left-color:#53bdeb}
.wquote b{display:block;font-size:11px;color:#06cf9c;margin-bottom:1px}
.wam.lead .wquote b{color:#53bdeb}
.wquote span{opacity:.85;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:420px}
.wfoot{flex-wrap:wrap}
@media(max-width:560px){
  /* celular: o campo de texto ocupa a linha inteira; os botões ficam embaixo (2 à esquerda, o resto à direita) */
  .wfoot .wcanal{order:-3}.wfoot .wrebar{order:-2}
  .wfoot textarea{order:-1;flex:1 1 100%}
  .wfoot #wassBt{margin-left:auto}
}
.wrebar{flex-basis:100%;display:flex;align-items:center;gap:9px;background:#1a262e;border-left:4px solid #06cf9c;border-radius:7px;padding:6px 10px;font-size:12px;color:#cfd8dc;min-width:0}
.wrebar .qtx{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wrebar b{color:#06cf9c;margin-right:6px}
body.claro .wrebar{background:#e9edef;color:#333}
.waudbt{display:inline-flex;align-items:center;gap:6px;background:rgba(11,20,26,.35);border:none;border-radius:999px;color:inherit;padding:6px 12px;font-size:12.5px;cursor:pointer;margin-top:4px}
body.claro .waudbt{background:rgba(0,0,0,.08)}
.wsend{background:#00a884;border:none;color:#fff;width:34px;height:34px;border-radius:50%;font-size:15px;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.wsend:disabled{opacity:.5;cursor:default}
.wagbt{background:#2a3942;border:none;color:#8696a0;width:34px;height:34px;border-radius:50%;font-size:15px;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.wagbt:hover{color:var(--dourado)}
.wagpend{background:#182229;border-top:1px solid rgba(134,150,160,.18);padding:6px 14px;font-size:11.5px;color:#8696a0;flex-shrink:0;display:flex;flex-direction:column;gap:3px}
.wsys{align-self:center;background:rgba(212,175,55,.13);color:#d4af37;font-size:10.5px;font-weight:600;border-radius:7px;padding:4px 11px;margin:6px 0;text-align:center;max-width:88%;box-shadow:0 1px 1px rgba(0,0,0,.2)}
.wagrbt{display:flex;align-items:center;gap:7px;background:#00a884;color:#0b141a;border:none;border-radius:8px;padding:8px 14px;font-size:13px;font-weight:700;cursor:pointer;flex-shrink:0;font-family:inherit}
.wagrbt:hover{background:#06cf9c}
body.claro .wagrbt{background:#008069;color:#fff}
body.claro .wagrbt:hover{background:#00a884}
.wavis{background:rgba(212,175,55,.12);color:#d4af37;font-size:11.5px;font-weight:600;border-radius:8px;padding:7px 10px;line-height:1.35}
.wrpanel{background:#182229;border-top:1px solid rgba(134,150,160,.18);padding:8px 14px;flex-shrink:0;max-height:220px;overflow:auto}
.wrhd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
.wrhd b{font-size:12px;color:#e9edef}
.wrrow{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;cursor:pointer}
.wrrow:hover{background:#202c33}
.wrtx{flex:1;min-width:0}
.wrrow b{display:block;font-size:12px;color:var(--dourado)}
.wrrow small{display:block;font-size:11px;color:#8696a0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.claro .wsys{background:rgba(168,125,28,.12);color:#8f6a15}
body.claro .wavis{background:rgba(168,125,28,.12);color:#8f6a15}
body.claro .wrpanel{background:#f0f2f5;border-top-color:#e0dcd4}
body.claro .wrhd b{color:#111b21}
body.claro .wrrow:hover{background:#e6e8eb}
body.claro .wrrow small{color:#54656f}
.wagrow{display:flex;align-items:center;gap:6px}
.wagrow b{color:#e9edef;font-weight:700}
.wagx{background:none;border:none;color:var(--erro);cursor:pointer;font-weight:800;font-size:12px;margin-left:auto;padding:2px 4px}
body.claro .walist{background:#fff}
body.claro .wlhd{background:#f0f2f5}
body.claro .wbusca{background:#fff;border:1px solid #e0dcd4}
body.claro .wbusca input{color:#111b21}
body.claro .wchip{background:#e6e8eb;color:#54656f}
body.claro .wchip.on{background:#d9fdd3;color:#008069}
body.claro .witem:hover,body.claro .witem.on{background:#f5f6f6}
body.claro .witem b{color:#111b21}
body.claro .wdia{background:#fff;color:#54656f}
body.claro .wam.lead.ini::before{border-top-color:#ffffff}
body.claro .wam.ia.ini::after{border-top-color:#d9fdd3}
body.claro .wfoot{background:#f0f2f5;color:#54656f}
body.claro .wfoot input,body.claro .wfoot textarea{background:#fff;color:#111b21;border:1px solid #e0dcd4}
body.claro .wagbt.on{background:#00a884;color:#fff}
body.claro .wagbt{background:#e4e0d6;color:#54656f}
body.claro .wagpend{background:#f0f2f5;border-top-color:#e0dcd4;color:#54656f}
body.claro .wagrow b{color:#111b21}
/* ===== tema claro (v1.4) ===== */
.temabt{position:fixed;top:12px;right:14px;z-index:45;width:36px;height:36px;border-radius:50%;border:1px solid var(--linha);
  background:var(--card);color:var(--dourado);cursor:pointer;display:flex;align-items:center;justify-content:center;
  box-shadow:0 4px 14px rgba(0,0,0,.28);transition:transform .15s ease}
.temabt:hover{transform:translateY(-1px)}
.notifbt{position:fixed;top:12px;right:58px;z-index:45;width:36px;height:36px;border-radius:50%;border:1px solid var(--linha);
  background:var(--card);color:var(--muted);cursor:pointer;display:flex;align-items:center;justify-content:center;
  box-shadow:0 4px 14px rgba(0,0,0,.28);transition:transform .15s ease}
.notifbt:hover{transform:translateY(-1px);color:var(--dourado)}
.notifbt .nb{position:absolute;top:-4px;right:-4px;background:var(--erro);color:#fff;font-size:9.5px;font-weight:800;border-radius:999px;min-width:16px;height:16px;display:flex;align-items:center;justify-content:center;padding:0 4px}
body.claro .notifbt{box-shadow:0 4px 14px rgba(70,55,20,.15)}
.buscabt{position:fixed;top:12px;right:102px;z-index:45;width:36px;height:36px;border-radius:50%;border:1px solid var(--linha);
  background:var(--card);color:var(--muted);cursor:pointer;display:flex;align-items:center;justify-content:center;
  box-shadow:0 4px 14px rgba(0,0,0,.28);transition:transform .15s ease}
.buscabt:hover{transform:translateY(-1px);color:var(--dourado)}
body.claro .buscabt{box-shadow:0 4px 14px rgba(70,55,20,.15)}
.bsk{position:fixed;inset:0;background:rgba(8,7,4,.72);backdrop-filter:blur(3px);z-index:70;display:flex;justify-content:center;align-items:flex-start;padding:9vh 16px 16px}
.bsk.hidden{display:none}
.bskbox{width:100%;max-width:620px;background:var(--card);border:1px solid var(--linha);border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.5);overflow:hidden;display:flex;flex-direction:column;max-height:72vh}
.bskbox input{border:none;background:transparent;padding:16px 18px;font-size:15.5px;color:var(--texto);outline:none;border-bottom:1px solid var(--linha);font-family:inherit}
.bskres{overflow:auto;padding:6px 0}
.bskg{padding:9px 18px 3px;font-size:9.5px;letter-spacing:1.6px;text-transform:uppercase;color:var(--muted);font-weight:800}
.bski{display:flex;align-items:center;gap:11px;padding:9px 18px;cursor:pointer;font-size:13.5px;min-width:0}
.bski:hover,.bski.on{background:rgba(232,184,75,.08)}
.bski .bic{flex-shrink:0;width:30px;height:30px;border-radius:9px;background:var(--sup2,#1a1710);border:1px solid var(--linha);display:flex;align-items:center;justify-content:center;font-size:14px}
.bski .btx{flex:1;min-width:0}
.bski .btx b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bski .btx small{color:var(--muted);font-size:11.5px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bskdica{padding:9px 18px;border-top:1px solid var(--linha);font-size:11px;color:var(--muted);display:flex;gap:14px}
.conteudo>div>.row:first-child{padding-right:136px}
body.claro{--bg:#f3f0e9;--sup1:#faf7f0;--sup2:#ffffff;--sup3:#ffffff;--preto:#ffffff;--card:#ffffff;--card2:#f6f3ec;
  --dourado:#a87d1c;--dourado2:#8f6a15;
  --texto:#241f16;--t2:#4d463a;--muted:#847c6d;--t4:#a89f8e;
  --linha:rgba(36,31,22,.1);--linha2:rgba(36,31,22,.18);--foco:rgba(168,125,28,.5);
  --ok:#1e9e63;--erro:#d64536;--azul:#2f77c4;--roxo:#7c4fc4;--fin-in:#379e7a;--fin-out:#cc4a38;color-scheme:light}
body.claro input,body.claro select,body.claro textarea{background:#faf7f0}
body.claro .kpi,body.claro .card,body.claro .twrap,body.claro table{box-shadow:0 1px 2px rgba(70,55,20,.05)}
body.claro .toast{box-shadow:0 12px 32px rgba(50,38,12,.25)}
body.claro .btn.ghost:hover{background:rgba(36,31,22,.05)}
body.claro aside button.mi:hover{background:rgba(36,31,22,.05)}
body.claro tbody tr:hover{background:#f6f2e8}
/* (a tela de login fica escura também no tema claro — visual premium) */
body.claro aside{border-right-color:var(--linha)}
body.claro aside button.mi:hover{background:#f2eee5}
body.claro aside button.mi.on{background:rgba(168,125,28,.12)}
body.claro .perfilbt:hover{background:#f2eee5}
body.claro .btn{background:linear-gradient(180deg,#e5b64a,#c99a2b);color:#241f16;box-shadow:0 2px 10px rgba(168,125,28,.25)}
body.claro .btn:hover{background:linear-gradient(180deg,#eabf58,#d2a334)}
body.claro .btn.ghost{background:transparent;box-shadow:none}
body.claro .btn.ghost:hover{background:#f2eee5}
body.claro .col{background:#efece3}
body.claro .leadc{box-shadow:0 1px 2px rgba(70,55,20,.06)}
body.claro .mdia.fds,body.claro .dia7.fds{background:#eeeade}
body.claro .balao.lead{background:#ece8dd}
body.claro .st{background:#e8e3d5;color:#6b6455}
body.claro tbody tr:hover{background:#f6f2e8}
body.claro .convitem:hover,body.claro .convitem.on{background:#f6f2e8}
body.claro .skl{background:linear-gradient(90deg,#ece7da 25%,#f7f3e9 37%,#ece7da 63%);background-size:400% 100%}
body.claro .modal{box-shadow:0 24px 60px rgba(50,38,12,.28)}
body.claro .prz{background:#e8e3d5}
body.claro .meet .dt,body.claro .hono .h,body.claro .orig .o{background:#f6f3ec}
body.claro .temabt{box-shadow:0 4px 14px rgba(70,55,20,.15)}
@keyframes sklA{0%{background-position:100% 0}100%{background-position:0 0}}
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:none;border-color:var(--foco);box-shadow:0 0 0 3px rgba(232,184,75,.12)}
button:focus-visible{outline:2px solid var(--foco);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.conteudo>div,.modal,.overlay,.skl,.btn,.leadc,.toast{animation:none!important;transition:none!important}}
</style>
</head>
<body>

<button class="temabt hidden" id="temaBt" onclick="alternarTema()" data-tip="Tema claro ou escuro" aria-label="Alternar tema"></button>
<button class="buscabt hidden" id="buscaBt" onclick="abrirBusca()" data-tip="Buscar em tudo (Ctrl+K)" aria-label="Busca global"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></button>
<button class="buscabt bugbt hidden" id="bugBt" onclick="reportarProblema()" data-tip="Reportar problema" aria-label="Reportar problema"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="6" width="8" height="14" rx="4"/><path d="M19 7l-3 2"/><path d="M5 7l3 2"/><path d="M19 19l-3-2"/><path d="M5 19l3-2"/><path d="M20 13h-4"/><path d="M4 13h4"/><path d="M10 4l1 2"/><path d="M14 4l-1 2"/></svg></button>
<button class="notifbt hidden" id="notifBt" onclick="abrirNotifs()" data-tip="Avisos e menções" aria-label="Avisos"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="nb hidden" id="notifN"></span></button>

<div id="telaLogin" class="login">
  <div class="lgbeams"></div>
  <div class="lgwrap"><div class="box">
    <img class="logoH" src="/crm/icone-192.png" alt="HENRIQUECER"/>
    <b>HENRIQUECER</b><span class="sub">CRM</span>
    <p class="tagline">Gestão completa do comercial do seu escritório</p>
    <label>E-mail</label>
    <div class="lgin">
      <span class="ic"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg></span>
      <input id="lEmail" type="text" placeholder="advogado@seuescritorio.com"/>
    </div>
    <label>Senha</label>
    <div class="lgin">
      <span class="ic"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>
      <input id="lSenha" type="password" placeholder="••••••••"/>
      <button type="button" class="olho" id="olhoBt" onclick="verSenha()" title="Mostrar senha" aria-label="Mostrar senha"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg></button>
    </div>
    <div class="erroMsg" id="lErro"></div>
    <button class="btn lgbt" onclick="fazerLogin()">Entrar <span class="seta">→</span></button>
    <button class="btn ghost" style="width:100%;margin-top:8px;font-size:12.5px" onclick="esqueciSenha()">Esqueci minha senha</button>
    <div class="lgfoot">
      <span class="online"><i></i>Sistema online</span><br/>
      Ambiente seguro · HENRIQUECER · <span id="lgver"></span>
    </div>
  </div></div>
</div>

<div id="telaApp" class="app hidden">
  <aside>
    <div class="marca"><img src="/crm/icone-192.png" alt=""/><div><b><i>H</i>ENRIQUECER</b><span>CRM Jurídico</span></div></div>
    <button title="Painel de controle" class="mi on" data-v="painel" onclick="irPara('painel')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg><span class="mtx" data-c="Início">Painel de controle</span></button>
    <div class="mgrp">Comercial</div>
    <button title="Funil" class="mi mx" data-v="funil" onclick="irPara('funil')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3"/></svg><span class="mtx">Funil</span></button>
    <button title="Leads" class="mi mx" data-v="leads" onclick="irPara('leads')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><span class="mtx">Leads</span></button>
    <button title="Conversas" class="mi" data-v="conversas" onclick="irPara('conversas')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span class="mtx">Conversas</span></button>
    <div class="mgrp">Escritório</div>
    <button title="Casos" class="mi" data-v="casos" onclick="irPara('casos')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg><span class="mtx">Casos</span></button>
    <button title="Intimações" class="mi" data-v="intimacoes" onclick="irPara('intimacoes')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-3 6a3 3 0 0 0 6 0z"/><path d="M19 7l-3 6a3 3 0 0 0 6 0z"/><path d="M8 21h8"/></svg><span class="mtx">Intimações</span><span id="intN" class="mibadge hidden"></span></button>
    <button title="Marcas (INPI)" class="mi mx hidden" data-v="inpi" onclick="irPara('inpi')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg><span class="mtx">Marcas (INPI)</span><span id="inpiN" class="mibadge hidden"></span></button>
    <button title="Agenda" class="mi mx" data-v="agenda" onclick="irPara('agenda')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><span class="mtx">Agenda</span></button>
    <button title="Demandas" class="mi" data-v="demandas" onclick="irPara('demandas')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg><span class="mtx">Demandas</span></button>
    <div class="mgrp">Gestão</div>
    <button title="Financeiro" class="mi mx" data-v="financeiro" onclick="irPara('financeiro')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg><span class="mtx">Financeiro</span></button>
    <button title="Módulos" class="mi mx" data-v="modulos" onclick="irPara('modulos')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7"/><path d="M14 17.5h7"/></svg><span class="mtx">Módulos</span></button>
    <button title="Equipe" class="mi mx" data-v="equipe" onclick="irPara('equipe')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><span class="mtx">Equipe</span></button>
    <div class="mgrp">Ajuda</div>
    <button title="Suporte" class="mi mx" data-v="suporte" onclick="irPara('suporte')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"/><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"/><line x1="14.83" y1="9.17" x2="19.07" y2="4.93"/><line x1="4.93" y1="19.07" x2="9.17" y2="14.83"/></svg><span class="mtx">Suporte</span><span id="supDot" class="novdot hidden"></span></button>
    <button title="Novidades" class="mi mx" data-v="novidades" onclick="irPara('novidades')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="mtx">Novidades</span><span id="novDot" class="novdot hidden"></span></button>
    <button class="mi mmais" title="Mais" onclick="abrirMais()"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg><span class="mtx">Mais</span><span id="maisDot" class="novdot hidden"></span></button>
    <button class="mrecolhe" onclick="alternarBarra()" title="Recolher barra lateral"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><polyline points="15 9 12 12 15 15"/></svg><span class="mtx">Recolher barra</span></button>
    <div class="rodape"><button class="perfilbt" onclick="modalPerfil()" title="Editar perfil"><span class="avaW"><span class="ava" id="uAva">H</span><i class="dotON"></i></span><span><b id="uNome"></b><span id="uEsc" class="cargo"></span><small class="pfhint">Meu perfil e notificações</small></span><svg viewBox="0 0 24 24" width="14" height="14" class="pfgear" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button><button class="sair" onclick="sair()">Sair</button></div>
  </aside>
  <div class="conteudo">
    <div id="vw-painel"></div>
    <div id="vw-funil" class="hidden"></div>
    <div id="vw-leads" class="hidden"></div>
    <div id="vw-casos" class="hidden"></div>
    <div id="vw-intimacoes" class="hidden"></div>
    <div id="vw-inpi" class="hidden"></div>
    <div id="vw-modulos" class="hidden"></div>
    <div id="vw-equipe" class="hidden"></div>
    <div id="vw-conversas" class="hidden"></div>
    <div id="vw-agenda" class="hidden"></div>
    <div id="vw-demandas" class="hidden"></div>
    <div id="vw-financeiro" class="hidden"></div>
    <div id="vw-suporte" class="hidden"></div>
    <div id="vw-novidades" class="hidden"></div>
  </div>
</div>

<div id="modal"></div>
<div id="toasts"></div>

<script>
// =============== infra ===============
var TK='crm_token';
if('serviceWorker' in navigator){try{navigator.serviceWorker.register('/crm-sw.js',{scope:'/crm'}).catch(function(){})}catch(e){}}
var VERSAO='2.7.15';
var NOVIDADES=[
 {v:'2.7.15',data:'20/12/2026',titulo:'Mais de uma OAB no radar de Intimações',itens:[
  'Intimações: o administrador pode cadastrar mais de uma OAB no botão "OABs do escritório" — a de outro advogado do escritório ou a inscrição em outro estado. O radar confere o Diário pra todas',
  'Cada publicação mostra de qual OAB é. Se ela cita mais de um advogado do escritório, aparece uma vez só, com as duas marcas',
  'Filtro novo na lista: veja só as publicações de uma OAB',
  'Sem aviso repetido: a publicação que cita dois advogados do escritório gera um aviso só no celular, dizendo em nome de quem está (ex.: "em nome de Dr. Francisco e Dr. João"). Dê nome a cada OAB em "OABs do escritório"',
  'O Diário às vezes publica a mesma comunicação duas vezes (mesmo processo, mesmo dia, texto idêntico). Agora ela entra uma vez só na lista. Se o texto for diferente, continua entrando separada, porque pode ser outro prazo',
  '"Buscar histórico" passa a percorrer todas as OABs do escritório'
 ]},
 {v:'2.7.14',data:'19/12/2026',titulo:'Parcelas com o valor já na lista',itens:[
  'Honorários: com o valor total informado, a lista "Em quantas vezes" já mostra quanto fica cada parcela (ex.: 2x de R$ 2.500,00, 5x de R$ 1.000,00), sem campo pra preencher. Pra digitar o valor de cada parcela direto, deixe o valor total em branco',
  'Fechamento da venda: a lista de parcelas do restante também já mostra o valor de cada uma'
 ]},
 {v:'2.7.13',data:'19/12/2026',titulo:'Audiências, cobrança mensal e atendimento transferido',itens:[
  'Painel: as próximas audiências aparecem no alto, com o dia, a hora, o local e o cliente. As que estão perto vêm destacadas',
  'Audiência: dá pra criar direto de uma demanda e avisar o cliente pelo WhatsApp do escritório, com a mensagem pronta pra você revisar antes de enviar',
  'Funil: as 8 etapas cabem na tela do notebook, a tela rola sozinha quando você arrasta até a borda e, no celular, basta segurar o cartão e arrastar',
  'Honorários: informe o valor total, a entrada e em quantas vezes (de 1 a 24, sem pular número). O valor de cada parcela aparece calculado na hora',
  'Conversas: botão Ficha no topo da conversa, com a etapa do funil, o resumo do caso e as observações do lead, sem sair da conversa',
  'Janelas de cadastro não fecham mais ao clicar fora. Só no X ou no Esc, e o sistema pergunta antes de descartar o que você digitou',
  'Cobrança mensal: em Financeiro > Honorários, cadastre um valor que se repete todo mês pro cliente (ex.: taxa de manutenção do processo), com ou sem data pra terminar. A parcela de cada mês aparece sozinha e, se você quiser, a cobrança já sai pelo Asaas',
  'Demandas: dá pra anexar arquivo no comentário (PDF, imagem, Word ou Excel), pelo clipe ao lado do campo',
  'Conversas: botão Transferir passa o atendimento de um lead pra uma pessoa da equipe. Enquanto estiver com ela, só ela e o administrador veem a conversa; depois é só devolver'
 ]},
 {v:'2.7.12',data:'18/12/2026',titulo:'Marcas no INPI',itens:[
  'Novo módulo Marcas no INPI: o administrador liga em Módulos e o item Marcas (INPI) aparece no menu',
  'Cadastre o número do processo de cada marca. O CRM lê a revista do INPI toda semana e mostra cada despacho, com aviso no celular',
  'Cada despacho pede um destino: vira demanda ou ganha um ciente. A tela mostra a referência da lei, mas o prazo da demanda fica em branco pra você conferir e preencher',
  'Opcional: cadastre o nome do procurador como ele sai na revista e receba também os processos que ninguém cadastrou',
  'Escritório novo: logo no primeiro acesso, o administrador já é convidado a cadastrar a OAB pra receber as intimações. Dá pra deixar pra depois'
 ]},
 {v:'2.7.11',data:'18/12/2026',titulo:'Conversas no celular',itens:[
  'No celular, tocar numa conversa agora abre ela na tela inteira, com botão de voltar pra lista. Antes ela abria embaixo da lista e era preciso rolar',
  'Os botões de responder e de opções não ficam mais por cima do texto da mensagem no celular',
  'Cobrança Asaas: o sistema passou a conferir sozinho, várias vezes ao dia, se o Asaas continua avisando os pagamentos. O resultado aparece na tela Cobrança Asaas, para o administrador'
 ]},
 {v:'2.7.10',data:'17/12/2026',titulo:'Cobrança por Pix e boleto (Asaas)',itens:[
  'Novo módulo Cobrança Asaas: ligue em Módulos e, no Financeiro, cole a chave da conta do Asaas do escritório. Ela fica guardada com criptografia',
  'Cada parcela vira cobrança num clique, por Pix, boleto ou os dois. O link sai pronto pra mandar ao cliente',
  'Baixa automática: quando o cliente paga, a parcela fica paga aqui sozinha',
  'O fechamento da venda já pode gerar as cobranças de todas as parcelas de uma vez',
  'O CRM nunca saca nem transfere dinheiro da conta: só cria, altera e cancela cobranças'
 ]},
 {v:'2.7.9',data:'17/12/2026',titulo:'Fechamento já lança as parcelas',itens:[
  'Ao mover o lead pra Venda fechada, o formulário agora cria as parcelas de verdade no Financeiro: valor combinado, entrada, em quantas vezes fica o restante e o 1º vencimento',
  'A entrada já recebida pode entrar no Financeiro como paga, no mesmo passo',
  'Honorários de êxito continuam só como estimativa: não viram parcela nem cobrança',
  'Cobrança no Asaas: você liga ou desliga Pix e Boleto. Cartão de crédito saiu das opções',
  'Tudo é opcional. Quem não mexe no Financeiro registra o combinado, e as parcelas ficam pra quem cuida dele'
 ]},
 {v:'2.7.8',data:'17/12/2026',titulo:'Fechar conversa e apagar mensagem',itens:[
  'Botão Fechar no topo da conversa: ela sai das listas e vai pra nova aba Fechadas. Nada é apagado, e se a pessoa escrever de novo a conversa reabre sozinha',
  'Fechar já pode mover o lead pra Venda perdida no Funil, com o motivo. E o contrário: lead marcado como Venda perdida no Funil tem a conversa fechada',
  'Apagar pra todos: a mensagem some do WhatsApp do cliente e continua visível aqui, marcada como "Mensagem apagada" com a data (até 2 dias depois do envio)',
  'Editar mensagem de texto pelo CRM, até 15 minutos depois de enviar. O cliente vê como "editada"',
  'Use o botão ⋯ que aparece na mensagem enviada pelo escritório (pedidos de um escritório parceiro)'
 ]},
 {v:'2.7.7',data:'16/12/2026',titulo:'Conversas ao vivo',itens:[
  'A conversa aberta atualiza sozinha: mensagem nova e o ✓✓ azul aparecem sem trocar de conversa',
  'Quem respondeu sobe pro topo da lista, como no WhatsApp',
  'O contador de mensagens novas zera quando você abre a conversa',
  'O ✓✓ só fica azul quando o cliente leu de verdade (antes aparecia azul sempre)',
  'Anexar arquivo e mensagens rápidas foram pro lado esquerdo do campo de texto; no celular o campo ganhou a linha inteira',
  'Conversas muito longas voltam a mostrar as mensagens mais recentes',
  'A Júria reconhece quem já é cliente e só quer notícia do processo: ela não responde, a conversa vai pra "Precisam de você" e o escritório é avisado no WhatsApp na hora',
  'Virou cliente (Venda fechada), a Júria sai da conversa: não responde mais esse contato nem faz follow-up — quem fala é o escritório',
  'Áudio que o escritório manda pelo WhatsApp do celular agora toca dentro do CRM (vale pros áudios enviados a partir de hoje)',
  'Pasta do caso: botão "Avisar cliente" em cada movimentação do processo — o texto já vem pronto, você revisa e manda pelo WhatsApp do escritório',
  'Notificações por função: cada pessoa recebe no celular só os avisos das áreas a que tem acesso (o comercial não recebe andamento de processo; quem não está no comercial não recebe lead chegando)'
 ]},
 {v:'2.7.6',data:'15/12/2026',titulo:'Financeiro com novo visual',itens:[
  'Cartões com a linha de tendência dos últimos meses (entradas, saídas, resultado e atraso)',
  'Gráfico de barras com escala de valores no eixo, tons de verde e vermelho mais sóbrios e a linha do resultado de cada mês',
  'Tabelas no padrão livro-caixa: valores em branco, só o negativo em vermelho; situação de cada conta num ponto discreto',
  'Nos gráficos de Resultado e Fluxo de caixa, as linhas de entrada e saída são pontilhadas, com o ponto de cada mês'
 ]},
 {v:'2.7.3',data:'15/12/2026',titulo:'Grupo do caso com a equipe',itens:[
  'Financeiro com visual mais sóbrio: valores em branco, cor só num ponto ao lado do rótulo, e barras em tons que não se confundem nem pra quem tem daltonismo',
  'Ao criar o grupo de WhatsApp do caso, marque quem do escritório entra junto: o sistema usa o WhatsApp cadastrado de cada pessoa',
  'Meu perfil ganhou o campo "Seu WhatsApp": cada pessoa cadastra o seu (o administrador também pode, em Equipe)'
 ]},
 {v:'2.7.2',data:'15/12/2026',titulo:'Ajustes de uso',itens:[
  'Intimações agora é fixa no menu (saiu dos Módulos)',
  'Quadro de Demandas: as colunas têm corpo mesmo vazias, com a dica do que vai ali',
  'Barra lateral recolhida mantém os itens na mesma altura: dá pra recolher e abrir sem mover o mouse',
  'Reportar problema: recorte da área ou tela inteira'
 ]},
 {v:'2.7.1',data:'15/12/2026',titulo:'Painel do escritório + ajustes da 2.7',itens:[
  'Painel de controle com a linha do Escritório: demandas abertas, atrasadas, vencendo em 3 dias, em dia, pra você conferir e intimações sem destino. Clique em qualquer número pra abrir',
  'Reportar problema: a tela escurece e você arrasta pra marcar só a parte com problema, ou escolhe a tela inteira',
  'Menu lateral mais compacto: o seu perfil fica sempre à vista, mesmo em tela menor',
  'Intimações saíram de dentro de Casos: cadastro e troca da OAB ficam só na página Intimações'
 ]},
 {v:'2.7.0',data:'15/12/2026',titulo:'⚖️ Intimações com página própria + Módulos',itens:[
  'Nova aba Intimações no menu: todas as publicações da sua OAB numa tela só, sem limite — com busca por processo, parte ou palavra do teor, filtro por tribunal e por período',
  'Triagem em lote: selecione várias publicações e marque "Ciente — sem prazo" ou "lidas" de uma vez. As que geram prazo viram demanda pelo "+ prazo", como sempre',
  'Abas Sem destino, Novas, Todas e Tratadas: o número ao lado do menu mostra quantas ainda esperam decisão',
  'Botão "Não é meu": publicação de homônimo ou de número parecido? Ignore o processo e ele para de aparecer e de avisar — dá pra desfazer quando quiser',
  'Buscar histórico: você escolhe o período (3 meses a 3 anos) e o CRM traz as publicações do Diário pra montar a carteira inteira num dia só — e o Importar processos cria as pastas de todos de uma vez',
  'Financeiro 2.0: despesas e outras receitas com categoria, fornecedor, forma de pagamento, parcelamento e conta fixa que se lança sozinha todo mês',
  'Gráfico entrou × saiu por mês, resultado mensal (melhor e pior mês) com exportação pra planilha, fluxo de caixa das próximas semanas e painel de inadimplência com botão Cobrar',
  'Clipe no chat: envie foto, vídeo, PDF, Word, Excel ou áudio direto do computador ou do celular, com legenda — o arquivo fica baixável na conversa e na pasta do caso (pedido de um escritório parceiro)',
  'Nova aba Equipe (pro administrador): convide pessoas com papel de escritório — sócio, advogado, estagiário, comercial, financeiro ou secretária',
  'Ao criar o acesso, o sistema já monta a mensagem com link, e-mail e senha: um toque e ela vai pelo seu WhatsApp',
  'Demandas com dono: escolha pra quem vai (uma ou várias pessoas, ou um grupo como "Superendividamento") e se só quem está nela vê',
  'Quem recebe marca "feita" e a demanda sai do quadro dele; ela fica em "Para conferir" pra quem passou até ser conferida e encerrada (ou devolvida pra ajustar)',
  'Histórico da demanda: quem passou e quando, cada comentário, mudança de prazo, quando foi feita e se foi depois do prazo. Comentou, todo mundo da demanda é avisado',
  'Vincular cliente na demanda agora é por busca: nome, nome do WhatsApp, telefone, nº do processo ou observação',
  'Acesso por área: pra cada pessoa você escolhe, em Funil, Conversas, Casos, Intimações, Agenda, Demandas e Financeiro, se ela não vê, só vê ou vê e edita — o papel já traz um padrão e você ajusta o que quiser',
  'Na equipe: lápis edita, sino manda um aviso direto pro celular da pessoa e os três pontinhos desativam (o histórico fica) ou excluem. O plano comporta até 20 pessoas ativas',
  'Dados do escritório (CPF ou CNPJ, endereço e contato) num lugar só — base pros contratos e cobranças',
  'Reportar problema: o botão do inseto no topo tira o print da tela sozinho — você descreve ou grava um áudio, anexa imagens ou vídeos (ou cola um print com Ctrl+V) e cai direto no Suporte HENRIQUECER',
  'Menu organizado em Comercial, Escritório, Gestão e Ajuda — e o botão "Recolher barra" deixa só os ícones, pra sobrar mais tela',
  'No celular: os 5 atalhos mais usados na barra de baixo e o resto no botão "Mais", sem precisar arrastar',
  'Painel com seta e porcentagem em relação ao período anterior: leads novos, compromissos realizados, vendas e conversão — subiu ou caiu, você vê na hora',
  'Tecla Esc fecha qualquer janela aberta',
  'Visual mais limpo: ícones finos no lugar dos últimos emojis dos botões, e os avisos de confirmação agora aparecem no canto, sem tampar a tela',
  'Nova aba Módulos: ligue só o que faz sentido pro seu escritório — o que estiver desligado some do menu. Assinatura eletrônica, aviso de andamento ao cliente, marcas no INPI e cobrança Asaas chegam por lá'
 ]},
 {v:'2.6.11',data:'13/12/2026',titulo:'⏱ Controle de prazos — nenhuma publicação fica sem resposta',itens:[
  'Toda publicação agora pede um destino: ou vira demanda com prazo, ou alguém marca "Ciente — sem prazo". Enquanto ninguém decidir, ela fica marcada como pendente',
  'Cobrador matinal: às 8h10 o sistema avisa no celular quantas publicações dos últimos dias ainda estão sem destino — rede de segurança pros dias corridos',
  'Varreduras do Diário às 7h45 e às 9h20: a publicação do dia chega no seu celular antes do lote da concorrência',
  'Movimentação com cara de prazo (sentença, decisão, despacho, citação) chega com alerta reforçado: "pode gerar prazo — confira"'
 ]},
 {v:'2.6.10',data:'13/12/2026',titulo:'📋 Demandas 2.0 — gestão de atividades de escritório grande',itens:[
  'Prioridade na demanda (baixa, normal, alta, urgente): alta e urgente ganham cor no card e furam a fila da coluna',
  'Checklist dentro da demanda: quebre a tarefa em passos, marque o que foi feito e acompanhe o progresso (2/5) direto no quadro',
  'Filtro "Minhas" na aba Demandas: um clique e você só vê o que é seu',
  'Te atribuíram uma demanda? O aviso chega SÓ no seu celular — ative o tipo "Demanda pra você" em Notificações',
  'Rotinas: monte o passo a passo padrão de cada tipo de caso (ex.: Aposentadoria INSS) e aplique no cliente — todas as demandas nascem de uma vez, com prazo contado de hoje e aviso ao responsável',
  'Importar processos: os números que aparecem nas publicações da sua OAB viram casos com radar de andamentos em 1 clique — a carteira migra sem digitar processo nenhum'
 ]},
 {v:'2.6.9',data:'13/12/2026',titulo:'⚖️ Radar de Intimações — sua OAB vigiada no Diário oficial',itens:[
  'Cadastre o número da OAB na aba Casos e o CRM passa a vigiar o DJEN (Diário de Justiça Eletrônico Nacional do CNJ): toda comunicação no seu nome aparece no CRM',
  'Chegou intimação nova? Notificação no celular na hora — e o card mostra tribunal, processo e o teor completo',
  'De cada intimação, crie a demanda com prazo sugerido de 15 dias em 1 clique — prazo visto é prazo cumprido',
  'Visual novo em todo o CRM: ícones finos no lugar dos emojis — interface mais sóbria, do jeito que escritório gosta'
 ]},
 {v:'2.6.7',data:'13/12/2026',titulo:'🔍 Busca global + primeiros passos + documentos prontos',itens:[
  '🔍 Busca em TUDO: botão de lupa no topo (ou Ctrl+K) encontra lead, cliente, caso, demanda e compromisso de qualquer tela — setinhas navegam, Enter abre',
  '🏁 Primeiros passos: checklist no painel mostra o que falta ativar no CRM — some sozinho quando completar',
  '📄 Documentos prontos na pasta do caso: procuração, contrato de honorários e declaração de hipossuficiência gerados com os dados do cliente — é copiar/imprimir, completar os espaços e assinar'
 ]},
 {v:'2.6.6',data:'13/12/2026',titulo:'💬 Chat completão: ✓✓ de leitura, responder mensagem e voz tocável',itens:[
  '✓✓ de verdade: cinza quando entregue e AZUL quando o contato leu — passando o mouse mostra o status (o "lida" depende da confirmação de leitura ativa no WhatsApp do contato)',
  '↩ Responder mensagem específica: passe o mouse na bolha, clique em ↩ e a resposta sai CITANDO a mensagem no WhatsApp do cliente — e quando o cliente responde citando, aparece aqui também',
  '🎙 Mensagem de voz tocável: áudio que o cliente manda aparece com player + transcrição; áudios que vocês mandam (microfone ou rápidas) também ficam tocáveis no chat',
  '⚖️ Radar: cada movimentação do processo ganhou botão "+ prazo" — cria a demanda com prazo preenchido na hora (chega de perder prazo por esquecimento)'
 ]},
 {v:'2.6.5',data:'12/12/2026',titulo:'💬 Chat melhor de digitar — pedidos de um escritório parceiro',itens:[
  'Shift+Enter quebra linha na caixa de mensagem — Enter continua enviando',
  '✏️ Mensagens rápidas agora têm botão de editar — chega de excluir e refazer pra corrigir uma vírgula',
  '▶ Rápidas de áudio têm botão de ouvir: escute antes de mandar pro cliente',
  '✍️ Botão de assinatura no chat: ative e cada mensagem sai com o seu nome em negrito antes do texto — e o nome é o que você quiser, cada pessoa define o seu no próprio aparelho (mesmo dividindo a conta)',
  'Negrito (*assim*) e quebras de linha agora aparecem direitinho nas bolhas da conversa',
  'Lembrete: mensagem que o contato apaga no WhatsApp continua guardada aqui no CRM — o registro fica 😉'
 ]},
 {v:'2.6.4',data:'12/12/2026',titulo:'📆 Google Agenda integrado ao agendamento',itens:[
  'Ao agendar, marque "Mandar pro Google Agenda": abre o Google com o compromisso pronto — título no padrão Escritório <> Cliente — Assunto, data, local e notas preenchidos',
  'Compromissos já criados também: botão 📆 Google dentro de qualquer evento da Agenda',
  'Funciona com a conta Google que você quiser, sem dar senha pra ninguém — e a escolha fica lembrada pros próximos agendamentos'
 ]},
 {v:'2.6.3',data:'12/12/2026',titulo:'⚖️ Audiências na Agenda + atalhos na ficha do lead',itens:[
  'Novo tipo de compromisso: Audiência — com cor própria (roxo) no calendário e aviso "⚖️ Audiência marcada" no celular',
  'Se houver audiência no dia, o resumo do Painel destaca com ⚖️',
  'A ficha do lead ganhou atalhos: 💬 Conversa (abre o chat do WhatsApp dele) e 📁 Pasta (quando é cliente fechado)'
 ]},
 {v:'2.6.2',data:'12/12/2026',titulo:'Gráfico que responde',itens:[
  'Clique em qualquer barra do gráfico "Leads por dia" e veja QUEM são os leads daquele dia — com hora, origem, etapa e atalho pra ficha'
 ]},
 {v:'2.6.1',data:'12/12/2026',titulo:'Pasta do caso mais completa',itens:[
  'Novos campos na pasta e no cadastro de caso: responsável, valor da causa e nº do protocolo/requerimento (perfeito pra caso administrativo no INSS que ainda não virou processo)',
  'Anotações do caso: um espaço pra estratégia e combinados, separado dos comentários da equipe'
 ]},
 {v:'2.6.0',data:'12/12/2026',titulo:'⚖️ Radar de processos — o CRM avisa quando o processo anda',itens:[
  'Salve o número CNJ na pasta do caso e pronto: o sistema consulta a base pública do CNJ (DataJud) 2x por dia e manda notificação quando houver movimentação nova',
  'As últimas movimentações ficam visíveis na própria pasta, com classe, órgão julgador e tribunal — e tem botão "Verificar agora" pra consultar na hora',
  'Novo caso manual: cadastre um cliente antigo direto na aba Casos (nome, WhatsApp, área, nº do processo e honorários), sem passar pelo funil',
  'Painel com período personalizado: além de 7/30/90 dias, escolha qualquer intervalo de datas',
  'A caixa de Sugestões mudou pra dentro da aba Suporte — tudo que é conversa com a HENRIQUECER agora mora num lugar só',
  'Transparência: o radar usa consulta pública (fonte: DataJud/CNJ), pode ter atraso de dias e não substitui a intimação oficial'
 ]},
 {v:'2.5.2',data:'12/12/2026',titulo:'Painel com "Sua semana" e números clicáveis',itens:[
  'Novo bloco "Sua semana" no Painel: leads, reuniões realizadas e honorários fechados dos últimos 7 dias, comparados com a semana anterior (↑↓)',
  'Os números do Painel agora são clicáveis — cada indicador abre direto a tela certa (leads, agenda, casos, funil)',
  'Escritórios novos já começam com 3 tarefas de boas-vindas nas Demandas, ensinando os primeiros passos'
 ]},
 {v:'2.5.1',data:'12/12/2026',titulo:'Demandas com visão "Por dia"',itens:[
  'Novo quadro nas Demandas: Atrasadas · Hoje · Próximos dias · Sem prazo · Concluídas hoje — a visão de quem pergunta "o que eu faço agora?"',
  'Arraste a demanda pra Hoje ou Próximos dias e o prazo se ajusta sozinho; soltar em Concluídas conclui na hora',
  'O card "demandas pra hoje" do Painel agora abre direto essa visão'
 ]},
 {v:'2.5.0',data:'12/12/2026',titulo:'Aba Casos — a pasta viva do cliente',itens:[
  'Todo cliente fechado agora tem uma pasta: contrato e parcelas (com cobrança por WhatsApp), compromissos, demandas, documentos da conversa e anotações da equipe — tudo num lugar só',
  'Status do caso (Ativo, Concluído, Arquivado) pra enxergar a carteira de clientes de uma vez',
  'Campo pro número do processo (CNJ) na pasta — em breve o sistema vai avisar sozinho quando o processo se movimentar',
  'Atalhos na pasta: abrir a conversa do WhatsApp, criar grupo do caso, agendar e criar demanda já vinculada'
 ]},
 {v:'2.4.0',data:'12/12/2026',titulo:'Equipe conectada: menções @ e aba Suporte',itens:[
  'Mencione um colega nos comentários com @nome (ex.: "@ana olha esse caso") — ele recebe o aviso no sininho novo, no topo da tela, e vai direto pro lead ou demanda',
  'Nova aba Suporte: canal direto com a equipe HENRIQUECER dentro do CRM — dúvidas, ajustes e pedidos sem sair do sistema',
  'Quando a HENRIQUECER responder, a bolinha acende na aba Suporte'
 ]},
 {v:'2.3.0',data:'12/12/2026',titulo:'O Painel agora te recebe',itens:[
  'Resumo do dia no Painel: compromissos de hoje, conversas que precisam de você, parcelas vencendo e demandas no prazo — tudo clicável, direto pra tela certa',
  'Links úteis jurídicos no Painel: PJe, Comunicações processuais (DJEN), consulta CNPJ, busca de advogados (CNA), CNJ e OAB a um clique',
  '💬 Cobrar pelo WhatsApp: no Financeiro, o botão Cobrar monta uma mensagem educada (e editável) e envia na hora pro cliente da parcela',
  '⬇ Exportar leads: baixe a lista de leads em planilha (CSV, abre no Excel) respeitando os filtros da tela — pedido de escritório parceiro ✔',
  'Agenda: botão "+1 dia" pra adiar um compromisso pendente com um clique'
 ]},
 {v:'2.2.0',data:'12/12/2026',titulo:'Caixa de sugestões',itens:[
  'Nova aba Sugerir (aqui em Novidades): conte o que ajudaria no dia a dia do escritório — a equipe HENRIQUECER lê todas',
  'Acompanhe o status de cada sugestão: Recebida → Em análise → Feita, com resposta da equipe quando houver',
  'O CRM evolui puxado por quem usa: várias funções recentes nasceram de pedidos de escritórios parceiros'
 ]},
 {v:'2.1.0',data:'12/12/2026',titulo:'Tour guiado, áudio pelo microfone e operação mais rápida',itens:[
  'Tour guiado: na primeira entrada da versão nova, o CRM se apresenta em 30 segundos (e dá pra rever aqui em Novidades)',
  '🎤 Grave áudio direto no chat do CRM — sai como áudio de voz no WhatsApp do escritório (teto de 2 minutos)',
  'Mover lead de etapa sem arrastar: abra o lead e use "Mover etapa" — perfeito pro celular',
  'Lista de Leads com filtro por etapa e por origem, e a busca não perde mais o foco enquanto digita',
  'Contratos fechados agora têm lista própria no Financeiro: cliente, origem, valores e data',
  'Novo indicador no Painel: Conversão em venda (leads que viraram contrato no período)',
  'Demandas com filtro por responsável — cada um vê as suas',
  'Compromissos da Agenda agora podem ser editados (título, data, hora, local e notas)'
 ]},
 {v:'2.0.0',data:'12/12/2026',titulo:'CRM 2.0 — visual completamente repaginado',itens:[
  'Novo visual premium em todo o sistema: tipografia nova nos títulos e números, superfícies e bordas redesenhadas, tema claro refinado',
  'No celular, a navegação virou uma barra fixa no rodapé, estilo aplicativo — bem mais confortável de usar com uma mão',
  'Avisos novos no canto da tela (toasts) confirmam cada ação — salvar, agendar, concluir — sem janelinhas travando o uso',
  'Financeiro com os valores em destaque no padrão do painel, e botões de excluir padronizados em todo o sistema',
  'Sair da conta agora também fica no seu perfil (útil no celular)'
 ]},
 {v:'1.9.3',data:'12/12/2026',titulo:'Fixar conversas no topo',itens:[
  '📌 Fixe até 3 conversas no topo da lista, igual ao WhatsApp — passe o mouse na conversa e clique no alfinete (no celular, ele fica sempre visível)',
  'Vale também na aba Do celular, e cada pessoa da equipe fixa as suas',
  'Pra desafixar, é só clicar no alfinete de novo'
 ]},
 {v:'1.9.2',data:'10/12/2026',titulo:'Mídia nas mensagens rápidas + lista repaginada',itens:[
  '⚡ Mensagens rápidas agora aceitam imagem, vídeo, áudio e PDF — cadastre uma vez, envie com 2 cliques',
  'Lista de conversas no padrão WhatsApp: prévia da última mensagem ("Você: ✓✓ …"), hora em verde e bolinha com a contagem quando o lead está sem resposta',
  'Filtros novos: Precisam de você (encaminhadas e assumidas), Com a IA (em triagem) e Do celular (conversas fora da Júria)'
 ]},
 {v:'1.9.1',data:'10/12/2026',titulo:'Conversas turbinadas',itens:[
  '⚡ Mensagens rápidas: cadastre os textos que a equipe mais repete (valores, endereço, documentos) e mande com 2 cliques — botão ⚡ ao lado do campo de digitar',
  'Eventos da conversa no meio do chat: "Entrou pelo WhatsApp", "Você assumiu · Júria pausada", "Triagem concluída — encaminhada pro escritório" e outros',
  'Cada mensagem sua agora mostra a origem: pelo celular, pelo CRM ou agendada 🕐',
  '📅 Agendar reunião direto do cabeçalho da conversa, sem sair do chat',
  'Aviso em destaque quando o WhatsApp do escritório cair: "mensagens não entram nem saem"'
 ]},
 {v:'1.9.0',data:'10/12/2026',titulo:'Caixa completa: aba Outros + grupo do caso',itens:[
  'Novo filtro "Outros" na aba Conversas: as conversas do WhatsApp que a Júria não atende (clientes antigos, contatos do dia a dia) agora aparecem no CRM — dá pra ler e responder por aqui',
  'Botão ⭐ Promover a lead: qualquer conversa de "Outros" pode virar lead no funil com um clique',
  'O que você responde pelo celular também passa a aparecer na conversa do CRM (antes só pausava a Júria)',
  'Botão 👥 Criar grupo na ficha do lead: cria o grupo do caso no WhatsApp com o lead e quem você escolher, já com mensagem de boas-vindas',
  'Agenda com cores: pendente dourado, realizada verde ✓ e não compareceu vermelho'
 ]},
 {v:'1.8.0',data:'05/12/2026',titulo:'App no celular + notificações push + Financeiro',itens:[
  'O CRM agora instala como aplicativo no celular: no Android o navegador oferece "Instalar"; no iPhone é Compartilhar → Adicionar à Tela de Início',
  'Notificações no celular: novo lead na triagem, triagem feita (lead encaminhado), reunião agendada, novo cliente fechado, lembrete 30 min antes da reunião e parcela atrasada',
  'Ative em Meu perfil → Notificações no celular — e escolha quais avisos quer receber',
  'Nova aba Financeiro: cadastre as parcelas dos honorários com vencimento e acompanhe pago, pendente e atrasado — com aviso automático de atraso'
 ]},
 {v:'1.7.0',data:'05/12/2026',titulo:'Mensagens agendadas + visual novo',itens:[
  'Agende mensagens: clique no relógio 🕐 na aba Conversas, escolha dia, hora e o texto — ele sai sozinho pelo WhatsApp do escritório na hora marcada',
  'Os envios agendados ficam visíveis na conversa e dá pra cancelar até a hora do disparo',
  'Quando a mensagem agendada sai, a Júria pausa 24h naquela conversa (igual a responder na hora)',
  'Tela de entrada repaginada: visual premium escuro com destaque dourado'
 ]},
 {v:'1.6.0',data:'30/09/2026',titulo:'Responda o lead direto pelo CRM',itens:[
  'Nova caixa de mensagem na aba Conversas: o que você digitar sai pelo WhatsApp do escritório, na hora',
  'Ao responder, a Júria pausa sozinha naquela conversa por 24h (igual a responder pelo celular)',
  'Suas mensagens aparecem no balão verde marcadas como "Advogado"'
 ]},
 {v:'1.5.1',data:'30/09/2026',titulo:'Conversas ainda mais WhatsApp',itens:[
  'Lista de conversas com foto do lead, busca e filtros (Todas / Em triagem / Encaminhadas)',
  'Separadores de data (Hoje/Ontem) e balões com rabinho, igual ao WhatsApp Web',
  'Prévia do caso e horário em cada conversa da lista'
 ]},
 {v:'1.5.0',data:'30/09/2026',titulo:'Conversas com cara de WhatsApp',itens:[
  'Aba Conversas redesenhada no visual do WhatsApp: balões verdes e escuros, cabeçalho com o contato e confirmação de envio',
  'Nova etapa Follow-up no funil, entre Reunião agendada e Proposta — pra nenhum lead esfriar sem dono',
  'A Júria não responde mais perguntas sobre endereço/localização do escritório — ela registra a dúvida e o advogado assume essa parte'
 ]},
 {v:'1.4.0',data:'28/08/2026',titulo:'Equipe trabalhando junta',itens:[
  'Comentários dentro das demandas e dos leads — a equipe conversa no próprio card e o histórico fica guardado',
  'Demandas recorrentes: marque "toda semana" ou "todo mês" e, ao concluir, a próxima é criada sozinha',
  'Foto de perfil: clique no seu nome na barra lateral pra colocar sua foto ou a logo do escritório'
 ]},
 {v:'1.3.0',data:'28/08/2026',titulo:'Visual repaginado',itens:[
  'Acabamento novo em todo o sistema: profundidade, sombras e transições suaves',
  'Cards do funil e das demandas respondem ao passar o mouse e ao arrastar',
  'Números do painel animados e carregamento com efeito de esqueleto',
  'Telas vazias redesenhadas, sempre indicando o próximo passo'
 ]},
 {v:'1.2.0',data:'28/08/2026',titulo:'Demandas com prazos (Kanban)',itens:[
  'Nova aba Demandas: organize as tarefas do escritório em quadro Kanban (A fazer, Em andamento, Concluídas)',
  'Prazo em cada demanda — tarefas vencidas ficam em vermelho e sobem pro topo',
  'Responsável por demanda, pra dividir o trabalho da equipe',
  'Vínculo opcional com um lead (ex: "enviar contrato pro João")',
  'Visão em lista, além do quadro',
  'No painel da agência: relatório de desempenho dos anúncios e cadastro de cliente Somente CRM'
 ]},
 {v:'1.1.0',data:'18/07/2026',titulo:'Visual profissional e mais controle',itens:[
  'Ícones novos na navegação, com visual mais profissional',
  'Agenda com filtro por status: pendentes, realizadas e não compareceu',
  'Registro do motivo ao marcar uma venda como perdida (inteligência comercial)',
  'Coluna de chegada e status por extenso na lista de leads',
  'Esta área de Novidades, para você acompanhar cada atualização do sistema'
 ]},
 {v:'1.0.0',data:'15/07/2026',titulo:'Lançamento do CRM',itens:[
  'Funil de vendas com arrastar e soltar',
  'Painel de controle com KPIs, honorários e origem dos fechamentos',
  'Conversas da Júria integradas ao CRM',
  'Agenda com visões de mês, semana e dia'
 ]}
];
var SBELL='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
var LEADS=[]; var ORIGENS=['anúncio','indicação']; var EVENTOS=[];
var ETAPAS=[['novo','Novo'],['qualificado','Qualificado'],['reuniao','Reunião agendada'],['followup','Follow-up'],['proposta','Proposta enviada'],['negociacao','Negociação'],['fechado','Venda fechada'],['perdido','Venda perdida']];
function etLabel(e){var f=ETAPAS.filter(function(x){return x[0]===e});return f.length?f[0][1]:(e||'novo')}
function tk(){return localStorage.getItem(TK)||''}
function esc(s){return (s==null?'':String(s)).replace(/[&<>"'\x60]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','\x60':'&#96;'}[c]})}
function dinheiro(v){return 'R$ '+Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:0})}
function api(path,opts){
  opts=opts||{};
  opts.headers=Object.assign({'Content-Type':'application/json','Authorization':'Bearer '+tk()},opts.headers||{});
  // POST/PATCH/DELETE sem corpo: manda {} — senão o servidor recusa (Bad Request)
  if(opts.method&&opts.method!=='GET'&&!opts.body)opts.body='{}';
  return fetch(path,opts).then(function(r){
    if(r.status===401){sair();throw new Error('sessão expirada')}
    return r.text().then(function(t){var d;try{d=t?JSON.parse(t):{}}catch(e){d={}}
      if(!r.ok){var er=new Error(d.error||('erro '+r.status));er.dados=d;er.status=r.status;throw er}return d});
  });
}
function fazerLogin(){
  var email=document.getElementById('lEmail').value.trim();
  var senha=document.getElementById('lSenha').value;
  if(!email||!senha)return;
  fetch('/api/crm/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email,senha:senha})})
    .then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'erro');return d})})
    .then(function(d){localStorage.setItem(TK,d.token);localStorage.setItem('crm_nome',d.nome||'');localStorage.setItem('crm_esc',d.escritorio||'');iniciar()})
    .catch(function(e){document.getElementById('lErro').textContent=e.message});
}
function sair(){
  MENS=null;
  // invalida a sessão também no servidor (não só neste navegador)
  try{if(tk())api('/api/crm/sair',{method:'POST'}).catch(function(){})}catch(e){}
  localStorage.removeItem(TK);
  document.getElementById('telaApp').classList.add('hidden');
  document.getElementById('telaLogin').classList.remove('hidden');
  var tb=document.getElementById('temaBt');if(tb)tb.classList.add('hidden');
  var nb=document.getElementById('notifBt');if(nb)nb.classList.add('hidden');
  var bg=document.getElementById('bugBt');if(bg)bg.classList.add('hidden');
  var sb=document.getElementById('buscaBt');if(sb)sb.classList.add('hidden');
}
function verSenha(){
  var i=document.getElementById('lSenha');var b=document.getElementById('olhoBt');
  if(!i)return;
  var mostra=i.type==='password';
  i.type=mostra?'text':'password';
  if(b){b.style.color=mostra?'var(--dourado)':'';b.title=mostra?'Ocultar senha':'Mostrar senha'}
}
function esqueciSenha(){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button>'+
    '<h3>Redefinir senha</h3>'+
    '<p style="font-size:13.5px;line-height:1.6;margin-top:8px">Digite o e-mail do seu acesso. Uma senha nova será enviada pro <b>WhatsApp do escritório cadastrado</b> (o número que recebe os avisos de leads).</p>'+
    '<label>Seu e-mail</label><input id="es_email" type="text" placeholder="advogado@seuescritorio.com"/>'+
    '<div class="erroMsg" id="es_erro"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" id="es_btn" onclick="enviarEsqueci()">Enviar nova senha</button>');
}
function enviarEsqueci(){
  var email=document.getElementById('es_email').value.trim();
  if(!email){document.getElementById('es_erro').textContent='Digite o e-mail.';return}
  var b=document.getElementById('es_btn');b.disabled=true;b.textContent='Enviando…';
  fetch('/api/crm/esqueci',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email})})
    .then(function(r){return r.json()})
    .then(function(){
      abrirModal('<button class="fechar" onclick="fecharModal()">×</button>'+
        '<h3>Pedido enviado ✅</h3>'+
        '<p style="font-size:13.5px;line-height:1.6;margin-top:8px">Se o e-mail estiver cadastrado, a senha nova já chegou no <b>WhatsApp do escritório</b>. Confira lá e volte pra entrar.</p>'+
        '<p class="mini" style="margin-top:6px">Não chegou em alguns minutos? Fale com o seu contato na HENRIQUECER — a equipe redefine na hora.</p>'+
        '<button class="btn" style="width:100%;margin-top:14px" onclick="fecharModal()">Voltar ao login</button>');
    })
    .catch(function(){document.getElementById('es_erro').textContent='Erro ao enviar — tente de novo.';b.disabled=false;b.textContent='Enviar nova senha'});
}
// ---------- cadastro por convite ----------
var CONVITE=new URLSearchParams(location.search).get('convite');
function telaCadastro(){
  var box=document.querySelector('#telaLogin .box');
  box.innerHTML='<img class="logoH" src="/crm/icone-192.png" alt="HENRIQUECER"/>'+
    '<b>HENRIQUECER</b><span class="sub">CRM</span>'+
    '<p class="tagline">Crie seu acesso ao CRM do seu escritório</p>'+
    '<label>Seu e-mail</label><input id="rEmail" type="text" placeholder="advogado@seuescritorio.com"/>'+
    '<label>Crie uma senha (mínimo 6 caracteres)</label><input id="rSenha" type="password" placeholder="••••••••"/>'+
    '<label>Repita a senha</label><input id="rSenha2" type="password" placeholder="••••••••"/>'+
    '<div class="erroMsg" id="rErro"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" id="rBtn" onclick="fazerCadastro()">Criar acesso e entrar</button>'+
    '<div class="lgfoot"><span class="online"><i></i>Sistema online</span><br/>Ambiente seguro · HENRIQUECER · v'+VERSAO+'</div>';
}
function fazerCadastro(){
  var email=document.getElementById('rEmail').value.trim();
  var s1=document.getElementById('rSenha').value, s2=document.getElementById('rSenha2').value;
  var erro=document.getElementById('rErro');
  if(!email||!s1){erro.textContent='Preencha e-mail e senha.';return}
  if(s1.length<6){erro.textContent='A senha precisa ter pelo menos 6 caracteres.';return}
  if(s1!==s2){erro.textContent='As senhas não conferem.';return}
  var b=document.getElementById('rBtn');b.disabled=true;b.textContent='Criando…';
  fetch('/api/crm/registrar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({convite:CONVITE,email:email,senha:s1})})
    .then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'erro');return d})})
    .then(function(d){
      localStorage.setItem(TK,d.token);
      localStorage.setItem('crm_nome',d.nome||'');
      localStorage.setItem('crm_esc',d.escritorio||'');
      history.replaceState(null,'','/crm');
      iniciar();
    })
    .catch(function(e){erro.textContent=e.message;b.disabled=false;b.textContent='Criar acesso e entrar'});
}
function iniciar(){
  document.getElementById('telaLogin').classList.add('hidden');
  document.getElementById('telaApp').classList.remove('hidden');
  // o botão de tema só existe dentro do sistema (o login é sempre escuro)
  var tb=document.getElementById('temaBt');if(tb)tb.classList.remove('hidden');
  var nb=document.getElementById('notifBt');if(nb)nb.classList.remove('hidden');
  var bg=document.getElementById('bugBt');if(bg)bg.classList.remove('hidden');
  var sb=document.getElementById('buscaBt');if(sb)sb.classList.remove('hidden');
  checarAvisos(true);
  pintarPerfil();
  api('/api/crm/perfil').then(function(p){
    if(p.nome)localStorage.setItem('crm_nome',p.nome);
    if(p.foto)localStorage.setItem('crm_foto',p.foto); else localStorage.removeItem('crm_foto');
    pintarPerfil();
  }).catch(function(){});
  api('/api/crm/origens').then(function(d){ORIGENS=d.origens}).catch(function(){});
  atualizarNovDot();
  // com os módulos e o usuário carregados: convite pra cadastrar a OAB (só admin, só se ainda não tem)
  Promise.all([carregarModulos(),carregarEu()]).then(function(){setTimeout(oferecerOab,1300);carregarOperacional();carregarChecklist();carregarAudiencias()}); // o Painel foi desenhado antes de saber quem entrou: refaz a faixa do escritório
  atualizarBadgeIntim();
  irPara('painel');
  // tour das novidades: abre sozinho só quando muda versão GRANDE (x.y) —
  // ajuste pequeno (x.y.Z) não interrompe ninguém
  var vMM=function(v){return String(v||'').split('.').slice(0,2).join('.')};
  if(vMM(localStorage.getItem('crm_tour_visto'))!==vMM(VERSAO))setTimeout(iniciarTour,900);
}
function atualizarNovDot(){
  var d=document.getElementById('novDot');
  if(d)d.classList.toggle('hidden',localStorage.getItem('crm_nov_visto')===VERSAO);
}
// ---------- tema claro/escuro ----------
var SVGSOL='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
var SVGLUA='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
function aplicarTema(){
  var claro=(localStorage.getItem('crm_tema')||'escuro')==='claro';
  document.body.classList.toggle('claro',claro);
  var b=document.getElementById('temaBt');
  if(b)b.innerHTML=claro?SVGLUA:SVGSOL; // mostra o tema pra onde o clique leva
}
function alternarTema(){
  var claro=(localStorage.getItem('crm_tema')||'escuro')==='claro';
  localStorage.setItem('crm_tema',claro?'escuro':'claro');
  aplicarTema();
}
aplicarTema();
// ---------- perfil (foto + nome) ----------
var FOTO_TMP=null;
function pintarAvatar(el,foto,inicial){
  if(!el)return;
  if(foto){el.style.backgroundImage='url('+foto+')';el.textContent=''}
  else{el.style.backgroundImage='';el.textContent=(inicial||'H').charAt(0).toUpperCase()}
}
function pintarPerfil(){
  document.getElementById('uNome').textContent=localStorage.getItem('crm_nome')||'';
  document.getElementById('uEsc').textContent=localStorage.getItem('crm_esc')||'';
  var ini=(localStorage.getItem('crm_esc')||localStorage.getItem('crm_nome')||'H').trim();
  pintarAvatar(document.getElementById('uAva'),localStorage.getItem('crm_foto'),ini);
}
function modalPerfil(){
  FOTO_TMP=null;
  var ini=(localStorage.getItem('crm_esc')||localStorage.getItem('crm_nome')||'H').trim();
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Meu perfil</h3>'+
  '<div class="ava" id="pf_prev"></div>'+
  '<label style="text-align:center;cursor:pointer;color:var(--dourado);display:block">Trocar foto (sua foto ou a logo do escritório)'+
  '<input type="file" accept="image/*" style="display:none" onchange="trocarFoto(event)"/></label>'+
  '<label>Seu nome</label><input id="pf_nome" value="'+esc(localStorage.getItem('crm_nome')||'')+'"/>'+
  '<label>Seu WhatsApp (com DDD)</label><input id="pf_tel" inputmode="tel" placeholder="(82) 99999-8888"/>'+
  '<p class="mini" style="margin:4px 0 0">Serve pra te colocar nos grupos de WhatsApp dos casos. Só o sistema usa.</p>'+
  '<div class="erroMsg" id="pf_erro"></div>'+
  '<div class="duo" style="margin-top:12px"><button class="btn" onclick="salvarPerfil()">Salvar</button>'+
  '<button class="btn ghost sm" onclick="FOTO_TMP=\\'\\';pintarAvatar(document.getElementById(\\'pf_prev\\'),null,\\''+esc(ini.charAt(0))+'\\')">Remover foto</button></div>'+
  '<hr style="border:none;border-top:1px solid var(--linha);margin:18px 0 10px"/>'+
  '<h3 style="font-size:15px;margin:0 0 6px">🔔 Notificações no celular</h3>'+
  '<div id="pushBox" class="mini">Verificando…</div>'+
  '<button class="btn danger sm" style="width:100%;margin-top:16px" onclick="fecharModal();sair()">Sair da conta</button>';
  abrirModal(h);
  pintarAvatar(document.getElementById('pf_prev'),localStorage.getItem('crm_foto'),ini);
  renderPushBox();
  PF_TEL0=null;
  api('/api/crm/perfil').then(function(p){var t=document.getElementById('pf_tel');if(t&&p){PF_TEL0=String(p.telefone||'');if(!t.value)t.value=PF_TEL0}}).catch(function(){});
}
var PF_TEL0=null;
function trocarFoto(ev){
  var f=ev.target.files&&ev.target.files[0];if(!f)return;
  var rd=new FileReader();
  rd.onload=function(){
    var img=new Image();
    img.onload=function(){
      var c=document.createElement('canvas');c.width=128;c.height=128;
      var s=Math.min(img.width,img.height);
      c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,128,128);
      FOTO_TMP=c.toDataURL('image/jpeg',.85);
      pintarAvatar(document.getElementById('pf_prev'),FOTO_TMP,null);
    };
    img.src=rd.result;
  };
  rd.readAsDataURL(f);
}
function salvarPerfil(){
  var body={nome:document.getElementById('pf_nome').value.trim()};
  if(FOTO_TMP!==null)body.foto=FOTO_TMP||null;
  var tl=document.getElementById('pf_tel');
  // só manda o WhatsApp se o cadastro atual já carregou e a pessoa mudou (não apaga por engano)
  if(tl&&PF_TEL0!==null&&tl.value.replace(/\\D/g,'')!==PF_TEL0.replace(/\\D/g,''))body.telefone=tl.value.trim();
  api('/api/crm/perfil',{method:'PATCH',body:JSON.stringify(body)}).then(function(rp){
    if(body.telefone!==undefined)carregarTime().catch(function(){});
    if(rp&&rp.telefoneSalvo===false)setTimeout(function(){toast('O WhatsApp ainda não pôde ser salvo. Peça pra HENRIQUECER ativar (atualização do banco).','erro')},400);
    if(body.nome)localStorage.setItem('crm_nome',body.nome);
    if(FOTO_TMP===''){localStorage.removeItem('crm_foto')}
    else if(FOTO_TMP)localStorage.setItem('crm_foto',FOTO_TMP);
    pintarPerfil();fecharModal();toast('Perfil atualizado');
  }).catch(function(e){document.getElementById('pf_erro').textContent='Erro: '+e.message});
}
// ---------- comentários (demandas e leads) ----------
function cmtHtml(alvo,id){
  return '<h3 style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin:16px 0 4px">Comentários da equipe</h3>'+
    '<div id="cmtLista" class="mini">Carregando…</div>'+
    '<div class="cmtform"><input id="cmtTxt" placeholder="Escreva um comentário… use @nome pra avisar um colega" onkeydown="if(event.key===\\'Enter\\')enviarComentario(\\''+alvo+'\\',\\''+id+'\\')"/>'+
    '<button class="btn sm" onclick="enviarComentario(\\''+alvo+'\\',\\''+id+'\\')">Enviar</button></div>';
}
function carregarComentarios(alvo,id){
  api('/api/crm/comentarios?'+alvo+'_id='+id).then(function(d){
    var box=document.getElementById('cmtLista');if(!box)return;
    if(!d.comentarios.length){box.innerHTML='<i>Nenhum comentário ainda — o histórico da equipe fica aqui.</i>';return}
    box.innerHTML=d.comentarios.map(function(c){
      var q=new Date(c.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
      var meu=c.autor_id?c.autor_id===EU.id:(c.autor===(localStorage.getItem('crm_nome')||''));
      var apaga=(meu||EU.admin)?'<button class="bico cmtx" title="Apagar comentário" onclick="apagarComentario(\\''+c.id+'\\',\\''+alvo+'\\',\\''+id+'\\')">'+ic('x',12)+'</button>':'';
      return '<div class="cmt">'+apaga+'<b>'+esc(c.autor||'—')+'</b><small>'+q+'</small><p>'+esc(c.texto)+'</p></div>'}).join('');
  }).catch(function(e){var box=document.getElementById('cmtLista');if(box)box.innerHTML='<i>'+esc(e.message)+'</i>'});
}
function apagarComentario(cid,alvo,id){
  if(!confirm('Apagar este comentário?'))return;
  api('/api/crm/comentarios/'+encodeURIComponent(cid),{method:'DELETE'})
    .then(function(){toast('Comentário apagado');carregarComentarios(alvo,id)}).catch(function(e){toast(e.message,'erro')});
}
function enviarComentario(alvo,id){
  var inp=document.getElementById('cmtTxt');
  var t=(inp.value||'').trim();if(!t)return;
  var body={texto:t};body[alvo+'_id']=id;
  inp.value='';
  api('/api/crm/comentarios',{method:'POST',body:JSON.stringify(body)})
    .then(function(){carregarComentarios(alvo,id)})
    .catch(function(e){toast(e.message,'erro')});
}
function irPara(v){
  if(!fecharFichaConv(1))return;
  document.querySelectorAll('aside .mi').forEach(function(b){b.classList.toggle('on',b.dataset.v===v)});
  var mm=document.querySelector('aside .mmais');if(mm){var dentro=document.querySelector('aside .mi.mx[data-v="'+v+'"]');mm.classList.toggle('on',!!dentro)}
  INTIM_PG=v==='intimacoes';
  ['painel','funil','leads','casos','intimacoes','inpi','conversas','agenda','demandas','financeiro','modulos','equipe','suporte','novidades'].forEach(function(x){document.getElementById('vw-'+x).classList.toggle('hidden',x!==v)});
  if(v!=='casos')CASO=null;
  if(v==='painel')renderPainel(7);
  if(v==='funil')carregarLeads().then(renderFunil);
  if(v==='leads')carregarLeads().then(renderLeads);
  if(v==='casos')carregarLeads().then(renderCasos);
  if(v==='intimacoes')carregarLeads().then(renderIntimPg);
  if(v==='inpi')renderInpi();
  if(v==='modulos')renderModulos();
  if(v==='equipe')renderEquipe();
  if(v==='conversas')carregarLeads().then(renderConversas);
  if(v==='agenda')renderAgenda();
  if(v==='demandas')carregarDemandas();
  if(v==='financeiro')carregarLeads().then(carregarFinanceiro);
  if(v==='suporte')renderSuporte();
  if(v==='novidades')renderNovidades();
  checarAvisos();
}

// ---------- barra lateral: recolher (computador) e "Mais" (celular) ----------
function alternarBarra(){
  var on=!document.body.classList.contains('sbmini');
  document.body.classList.toggle('sbmini',on);
  try{localStorage.setItem('crm_sbmini',on?'1':'0')}catch(e){}
  var b=document.querySelector('.mrecolhe');if(b){b.title=on?'Abrir barra lateral':'Recolher barra lateral';var t=b.querySelector('.mtx');if(t)t.textContent=on?'Abrir barra':'Recolher barra'}
}
try{if(localStorage.getItem('crm_sbmini')==='1')document.body.classList.add('sbmini')}catch(e){}
function abrirMais(){
  var itens=[].slice.call(document.querySelectorAll('aside .mi.mx')).filter(function(b){return !b.classList.contains('hidden')});
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Mais</h3><div class="maisgrid">'+
    itens.map(function(b){
      var sv=b.querySelector('svg');var badge=b.querySelector('.mibadge:not(.hidden),.novdot:not(.hidden)');
      return '<button onclick="fecharModal();irPara(\\''+b.dataset.v+'\\')">'+(sv?sv.outerHTML:'')+'<span>'+esc(b.title||b.dataset.v)+'</span>'+(badge?'<span class="mibadge">•</span>':'')+'</button>'}).join('')+'</div>';
  abrirModal(h);
}
// ---------- avisos (sininho): menções @ + resposta do suporte ----------
var AV={n:0,sup:0,t:0};
var NOTIFS=[];
function pintarAvisos(){
  var b=document.getElementById('notifN');
  if(b){b.textContent=AV.n>9?'9+':AV.n;b.classList.toggle('hidden',!AV.n)}
  var s=document.getElementById('supDot');
  if(s)s.classList.toggle('hidden',!AV.sup);
}
function checarAvisos(force){
  if(!force&&Date.now()-AV.t<45000)return;
  AV.t=Date.now();
  api('/api/crm/notificacoes').then(function(d){
    if(!d||d.pendenteMigracao)return;
    AV.n=d.novas||0;AV.sup=d.suporte_novas||0;
    NOTIFS=d.notificacoes||[];
    pintarAvisos();
  }).catch(function(){});
}
function abrirNotifs(){
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+SBELL+' Avisos</h3>';
  if(!NOTIFS.length){
    h+='<p class="mini" style="margin-top:10px;line-height:1.6">Nada por aqui ainda. Quando alguém da equipe te mencionar num comentário usando <b>@seunome</b>, o aviso aparece aqui com atalho direto pro lead ou demanda.</p>';
  }else{
    h+='<div style="max-height:52vh;overflow:auto;margin-top:6px">';
    NOTIFS.forEach(function(n){
      h+='<div class="cmt" style="'+(n.lida?'opacity:.55;':'')+(n.link_id?'cursor:pointer':'')+'"'+
        (n.link_id?' onclick="abrirAviso(\\''+esc(n.link_tipo||'')+'\\',\\''+esc(n.link_id)+'\\')"':'')+'>'+
        '<b>'+esc(n.autor||'Equipe')+'</b><small>'+new Date(n.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'</small>'+
        '<p>'+esc(n.texto)+'</p></div>';
    });
    h+='</div>';
  }
  abrirModal(h);
  if(AV.n){
    api('/api/crm/notificacoes/lidas',{method:'POST'}).then(function(){
      AV.n=0;NOTIFS.forEach(function(n){n.lida=true});pintarAvisos();
    }).catch(function(){});
  }
}
var DEM_ABRIR=null;
function abrirAviso(tipo,id){
  fecharModal();
  if(tipo==='lead'){
    if(LEADS.length)abrirLead(id);
    else carregarLeads().then(function(){abrirLead(id)});
  }else if(tipo==='demanda'){
    DEM_ABRIR=id;irPara('demandas');
  }
}
// ---------- aba Suporte (canal direto com a HENRIQUECER + sugestões) ----------
var SUP={aba:'chat'};
function renderSuporte(){
  var el=document.getElementById('vw-suporte');
  var cab='<div class="row"><h2>Suporte HENRIQUECER</h2><div class="vsw">'+
    '<button class="'+(SUP.aba==='chat'?'on':'')+'" onclick="SUP.aba=\\'chat\\';renderSuporte()">Chat</button>'+
    '<button class="'+(SUP.aba==='sug'?'on':'')+'" onclick="SUP.aba=\\'sug\\';renderSuporte()">Sugestões</button></div></div>';
  if(SUP.aba==='sug'){
    var h=cab+'<div class="card" style="max-width:640px"><h3>Compartilhe sua sugestão</h3>'+
      '<p class="mini" style="margin:0 0 4px">Conte o que ajudaria no dia a dia do escritório — a equipe HENRIQUECER lê todas e você acompanha o status aqui.</p>'+
      '<label>Tipo</label><select id="sgTipo">'+
        '<option value="crm">Melhoria no CRM</option><option value="juria">Júria / atendimento</option>'+
        '<option value="nova_funcao">Função nova</option><option value="outro" selected>Outro</option></select>'+
      '<label>Sua sugestão</label><textarea id="sgTexto" rows="4" placeholder="Ex.: seria ótimo poder marcar uma demanda como urgente…"></textarea>'+
      '<div class="mini" style="margin-top:4px">Mínimo de 10 caracteres.</div>'+
      '<div class="erroMsg" id="sgErr"></div>'+
      '<button class="btn" id="sgBt" style="margin-top:10px" onclick="enviarSugestao()">Enviar sugestão</button></div>'+
      '<div id="sgLista" style="margin-top:16px;max-width:640px"><div class="mini">Carregando suas sugestões…</div></div>';
    el.innerHTML=h;
    carregarSugestoes();
    return;
  }
  el.innerHTML=cab+
   '<p class="mini" style="margin:0 0 12px">Canal direto com a equipe que cuida do seu sistema — dúvidas, ajustes e pedidos, sem sair do CRM. Quando responderem, a bolinha acende aqui na aba.</p>'+
   '<div class="card" style="max-width:680px;display:flex;flex-direction:column;height:58vh;min-height:360px;padding:0;overflow:hidden">'+
   '<div id="supMsgs" style="flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:8px"><div class="mini">Carregando…</div></div>'+
   '<div style="display:flex;gap:8px;padding:10px;border-top:1px solid var(--linha)">'+
   '<input id="supTx" placeholder="Escreva pra equipe HENRIQUECER…" onkeydown="if(event.key===\\'Enter\\')enviarSuporte()"/>'+
   '<button class="btn" onclick="enviarSuporte()">Enviar</button></div></div>';
  carregarSuporte();
}
function carregarSuporte(){
  api('/api/crm/suporte').then(function(d){
    var bx=document.getElementById('supMsgs');if(!bx)return;
    AV.sup=0;pintarAvisos();
    if(d&&d.pendenteMigracao){bx.innerHTML='<div class="mini">O canal de suporte está sendo preparado pra este escritório — enquanto isso, fale com a HENRIQUECER pelo WhatsApp.</div>';return}
    var ms=(d&&d.mensagens)||[];
    if(!ms.length){bx.innerHTML='<div class="mini">Nenhuma mensagem ainda. Manda a primeira — a equipe HENRIQUECER responde por aqui. 💛</div>';return}
    bx.innerHTML=ms.map(function(m){
      var minha=m.autor==='escritorio';
      return '<div class="balao '+(minha?'ia':'lead')+'" style="align-self:'+(minha?'flex-end':'flex-start')+'">'+renderMsg(m.texto)+
        '<small>'+(minha?esc(m.autor_nome||'Você'):'HENRIQUECER')+' · '+new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'</small></div>';
    }).join('');
    bx.scrollTop=bx.scrollHeight;
  }).catch(function(){var bx=document.getElementById('supMsgs');if(bx)bx.innerHTML='<div class="mini">Não consegui carregar — tenta de novo.</div>'});
}
function enviarSuporte(){
  var inp=document.getElementById('supTx');
  var t=(inp&&inp.value||'').trim();if(!t)return;
  api('/api/crm/suporte',{method:'POST',body:JSON.stringify({texto:t})})
    .then(function(){if(inp)inp.value='';carregarSuporte()})
    .catch(function(e){toast(e.message,'erro')});
}
var NV={aba:'nov'};
function renderNovidades(){
  localStorage.setItem('crm_nov_visto',VERSAO);
  atualizarNovDot();
  var el=document.getElementById('vw-novidades');
  var h='<div class="row"><h2>Novidades</h2><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'+
    '<button class="btn ghost sm" onclick="iniciarTour()">Rever o tour</button><span class="chip">v'+VERSAO+'</span></div></div>';
  h+='<p class="mini" style="margin:0 0 14px">Tudo o que o seu CRM ganhou de novo, atualização por atualização. Pra sugerir melhorias, use a aba Suporte → Sugestões.</p>';
  NOVIDADES.forEach(function(n){
    h+='<div class="card" style="margin-bottom:12px"><h3>v'+n.v+' — '+esc(n.titulo)+' <small>· '+n.data+'</small></h3><ul class="novlist">';
    n.itens.forEach(function(i){h+='<li>'+esc(i)+'</li>'});
    h+='</ul></div>'});
  el.innerHTML=h;
}
var SG_ROTULOS={recebida:['Recebida','pendente'],em_analise:['Em análise','pendente'],feita:['Feita ✓','pago'],descartada:['Arquivada','']};
function carregarSugestoes(){
  api('/api/crm/sugestoes').then(function(d){
    var bx=document.getElementById('sgLista');if(!bx)return;
    var lista=(d&&d.sugestoes)||[];
    if(!lista.length){bx.innerHTML=vz('Você ainda não enviou sugestões','A primeira ideia que mudar o CRM pode ser a sua. 😉');return}
    var h='<h3 style="font-size:13px;margin:0 0 10px">Minhas sugestões</h3>';
    lista.forEach(function(s){
      var r=SG_ROTULOS[s.status]||SG_ROTULOS.recebida;
      h+='<div class="card" style="margin-bottom:10px;padding:13px 15px">'+
        '<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap">'+
        '<span class="stp '+r[1]+'">'+r[0]+'</span>'+
        '<span class="mini">'+new Date(s.created_at).toLocaleDateString('pt-BR')+'</span></div>'+
        '<p style="margin:8px 0 0;font-size:13px;white-space:pre-wrap">'+esc(s.texto)+'</p>'+
        (s.resposta?'<div class="pop" style="margin:10px 0 0"><b>Resposta da HENRIQUECER:</b> '+esc(s.resposta)+'</div>':'')+
        '</div>';
    });
    bx.innerHTML=h;
  }).catch(function(){var bx=document.getElementById('sgLista');if(bx)bx.innerHTML='<div class="mini">Não consegui carregar suas sugestões.</div>'});
}
function enviarSugestao(){
  var t=((document.getElementById('sgTexto')||{}).value||'').trim();
  var tipo=((document.getElementById('sgTipo')||{}).value)||'outro';
  var err=document.getElementById('sgErr');var bt=document.getElementById('sgBt');
  if(t.length<10){if(err)err.textContent='Conte um pouco mais — mínimo de 10 caracteres.';return}
  if(bt){bt.disabled=true;bt.textContent='Enviando…'}
  api('/api/crm/sugestoes',{method:'POST',body:JSON.stringify({tipo:tipo,texto:t})})
    .then(function(){
      if(bt){bt.disabled=false;bt.textContent='Enviar sugestão'}
      var tx=document.getElementById('sgTexto');if(tx)tx.value='';
      toast('Sugestão enviada — obrigado! 💛');
      carregarSugestoes();
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Enviar sugestão'}if(err)err.textContent=e.message});
}
function carregarLeads(){return api('/api/crm/leads').then(function(d){LEADS=d.leads;TRANSF=!!d.transferir;return LEADS})}
// ---------- transferir o atendimento de um lead pra uma pessoa da equipe (ou devolver) ----------
// TRANSF: o escritório já tem o recurso? (vem junto da lista de leads; antes do SQL, nada aparece)
var TRANSF=false,TRANSF_SEL='';
function atendenteHtml(l){
  if(!l||!l.atendente_id)return '';
  return '<div class="atcom">'+ic('lock',12)+' Atendimento com <b>'+esc(l.atendente_id===euId()?'você':(l.atendente_nome||'outra pessoa'))+'</b>'+(l.atendimento_com_outro?' — a conversa aparece só pra essa pessoa e pro administrador':'')+'</div>';
}
function btTransferirHd(l){
  if(!TRANSF||!podeConv()||!l||!l.conversation_id)return '';
  var com=l.atendente_id?(l.atendente_id===euId()?'Com você':'Com '+String(l.atendente_nome||'outra pessoa').split(/\\s+/)[0]):'';
  return '<button class="wagrbt wfechbt'+(com?' on':'')+'" id="wtransfBt" onclick="modalTransferir(\\''+l.id+'\\')" title="'+(com?'Este atendimento está com uma pessoa da equipe. Clique pra devolver ou passar pra outra':'Passar este atendimento pra uma pessoa da equipe')+'">'+ic('users',14)+'<span class="wtx">'+esc(com||'Transferir')+'</span></button>';
}
function modalTransferir(id){
  var l=LEADS.find(function(x){return x.id===id});if(!l)return;
  var abre=function(){
    TRANSF_SEL='';
    var outros=TIME.filter(function(m){return m.id!==l.atendente_id});
    var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('users')+' Transferir atendimento</h3>'+
      '<p class="mini">'+esc(l.nome||'Este lead')+': enquanto o atendimento estiver com uma pessoa, <b>só ela e o administrador</b> veem e respondem esta conversa. O lead continua no funil pra todo mundo.</p>';
    if(l.atendente_id)h+='<div class="pop" style="margin:10px 0"><b>Hoje está com '+esc(l.atendente_id===euId()?'você':(l.atendente_nome||'outra pessoa'))+'</b>'+(l.atendente_desde?' desde '+new Date(l.atendente_desde).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):'')+(l.atendente_por?' (passado por '+esc(l.atendente_por)+')':'')+'.'+
      '<div style="margin-top:8px"><button class="btn ghost sm" id="tr_dev" onclick="salvarTransferir(\\''+id+'\\',null)">Devolver pra equipe (todos voltam a ver)</button></div></div>';
    h+='<label>'+(l.atendente_id?'Ou passar pra outra pessoa':'Passar pra quem')+'</label>';
    if(!outros.length)h+='<p class="mini">Não há outra pessoa na equipe. Convide alguém em <b>Equipe</b>.</p>';
    else h+='<div class="pqwrap" id="tr_pq">'+outros.map(function(m){return '<button type="button" class="pq" data-id="'+m.id+'" onclick="escolherTransferir(\\''+m.id+'\\')">'+esc(String(m.nome||'').split(/\\s+/).slice(0,2).join(' '))+(m.id===euId()?' (eu)':'')+'</button>'}).join('')+'</div>';
    h+='<p class="mini hidden" id="tr_av" style="margin-top:8px"></p><div class="erroMsg" id="tr_erro"></div>'+
      '<button class="btn" style="width:100%;margin-top:10px" id="tr_bt" disabled onclick="salvarTransferir(\\''+id+'\\',TRANSF_SEL)">Transferir</button>';
    abrirModal(h);
  };
  if(TIME.length)abre();else carregarTime().then(abre).catch(abre);
}
function escolherTransferir(uid){
  TRANSF_SEL=uid;MODAL_MEXEU=true;
  document.querySelectorAll('#tr_pq .pq').forEach(function(b){b.classList.toggle('on',b.dataset.id===uid)});
  var bt=document.getElementById('tr_bt');if(bt)bt.disabled=false;
  var av=document.getElementById('tr_av');
  if(av){var some=uid!==euId()&&!(EU&&EU.admin);av.textContent=some?'Depois de transferir, esta conversa sai da sua lista. Quem recebe (ou o administrador) pode devolver.':'';av.classList.toggle('hidden',!some)}
}
function salvarTransferir(id,uid){
  var er=document.getElementById('tr_erro'),bt=document.getElementById(uid?'tr_bt':'tr_dev');
  if(bt){if(bt.disabled)return;bt.disabled=true}
  api('/api/crm/leads/'+id+'/atendente',{method:'POST',body:JSON.stringify({usuario_id:uid||null})})
    .then(function(d){
      fecharModal();toast(uid?'Atendimento transferido para '+(d.atendente_nome||'a pessoa escolhida'):'Atendimento devolvido pra equipe');
      return carregarLeads().then(function(){
        var l=LEADS.find(function(x){return x.id===id});
        // se a conversa saiu da minha lista, fecha a que estava aberta
        if(CHAT_ATUAL===id&&(!l||!l.conversation_id)){CHAT_ATUAL=null;if(document.getElementById('vw-conversas')&&!document.getElementById('vw-conversas').classList.contains('hidden'))renderConversas()}
        else if(CHAT_ATUAL===id)abrirChat(id);
        var f=document.getElementById('vw-funil');if(f&&!f.classList.contains('hidden'))renderFunil();
      });
    })
    .catch(function(e){if(bt)bt.disabled=false;if(er)er.textContent=e.message});
}

// ---------- 🔍 Busca global (Ctrl+K): lead, cliente, demanda, compromisso ----------
var BUSCA={aberta:false,cache:null,t:0,sel:0,res:[]};
function normB(t){return String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()}
function abrirBusca(){
  var ov=document.getElementById('bskOv');
  if(!ov){
    ov=document.createElement('div');ov.id='bskOv';ov.className='bsk hidden';
    ov.innerHTML='<div class="bskbox" onclick="event.stopPropagation()">'+
      '<input id="bskIn" placeholder="Busque lead, cliente, demanda ou compromisso…" autocomplete="off" oninput="filtrarBusca()" onkeydown="teclaBusca(event)"/>'+
      '<div class="bskres" id="bskRes"></div>'+
      '<div class="bskdica"><span>↑↓ navega</span><span>Enter abre</span><span>Esc fecha</span></div></div>';
    ov.onclick=fecharBusca;
    document.body.appendChild(ov);
  }
  ov.classList.remove('hidden');BUSCA.aberta=true;BUSCA.sel=0;
  var inp=document.getElementById('bskIn');inp.value='';inp.focus();
  document.getElementById('bskRes').innerHTML='<div class="mini" style="padding:16px 18px">Carregando…</div>';
  var agora=Date.now();
  var pronto=function(){filtrarBusca()};
  if(BUSCA.cache&&agora-BUSCA.t<60000){pronto();return}
  Promise.all([
    carregarLeads().catch(function(){return []}),
    api('/api/crm/demandas').then(function(d){return d.demandas||[]}).catch(function(){return []}),
    api('/api/crm/eventos').then(function(d){return d.eventos||[]}).catch(function(){return []})
  ]).then(function(r){BUSCA.cache={leads:r[0]||LEADS||[],demandas:r[1],eventos:r[2]};BUSCA.t=Date.now();pronto()});
}
function fecharBusca(){var ov=document.getElementById('bskOv');if(ov)ov.classList.add('hidden');BUSCA.aberta=false}
function filtrarBusca(){
  var q=normB((document.getElementById('bskIn')||{}).value||'').trim();
  var c=BUSCA.cache||{leads:[],demandas:[],eventos:[]};
  var res=[];
  var bate=function(tx){return !q||normB(tx).indexOf(q)>-1};
  (c.leads||[]).forEach(function(l){
    var cv=l.conversations||{};
    if(bate((l.nome||'')+' '+(cv.nome_contato||'')+' '+(cv.contato||'')+' '+(l.area_juridica||''))){
      var fechado=l.etapa==='fechado';
      res.push({g:fechado?'Clientes / Casos':'Leads',ico:ic(fechado?'folder':'user'),t:l.nome||cv.nome_contato||'(sem nome)',
        s:(l.area_juridica||'')+(cv.contato?' · '+cv.contato:''),
        acao:fechado?function(){fecharBusca();irPara('casos');setTimeout(function(){abrirCaso(l.id)},350)}
                    :function(){fecharBusca();abrirLead(l.id)}});
    }
  });
  (c.demandas||[]).forEach(function(d){
    if(bate((d.titulo||'')+' '+(d.responsavel||'')+' '+((d.leads||{}).nome||''))){
      res.push({g:'Demandas',ico:ic(d.status==='concluida'?'check':'task'),t:d.titulo||'(sem título)',
        s:(d.responsavel?d.responsavel+' · ':'')+(d.prazo?'prazo '+String(d.prazo).slice(8,10)+'/'+String(d.prazo).slice(5,7):'sem prazo'),
        acao:function(){fecharBusca();DEM_ABRIR=d.id;irPara('demandas')}});
    }
  });
  (c.eventos||[]).forEach(function(e){
    if(bate((e.titulo||'')+' '+(e.local||''))){
      res.push({g:'Agenda',ico:ic(e.tipo==='audiencia'?'scale':e.tipo==='followup'?'rpt':'cal'),t:e.titulo||'(sem título)',
        s:new Date(e.inicio).toLocaleDateString('pt-BR')+' '+new Date(e.inicio).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+(e.local?' · '+e.local:''),
        acao:function(){fecharBusca();irPara('agenda');setTimeout(function(){try{abrirEvento(e.id)}catch(x){}},450)}});
    }
  });
  res=res.slice(0,30);BUSCA.res=res;BUSCA.sel=0;
  var box=document.getElementById('bskRes');if(!box)return;
  if(!res.length){box.innerHTML='<div class="mini" style="padding:16px 18px">'+(q?'Nada encontrado pra "'+esc(q)+'".':'Digite pra buscar em leads, casos, demandas e agenda.')+'</div>';return}
  var h='';var gAnt='';
  res.forEach(function(r,i){
    if(r.g!==gAnt){h+='<div class="bskg">'+r.g+'</div>';gAnt=r.g}
    h+='<div class="bski'+(i===BUSCA.sel?' on':'')+'" data-i="'+i+'" onclick="BUSCA.res['+i+'].acao()"><span class="bic">'+r.ico+'</span><div class="btx"><b>'+esc(r.t)+'</b><small>'+esc(r.s)+'</small></div></div>';
  });
  box.innerHTML=h;
}
function teclaBusca(ev){
  if(ev.key==='Escape'){fecharBusca();return}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
    ev.preventDefault();
    var n=BUSCA.res.length;if(!n)return;
    BUSCA.sel=(BUSCA.sel+(ev.key==='ArrowDown'?1:-1)+n)%n;
    var box=document.getElementById('bskRes');
    box.querySelectorAll('.bski').forEach(function(el){el.classList.toggle('on',Number(el.dataset.i)===BUSCA.sel)});
    var on=box.querySelector('.bski.on');if(on)on.scrollIntoView({block:'nearest'});
    return;
  }
  if(ev.key==='Enter'){var r=BUSCA.res[BUSCA.sel];if(r)r.acao()}
}
document.addEventListener('keydown',function(ev){
  if((ev.ctrlKey||ev.metaKey)&&(ev.key==='k'||ev.key==='K')){
    var app=document.getElementById('telaApp');
    if(app&&!app.classList.contains('hidden')){ev.preventDefault();if(BUSCA.aberta)fecharBusca();else abrirBusca()}
  }
  // Esc fecha a janela aberta (sem atrapalhar a busca, que trata o próprio Esc)
  if(ev.key==='Escape'&&!(typeof BUSCA!=='undefined'&&BUSCA.aberta)){var md=document.getElementById('modal');if(md&&md.innerHTML)fecharModalX()}
});
// Mensagem com anexo salvo: extrai o [arquivo:...] e vira botão de download
function renderMsg(content){
  var audioPath=null;var ma=String(content||'').match(/\\[audio:([A-Za-z0-9._\\/-]{1,200})\\]/);
  if(ma){audioPath=ma[1];content=String(content).replace(ma[0],'').trim()}
  var path=null;var m=String(content||'').match(/\\[arquivo:([A-Za-z0-9._\\/-]{1,200})\\]/);
  if(m){path=m[1];content=String(content).replace(m[0],'').trim()}
  var h=esc(content);
  // formatação leve estilo WhatsApp: *negrito* e quebras de linha
  h=h.replace(/\\*([^*\\n]{1,120}?)\\*/g,'<b>$1</b>').replace(/\\n/g,'<br/>');
  if(audioPath)h+=(content?'<br/>':'')+'<button class="waudbt" onclick="tocarAudioChat(this,\\''+esc(audioPath)+'\\')"><span>▶</span> Ouvir áudio</button>';
  if(path)h+=(content?'<br/>':'')+'<button class="btn ghost sm" style="margin-top:6px" onclick="baixarAnexo(\\''+esc(path)+'\\')">'+ic('down',13)+' Baixar anexo</button>';
  return h;
}
// player das mensagens de voz do chat (um por vez; mesmo padrão das rápidas)
var AUDIO_CHAT=null;
function tocarAudioChat(bt,path){
  if(AUDIO_CHAT&&AUDIO_CHAT.path===path){try{AUDIO_CHAT.el.pause()}catch(e){}AUDIO_CHAT=null;bt.firstChild.textContent='▶';return}
  if(AUDIO_CHAT){try{AUDIO_CHAT.el.pause()}catch(e){}if(AUDIO_CHAT.bt)AUDIO_CHAT.bt.firstChild.textContent='▶';AUDIO_CHAT=null}
  bt.firstChild.textContent='…';
  fetch('/api/crm/anexo?path='+encodeURIComponent(path),{headers:{'Authorization':'Bearer '+tk()}})
    .then(function(r){if(!r.ok)throw new Error('erro '+r.status);return r.blob()})
    .then(function(b){
      var el=new Audio(URL.createObjectURL(b));
      AUDIO_CHAT={path:path,el:el,bt:bt};
      el.onended=function(){if(AUDIO_CHAT&&AUDIO_CHAT.path===path){AUDIO_CHAT=null;bt.firstChild.textContent='▶'}};
      var pr=el.play();bt.firstChild.textContent='⏸';
      if(pr&&pr.catch)pr.catch(function(){if(AUDIO_CHAT&&AUDIO_CHAT.path===path)AUDIO_CHAT=null;bt.firstChild.textContent='▶';toast('Este aparelho não conseguiu tocar o áudio','erro')});
    })
    .catch(function(e){bt.firstChild.textContent='▶';toast('Não consegui tocar o áudio: '+e.message,'erro')});
}
function baixarAnexo(path){
  fetch('/api/crm/anexo?path='+encodeURIComponent(path),{headers:{'Authorization':'Bearer '+tk()}})
    .then(function(r){if(!r.ok)throw new Error('erro '+r.status);return r.blob()})
    .then(function(b){
      var a=document.createElement('a');
      a.href=URL.createObjectURL(b);
      a.download=path.split('/').pop();
      document.body.appendChild(a);a.click();a.remove();
    })
    .catch(function(e){toast('Não consegui baixar o anexo: '+e.message,'erro')});
}
// esqueleto de carregamento (efeito shimmer)
function skl(){return '<div class="skl" style="height:88px;margin-bottom:12px"></div><div class="skl" style="height:200px;margin-bottom:12px"></div><div class="skl" style="height:120px"></div>'}
// estado vazio com ícone e próximo passo
var SVGVZ='<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>';
function vz(titulo,sub){return '<div class="vazio">'+SVGVZ+'<b>'+esc(titulo)+'</b>'+(sub?'<span class="mini" style="text-align:center;max-width:320px">'+esc(sub)+'</span>':'')+'</div>'}
// números dos KPIs sobem animados
function animarKpis(el){
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  el.querySelectorAll('.kpi .n').forEach(function(n){
    var m=String(n.textContent).match(/^(\\d+)(.*)$/);if(!m)return;
    var alvo=Number(m[1]),suf=m[2]||'';if(!alvo)return;
    var t0=null;
    function passo(t){if(!t0)t0=t;var p=Math.min((t-t0)/550,1);
      n.textContent=Math.round(alvo*(1-Math.pow(1-p,3)))+suf;
      if(p<1)requestAnimationFrame(passo)}
    requestAnimationFrame(passo);
  });
}
// =============== TOUR GUIADO (1x por versão) ===============
var TOUR_I=0;
var TOUR_PASSOS=[
 {t:'Bem-vindo ✨',p:'Seu CRM ganhou funções novas. Este tour de 30 segundos mostra onde está cada coisa — pode pular quando quiser.'},
 {el:'aside .mi[data-v="painel"]',t:'O Painel agora te recebe',p:'Resumo do dia logo na entrada: compromissos de hoje, conversas que precisam de você, parcelas vencendo e demandas no prazo — clique em qualquer item pra ir direto. E os links úteis (PJe, CNPJ, OAB…) ficam a um clique.'},
 {el:'aside .mi[data-v="intimacoes"]',t:'Intimações — página nova',p:'Todas as publicações da sua OAB numa tela só, com busca, filtros e triagem em lote. O número ao lado mostra quantas ainda esperam destino. E o botão "Não é meu" some com publicação de homônimo.'},
 {el:'aside .mi[data-v="modulos"]',t:'Módulos',p:'É por aqui que chegam os próximos módulos, pra ligar só o que o seu escritório usa: cobrança Asaas, aviso de andamento ao cliente e marcas no INPI.'},
 {el:'aside .mi[data-v="conversas"]',t:'Conversas',p:'Um WhatsApp completo: responda por aqui, fixe até 3 conversas no topo, use mensagens rápidas (botão ⚡, com texto, imagem, vídeo e áudio) e veja quem precisa de você no filtro próprio. A aba "Do celular" guarda as conversas de fora da Júria.'},
 {el:'aside .mi[data-v="funil"]',t:'Funil',p:'Arraste os leads entre as etapas — as duas primeiras a Júria move sozinha. Pra mover sem arrastar (ótimo no celular), abra o lead e use "Mover etapa".'},
 {el:'aside .mi[data-v="casos"]',t:'Casos — a pasta do cliente',p:'Todo cliente fechado vira uma pasta viva: contrato, parcelas, compromissos, demandas, documentos e anotações num lugar só. E com o número do processo salvo, o radar avisa quando ele se movimentar (consulta pública do CNJ). ⚖️'},
 {el:'aside .mi[data-v="agenda"]',t:'Agenda',p:'Reuniões e follow-ups com cores: dourado é pendente, verde realizada, vermelho não compareceu. Dá pra adiar com o botão "+1 dia" e agendar direto do cabeçalho de qualquer conversa.'},
 {el:'aside .mi[data-v="financeiro"]',t:'Financeiro',p:'Parcelas dos honorários com status pago, pendente e atrasado — e o botão 💬 Cobrar envia a cobrança educada pelo WhatsApp com um clique. Os contratos fechados ficam listados aqui também.'},
 {el:'aside .mi[data-v="suporte"]',t:'Suporte HENRIQUECER',p:'Canal direto com a equipe que cuida do seu sistema — chat e caixa de sugestões num lugar só. E nos comentários, mencione um colega com @nome: o sininho no topo avisa quem foi citado.'},
 {t:'É isso! 💛',p:'Tudo o que mudou fica registrado na aba Novidades — e este tour pode ser revisto por lá quando quiser.'}
];
function iniciarTour(){
  fecharModal();TOUR_I=0;
  var ov=document.createElement('div');ov.className='tourov';ov.id='tourOv';
  var ring=document.createElement('div');ring.className='tourring hidden';ring.id='tourRing';
  var card=document.createElement('div');card.className='tourcard';card.id='tourCard';
  document.body.appendChild(ov);document.body.appendChild(ring);document.body.appendChild(card);
  tourPasso(0);
}
function fecharTour(){
  localStorage.setItem('crm_tour_visto',VERSAO);
  ['tourOv','tourRing','tourCard'].forEach(function(i){var e=document.getElementById(i);if(e)e.remove()});
  setTimeout(oferecerOab,700); // terminou o tour: agora sim o convite da OAB, se couber
}
function tourPasso(i){
  if(i<0||i>=TOUR_PASSOS.length){fecharTour();return}
  TOUR_I=i;
  var ps=TOUR_PASSOS[i];
  var card=document.getElementById('tourCard');var ring=document.getElementById('tourRing');
  if(!card||!ring)return;
  var dots=TOUR_PASSOS.map(function(_,j){return '<i class="'+(j===i?'on':'')+'"></i>'}).join('');
  card.innerHTML='<b>'+ps.t+'</b><p>'+ps.p+'</p>'+
    '<div class="trfoot"><span class="trdots">'+dots+'</span>'+
    '<button class="btn ghost sm" onclick="fecharTour()">Pular</button>'+
    '<button class="btn sm" onclick="tourPasso('+(i+1)+')">'+(i===TOUR_PASSOS.length-1?'Começar a usar':'Próximo')+'</button></div>';
  var alvo=ps.el?document.querySelector(ps.el):null;
  if(alvo&&!alvo.offsetParent)alvo=document.querySelector('aside .mmais'); // no celular o item mora dentro do "Mais"
  var mobile=window.innerWidth<=760;
  if(alvo){
    var r=alvo.getBoundingClientRect();
    ring.classList.remove('hidden');
    ring.style.left=(r.left-5)+'px';ring.style.top=(r.top-5)+'px';
    ring.style.width=(r.width+10)+'px';ring.style.height=(r.height+10)+'px';
    if(mobile){
      try{alvo.scrollIntoView({inline:'center',block:'nearest'})}catch(e){}
      var r2=alvo.getBoundingClientRect();
      ring.style.left=(r2.left-5)+'px';ring.style.top=(r2.top-5)+'px';
      card.style.left='12px';card.style.right='12px';card.style.width='auto';
      card.style.top='auto';card.style.bottom='112px';card.style.transform='none';
    }else{
      card.style.right='auto';card.style.bottom='auto';card.style.width='';
      var cl=r.right+16;var ct=Math.max(16,Math.min(r.top-10,window.innerHeight-230));
      card.style.left=cl+'px';card.style.top=ct+'px';card.style.transform='none';
    }
  }else{
    ring.classList.add('hidden');
    card.style.left='50%';card.style.top='50%';card.style.right='auto';card.style.bottom='auto';
    card.style.transform='translate(-50%,-50%)';card.style.width='';
  }
}
// toast — feedback de sucesso/erro sem travar a tela
function toast(msg,tipo){
  var c=document.getElementById('toasts');if(!c){alert(msg);return}
  var t=document.createElement('div');t.className='toast '+(tipo==='erro'?'erro':'ok');
  t.innerHTML='<span class="tic">'+(tipo==='erro'?'✕':'✓')+'</span><span>'+esc(msg)+'</span>';
  c.appendChild(t);
  setTimeout(function(){t.classList.add('some');setTimeout(function(){t.remove()},260)},tipo==='erro'?4500:2600);
}
// Janelas: formulário só fecha no X (ou Esc). Clicar fora não fecha mais janela com campo pra preencher —
// era fácil perder uma tarefa pela metade com um clique sem querer. Se a pessoa já mexeu em algum campo,
// o X pergunta antes de jogar fora. Janela só de consulta ou de menu (sem campo) continua fechando ao clicar fora.
var MODAL_SUJO=false,MODAL_MEXEU=false,MODAL_PERGUNTA='';
// algum campo está diferente de como a janela abriu? (comentário já enviado volta a ficar vazio e não conta)
function modalMudou(){
  var m=document.querySelector('#modal .modal');if(!m)return false;
  var cs=m.querySelectorAll('input,textarea,select');
  for(var i=0;i<cs.length;i++){var c=cs[i];
    if(c.disabled||c.readOnly||c.type==='hidden')continue;
    if(c.tagName==='SELECT'){var d=0;for(var j=0;j<c.options.length;j++)if(c.options[j].defaultSelected){d=j;break}if(c.selectedIndex!==d)return true}
    else if(c.type==='checkbox'||c.type==='radio'){if(c.checked!==c.defaultChecked)return true}
    else if(c.value!==c.defaultValue)return true;
  }
  return false;
}
// o que a janela mostra agora passa a ser o "original" (formulário que já abre preenchido pelo sistema)
function modalBase(){
  MODAL_SUJO=false;MODAL_MEXEU=false;
  var m=document.querySelector('#modal .modal');if(!m)return;
  m.querySelectorAll('input,textarea,select').forEach(function(c){
    if(c.tagName==='SELECT'){for(var j=0;j<c.options.length;j++)c.options[j].defaultSelected=j===c.selectedIndex}
    else if(c.type==='checkbox'||c.type==='radio')c.defaultChecked=c.checked;
    else if(c.type!=='file')c.defaultValue=c.value;
  });
}
// MODAL_MEXEU: mudança feita por botão (ex.: marcar pra quem vai a demanda), que não altera nenhum campo
function modalSujo(){return modalTemCampo()&&(MODAL_MEXEU||(MODAL_SUJO&&modalMudou())||(!!document.getElementById('cmtArqs')&&CMT_ARQ.length>0))}
function modalTemCampo(){
  var m=document.querySelector('#modal .modal');
  return !!(m&&m.querySelector('input:not([readonly]):not([type=hidden]):not([disabled]),textarea:not([readonly]):not([disabled]),select:not([disabled])'));
}
function fecharModal(){document.getElementById('modal').innerHTML='';MODAL_SUJO=false;MODAL_MEXEU=false;MODAL_PERGUNTA=''}
// fechar pedido pela pessoa (X ou Esc)
function fecharModalX(){
  if(modalSujo()&&!confirm(MODAL_PERGUNTA||'Fechar sem salvar? O que você preencheu aqui será perdido.'))return;
  fecharModal();
}
function abrirModal(html){
  var box=document.getElementById('modal');
  box.innerHTML='<div class="overlay"><div class="modal">'+html+'</div></div>';
  MODAL_SUJO=false;MODAL_MEXEU=false;MODAL_PERGUNTA='';
  var ov=box.firstChild,comecouFora=false;
  ov.addEventListener('mousedown',function(ev){comecouFora=ev.target===ov});
  ov.addEventListener('click',function(ev){
    // o X da janela passa pela conferência de "fechar sem salvar"
    var x=ev.target.closest?ev.target.closest('.fechar'):null;
    if(x&&x.parentNode&&x.parentNode.classList&&x.parentNode.classList.contains('modal')){ev.stopPropagation();ev.preventDefault();fecharModalX();return}
    if(ev.target===ov&&comecouFora&&!modalTemCampo())fecharModal();
  },true);
  ov.addEventListener('input',function(){MODAL_SUJO=true});
  ov.addEventListener('change',function(){MODAL_SUJO=true});
}

// =============== PAINEL ===============
function saudacao(){var h=new Date().getHours();return h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'}
function nomeCurto(){
  var n=(localStorage.getItem('crm_nome')||'').trim();
  if(!n)return (localStorage.getItem('crm_esc')||'').trim();
  var ps=n.split(/\\s+/);var s=ps[0]||'';
  if(/^dra?\\.?$/i.test(s)&&ps[1])s+=' '+ps[1];
  return s;
}
function verAgendaHoje(){AG.modo='dia';AG.ref=new Date();irPara('agenda')}
function verPrecisam(){WCV.filtro='precisam';irPara('conversas')}
function verTriagem(){WCV.filtro='triagem';irPara('conversas')}
function deltaTag(atual,ant){
  if(!ant&&!atual)return '<small style="color:var(--t4);font-weight:700">—</small>';
  if(!ant)return '<small style="color:var(--ok);font-weight:800">novo ↑</small>';
  var pct=Math.round((atual-ant)/ant*100);
  if(pct>0)return '<small style="color:var(--ok);font-weight:800">↑ '+pct+'%</small>';
  if(pct<0)return '<small style="color:var(--erro);font-weight:800">↓ '+Math.abs(pct)+'%</small>';
  return '<small style="color:var(--t4);font-weight:700">= estável</small>';
}
function semanaHtml(d14){
  if(!d14||!d14.serie||d14.serie.length<14)return '';
  var soma=function(arr){return arr.reduce(function(a,s){return a+Number(s.total||0)},0)};
  var lAtual=soma(d14.serie.slice(7)),lAnt=soma(d14.serie.slice(0,7));
  var vAtual=soma((d14.serie_vendas||[]).slice(7)),vAnt=soma((d14.serie_vendas||[]).slice(0,7));
  var rAtual=soma((d14.serie_reunioes||[]).slice(7)),rAnt=soma((d14.serie_reunioes||[]).slice(0,7));
  return '<div class="card" style="margin-bottom:12px"><h3>Sua semana <small>· últimos 7 dias vs os 7 anteriores</small></h3>'+
    '<div class="hono">'+
    '<div class="h"><div class="v">'+lAtual+' '+deltaTag(lAtual,lAnt)+'</div><div class="t">Leads novos</div></div>'+
    '<div class="h"><div class="v">'+rAtual+' '+deltaTag(rAtual,rAnt)+'</div><div class="t">Compromissos realizados</div></div>'+
    '<div class="h gold"><div class="v">'+dinheiro(vAtual)+' '+deltaTag(vAtual,vAnt)+'</div><div class="t">Honorários fechados</div></div>'+
    '</div></div>';
}
function verFinanceiro(){irPara('financeiro')}
function verDemandas(){DM.modo='dia';irPara('demandas')}
var ULINKS=[
 ['PJe','https://www.pje.jus.br/navegador/'],
 ['Comunicações (DJEN)','https://comunica.pje.jus.br/'],
 ['Consulta CNPJ','https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp'],
 ['Busca de advogados (CNA)','https://cna.oab.org.br/'],
 ['CNJ','https://www.cnj.jus.br/'],
 ['OAB','https://www.oab.org.br/']
];
function resumoDiaHtml(R){
  var evs=(R.eventos||[]).filter(function(e){return (e.status||(e.concluido?'realizada':'pendente'))==='pendente'});
  var p=R.parcelas||{};var dm=R.demandas||{};
  var itens=[];
  if(evs.length){
    var pr=new Date(evs[0].inicio).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    var temAud=evs.some(function(e){return e.tipo==='audiencia'});
    itens.push([ic(temAud?'scale':'cal',20),evs.length+(evs.length>1?' compromissos hoje':' compromisso hoje'),pr+' · '+esc(evs[0].titulo),'verAgendaHoje()','']);
  }
  if(R.precisam)itens.push([ic('chat',20),R.precisam+(R.precisam>1?' conversas precisam':' conversa precisa')+' de você','encaminhadas pela Júria ou com ela pausada','verPrecisam()','']);
  if(p.atrasadas)itens.push([ic('alerta',20),p.atrasadas+(p.atrasadas>1?' parcelas atrasadas':' parcela atrasada'),brl(p.atrasado_valor||0)+' em atraso — dá pra cobrar pelo WhatsApp','verFinanceiro()',' alerta']);
  else if(p.hoje)itens.push([ic('money',20),p.hoje+(p.hoje>1?' parcelas vencem hoje':' parcela vence hoje'),brl(p.hoje_valor||0)+' previstos pra hoje','verFinanceiro()','']);
  if(dm.vencidas)itens.push([ic('clock',20),dm.vencidas+(dm.vencidas>1?' demandas vencidas':' demanda vencida'),(dm.hoje?'+ '+dm.hoje+' vencendo hoje · ':'')+'abra o quadro e resolva','verDemandas()',' alerta']);
  else if(dm.hoje)itens.push([ic('task',20),dm.hoje+(dm.hoje>1?' demandas pra hoje':' demanda pra hoje'),'no prazo — bora riscar da lista','verDemandas()','']);
  if(!itens.length)return '<div class="dia-ok">✓ Tudo em dia — nenhum compromisso pendente, parcela atrasada ou demanda vencida pra hoje.</div>';
  var h='<div class="diares">';
  itens.forEach(function(i){h+='<div class="dia-i'+i[4]+'" onclick="'+i[3]+'"><span class="ic">'+i[0]+'</span><span style="min-width:0"><b>'+i[1]+'</b><small>'+i[2]+'</small></span></div>'});
  return h+'</div>';
}
var PR={de:'',ate:''};
function aplicarPeriodo(){
  var de=((document.getElementById('pDe')||{}).value)||'';
  var ate=((document.getElementById('pAte')||{}).value)||'';
  if(!de||!ate){toast('Escolha as duas datas.','erro');return}
  if(de>ate){var t=de;de=ate;ate=t}
  PR.de=de;PR.ate=ate;
  renderPainel('pers');
}
function verLeadsDoDia(dia){
  var mostrar=function(){
    var lista=LEADS.filter(function(l){return String(l.created_at||'').slice(0,10)===dia});
    var rot=dia.slice(8,10)+'/'+dia.slice(5,7);
    var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Leads de '+rot+'</h3>';
    if(!lista.length){
      h+='<p class="mini" style="margin-top:10px">Nenhum lead registrado nesse dia (ou ele já saiu da lista dos 500 mais recentes).</p>';
    }else{
      h+='<p class="mini" style="margin:4px 0 6px">'+lista.length+' lead(s) — clique pra abrir a ficha.</p>';
      h+='<div style="max-height:56vh;overflow:auto">';
      lista.sort(function(a,b){return String(a.created_at).localeCompare(String(b.created_at))});
      lista.forEach(function(l){
        var c=l.conversations||{};
        var hora=new Date(l.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
        h+='<div class="cmt" style="cursor:pointer" onclick="abrirLead(\\''+l.id+'\\')">'+
          '<b>'+esc(l.nome||c.nome_contato||'(sem nome)')+'</b><small>'+hora+' · '+esc(l.origem||'anúncio')+'</small>'+
          '<p style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:4px">'+
          '<span class="st '+esc(l.etapa||'novo')+'">'+esc(etLabel(l.etapa))+'</span>'+
          (l.area_juridica?'<span class="mini">'+esc(l.area_juridica)+'</span>':'')+
          (l.resumo_caso?'<span class="mini" style="opacity:.8">· '+esc(String(l.resumo_caso).slice(0,70))+'</span>':'')+
          '</p></div>';
      });
      h+='</div>';
    }
    abrirModal(h);
  };
  if(LEADS.length)mostrar();
  else carregarLeads().then(mostrar).catch(function(){toast('Não consegui carregar os leads.','erro')});
}
function qsAnterior(dias){
  var p2=function(n){return(n<10?'0':'')+n};var iso=function(t){var d=new Date(t);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
  var D=864e5;
  if(dias==='pers'&&PR.de&&PR.ate){var a=Date.parse(PR.de+'T12:00:00'),b=Date.parse(PR.ate+'T12:00:00');var n=Math.round((b-a)/D)+1;return 'de='+iso(a-n*D)+'&ate='+iso(a-D)}
  var n2=dias==='pers'?30:(Number(dias)||7);var hoje=Date.now();
  return 'de='+iso(hoje-2*n2*D)+'&ate='+iso(hoje-n2*D-D);
}
function renderPainel(dias){
  var el=document.getElementById('vw-painel');
  el.innerHTML=skl();
  var qs=(dias==='pers'&&PR.de&&PR.ate)?('de='+PR.de+'&ate='+PR.ate):('dias='+(dias==='pers'?30:dias));
  Promise.all([
    api('/api/crm/dashboard?'+qs),
    api('/api/crm/resumo-dia').catch(function(){return null}),
    api('/api/crm/dashboard?dias=14').catch(function(){return null}),
    api('/api/crm/dashboard?'+qsAnterior(dias)).catch(function(){return null})
  ]).then(function(rs){
    var d=rs[0];var R=rs[1];var d14=rs[2];var dA=rs[3];
    var k=d.kpis,h='';
    var nm=nomeCurto();
    var dataLonga=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
    dataLonga=dataLonga.charAt(0).toUpperCase()+dataLonga.slice(1);
    h+='<div class="row"><div><h2>'+saudacao()+(nm?', '+esc(nm):'')+'</h2><div class="mini" style="margin-top:3px">'+dataLonga+'</div></div>'+
       '<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap"><select style="max-width:180px" onchange="renderPainel(this.value)">';
    [[7,'Últimos 7 dias'],[30,'Últimos 30 dias'],[90,'Últimos 90 dias']].forEach(function(o){
      h+='<option value="'+o[0]+'"'+(String(dias)===String(o[0])?' selected':'')+'>'+o[1]+'</option>'});
    h+='<option value="pers"'+(dias==='pers'?' selected':'')+'>Período personalizado…</option></select>';
    if(dias==='pers'){
      h+='<input type="date" id="pDe" style="max-width:148px" value="'+PR.de+'"/><span class="mini">até</span>'+
         '<input type="date" id="pAte" style="max-width:148px" value="'+PR.ate+'"/>'+
         '<button class="btn sm" onclick="aplicarPeriodo()">Aplicar</button>';
    }
    h+='</div></div>';
    if(R)h+=resumoDiaHtml(R);
    h+='<div id="audBox"></div>';
    h+='<div id="cklBox"></div>';
    h+='<div class="ulinks"><span class="ult">Links úteis</span>'+ULINKS.map(function(l){
      return '<a class="ul" href="'+l[1]+'" target="_blank" rel="noopener">'+l[0]+'</a>'}).join('')+'</div>';
    // lembretes de follow-up de hoje
    var hoje=new Date().toISOString().slice(0,10);
    var fups=(d.reunioes_semana||[]).filter(function(e){return e.tipo==='followup'&&String(e.inicio).slice(0,10)===hoje});
    if(fups.length)h+='<div class="pop">'+SBELL+' <b>'+fups.length+' follow-up(s) hoje:</b> '+fups.map(function(e){return esc(e.titulo)}).join(' · ')+'</div>';
    h+=semanaHtml(d14);
    h+='<div class="pnlsec">Comercial <small>· no período escolhido</small></div>';
    h+='<div class="kpis kpis7">';
    var conv=k.leads_novos>0?Math.round(k.fechadas/k.leads_novos*100)+'%':'—';
    // seta e % sobre o período anterior (mesmo tamanho, logo antes)
    var kA=dA&&dA.kpis;
    var vs=function(atual,ant,emPontos){
      if(!kA||ant==null)return '';
      if(emPontos){var dp=Math.round(atual-ant);if(!dp)return '<span class="finvar">= período anterior</span>';return '<span class="finvar '+(dp>0?'up':'dn')+'">'+(dp>0?'▲ ':'▼ ')+Math.abs(dp)+' p.p. vs anterior</span>'}
      if(!ant)return atual?'<span class="finvar up">▲ novo no período</span>':'';
      var p=Math.round((atual-ant)/ant*100);if(!p)return '<span class="finvar">= período anterior</span>';
      return '<span class="finvar '+(p>0?'up':'dn')+'">'+(p>0?'▲ ':'▼ ')+Math.abs(p)+'% vs anterior</span>'};
    var convN=k.leads_novos>0?k.fechadas/k.leads_novos*100:0;var convA=kA&&kA.leads_novos>0?kA.fechadas/kA.leads_novos*100:null;
    var TR={'Leads novos':vs(k.leads_novos,kA&&kA.leads_novos),'Realizados':vs(k.reunioes_realizadas,kA&&kA.reunioes_realizadas),'Vendas':vs(k.fechadas,kA&&kA.fechadas),'Conversão':convA==null?'':vs(convN,convA,true)};
    [[k.leads_novos,'Leads novos',"irPara('leads')",'Leads que chegaram no período'],
     [k.em_triagem,'Em triagem','verTriagem()','Conversas que a Júria ainda está qualificando'],
     [k.reunioes_agendadas,'Agendados',"irPara('agenda')",'Compromissos marcados daqui pra frente (reuniões, audiências…)'],
     [k.reunioes_realizadas,'Realizados',"irPara('agenda')",'Compromissos realizados no período'],
     [k.fechadas,'Vendas',"irPara('casos')",'Contratos fechados no período'],
     [conv,'Conversão',"irPara('funil')",'Vendas ÷ leads novos no período'],
     [k.tempo_medio_min+'min','Triagem média','','Tempo médio da triagem feita pela Júria']].forEach(function(x){
      h+='<div class="kpi'+(x[2]?' clik':'')+'"'+(x[2]?' onclick="'+x[2]+'" title="Clique pra abrir"':'')+' data-dica="'+esc(x[3]||'')+'"><div class="kvar">'+(TR[x[1]]||'&nbsp;')+'</div><div class="n">'+x[0]+'</div><div class="l" title="'+esc(x[3]||'')+'">'+x[1]+'</div></div>'});
    h+='</div>';
    h+='<div id="opBox"></div>';
    // gráfico + reuniões
    var max=Math.max.apply(null,d.serie.map(function(s){return s.total}).concat([1]));
    h+='<div class="g2"><div class="card chartwrap"><h3>Leads por dia</h3><div class="chart">';
    var passo=Math.max(1,Math.ceil(d.serie.length/15));
    d.serie.forEach(function(s,i){
      var alt=Math.round(s.total/max*100);
      var lbl=(i%passo===0)?s.dia.slice(8,10)+'/'+s.dia.slice(5,7):'';
      h+='<div class="bar" title="'+s.dia.slice(8,10)+'/'+s.dia.slice(5,7)+' — '+s.total+' lead(s) · clique pra ver quem são" onclick="verLeadsDoDia(\\''+s.dia+'\\')" style="height:'+Math.max(alt,3)+'%;cursor:pointer"><span>'+(s.total||'')+'</span><i>'+lbl+'</i></div>'});
    h+='</div></div>';
    h+='<div class="card"><h3>Próximas reuniões <small>· 7 dias</small></h3>';
    var reunioes=(d.reunioes_semana||[]).filter(function(e){return e.tipo!=='followup'});
    if(!reunioes.length)h+='<div class="mini" style="padding:14px 0">Nenhuma reunião agendada. Use a Agenda pra marcar.</div>';
    reunioes.forEach(function(e){
      var dt=new Date(e.inicio);
      h+='<div class="meet"><div class="dt"><b>'+dt.getDate()+'</b><small>'+dt.toLocaleDateString('pt-BR',{weekday:'short'})+'</small></div>'+
         '<div><b>'+esc(e.titulo)+'</b><div class="mini">'+dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+esc(e.local||'')+'</div></div></div>'});
    h+='</div></div>';
    // honorários + origem
    var ho=d.honorarios;
    if(ho&&ho.oculto)h+='<div class="g2"><div class="card"><h3>Retorno no período</h3><div class="mini" style="padding:10px 0">Valores do Financeiro ficam com quem o administrador liberou.</div></div>';
    else h+='<div class="g2"><div class="card"><h3>Retorno no período</h3><div class="hono">'+
      '<div class="h green"><div class="v">'+dinheiro(ho.inicial_recebido)+'</div><div class="t">Iniciais recebidos</div></div>'+
      '<div class="h gold"><div class="v">'+dinheiro(ho.inicial_total-ho.inicial_recebido)+'</div><div class="t">A receber</div></div>'+
      '<div class="h gold"><div class="v">'+dinheiro(ho.finais_estimados)+'</div><div class="t">Estimativa de finais</div></div>'+
      '<div class="h"><div class="v">'+ho.contratos+'</div><div class="t">Contratos fechados</div></div></div></div>';
    h+='<div class="card"><h3>Origem dos fechamentos</h3><div class="orig">';
    var tot=Object.values(d.origens).reduce(function(a,b){return a+b},0);
    if(!tot)h+='<div class="mini" style="padding:10px">Registre fechamentos para ver as origens.</div>';
    Object.keys(d.origens).forEach(function(o){
      h+='<div class="o"><b>'+Math.round(d.origens[o]/tot*100)+'%</b><small>'+esc(o)+'</small></div>'});
    h+='</div></div></div>';
    el.innerHTML=h;
    animarKpis(el);
    carregarAudiencias();
    carregarChecklist();
    carregarOperacional();
  }).catch(function(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
// ---------- ✅ Primeiros passos (checklist de ativação, some quando completo) ----------
function carregarChecklist(){
  try{if(localStorage.getItem('crm_cklok')==='1')return}catch(e){}
  var box=document.getElementById('cklBox');if(!box)return;
  Promise.all([
    api('/api/crm/leads').then(function(d){return d.leads||[]}).catch(function(){return []}),
    api('/api/crm/demandas').then(function(d){return d.demandas||[]}).catch(function(){return []}),
    api('/api/crm/eventos').then(function(d){return d.eventos||[]}).catch(function(){return []}),
    api('/api/crm/whats/status').then(function(d){return !!d.conectado}).catch(function(){return false}),
    // OAB do escritório: só entra na lista do administrador (é ele quem cadastra)
    oabPodeOferecer()?api('/api/crm/intimacoes?limite=1').catch(function(){return null}):null
  ]).then(function(r){
    var leads=r[0],dems=r[1],evs=r[2],whats=r[3],I=r[4];
    var pushOk=false;try{pushOk=('Notification' in window)&&Notification.permission==='granted'}catch(e){}
    var itens=[
      [ic('fone',14),'WhatsApp conectado à Júria',whats],
      [ic('user',14),'Primeiro lead no funil',leads.length>0],
      [ic('task',14),'Primeira demanda concluída',dems.some(function(d){return d.status==='concluida'})],
      [ic('cal',14),'Primeiro compromisso na agenda',evs.length>0],
      [ic('sino',14),'Notificações ativadas neste aparelho',pushOk],
      [ic('folder',14),'Primeiro cliente fechado (vira pasta do caso)',leads.some(function(l){return l.etapa==='fechado'})]
    ];
    if(I&&I.config!==undefined&&!I.pendenteMigracao)itens.splice(1,0,[ic('scale',14),'OAB cadastrada (as intimações chegam aqui)',!!I.config,"irPara('intimacoes')"]);
    var feitos=itens.filter(function(i){return i[2]}).length;
    if(feitos===itens.length){try{localStorage.setItem('crm_cklok','1')}catch(e){}box.innerHTML='';return}
    var pct=Math.round(feitos/itens.length*100);
    var h='<div class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap">'+
      '<h3 style="margin:0">Primeiros passos <small>· '+feitos+' de '+itens.length+'</small></h3>'+
      '<button class="btn ghost sm" onclick="dispensarChecklist()">Não mostrar mais</button></div>'+
      '<div style="height:8px;border-radius:5px;background:#242014;border:1px solid var(--linha);overflow:hidden;margin:9px 0 11px"><div style="height:100%;width:'+pct+'%;background:linear-gradient(90deg,#8a6b1f,var(--dourado))"></div></div>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:5px 16px">';
    itens.forEach(function(i){
      h+='<div'+(i[3]&&!i[2]?' class="cklir" onclick="'+i[3]+'" title="Clique pra fazer agora"':'')+' style="display:flex;gap:8px;align-items:center;font-size:12.5px;'+(i[2]?'opacity:.55':'')+(i[3]&&!i[2]?'cursor:pointer':'')+'">'+
        '<span style="flex-shrink:0;color:'+(i[2]?'#2ecc71':'var(--dourado)')+'">'+(i[2]?ic('check',14):i[0])+'</span><span'+(i[2]?' style="text-decoration:line-through"':'')+'>'+i[1]+'</span></div>';
    });
    h+='</div></div>';
    box.innerHTML=h;
  });
}
function dispensarChecklist(){
  try{localStorage.setItem('crm_cklok','1')}catch(e){}
  var box=document.getElementById('cklBox');if(box)box.innerHTML='';
  toast('Checklist guardado. Qualquer coisa, ele volta se você limpar os dados do navegador.');
}

// =============== FUNIL ===============
function renderFunil(){
  var el=document.getElementById('vw-funil'),h='';
  h+='<div class="row"><h2>Funil</h2><button class="btn" onclick="modalNovoLead()">+ Novo lead manual</button></div><div class="kb">';
  ETAPAS.forEach(function(et){
    var lista=LEADS.filter(function(l){return (l.etapa||'novo')===et[0]});
    h+='<div class="col" data-et="'+et[0]+'" ondragover="event.preventDefault();this.classList.add(\\'drag\\')" ondragleave="this.classList.remove(\\'drag\\')" ondrop="soltarLead(event,this)">';
    h+='<h4><b>'+et[1]+'</b><span class="ct">'+lista.length+'</span></h4>';
    lista.forEach(function(l){
      var c=l.conversations||{};
      h+='<div class="leadc" draggable="true" ondragstart="event.dataTransfer.setData(\\'text\\','+JSON.stringify(l.id).replace(/"/g,'&quot;')+')" onclick="abrirLead(\\''+l.id+'\\')">';
      h+='<b>'+esc(l.nome||c.nome_contato||'(sem nome)')+'</b><br/>';
      if(l.area_juridica)h+='<span class="a">'+esc(l.area_juridica)+'</span>';
      if((l.urgencia||'')==='alta')h+='<span class="a urg">urgente</span>';
      if(l.resumo_caso)h+='<div class="m">'+esc(String(l.resumo_caso).slice(0,90))+'</div>';
      h+=atendenteHtml(l);
      h+='</div>'});
    h+='</div>'});
  h+='</div><p class="mini">Arraste os cards entre as colunas (no celular, segure o card um instante e leve). As duas primeiras a Júria move sozinha. Clique num card para ver a conversa e anotar.</p>';
  el.innerHTML=h;
}
// ---------- arrastar cartões: rolagem automática na borda e arrastar com o dedo ----------
// Com o mouse, o navegador já arrasta; aqui só rola o quadro quando o cartão chega perto da borda.
document.addEventListener('dragover',function(ev){
  var kb=ev.target&&ev.target.closest?ev.target.closest('.kb'):null;if(!kb)return;
  var r=kb.getBoundingClientRect();
  if(ev.clientX>r.right-70)kb.scrollLeft+=18;else if(ev.clientX<r.left+70)kb.scrollLeft-=18;
});
// No celular e no tablet não existe "arrastar" do navegador: segurar o cartão um instante e levar pra outra coluna.
(function(){
  var ini=null,espera=null,sombra=null,cartao=null,idc=null,alvo=null,rolando=null,quadro=null,ultimo=null,semClique=0;
  function acabou(){
    clearTimeout(espera);espera=null;clearInterval(rolando);rolando=null;
    if(sombra){sombra.remove();sombra=null}
    if(alvo){alvo.classList.remove('drag');alvo=null}
    if(cartao){cartao.style.opacity='';cartao=null}
    idc=null;ini=null;quadro=null;ultimo=null;document.body.classList.remove('arrastando');
  }
  function colunaEm(x,y){var e=document.elementFromPoint(x,y);return e&&e.closest?e.closest('.col[ondrop]'):null}
  document.addEventListener('touchstart',function(ev){
    acabou();
    // só no Funil: nas Demandas, soltar numa coluna muda o prazo, e isso não pode acontecer por um gesto sem querer
    var c=ev.target&&ev.target.closest?ev.target.closest('#vw-funil .leadc[draggable]'):null;if(!c||ev.touches.length!==1)return;
    var t=ev.touches[0];ini={x:t.clientX,y:t.clientY};
    espera=setTimeout(function(){
      espera=null;if(!ini)return;
      // descobre o id do cartão do mesmo jeito que o arraste com o mouse
      try{if(c.ondragstart)c.ondragstart({dataTransfer:{setData:function(k,v){idc=v}}})}catch(e){}
      if(!idc){ini=null;return}
      cartao=c;quadro=c.closest('.kb');c.style.opacity='.35';
      var r=c.getBoundingClientRect();sombra=c.cloneNode(true);sombra.removeAttribute('onclick');
      sombra.style.cssText='position:fixed;z-index:9990;pointer-events:none;margin:0;width:'+Math.round(r.width)+'px;left:'+Math.round(ini.x-r.width/2)+'px;top:'+Math.round(ini.y-26)+'px;opacity:.95;box-shadow:0 12px 32px rgba(0,0,0,.55);transform:rotate(2deg)';
      document.body.appendChild(sombra);document.body.classList.add('arrastando');
      try{if(navigator.vibrate)navigator.vibrate(12)}catch(e){}
      rolando=setInterval(function(){
        if(!quadro||!ultimo)return;var q=quadro.getBoundingClientRect();
        if(ultimo.x>q.right-46)quadro.scrollLeft+=14;else if(ultimo.x<q.left+46)quadro.scrollLeft-=14;
      },30);
    },330);
  },{passive:true});
  function moveu(ev){
    if(!ini)return;var t=ev.touches[0];
    if(!sombra){ // ainda não "pegou": se o dedo andou, era rolagem — desiste
      if(Math.abs(t.clientX-ini.x)>9||Math.abs(t.clientY-ini.y)>9)acabou();
      return;
    }
    ev.preventDefault();ultimo={x:t.clientX,y:t.clientY};
    sombra.style.left=Math.round(t.clientX-sombra.offsetWidth/2)+'px';sombra.style.top=Math.round(t.clientY-26)+'px';
    var c=colunaEm(t.clientX,t.clientY);
    if(c!==alvo){if(alvo)alvo.classList.remove('drag');alvo=c;if(alvo)alvo.classList.add('drag')}
  }
  // ouvinte fixo, e só no Funil: o Safari do iPhone só deixa segurar a rolagem (preventDefault) pra quem já
  // estava ouvindo quando o dedo encostou — ligar o ouvinte depois faria a tela rolar junto com o cartão
  var vf=document.getElementById('vw-funil');if(vf)vf.addEventListener('touchmove',moveu,{passive:false});
  document.addEventListener('touchend',function(ev){
    if(!sombra){acabou();return}
    // segurou mas não arrastou (o dedo no máximo tremeu): é um toque demorado — deixa abrir o cartão normalmente
    if(!ultimo||(ini&&Math.abs(ultimo.x-ini.x)<=9&&Math.abs(ultimo.y-ini.y)<=9)){acabou();return}
    var col=alvo,id=idc;semClique=Date.now();acabou();
    if(col&&id&&col.ondrop){try{col.ondrop({preventDefault:function(){},dataTransfer:{getData:function(){return id}}})}catch(e){}}
    if(ev.cancelable)ev.preventDefault();
  },{passive:false});
  document.addEventListener('touchcancel',acabou);
  // soltar o cartão não pode contar como "toque" que abre o cartão
  document.addEventListener('click',function(ev){if(Date.now()-semClique<500){ev.stopPropagation();ev.preventDefault()}},true);
})();
function soltarLead(ev,colEl){
  ev.preventDefault();colEl.classList.remove('drag');
  var id=ev.dataTransfer.getData('text');var etapa=colEl.dataset.et;
  var lead=LEADS.find(function(l){return l.id===id});
  if(!lead||lead.etapa===etapa)return;
  if(etapa==='fechado'){modalFechamento(lead);return}
  if(etapa==='perdido'){modalPerda(lead);return}
  api('/api/crm/leads/'+id,{method:'PATCH',body:JSON.stringify({etapa:etapa})})
    .then(function(){lead.etapa=etapa;renderFunil()})
    .catch(function(e){toast(e.message,'erro')});
}
function abrirLead(id){
  var l=LEADS.find(function(x){return x.id===id});if(!l)return;
  var c=l.conversations||{};
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+esc(l.nome||c.nome_contato||'(sem nome)')+'</h3>';
  h+='<div class="mini">'+esc(l.area_juridica||'área não identificada')+(c.contato?' · '+esc(c.contato):'')+' · origem: '+esc(l.origem||'anúncio')+'</div>';
  if(l.resumo_caso)h+='<p style="font-size:13px">'+esc(l.resumo_caso)+'</p>';
  if(l.motivo_perda)h+='<div class="pop" style="border-color:rgba(255,107,94,.4);background:rgba(255,107,94,.08)"><b style="color:var(--erro)">Motivo da perda:</b> '+esc(l.motivo_perda)+'</div>';
  h+='<label>Etapa no funil (mover sem arrastar — ótimo no celular)</label>'+
     '<div class="duo"><select id="mvEtapa">'+ETAPAS.map(function(e2){return '<option value="'+e2[0]+'"'+((l.etapa||'novo')===e2[0]?' selected':'')+'>'+e2[1]+'</option>'}).join('')+'</select>'+
     '<button class="btn sm" onclick="moverEtapaModal(\\''+l.id+'\\')">Mover</button></div>';
  h+='<label>Observações (contexto pra reunião, detalhes do caso…)</label><textarea id="nts" rows="3">'+esc(l.notas||'')+'</textarea>';
  h+='<div class="duo" style="margin-top:10px"><button class="btn sm" onclick="salvarNotas(\\''+l.id+'\\')">Salvar observações</button>'+
     (l.conversation_id?'<button class="btn ghost sm" onclick="fecharModal();verConversaDoCaso(\\''+l.id+'\\')">'+ic('chat',13)+' Conversa</button>':'')+
     '<button class="btn ghost sm" onclick="modalAgendar(\\''+l.id+'\\')">Agendar</button>'+
     (c.contato?'<button class="btn ghost sm" onclick="modalGrupo(\\''+l.id+'\\')">'+ic('users',13)+' Grupo</button>':'')+
     (l.etapa==='fechado'?'<button class="btn ghost sm" onclick="fecharModal();abrirCasoDe(\\''+l.id+'\\')">'+ic('folder',13)+' Pasta</button>':'')+'</div>';
  h+=cmtHtml('lead',l.id);
  h+=atendenteHtml(l);
  h+='<div id="convBox" style="margin-top:14px" class="mini">'+(l.atendimento_com_outro?'':'Carregando conversa…')+'</div>';
  abrirModal(h);
  carregarComentarios('lead',l.id);
  if(l.atendimento_com_outro)return;
  api('/api/crm/leads/'+id+'/mensagens').then(function(d){
    var box=document.getElementById('convBox');if(!box)return;
    if(!d.mensagens.length){box.innerHTML='<i>Sem conversa registrada (lead manual).</i>';return}
    var hh='<div class="chat" style="max-height:300px">';
    d.mensagens.forEach(function(m){
      hh+='<div class="balao '+(m.role==='user'?'lead':'ia')+'">'+renderMsg(m.content)+'<small>'+new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+(m.role==='assistant'?' · Júria':'')+'</small></div>'});
    box.innerHTML=hh+'</div>';
  }).catch(function(){});
}
// ---- grupo do caso no WhatsApp (criação manual) ----
var GP_TMP=[];
function modalGrupo(id){
  var l=LEADS.find(function(x){return x.id===id})||{};
  var nome=l.nome||(l.conversations||{}).nome_contato||'Cliente';
  GP_TMP=[];
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('users')+' Criar grupo do caso</h3>'+
  '<p class="mini">O grupo é criado pelo WhatsApp do escritório, já com o cliente e o advogado dentro. Se a privacidade do cliente impedir a entrada automática, ele recebe o link de convite na conversa.</p>'+
  '<label>Nome do grupo</label><input id="gp_nome" value="Caso — '+esc(nome)+'"/>'+
  (TIME.length?'<label>Quem do escritório entra no grupo</label><div class="pqwrap" id="gp_pq"></div><p class="mini" id="gp_dica" style="margin:4px 0 0"></p>':'')+
  '<label>Outros números (opcional — com DDD, separados por vírgula)</label><input id="gp_extras" placeholder="82999998888, 82988887777"/>'+
  '<label>Mensagem de boas-vindas (opcional)</label><textarea id="gp_msg" rows="2" placeholder="Olá! Criamos este grupo para acompanhar seu caso de pertinho. 💛"></textarea>'+
  '<div class="erroMsg" id="gp_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" id="gp_bt" onclick="criarGrupoCaso(\\''+id+'\\')">Criar grupo no WhatsApp</button>');
  pintarGpPq();
}
function pintarGpPq(){
  var el=document.getElementById('gp_pq');if(!el)return;
  el.innerHTML=TIME.map(function(m){
    var on=GP_TMP.indexOf(m.id)>-1;var nm=esc(String(m.nome||'').split(/\\s+/).slice(0,2).join(' '))+(m.id===euId()?' (eu)':'');
    if(!m.tel)return '<button type="button" class="pq off" title="Sem WhatsApp cadastrado. A pessoa cadastra em Meu perfil, ou o administrador em Equipe" onclick="dicaGpSemTel()">'+nm+'</button>';
    return '<button type="button" class="pq'+(on?' on':'')+'" onclick="alternarGp(\\''+m.id+'\\')">'+(on?ic('check',12)+' ':'')+nm+'</button>';
  }).join('');
  var d=document.getElementById('gp_dica');
  if(d&&!d.textContent&&TIME.some(function(m){return !m.tel}))d.textContent='Nome apagado = sem WhatsApp cadastrado. Cada pessoa cadastra o seu em Meu perfil.';
}
function alternarGp(id){var i=GP_TMP.indexOf(id);if(i>-1)GP_TMP.splice(i,1);else GP_TMP.push(id);pintarGpPq()}
function dicaGpSemTel(){toast('Essa pessoa ainda não tem WhatsApp cadastrado. Ela cadastra em Meu perfil, ou o administrador em Equipe.','erro')}
function criarGrupoCaso(id){
  var bt=document.getElementById('gp_bt');bt.disabled=true;bt.textContent='Criando…';
  api('/api/crm/leads/'+id+'/grupo',{method:'POST',body:JSON.stringify({
    nome:document.getElementById('gp_nome').value,
    extras:document.getElementById('gp_extras').value,
    membros:GP_TMP.slice(),
    mensagem:document.getElementById('gp_msg').value
  })}).then(function(d){
    bt.textContent='✓ Grupo criado!';bt.style.background='var(--ok)';
    if(d&&d.semWhats&&d.semWhats.length)toast('Grupo criado, mas sem '+d.semWhats.join(', ')+' (sem WhatsApp cadastrado)','erro');
    setTimeout(fecharModal,1200);
  }).catch(function(e){
    bt.disabled=false;bt.textContent='Criar grupo no WhatsApp';
    document.getElementById('gp_erro').textContent=e.message;
  });
}
function moverEtapaModal(id){
  var lead=LEADS.find(function(x){return x.id===id});if(!lead)return;
  var etapa=((document.getElementById('mvEtapa')||{}).value)||'novo';
  if(etapa===(lead.etapa||'novo'))return;
  if(etapa==='fechado'){fecharModal();modalFechamento(lead);return}
  if(etapa==='perdido'){fecharModal();modalPerda(lead);return}
  api('/api/crm/leads/'+id,{method:'PATCH',body:JSON.stringify({etapa:etapa})})
    .then(function(){lead.etapa=etapa;fecharModal();toast('Movido pra '+etLabel(etapa));
      if(!document.getElementById('vw-funil').classList.contains('hidden'))renderFunil();
      if(!document.getElementById('vw-leads').classList.contains('hidden'))renderLeads()})
    .catch(function(e){toast(e.message,'erro')});
}
function salvarNotas(id){
  api('/api/crm/leads/'+id,{method:'PATCH',body:JSON.stringify({notas:document.getElementById('nts').value})})
    .then(function(){var l=LEADS.find(function(x){return x.id===id});if(l)l.notas=document.getElementById('nts').value;fecharModal();toast('Observações salvas')})
    .catch(function(e){toast(e.message,'erro')});
}
function modalNovoLead(){
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Novo lead manual</h3>'+
  '<label>Nome *</label><input id="nl_nome"/><label>Contato (WhatsApp)</label><input id="nl_ctt" placeholder="82999998888"/>'+
  '<label>Área</label><input id="nl_area" placeholder="previdenciário"/>'+
  '<label>Data de chegada (opcional — deixe vazio para hoje)</label><input id="nl_data" type="date"/>'+
  '<label>Origem</label><select id="nl_orig">'+ORIGENS.map(function(o){return '<option>'+esc(o)+'</option>'}).join('')+'</select>'+
  '<div class="erroMsg" id="nl_erro"></div><button class="btn" style="width:100%;margin-top:12px" onclick="salvarNovoLead()">Cadastrar</button>';
  abrirModal(h);
}
function salvarNovoLead(){
  var dataChegada=document.getElementById('nl_data').value;
  var body={nome:document.getElementById('nl_nome').value.trim(),contato:document.getElementById('nl_ctt').value.trim(),
    area_juridica:document.getElementById('nl_area').value.trim()||null,origem:document.getElementById('nl_orig').value,
    data_chegada:dataChegada?new Date(dataChegada+'T12:00:00').toISOString():undefined};
  if(!body.nome){document.getElementById('nl_erro').textContent='Informe o nome.';return}
  api('/api/crm/leads',{method:'POST',body:JSON.stringify(body)})
    .then(function(){fecharModal();carregarLeads().then(renderFunil)})
    .catch(function(e){document.getElementById('nl_erro').textContent='Erro: '+e.message});
}
function modalPerda(lead){
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Venda perdida — '+esc(lead.nome||'(sem nome)')+'</h3>'+
  '<p class="mini">Registre o motivo: isso vira inteligência comercial do escritório.</p>'+
  '<label>Motivo *</label><select id="p_mot"><option>Sem retorno / sumiu</option><option>Achou caro</option><option>Fechou com outro advogado</option><option>Caso sem viabilidade</option><option>Desistiu</option><option>Outro</option></select>'+
  '<label>Detalhes (opcional)</label><textarea id="p_obs" rows="2" placeholder="Ex: disse que vai pensar e não respondeu mais"></textarea>'+
  '<div class="erroMsg" id="p_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarPerda(\\''+lead.id+'\\')">Registrar perda</button>';
  abrirModal(h);
}
function salvarPerda(id){
  var mot=document.getElementById('p_mot').value;
  var obs=document.getElementById('p_obs').value.trim();
  var motivo=mot+(obs?' — '+obs:'');
  api('/api/crm/leads/'+id,{method:'PATCH',body:JSON.stringify({etapa:'perdido',motivo_perda:motivo})})
    .then(function(){fecharModal();carregarFechadas();carregarLeads().then(renderFunil)})
    .catch(function(e){document.getElementById('p_erro').textContent='Erro: '+e.message});
}
function podeFinEd(){return !!EU&&(!!EU.admin||EU.financeiro==='edita')}
function numF(id){var e=document.getElementById(id);var v=e?parseFloat(String(e.value).replace(',','.')):0;return isFinite(v)&&v>0?Math.round(v*100)/100:0}
function fhData(iso){return iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4)}
// mesmo cálculo do servidor: mês a mês, e dia 31 vira o último dia do mês curto
function fhVenc(iso,i){
  var a=parseInt(iso.slice(0,4),10),m=parseInt(iso.slice(5,7),10)-1,d=parseInt(iso.slice(8,10),10);
  var x=new Date(Date.UTC(a,m+i,1,12));var ult=new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0)).getUTCDate();
  x.setUTCDate(Math.min(d,ult));return x.toISOString().slice(0,10);
}
function modalFechamento(lead){
  var fin=podeFinEd();
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Fechou com '+esc(lead.nome||'este lead')+'!</h3>'+
  '<p class="mini">Registre o que foi combinado. Tudo é opcional: dá pra completar depois no Financeiro.</p>'+
  '<div class="fhsec pri">Honorários iniciais</div>'+
  '<div class="duo fhd"><div><label>Valor combinado (R$)</label><input id="f_ini" type="number" min="0" step="0.01" placeholder="2500" oninput="fhMudou(1)"/></div>'+
  '<div><label>Entrada já recebida (R$)</label><input id="f_rec" type="number" min="0" step="0.01" placeholder="1000" oninput="fhMudou(1)"/></div></div>';
  if(fin){
    h+='<label>O restante fica em</label><select id="f_n" onchange="fhMudou(1)"><option value="0">Não lançar parcelas agora</option><option value="1">1 parcela</option>'+
      VEZES_PARC.slice(1).map(function(n){return '<option value="'+n+'">'+n+'x (uma por mês)</option>'}).join('')+'</select>'+
    '<div class="duo fhd hidden" id="f_pl"><div><label>Valor da parcela (R$)</label><input id="f_vp" type="number" min="0" step="0.01" oninput="fhMudou(0)"/></div>'+
    '<div><label>1º vencimento</label><input id="f_venc" type="date" value="'+fhVenc(hojeISOf(),1)+'" onchange="fhMudou(0)"/></div></div>'+
    '<div class="pop fhres hidden" id="f_res"></div>'+
    '<label class="asck hidden" id="f_ckent_l" style="margin-top:10px"><input type="checkbox" id="f_ckent" checked/><span id="f_ckent_t"></span></label>'+
    '<label class="asck hidden" id="f_ckas_l" style="margin-top:10px"><input type="checkbox" id="f_ckas" checked onchange="fhMudou(0)"/><span>Gerar as cobranças no Asaas</span></label>'+
    '<div class="hidden" id="f_formaL">'+asFormaHtml('f')+'</div>';
  }else{
    h+='<label>Parcelamento do restante</label><input id="f_par" placeholder="3x de R$ 500"/>'+
    '<p class="mini" style="margin-top:5px">As parcelas e a cobrança são lançadas por quem cuida do Financeiro.</p>';
  }
  h+='<div class="fhsec">Honorários de êxito</div>'+
  '<label>Estimativa (R$, opcional)</label><input id="f_fin" type="number" min="0" step="0.01" placeholder="12000"/>'+
  '<p class="mini" style="margin-top:5px">É só uma previsão: não vira parcela nem cobrança. Quando o caso terminar, lance o valor real no Financeiro.</p>'+
  '<div class="fhsec">Origem do cliente</div>'+
  '<div class="duo"><select id="f_orig">'+ORIGENS.map(function(o){return '<option>'+esc(o)+'</option>'}).join('')+'</select>'+
  '<button class="btn ghost sm" onclick="novaOrigem()">+ origem</button></div>'+
  '<div class="erroMsg" id="f_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" id="f_bt" onclick="salvarFechamento(\\''+lead.id+'\\')">Salvar fechamento</button>';
  abrirModal(h);
  asFormaMudou('f');
  if(fin&&MODS.asaas&&ASA===null){ASA={};carregarAsaas().then(function(){fhMudou(0)})}
}
// recalc=1: mudou o valor, a entrada ou o nº de parcelas → refaz o valor de cada parcela
function fhMudou(recalc){
  var sel=document.getElementById('f_n');if(!sel)return;
  var ini=numF('f_ini'),rec=numF('f_rec'),n=parseInt(sel.value||'0',10)||0;
  var rest=Math.max(0,Math.round((ini-rec)*100)/100);
  var pl=document.getElementById('f_pl'),res=document.getElementById('f_res'),vp=document.getElementById('f_vp');
  if(pl)pl.classList.toggle('hidden',n<1);
  if(vp&&n>0&&rest>0)vp.value=(Math.round(rest/n*100)/100).toFixed(2);
  else if(recalc&&vp&&n>0)vp.value='';
  vezesPintar(sel,rest,['1 parcela','1 parcela de ']);
  parcelaCalc(vp,rest>0);
  var v=numF('f_vp'),venc=(document.getElementById('f_venc')||{}).value||'';
  var t='';
  if(n<1){if(rest>0)t='Restam <b>'+brl(rest)+'</b> sem parcela lançada. Escolha acima em quantas vezes fica.'}
  else if(!v)t='Informe o valor de cada parcela.';
  else{
    var ult=pcUltima(rest,n,v); // divisão que não fecha: os centavos vão na última parcela
    t='<b>'+(n===1?'1 parcela de ':ult?(n-1)+'x de ':n+'x de ')+brl(v)+(ult?' e a última de '+brl(ult):'')+'</b>';
    if(/^\\d{4}-\\d{2}-\\d{2}$/.test(venc))t+=n===1?' · vence em '+fhData(venc):' · 1ª em '+fhData(venc)+' · última em '+fhData(fhVenc(venc,n-1));
    var soma=Math.round((ult?(n-1)*v+ult:n*v)*100)/100;
    if(rest>0&&Math.abs(soma-rest)>0.009)t+='<div class="mini" style="margin-top:4px">As parcelas somam '+brl(soma)+'; o restante é '+brl(rest)+' (diferença de '+brl(Math.abs(soma-rest))+').</div>';
  }
  if(res){res.innerHTML=t;res.classList.toggle('hidden',!t)}
  var el=document.getElementById('f_ckent_l'),et=document.getElementById('f_ckent_t');
  if(el){el.classList.toggle('hidden',!(rec>0));if(et)et.textContent='Lançar a entrada de '+brl(rec)+' como recebida hoje no Financeiro'}
  var al=document.getElementById('f_ckas_l');
  var comAs=n>0&&asaasPronto()&&ASA.podeEditar;
  if(al)al.classList.toggle('hidden',!comAs);
  var fl=document.getElementById('f_formaL'),ca=document.getElementById('f_ckas');
  if(fl)fl.classList.toggle('hidden',!(comAs&&ca&&ca.checked));
}
function novaOrigem(){
  var nome=prompt('Nome da nova origem (ex: parceria):');
  if(!nome)return;
  api('/api/crm/origens',{method:'POST',body:JSON.stringify({nome:nome})}).then(function(){
    return api('/api/crm/origens')}).then(function(d){ORIGENS=d.origens;
    var sel=document.getElementById('f_orig');if(sel){sel.innerHTML=ORIGENS.map(function(o){return '<option>'+esc(o)+'</option>'}).join('');sel.value=nome.toLowerCase()}
  }).catch(function(e){toast(e.message,'erro')});
}
function salvarFechamento(id){
  var er=document.getElementById('f_erro'),bt=document.getElementById('f_bt');
  var ini=numF('f_ini'),rec=numF('f_rec');
  var sel=document.getElementById('f_n');var n=sel?(parseInt(sel.value||'0',10)||0):0;
  var vp=numF('f_vp'),venc=(document.getElementById('f_venc')||{}).value||'';
  if(ini>0&&rec>ini){er.textContent='A entrada recebida está maior que o valor combinado.';return}
  if(n>0&&!vp){er.textContent='Informe o valor de cada parcela.';return}
  if(n>0&&!/^(20\\d{2}|2100)-\\d{2}-\\d{2}$/.test(venc)){er.textContent=venc?'Confira o 1º vencimento: o ano precisa ter 4 números (ex.: 2027).':'Informe o 1º vencimento.';return}
  var ckE=document.getElementById('f_ckent'),ckA=document.getElementById('f_ckas');
  var lancaEnt=!!(sel&&ckE&&ckE.checked&&rec>0);
  var comAsaas=!!(n>0&&ckA&&ckA.checked&&asaasPronto()&&ASA.podeEditar);var formaAs=asFormaVal('f');
  if(comAsaas&&!formaAs){er.textContent='Ligue pelo menos uma forma de pagamento.';return}
  var txtPar=n>0?(n===1?'1 parcela de ':n+'x de ')+brl(vp)+(n===1?', vence em ':', 1ª em ')+fhData(venc):((document.getElementById('f_par')||{}).value||'');
  var body={lead_id:id,honorario_inicial:ini||'',inicial_recebido:rec||'',parcelas:txtPar,
    honorario_final_estimado:(document.getElementById('f_fin')||{}).value,origem:document.getElementById('f_orig').value};
  if(bt){bt.disabled=true;bt.textContent='Salvando…'}
  er.textContent='';
  api('/api/crm/fechamentos',{method:'POST',body:JSON.stringify(body)}).then(function(){
    // o fechamento já está salvo: daqui pra frente, falha de parcela não desfaz a venda
    var lf=LEADS.find(function(x){return x.id===id});if(lf)lf.etapa='fechado';
    var ids=[],feitos=0,p=Promise.resolve();
    if(lancaEnt)p=p.then(function(){return api('/api/crm/parcelas',{method:'POST',body:JSON.stringify({lead_id:id,descricao:'Entrada dos honorários',valor:rec,vencimento:hojeISOf(),repetir:1,status:'pago'})})})
      .then(function(d){if(d&&d.parcelas&&d.parcelas[0])feitos++});
    var restF=Math.max(0,Math.round((ini-rec)*100)/100);
    var bpF={lead_id:id,descricao:'Honorários iniciais',valor:vp,vencimento:venc,repetir:n};if(pcUltima(restF,n,vp))bpF.soma=restF;
    if(n>0)p=p.then(function(){return api('/api/crm/parcelas',{method:'POST',body:JSON.stringify(bpF)})})
      .then(function(d){ids=((d&&d.parcelas)||[]).map(function(x){return x.id});feitos+=ids.length});
    p.then(function(){
      fecharModal();carregarLeads().then(renderFunil);
      toast('Fechamento registrado — parabéns!'+(feitos?' '+feitos+(feitos>1?' lançamentos':' lançamento')+' no Financeiro.':''));
      if(comAsaas&&ids.length)gerarCobrancaAsaas(ids,null,formaAs);
    },function(e){
      fecharModal();carregarLeads().then(renderFunil);
      toast('Fechamento registrado, mas não consegui lançar tudo no Financeiro ('+e.message+'). Confira as parcelas por lá.','erro');
    });
  },function(e){if(bt){bt.disabled=false;bt.textContent='Salvar fechamento'}er.textContent='Erro: '+e.message});
}

// =============== LEADS (lista) ===============
var LF={q:'',etapa:'',origem:''};
function renderLeads(){
  var el=document.getElementById('vw-leads'),h='';
  var origens={};LEADS.forEach(function(l){origens[l.origem||'anúncio']=1});
  h+='<div class="row"><h2>Leads</h2><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
     '<input id="busca" placeholder="Buscar nome, área ou contato…" style="max-width:220px" value="'+esc(LF.q)+'" oninput="LF.q=this.value;desenhaLeads()"/>'+
     '<select style="max-width:170px" onchange="LF.etapa=this.value;desenhaLeads()"><option value="">Todas as etapas</option>'+
       ETAPAS.map(function(e2){return '<option value="'+e2[0]+'"'+(LF.etapa===e2[0]?' selected':'')+'>'+e2[1]+'</option>'}).join('')+'</select>'+
     '<select style="max-width:150px" onchange="LF.origem=this.value;desenhaLeads()"><option value="">Toda origem</option>'+
       Object.keys(origens).map(function(o){return '<option'+(LF.origem===o?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>'+
     '<button class="btn ghost sm" onclick="exportarLeads()" title="Baixa os leads (com os filtros atuais) em planilha CSV — abre no Excel">'+ic('down',13)+' Exportar</button>'+
     '<button class="btn" onclick="modalNovoLead()">+ Novo</button></div></div>';
  h+='<div class="twrap"><table><thead><tr><th>Nome</th><th>Contato</th><th>Chegada</th><th>Origem</th><th>Área</th><th>Status</th><th>Atualizado</th></tr></thead><tbody id="leadsTb"></tbody></table></div>';
  el.innerHTML=h;
  desenhaLeads();
}
function filtrarLeads(){
  var q=(LF.q||'').toLowerCase();
  return LEADS.filter(function(l){var c=l.conversations||{};
    if(LF.etapa&&(l.etapa||'novo')!==LF.etapa)return false;
    if(LF.origem&&(l.origem||'anúncio')!==LF.origem)return false;
    return !q||String(l.nome||'').toLowerCase().includes(q)||String(l.area_juridica||'').toLowerCase().includes(q)||String(c.contato||'').includes(q)});
}
function exportarLeads(){
  var lista=filtrarLeads();
  if(!lista.length){toast('Nada pra exportar com esses filtros.','erro');return}
  var sep=';';
  var cell=function(v){return '"'+String(v==null?'':v).replace(/"/g,'""').replace(/\\r?\\n/g,' ')+'"'};
  var linhas=[['Nome','Contato','Etapa','Origem','Área','Chegada','Última atualização','Resumo do caso','Observações'].map(cell).join(sep)];
  lista.forEach(function(l){var c=l.conversations||{};
    linhas.push([
      l.nome||c.nome_contato||'',
      c.contato||(l.dados&&l.dados.contato_manual)||'',
      etLabel(l.etapa),
      l.origem||'anúncio',
      l.area_juridica||'',
      l.created_at?new Date(l.created_at).toLocaleDateString('pt-BR'):'',
      l.updated_at?new Date(l.updated_at).toLocaleDateString('pt-BR'):'',
      l.resumo_caso||'',
      l.notas||''
    ].map(cell).join(sep));
  });
  var blob=new Blob(['\\uFEFF'+linhas.join('\\r\\n')],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='leads-'+hojeISOf()+'.csv';
  document.body.appendChild(a);a.click();a.remove();
  toast(lista.length+' lead(s) exportado(s) — abra no Excel ou Google Planilhas');
}
function desenhaLeads(){
  var tb=document.getElementById('leadsTb');if(!tb)return;
  var q=(LF.q||'').toLowerCase();
  var lista=filtrarLeads();
  if(!lista.length){tb.innerHTML='<tr><td colspan="7">'+vz('Nenhum lead por aqui',q||LF.etapa||LF.origem?'Nada bate com esses filtros — limpe a busca ou troque a etapa.':'Os leads da Júria entram sozinhos; pra registrar um contato de indicação, use o botão + Novo.')+'</td></tr>';return}
  var h='';
  lista.forEach(function(l){var c=l.conversations||{};
    var chegada=l.created_at?new Date(l.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
    h+='<tr onclick="abrirLead(\\''+l.id+'\\')"><td><b>'+esc(l.nome||c.nome_contato||'(sem nome)')+'</b></td><td>'+esc(c.contato||(l.dados&&l.dados.contato_manual)||'—')+'</td>'+
       '<td class="mini" style="white-space:nowrap">'+chegada+'</td>'+
       '<td>'+esc(l.origem||'anúncio')+'</td><td>'+esc(l.area_juridica||'—')+'</td>'+
       '<td><span class="st '+esc(l.etapa||'novo')+'">'+esc(etLabel(l.etapa))+'</span></td>'+
       '<td class="mini">'+new Date(l.updated_at).toLocaleDateString('pt-BR')+'</td></tr>'});
  tb.innerHTML=h;
}

// =============== CASOS (a pasta viva do cliente fechado) ===============
var CASOS=[];var CASO=null;var CASO_META=true;
var ST_CASO={ativo:['Ativo','reuniao'],concluido:['Concluído','fechado'],arquivado:['Arquivado','']};
var CASO_ABRIR=null;
function abrirCasoDe(id){CASO_ABRIR=id;irPara('casos')}
function renderCasos(){
  CASO=null;
  // veio de um atalho "📁 Pasta"? abre direto, sem passar pela lista
  if(CASO_ABRIR){var ca=CASO_ABRIR;CASO_ABRIR=null;abrirCaso(ca);return}
  var el=document.getElementById('vw-casos');
  el.innerHTML='<div class="row"><h2>Casos</h2></div>'+skl();
  api('/api/crm/casos').then(function(d){
    CASOS=(d&&d.casos)||[];CASO_META=!!(d&&d.metaDisponivel);
    desenhaCasos();
  }).catch(function(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function desenhaCasos(){
  var el=document.getElementById('vw-casos');if(!el)return;
  var h='<div class="row"><h2>Casos</h2><div style="display:flex;gap:8px;align-items:center"><span class="chip">'+CASOS.length+' caso(s)</span>'+
    '<button class="btn" onclick="modalNovoCaso()">+ Novo caso</button></div></div>';
  if(MODS.intimacoes!==false&&INTIM.temTrat&&INTIM.naoTratadas&&!(EU.acessos&&EU.acessos.intimacoes==='nao'))
    h+='<div class="casoint" onclick="irPara(\\'intimacoes\\')">'+ic('scale')+' <b>'+INTIM.naoTratadas+' intimação(ões) sem destino</b> <span class="mini">· ver na página Intimações</span></div>';
  h+='<p class="mini" style="margin:0 0 14px">A pasta viva de cada cliente fechado: contrato, parcelas, compromissos, demandas, documentos e anotações num lugar só. Fechou no funil, a pasta nasce sozinha — e cliente antigo entra pelo + Novo caso.</p>';
  if(!CASOS.length){h+=vz('Nenhum caso ainda','Quando um lead virar Venda fechada no funil, a pasta dele aparece aqui — ou cadastre um cliente antigo no + Novo caso.');el.innerHTML=h;return}
  h+='<div class="twrap"><table><thead><tr><th>Cliente</th><th>Área</th><th>Contrato</th><th>Parcelas</th><th>Status do caso</th><th>Fechado em</th></tr></thead><tbody>';
  CASOS.forEach(function(x){
    var l=x.lead;var f=x.fechamento;var p=x.parcelas||{};
    var st=(x.caso&&x.caso.status)||'ativo';var r=ST_CASO[st]||ST_CASO.ativo;
    var chips='';
    if(p.atrasadas)chips+='<span class="stp atrasado">'+p.atrasadas+' atrasada(s)</span> ';
    if(p.pendentes)chips+='<span class="stp pendente">'+p.pendentes+' a vencer</span> ';
    if(p.pagas)chips+='<span class="stp pago">'+p.pagas+' paga(s)</span>';
    h+='<tr onclick="abrirCaso(\\''+l.id+'\\')"><td><b>'+esc(l.nome||'(sem nome)')+'</b>'+((x.caso&&x.caso.numero_processo)?'<div class="mini">⚖️ '+esc(x.caso.numero_processo)+'</div>':'')+'</td>'+
      '<td>'+esc(l.area_juridica||'—')+'</td>'+
      '<td style="font-weight:700">'+(f?dinheiro(f.honorario_inicial):'—')+'</td>'+
      '<td>'+(chips||'<span class="mini">—</span>')+'</td>'+
      '<td><span class="st '+r[1]+'">'+r[0]+'</span></td>'+
      '<td class="mini">'+(f&&f.created_at?new Date(f.created_at).toLocaleDateString('pt-BR'):new Date(l.updated_at).toLocaleDateString('pt-BR'))+'</td></tr>';
  });
  el.innerHTML=h+'</tbody></table></div>';
}
function abrirCaso(id){
  var el=document.getElementById('vw-casos');
  el.innerHTML='<div class="row"><h2>Abrindo a pasta…</h2></div>'+skl();
  api('/api/crm/casos/'+id).then(function(d){CASO=d;CASO_META=!!d.metaDisponivel;desenhaCaso()})
    .catch(function(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function desenhaCaso(){
  var el=document.getElementById('vw-casos');if(!el||!CASO)return;
  var d=CASO;var l=d.lead;var c=l.conversations||{};
  var meta=d.caso||{};var st=meta.status||'ativo';
  // pro Cobrar/Pago funcionarem dentro da pasta
  PARC=(d.parcelas||[]).map(function(p){return Object.assign({},p,{leads:{nome:l.nome}})});
  var h='<div class="row"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+
    '<button class="btn ghost sm" onclick="renderCasos()">← Casos</button>'+
    '<div><h2 style="font-size:19px">'+esc(l.nome||'(sem nome)')+'</h2>'+
    '<div class="mini">'+esc(l.area_juridica||'área não informada')+(c.contato?' · '+esc(c.contato):'')+' · origem: '+esc(l.origem||'—')+'</div></div></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
    (CASO_META?'<select style="max-width:150px" onchange="mudarStatusCaso(this.value)">'+
      Object.keys(ST_CASO).map(function(k){return '<option value="'+k+'"'+(st===k?' selected':'')+'>'+ST_CASO[k][0]+'</option>'}).join('')+'</select>':'')+
    (l.conversation_id?'<button class="btn ghost sm" onclick="verConversaDoCaso(\\''+l.id+'\\')">'+ic('chat',13)+' Conversa</button>':'')+
    (c.contato?'<button class="btn ghost sm" onclick="modalGrupo(\\''+l.id+'\\')">'+ic('users',13)+' Grupo</button>':'')+
    '<button class="btn ghost sm" onclick="modalAgendar(\\''+l.id+'\\')">'+ic('cal',13)+' Agendar</button>'+
    '<button class="btn ghost sm" onclick="modalAplicarRotina(null,\\''+l.id+'\\')">Rotina</button>'+
    '<button class="btn sm" onclick="modalNovaDemanda(\\''+l.id+'\\')">+ Demanda</button></div></div>';
  if(l.resumo_caso)h+='<div class="pop" style="margin-top:0">'+esc(l.resumo_caso)+'</div>';
  h+='<div class="g2" style="margin-top:10px">';
  // ---- coluna 1: financeiro do caso ----
  h+='<div><div class="card"><h3>'+ic('money')+' Financeiro do caso</h3>';
  var f=(d.fechamentos||[])[0];
  if(f){
    h+='<div class="hono" style="margin-bottom:10px">'+
      '<div class="h gold"><div class="v">'+dinheiro(f.honorario_inicial)+'</div><div class="t">Honorário inicial</div></div>'+
      '<div class="h green"><div class="v">'+dinheiro(f.inicial_recebido)+'</div><div class="t">Já recebido</div></div>'+
      '<div class="h"><div class="v">'+(f.honorario_final_estimado?dinheiro(f.honorario_final_estimado):'—')+'</div><div class="t">Final (estimativa)</div></div></div>';
    if(f.parcelas)h+='<div class="mini" style="margin:-4px 0 8px">Combinado: '+esc(f.parcelas)+'</div>';
  }else h+='<div class="mini" style="margin-bottom:8px">Sem contrato registrado — mova o lead pra Venda fechada no funil pra registrar.</div>';
  if((d.parcelas||[]).length){
    h+='<div style="overflow-x:auto;margin:0 -6px"><table style="min-width:340px"><thead><tr><th>Parcela</th><th>Venc.</th><th>Status</th><th></th></tr></thead><tbody>';
    d.parcelas.forEach(function(p){
      var stp=stParc(p);
      var vc=String(p.vencimento).split('-');var venc=vc.length===3?vc[2]+'/'+vc[1]:p.vencimento;
      h+='<tr style="cursor:default"><td>'+brl(p.valor)+(p.descricao?'<div class="mini">'+esc(p.descricao)+'</div>':'')+'</td><td class="mini">'+venc+'</td>'+
        '<td><span class="stp '+stp+'">'+(stp==='pago'?'Paga':stp==='atrasado'?'Atrasada':'Pendente')+'</span></td>'+
        '<td style="white-space:nowrap;text-align:right">'+
        (stp!=='pago'?'<button class="btn ghost sm" onclick="modalCobrar(\\''+p.id+'\\')">'+ic('chat',13)+'</button> <button class="btn sm" onclick="mudarParcelaCaso(\\''+p.id+'\\',\\'pago\\')">'+ic('check',13)+'</button>':'')+
        '</td></tr>';
    });
    h+='</tbody></table></div>';
  }else h+='<div class="mini">Nenhuma parcela cadastrada ainda.</div>';
  h+='<button class="btn ghost sm" style="margin-top:10px" onclick="modalParcela(\\''+l.id+'\\')">+ Nova parcela</button></div>';
  // documentos
  h+='<div class="card" style="margin-top:12px"><h3>'+ic('doc')+' Documentos prontos <small>· gerados com os dados do caso — revise e complete os campos em branco</small></h3>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'+
    '<button class="btn ghost sm" onclick="gerarDoc(\\'procuracao\\')">'+ic('scale',13)+' Procuração</button>'+
    '<button class="btn ghost sm" onclick="gerarDoc(\\'contrato\\')">'+ic('pen',13)+' Contrato de honorários</button>'+
    '<button class="btn ghost sm" onclick="gerarDoc(\\'hipo\\')">'+ic('doc',13)+' Declaração de hipossuficiência</button>'+
    '</div></div>';
  h+='<div class="card" style="margin-top:12px"><h3>'+ic('clip')+' Documentos do caso <small>· arquivos da conversa no WhatsApp</small></h3>';
  if((d.documentos||[]).length){
    d.documentos.forEach(function(doc){
      var nome=String(doc.path).split('/').pop();
      h+='<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--linha);font-size:12.5px">'+
        '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(nome)+'</span>'+
        '<span class="mini" style="white-space:nowrap">'+new Date(doc.em).toLocaleDateString('pt-BR')+'</span>'+
        (/^[A-Za-z0-9._\\/-]{1,200}$/.test(String(doc.path||''))?'<button class="btn ghost sm" onclick="baixarAnexo(\\''+esc(doc.path)+'\\')">'+ic('down',13)+' Baixar</button>':'')+'</div>';
    });
  }else h+='<div class="mini">Nenhum arquivo ainda — tudo que o cliente mandar na conversa (PDF, foto de documento…) aparece aqui.</div>';
  h+='</div></div>';
  // ---- coluna 2: processo + agenda + demandas ----
  h+='<div><div class="card"><h3>'+ic('radar')+' Processo &amp; radar</h3>';
  if(CASO_META){
    h+='<label>Número do processo (CNJ)</label><div class="duo"><input id="cs_proc" placeholder="0000000-00.0000.0.00.0000" value="'+esc(meta.numero_processo||'')+'"/>'+
      '<button class="btn sm" onclick="salvarProcessoCaso()">Salvar</button></div>';
    if(meta.numero_processo){
      var RST={ok:['Radar ativo — processo encontrado','var(--ok)'],
        nao_encontrado:['Ainda não encontrado na base pública','var(--dourado)'],
        numero_invalido:['Número inválido ou tribunal não suportado','var(--erro)'],
        erro:['Base do CNJ não respondeu na última tentativa','var(--erro)']};
      var rs=meta.radar_status?RST[meta.radar_status]:null;
      h+='<div style="display:flex;gap:9px;align-items:center;margin-top:10px;flex-wrap:wrap">'+
        (rs?'<span class="mini"><b style="color:'+rs[1]+'">● '+rs[0]+'</b>'+(meta.radar_checado_em?' · verificado '+horaCurta(meta.radar_checado_em):'')+'</span>'
           :'<span class="mini">O radar verifica 2x por dia, sozinho.</span>')+
        '<button class="btn ghost sm" id="rdBt" onclick="verificarRadar()">'+ic('rfs',13)+' Verificar agora</button></div>';
      if(meta.radar_detalhe)h+='<div class="mini" style="margin-top:5px">'+esc(meta.radar_detalhe)+'</div>';
      var movs=d.movimentos||[];
      MOVS_CASO=movs;
      // "Avisar cliente": só com conversa no WhatsApp e pra quem pode responder em Conversas (o servidor confere de novo)
      var podeAvisarMov=!!(l.conversation_id&&c.contato)&&(EU.admin||!EU.acessos||EU.acessos.conversas==null||EU.acessos.conversas==='edita');
      if(movs.length){
        h+='<div style="margin-top:12px"><div class="mini" style="font-weight:800;letter-spacing:1.2px;text-transform:uppercase;font-size:9.5px;margin-bottom:3px">Últimas movimentações</div>';
        movs.slice(0,6).forEach(function(m,iMov){
          h+='<div style="display:flex;gap:9px;padding:6px 0;border-bottom:1px solid var(--linha);font-size:12px;align-items:baseline">'+
            '<span class="mini" style="white-space:nowrap;font-variant-numeric:tabular-nums">'+new Date(m.data).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'})+'</span>'+
            '<span style="min-width:0;flex:1">'+esc(m.nome)+(m.complemento?' <span class="mini">('+esc(m.complemento)+')</span>':'')+'</span>'+
            '<span style="display:flex;gap:5px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end">'+
            (podeAvisarMov?'<button class="btn ghost sm" style="padding:2px 9px;font-size:10.5px" id="avmov'+iMov+'" onclick="avisarMov('+iMov+')" title="Mandar esta novidade pro cliente no WhatsApp — você revisa o texto antes">'+(MOVS_AVISADAS[chaveMov(m)]?'Avisado ✓':'Avisar cliente')+'</button>':'')+
            '<button class="btn ghost sm" style="padding:2px 9px;font-size:10.5px" onclick="demandaDaMov('+iMov+')" title="Criar demanda com prazo a partir desta movimentação">+ prazo</button></span></div>';
        });
        h+='</div>';
      }
      h+='<div class="mini" style="margin-top:9px;opacity:.75">Consulta pública · Fonte: DataJud/CNJ · pode haver atraso de dias em relação ao tribunal · não substitui a intimação oficial</div>';
    }else{
      h+='<div class="mini" style="margin-top:8px">Cole e salve o número: o radar passa a vigiar o processo e te avisa quando ele andar (notificação no celular). Consulta pública do CNJ, sem custo.</div>';
    }
  }else h+='<div class="mini">Peça pra HENRIQUECER ativar a pasta completa (migração v2.5) pra guardar o número do processo e o status do caso.</div>';
  h+='</div>';
  if(CASO_META){
    h+='<div class="card" style="margin-top:12px"><h3>'+ic('board')+' Detalhes do caso</h3>'+
      '<div class="duo"><div><label>Responsável</label><input id="cs_resp" placeholder="Dra. Ana" value="'+esc(meta.responsavel||'')+'"/></div>'+
      '<div><label>Valor da causa (R$)</label><input id="cs_vcausa" type="number" placeholder="25000" value="'+(meta.valor_causa?Number(meta.valor_causa):'')+'"/></div></div>'+
      '<label>Protocolo/requerimento (ex.: INSS)</label><input id="cs_protoc" placeholder="123456789-0" value="'+esc(meta.protocolo||'')+'"/>'+
      '<label>Anotações do caso</label><textarea id="cs_notas" rows="3" placeholder="Estratégia, combinados com o cliente, próximos passos…">'+esc(meta.notas||'')+'</textarea>'+
      '<button class="btn sm" style="margin-top:10px" onclick="salvarDetalhesCaso()">Salvar detalhes</button></div>';
  }
  h+='<div class="card" style="margin-top:12px"><h3>'+ic('cal')+' Compromissos</h3>';
  if((d.eventos||[]).length){
    d.eventos.slice(0,8).forEach(function(e){
      var dt=new Date(e.inicio);var s=e.status||(e.concluido?'realizada':'pendente');
      h+='<div class="meet"><div class="dt"><b>'+dt.getDate()+'</b><small>'+dt.toLocaleDateString('pt-BR',{month:'short'})+'</small></div>'+
        '<div style="min-width:0"><b>'+esc(e.titulo)+'</b><div class="mini">'+dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+esc(e.local||'')+' · '+(s==='realizada'?'✓ realizada':s==='nao_compareceu'?'não compareceu':'pendente')+'</div></div></div>';
    });
  }else h+='<div class="mini">Nenhum compromisso com este cliente ainda.</div>';
  h+='</div>';
  h+='<div class="card" style="margin-top:12px"><h3>✅ Demandas do caso</h3>';
  if((d.demandas||[]).length){
    d.demandas.forEach(function(dm){
      var pi=przInfo(dm);
      h+='<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--linha);font-size:12.5px;cursor:pointer" onclick="DEM_ABRIR=\\''+dm.id+'\\';irPara(\\'demandas\\')">'+
        '<span style="flex:1;min-width:0">'+(dm.status==='concluida'?'<s style="opacity:.6">':'')+esc(dm.titulo)+(dm.status==='concluida'?'</s>':'')+
        (dm.responsavel?' <span class="resp" style="margin:0">'+esc(dm.responsavel)+'</span>':'')+'</span>'+
        (pi?'<span class="prz'+pi.cls+'" style="margin:0">'+esc(pi.txt)+'</span>':'')+
        (dm.status!=='concluida'?'<button class="bic" title="Concluir demanda" style="color:var(--ok)" onclick="event.stopPropagation();concluirDemandaCaso(\\''+dm.id+'\\')">'+ic('check',14)+'</button>':'')+'</div>';
    });
  }else h+='<div class="mini">Nenhuma demanda vinculada — crie com o botão + Demanda aí em cima.</div>';
  h+='</div></div></div>';
  // ---- anotações ----
  h+='<div class="card" style="margin-top:12px">'+cmtHtml('lead',l.id)+'</div>';
  el.innerHTML=h;
  carregarComentarios('lead',l.id);
}
function mudarStatusCaso(st){
  if(!CASO)return;
  api('/api/crm/casos/'+CASO.lead.id,{method:'PATCH',body:JSON.stringify({status:st})})
    .then(function(){toast('Caso marcado como '+(ST_CASO[st]||['?'])[0].toLowerCase())})
    .catch(function(e){toast(e.message,'erro')});
}
function salvarProcessoCaso(){
  if(!CASO)return;
  var n=((document.getElementById('cs_proc')||{}).value||'').trim();
  api('/api/crm/casos/'+CASO.lead.id,{method:'PATCH',body:JSON.stringify({numero_processo:n})})
    .then(function(){toast(n?'Número salvo — radar de olho no processo ⚖️':'Número removido');abrirCaso(CASO.lead.id)})
    .catch(function(e){toast(e.message,'erro')});
}
function salvarDetalhesCaso(){
  if(!CASO)return;
  api('/api/crm/casos/'+CASO.lead.id,{method:'PATCH',body:JSON.stringify({
    responsavel:((document.getElementById('cs_resp')||{}).value||'').trim(),
    valor_causa:(document.getElementById('cs_vcausa')||{}).value,
    protocolo:((document.getElementById('cs_protoc')||{}).value||'').trim(),
    notas:((document.getElementById('cs_notas')||{}).value||'')
  })})
    .then(function(d){
      if(d&&d.pendenteMigracao)toast('Salvei o básico — responsável/valor/protocolo precisam de uma atualização do sistema. Avise a HENRIQUECER.','erro');
      else toast('Detalhes do caso salvos');
    })
    .catch(function(e){toast(e.message,'erro')});
}
function verificarRadar(){
  if(!CASO)return;
  var bt=document.getElementById('rdBt');
  if(bt){bt.disabled=true;bt.textContent='Consultando o CNJ…'}
  api('/api/crm/casos/'+CASO.lead.id+'/radar',{method:'POST'})
    .then(function(d){
      toast(d.novas?('⚖️ '+d.novas+' movimentação(ões) nova(s)!'):('Consulta feita — '+(d.msg||'sem novidade')),d.ok?undefined:'erro');
      abrirCaso(CASO.lead.id);
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Verificar agora'}toast(e.message,'erro')});
}
function mudarParcelaCaso(id,st){
  api('/api/crm/parcelas/'+id,{method:'PATCH',body:JSON.stringify({status:st})})
    .then(function(){if(CASO)abrirCaso(CASO.lead.id)})
    .catch(function(e){toast(e.message,'erro')});
}
var CHAT_ABRIR=null;
function verConversaDoCaso(id){CHAT_ABRIR=id;WCV.filtro='todas';irPara('conversas')}
function modalNovoCaso(){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Novo caso</h3>'+
   '<p class="mini">Pra cliente que fechou fora do funil (cliente antigo, indicação direta…). Ele entra direto na aba Casos, com pasta própria.</p>'+
   '<label>Nome do cliente *</label><input id="nc_nome" placeholder="Maria da Silva"/>'+
   '<div class="duo"><div><label>WhatsApp (opcional)</label><input id="nc_ctt" placeholder="82999998888"/></div>'+
   '<div><label>Área</label><input id="nc_area" placeholder="previdenciário"/></div></div>'+
   '<div class="duo"><div><label>Nº do processo (CNJ — liga o radar ⚖️)</label><input id="nc_proc" placeholder="0000000-00.0000.0.00.0000"/></div>'+
   '<div><label>Protocolo/requerimento (ex.: INSS)</label><input id="nc_protoc" placeholder="123456789-0"/></div></div>'+
   '<div class="duo"><div><label>Honorário contratado (R$)</label><input id="nc_hon" type="number" placeholder="3000"/></div>'+
   '<div><label>Já recebido (R$)</label><input id="nc_rec" type="number" placeholder="1000"/></div></div>'+
   '<div class="duo"><div><label>Valor da causa (R$, opcional)</label><input id="nc_vcausa" type="number" placeholder="25000"/></div>'+
   '<div><label>Responsável</label><input id="nc_resp" placeholder="Dra. Ana"/></div></div>'+
   '<label>Origem</label><select id="nc_orig">'+ORIGENS.map(function(o){return '<option>'+esc(o)+'</option>'}).join('')+'</select>'+
   '<div class="erroMsg" id="nc_err"></div>'+
   '<button class="btn" style="width:100%;margin-top:12px" id="nc_bt" onclick="salvarNovoCaso()">Criar caso</button>');
  var s=document.getElementById('nc_orig');if(s)s.value='indicação';
}
function salvarNovoCaso(){
  var nome=((document.getElementById('nc_nome')||{}).value||'').trim();
  var err=document.getElementById('nc_err');var bt=document.getElementById('nc_bt');
  if(!nome){if(err)err.textContent='Informe o nome do cliente.';return}
  if(bt){bt.disabled=true;bt.textContent='Criando…'}
  api('/api/crm/casos',{method:'POST',body:JSON.stringify({
    nome:nome,
    contato:((document.getElementById('nc_ctt')||{}).value||'').trim(),
    area_juridica:((document.getElementById('nc_area')||{}).value||'').trim(),
    numero_processo:((document.getElementById('nc_proc')||{}).value||'').trim(),
    protocolo:((document.getElementById('nc_protoc')||{}).value||'').trim(),
    valor_causa:(document.getElementById('nc_vcausa')||{}).value,
    responsavel:((document.getElementById('nc_resp')||{}).value||'').trim(),
    honorario_inicial:(document.getElementById('nc_hon')||{}).value,
    inicial_recebido:(document.getElementById('nc_rec')||{}).value,
    origem:((document.getElementById('nc_orig')||{}).value)||'indicação'
  })})
    .then(function(d){fecharModal();toast('Caso criado — pasta pronta 📁');carregarLeads().then(function(){abrirCaso(d.lead_id)})})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Criar caso'}if(err)err.textContent=e.message});
}

// =============== CONVERSAS (estilo WhatsApp Web) ===============
var WCV={filtro:'todas',busca:''};
var FOTOS={};
function horaCurta(iso){
  if(!iso)return '';
  var d=new Date(iso);
  return d.toDateString()===new Date().toDateString()
    ? d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
    : d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
}
function renderConversas(){
  var el=document.getElementById('vw-conversas');
  // a tela volta pro "Selecione uma conversa": nada fica aberto por baixo (senão o contador dela
  // ficaria escondido e as mensagens novas seriam dadas como vistas sem ninguém ver)
  if(!CHAT_ABRIR){CHAT_ATUAL=null;OUTRO_ATUAL=null;MSGS_CHAT=[];CHAT_CARREGANDO=false}
  var h='<div class="row"><h2>Conversas</h2></div>';
  h+='<div class="convgrid"><div class="walist">'+
    '<div class="wlhd">'+
      '<div class="wbusca">🔍<input id="wbusca" placeholder="Pesquisar conversa" value="'+esc(WCV.busca)+'" oninput="WCV.busca=this.value;desenhaListaConv()"/></div>'+
      '<div class="wchips" id="wchips">'+chipsConv()+'</div>'+
      '<div class="wavis hidden" id="wavis">⚠️ WhatsApp do escritório desconectado — mensagens não entram nem saem. Avise o suporte HENRIQUECER.</div>'+
    '</div>'+
    '<div class="wlitens" id="wlitens"></div>'+
  '</div>'+
  '<div class="wachat"><div class="wahd" id="wahd"><div class="wava">?</div><div><b>Selecione uma conversa</b><small>na lista ao lado</small></div></div>'+
  '<div class="wabody" id="cchat"><div class="vazio" style="color:#8696a0">As mensagens aparecem aqui, como no WhatsApp.</div></div>'+
  '<div class="wrpanel hidden" id="wrpanel"></div>'+
  '<div class="wagpend hidden" id="wagpend"></div>'+
  '<div class="wfoot" id="wfoot">🔒 Selecione uma conversa pra ver e responder.</div>'+
  '</div></div>';
  el.innerHTML=h;
  desenhaListaConv();
  carregarFechadas().then(function(f){
    if(f.ligou&&CHAT_ATUAL)abrirChat(CHAT_ATUAL);
    else if(f.ligou&&OUTRO_ATUAL)abrirChatOutro(OUTRO_ATUAL);
    if(f.ligou||f.mudou)desenhaListaConv();
  });
  carregarPrevias();
  carregarFixadas();
  checarStatusWhats();
  // veio da pasta do caso? abre direto a conversa do cliente
  if(CHAT_ABRIR){var caAbrir=CHAT_ABRIR;CHAT_ABRIR=null;abrirChat(caAbrir)}
}
var FIXADAS=[];
function carregarFixadas(){
  api('/api/crm/fixadas').then(function(d){
    FIXADAS=(d&&d.fixadas)||[];
    desenhaListaConv();
  }).catch(function(){});
}
function ordenaFixadas(lista,cidDe){
  var fixos=[],resto=[];
  lista.forEach(function(x){(FIXADAS.indexOf(cidDe(x))>-1?fixos:resto).push(x)});
  fixos.sort(function(a,b){return FIXADAS.indexOf(cidDe(a))-FIXADAS.indexOf(cidDe(b))});
  return fixos.concat(resto);
}
function pinBt(cid){
  var fix=FIXADAS.indexOf(cid)>-1;
  return '<button class="wpinbt'+(fix?' on':'')+'" title="'+(fix?'Desafixar':'Fixar no topo (máx. 3)')+'" onclick="event.stopPropagation();togglePin(\\''+cid+'\\')">'+ic('pin',13)+'</button>';
}
function togglePin(cid){
  if(FIXADAS.indexOf(cid)>-1){
    api('/api/crm/fixadas/'+cid,{method:'DELETE'})
      .then(function(){FIXADAS=FIXADAS.filter(function(x){return x!==cid});desenhaListaConv()})
      .catch(function(e){toast(e.message,'erro')});
  }else{
    api('/api/crm/fixadas/'+cid,{method:'POST'})
      .then(function(){FIXADAS.push(cid);desenhaListaConv()})
      .catch(function(e){toast(e.message,'erro')});
  }
}
var WSTAT={t:0,v:null};
function checarStatusWhats(){
  var av=document.getElementById('wavis');if(!av)return;
  if(WSTAT.v===false)av.classList.remove('hidden');
  if(Date.now()-WSTAT.t<60000)return;
  WSTAT.t=Date.now();
  api('/api/crm/whats/status').then(function(d){
    WSTAT.v=d?d.conectado:null;
    var a2=document.getElementById('wavis');
    if(a2)a2.classList.toggle('hidden',WSTAT.v!==false);
  }).catch(function(){});
}
function desenhaListaConv(){
  var box=document.getElementById('wlitens');if(!box)return;
  if(WCV.filtro==='outros'){desenhaListaOutros();return}
  if(WCV.filtro==='fechadas'){desenhaListaFechadas();return}
  var q=(WCV.busca||'').toLowerCase();
  var lista=LEADS.filter(function(l){
    if(!l.conversation_id)return false;
    if(estaFechada(l.conversation_id))return false; // fechada mora só na aba Fechadas
    var c=l.conversations||{};
    if(WCV.filtro==='triagem'&&c.status!=='ativo')return false;
    if(WCV.filtro==='precisam'&&c.status!=='encaminhado'&&c.status!=='pausado')return false;
    if(q&&!(String(l.nome||c.nome_contato||'').toLowerCase().includes(q)||String(l.area_juridica||'').toLowerCase().includes(q)||String(c.contato||'').includes(q)))return false;
    return true;
  });
  if(!lista.length){box.innerHTML='<div class="vazio" style="color:#8696a0;padding:30px 16px">Nenhuma conversa aqui.</div>';return}
  lista.sort(function(a,b){return ultimaAtividade(b.conversation_id,b.updated_at)-ultimaAtividade(a.conversation_id,a.updated_at)});
  lista=ordenaFixadas(lista,function(l){return l.conversation_id});
  box.innerHTML=lista.map(function(l){
    var c=l.conversations||{};
    var nome=l.nome||c.nome_contato||'(sem nome)';
    var p=PREVIAS[l.conversation_id];
    var fix=FIXADAS.indexOf(l.conversation_id)>-1;
    var previa=p?previaTexto(p):esc(l.resumo_caso||l.area_juridica||c.contato||'');
    var hora=p?horaCurta(p.em):horaCurta(l.updated_at);
    var novas=CHAT_ATUAL===l.id&&telaEmUso()?0:naoLidas(l.conversation_id,p);
    return '<div class="witem'+(fix?' fx':'')+(CHAT_ATUAL===l.id?' on':'')+'" data-id="'+l.id+'" onclick="abrirChat(\\''+l.id+'\\')">'+
      '<div class="wava" id="wav-'+l.id+'">'+esc(String(nome).trim().charAt(0).toUpperCase()||'?')+'</div>'+
      '<div class="wtx"><b>'+esc(nome)+'</b><small>'+(fix?'<span class="wpinico">📌</span> ':'')+(l.atendente_id?'<span class="wcom">'+esc(l.atendente_id===euId()?'com você':'com '+String(l.atendente_nome||'outra pessoa').split(/\\s+/)[0])+'</span> ':'')+previa+'</small></div>'+
      '<div class="wmeta2"><span class="whora'+(novas?' nv':'')+'">'+hora+'</span>'+
      (novas?'<span class="wbadge">'+(novas>9?'9+':novas)+'</span>':'')+
      pinBt(l.conversation_id)+'</div>'+
    '</div>'}).join('');
  lista.forEach(function(l){pintarFotoLead(l.id,'wav-'+l.id)});
}
// ---------- conversa ao vivo: atualiza sozinha, marca o que já foi visto ----------
var VISTO={},VISTO_DE='';
function chaveVisto(){return 'crm_visto_'+((EU&&EU.id)||'')}
function carregarVisto(){var k=chaveVisto();if(k===VISTO_DE)return;VISTO_DE=k;try{VISTO=JSON.parse(localStorage.getItem(k)||'{}')||{}}catch(e){VISTO={}}}
function telaEmUso(){return !document.hidden&&(!document.hasFocus||document.hasFocus())}
var CHAT_BUSY=false,CHAT_CARREGANDO=false,CONV_N=0,PREV_SIG='',CONV_ERROS=0,LEADS_BUSY=false;
function convAberta(){if(OUTRO_ATUAL)return OUTRO_ATUAL;if(!CHAT_ATUAL)return null;var l=LEADS.find(function(x){return x.id===CHAT_ATUAL});return l?l.conversation_id:null}
function marcarVisto(){
  carregarVisto();
  var cid=convAberta();if(!cid||!telaEmUso())return;
  if(!(MSGS_CHAT||[]).length)return;
  var ult=(MSGS_CHAT||[])[(MSGS_CHAT||[]).length-1];
  var quando=ult&&ult.created_at?ult.created_at:new Date().toISOString();
  if(VISTO[cid]&&Date.parse(VISTO[cid])>=Date.parse(quando))return;
  VISTO[cid]=quando;
  var ks=Object.keys(VISTO);
  if(ks.length>400){ks.sort(function(a,b){return Date.parse(VISTO[a])-Date.parse(VISTO[b])}).slice(0,ks.length-400).forEach(function(k){delete VISTO[k]})}
  try{localStorage.setItem(chaveVisto(),JSON.stringify(VISTO))}catch(e){}
  desenhaListaConv();
}
// quantas mensagens do cliente chegaram DEPOIS da última vez que esta conversa foi aberta aqui
function naoLidas(cid,p){
  carregarVisto();
  if(!p)return 0;var v=VISTO[cid];if(!v)return p.novas||0;var t=Date.parse(v);
  if(p.novasEm)return p.novasEm.filter(function(x){return Date.parse(x)>t}).length;
  return t>=Date.parse(p.em)?0:(p.novas||0);
}
function ultimaAtividade(cid,reserva){var p=PREVIAS[cid];return Date.parse((p&&p.em)||reserva||0)||0}
function htmlMsgsDe(lista,i0){
  var h='',ant=i0>0?lista[i0-1]:null;
  var diaAnt=ant?String(ant.created_at).slice(0,10):'',roleAnt=ant?ant.role:'';
  for(var i=i0;i<lista.length;i++){var m=lista[i];var dia=String(m.created_at).slice(0,10);
    if(dia!==diaAnt){h+='<div class="wdia">'+rotuloDia(m.created_at)+'</div>';diaAnt=dia;roleAnt=''}
    h+=renderMsgWA(m,m.role!==roleAnt);roleAnt=m.role}
  return h;
}
function trocaBolhasMudadas(box,ant,novas){
  for(var i=0;i<ant.length&&i<novas.length;i++){
    if(novas[i].id&&novas[i].id===ant[i].id&&(String(novas[i].content||'')!==String(ant[i].content||'')||(novas[i].apagada_em||'')!==(ant[i].apagada_em||'')||(novas[i].editada_em||'')!==(ant[i].editada_em||''))){
      var bb=box.querySelector('[data-mid="'+novas[i].id+'"]');
      if(bb)bb.outerHTML=renderMsgWA(novas[i],bb.classList.contains('ini'));
    }
  }
}
function atualizarChatAberto(){
  var id=CHAT_ATUAL,cid=OUTRO_ATUAL;if((!id&&!cid)||CHAT_BUSY)return;
  var box=document.getElementById('cchat');if(!box||CHAT_CARREGANDO)return;
  CHAT_BUSY=true;
  var rota=id?'/api/crm/leads/'+id+'/mensagens':'/api/crm/outros/'+cid+'/mensagens';
  // conferência leve: só as últimas 40. Se não encaixar no que está na tela, busca a conversa toda.
  api(rota+'?ultimas=40').then(function(d){
    var fim=d.mensagens||[],ant0=MSGS_CHAT||[];
    if(!fim.length)return {mensagens:ant0};
    var k=-1;for(var j=ant0.length-1;j>=0;j--)if(ant0[j].id===fim[0].id){k=j;break}
    if(k<0)return ant0.length?api(rota):{mensagens:fim};
    return {mensagens:ant0.slice(0,k).concat(fim)};
  }).then(function(d){
    CHAT_BUSY=false;
    if(id!==CHAT_ATUAL||cid!==OUTRO_ATUAL)return;
    var novas=d.mensagens||[],ant=MSGS_CHAT||[];
    if(!novas.length&&!ant.length)return;
    var cresceu=novas.length>ant.length;
    var base=ant.length>0&&novas.length>=ant.length;
    for(var i=0;base&&i<ant.length;i++)if(novas[i].id!==ant[i].id)base=false;
    // bolha provisória (o que acabou de ser enviado daqui) some quando a versão do servidor chega
    if(cresceu&&box.querySelector('.wam:not([data-mid])'))base=false;
    if(base&&!cresceu){
      trocaBolhasMudadas(box,ant,novas);
      for(i=0;i<ant.length;i++)if((novas[i].entrega||'')!==(ant[i].entrega||'')){
        var sp=box.querySelector('[data-mid="'+novas[i].id+'"] .wtick');if(sp)sp.outerHTML=tickHtml(novas[i]).trim()}
      MSGS_CHAT=novas;return;
    }
    if(!cresceu&&novas.length===ant.length&&!base&&ant.length&&novas[novas.length-1].id===ant[ant.length-1].id)return;
    var perto=box.scrollHeight-box.scrollTop-box.clientHeight<160;
    if(base){
      trocaBolhasMudadas(box,ant,novas);
      for(i=0;i<ant.length;i++)if((novas[i].entrega||'')!==(ant[i].entrega||'')){
        var sp2=box.querySelector('[data-mid="'+novas[i].id+'"] .wtick');if(sp2)sp2.outerHTML=tickHtml(novas[i]).trim()}
      box.insertAdjacentHTML('beforeend',htmlMsgsDe(novas,ant.length));
    }else{
      if(document.querySelector('#cchat audio')&&!cresceu)return; // não corta um áudio tocando à toa
      box.innerHTML=htmlMsgsDe(novas,0);
    }
    var chegouDoCliente=novas.slice(ant.length).some(function(m){return m.role==='user'});
    MSGS_CHAT=novas;
    if(perto||!base)box.scrollTop=box.scrollHeight;
    if(chegouDoCliente&&novas.slice(ant.length).some(function(m){return m.canal==='avisos'}))ajustarCanalChat();
    marcarVisto();
  }).catch(function(e){CHAT_BUSY=false;if(!e||!e.status||e.status>=500)CONV_ERROS++}); // recusa (403/404) não é servidor fora do ar
}
function convSondar(){
  var vw=document.getElementById('vw-conversas');
  if(!vw||vw.classList.contains('hidden')||document.hidden||!tk())return;
  CONV_N++;
  // servidor com problema: confere bem mais devagar (5 s → 20 s → 40 s) até voltar
  if(CONV_ERROS>0&&CONV_N%(CONV_ERROS>3?8:4)!==0)return;
  if(CONV_N%12===0&&!LEADS_BUSY){
    LEADS_BUSY=true;
    carregarLeads().then(function(){LEADS_BUSY=false;carregarFechadas().then(function(f){if(f.mudou)desenhaListaConv();carregarPrevias()})}).catch(function(){LEADS_BUSY=false;CONV_ERROS++});
    if(WCV.filtro==='outros'&&OUTROS!==null)api('/api/crm/outros').then(function(d){OUTROS=(d&&d.conversas)||[];if(WCV.filtro==='outros')desenhaListaOutros()}).catch(function(){});
  }else if(CONV_N%3===0)carregarPrevias();
  atualizarChatAberto();
}
setInterval(convSondar,5000);
document.addEventListener('visibilitychange',function(){if(!document.hidden){convSondar();marcarVisto()}});
window.addEventListener('focus',function(){marcarVisto()});

var PREVIAS={};
function previaTexto(p){
  var quem=p.role==='advogado'?'Você:'+tickHtml(p)+' ':p.role==='assistant'?'Júria:'+tickHtml(p)+' ':'';
  return quem+esc(String(p.content||'').replace(/\\[(arquivo|audio):[^\\]]+\\]/g,'').trim());
}
var PREV_BUSY=false;
function carregarPrevias(){
  if(PREV_BUSY)return;PREV_BUSY=true;
  api('/api/crm/conversas-previa').then(function(d){
    PREV_BUSY=false;CONV_ERROS=0;
    var nv=(d&&d.previas)||{},sig=JSON.stringify(nv)+'|'+LEADS.length;
    PREVIAS=nv;
    if(sig===PREV_SIG&&document.getElementById('wlitens')&&document.getElementById('wlitens').children.length)return;
    PREV_SIG=sig;
    desenhaListaConv();
  }).catch(function(){PREV_BUSY=false;CONV_ERROS++});
}
function pintarFotoLead(leadId,elId){
  var aplica=function(url){var av=document.getElementById(elId);
    if(av&&url){av.style.backgroundImage='url('+url+')';av.style.backgroundSize='cover';av.style.backgroundPosition='center';av.textContent=''}};
  if(leadId in FOTOS){aplica(FOTOS[leadId]);return}
  api('/api/crm/leads/'+leadId+'/foto').then(function(d){FOTOS[leadId]=d.url||null;aplica(d.url)}).catch(function(){FOTOS[leadId]=null});
}
// ---- aba "Outros": conversas do WhatsApp fora do funil da Júria ----
var OUTROS=null;
var OUTROS_SOLISTA=false;
function desenhaListaOutros(){
  var box=document.getElementById('wlitens');if(!box)return;
  if(OUTROS===null){
    box.innerHTML='<div class="vazio" style="color:#8696a0;padding:30px 16px">Carregando…</div>';
    api('/api/crm/outros').then(function(d){OUTROS=(d&&d.conversas)||[];OUTROS_SOLISTA=!!(d&&d.soLista);if(WCV.filtro==='outros')desenhaListaOutros()})
      .catch(function(){OUTROS=[];if(WCV.filtro==='outros')desenhaListaOutros()});
    return;
  }
  var q=(WCV.busca||'').toLowerCase();
  var lista=OUTROS.filter(function(c){
    if(estaFechada(c.id))return false;
    return !q||String(c.nome_contato||'').toLowerCase().includes(q)||String(c.contato||'').includes(q);
  });
  if(!lista.length){box.innerHTML='<div class="vazio" style="color:#8696a0;padding:30px 16px">Nada por aqui ainda. Conversas do dia a dia do WhatsApp (que a Júria não atende) vão aparecendo nesta aba.</div>';return}
  lista.sort(function(a,b){return ultimaAtividade(b.id,b.updated_at)-ultimaAtividade(a.id,a.updated_at)});
  lista=ordenaFixadas(lista,function(c){return c.id});
  box.innerHTML=lista.map(function(c){
    var nome=c.nome_contato||c.contato||'(sem nome)';
    var p=PREVIAS[c.id];
    var fix=FIXADAS.indexOf(c.id)>-1;
    var previa=p?previaTexto(p):esc(c.contato||'');
    var novas=OUTRO_ATUAL===c.id&&telaEmUso()?0:naoLidas(c.id,p);
    return '<div class="witem'+(fix?' fx':'')+(OUTRO_ATUAL===c.id?' on':'')+'" data-id="o-'+c.id+'" onclick="abrirChatOutro(\\''+c.id+'\\')">'+
      '<div class="wava">'+esc(String(nome).trim().charAt(0).toUpperCase()||'?')+'</div>'+
      '<div class="wtx"><b>'+esc(nome)+'</b><small>'+(fix?'<span class="wpinico">📌</span> ':'')+previa+'</small></div>'+
      '<div class="wmeta2"><span class="whora'+(novas?' nv':'')+'">'+horaCurta(p?p.em:c.updated_at)+'</span>'+
      (novas?'<span class="wbadge">'+(novas>9?'9+':novas)+'</span>':'')+
      pinBt(c.id)+'</div>'+
    '</div>'}).join('');
}
// ---------- conversas fechadas (aba "Fechadas") + editar/apagar mensagem ----------
var FECH={disp:false,msgs:false,mapa:{}};
function podeAgendaEd(){return !!EU&&(EU.admin||!EU.acessos||EU.acessos.agenda==null||EU.acessos.agenda==='edita')}
function podeConv(){return !!EU&&(EU.admin||!EU.acessos||EU.acessos.conversas==null||EU.acessos.conversas==='edita')}
function estaFechada(cid){return !!(cid&&FECH.mapa[cid])}
function carregarFechadas(){
  return api('/api/crm/conversas/fechadas').then(function(d){
    var antes=FECH.disp;var m={};
    var sigAntes=Object.keys(FECH.mapa).sort().join(',');
    ((d&&d.fechadas)||[]).forEach(function(c){m[c.id]=c});
    FECH={disp:!!(d&&d.disponivel),msgs:!!(d&&d.mensagens),mapa:m};
    FECH.ligou=!antes&&FECH.disp;
    FECH.mudou=sigAntes!==Object.keys(m).sort().join(',');
    if(antes!==FECH.disp)pintaChipsConv();
    return FECH;
  }).catch(function(){FECH.ligou=false;FECH.mudou=false;return FECH});
}
function chipsConv(){
  var fs=[['todas','Todas'],['precisam','Precisam de você'],['triagem','Com a IA'],['outros','Do celular']];
  if(FECH.disp)fs.push(['fechadas','Fechadas']);
  return fs.map(function(f){
    return '<button class="wchip'+(WCV.filtro===f[0]?' on':'')+'" onclick="if(fecharFichaConv(1)){WCV.filtro=\\''+f[0]+'\\';renderConversas()}">'+f[1]+'</button>'}).join('');
}
function pintaChipsConv(){var c=document.getElementById('wchips');if(c)c.innerHTML=chipsConv()}
function desenhaListaFechadas(){
  var box=document.getElementById('wlitens');if(!box)return;
  if(OUTROS===null){
    api('/api/crm/outros').then(function(d){OUTROS=(d&&d.conversas)||[];OUTROS_SOLISTA=!!(d&&d.soLista);if(WCV.filtro==='fechadas')desenhaListaFechadas()})
      .catch(function(){OUTROS=[];if(WCV.filtro==='fechadas')desenhaListaFechadas()});
  }
  var q=(WCV.busca||'').toLowerCase();
  var itens=[];
  LEADS.forEach(function(l){
    if(!l.conversation_id||!estaFechada(l.conversation_id))return;
    var c=l.conversations||{};
    itens.push({cid:l.conversation_id,nome:l.nome||c.nome_contato||'(sem nome)',contato:c.contato||'',lead:l.id});
  });
  (OUTROS||[]).forEach(function(c){
    if(estaFechada(c.id))itens.push({cid:c.id,nome:c.nome_contato||c.contato||'(sem nome)',contato:c.contato||'',lead:null});
  });
  itens=itens.filter(function(i){return !q||String(i.nome).toLowerCase().includes(q)||String(i.contato).includes(q)});
  if(!itens.length){box.innerHTML='<div class="vazio" style="color:#8696a0;padding:30px 16px">Nenhuma conversa fechada. Pra fechar uma, abra a conversa e use o botão Fechar no topo.</div>';return}
  itens.sort(function(a,b){return new Date(FECH.mapa[b.cid].em)-new Date(FECH.mapa[a.cid].em)});
  box.innerHTML=itens.map(function(i){
    var f=FECH.mapa[i.cid];
    var sub=f.motivo?f.motivo:(f.por?'Fechada por '+f.por:'Conversa fechada');
    var aberta=i.lead?CHAT_ATUAL===i.lead:OUTRO_ATUAL===i.cid;
    return '<div class="witem'+(aberta?' on':'')+'" data-id="'+(i.lead?i.lead:'o-'+i.cid)+'" onclick="'+(i.lead?'abrirChat(\\''+i.lead+'\\')':'abrirChatOutro(\\''+i.cid+'\\')')+'">'+
      '<div class="wava">'+esc(String(i.nome).trim().charAt(0).toUpperCase()||'?')+'</div>'+
      '<div class="wtx"><b>'+esc(i.nome)+'</b><small>'+esc(sub)+'</small></div>'+
      '<div class="wmeta2"><span class="whora">'+horaCurta(f.em)+'</span></div>'+
    '</div>'}).join('');
}
// botão do topo da conversa: Fechar (aberta) ou Reabrir (fechada)
function btFecharHd(cid,leadId){
  if(!FECH.disp||!cid||!podeConv())return '';
  if(estaFechada(cid))return '<button class="btn ghost sm" id="reabBt" onclick="reabrirConv(\\''+cid+'\\')" title="Volta pras listas de conversas">Reabrir</button>';
  return '<button class="wagrbt wfechbt" id="fechBt" onclick="modalFecharConversa(\\''+cid+'\\','+(leadId?'\\''+leadId+'\\'':'null')+')" title="Fechar conversa: sai das listas e vai pra aba Fechadas" aria-label="Fechar conversa">'+ic('x',14)+'<span>Fechar</span></button>';
}
function modalFecharConversa(cid,leadId){
  var l=leadId?LEADS.find(function(x){return x.id===leadId}):null;
  var ehVenda=!!l&&l.etapa!=='fechado'&&l.etapa!=='perdido';
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Fechar conversa</h3>'+
   '<p class="mini">A conversa sai das listas e vai pra aba <b>Fechadas</b>. Nada é apagado, e se a pessoa escrever de novo ela reabre sozinha.</p>'+
   '<label>Motivo'+(ehVenda?' *':' (opcional)')+'</label><select id="fc_mot"><option value="">Escolha…</option><option>Não se encaixa na tese</option><option>Sem retorno / sumiu</option><option>Achou caro</option><option>Fechou com outro advogado</option><option>Desistiu</option><option>Assunto resolvido</option><option>Outro</option></select>'+
   '<label>Detalhes (opcional)</label><textarea id="fc_obs" rows="2" placeholder="Ex: o contrato dele é de consórcio"></textarea>';
  if(ehVenda)h+='<label class="asck" style="margin-top:12px"><input type="checkbox" id="fc_perd" checked/><span>Mover o lead pra <b>Venda perdida</b> no Funil, com esse motivo</span></label>';
  else if(l&&l.etapa==='fechado')h+='<p class="mini" style="margin-top:10px">Este contato é cliente (Venda fechada): só a conversa é fechada, o Funil não muda.</p>';
  h+='<div class="erroMsg" id="fc_err"></div>'+
   '<button class="btn" style="width:100%;margin-top:12px" id="fc_bt" onclick="confirmarFechar(\\''+cid+'\\','+(leadId?'\\''+leadId+'\\'':'null')+')">Fechar conversa</button>';
  abrirModal(h);
}
function confirmarFechar(cid,leadId){
  if(!fecharFichaConv(1))return;
  var mot=(document.getElementById('fc_mot')||{}).value||'';
  var obs=((document.getElementById('fc_obs')||{}).value||'').trim();
  var pc=document.getElementById('fc_perd');var perd=!!(pc&&pc.checked);
  var er=document.getElementById('fc_err');var bt=document.getElementById('fc_bt');
  if(mot==='Outro'&&!obs){if(er)er.textContent='Escreva o motivo em Detalhes.';return}
  var motivo=(mot&&mot!=='Outro'?mot:'')+(obs?(mot&&mot!=='Outro'?' — ':'')+obs:'');
  if(perd&&!motivo){if(er)er.textContent='Escolha o motivo: é ele que vai pro Funil como motivo da perda.';return}
  if(bt){if(bt.disabled)return;bt.disabled=true;bt.textContent='Fechando…'}
  api('/api/crm/conversas/'+cid+'/fechar',{method:'POST',body:JSON.stringify({motivo:motivo,perdido:perd})})
    .then(function(d){
      FECH.mapa[cid]={id:cid,em:new Date().toISOString(),por:(EU&&EU.nome)||null,motivo:motivo||null};
      if(d&&d.perdido&&leadId){var l=LEADS.find(function(x){return x.id===leadId});if(l){l.etapa='perdido';l.motivo_perda=motivo}}
      fecharModal();
      toast(d&&d.aviso?d.aviso:(d&&d.perdido?'Conversa fechada e lead movido pra Venda perdida':'Conversa fechada — está na aba Fechadas'),d&&d.aviso?'erro':undefined);
      renderConversas();
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Fechar conversa'}if(er)er.textContent=e.message});
}
function reabrirConv(cid){
  if(!fecharFichaConv(1))return;
  var bt=document.getElementById('reabBt');if(bt){if(bt.disabled)return;bt.disabled=true}
  api('/api/crm/conversas/'+cid+'/reabrir',{method:'POST'})
    .then(function(d){
      delete FECH.mapa[cid];
      toast(d&&d.leadPerdido?'Conversa reaberta. O lead continua em Venda perdida no Funil — mova por lá se for o caso.':(d&&d.juriaVolta?'Conversa reaberta. A Júria volta a atender esta conversa.':'Conversa reaberta'));
      if(WCV.filtro==='fechadas')WCV.filtro='todas';
      var lead=CHAT_ATUAL;var outro=OUTRO_ATUAL;
      if(lead)CHAT_ABRIR=lead;
      renderConversas();
      if(!lead&&outro){WCV.filtro='outros';renderConversas()}
    })
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
// ----- editar / apagar mensagem enviada pelo escritório -----
var PRAZO_EDITAR=14*60000,PRAZO_APAGAR=48*3600000; // 14 e não 15: a hora gravada é a do fim do envio
function idadeMsg(m){return Date.now()-new Date(m.created_at).getTime()}
function msgSoTexto(m){var c=String(m.content||'');return !/\\[(arquivo|audio):/.test(c)&&!/^\\[(áudio|imagem|vídeo|documento)\\]/.test(c)}
function podeMexerMsg(m){
  return FECH.msgs&&podeConv()&&!!m.id&&!!m.wa_id&&(m.role==='advogado'||m.role==='assistant')&&!m.apagada_em&&m.canal!=='avisos'&&idadeMsg(m)<PRAZO_APAGAR;
}
function menuMsg(mid){
  var m=(MSGS_CHAT||[]).find(function(x){return x.id===mid});if(!m||!podeMexerMsg(m))return;
  var podeEd=msgSoTexto(m)&&idadeMsg(m)<PRAZO_EDITAR;
  var previa=String(m.content||'').replace(/\\[(arquivo|audio):[^\\]]+\\]/g,'').trim().slice(0,220);
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Mensagem enviada</h3>'+
   '<div class="pop" style="margin-top:0;white-space:pre-wrap">'+esc(previa||'(sem texto)')+'</div>'+
   '<button class="btn ghost" style="width:100%;margin-top:12px" id="mm_ed"'+(podeEd?'':' disabled')+' onclick="modalEditarMsg(\\''+mid+'\\')">'+ic('pen',14)+' Editar o texto</button>'+
   (podeEd?'':'<p class="mini" style="margin-top:5px">'+(msgSoTexto(m)?'O WhatsApp só deixa editar até 15 minutos depois do envio.':'Só mensagem de texto pode ser editada.')+'</p>')+
   '<button class="btn ghost" style="width:100%;margin-top:8px;color:var(--erro)" id="mm_ap" onclick="modalApagarMsg(\\''+mid+'\\')">'+ic('x',14)+' Apagar pra todos</button>');
}
function modalEditarMsg(mid){
  var m=(MSGS_CHAT||[]).find(function(x){return x.id===mid});if(!m)return;
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Editar mensagem</h3>'+
   '<p class="mini">O texto muda no WhatsApp do cliente, que vê a mensagem como "editada". Dá pra editar até 15 minutos depois do envio.</p>'+
   '<label>Mensagem</label><textarea id="ed_tx" rows="6">'+esc(String(m.content||''))+'</textarea>'+
   '<div class="erroMsg" id="ed_err"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" id="ed_bt" onclick="salvarEdicaoMsg(\\''+mid+'\\')">Salvar edição</button>');
}
function salvarEdicaoMsg(mid){
  var cid=convAberta();var m=(MSGS_CHAT||[]).find(function(x){return x.id===mid});if(!cid||!m)return;
  var tx=((document.getElementById('ed_tx')||{}).value||'').trim();
  var er=document.getElementById('ed_err');var bt=document.getElementById('ed_bt');
  if(!tx){if(er)er.textContent='Escreva a mensagem.';return}
  if(tx===String(m.content||'').trim()){if(er)er.textContent='O texto está igual ao que já foi enviado.';return}
  if(bt){if(bt.disabled)return;bt.disabled=true;bt.textContent='Salvando…'}
  api('/api/crm/conversas/'+cid+'/mensagens/'+mid,{method:'PATCH',body:JSON.stringify({texto:tx})})
    .then(function(d){m.content=tx;m.editada_em=(d&&d.editada_em)||new Date().toISOString();fecharModal();pintaBolha(mid);if(d&&d.confirmado===false)toast('Edição enviada ao WhatsApp, mas não consegui confirmar o chat da mensagem. Confira no celular se o texto mudou.','erro');else toast('Mensagem editada no WhatsApp ✓')})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Salvar edição'}if(er)er.textContent=e.message});
}
function modalApagarMsg(mid){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Apagar pra todos?</h3>'+
   '<p class="mini">A mensagem some do WhatsApp do cliente. Aqui no CRM ela continua aparecendo, marcada como apagada, pra ficar o registro.</p>'+
   '<p class="mini" style="margin-top:6px">Se o cliente já leu, apagar não desfaz a leitura.</p>'+
   '<div class="erroMsg" id="ap_err"></div>'+
   '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn ghost" style="flex:1" onclick="fecharModal()">Cancelar</button>'+
   '<button class="btn" style="flex:1" id="ap_bt" onclick="confirmarApagarMsg(\\''+mid+'\\')">Apagar pra todos</button></div>');
}
function confirmarApagarMsg(mid){
  var cid=convAberta();var m=(MSGS_CHAT||[]).find(function(x){return x.id===mid});if(!cid||!m)return;
  var er=document.getElementById('ap_err');var bt=document.getElementById('ap_bt');
  if(bt){if(bt.disabled)return;bt.disabled=true;bt.textContent='Apagando…'}
  api('/api/crm/conversas/'+cid+'/mensagens/'+mid,{method:'DELETE'})
    .then(function(d){m.apagada_em=(d&&d.apagada_em)||new Date().toISOString();m.apagada_por=(d&&d.apagada_por)||null;fecharModal();pintaBolha(mid);if(d&&d.confirmado===false)toast('Pedido de apagar enviado ao WhatsApp, mas não consegui confirmar o chat da mensagem. Confira no celular se ela sumiu.','erro');else toast('Mensagem apagada no WhatsApp ✓')})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Apagar pra todos'}if(er)er.textContent=e.message});
}
function pintaBolha(mid){
  var box=document.getElementById('cchat');var m=(MSGS_CHAT||[]).find(function(x){return x.id===mid});if(!box||!m)return;
  var bb=box.querySelector('[data-mid="'+mid+'"]');if(bb)bb.outerHTML=renderMsgWA(m,bb.classList.contains('ini'));
}
var OUTRO_ATUAL=null;
var WVOLTAR='<button class="wvoltar" onclick="voltarListaConv()" title="Voltar pra lista de conversas" aria-label="Voltar pra lista de conversas"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>';
// no celular só cabe uma coisa na tela: abrir conversa esconde a lista, e o botão de voltar devolve
var CONV_POS=0; // onde a lista estava rolada quando a conversa abriu (com a lista escondida não dá mais pra ler)
function marcaConvAberta(){
  var g=document.querySelector('#vw-conversas .convgrid');if(!g)return;
  var li=document.getElementById('wlitens');if(li&&!g.classList.contains('aberta'))CONV_POS=li.scrollTop;
  g.classList.add('aberta');
  if(window.matchMedia&&window.matchMedia('(max-width:800px)').matches)window.scrollTo(0,0);
}
function voltarListaConv(){
  if(!fecharFichaConv(1))return;
  var pos=CONV_POS;
  renderConversas(); // fecha a conversa de verdade: mensagem nova volta a contar como não vista
  var poe=function(){var b=document.getElementById('wlitens');if(b&&!CHAT_ATUAL&&!OUTRO_ATUAL)b.scrollTop=pos};
  poe();setTimeout(poe,350); // a lista pode ser redesenhada quando as prévias chegam
}
function abrirChatOutro(cid){
  if(!fecharFichaConv(1))return;
  OUTRO_ATUAL=cid;CHAT_ATUAL=null;CANAL_RESP=null;MSGS_CHAT=[];CHAT_CARREGANDO=true;marcaConvAberta();
  document.querySelectorAll('.witem').forEach(function(x){x.classList.toggle('on',x.dataset.id==='o-'+cid)});
  var c=(OUTROS||[]).find(function(x){return x.id===cid})||{};
  var nome=c.nome_contato||c.contato||'(sem nome)';
  var hd=document.getElementById('wahd');
  if(hd)hd.innerHTML=WVOLTAR+'<div class="wava">'+esc(String(nome).trim().charAt(0).toUpperCase()||'?')+'</div>'+
    '<div style="flex:1;min-width:0"><b>'+esc(nome)+'</b><small>'+esc(c.contato||'')+' · fora da Júria</small></div>'+
    (OUTROS_SOLISTA?'':'<button class="btn ghost sm" id="promBt" onclick="promoverOutro(\\''+cid+'\\')" title="Vira lead no funil, na etapa Novo">'+ic('star',13)+'<span class="wtx"> Promover a lead</span></button>'+btFecharHd(cid,null));
  var ag=document.getElementById('wagpend');if(ag){ag.classList.add('hidden');ag.innerHTML=''}
  var rpO=document.getElementById('wrpanel');if(rpO)rpO.classList.add('hidden');
  if(OUTROS_SOLISTA){
    var ftS=document.getElementById('wfoot');
    if(ftS)ftS.innerHTML='🔒 Conteúdo visível só pro escritório.';
    var boxS=document.getElementById('cchat');
    if(boxS)boxS.innerHTML='<div class="vazio" style="color:#8696a0;padding:40px 20px;text-align:center">🔒<b style="color:#e9edef">Conversa protegida</b>O conteúdo das conversas de fora da Júria é visível apenas pra equipe do escritório — privacidade e sigilo profissional.</div>';
    return;
  }
  var ft=document.getElementById('wfoot');
  if(ft)ft.innerHTML='<div id="wcanal" class="wcanal hidden"></div><div id="wrebar" class="wrebar hidden"></div>'+
    '<button class="wagbt" onclick="escolherArquivoChat()" title="Enviar arquivo: foto, vídeo, PDF, Word, Excel ou áudio">'+ic('clip',17)+'</button>'+
    '<button class="wagbt" onclick="abrirRapidas()" title="Mensagens rápidas">'+ic('bolt',17)+'</button>'+
    '<textarea id="wmsg" rows="1" placeholder="Digite uma mensagem" title="Enter envia · Shift+Enter quebra linha" onkeydown="teclaChat(event,enviarRespostaOutro)" oninput="autoCresce(this)"></textarea>'+
    '<button class="wagbt" id="wassBt" onclick="toggleAssinatura()" title="Assinar mensagens com seu nome (o contato vê quem está falando)">'+ic('pen',17)+'</button>'+
    '<button class="wagbt" id="wmicBt" onclick="toggleGravar()" title="Gravar áudio">'+SVGMIC+'</button>'+
    '<button class="wsend" id="wsendBt" onclick="enviarRespostaOutro()" title="Enviar pelo WhatsApp do escritório">'+ic('send',17)+'</button>';
  pintarAssBt();
  var box=document.getElementById('cchat');box.innerHTML='<div class="vazio" style="color:#8696a0">Carregando…</div>';
  api('/api/crm/outros/'+cid+'/mensagens').then(function(d){
    MSGS_CHAT=d.mensagens||[];REPLY=null;CHAT_CARREGANDO=false;
    var h='';var diaAnt='';var roleAnt='';
    d.mensagens.forEach(function(m){
      var dia=String(m.created_at).slice(0,10);
      if(dia!==diaAnt){h+='<div class="wdia">'+rotuloDia(m.created_at)+'</div>';diaAnt=dia;roleAnt=''}
      h+=renderMsgWA(m,m.role!==roleAnt);
      roleAnt=m.role;
    });
    box.innerHTML=h||'<div class="vazio" style="color:#8696a0">Sem mensagens ainda.</div>';
    ajustarCanalChat();marcarVisto();
    box.scrollTop=box.scrollHeight;
  }).catch(function(e){CHAT_CARREGANDO=false;box.innerHTML='<div class="vazio" style="color:#8696a0">Erro: '+esc(e.message)+'</div>'});
}
function enviarRespostaOutro(){
  var inp=document.getElementById('wmsg');var bt=document.getElementById('wsendBt');
  var texto=(inp&&inp.value||'').trim();
  if(!texto||!OUTRO_ATUAL)return;
  texto=comAssinatura(texto);
  var cid=OUTRO_ATUAL;
  var rQo=REPLY?{id:REPLY.id,texto:REPLY.texto,role:REPLY.role}:null;
  if(bt)bt.disabled=true;
  api('/api/crm/outros/'+cid+'/responder',{method:'POST',body:JSON.stringify({texto:texto,reply_to:rQo?rQo.id:undefined,canal:CANAL_RESP||undefined})})
    .then(function(){
      cancelarReply();
      var box=document.getElementById('cchat');
      if(box&&OUTRO_ATUAL===cid){
        if(box.querySelector('.vazio'))box.innerHTML='';
        box.insertAdjacentHTML('beforeend',renderMsgWA({role:'advogado',origem:'crm',content:texto,quote_texto:rQo?rQo.texto:null,quote_role:rQo?rQo.role:null,created_at:new Date().toISOString()},true));
        box.scrollTop=box.scrollHeight;
      }
      limparCampoMsg(inp);
      if(bt)bt.disabled=false;
      if(inp)inp.focus();
    })
    .catch(function(e){if(bt)bt.disabled=false;toast('Não consegui enviar: '+e.message,'erro')});
}
function promoverOutro(cid){
  if(!confirm('Promover esta conversa a lead? Ela entra no funil na etapa Novo. A Júria continua em silêncio nesta conversa — pra ela atender, mande #atender pelo WhatsApp do escritório.'))return;
  var bt=document.getElementById('promBt');if(bt){bt.disabled=true;bt.textContent='Promovendo…'}
  api('/api/crm/outros/'+cid+'/promover',{method:'POST'})
    .then(function(){
      if(bt)bt.textContent='✓ Virou lead!';
      OUTROS=(OUTROS||[]).filter(function(x){return x.id!==cid});
      OUTRO_ATUAL=null;
      setTimeout(function(){WCV.filtro='todas';carregarLeads().then(renderConversas)},900);
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='⭐ Promover a lead'}toast('Não consegui promover: '+e.message,'erro')});
}
function rotuloDia(iso){
  var d=new Date(iso);var hoje=new Date();var ontem=new Date(hoje.getTime()-86400000);
  if(d.toDateString()===hoje.toDateString())return 'Hoje';
  if(d.toDateString()===ontem.toDateString())return 'Ontem';
  return d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric'});
}
function renderMsgWA(m,ini){
  if(m.role==='sistema')return '<div class="wsys">'+esc(m.content)+'</div>';
  var conteudo=renderMsg(m.content);
  var hora=new Date(m.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  var quem=m.role==='advogado'
    ?(m.origem==='celular'?' · pelo celular':m.origem==='crm'?' · pelo CRM':m.origem==='agendada'?' · agendada 🕐':' · Advogado')
    :'';
  if(m.canal==='avisos')quem+=' · <b class="wcob">Cobrança</b>';
  var meta='<span class="wmeta">'+(m.editada_em&&!m.apagada_em?'<i class="wedit">editada</i> ':'')+hora+quem+tickHtml(m)+'</span>';
  var apag=m.apagada_em?'<i class="wapag"'+(m.apagada_por?' title="Apagada por '+esc(m.apagada_por)+'"':'')+'>Mensagem apagada em '+new Date(m.apagada_em).toLocaleDateString('pt-BR')+'.</i>':'';
  var btMais=podeMexerMsg(m)?'<button class="wreply wmais" onclick="menuMsg(\\''+m.id+'\\')" title="Editar ou apagar esta mensagem" aria-label="Editar ou apagar">⋯</button>':'';
  var citacao=m.quote_texto?'<div class="wquote"><b>'+rotuloQuote(m.quote_role)+'</b><span>'+esc(String(m.quote_texto).slice(0,160))+'</span></div>':'';
  var btResp=m.id&&!m.apagada_em?'<button class="wreply" onclick="responderMsg(\\''+m.id+'\\')" title="Responder esta mensagem">'+ic('undo',14)+'</button>':'';
  return '<div class="wam '+(m.role==='user'?'lead':'ia')+(ini?' ini':'')+(m.apagada_em?' apag':'')+'"'+(m.id?' data-mid="'+m.id+'"':'')+'>'+btResp+btMais+citacao+apag+(m.apagada_em?'<span class="wcont">'+conteudo+'</span>':conteudo)+meta+'</div>';
}
function tickHtml(m){
  if(m.role==='user')return '';
  if(m.entrega==='lida')return ' <span class="wtick azul" title="Lida">✓✓</span>';
  if(m.entrega==='enviada')return ' <span class="wtick" title="Enviada">✓</span>';
  return ' <span class="wtick"'+(m.entrega==='entregue'?' title="Entregue"':'')+'>✓✓</span>';
}
function rotuloQuote(role){return role==='user'?'Cliente':role==='assistant'?'Júria':'Você'}
// ---------- ícones SVG da interface (emoji fica pra push e conversa) ----------
var IC={
  tag:'<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  bars:'<line x1="6" y1="20" x2="6" y2="13"/><line x1="12" y1="20" x2="12" y2="5"/><line x1="18" y1="20" x2="18" y2="10"/><line x1="3" y1="20" x2="21" y2="20"/>',
  wallet:'<path d="M20 7H6a2 2 0 0 1 0-4h12v4"/><path d="M4 5v13a2 2 0 0 0 2 2h14V7"/><circle cx="16" cy="13.5" r="1.2"/>',
  lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 down:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
 users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
 pin:'<line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z"/>',
 star:'<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
 bolt:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
 send:'<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
 undo:'<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
 x:'<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
 user:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
 folder:'<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
 task:'<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
 cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
 scale:'<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-3 6a3 3 0 0 0 6 0z"/><path d="M19 7l-3 6a3 3 0 0 0 6 0z"/><path d="M8 21h8"/>',
 chat:'<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z"/>',
 money:'<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
 alerta:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
 clock:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
 doc:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
 clip:'<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
 radar:'<circle cx="12" cy="12" r="10"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/><circle cx="12" cy="12" r="2"/>',
 sino:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
 fone:'<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
 check:'<polyline points="20 6 9 17 4 12"/>',
 board:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
 pen:'<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
 rpt:'<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
 rfs:'<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'
};
function ic(n,s2){s2=s2||15;return '<svg viewBox="0 0 24 24" width="'+s2+'" height="'+s2+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2.5px">'+(IC[n]||'')+'</svg>'}
var CHAT_ATUAL=null;
var PAUSA_AVISADA={};
var MSGS_CHAT=[];
// ↩ responder uma mensagem específica (citação estilo WhatsApp)
var REPLY=null;
function responderMsg(id){
  var m=(MSGS_CHAT||[]).find(function(x){return String(x.id)===String(id)});if(!m)return;
  var t=String(m.content||'').replace(/\\[(arquivo|audio):[^\\]]+\\]/g,'').replace(/^🎙 /,'').trim().slice(0,160)||'[mensagem]';
  REPLY={id:m.id,texto:t,role:m.role};
  pintarReplyBar();
  var inp=document.getElementById('wmsg');if(inp)inp.focus();
}
function cancelarReply(){REPLY=null;pintarReplyBar()}
function pintarReplyBar(){
  var b=document.getElementById('wrebar');if(!b)return;
  if(!REPLY){b.classList.add('hidden');b.innerHTML='';return}
  b.classList.remove('hidden');
  b.innerHTML='<div class="qtx"><b>↩ '+rotuloQuote(REPLY.role)+'</b>'+esc(REPLY.texto)+'</div><button class="wagx" onclick="cancelarReply()" title="Cancelar">'+ic('x',13)+'</button>';
}
// ---------- ficha do lead dentro da conversa (etapa, resumo e observações sem sair de Conversas) ----------
function podeEditarLead(){var A=(EU&&EU.acessos)||null;return !!EU&&(EU.admin||!A||A.comercial==='edita'||A.casos==='edita')}
function fichaConvSuja(){var t=document.getElementById('wf_notas');return !!(t&&!t.readOnly&&t.value!==t.defaultValue)}
// perguntar=1: fechamento pedido pela pessoa (X, trocar de conversa…) — confere se há observação digitada e não salva
function fecharFichaConv(perguntar){
  if(perguntar&&fichaConvSuja()&&!confirm('Fechar a ficha sem salvar as observações que você digitou?'))return false;
  var f=document.getElementById('wficha');if(f)f.remove();var b=document.getElementById('wfichaBt');if(b)b.classList.remove('on');
  return true;
}
function alternarFichaConv(id){
  if(document.getElementById('wficha')){fecharFichaConv(1);return}
  var l=LEADS.find(function(x){return x.id===id});var chat=document.querySelector('.wachat');if(!l||!chat)return;
  var c=l.conversations||{},ed=podeEditarLead();
  var h='<div class="wfhd"><b>Ficha do lead</b><button class="wfx" onclick="fecharFichaConv(1)" title="Fechar a ficha" aria-label="Fechar a ficha">×</button></div>'+
    '<div class="wfmeta">'+esc(l.area_juridica||'área não identificada')+' · origem: '+esc(l.origem||'anúncio')+((l.urgencia||'')==='alta'?' · <b style="color:#ff8b80">urgente</b>':'')+'</div>'+
    (l.resumo_caso?'<label>Resumo do caso</label><div class="wfres">'+esc(l.resumo_caso)+'</div>':'')+
    (l.motivo_perda?'<label>Motivo da perda</label><div class="wfres">'+esc(l.motivo_perda)+'</div>':'')+
    '<label>Etapa no funil</label>'+
    (ed?'<select id="wf_et" onchange="moverEtapaFicha(\\''+id+'\\')">'+ETAPAS.map(function(e2){return '<option value="'+e2[0]+'"'+((l.etapa||'novo')===e2[0]?' selected':'')+'>'+e2[1]+'</option>'}).join('')+'</select>'
       :'<div class="wfres">'+esc(etLabel(l.etapa||'novo'))+'</div>')+
    '<label>Observações</label><textarea id="wf_notas" rows="5" maxlength="4000" placeholder="Contexto pra reunião, detalhes do caso, combinado com o cliente…"'+(ed?'':' readonly')+' oninput="var s=document.getElementById(\\'wf_st\\');if(s)s.textContent=\\'\\'">'+esc(l.notas||'')+'</textarea>'+
    (ed?'<div class="wfbts"><button class="wagrbt" id="wf_bt" onclick="salvarNotasFicha(\\''+id+'\\')">Salvar observações</button><span class="wfst" id="wf_st"></span></div>':'<div class="wfst">Seu acesso aqui é só de consulta.</div>')+
    '<div class="wfbts wfmais"><button onclick="if(fecharFichaConv(1))abrirLead(\\''+id+'\\')">Ficha completa e comentários</button>'+
    (TRANSF&&podeConv()?'<button id="wfTransf" onclick="if(fecharFichaConv(1))modalTransferir(\\''+id+'\\')">'+(l.atendente_id?'Atendimento com '+esc(l.atendente_id===euId()?'você':String(l.atendente_nome||'outra pessoa').split(/\\s+/)[0]):'Transferir atendimento')+'</button>':'')+
    (l.etapa==='fechado'?'<button onclick="abrirCasoDe(\\''+id+'\\')">Pasta do caso</button>':'')+'</div>';
  var d=document.createElement('div');d.className='wficha';d.id='wficha';d.innerHTML=h;chat.appendChild(d);
  var b=document.getElementById('wfichaBt');if(b)b.classList.add('on');
}
function salvarNotasFicha(id){
  var t=document.getElementById('wf_notas'),bt=document.getElementById('wf_bt'),st=document.getElementById('wf_st');if(!t)return;
  var v=t.value;if(bt)bt.disabled=true;
  api('/api/crm/leads/'+id,{method:'PATCH',body:JSON.stringify({notas:v})})
    .then(function(){var l=LEADS.find(function(x){return x.id===id});if(l)l.notas=v;t.defaultValue=v;if(bt)bt.disabled=false;if(st)st.textContent='Salvo ✓';toast('Observações salvas')})
    .catch(function(e){if(bt)bt.disabled=false;if(st)st.textContent='';toast(e.message,'erro')});
}
function moverEtapaFicha(id){
  var lead=LEADS.find(function(x){return x.id===id});var sel=document.getElementById('wf_et');if(!lead||!sel)return;
  var etapa=sel.value||'novo',antes=lead.etapa||'novo';
  if(etapa===antes)return;
  // venda fechada e venda perdida têm formulário próprio (valor, motivo): abre o de sempre
  if(etapa==='fechado'){sel.value=antes;if(fecharFichaConv(1))modalFechamento(lead);return}
  if(etapa==='perdido'){sel.value=antes;if(fecharFichaConv(1))modalPerda(lead);return}
  api('/api/crm/leads/'+id,{method:'PATCH',body:JSON.stringify({etapa:etapa})})
    .then(function(){lead.etapa=etapa;toast('Movido pra '+etLabel(etapa))})
    .catch(function(e){sel.value=antes;toast(e.message,'erro')});
}
function abrirChat(id){
  // a mesma conversa redesenhada (ex.: WhatsApp reconectou) não fecha a ficha que a pessoa está preenchendo
  var fichaFica=id===CHAT_ATUAL&&!!document.getElementById('wficha');
  if(!fichaFica&&!fecharFichaConv(1))return;
  CHAT_ATUAL=id;OUTRO_ATUAL=null;CANAL_RESP=null;MSGS_CHAT=[];CHAT_CARREGANDO=true;marcaConvAberta();
  document.querySelectorAll('.witem').forEach(function(x){x.classList.toggle('on',x.dataset.id===id)});
  var l=LEADS.find(function(x){return x.id===id})||{};
  var c=l.conversations||{};
  var nome=l.nome||c.nome_contato||'(sem nome)';
  var hd=document.getElementById('wahd');
  if(hd){hd.innerHTML=WVOLTAR+'<div class="wava" id="wavaHd">'+esc(String(nome).trim().charAt(0).toUpperCase()||'?')+'</div>'+
    '<div style="flex:1;min-width:0"><b>'+esc(nome)+'</b><small>'+esc(c.contato||'')+(l.area_juridica?' · '+esc(l.area_juridica):'')+'</small></div>'+
    '<button class="wagrbt wfechbt" id="wfichaBt" onclick="alternarFichaConv(\\''+id+'\\')" title="Ficha do lead: etapa, resumo e observações">'+ic('user',14)+'<span class="wtx">Ficha</span></button>'+
    btTransferirHd(l)+
    '<button class="wagrbt" onclick="modalAgendar(\\''+id+'\\')" title="Agendar reunião com este lead">'+
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>'+
      '<span class="wtx">Agendar reunião</span></button>'+btFecharHd(l.conversation_id,id);
    if(fichaFica){var fb=document.getElementById('wfichaBt');if(fb)fb.classList.add('on')}
    pintarFotoLead(id,'wavaHd');}
  var rp=document.getElementById('wrpanel');if(rp)rp.classList.add('hidden');
  var ft=document.getElementById('wfoot');
  if(ft)ft.innerHTML='<div id="wcanal" class="wcanal hidden"></div><div id="wrebar" class="wrebar hidden"></div>'+
    '<button class="wagbt" onclick="escolherArquivoChat()" title="Enviar arquivo: foto, vídeo, PDF, Word, Excel ou áudio">'+ic('clip',17)+'</button>'+
    '<button class="wagbt" onclick="abrirRapidas()" title="Mensagens rápidas">'+ic('bolt',17)+'</button>'+
    '<textarea id="wmsg" rows="1" placeholder="Digite uma mensagem" title="Enter envia · Shift+Enter quebra linha" onkeydown="teclaChat(event,enviarResposta)" oninput="autoCresce(this)"></textarea>'+
    '<button class="wagbt" id="wassBt" onclick="toggleAssinatura()" title="Assinar mensagens com seu nome (o contato vê quem está falando)">'+ic('pen',17)+'</button>'+
    '<button class="wagbt" onclick="abrirAgendar()" title="Agendar mensagem pra sair depois">'+ic('clock',17)+'</button>'+
    '<button class="wagbt" id="wmicBt" onclick="toggleGravar()" title="Gravar áudio">'+SVGMIC+'</button>'+
    '<button class="wsend" id="wsendBt" onclick="enviarResposta()" title="Enviar pelo WhatsApp do escritório">'+ic('send',17)+'</button>';
  pintarAssBt();
  carregarAgendadas(id);
  var box=document.getElementById('cchat');box.innerHTML='<div class="vazio" style="color:#8696a0">Carregando…</div>';
  api('/api/crm/leads/'+id+'/mensagens').then(function(d){
    MSGS_CHAT=d.mensagens||[];REPLY=null;CHAT_CARREGANDO=false;
    var h='';var diaAnt='';var roleAnt='';
    d.mensagens.forEach(function(m){
      var dia=String(m.created_at).slice(0,10);
      if(dia!==diaAnt){h+='<div class="wdia">'+rotuloDia(m.created_at)+'</div>';diaAnt=dia;roleAnt=''}
      h+=renderMsgWA(m,m.role!==roleAnt);
      roleAnt=m.role;
    });
    box.innerHTML=h||'<div class="vazio" style="color:#8696a0">Sem mensagens.</div>';
    ajustarCanalChat();marcarVisto();
    box.scrollTop=box.scrollHeight;
  }).catch(function(e){CHAT_CARREGANDO=false;box.innerHTML='<div class="vazio" style="color:#8696a0">Erro: '+esc(e.message)+'</div>'});
}
// Enter envia; Shift+Enter quebra linha (pedido dos escritórios)
function teclaChat(ev,enviar){if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();enviar()}}
function autoCresce(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,110)+'px'}
// ✍️ assinatura: prefixa a mensagem com *Nome:* pro contato saber quem fala
function assinando(){try{return localStorage.getItem('crm_assina')==='1'}catch(e){return false}}
function pintarAssBt(){var b=document.getElementById('wassBt');if(b)b.classList.toggle('on',assinando())}
function nomeAssinatura(){
  var n='';try{n=localStorage.getItem('crm_assina_nome')||localStorage.getItem('crm_nome')||''}catch(e){}
  return n;
}
function nomesAssinatura(){
  try{var a=JSON.parse(localStorage.getItem('crm_assina_nomes')||'[]');return Array.isArray(a)?a.filter(function(x){return typeof x==='string'&&x.trim()}):[]}catch(e){return []}
}
function guardarNomesAss(a){try{localStorage.setItem('crm_assina_nomes',JSON.stringify(a.slice(0,12)))}catch(e){}}
function toggleAssinatura(){
  // semeia a lista com o nome já usado (ou o da conta) na primeira vez
  var nomes=nomesAssinatura();
  if(!nomes.length){var n0=nomeAssinatura();if(n0){guardarNomesAss([n0])}}
  desenhaModalAssinatura();
}
function desenhaModalAssinatura(){
  var nomes=nomesAssinatura();
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>✍️ Assinatura nas mensagens</h3>'+
   '<p class="mini">A mensagem sai com o nome em negrito antes do texto — o contato vê quem está falando. Toque num nome pra assinar como ele. A escolha vale só neste aparelho, então cada pessoa da equipe pode ter o seu.</p>';
  if(nomes.length){
    h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 4px">'+nomes.map(function(n,i){
      var on=assinando()&&n===nomeAssinatura();
      return '<span class="asspill'+(on?' on':'')+'" onclick="usarNomeAss('+i+')">'+(on?'✓ ':'')+esc(n)+
        '<button class="wagx" style="margin-left:7px" onclick="event.stopPropagation();removerNomeAss('+i+')" title="Tirar da lista">'+ic('x',13)+'</button></span>';
    }).join('')+'</div>';
  }
  h+='<label>Adicionar nome</label>'+
   '<div style="display:flex;gap:8px"><input id="assNovo" maxlength="40" placeholder="Ex.: Leonardo Barros" onkeydown="if(event.key===\\'Enter\\')addNomeAss()"/>'+
   '<button class="btn sm" style="flex-shrink:0" onclick="addNomeAss()">+ Adicionar</button></div>'+
   '<div class="erroMsg" id="assErr"></div>'+
   (assinando()?'<button class="btn ghost" style="width:100%;margin-top:12px" onclick="desligarAss()">Desativar assinatura (mandar sem nome)</button>':'');
  abrirModal(h);
}
function usarNomeAss(i){
  var n=nomesAssinatura()[i];if(!n)return;
  try{localStorage.setItem('crm_assina_nome',n);localStorage.setItem('crm_assina','1')}catch(e){}
  pintarAssBt();fecharModal();
  toast('✍️ Assinando como *'+n+':* neste aparelho');
}
function removerNomeAss(i){
  var nomes=nomesAssinatura();var n=nomes[i];if(n===undefined)return;
  nomes.splice(i,1);guardarNomesAss(nomes);
  if(assinando()&&n===nomeAssinatura()){try{localStorage.setItem('crm_assina','0')}catch(e){}pintarAssBt()}
  desenhaModalAssinatura();
}
function addNomeAss(){
  var n=(((document.getElementById('assNovo')||{}).value)||'').trim();
  var er=document.getElementById('assErr');
  if(!n){if(er)er.textContent='Escreva o nome.';return}
  var nomes=nomesAssinatura();
  if(nomes.indexOf(n)===-1){nomes.push(n);guardarNomesAss(nomes)}
  usarNomeAss(nomesAssinatura().indexOf(n));
}
function desligarAss(){
  try{localStorage.setItem('crm_assina','0')}catch(e){}
  pintarAssBt();fecharModal();toast('Assinatura desativada');
}
function comAssinatura(texto){
  if(!assinando())return texto;
  var nome=nomeAssinatura();
  if(!nome)return texto;
  return '*'+nome+':*\\n'+texto;
}
function limparCampoMsg(inp){if(inp){inp.value='';if(inp.tagName==='TEXTAREA')inp.style.height='auto'}}
function enviarResposta(){
  var inp=document.getElementById('wmsg');var bt=document.getElementById('wsendBt');
  var texto=(inp&&inp.value||'').trim();
  if(!texto||!CHAT_ATUAL)return;
  texto=comAssinatura(texto);
  var id=CHAT_ATUAL;
  var rQ=REPLY?{id:REPLY.id,texto:REPLY.texto,role:REPLY.role}:null;
  if(bt)bt.disabled=true;
  api('/api/crm/leads/'+id+'/responder',{method:'POST',body:JSON.stringify({texto:texto,reply_to:rQ?rQ.id:undefined,canal:CANAL_RESP||undefined})})
    .then(function(){
      cancelarReply();
      var box=document.getElementById('cchat');
      if(box&&CHAT_ATUAL===id){
        if(box.querySelector('.vazio'))box.innerHTML='';
        box.insertAdjacentHTML('beforeend',renderMsgWA({role:'advogado',origem:'crm',content:texto,quote_texto:rQ?rQ.texto:null,quote_role:rQ?rQ.role:null,created_at:new Date().toISOString()},true));
        var ldPausa=LEADS.find(function(x){return x.id===id});
        if(!PAUSA_AVISADA[id]&&!(ldPausa&&ldPausa.etapa==='fechado')){ // cliente fechado: a Júria já não atua, não há o que pausar
          PAUSA_AVISADA[id]=true;
          box.insertAdjacentHTML('beforeend','<div class="wdia">✋ Júria pausada nesta conversa por 24h — responda à vontade</div>');
        }
        box.scrollTop=box.scrollHeight;
      }
      limparCampoMsg(inp);
      if(bt)bt.disabled=false;
      if(inp)inp.focus();
    })
    .catch(function(e){if(bt)bt.disabled=false;toast('Não consegui enviar: '+e.message,'erro')});
}
// ---- mensagens rápidas (respostas prontas da equipe) ----
var RAPIDAS=null;
function abrirRapidas(){
  var p=document.getElementById('wrpanel');if(!p)return;
  if(!p.classList.contains('hidden')){pararAudioRap();p.classList.add('hidden');return}
  p.classList.remove('hidden');
  if(RAPIDAS===null){
    p.innerHTML='<div class="mini" style="padding:6px 0">Carregando…</div>';
    api('/api/crm/rapidas').then(function(d){RAPIDAS=(d&&d.rapidas)||[];desenhaRapidas()})
      .catch(function(){RAPIDAS=[];desenhaRapidas()});
  }else desenhaRapidas();
}
function desenhaRapidas(){
  var p=document.getElementById('wrpanel');if(!p||p.classList.contains('hidden'))return;
  var h='<div class="wrhd"><b>⚡ Mensagens rápidas</b><button class="btn ghost sm" onclick="modalRapida()">+ Nova</button></div>';
  if(!(RAPIDAS||[]).length)h+='<div class="mini" style="padding:4px 0 8px">Nenhuma ainda. Crie atalhos pros textos que a equipe mais repete — valores, endereço, documentos…</div>';
  else h+=RAPIDAS.map(function(r){
    var t=String(r.texto||'');if(t.length>72)t=t.slice(0,72)+'…';
    var ico={imagem:'🖼️',video:'🎬',audio:'🎧',documento:'📄'}[r.tipo]||'';
    var sub=t||(r.arquivo_nome?esc(r.arquivo_nome):'');
    return '<div class="wrrow" onclick="usarRapida(\\''+r.id+'\\')"><div class="wrtx"><b>'+(ico?ico+' ':'')+esc(r.titulo)+'</b><small>'+sub+'</small></div>'+
      (r.tipo==='audio'&&r.arquivo_path?'<button class="wagx" onclick="event.stopPropagation();ouvirRapida(\\''+r.id+'\\')" title="Ouvir antes de enviar"><span id="rapplay-'+r.id+'">▶</span></button>':'')+
      '<button class="wagx" onclick="event.stopPropagation();modalRapida(\\''+r.id+'\\')" title="Editar">'+ic('pen',13)+'</button>'+
      '<button class="wagx" onclick="event.stopPropagation();excluirRapida(\\''+r.id+'\\')" title="Excluir">'+ic('x',13)+'</button></div>';
  }).join('');
  p.innerHTML=h;
}
// ▶ ouvir a rápida de áudio antes de enviar (pedido dos escritórios)
var AUDIO_RAP=null;
function pintarPlayRap(){
  (RAPIDAS||[]).forEach(function(r){
    var s=document.getElementById('rapplay-'+r.id);
    if(s)s.textContent=(AUDIO_RAP&&AUDIO_RAP.id===r.id)?'⏸':'▶';
  });
}
function pararAudioRap(){
  if(AUDIO_RAP){try{AUDIO_RAP.el.pause()}catch(e){}AUDIO_RAP=null;pintarPlayRap()}
}
function ouvirRapida(id){
  if(AUDIO_RAP&&AUDIO_RAP.id===id){pararAudioRap();return}
  pararAudioRap();
  var r=(RAPIDAS||[]).find(function(x){return x.id===id});
  if(!r||!r.arquivo_path)return;
  var s=document.getElementById('rapplay-'+id);if(s)s.textContent='…';
  fetch('/api/crm/anexo?path='+encodeURIComponent(r.arquivo_path),{headers:{'Authorization':'Bearer '+tk()}})
    .then(function(resp){if(!resp.ok)throw new Error('erro '+resp.status);return resp.blob()})
    .then(function(b){
      var el=new Audio(URL.createObjectURL(b));
      AUDIO_RAP={id:id,el:el};
      el.onended=function(){if(AUDIO_RAP&&AUDIO_RAP.id===id)AUDIO_RAP=null;pintarPlayRap()};
      el.play();
      pintarPlayRap();
    })
    .catch(function(e){pintarPlayRap();toast('Não consegui tocar o áudio: '+e.message,'erro')});
}
function usarRapida(id){
  pararAudioRap();
  var r=(RAPIDAS||[]).find(function(x){return x.id===id});if(!r)return;
  var tipo=r.tipo||'texto';
  var p=document.getElementById('wrpanel');
  if(tipo==='texto'){
    var inp=document.getElementById('wmsg');if(inp){inp.value=r.texto;autoCresce(inp);inp.focus()}
    if(p)p.classList.add('hidden');
    return;
  }
  var cid=OUTRO_ATUAL||((LEADS.find(function(x){return x.id===CHAT_ATUAL})||{}).conversation_id);
  if(!cid){toast('Abra uma conversa primeiro.','erro');return}
  if(!confirm('Enviar "'+r.titulo+'" agora nesta conversa?'))return;
  api('/api/crm/rapidas/'+id+'/enviar',{method:'POST',body:JSON.stringify({cid:cid})})
    .then(function(d){
      var box=document.getElementById('cchat');
      if(box){
        if(box.querySelector('.vazio'))box.innerHTML='';
        box.insertAdjacentHTML('beforeend',renderMsgWA({role:'advogado',origem:'crm',content:(d&&d.registro)||r.titulo,created_at:new Date().toISOString()},true));
        box.scrollTop=box.scrollHeight;
      }
      if(p)p.classList.add('hidden');
    })
    .catch(function(e){toast('Não consegui enviar: '+e.message,'erro')});
}
function modalRapida(id){
  var r=id?(RAPIDAS||[]).find(function(x){return x.id===id}):null;
  var tipoR=r?(r.tipo||'texto'):'texto';
  var TLBL={texto:'Texto',imagem:'🖼️ Imagem',video:'🎬 Vídeo',audio:'🎧 Áudio',documento:'📄 Documento (PDF)'};
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+(r?'✏️ Editar mensagem rápida':'⚡ Nova mensagem rápida')+'</h3>'+
   '<p class="mini">'+(r
     ?(tipoR!=='texto'?'O arquivo não troca por aqui — pra substituir, exclua e crie de novo. Nome e legenda editam à vontade.':'A mudança vale pra equipe toda do escritório.')
     :'Atalhos pro que vocês mais mandam — texto, imagem, vídeo, áudio ou PDF. Toda a equipe do escritório vê e usa.')+'</p>'+
   (r
     ?'<label>Tipo</label><input value="'+TLBL[tipoR]+(r.arquivo_nome?' · '+esc(r.arquivo_nome):'')+'" disabled/>'
     :'<label>Tipo</label><select id="rpTipo" onchange="trocaTipoRapida()">'+
       '<option value="texto">Texto</option><option value="imagem">Imagem</option><option value="video">Vídeo</option>'+
       '<option value="audio">Áudio</option><option value="documento">Documento (PDF)</option></select>')+
   '<label>Nome do atalho</label><input id="rpT" placeholder="Ex.: Valores da consulta" maxlength="60"/>'+
   '<div id="rpArqBox" class="hidden"><label>Arquivo</label><input id="rpArq" type="file"/></div>'+
   '<label id="rpXl">'+(tipoR==='texto'?'Mensagem':tipoR==='audio'?'Anotação (só a equipe vê)':'Legenda (opcional)')+'</label><textarea id="rpX" rows="4" placeholder="O texto completo que vai pro campo de mensagem"></textarea>'+
   '<div class="erroMsg" id="rpErr"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" id="rpBt" onclick="salvarRapida('+(r?'\\''+r.id+'\\'':'')+')">Salvar</button>');
  if(r){
    var iT=document.getElementById('rpT');if(iT)iT.value=r.titulo||'';
    var iX=document.getElementById('rpX');if(iX)iX.value=r.texto||'';
  }
}
function trocaTipoRapida(){
  var t=((document.getElementById('rpTipo')||{}).value)||'texto';
  var box=document.getElementById('rpArqBox');if(box)box.classList.toggle('hidden',t==='texto');
  var arq=document.getElementById('rpArq');
  if(arq)arq.accept=t==='imagem'?'image/jpeg,image/png,image/webp':t==='video'?'video/mp4,video/quicktime':t==='audio'?'audio/mpeg,audio/mp4,audio/ogg,audio/x-m4a,audio/aac':'application/pdf';
  var xl=document.getElementById('rpXl');
  if(xl)xl.textContent=t==='texto'?'Mensagem':t==='audio'?'Anotação (só a equipe vê)':'Legenda (opcional)';
}
function salvarRapida(id){
  var t=((document.getElementById('rpT')||{}).value||'').trim();
  var x=((document.getElementById('rpX')||{}).value||'').trim();
  var tipo=((document.getElementById('rpTipo')||{}).value)||'texto';
  var err=document.getElementById('rpErr');var bt=document.getElementById('rpBt');
  if(!t){if(err)err.textContent='Dê um nome pro atalho.';return}
  if(id){
    if(bt){bt.disabled=true;bt.textContent='Salvando…'}
    api('/api/crm/rapidas/'+id,{method:'PATCH',body:JSON.stringify({titulo:t,texto:x})})
      .then(function(d){
        RAPIDAS=(RAPIDAS||[]).map(function(r){return r.id===id?d.rapida:r});
        fecharModal();desenhaRapidas();toast('Mensagem rápida atualizada ✓');
      })
      .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Salvar'}if(err)err.textContent='Erro: '+e.message});
    return;
  }
  if(tipo==='texto'&&!x){if(err)err.textContent='Escreva a mensagem.';return}
  var enviar=function(body){
    if(bt){bt.disabled=true;bt.textContent='Salvando…'}
    api('/api/crm/rapidas',{method:'POST',body:JSON.stringify(body)})
      .then(function(d){RAPIDAS=(RAPIDAS||[]).concat([d.rapida]);fecharModal();desenhaRapidas()})
      .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Salvar'}if(err)err.textContent='Erro: '+e.message});
  };
  if(tipo==='texto'){enviar({titulo:t,texto:x,tipo:'texto'});return}
  var fs=(document.getElementById('rpArq')||{}).files;var f=fs&&fs[0];
  if(!f){if(err)err.textContent='Anexe o arquivo.';return}
  var lim=tipo==='imagem'?5:tipo==='documento'?10:16;
  if(f.size>lim*1024*1024){if(err)err.textContent='Arquivo grande demais (máx. '+lim+'MB).';return}
  var rd=new FileReader();
  rd.onload=function(){
    var b64=String(rd.result||'').split(',')[1]||'';
    enviar({titulo:t,texto:x,tipo:tipo,arquivo:b64,arquivo_mime:f.type,arquivo_nome:f.name});
  };
  rd.onerror=function(){if(err)err.textContent='Não consegui ler o arquivo.'};
  rd.readAsDataURL(f);
}
function excluirRapida(id){
  if(!confirm('Excluir esta mensagem rápida?'))return;
  api('/api/crm/rapidas/'+id,{method:'DELETE'})
    .then(function(){RAPIDAS=(RAPIDAS||[]).filter(function(x){return x.id!==id});desenhaRapidas()})
    .catch(function(e){toast(e.message,'erro')});
}
// ---- áudio gravado pelo microfone (sai como áudio de voz no WhatsApp) ----
var SVGMIC='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>';
var REC=null,REC_T0=0,REC_TIMER=null,REC_STREAM=null;
function fmtRec(s){return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function toggleGravar(){
  if(REC){REC.stop();return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder){
    toast('Este navegador não grava áudio — use o campo de texto.','erro');return;
  }
  navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){
    REC_STREAM=st;
    var mime=MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus'
      :(MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported('audio/mp4')?'audio/mp4':'');
    var chunks=[];
    REC=new MediaRecorder(st,mime?{mimeType:mime}:undefined);
    REC.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data)};
    REC.onstop=function(){
      var tipo=(REC&&REC.mimeType)||mime||'audio/webm';
      REC=null;
      if(REC_TIMER){clearInterval(REC_TIMER);REC_TIMER=null}
      if(REC_STREAM){REC_STREAM.getTracks().forEach(function(t){t.stop()});REC_STREAM=null}
      var bt=document.getElementById('wmicBt');
      if(bt){bt.classList.remove('rec');bt.innerHTML=SVGMIC;bt.title='Gravar áudio'}
      var dur=Math.round((Date.now()-REC_T0)/1000);
      var blob=new Blob(chunks,{type:tipo});
      if(dur<1||blob.size<800){toast('Áudio muito curto — tenta de novo.','erro');return}
      if(!confirm('Enviar áudio de '+fmtRec(dur)+' nesta conversa?'))return;
      var rd=new FileReader();
      rd.onload=function(){
        var b64=String(rd.result||'').split(',')[1]||'';
        enviarAudioGravado(b64,tipo);
      };
      rd.readAsDataURL(blob);
    };
    REC.start();
    REC_T0=Date.now();
    var bt=document.getElementById('wmicBt');
    if(bt){bt.classList.add('rec');bt.textContent='0:00';bt.title='Parar e enviar'}
    REC_TIMER=setInterval(function(){
      var s=Math.round((Date.now()-REC_T0)/1000);
      var b2=document.getElementById('wmicBt');
      if(b2&&REC)b2.textContent=fmtRec(s);
      if(s>=120&&REC)REC.stop(); // teto de 2 minutos
    },500);
  }).catch(function(){toast('Não consegui acessar o microfone — libere a permissão no navegador.','erro')});
}
function enviarAudioGravado(b64,mime){
  var cid=OUTRO_ATUAL||((LEADS.find(function(x){return x.id===CHAT_ATUAL})||{}).conversation_id);
  if(!cid){toast('Abra uma conversa primeiro.','erro');return}
  toast('Enviando áudio…');
  api('/api/crm/audio',{method:'POST',body:JSON.stringify({cid:cid,audio:b64,mime:mime})})
    .then(function(){
      var box=document.getElementById('cchat');
      if(box){
        if(box.querySelector('.vazio'))box.innerHTML='';
        box.insertAdjacentHTML('beforeend',renderMsgWA({role:'advogado',origem:'crm',content:'[áudio]',created_at:new Date().toISOString()},true));
        box.scrollTop=box.scrollHeight;
      }
    })
    .catch(function(e){toast('Não consegui enviar o áudio: '+e.message,'erro')});
}
// ---- 📎 arquivo avulso pelo chat: foto, vídeo, PDF, Word, Excel, áudio ----
var ARQ_CHAT=null;
var ARQ_EXT={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4',mov:'video/quicktime',mp3:'audio/mpeg',m4a:'audio/x-m4a',ogg:'audio/ogg',aac:'audio/aac'};
function escolherArquivoChat(){
  var cid=OUTRO_ATUAL||((LEADS.find(function(x){return x.id===CHAT_ATUAL})||{}).conversation_id);
  if(!cid){toast('Abra uma conversa primeiro.','erro');return}
  var inp=document.createElement('input');inp.type='file';
  inp.accept='image/jpeg,image/png,image/webp,video/mp4,video/quicktime,application/pdf,.doc,.docx,.xls,.xlsx,audio/*';
  inp.onchange=function(){var f=inp.files&&inp.files[0];if(f)prepararArquivoChat(f,cid)};
  inp.click();
}
function prepararArquivoChat(f,cid){
  var ext=String(f.name.split('.').pop()||'').toLowerCase();
  var mime=ARQ_EXT[ext]||f.type||'';
  if(mime==='audio/mp4')mime='audio/x-m4a';
  var ok=!!ARQ_EXT[ext]||/^(image\\/(jpeg|png|webp)|video\\/(mp4|quicktime)|audio\\/)/.test(mime);
  if(!ok){toast('Formato não aceito — envie foto, vídeo, PDF, Word, Excel ou áudio.','erro');return}
  var max=/^image\\//.test(mime)?5:16;
  if(f.size>max*1024*1024){toast('Arquivo grande demais (máx. '+max+'MB). Pra arquivos maiores, mande um link do Drive.','erro');return}
  var ehImg=/^image\\//.test(mime),ehAud=/^audio\\//.test(mime);
  ARQ_CHAT={f:f,mime:mime,cid:cid};
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Enviar arquivo</h3>'+
    '<div id="arqPrev" style="margin:8px 0"></div>'+
    '<div class="mini"><b style="color:var(--texto)">'+esc(f.name)+'</b> · '+(f.size<1048576?Math.max(1,Math.round(f.size/1024))+' KB':(f.size/1048576).toFixed(1)+' MB')+'</div>'+
    (ehAud?'<div class="mini" style="margin-top:6px">Vai como mensagem de voz.</div>':'<label>Legenda (opcional)</label><textarea id="arqLeg" rows="2" placeholder="Ex.: Segue a procuração pra assinar"></textarea>')+
    '<div class="erroMsg" id="arqErr"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" id="arqBt" onclick="enviarArquivoChat()">Enviar pelo WhatsApp</button>');
  if(ehImg){try{var u=URL.createObjectURL(f);var pv=document.getElementById('arqPrev');if(pv)pv.innerHTML='<img src="'+u+'" style="max-width:100%;max-height:220px;border-radius:10px;display:block;margin:0 auto"/>'}catch(e){}}
}
function enviarArquivoChat(){
  var A=ARQ_CHAT;if(!A)return;
  var bt=document.getElementById('arqBt');if(bt){bt.disabled=true;bt.textContent='Enviando…'}
  var leg=((document.getElementById('arqLeg')||{}).value||'').trim();
  var rd=new FileReader();
  rd.onload=function(){
    var b64=String(rd.result||'').split(',')[1]||'';
    api('/api/crm/arquivo',{method:'POST',body:JSON.stringify({cid:A.cid,arquivo:b64,arquivo_mime:A.mime,arquivo_nome:A.f.name,legenda:leg})})
      .then(function(r){
        fecharModal();ARQ_CHAT=null;toast('Arquivo enviado');
        var box=document.getElementById('cchat');
        if(box){
          if(box.querySelector('.vazio'))box.innerHTML='';
          box.insertAdjacentHTML('beforeend',renderMsgWA({role:'advogado',origem:'crm',content:r.registro||'[arquivo]',created_at:new Date().toISOString()},true));
          box.scrollTop=box.scrollHeight;
        }
      })
      .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Enviar pelo WhatsApp'}var er=document.getElementById('arqErr');if(er)er.textContent=e.message});
  };
  rd.readAsDataURL(A.f);
}
// ---- mensagens agendadas (saem sozinhas na hora marcada) ----
function carregarAgendadas(id){
  var bx=document.getElementById('wagpend');if(!bx)return;
  api('/api/crm/leads/'+id+'/agendadas').then(function(d){
    bx=document.getElementById('wagpend');
    if(!bx||CHAT_ATUAL!==id)return;
    var lista=(d&&d.agendadas)||[];
    if(!lista.length){bx.classList.add('hidden');bx.innerHTML='';return}
    bx.classList.remove('hidden');
    bx.innerHTML=lista.map(function(a){
      var dt=new Date(a.enviar_em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
      var t=String(a.texto||'');if(t.length>64)t=t.slice(0,64)+'…';
      return '<div class="wagrow">🕐 <b>'+dt+'</b> · '+esc(t)+
        '<button class="wagx" onclick="cancelarAgendada(\\''+a.id+'\\')" title="Cancelar este envio">'+ic('x',13)+'</button></div>';
    }).join('');
  }).catch(function(){if(bx)bx.classList.add('hidden')});
}
function abrirAgendar(){
  if(!CHAT_ATUAL)return;
  var id=CHAT_ATUAL;
  var l=LEADS.find(function(x){return x.id===id})||{};
  var nome=l.nome||(l.conversations||{}).nome_contato||'o lead';
  var min=new Date(Date.now()+10*60000);min.setSeconds(0,0);
  var pad=function(n){return (n<10?'0':'')+n};
  var vmin=min.getFullYear()+'-'+pad(min.getMonth()+1)+'-'+pad(min.getDate())+'T'+pad(min.getHours())+':'+pad(min.getMinutes());
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>🕐 Agendar mensagem</h3>'+
   '<p class="mini">Pra <b>'+esc(nome)+'</b> — sai sozinha pelo WhatsApp do escritório na hora marcada. Ao disparar, a Júria pausa 24h nessa conversa.</p>'+
   '<label>Enviar em</label><input id="agDt" type="datetime-local" value="'+vmin+'" min="'+vmin+'"/>'+
   '<label>Mensagem</label><textarea id="agTx" rows="4" placeholder="Ex.: Bom dia! Passando pra confirmar nossa reunião de amanhã. 😊"></textarea>'+
   '<div class="erroMsg" id="agErr"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" onclick="salvarAgendada(\\''+id+'\\')">Agendar envio</button>');
}
function salvarAgendada(id){
  var dt=(document.getElementById('agDt')||{}).value;
  var tx=((document.getElementById('agTx')||{}).value||'').trim();
  var er=document.getElementById('agErr');
  if(!dt||!tx){if(er)er.textContent='Preencha a data e a mensagem.';return}
  var quando=new Date(dt);
  if(!(quando.getTime()>Date.now())){if(er)er.textContent='Escolha um horário no futuro.';return}
  api('/api/crm/leads/'+id+'/agendar',{method:'POST',body:JSON.stringify({texto:tx,enviar_em:quando.toISOString()})})
    .then(function(){fecharModal();if(CHAT_ATUAL===id)carregarAgendadas(id);toast('Mensagem agendada')})
    .catch(function(e){if(er)er.textContent=e.message});
}
function cancelarAgendada(aid){
  if(!confirm('Cancelar esta mensagem agendada?'))return;
  api('/api/crm/agendadas/'+aid,{method:'DELETE'})
    .then(function(){if(CHAT_ATUAL)carregarAgendadas(CHAT_ATUAL)})
    .catch(function(e){toast('Não consegui cancelar: '+e.message,'erro')});
}

// =============== PUSH (notificações no celular) ===============
var PUSH_TIPOS=[
 ['novolead','🚀 Novo lead na triagem','A Júria começou a atender um contato novo','comercial'],
 ['qualificado','✅ Triagem feita','A Júria concluiu a triagem e encaminhou o lead — hora de agir','comercial'],
 ['reuniao','📅 Reunião agendada','Alguém marcou reunião no CRM','agenda'],
 ['lembrete','⏰ Lembrete de reunião','Aviso 30 minutos antes de cada reunião','agenda'],
 ['fechado','💰 Novo cliente fechado','Lead movido pra etapa Fechado','comercial'],
 ['parcela','⚠️ Parcela atrasada','Aviso diário de parcelas vencidas no Financeiro','financeiro'],
 ['radar','⚖️ Movimentação no processo','O radar achou andamento novo num caso (fonte: DataJud/CNJ)','casos'],
 ['intimacao','⚖️ Intimação no Diário (DJEN)','Nova comunicação pra sua OAB no Diário de Justiça Eletrônico Nacional — e despacho de marca no INPI, se o módulo estiver ligado','intimacoes'],
 ['demanda','📋 Demanda pra você','Te atribuíram uma demanda — o aviso chega só nos seus aparelhos']
];
function avisoDaMinhaArea(t){
  if(!t[3]||!EU||EU.admin)return true;
  if(t[3]==='financeiro')return !!EU.financeiro&&EU.financeiro!=='nao';
  var n=EU.acessos?EU.acessos[t[3]]:null;
  return ['novolead','qualificado','radar'].indexOf(t[0])>-1?n==='edita':n!=='nao';
}
function u8DaChave(b64){
  var pad='='.repeat((4-b64.length%4)%4);
  var base=(b64+pad).replace(/-/g,'+').replace(/_/g,'/');
  var raw=atob(base);var arr=new Uint8Array(raw.length);
  for(var i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
  return arr;
}
function ehIphone(){return /iphone|ipad|ipod/i.test(navigator.userAgent)}
function appInstalado(){try{return window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){return false}}
function prefsPush(){try{return JSON.parse(localStorage.getItem('crm_push_prefs')||'{}')}catch(e){return{}}}
function renderPushBox(){
  var bx=document.getElementById('pushBox');if(!bx)return;
  if(!('Notification' in window)||!('PushManager' in window)||!('serviceWorker' in navigator)){
    if(ehIphone()&&!appInstalado()){
      bx.innerHTML='Pra receber notificações no iPhone, primeiro instale o app:<br/><b>Safari → Compartilhar → "Adicionar à Tela de Início"</b>.<br/>Depois abra pelo ícone novo e ative aqui.';
    }else{
      bx.innerHTML='Este navegador não suporta notificações push.';
    }
    return;
  }
  if(Notification.permission==='denied'){bx.innerHTML='As notificações estão bloqueadas nas configurações do navegador pra este site.';return}
  navigator.serviceWorker.getRegistration('/crm').then(function(reg){
    if(!reg)return navigator.serviceWorker.register('/crm-sw.js',{scope:'/crm'});
    return reg;
  }).then(function(reg){
    return reg.pushManager.getSubscription().then(function(sub){
      if(!sub){
        bx.innerHTML='<button class="btn sm" onclick="ativarPush()">Ativar notificações neste aparelho</button>'+
          '<div class="mini" style="margin-top:6px">Novo lead, triagem feita, reunião, cliente fechado, lembrete e parcela atrasada.</div>'+
          (ehIphone()&&!appInstalado()?'<div class="mini" style="margin-top:4px">No iPhone, instale antes: Safari → Compartilhar → Adicionar à Tela de Início.</div>':'');
        return;
      }
      var p=prefsPush();
      var h='<div class="mini" style="color:var(--ok);font-weight:700">✓ Ativas neste aparelho</div>';
      // cada pessoa só vê (e só recebe) os avisos das áreas a que tem acesso
      var semArea=0;
      PUSH_TIPOS.forEach(function(t){
        if(!avisoDaMinhaArea(t)){semArea++;return}
        var on=p[t[0]]!==false;
        h+='<label class="pushl"><input type="checkbox" '+(on?'checked':'')+' onchange="mudarPrefPush(\\''+t[0]+'\\',this.checked)"/> <span><b>'+t[1]+'</b><small>'+t[2]+'</small></span></label>';
      });
      if(semArea)h+='<div class="mini" style="margin-top:6px">Avisos de áreas que você não acessa não aparecem aqui e não chegam no seu aparelho. Quem define é o administrador, em Equipe.</div>';
      h+='<div class="duo" style="margin-top:8px"><button class="btn ghost sm" onclick="testarPush(this)">Enviar teste</button><button class="btn danger sm" onclick="desativarPush()">Desativar aqui</button></div>';
      bx.innerHTML=h;
    });
  }).catch(function(){bx.innerHTML='Não consegui verificar as notificações neste aparelho.'});
}
function ativarPush(){
  Notification.requestPermission().then(function(perm){
    if(perm!=='granted'){renderPushBox();return}
    navigator.serviceWorker.register('/crm-sw.js',{scope:'/crm'}).then(function(){return navigator.serviceWorker.ready})
    .then(function(reg){
      return api('/api/crm/push/chave').then(function(d){
        return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8DaChave(d.publicKey)});
      });
    })
    .then(function(sub){
      var j=sub.toJSON();
      var prefs={};PUSH_TIPOS.forEach(function(t){prefs[t[0]]=true});
      localStorage.setItem('crm_push_prefs',JSON.stringify(prefs));
      localStorage.setItem('crm_push_endpoint',sub.endpoint);
      return api('/api/crm/push/sub',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint,keys:j.keys,prefs:prefs})});
    })
    .then(function(){renderPushBox();return api('/api/crm/push/teste',{method:'POST',body:'{}'})})
    .catch(function(e){toast('Não consegui ativar: '+e.message,'erro')});
  });
}
function mudarPrefPush(tipo,on){
  var p=prefsPush();p[tipo]=!!on;
  localStorage.setItem('crm_push_prefs',JSON.stringify(p));
  var ep=localStorage.getItem('crm_push_endpoint');
  if(ep)api('/api/crm/push/sub',{method:'PATCH',body:JSON.stringify({endpoint:ep,prefs:p})}).catch(function(){});
}
function testarPush(bt){
  if(bt)bt.disabled=true;
  api('/api/crm/push/teste',{method:'POST',body:'{}'}).then(function(){if(bt){bt.disabled=false;bt.textContent='Teste enviado ✓'}})
   .catch(function(){if(bt)bt.disabled=false});
}
function desativarPush(){
  navigator.serviceWorker.getRegistration('/crm').then(function(reg){
    if(!reg)return null;
    return reg.pushManager.getSubscription();
  }).then(function(sub){
    if(sub){api('/api/crm/push/sub',{method:'DELETE',body:JSON.stringify({endpoint:sub.endpoint})}).catch(function(){});return sub.unsubscribe()}
    return null;
  }).then(function(){localStorage.removeItem('crm_push_endpoint');renderPushBox()});
}

// =============== FINANCEIRO (parcelas) ===============
var PARC=[];var PARC_MIG=false;
function hojeISOf(){var d=new Date();var p=function(n){return(n<10?'0':'')+n};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function stParc(p){if(p.status==='pago')return 'pago';return String(p.vencimento)<hojeISOf()?'atrasado':'pendente'}
function brl(v){return (Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function carregarFinanceiro(){
  if(MENS&&!MENS.carregando)MENS.recarregar=true; // a rotina pode ter lançado a parcela do mês: relê as cobranças mensais junto
  api('/api/crm/parcelas').then(function(d){PARC=d.parcelas||[];PARC_MIG=!!d.pendenteMigracao;renderFinanceiro()})
   .catch(function(){PARC=[];PARC_MIG=false;renderFinanceiro()});
}
// =============== REPORTAR PROBLEMA (print da tela + áudio + anexos → Suporte) ===============
var RP={print:null,audio:null,anexos:[],rec:null,recT0:0,recTimer:null,stream:null,tela:''};
function carregarPrintLib(){
  if(window.html2canvas)return Promise.resolve(window.html2canvas);
  return new Promise(function(ok,falha){
    var s=document.createElement('script');s.src='/crm/print.js';s.onload=function(){window.html2canvas?ok(window.html2canvas):falha(new Error('print indisponível'))};s.onerror=function(){falha(new Error('print indisponível'))};
    document.head.appendChild(s);
  });
}
function telaAtual(){var b=document.querySelector('aside .mi.on');return b?(b.title||b.dataset.v||''):''}
function reportarProblema(){
  if(document.getElementById('rpCorte'))return;
  RP={print:null,audio:null,anexos:[],rec:null,recT0:0,recTimer:null,stream:null,tela:telaAtual()};
  var bt=document.getElementById('bugBt');if(bt)bt.disabled=true;
  // o print começa na hora (da tela limpa); a camada escura do recorte fica fora dele
  var pCanvas=carregarPrintLib().then(function(h2c){
    var alvo=document.querySelector('.app')||document.body;
    var fundo=getComputedStyle(document.body).backgroundColor||'#0e0d0a';
    return h2c(alvo,{backgroundColor:fundo,scale:Math.min(1,1400/Math.max(1,window.innerWidth)),logging:false,useCORS:true,width:window.innerWidth,height:window.innerHeight,x:window.scrollX,y:window.scrollY});
  }).catch(function(){return null});
  recorteReporte(pCanvas);
}
// ---- recorte do print (Reportar problema): escurece a tela e deixa arrastar a área ----
function recorteReporte(pCanvas){
  var ov=document.createElement('div');ov.id='rpCorte';ov.className='rpcorte';
  ov.innerHTML='<div class="rpcbar" id="rpcBar"><span>Arraste pra marcar só a parte com problema</span>'+
    '<button class="btn sm" id="rpcTudo">Tela inteira</button></div><div class="rpcsel hidden" id="rpcSel"></div>';
  document.body.appendChild(ov);
  var sel=document.getElementById('rpcSel'),bar=document.getElementById('rpcBar');
  var x0=0,y0=0,arr=false,feito=false;
  function pt(ev){var t=ev.touches&&ev.touches[0]?ev.touches[0]:(ev.changedTouches&&ev.changedTouches[0]?ev.changedTouches[0]:ev);return {x:t.clientX,y:t.clientY}}
  function fim(recorte){
    if(feito)return;feito=true;
    document.removeEventListener('keydown',tecla,true);
    bar.innerHTML='<span>Preparando o print…</span>';
    pCanvas.then(function(cv){
      if(!cv||recorte===null){RP.print=null}
      else{
        try{
          if(recorte){
            var k=cv.width/Math.max(1,window.innerWidth);
            var c=document.createElement('canvas');c.width=Math.max(1,Math.round(recorte.w*k));c.height=Math.max(1,Math.round(recorte.h*k));
            c.getContext('2d').drawImage(cv,Math.round(recorte.x*k),Math.round(recorte.y*k),c.width,c.height,0,0,c.width,c.height);
            RP.print=c.toDataURL('image/jpeg',0.8);
          }else RP.print=cv.toDataURL('image/jpeg',0.72);
        }catch(e){RP.print=null}
      }
    }).catch(function(){RP.print=null}).then(function(){
      ov.remove();var bt=document.getElementById('bugBt');if(bt)bt.disabled=false;abrirReporte();
    });
  }
  function tecla(ev){if(ev.key==='Escape'){ev.stopPropagation();fim(false)}}
  document.addEventListener('keydown',tecla,true);
  document.getElementById('rpcTudo').onclick=function(ev){ev.stopPropagation();fim(false)};
  function ini(ev){
    if(feito||(ev.target&&ev.target.closest&&ev.target.closest('.rpcbar')))return;
    var p=pt(ev);x0=p.x;y0=p.y;arr=true;ov.classList.add('arr');
    sel.classList.remove('hidden');sel.style.left=x0+'px';sel.style.top=y0+'px';sel.style.width='0px';sel.style.height='0px';
    if(ev.cancelable)ev.preventDefault();
  }
  function mov(ev){
    if(!arr)return;var p=pt(ev);
    sel.style.left=Math.min(x0,p.x)+'px';sel.style.top=Math.min(y0,p.y)+'px';
    sel.style.width=Math.abs(p.x-x0)+'px';sel.style.height=Math.abs(p.y-y0)+'px';
    if(ev.cancelable)ev.preventDefault();
  }
  function sol(ev){
    if(!arr)return;arr=false;var p=pt(ev);
    var r={x:Math.max(0,Math.min(x0,p.x)),y:Math.max(0,Math.min(y0,p.y)),w:Math.abs(p.x-x0),h:Math.abs(p.y-y0)};
    if(r.w<14||r.h<14){sel.classList.add('hidden');ov.classList.remove('arr');return}
    fim(r);
  }
  ov.addEventListener('mousedown',ini);ov.addEventListener('mousemove',mov);ov.addEventListener('mouseup',sol);
  ov.addEventListener('touchstart',ini,{passive:false});ov.addEventListener('touchmove',mov,{passive:false});ov.addEventListener('touchend',sol);
}
// ---- painel: a linha do escritório (demandas e intimações) ----
function carregarOperacional(){
  var box=document.getElementById('opBox');if(!box)return;
  var A=EU.acessos||{};
  var podeD=!!EU.admin||A.demandas!=='nao';
  var podeI=(!!EU.admin||A.intimacoes!=='nao')&&MODS.intimacoes!==false;
  if(!podeD&&!podeI)return;
  Promise.all([podeD?api('/api/crm/demandas').catch(function(){return null}):null,podeI?api('/api/crm/intimacoes?limite=1').catch(function(){return null}):null]).then(function(r){
    var bx=document.getElementById('opBox');if(!bx)return;
    var cards=[];
    var D=r[0]&&Array.isArray(r[0].demandas)?r[0]:null;
    if(D){
      DM.d3=!!D.d3;if(D.eu)DM.eu=D.eu;DM.admin=!!D.admin;
      var hj=hojeISOf(),em3=dataISOdias(3);
      var ab=D.demandas.filter(function(d){return d.status!=='concluida'&&(d.status!=='feita'||paraConferir(d))});
      var and=ab.filter(function(d){return d.status!=='feita'});
      var atr=and.filter(function(d){return d.prazo&&String(d.prazo).slice(0,10)<hj}).length;
      var perto=and.filter(function(d){var p=d.prazo?String(d.prazo).slice(0,10):'';return p&&p>=hj&&p<=em3}).length;
      var conf=ab.filter(paraConferir).length;
      cards.push([ab.length,'Demandas abertas',"irPara('demandas')",'Tudo que ainda não foi encerrado','']);
      cards.push([atr,'Atrasadas','verDemandas()','Passaram do prazo e ainda não foram feitas',atr?'neg':'']);
      cards.push([perto,'Vencem em 3 dias','verDemandas()','Prazo de hoje até daqui a 3 dias',perto?'at':'']);
      cards.push([and.length-atr,'Em dia',"irPara('demandas')",'Abertas e dentro do prazo (ou sem prazo)','']);
      if(DM.d3)cards.push([conf,'Pra você conferir',"irPara('demandas')",'Marcadas como feitas, esperando você encerrar',conf?'at':'']);
    }
    var I=r[1];
    if(I&&I.config)cards.push([I.naoTratadas||0,'Intimações sem destino',"irPara('intimacoes')",'Publicações que ainda não viraram demanda nem ganharam ciente',(I.naoTratadas||0)?'at':'']);
    // escritório sem OAB cadastrada: lembrete discreto pro administrador (some ao cadastrar ou ao dispensar)
    var semLista=false;try{semLista=localStorage.getItem('crm_cklok')==='1'}catch(e){}
    var lemb=(semLista&&I&&I.config===null&&!I.pendenteMigracao&&oabPodeOferecer()&&!oabGuardou('semlembrete'))?
      '<div class="casoint" id="oabLembrete" onclick="irPara(\\'intimacoes\\')">'+ic('scale')+' <b>Radar de intimações desligado</b> <span class="mini">· cadastre a OAB do escritório pra receber as publicações aqui</span>'+
      '<button class="btn ghost sm" style="margin-left:auto" onclick="event.stopPropagation();dispensarLembreteOab()">Não mostrar mais</button></div>':'';
    if(!cards.length){bx.innerHTML=lemb;return}
    bx.innerHTML=lemb+'<div class="pnlsec">Escritório <small>· agora</small></div><div class="kpis kpisop">'+cards.map(function(x){
      return '<div class="kpi clik" onclick="'+x[2]+'" title="Clique pra abrir" data-dica="'+esc(x[3])+'"><div class="n'+(x[4]?' '+x[4]:'')+'">'+x[0]+'</div><div class="l" title="'+esc(x[3])+'">'+x[1]+'</div></div>'}).join('')+'</div>';
  });
}
function abrirReporte(){
  var h='<div class="drhead"><div><h3>Reportar problema</h3><div class="mini">Cai direto no Suporte HENRIQUECER, com o print da tela'+(RP.tela?' ('+esc(RP.tela)+')':'')+'.</div></div><button class="fechar" onclick="fecharReporte()">×</button></div>'+
    '<div class="drbody">'+
    '<label>O que aconteceu?</label><textarea id="rp_tx" rows="5" maxlength="2000" placeholder="Descreva o problema — ou grave um áudio. Dá pra colar um print com Ctrl+V aqui."></textarea>'+
    '<label>Áudio</label><div id="rp_aud"></div>'+
    '<label>Print da tela</label><div id="rp_print"></div>'+
    '<label>Imagens, vídeos ou PDF (até 5)</label><div id="rp_anx"></div>'+
    '<button class="btn ghost sm" style="margin-top:6px" onclick="escolherAnexoReporte()">'+ic('clip',14)+' Anexar arquivos</button>'+
    '<div class="mini" style="margin-top:4px">Imagens até 6 MB e vídeos até 20 MB.</div>'+
    '<div class="erroMsg" id="rp_err"></div></div>'+
    '<div class="drfoot"><button class="btn ghost" onclick="fecharReporte()">Cancelar</button><button class="btn" id="rp_bt" onclick="enviarReporte()">Enviar reporte</button></div>';
  abrirDrawer(h);
  var tx=document.getElementById('rp_tx');
  if(tx){tx.focus();tx.addEventListener('paste',colarPrintReporte)}
  desenhaReporte();
}
function fecharReporte(){pararGravReporte(true);fecharDrawer()}
function desenhaReporte(){
  var a=document.getElementById('rp_aud');
  if(a)a.innerHTML=RP.rec?'<button class="btn sm" onclick="pararGravReporte()">'+ic('check',13)+' Parar e usar <span id="rp_t">0:00</span></button>':
    RP.audio?'<div class="rpitem">'+ic('chat',14)+' Áudio gravado ('+RP.audio.dur+'s) <button class="bico" title="Apagar áudio" onclick="RP.audio=null;desenhaReporte()">'+ic('x',13)+'</button></div>':
    '<button class="btn ghost sm" onclick="gravarReporte()"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg> Gravar áudio</button>';
  var p=document.getElementById('rp_print');
  if(p)p.innerHTML=RP.print?'<img src="'+RP.print+'" class="rpprint" alt="Print da tela"/><button class="btn ghost sm" onclick="RP.print=null;desenhaReporte()">'+ic('x',13)+' Remover print</button>':'<div class="mini">Sem print — se quiser, anexe uma imagem ou cole com Ctrl+V.</div>';
  var x=document.getElementById('rp_anx');
  if(x)x.innerHTML=RP.anexos.map(function(f,i){return '<div class="rpitem">'+ic('doc',14)+' '+esc(f.nome)+' <small class="mini">'+Math.max(1,Math.round(f.tam/1024))+' KB</small><button class="bico" title="Remover" onclick="RP.anexos.splice('+i+',1);desenhaReporte()">'+ic('x',13)+'</button></div>'}).join('');
}
function addArquivoReporte(f){
  var tipos=['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','application/pdf'];
  if(tipos.indexOf(f.type)<0){toast('Formato não aceito (imagem, vídeo ou PDF).','erro');return}
  var max=/^video\\//.test(f.type)?20:6;
  if(f.size>max*1048576){toast('Arquivo grande demais (máx. '+max+' MB).','erro');return}
  if(RP.anexos.length>=5){toast('Até 5 arquivos por reporte.','erro');return}
  var rd=new FileReader();
  rd.onload=function(){RP.anexos.push({nome:f.name||'print-colado.png',mime:f.type,tam:f.size,b64:String(rd.result||'').split(',')[1]||''});desenhaReporte()};
  rd.readAsDataURL(f);
}
function escolherAnexoReporte(){
  var inp=document.createElement('input');inp.type='file';inp.multiple=true;inp.accept='image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,application/pdf';
  inp.onchange=function(){[].slice.call(inp.files||[]).forEach(addArquivoReporte)};inp.click();
}
function colarPrintReporte(ev){
  var it=(ev.clipboardData&&ev.clipboardData.items)||[];
  for(var i=0;i<it.length;i++){if(it[i].kind==='file'&&/^image\\//.test(it[i].type)){var f=it[i].getAsFile();if(f){ev.preventDefault();addArquivoReporte(f)}}}
}
function gravarReporte(){
  if(!navigator.mediaDevices||!window.MediaRecorder){toast('Este navegador não grava áudio.','erro');return}
  navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){
    RP.stream=st;var ch=[];
    var mime=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'].filter(function(m){return MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(m)})[0];
    RP.rec=new MediaRecorder(st,mime?{mimeType:mime}:undefined);
    RP.rec.ondataavailable=function(e){if(e.data&&e.data.size)ch.push(e.data)};
    RP.rec.onstop=function(){
      var tipo=String((RP.rec&&RP.rec.mimeType)||mime||'audio/webm').split(';')[0];
      var dur=Math.round((Date.now()-RP.recT0)/1000);
      if(RP.stream){RP.stream.getTracks().forEach(function(t){t.stop()});RP.stream=null}
      clearInterval(RP.recTimer);RP.rec=null;
      if(RP.descartar){RP.descartar=false;return}
      var blob=new Blob(ch,{type:tipo});
      var rd=new FileReader();rd.onload=function(){RP.audio={b64:String(rd.result||'').split(',')[1]||'',mime:tipo,dur:dur};desenhaReporte()};rd.readAsDataURL(blob);
    };
    RP.rec.start();RP.recT0=Date.now();desenhaReporte();
    RP.recTimer=setInterval(function(){var s=Math.round((Date.now()-RP.recT0)/1000);var t=document.getElementById('rp_t');if(t)t.textContent=Math.floor(s/60)+':'+(s%60<10?'0':'')+s%60;if(s>=180&&RP.rec)RP.rec.stop()},500);
  }).catch(function(){toast('Não consegui acessar o microfone — libere a permissão no navegador.','erro')});
}
function pararGravReporte(descartar){if(RP.rec){RP.descartar=!!descartar;try{RP.rec.stop()}catch(e){}}}
function enviarReporte(){
  var tx=((document.getElementById('rp_tx')||{}).value||'').trim();
  var er=document.getElementById('rp_err');
  if(RP.rec){er.textContent='Pare a gravação antes de enviar.';return}
  if(!tx&&!RP.audio){er.textContent='Informe uma descrição ou grave um áudio pra enviar.';return}
  var bt=document.getElementById('rp_bt');bt.disabled=true;bt.textContent='Enviando…';
  var body={texto:tx,tela:RP.tela,print:RP.print?RP.print.split(',')[1]:null,audio:RP.audio?{b64:RP.audio.b64,mime:RP.audio.mime}:null,
    anexos:RP.anexos.map(function(f){return {nome:f.nome,mime:f.mime,b64:f.b64}})};
  api('/api/crm/suporte/reporte',{method:'POST',body:JSON.stringify(body)})
    .then(function(){fecharDrawer();toast('Reporte enviado — o Suporte HENRIQUECER já foi avisado');if(document.getElementById('vw-suporte')&&!document.getElementById('vw-suporte').classList.contains('hidden'))renderSuporte()})
    .catch(function(e){bt.disabled=false;bt.textContent='Enviar reporte';er.textContent=e.message});
}
// =============== EQUIPE (papéis e permissões) + DADOS DO ESCRITÓRIO ===============
var EU={admin:true,financeiro:'edita',papel:'admin',acessos:null,padroes:null};
var AREAS_INFO=[['comercial','Funil e leads',['funil','leads']],['conversas','Conversas (WhatsApp)',['conversas']],['casos','Casos e processos',['casos']],['intimacoes','Intimações',['intimacoes']],['agenda','Agenda',['agenda']],['demandas','Demandas',['demandas']],['financeiro','Financeiro',['financeiro']]];
var NIVEL_INFO={nao:'Não vê',ve:'Só vê',edita:'Vê e edita'};
var EQ={membros:[],limite:20,ativos:0,pend:false,esc:null};
var PAPEL_INFO={
  admin:['Sócio / Administrador','Vê e faz tudo, inclusive a equipe e o Financeiro'],
  advogado:['Advogado(a)','Casos, intimações, agenda, demandas e conversas · Financeiro só consulta'],
  estagiario:['Estagiário(a)','Casos, intimações, agenda e demandas · sem Financeiro'],
  comercial:['Comercial','Funil, leads, conversas e agenda · sem Financeiro'],
  financeiro:['Financeiro','Financeiro completo + casos e conversas'],
  secretaria:['Secretária / Recepção','Agenda, conversas, leads e casos · sem Financeiro']
};
var FIN_INFO={padrao:'Padrão do papel',nao:'Não vê',ve:'Só vê',edita:'Vê e edita'};
function carregarEu(){
  return api('/api/crm/eu').then(function(d){EU=d||EU;aplicarPermissoes();carregarTime().catch(function(){})}).catch(function(){});
}
function aplicarPermissoes(){
  var A=EU.acessos||{};
  AREAS_INFO.forEach(function(a){a[2].forEach(function(v){var b=document.querySelector('aside .mi[data-v="'+v+'"]');if(b&&A[a[0]])b.classList.toggle('hidden',A[a[0]]==='nao'||(v==='intimacoes'&&MODS.intimacoes===false))})});
  aplicarInpiMenu();
  var bf=document.querySelector('aside .mi[data-v="financeiro"]');if(bf)bf.classList.toggle('hidden',EU.financeiro==='nao');
  var be=document.querySelector('aside .mi[data-v="equipe"]');if(be)be.classList.toggle('hidden',!EU.admin);
  document.body.classList.toggle('finro',EU.financeiro==='ve');
}
function iniciais(n){return String(n||'?').trim().split(/\\s+/).slice(0,2).map(function(p){return p.charAt(0).toUpperCase()}).join('')}
function renderEquipe(){
  var el=document.getElementById('vw-equipe');if(!el)return;
  el.innerHTML='<div class="row"><h2>Equipe</h2></div>'+skl();
  Promise.all([api('/api/crm/equipe'),api('/api/crm/escritorio').catch(function(){return null})]).then(function(rs){
    var d=rs[0];EQ.membros=d.membros||[];EQ.limite=d.limite||20;EQ.ativos=d.ativos||0;EQ.pend=!!d.pendenteMigracao;EQ.esc=rs[1];
    desenhaEquipe();
  }).catch(function(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function desenhaEquipe(){
  var el=document.getElementById('vw-equipe');if(!el)return;
  var pc=Math.min(100,Math.round(EQ.ativos/Math.max(1,EQ.limite)*100));
  var h='<div class="row"><h2>Equipe <small class="mini" style="font-weight:500">'+EQ.ativos+' ativa(s)</small></h2>'+
    (EU.admin&&!EQ.pend?'<button class="btn" onclick="drawerMembro()">+ Convidar pessoa</button>':'')+'</div>';
  if(EQ.pend)h+='<div class="card mini" style="margin-bottom:12px">Peça pra HENRIQUECER ativar a Equipe (migração no banco). Por enquanto todos têm acesso completo, como sempre.</div>';
  h+='<div class="card eqvagas"><div class="mini">Vagas do plano</div><b>'+EQ.ativos+' de '+EQ.limite+'</b><div class="ipbar"><i style="width:'+pc+'%"></i></div>'+
    '<div class="mini">Quem foi desativado não ocupa vaga e o histórico fica guardado.</div></div>';
  h+='<div class="card" style="padding:0;overflow:auto"><table class="eqtab"><thead><tr><th>Pessoa</th><th>Papel</th><th>Acessos</th><th>Status</th><th></th></tr></thead><tbody>';
  EQ.membros.forEach(function(m,k){
    var pi=PAPEL_INFO[m.papel||'admin']||[m.papel,''];
    var on=m.ativo!==false;
    h+='<tr style="cursor:default'+(on?'':';opacity:.55')+'"><td><div class="eqp"><span class="eqava">'+esc(iniciais(m.nome||m.email))+'</span><span><b>'+esc(m.nome||'(sem nome)')+(m.voce?' <span class="chip ipc">você</span>':'')+'</b><small>'+esc(m.email||'')+'</small></span></div></td>'+
      '<td>'+esc(pi[0])+'</td><td>'+pontosAcesso(m.acessos)+'</td>'+
      '<td>'+(on?'<span class="stp pago">Ativo</span>':'<span class="stp">Desativado</span>')+'</td>'+
      '<td style="white-space:nowrap;text-align:right">'+(EU.admin&&!EQ.pend?
        '<button class="bico" title="Editar" onclick="drawerMembro('+k+')">'+ic('pen',15)+'</button>'+
        (on&&!m.voce?'<button class="bico" title="Mandar um aviso pra essa pessoa" onclick="avisarMembro('+k+')">'+ic('sino',15)+'</button>':'')+
        (!m.voce?'<button class="bico" title="Mais ações" onclick="menuMembro(event,'+k+')"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>':'')
        :'')+'</td></tr>';
  });
  h+='</tbody></table></div>';
  // dados do escritório
  var E=(EQ.esc&&EQ.esc.escritorio)||{};var pode=EQ.esc&&EQ.esc.podeEditar;
  h+='<h3 style="margin:22px 0 10px">Dados do escritório</h3><div class="card">'+
    '<p class="mini" style="margin-top:0">Usados nos contratos e nas cobranças.</p>'+
    '<div class="duo"><div><label>Nome do escritório</label><input value="'+esc(E.nome_escritorio||'')+'" disabled title="Pra mudar o nome, fale com a HENRIQUECER (ele aparece nas mensagens da Júria)"/></div>'+
    '<div><label>CPF ou CNPJ</label><input id="es_doc" inputmode="numeric" value="'+esc(fmtDoc(E.documento))+'"'+(pode?'':' disabled')+' placeholder="Advogado autônomo: CPF · Sociedade: CNPJ"/></div></div>'+
    '<div class="duo"><div><label>OAB vigiada nas intimações</label><div style="display:flex;gap:6px"><input value="'+esc(E.oab_numero?E.oab_numero+'/'+(E.oab_uf||''):'— ainda não cadastrada')+'" disabled style="flex:1"/><button class="btn ghost sm" title="A OAB é cadastrada e trocada na página Intimações" onclick="irPara(\\'intimacoes\\')">'+(E.oab_numero?'Trocar':'Cadastrar')+'</button></div></div>'+
    '<div><label>Telefone de contato</label><input id="es_tel" inputmode="tel" value="'+esc(E.telefone_contato||'')+'"'+(pode?'':' disabled')+'/></div></div>'+
    '<label>E-mail de contato</label><input id="es_mail" value="'+esc(E.email_contato||'')+'"'+(pode?'':' disabled')+'/>'+
    '<label>Endereço</label><input id="es_end" value="'+esc(E.endereco||'')+'"'+(pode?'':' disabled')+' placeholder="Rua, número, bairro, cidade/UF, CEP"/>'+
    (EQ.esc&&EQ.esc.pendenteMigracao?'<div class="mini" style="margin-top:8px">Peça pra HENRIQUECER ativar os dados do escritório (migração).</div>':'')+
    (pode&&!(EQ.esc&&EQ.esc.pendenteMigracao)?'<div class="erroMsg" id="es_err"></div><button class="btn" style="margin-top:6px" id="es_bt" onclick="salvarEscritorio()">Salvar dados</button>':'')+
    '</div>';
  el.innerHTML=h;
}
function pontosAcesso(A){
  if(!A)return '—';
  return '<span class="eqdots">'+AREAS_INFO.map(function(a){var n=A[a[0]]||'nao';return '<i class="'+n+'" title="'+esc(a[1]+': '+NIVEL_INFO[n])+'"></i>'}).join('')+'</span>';
}
function fmtDoc(d){d=String(d||'');if(d.length===11)return d.replace(/(\\d{3})(\\d{3})(\\d{3})(\\d{2})/,'$1.$2.$3-$4');if(d.length===14)return d.replace(/(\\d{2})(\\d{3})(\\d{3})(\\d{4})(\\d{2})/,'$1.$2.$3/$4-$5');return d}
function salvarEscritorio(){
  var g=function(i){var e=document.getElementById(i);return e?e.value:''};
  var bt=document.getElementById('es_bt');bt.disabled=true;
  api('/api/crm/escritorio',{method:'PATCH',body:JSON.stringify({documento:g('es_doc'),telefone_contato:g('es_tel'),email_contato:g('es_mail'),endereco:g('es_end')})})
    .then(function(){toast('Dados do escritório salvos');bt.disabled=false})
    .catch(function(e){bt.disabled=false;var er=document.getElementById('es_err');if(er)er.textContent=e.message});
}
// ----- painel lateral (drawer) -----
function abrirDrawer(html){
  fecharDrawer();
  var d=document.createElement('div');d.id='drawerOv';d.className='drawerov';d.onclick=function(ev){if(ev.target===d)fecharDrawer()};
  d.innerHTML='<aside class="drawer" role="dialog">'+html+'</aside>';
  document.body.appendChild(d);
  setTimeout(function(){d.classList.add('on')},10);
}
function fecharDrawer(){var d=document.getElementById('drawerOv');if(d)d.remove()}
document.addEventListener('keydown',function(ev){if(ev.key==='Escape')fecharDrawer()});
function drawerMembro(k){
  var m=k==null?null:EQ.membros[k];
  var papel=m?(m.papel||'admin'):'advogado';
  var fin=m?(m.acesso_financeiro||'padrao'):'padrao';
  var h='<div class="drhead"><div><h3>'+(m?esc(m.nome||'Editar pessoa'):'Convidar pessoa')+'</h3><div class="mini">'+(m?esc(m.email):'A pessoa entra com o e-mail e a senha que você definir aqui')+'</div></div><button class="fechar" onclick="fecharDrawer()">×</button></div>'+
    '<div class="drbody">'+
    '<div class="duo"><div><label>Nome *</label><input id="mb_nome" maxlength="80"/></div><div><label>Telefone (WhatsApp)</label><input id="mb_tel" inputmode="tel"/></div></div>'+
    '<label>E-mail de acesso *</label><input id="mb_mail" type="email"'+(m?' disabled':'')+'/>'+
    '<label>'+(m?'Nova senha (deixe vazio pra manter)':'Senha inicial *')+'</label><input id="mb_senha" type="text" autocomplete="new-password" placeholder="mínimo 8 caracteres"/>'+
    '<label>Papel no escritório</label><select id="mb_papel" onchange="descPapel()"'+(m&&m.voce?' disabled':'')+'>'+Object.keys(PAPEL_INFO).map(function(p){return '<option value="'+p+'"'+(p===papel?' selected':'')+'>'+PAPEL_INFO[p][0]+'</option>'}).join('')+'</select>'+
    '<div class="mini" id="mb_pdesc" style="margin-top:5px"></div>'+
    '<label style="margin-top:14px">O que essa pessoa vê e edita</label><div id="mb_acc" class="eqacc"></div>'+
    '<div class="mini" style="margin-top:6px">Ao trocar o papel, o quadro volta pro padrão dele — depois ajuste o que quiser. O administrador sempre vê e edita tudo. Ninguém muda o próprio acesso.</div>'+
    '<div class="erroMsg" id="mb_err"></div></div>'+
    '<div class="drfoot"><button class="btn ghost" onclick="fecharDrawer()">Cancelar</button><button class="btn" id="mb_bt" onclick="salvarMembro('+(m?k:'null')+')">'+(m?'Salvar':'Criar acesso')+'</button></div>';
  abrirDrawer(h);
  if(m){document.getElementById('mb_nome').value=m.nome||'';document.getElementById('mb_tel').value=m.telefone||'';document.getElementById('mb_mail').value=m.email||''}
  MB_ACC=Object.assign({},(m&&m.acessos)||padraoPapel(papel));MB_TRAVA=!!(m&&m.voce)||papel==='admin';
  descPapel(true);
}
var MB_ACC={},MB_TRAVA=false;
function padraoPapel(p){var P=(EU.padroes&&EU.padroes[p])||null;if(P)return Object.assign({},P);var o={};AREAS_INFO.forEach(function(a){o[a[0]]=p==='admin'?'edita':'ve'});return o}
function descPapel(inicial){
  var p=(document.getElementById('mb_papel')||{}).value;var d=document.getElementById('mb_pdesc');if(d&&PAPEL_INFO[p])d.textContent=PAPEL_INFO[p][1];
  if(!inicial){MB_ACC=padraoPapel(p);MB_TRAVA=p==='admin'}
  desenhaAcc();
}
function desenhaAcc(){
  var el=document.getElementById('mb_acc');if(!el)return;
  el.innerHTML=AREAS_INFO.map(function(a){var n=MB_ACC[a[0]]||'nao';
    return '<div class="eqrow"><span>'+a[1]+'</span><span class="eqseg">'+['nao','ve','edita'].map(function(v){
      return '<button type="button" class="'+(n===v?'on '+v:'')+'"'+(MB_TRAVA?' disabled':'')+' onclick="MB_ACC[\\''+a[0]+'\\']=\\''+v+'\\';desenhaAcc()">'+NIVEL_INFO[v]+'</button>'}).join('')+'</span></div>'}).join('')+
    (MB_TRAVA?'<div class="mini" style="margin-top:6px">'+((document.getElementById('mb_papel')||{}).value==='admin'?'Administrador vê e edita tudo.':'Ninguém muda o próprio acesso.')+'</div>':'');
}
function salvarMembro(k){
  var m=k==null?null:EQ.membros[k];
  var g=function(i){var e=document.getElementById(i);return e?e.value:''};
  var er=document.getElementById('mb_err');var bt=document.getElementById('mb_bt');
  var body={nome:g('mb_nome').trim(),telefone:g('mb_tel')};
  if(!body.nome){er.textContent='Informe o nome.';return}
  if(!m||!m.voce){body.papel=g('mb_papel');body.permissoes=MB_ACC}
  var senha=g('mb_senha');
  if(!m){body.email=g('mb_mail').trim();if(!body.email){er.textContent='Informe o e-mail.';return}if(senha.length<8){er.textContent='A senha precisa ter pelo menos 8 caracteres.';return}body.senha=senha}
  else if(senha){if(senha.length<8){er.textContent='A senha precisa ter pelo menos 8 caracteres.';return}body.senha=senha}
  bt.disabled=true;
  api(m?'/api/crm/equipe/'+m.id:'/api/crm/equipe',{method:m?'PATCH':'POST',body:JSON.stringify(body)})
    .then(function(){fecharDrawer();renderEquipe();if(!m)modalAcessoCriado(body.nome,body.email,senha,body.telefone,false);else if(senha)modalAcessoCriado(body.nome,m.email,senha,body.telefone||m.telefone,true);else toast('Alterações salvas')})
    .catch(function(e){bt.disabled=false;er.textContent=e.message});
}
var ACMB={tel:''};
function modalAcessoCriado(nome,email,senha,tel,nova){
  ACMB.tel=String(tel||'');
  var pn=String(nome||'').trim().split(/\\s+/)[0]||'';
  var txt='Oi'+(pn?', '+pn:'')+'! '+(nova?'Troquei sua senha do nosso CRM.':'Criei seu acesso ao nosso CRM.')+'\\n\\nEntre por: '+location.origin+'/crm\\nE-mail: '+email+'\\nSenha: '+senha+'\\n\\nGuarde essa mensagem. Qualquer dúvida, me chama.';
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('chat')+' '+(nova?'Senha trocada':'Acesso criado')+'</h3>'+
   '<p class="mini">Mande o acesso pra pessoa pelo seu WhatsApp. A mensagem já vai pronta, e você pode editar antes.</p>'+
   '<label>Mensagem</label><textarea id="ac_tx" rows="8">'+esc(txt)+'</textarea>'+
   '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">'+
   '<button class="btn" style="flex:1 1 180px" onclick="waAcesso()">'+ic('chat',15)+' Mandar pelo WhatsApp</button>'+
   '<button class="btn ghost" style="flex:1 1 120px" onclick="copiarAcesso()">Copiar</button></div>');
}
function waAcesso(){
  var tx=((document.getElementById('ac_tx')||{}).value||'').trim();
  var n=ACMB.tel.replace(/\\D/g,'');
  if(n&&n.length<=11)n='55'+n;
  window.open('https://wa.me/'+n+'?text='+encodeURIComponent(tx),'_blank');
}
function copiarAcesso(){
  var el=document.getElementById('ac_tx');if(!el)return;
  var ok=function(){toast('Copiado. É só colar no WhatsApp')};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(el.value).then(ok,function(){el.select();document.execCommand('copy');ok()})}
  else{el.select();document.execCommand('copy');ok()}
}
function menuMembro(ev,k){
  ev.stopPropagation();fecharMenuMb();
  var m=EQ.membros[k];if(!m)return;
  var on=m.ativo!==false;
  var r=ev.currentTarget.getBoundingClientRect();
  var d=document.createElement('div');d.className='popmenu';d.id='popMb';
  d.innerHTML='<button onclick="fecharMenuMb();ativarMembro('+k+','+(on?'false':'true')+')">'+(on?'Desativar acesso':'Reativar acesso')+'</button>'+
    '<button class="perigo" onclick="fecharMenuMb();excluirMembro('+k+')">'+ic('x',14)+' Excluir</button>';
  d.style.top=(r.bottom+6+window.scrollY)+'px';d.style.left=Math.max(8,r.right-190)+'px';
  document.body.appendChild(d);
  setTimeout(function(){document.addEventListener('click',fecharMenuMb,{once:true})},0);
}
function fecharMenuMb(){var d=document.getElementById('popMb');if(d)d.remove()}
function ativarMembro(k,on){
  var m=EQ.membros[k];if(!m)return;
  if(!on&&!confirm('Desativar o acesso de '+(m.nome||m.email)+'?\\n\\nA pessoa sai do sistema na hora. Tudo o que ela fez continua guardado e você pode reativar depois.'))return;
  api('/api/crm/equipe/'+m.id,{method:'PATCH',body:JSON.stringify({ativo:on})})
    .then(function(){toast(on?'Acesso reativado':'Acesso desativado');renderEquipe()}).catch(function(e){toast(e.message,'erro')});
}
function excluirMembro(k){
  var m=EQ.membros[k];if(!m)return;
  if(!confirm('Excluir '+(m.nome||m.email)+' de vez?\\n\\nSe a pessoa já trabalhou no sistema, o certo é Desativar — o histórico fica.'))return;
  api('/api/crm/equipe/'+m.id,{method:'DELETE'})
    .then(function(){toast('Pessoa excluída da equipe');renderEquipe()}).catch(function(e){toast(e.message,'erro')});
}
function avisarMembro(k){
  var m=EQ.membros[k];if(!m)return;
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Aviso pra '+esc(m.nome||m.email)+'</h3>'+
    '<p class="mini">Chega no sininho do CRM e no celular dela (se as notificações estiverem ativas).</p>'+
    '<label>Título</label><input id="av_t" maxlength="80" placeholder="Ex.: Reunião às 15h"/>'+
    '<label>Mensagem</label><textarea id="av_m" rows="3" maxlength="500"></textarea><div class="erroMsg" id="av_e"></div>'+
    '<button class="btn" style="width:100%;margin-top:10px" id="av_b" onclick="enviarAvisoMb('+k+')">Enviar aviso</button>');
}
function enviarAvisoMb(k){
  var m=EQ.membros[k];var t=document.getElementById('av_t').value.trim();var msg=document.getElementById('av_m').value.trim();
  if(!msg){document.getElementById('av_e').textContent='Escreva a mensagem.';return}
  var b=document.getElementById('av_b');b.disabled=true;
  api('/api/crm/equipe/'+m.id+'/avisar',{method:'POST',body:JSON.stringify({titulo:t,mensagem:msg})})
    .then(function(){fecharModal();toast('Aviso enviado')}).catch(function(e){b.disabled=false;document.getElementById('av_e').textContent=e.message});
}
// =============== FINANCEIRO 2.0 (abas) ===============
var FIN={aba:'geral',rel:null,meses:'6',lanc:[],lancPend:false,cats:null,mes:hojeISOf().slice(0,7),status:'todos',busca:'',ordem:'mes',honLead:null};
var FIN_ABAS=[['geral','Visão geral'],['honorarios','Honorários'],['despesa','Despesas'],['receita','Outras receitas'],['resultado','Resultado (DRE)'],['fluxo','Fluxo de caixa (DFC)'],['inad','Inadimplência']];
var MESES_C=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
var FORMAS_FIN=[['','—'],['pix','Pix'],['boleto','Boleto'],['cartao','Cartão'],['dinheiro','Dinheiro'],['transferencia','Transferência'],['debito_automatico','Débito automático'],['outro','Outro']];
function mesRot(m){var p=String(m||'').split('-');return p.length>=2?MESES_C[(+p[1])-1]+'/'+p[0].slice(2):m}
function dataBR(d){var p=String(d||'').split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:(d||'—')}
function renderFinanceiro(){
  var el=document.getElementById('vw-financeiro');if(!el)return;
  var bts='';
  if(FIN.aba==='despesa')bts='<button class="btn sm" onclick="modalLanc(\\'despesa\\')">+ Nova despesa</button>';
  else if(FIN.aba==='receita')bts='<button class="btn sm" onclick="modalLanc(\\'receita\\')">+ Nova receita</button>';
  else if(FIN.aba==='honorarios')bts=(MENS&&MENS.disponivel&&podeFinEd()?'<button class="btn ghost sm" id="mensNova" onclick="modalMensalidade()">+ Cobrança mensal</button>':'')+'<button class="btn sm" onclick="modalParcela()">+ Nova parcela</button>';
  else if(FIN.aba==='asaas')bts='';
  else bts='<button class="btn ghost sm" onclick="FIN.aba=\\'despesa\\';renderFinanceiro();modalLanc(\\'despesa\\')">+ Despesa</button><button class="btn sm" onclick="FIN.aba=\\'honorarios\\';renderFinanceiro();modalParcela()">+ Parcela de honorários</button>';
  var h='<div class="row"><h2 class="finh2"><span>'+ic('bars',20)+'</span>Financeiro</h2><div style="display:flex;gap:8px;flex-wrap:wrap">'+bts+'</div></div>'+
    '<div class="ipabas finabas">'+FIN_ABAS.concat(MODS.asaas?[['asaas','Cobrança Asaas']]:[]).map(function(a){return '<button class="'+(FIN.aba===a[0]?'on':'')+'" onclick="FIN.aba=\\''+a[0]+'\\';renderFinanceiro()">'+a[1]+'</button>'}).join('')+'</div>'+
    '<div id="finConteudo">'+skl()+'</div>';
  el.innerHTML=h;
  if(FIN.aba==='asaas'){if(!MODS.asaas){FIN.aba='geral';renderFinanceiro();return}renderAsaas();return}
  if(FIN.aba==='honorarios'){renderHonorarios();return}
  if(FIN.aba==='despesa'||FIN.aba==='receita'){carregarLanc();return}
  carregarRelatorio();
}
// ----- relatório (visão geral, resultado, fluxo, inadimplência) -----
function carregarRelatorio(){
  api('/api/crm/fin/relatorio?meses='+encodeURIComponent(FIN.meses)).then(function(r){
    FIN.rel=r;
    if(FIN.aba==='geral')desenhaFinGeral();
    else if(FIN.aba==='resultado')desenhaResultado();
    else if(FIN.aba==='fluxo')desenhaFluxo();
    else if(FIN.aba==='inad')desenhaInad();
  }).catch(function(e){var c=document.getElementById('finConteudo');if(c)c.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function finAviso(){
  var r=FIN.rel;
  return r&&!r.temLancamentos?'<div class="card mini" style="margin-bottom:12px">Despesas e outras receitas chegam quando a HENRIQUECER ativar o Financeiro 2.0 — por enquanto os números mostram só os honorários.</div>':'';
}
// ----- financeiro: cartão de indicador com tendência real (só quando há série) -----
function spark(vals,cor){
  if(!vals||vals.length<3)return '';
  var mn=Math.min.apply(null,vals),mx=Math.max.apply(null,vals);if(!(mx-mn>0))return '';
  var n=vals.length,id='sk'+Math.random().toString(36).slice(2,7);
  var pts=vals.map(function(v,i){return [Math.round(1000*i/(n-1))/10,Math.round(10*(25-20*(v-mn)/(mx-mn)))/10]});
  var d='M'+pts[0][0]+','+pts[0][1];
  for(var i=1;i<n;i++){var a=pts[i-1],b=pts[i],cx=(a[0]+b[0])/2;d+=' C'+cx+','+a[1]+' '+cx+','+b[1]+' '+b[0]+','+b[1]}
  return '<svg class="fkspark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:'+cor+';stop-opacity:.26"/><stop offset="1" style="stop-color:'+cor+';stop-opacity:0"/></linearGradient></defs>'+
    '<path d="'+d+' L100,30 L0,30 Z" style="fill:url(#'+id+')"/><path d="'+d+'" style="fill:none;stroke:'+cor+';stroke-width:1.5;vector-effect:non-scaling-stroke;opacity:.9"/></svg>';
}
function fkpi(o){
  var sp=o.serie?spark(o.serie,o.cor||'var(--dourado)'):'';
  return '<div class="kpi fk'+(sp?' sp':'')+(o.click?' clik':'')+'"'+(o.cor?' style="--kc:'+o.cor+'"':'')+(o.click?' onclick="'+o.click+'"':'')+(sp?' title="A linha mostra a evolução nos meses do período"':'')+'>'+sp+
    (o.extra?'<div class="fkx">'+o.extra+'</div>':'')+'<div class="n din">'+o.v+'</div>'+
    '<div class="l">'+(o.ico?'<span class="fkico">'+ic(o.ico,12)+'</span>':(o.cor?'<i class="fdot" style="background:'+o.cor+'"></i>':''))+o.rot+'</div></div>';
}
function grafMeses(lista){
  var W=680,H=270,pl=50,pr=10,pb=28,pt=14,n=lista.length||1;
  var eixo=function(v){if(!v)return '0';var a=Math.abs(v)>=1e6?v/1e6:v/1e3;var t=(Math.round(a*10)/10).toString().replace('.',',');return t+(Math.abs(v)>=1e6?' mi':' mil')};
  // escala pelas barras e pelo resultado do mês (mesma grandeza): as barras ocupam o gráfico
  var max=1,min=0;lista.forEach(function(m){max=Math.max(max,m.entrou,m.saiu);min=Math.min(min,m.resultado||0)});
  var bruto=(max-min)/5,pot=Math.pow(10,Math.floor(Math.log(bruto)/Math.LN10)),fr=bruto/pot,passo=(fr<=1?1:fr<=2?2:fr<=2.5?2.5:fr<=5?5:10)*pot;
  var topo=passo*Math.ceil(max/passo),piso=min<0?-passo*Math.ceil(-min/passo):0;
  var Y=function(v){return H-pb-(H-pb-pt)*(v-piso)/(topo-piso)};
  var y0=Y(0),gw=(W-pl-pr)/n,bw=Math.max(8,Math.min(30,gw/3.2));
  var s='<svg viewBox="0 0 '+W+' '+H+'" class="fingraf" role="img" aria-label="Entrou e saiu por mês"><defs>'+
    '<linearGradient id="gIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--fin-in)"/><stop offset="1" style="stop-color:var(--fin-in);stop-opacity:.5"/></linearGradient>'+
    '<linearGradient id="gOut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--fin-out)"/><stop offset="1" style="stop-color:var(--fin-out);stop-opacity:.5"/></linearGradient></defs>';
  for(var v=piso;v<=topo+1e-9;v+=passo){var y=Y(v),zero=Math.abs(v)<1e-9;
    s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" style="stroke:'+(zero?'var(--linha2)':'var(--linha)')+'"/><text x="'+(pl-8)+'" y="'+(y+4)+'" text-anchor="end" style="fill:var(--muted);font-size:10.5px">'+(zero?'0':(Math.abs(v)>=1000?eixo(v):String(Math.round(v))))+'</text>'}
  lista.forEach(function(m,i){
    var x=pl+gw*i+gw/2,he=Math.max(y0-Y(m.entrou),m.entrou?2:0),hs=Math.max(y0-Y(m.saiu),m.saiu?2:0);
    s+='<rect x="'+(x-bw-1.5)+'" y="'+(y0-he)+'" width="'+bw+'" height="'+he+'" rx="3" style="fill:url(#gIn)"><title>'+mesRot(m.mes)+' · entrou '+brl(m.entrou)+'</title></rect>';
    s+='<rect x="'+(x+1.5)+'" y="'+(y0-hs)+'" width="'+bw+'" height="'+hs+'" rx="3" style="fill:url(#gOut)"><title>'+mesRot(m.mes)+' · saiu '+brl(m.saiu)+'</title></rect>';
    s+='<text x="'+x+'" y="'+(H-8)+'" text-anchor="middle" style="fill:var(--muted);font-size:11px">'+mesRot(m.mes)+'</text>';
  });
  // resultado do mês: a linha dourada (a cor do resultado em todo o módulo)
  var pts=lista.map(function(m,i){return (pl+gw*i+gw/2)+','+Y(m.resultado||0)}).join(' ');
  if(lista.length>1)s+='<polyline points="'+pts+'" style="fill:none;stroke:var(--dourado);stroke-width:2;stroke-linejoin:round;stroke-linecap:round"/>';
  lista.forEach(function(m,i){s+='<circle cx="'+(pl+gw*i+gw/2)+'" cy="'+Y(m.resultado||0)+'" r="4" style="fill:var(--dourado);stroke:var(--sup2);stroke-width:2"><title>'+mesRot(m.mes)+' · resultado '+brl(m.resultado||0)+' · acumulado '+brl(m.acumulado||0)+'</title></circle>'});
  return s+'</svg>';
}
// gráfico de área/linhas (estilo do relatório): séries com área, linha cheia ou tracejada
function kmil(v){var a=Math.abs(v);var s=a>=1e6?(a/1e6).toFixed(1).replace('.',',')+' mi':a>=1e3?(a/1e3).toFixed(1).replace('.',',')+' mil':String(Math.round(a));return (v<0?'−':'')+s}
function grafArea(rotulos,series,alt){
  var W=960,H=alt||250,pl=54,pr=22,pt=14,pb=28,n=rotulos.length;
  var mn=0,mx=1;series.forEach(function(se){se.vals.forEach(function(v){mx=Math.max(mx,v);mn=Math.min(mn,v)})});
  var esc2=function(v){return pt+(H-pt-pb)*(mx-v)/((mx-mn)||1)};
  var xs=function(i){return n<2?(pl+(W-pl-pr)/2):pl+(W-pl-pr)*i/(n-1)};
  var id='ga'+Math.random().toString(36).slice(2,7);
  var s='<svg viewBox="0 0 '+W+' '+H+'" class="fingraf" role="img"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--dourado);stop-opacity:.32"/><stop offset="1" style="stop-color:var(--dourado);stop-opacity:0"/></linearGradient></defs>';
  [mx,(mx+mn)/2,mn].forEach(function(v){var y=esc2(v);s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" style="stroke:var(--linha)"/><text x="'+(pl-6)+'" y="'+(y+4)+'" text-anchor="end" style="fill:var(--muted);font-size:10.5px">'+kmil(v)+'</text>'});
  if(mn<0){var y0=esc2(0);s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y0+'" y2="'+y0+'" style="stroke:var(--muted);stroke-dasharray:3 4"/>'}
  series.forEach(function(se){
    var pts=se.vals.map(function(v,i){return xs(i)+','+esc2(v)}).join(' ');
    if(se.area&&n>1)s+='<polygon points="'+xs(0)+','+esc2(Math.max(mn,0))+' '+pts+' '+xs(n-1)+','+esc2(Math.max(mn,0))+'" style="fill:url(#'+id+')"/>';
    if(n>1)s+='<polyline points="'+pts+'" style="fill:none;stroke:'+se.cor+';stroke-width:'+(se.area?2.2:1.7)+';stroke-linejoin:round;stroke-linecap:round'+(se.area?'':';stroke-dasharray:1 6')+'"/>';
    se.vals.forEach(function(v,i){s+=(se.area
      ?'<circle cx="'+xs(i)+'" cy="'+esc2(v)+'" r="3.5" style="fill:'+se.cor+';stroke:var(--sup2);stroke-width:2">'
      :'<circle cx="'+xs(i)+'" cy="'+esc2(v)+'" r="3" style="fill:'+se.cor+';stroke:transparent;stroke-width:9">')+'<title>'+rotulos[i]+' · '+se.nome+': '+brl(v)+'</title></circle>'});
  });
  rotulos.forEach(function(r,i){if(n>8&&i%2&&i!==n-1)return;s+='<text x="'+xs(i)+'" y="'+(H-8)+'" text-anchor="'+(i===0&&n>1?'start':i===n-1&&n>1?'end':'middle')+'" style="fill:var(--muted);font-size:11px">'+r+'</text>'});
  s+='</svg><div class="mini">'+series.map(function(se){return '<span class="dotleg" style="background:'+se.cor+';margin-left:8px"></span>'+se.nome}).join(' ')+' · passe o mouse nos pontos pra ver os valores</div>';
  return s;
}
function desenhaFinGeral(){
  var c=document.getElementById('finConteudo');var r=FIN.rel;if(!c||!r)return;
  var mesAt=r.mesAMes[r.mesAMes.length-1]||{entrou:0,saiu:0,resultado:0,aReceber:0,aPagar:0};
  var ant=r.mesAMes[r.mesAMes.length-2];
  var varia=function(a,b){if(!b)return '';var p=Math.round((a-b)/b*100);return '<span class="finvar '+(p>=0?'up':'dn')+'">'+(p>=0?'▲ ':'▼ ')+Math.abs(p)+'% vs mês anterior</span>'};
  var S=function(k){return r.mesAMes.map(function(m){return m[k]||0})};
  var h=finAviso()+'<div class="kpis kpisfin" style="margin-bottom:14px">'+
    fkpi({v:brl(mesAt.entrou),rot:'Entrou no mês',cor:'var(--fin-in)',serie:S('entrou'),extra:ant?varia(mesAt.entrou,ant.entrou):''})+
    fkpi({v:brl(mesAt.saiu),rot:'Saiu no mês',cor:'var(--fin-out)',serie:S('saiu')})+
    fkpi({v:brl(mesAt.resultado),rot:'Resultado do mês',cor:'var(--dourado)',serie:S('resultado')})+
    fkpi({v:brl(mesAt.aReceber),rot:'A receber no mês',ico:'clock'})+
    fkpi({v:brl(mesAt.aPagar),rot:'A pagar no mês',ico:'cal'})+
    fkpi({v:brl(r.inadimplencia.total),rot:'Em atraso',cor:'var(--fin-out)',serie:S('vencidoAberto'),extra:'<span class="finvar" style="color:var(--muted)">'+r.inadimplencia.clientes+' cliente(s)</span>',click:"FIN.aba=\\'inad\\';renderFinanceiro()"})+'</div>';
  h+='<div class="g2" style="display:grid;grid-template-columns:2fr 1fr;gap:14px">'+
    '<div class="card"><div class="row" style="margin-bottom:6px"><h3 class="cth">'+ic('bars',16)+'Entrou × saiu por mês</h3>'+selMesesFin()+'</div>'+grafMeses(r.mesAMes)+
    '<div class="mini"><span class="dotleg" style="background:var(--fin-in)"></span>Entrou <span class="dotleg" style="background:var(--fin-out);margin-left:10px"></span>Saiu <span class="dotleg" style="background:var(--dourado);margin-left:10px"></span>Resultado do mês <span style="opacity:.7">· passe o mouse pra ver os valores</span></div></div>'+
    '<div class="card"><h3 class="cth" style="margin-bottom:12px">'+ic('wallet',16)+'Para onde foi o dinheiro</h3>'+barrasCat(r.categoriasDespesa,'Nenhuma despesa paga no período.')+
      (r.categoriasDespesa&&r.categoriasDespesa.length?'<div class="fintot"><span>Total pago no período</span><b>'+brl(r.totais.saiu)+'</b></div>':'')+'</div></div>';
  c.innerHTML=h;
}
function selMesesFin(){
  return '<select style="max-width:150px" onchange="FIN.meses=this.value;carregarRelatorio()">'+[['3','3 meses'],['6','6 meses'],['12','12 meses'],['ano','Este ano']].map(function(o){return '<option value="'+o[0]+'"'+(FIN.meses===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select>';
}
function barrasCat(lista,vazio){
  if(!lista||!lista.length)return '<div class="mini">'+vazio+'</div>';
  var tot=0;lista.forEach(function(x){tot+=x.valor});
  return lista.slice(0,7).map(function(x){var p=tot?Math.round(x.valor/tot*100):0;
    return '<div class="fincat"><div><span>'+esc(x.categoria)+'</span><b>'+brl(x.valor)+'</b></div><i><u style="width:'+p+'%"></u></i></div>'}).join('');
}
function desenhaResultado(){
  var c=document.getElementById('finConteudo');var r=FIN.rel;if(!c||!r)return;
  var L=r.mesAMes.slice();
  if(FIN.ordem==='melhor')L.sort(function(a,b){return b.resultado-a.resultado});
  else if(FIN.ordem==='pior')L.sort(function(a,b){return a.resultado-b.resultado});
  else L.reverse();
  var T=r.totais;var mg=T.entrou>0?Math.round(T.resultado/T.entrou*1000)/10:null;
  var h=finAviso()+'<div class="kpis" style="margin-bottom:14px">'+
    '<div class="kpi fk" style="--kc:'+(T.resultado>=0?'var(--dourado)':'var(--fin-out)')+'"><div class="n din">'+brl(T.resultado)+'</div><div class="l"><i class="fdot" style="background:'+(T.resultado>=0?'var(--dourado)':'var(--fin-out)')+'"></i>Resultado do período'+(mg!=null?' · margem '+String(mg).replace('.',',')+'%':'')+'</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-in)"><div class="n din">'+brl(T.entrou)+'</div><div class="l"><i class="fdot" style="background:var(--fin-in)"></i>Receita recebida</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-out)"><div class="n din">'+brl(T.saiu)+'</div><div class="l"><i class="fdot" style="background:var(--fin-out)"></i>Despesa paga</div></div></div>'+
    '<div class="row"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;flex:1 1 auto">'+selMesesFin()+
    '<select style="max-width:190px" onchange="FIN.ordem=this.value;desenhaResultado()"><option value="mes"'+(FIN.ordem==='mes'?' selected':'')+'>Mais recente primeiro</option><option value="melhor"'+(FIN.ordem==='melhor'?' selected':'')+'>Melhor mês primeiro</option><option value="pior"'+(FIN.ordem==='pior'?' selected':'')+'>Pior mês primeiro</option></select></div>'+
    '<button class="btn ghost sm" onclick="exportarResultado()">Exportar planilha (CSV)</button></div>';
  h+='<div class="card" style="margin-bottom:14px"><h3 class="cth" style="margin-bottom:6px">'+ic('bars',16)+'Resultado acumulado</h3>'+
    grafArea(r.mesAMes.map(function(m){return mesRot(m.mes)}),[
      {nome:'Resultado acumulado',cor:'var(--dourado)',area:true,vals:r.mesAMes.map(function(m){return m.acumulado||0})},
      {nome:'Entrou',cor:'var(--fin-in)',tracejado:true,vals:r.mesAMes.map(function(m){return m.entrou})},
      {nome:'Saiu',cor:'var(--fin-out)',tracejado:true,vals:r.mesAMes.map(function(m){return m.saiu})}])+'</div>';
  h+='<div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>Mês</th><th>Entrou</th><th>Saiu</th><th>Resultado</th><th>Margem</th><th>Acumulado</th><th>A receber (aberto)</th><th>A pagar (aberto)</th></tr></thead><tbody>';
  L.forEach(function(m){
    h+='<tr style="cursor:default"><td><b>'+mesRot(m.mes)+'</b></td><td>'+brl(m.entrou)+'</td><td>'+brl(m.saiu)+'</td>'+
      '<td style="font-weight:700'+(m.resultado<0?';color:var(--fin-out)':'')+'">'+brl(m.resultado)+'</td>'+
      '<td>'+(m.margem==null?'<span class="mini">—</span>':String(m.margem).replace('.',',')+'%')+'</td><td style="font-weight:700">'+brl(m.acumulado)+'</td>'+
      '<td class="mini">'+brl(m.aReceber)+'</td><td class="mini">'+brl(m.aPagar)+'</td></tr>';
  });
  h+='<tr style="cursor:default;border-top:2px solid var(--linha2)"><td><b>Total</b></td><td style="font-weight:700">'+brl(r.totais.entrou)+'</td><td style="font-weight:700">'+brl(r.totais.saiu)+'</td><td style="font-weight:800'+(r.totais.resultado<0?';color:var(--fin-out)':';color:var(--dourado)')+'">'+brl(r.totais.resultado)+'</td><td>'+(mg!=null?String(mg).replace('.',',')+'%':'')+'</td><td></td><td></td><td></td></tr>';
  h+='</tbody></table></div>';
  h+='<div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px"><div class="card"><h3 style="margin:0 0 10px">Receitas por categoria</h3>'+barrasCat(r.categoriasReceita,'Nada recebido no período.')+'</div>'+
    '<div class="card"><h3 style="margin:0 0 10px">Despesas por categoria</h3>'+barrasCat(r.categoriasDespesa,'Nenhuma despesa paga no período.')+'</div></div>';
  h+='<p class="mini" style="margin-top:10px">Regime de caixa: "entrou" e "saiu" contam pela data do pagamento. Resultado = entrou − saiu.</p>';
  c.innerHTML=h;
}
function baixarCSV(nome,linhas){
  var csv='﻿'+linhas.map(function(l){return l.map(function(v){var s=String(v==null?'':v);return /[;"\\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(';')}).join('\\r\\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=nome;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500);
}
function numBR(v){return (Number(v)||0).toFixed(2).replace('.',',')}
function exportarResultado(){
  var r=FIN.rel;if(!r)return;
  var L=[['Mês','Entrou','Saiu','Resultado','Margem (%)','Acumulado','A receber (aberto)','A pagar (aberto)']];
  r.mesAMes.forEach(function(m){L.push([m.mes,numBR(m.entrou),numBR(m.saiu),numBR(m.resultado),m.margem==null?'':String(m.margem).replace('.',','),numBR(m.acumulado),numBR(m.aReceber),numBR(m.aPagar)])});
  L.push(['Total',numBR(r.totais.entrou),numBR(r.totais.saiu),numBR(r.totais.resultado),'','','','']);
  baixarCSV('resultado-mensal-'+r.hoje+'.csv',L);
}
function desenhaFluxo(){
  var c=document.getElementById('finConteudo');var r=FIN.rel;if(!c||!r)return;
  var f=r.fluxo;
  var h=finAviso()+'<div class="kpis" style="margin-bottom:14px">'+
    '<div class="kpi fk" style="--kc:var(--fin-out)"><div class="n din">'+brl(f.atrasadoReceber)+'</div><div class="l"><i class="fdot" style="background:var(--fin-out)"></i>Atrasado pra receber</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-out)"><div class="n din">'+brl(f.atrasadoPagar)+'</div><div class="l"><i class="fdot" style="background:var(--fin-out)"></i>Atrasado pra pagar</div></div>'+
    '<div class="kpi fk" style="--kc:'+((f.semanas.length&&f.semanas[f.semanas.length-1].saldo>=0)?'var(--dourado)':'var(--fin-out)')+'"><div class="n din">'+brl(f.semanas.length?f.semanas[f.semanas.length-1].saldo:0)+'</div><div class="l"><i class="fdot" style="background:'+((f.semanas.length&&f.semanas[f.semanas.length-1].saldo>=0)?'var(--dourado)':'var(--fin-out)')+'"></i>Saldo previsto em 3 meses</div></div></div>';
  if(f.semanas.length>1)h+='<div class="card" style="margin-bottom:14px"><h3 class="cth" style="margin-bottom:6px">'+ic('bars',16)+'Saldo previsto, semana a semana</h3>'+
    grafArea(f.semanas.map(function(s){return dataBR(s.de).slice(0,5)}),[
      {nome:'Saldo acumulado',cor:'var(--dourado)',area:true,vals:f.semanas.map(function(s){return s.saldo})},
      {nome:'Vai entrar',cor:'var(--fin-in)',tracejado:true,vals:f.semanas.map(function(s){return s.entra})},
      {nome:'Vai sair',cor:'var(--fin-out)',tracejado:true,vals:f.semanas.map(function(s){return s.sai})}],230)+'</div>';
  var max=1;f.semanas.forEach(function(s){max=Math.max(max,Math.abs(s.saldo))});
  h+='<div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>Semana</th><th>Vai entrar</th><th>Vai sair</th><th>Saldo acumulado</th><th style="width:30%"></th></tr></thead><tbody>';
  if(f.atrasadoReceber||f.atrasadoPagar)h+='<tr style="cursor:default;background:var(--sup1)"><td><b>Vencido em aberto</b></td><td>'+brl(f.atrasadoReceber)+'</td><td>'+brl(f.atrasadoPagar)+'</td><td colspan="2" class="mini">já venceu e ainda não foi pago — não entra no saldo abaixo</td></tr>';
  f.semanas.forEach(function(s){
    var p=Math.round(Math.abs(s.saldo)/max*100);
    h+='<tr style="cursor:default"><td>'+dataBR(s.de).slice(0,5)+' – '+dataBR(s.ate).slice(0,5)+'</td><td>'+brl(s.entra)+'</td><td>'+brl(s.sai)+'</td>'+
      '<td style="font-weight:700'+(s.saldo<0?';color:var(--fin-out)':'')+'">'+brl(s.saldo)+'</td><td><div class="finbarra"><i class="'+(s.saldo>=0?'pos':'neg')+'" style="width:'+p+'%"></i></div></td></tr>';
  });
  h+='</tbody></table></div><p class="mini" style="margin-top:10px">Projeção do que vence a partir de hoje (honorários, despesas e receitas em aberto). Não inclui o saldo que já está no banco nem os atrasados.</p>';
  c.innerHTML=h;
}
function desenhaInad(){
  var c=document.getElementById('finConteudo');var r=FIN.rel;if(!c||!r)return;
  var I=r.inadimplencia;
  var T=r.totais;
  var h='<div class="kpis" style="margin-bottom:14px">'+
    '<div class="kpi fk"><div class="n din">'+brl(T.faturado)+'</div><div class="l">Faturado no período</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-out)"><div class="n din">'+brl(I.total)+'</div><div class="l"><i class="fdot" style="background:var(--fin-out)"></i>Vencido em aberto · '+I.clientes+' cliente(s)</div></div>'+
    '<div class="kpi fk"><div class="n din">'+brl(I.totalAberto||0)+'</div><div class="l">Total em aberto (hoje)</div></div>'+
    '<div class="kpi fk"><div class="n">'+String(I.taxaMesAtual).replace('.',',')+'%</div><div class="l">Inadimplência do mês</div></div></div>';
  // quanto tempo está vencido + inadimplência por mês
  var maxI=1;(I.idade||[]).forEach(function(f){maxI=Math.max(maxI,f.valor)});
  var idadeH=(I.idade||[]).map(function(f,k){var p=Math.round(f.valor/maxI*100);
    return '<div class="fincat"><div><span>'+esc(f.faixa)+'</span><b><small class="mini" style="font-weight:500;margin-right:6px">'+f.qtd+' cobrança(s)</small>'+brl(f.valor)+'</b></div><i><u style="width:'+p+'%;background:'+(k===0?'var(--t4)':'var(--fin-out)')+';opacity:'+[1,.45,.62,.8,1][Math.min(k,4)]+'"></u></i></div>'}).join('');
  var porMesH=r.mesAMes.map(function(m){var p=Math.min(100,m.inadPct||0);
    return '<div class="fincat"><div><span>'+mesRot(m.mes)+' <small class="mini">'+brl(m.vencidoAberto)+' de '+brl(m.faturado)+'</small></span><b>'+String(m.inadPct||0).replace('.',',')+'%</b></div><i><u style="width:'+p+'%;background:'+(p>30?'var(--fin-out)':'var(--dourado)')+'"></u></i></div>'}).join('');
  h+='<div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">'+
    '<div class="card"><div class="row" style="margin-bottom:8px"><h3 class="cth">'+ic('clock',16)+'Quanto tempo está vencido</h3><span class="mini">foto de hoje</span></div>'+idadeH+'</div>'+
    '<div class="card"><div class="row" style="margin-bottom:8px"><h3 class="cth">'+ic('bars',16)+'Inadimplência por mês</h3><span style="display:flex;gap:6px;align-items:center">'+selMesesFin()+'<button class="btn ghost sm" onclick="exportarInad()">CSV</button></span></div>'+porMesH+'</div></div>';
  if(!I.lista.length){c.innerHTML=h+'<div class="card">'+vz('Ninguém em atraso','Todos os clientes estão em dia. Quando uma parcela vencer sem pagamento, ela aparece aqui.')+'</div>';return}
  h+='<h3 style="margin:4px 0 10px">Quem está devendo</h3><div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>Cliente</th><th>Em atraso</th><th>Cobranças</th><th>Atraso</th><th></th></tr></thead><tbody>';
  I.lista.forEach(function(d,k){
    var cor=d.diasAtraso>60?'var(--fin-out)':d.diasAtraso>15?'var(--dourado)':'var(--t4)';
    h+='<tr style="cursor:default"><td><b>'+esc(d.cliente)+'</b></td><td style="font-weight:700">'+brl(d.valor)+'</td><td>'+d.qtd+'</td><td><i class="fdot" style="background:'+cor+'"></i>'+d.diasAtraso+' dia(s)</td>'+
      '<td style="text-align:right;white-space:nowrap">'+(d.lead?'<button class="btn ghost sm" onclick="cobrarDevedor('+k+')">Cobrar</button> <button class="btn ghost sm" onclick="FIN.honLead=\\''+esc(d.lead)+'\\';FIN.aba=\\'honorarios\\';renderFinanceiro()">Ver parcelas</button>':'')+'</td></tr>';
  });
  c.innerHTML=h+'</tbody></table></div>';
}
function exportarInad(){
  var r=FIN.rel;if(!r)return;
  var L=[['Mês','Faturado','Vencido em aberto','Inadimplência (%)']];
  r.mesAMes.forEach(function(m){L.push([m.mes,numBR(m.faturado),numBR(m.vencidoAberto),String(m.inadPct||0).replace('.',',')])});
  L.push(['Total',numBR(r.totais.faturado),numBR(r.totais.vencidoAberto),'']);
  baixarCSV('inadimplencia-'+r.hoje+'.csv',L);
}
function cobrarDevedor(k){
  var d=FIN.rel&&FIN.rel.inadimplencia.lista[k];if(!d||!d.lead)return;
  var at=PARC.filter(function(p){return p.lead_id===d.lead&&stParc(p)==='atrasado'}).sort(function(a,b){return String(a.vencimento).localeCompare(String(b.vencimento))});
  if(!at.length){toast('Nenhuma parcela de honorário atrasada desse cliente — veja em Outras receitas.','erro');return}
  modalCobrar(at[0].id);
}
// ----- despesas e outras receitas -----
function carregarLanc(){
  var de=FIN.mes+'-01';var ult=new Date(+FIN.mes.slice(0,4),+FIN.mes.slice(5,7),0).getDate();var ate=FIN.mes+'-'+(ult<10?'0':'')+ult;
  var c=document.getElementById('finConteudo');if(c)c.innerHTML=skl();
  Promise.all([
    api('/api/crm/fin/lancamentos?tipo='+FIN.aba+'&de='+de+'&ate='+ate),
    FIN.cats?Promise.resolve(FIN.cats):api('/api/crm/fin/categorias').then(function(d){FIN.cats=d;return d}).catch(function(){return null})
  ]).then(function(rs){FIN.lanc=rs[0].lancamentos||[];FIN.lancPend=!!rs[0].pendenteMigracao;desenhaLanc()})
    .catch(function(e){if(c)c.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function stLanc(l){if(l.status==='pago')return 'pago';if(l.status==='cancelado')return 'cancelado';return String(l.vencimento)<hojeISOf()?'atrasado':'pendente'}
function mudarMesFin(n){var y=+FIN.mes.slice(0,4),m=+FIN.mes.slice(5,7)-1+n;var d=new Date(y,m,1);FIN.mes=d.getFullYear()+'-'+(d.getMonth()<9?'0':'')+(d.getMonth()+1);carregarLanc()}
function desenhaLanc(){
  var c=document.getElementById('finConteudo');if(!c)return;
  var tipo=FIN.aba;
  if(FIN.lancPend){c.innerHTML='<div class="card">'+vz('Quase lá','Despesas e outras receitas chegam assim que a HENRIQUECER ativar o Financeiro 2.0 no seu escritório.')+'</div>';return}
  var L=FIN.lanc.filter(function(l){
    var st=stLanc(l);
    if(FIN.status==='aberto'&&!(st==='pendente'||st==='atrasado'))return false;
    if(FIN.status==='pago'&&st!=='pago')return false;
    if(FIN.status==='atrasado'&&st!=='atrasado')return false;
    if(FIN.busca){var t=(l.descricao+' '+(l.contraparte||'')+' '+(l.categoria||'')+' '+((l.leads&&l.leads.nome)||'')).toLowerCase();if(t.indexOf(FIN.busca.toLowerCase())<0)return false}
    return true;
  });
  var tot=0,pago=0,aberto=0;
  FIN.lanc.forEach(function(l){var v=Number(l.valor)||0;var st=stLanc(l);if(st==='cancelado')return;tot+=v;if(st==='pago')pago+=v;else aberto+=v});
  var h='<div class="ipfiltros"><div class="finmes"><button class="btn ghost sm" onclick="mudarMesFin(-1)">‹</button><b>'+mesRot(FIN.mes)+'</b><button class="btn ghost sm" onclick="mudarMesFin(1)">›</button></div>'+
    '<select style="max-width:170px" onchange="FIN.status=this.value;desenhaLanc()">'+[['todos','Todas'],['aberto','Em aberto'],['atrasado','Atrasadas'],['pago','Pagas']].map(function(o){return '<option value="'+o[0]+'"'+(FIN.status===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select>'+
    '<input placeholder="Buscar descrição, '+(tipo==='despesa'?'fornecedor':'pagador')+' ou categoria" value="'+esc(FIN.busca)+'" oninput="FIN.busca=this.value;clearTimeout(window.__fb);window.__fb=setTimeout(function(){desenhaLanc();var i=document.querySelector(\\'.ipfiltros>input\\');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},300)"/></div>';
  h=h.replace('</div><select','<button class="btn ghost sm" onclick="gerenciarCategorias(\\''+tipo+'\\')" title="Criar ou apagar categorias próprias">Categorias</button></div><select');
  h+='<div class="kpis" style="margin-bottom:12px"><div class="kpi fk"><div class="n din">'+brl(tot)+'</div><div class="l">Total do mês</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-in)"><div class="n din">'+brl(pago)+'</div><div class="l"><i class="fdot" style="background:var(--fin-in)"></i>'+(tipo==='despesa'?'Pago':'Recebido')+'</div></div>'+
    '<div class="kpi fk" style="--kc:#e8a33d"><div class="n din">'+brl(aberto)+'</div><div class="l"><i class="fdot" style="background:#e8a33d"></i>Em aberto</div></div></div>';
  if(!L.length){c.innerHTML=h+'<div class="card">'+vz(tipo==='despesa'?'Nenhuma despesa neste mês':'Nenhuma receita avulsa neste mês',tipo==='despesa'?'Lance aluguel, salários, impostos, custas… Conta fixa? Marque "todo mês" e ela se lança sozinha.':'Êxito, consultoria avulsa, reembolso de custas — o que não for parcela de honorário.')+'</div>';return}
  h+='<div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>Vencimento</th><th>Descrição</th><th>'+(tipo==='despesa'?'Fornecedor':'Pagador')+'</th><th>Categoria</th><th>Valor</th><th>Status</th><th></th></tr></thead><tbody>';
  L.forEach(function(l){
    var st=stLanc(l);var quem=(l.leads&&l.leads.nome)||l.contraparte||'';
    var serie=l.recorrente?' <span class="chip ipc" title="Lança sozinho todo mês">↻ todo mês</span>':(l.parcelas_total?' <span class="chip ipc">'+l.parcela_n+'/'+l.parcelas_total+'</span>':'');
    h+='<tr style="cursor:default"><td>'+dataBR(l.vencimento)+'</td><td><b>'+esc(l.descricao)+'</b>'+serie+(l.observacao?'<div class="mini">'+esc(String(l.observacao).slice(0,80))+'</div>':'')+'</td><td>'+esc(quem||'—')+'</td>'+
      '<td>'+(l.categoria?'<span class="chip ipc">'+esc(l.categoria)+'</span>':'<span class="mini">—</span>')+'</td><td style="font-weight:800">'+brl(l.valor)+'</td>'+
      '<td><span class="stp '+(st==='cancelado'?'':st)+'">'+(st==='pago'?(tipo==='despesa'?'Pago':'Recebido')+(l.pago_em?' '+dataBR(l.pago_em).slice(0,5):''):st==='atrasado'?'Atrasado':st==='cancelado'?'Cancelado':'Em aberto')+'</span></td>'+
      '<td style="white-space:nowrap;text-align:right">'+
      (st==='pago'?'<button class="btn ghost sm" onclick="statusLanc(\\''+l.id+'\\',\\'pendente\\')">'+ic('undo',13)+' Reabrir</button>':'<button class="btn ghost sm" onclick="statusLanc(\\''+l.id+'\\',\\'pago\\')">'+ic('check',13)+' '+(tipo==='despesa'?'Paguei':'Recebi')+'</button>')+
      ' <button class="btn ghost sm" title="Editar" onclick="modalLanc(\\''+tipo+'\\',\\''+l.id+'\\')">Editar</button>'+
      ' <button class="bico fx" title="Excluir" onclick="excluirLanc(\\''+l.id+'\\')">'+ic('x',14)+'</button></td></tr>';
  });
  c.innerHTML=h+'</tbody></table></div>';
}
function statusLanc(id,st){
  api('/api/crm/fin/lancamentos/'+id,{method:'PATCH',body:JSON.stringify({status:st})})
    .then(function(){toast(st==='pago'?'Baixa registrada':'Lançamento reaberto');FIN.rel=null;carregarLanc()})
    .catch(function(e){toast(e.message,'erro')});
}
function excluirLanc(id){
  var l=FIN.lanc.find(function(x){return x.id===id});if(!l)return;
  if(!l.serie_id){if(!confirm('Excluir "'+l.descricao+'"?'))return;apagarLanc(id,'um');return}
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Excluir lançamento</h3>'+
    '<p class="mini">"'+esc(l.descricao)+'" '+(l.recorrente?'se repete todo mês':'faz parte de um parcelamento')+'. O que você quer apagar?</p>'+
    '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="fecharModal();apagarLanc(\\''+id+'\\',\\'um\\')">Só este mês</button>'+
    '<button class="btn danger" style="width:100%;margin-top:8px" onclick="fecharModal();apagarLanc(\\''+id+'\\',\\'futuras\\')">Este e os próximos em aberto'+(l.recorrente?' (encerra a repetição)':'')+'</button>'+
    '<div class="mini" style="margin-top:8px">Os meses já pagos ficam no histórico.</div>');
}
function apagarLanc(id,escopo){
  api('/api/crm/fin/lancamentos/'+id+'?escopo='+escopo,{method:'DELETE'})
    .then(function(r){toast((r.apagados||0)+' lançamento(s) excluído(s)');carregarLanc()})
    .catch(function(e){toast(e.message,'erro')});
}
function optsCat(tipo,sel){
  var C=FIN.cats||{padrao:{despesa:[],receita:[]},proprias:[]};
  var nomes=(C.padrao[tipo]||[]).slice();
  (C.proprias||[]).forEach(function(p){if(p.tipo===tipo&&nomes.indexOf(p.nome)<0)nomes.push(p.nome)});
  if(sel&&nomes.indexOf(sel)<0)nomes.push(sel);
  return '<option value="">— escolha —</option>'+nomes.map(function(n){return '<option'+(n===sel?' selected':'')+'>'+esc(n)+'</option>'}).join('')+'<option value="__nova">+ Nova categoria…</option>';
}
function modalLanc(tipo,id){
  var l=id?FIN.lanc.find(function(x){return x.id===id}):null;
  var ed=!!l;
  if(!FIN.cats){api('/api/crm/fin/categorias').then(function(d){FIN.cats=d;modalLanc(tipo,id)}).catch(function(){FIN.cats={padrao:{despesa:[],receita:[]},proprias:[]};modalLanc(tipo,id)});return}
  var desp=tipo==='despesa';
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+(ed?'Editar ':'Nova ')+(desp?'despesa':'receita')+'</h3>'+
    '<label>Descrição *</label><input id="fl_desc" maxlength="160" placeholder="'+(desp?'Ex.: Aluguel da sala':'Ex.: Êxito — ação do João')+'"/>'+
    '<div class="duo"><div><label>Valor (R$) *</label><input id="fl_val" inputmode="decimal" placeholder="0,00"/></div><div><label>Vencimento *</label><input id="fl_venc" type="date"/></div></div>'+
    '<div class="duo"><div><label>Categoria</label><select id="fl_cat" onchange="if(this.value===\\'__nova\\')novaCatFin(\\''+tipo+'\\')">'+optsCat(tipo,l&&l.categoria)+'</select></div>'+
    '<div><label>Forma de pagamento</label><select id="fl_forma">'+FORMAS_FIN.map(function(f){return '<option value="'+f[0]+'"'+(l&&l.forma===f[0]?' selected':'')+'>'+f[1]+'</option>'}).join('')+'</select></div></div>'+
    (desp?'<label>Fornecedor</label><input id="fl_quem" maxlength="120" list="fl_forn" autocomplete="off" placeholder="Ex.: Imobiliária Central"/><datalist id="fl_forn">'+((FIN.cats&&FIN.cats.fornecedores)||[]).map(function(f){return '<option value="'+esc(f)+'">'}).join('')+'</datalist>':
      '<div class="duo"><div><label>Cliente (opcional)</label><select id="fl_lead"><option value="">—</option>'+LEADS.map(function(x){return '<option value="'+x.id+'"'+(l&&l.lead_id===x.id?' selected':'')+'>'+esc(x.nome||'(sem nome)')+'</option>'}).join('')+'</select></div><div><label>Ou quem pagou</label><input id="fl_quem" maxlength="120"/></div></div>');
  if(!ed){
    h+='<label>Repetição</label><select id="fl_rep" onchange="document.getElementById(\\'fl_nbox\\').classList.toggle(\\'hidden\\',this.value!==\\'parc\\')"><option value="uma">Só uma vez</option><option value="parc">Parcelado</option><option value="mes">Todo mês (conta fixa)</option></select>'+
      '<div id="fl_nbox" class="hidden"><label>Número de parcelas</label><input id="fl_n" type="number" min="2" max="60" value="2"/></div>'+
      '<label class="pushl" style="margin-top:10px"><input type="checkbox" id="fl_pago" style="width:auto"/> <span><b>'+(desp?'Já paguei':'Já recebi')+'</b><small>registra a baixa com a data de hoje</small></span></label>';
  }
  h+='<label>Observação</label><textarea id="fl_obs" rows="2" maxlength="1000"></textarea>'+
    '<div class="erroMsg" id="fl_err"></div><button class="btn" style="width:100%;margin-top:12px" id="fl_bt" onclick="salvarLanc(\\''+tipo+'\\''+(ed?',\\''+l.id+'\\'':'')+')">Salvar</button>';
  abrirModal(h);
  var set=function(i,v){var e=document.getElementById(i);if(e&&v!=null)e.value=v};
  if(l){set('fl_desc',l.descricao);set('fl_val',String(l.valor).replace('.',','));set('fl_venc',l.vencimento);set('fl_quem',l.lead_id?'':(l.contraparte||''));set('fl_obs',l.observacao||'')}
  else set('fl_venc',hojeISOf());
  modalBase();
}
function gerenciarCategorias(tipo){
  var go=function(){
    var C=FIN.cats||{padrao:{despesa:[],receita:[]},proprias:[]};
    var pr=(C.proprias||[]).filter(function(c){return c.tipo===tipo});
    abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Categorias de '+(tipo==='despesa'?'despesa':'receita')+'</h3>'+
      '<div class="mini" style="margin:4px 0 8px">Padrão (sempre disponíveis): '+esc((C.padrao[tipo]||[]).join(', '))+'</div>'+
      (pr.length?pr.map(function(c){return '<div class="rpitem"><span>'+esc(c.nome)+'</span><button class="bico" title="Apagar categoria" onclick="apagarCategoria(\\''+c.id+'\\',\\''+tipo+'\\')">'+ic('x',13)+'</button></div>'}).join(''):'<div class="mini">Nenhuma categoria própria ainda.</div>')+
      '<div class="mini" style="margin-top:8px">Apagar não mexe nos lançamentos antigos — eles continuam com o nome da categoria.</div>'+
      '<button class="btn ghost" style="width:100%;margin-top:10px" onclick="fecharModal();modalLanc(\\''+tipo+'\\')">+ Nova '+(tipo==='despesa'?'despesa':'receita')+' (e criar categoria por lá)</button>');
  };
  if(FIN.cats)go();else api('/api/crm/fin/categorias').then(function(d){FIN.cats=d;go()}).catch(function(e){toast(e.message,'erro')});
}
function apagarCategoria(cid,tipo){
  if(!confirm('Apagar esta categoria?'))return;
  api('/api/crm/fin/categorias/'+encodeURIComponent(cid),{method:'DELETE'})
    .then(function(){FIN.cats.proprias=FIN.cats.proprias.filter(function(c){return c.id!==cid});toast('Categoria apagada');gerenciarCategorias(tipo)})
    .catch(function(e){toast(e.message,'erro')});
}
function novaCatFin(tipo){
  var nome=prompt('Nome da nova categoria:');var sel=document.getElementById('fl_cat');
  if(!nome||!nome.trim()){if(sel)sel.value='';return}
  api('/api/crm/fin/categorias',{method:'POST',body:JSON.stringify({tipo:tipo,nome:nome.trim()})})
    .then(function(r){FIN.cats.proprias.push(r.categoria);if(sel){sel.innerHTML=optsCat(tipo,r.categoria.nome)}})
    .catch(function(e){toast(e.message,'erro');if(sel)sel.value=''});
}
function salvarLanc(tipo,id){
  var g=function(i){var e=document.getElementById(i);return e?e.value:''};
  var val=parseFloat(String(g('fl_val')).replace(/\\./g,'').replace(',','.'));
  var body={tipo:tipo,descricao:g('fl_desc').trim(),valor:val,vencimento:g('fl_venc'),categoria:g('fl_cat')==='__nova'?'':g('fl_cat'),forma:g('fl_forma'),contraparte:g('fl_quem').trim(),observacao:g('fl_obs').trim()};
  if(tipo==='receita')body.lead_id=g('fl_lead')||null;
  var er=document.getElementById('fl_err');
  if(!body.descricao){er.textContent='Descreva o lançamento.';return}
  if(!(val>0)){er.textContent='Informe o valor.';return}
  if(!body.vencimento){er.textContent='Informe o vencimento.';return}
  if(!id){var rep=g('fl_rep');if(rep==='mes')body.recorrente=true;if(rep==='parc')body.parcelas=parseInt(g('fl_n'),10)||2;body.pago=!!(document.getElementById('fl_pago')||{}).checked}
  var bt=document.getElementById('fl_bt');bt.disabled=true;bt.textContent='Salvando…';
  api(id?'/api/crm/fin/lancamentos/'+id:'/api/crm/fin/lancamentos',{method:id?'PATCH':'POST',body:JSON.stringify(body)})
    .then(function(){fecharModal();toast(id?'Lançamento atualizado':(body.recorrente?'Conta fixa criada — os próximos 12 meses já estão lançados':'Lançamento salvo'));FIN.mes=body.vencimento.slice(0,7);carregarLanc()})
    .catch(function(e){bt.disabled=false;bt.textContent='Salvar';er.textContent=e.message});
}
// =============== COBRANÇA MENSAL (mensalidade / taxa de manutenção do processo) ===============
// MENS=null: ainda não perguntou ao servidor. disponivel=false: o escritório ainda não tem o recurso (nada aparece).
var MENS=null;
function carregarMensalidades(){
  if(MENS&&MENS.carregando)return;
  // enquanto a lista nova não chega, a que está na tela continua (sem piscar)
  var ant=MENS||{disponivel:false,lista:[],antecedencia:10};
  MENS={carregando:true,recarregar:false,disponivel:ant.disponivel,lista:ant.lista,antecedencia:ant.antecedencia};
  api('/api/crm/fin/mensalidades').then(function(d){MENS={disponivel:!!d.disponivel,lista:d.mensalidades||[],antecedencia:d.antecedencia||10};if(FIN.aba==='honorarios')renderFinanceiro()})
    .catch(function(){MENS={disponivel:ant.disponivel,lista:ant.lista,antecedencia:ant.antecedencia,recarregar:true}});
}
function mensHtml(){
  if(!MENS||!MENS.disponivel)return '';
  var ed=podeFinEd(),at=MENS.lista.filter(function(m){return m.ativo}),enc=MENS.lista.length-at.length;
  var h='<div class="card menscard" id="mensBox"><h3 class="cth">'+ic('rfs',16)+'Cobranças mensais <small class="mini" style="font-weight:500">'+(at.length?at.length+(at.length===1?' ativa':' ativas'):'nenhuma ativa')+'</small></h3>';
  if(!at.length)h+='<p class="mini" style="margin:2px 0 0">Para o que se repete todo mês, como a taxa de manutenção do processo: você cadastra uma vez e a parcela de cada mês aparece aqui sozinha, '+MENS.antecedencia+' dias antes do vencimento'+(asaasPronto()?', já com a cobrança no Asaas se você quiser':'')+'.</p>';
  at.forEach(function(m){
    var nome=(m.leads&&m.leads.nome)||'(cliente)';
    h+='<div class="msrow"><div style="flex:1;min-width:0"><b>'+esc(nome)+'</b> <span class="mini">· '+esc(m.descricao)+'</span>'+
      '<div class="mini">Todo dia '+Number(m.dia)+' · próxima: '+fhData(String(m.proximo).slice(0,10))+' · '+(m.fim?'até '+fhData(String(m.fim).slice(0,10)):'sem data pra terminar')+(m.cobrar_asaas?' · cobrança pelo Asaas':'')+'</div>'+
      (m.ultimo_aviso?'<div class="mini msaviso">'+ic('alerta',12)+' A cobrança do último mês não saiu sozinha: '+esc(m.ultimo_aviso)+'. A parcela está na lista abaixo — gere a cobrança por lá.</div>':'')+
      '</div><div class="msval din">'+brl(m.valor)+'<small>/mês</small></div>'+
      (ed?'<div class="msbts"><button class="btn ghost sm" onclick="modalMensalidade(\\''+m.id+'\\')">Editar</button><button class="btn ghost sm" onclick="encerrarMensalidade(\\''+m.id+'\\')">Encerrar</button></div>':'')+'</div>';
  });
  MENS.lista.filter(function(m){return !m.ativo&&m.cobrar_asaas&&m.ultimo_aviso}).forEach(function(m){
    h+='<div class="msrow"><div style="flex:1;min-width:0"><b>'+esc((m.leads&&m.leads.nome)||'(cliente)')+'</b> <span class="mini">· '+esc(m.descricao)+' · encerrada</span>'+
      '<div class="mini msaviso">'+ic('alerta',12)+' A última cobrança não saiu sozinha: '+esc(m.ultimo_aviso)+'. A parcela está na lista abaixo — gere a cobrança por lá.</div></div><div class="msval din">'+brl(m.valor)+'</div></div>';
  });
  if(enc)h+='<p class="mini" style="margin:8px 0 0">'+enc+(enc===1?' cobrança mensal encerrada':' cobranças mensais encerradas')+' (as parcelas que já saíram continuam na lista).</p>';
  return h+'</div>';
}
function modalMensalidade(id){
  var m=id?MENS.lista.find(function(x){return x.id===id}):null;
  if(id&&!m)return;
  var asOk=asaasPronto()&&ASA.podeEditar;
  var ops='<option value="">— escolha o cliente —</option>';
  LEADS.slice().sort(function(a,b){return String(a.nome||'').localeCompare(String(b.nome||''))}).forEach(function(l){
    if(l.nome)ops+='<option value="'+l.id+'">'+esc(l.nome)+(l.etapa==='fechado'?' · cliente':'')+'</option>';
  });
  var comAs=m?!!m.cobrar_asaas:false;
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+(m?'Editar cobrança mensal':'Nova cobrança mensal')+'</h3>'+
   '<p class="mini">Um valor que se repete todo mês para o mesmo cliente (ex.: taxa de manutenção do processo).</p>'+
   (m?'<label>Cliente</label><div class="pqro">'+esc((m.leads&&m.leads.nome)||'(cliente)')+'</div>':'<label>Cliente</label><select id="ms_lead">'+ops+'</select>')+
   '<label>Descrição</label><input id="ms_desc" maxlength="120" value="'+esc(m?m.descricao:'Taxa de manutenção do processo')+'"/>'+
   '<div class="duo"><div><label>Valor por mês (R$)</label><input id="ms_valor" type="number" min="0" step="0.01" placeholder="Ex.: 150" value="'+(m?Number(m.valor).toFixed(2):'')+'" oninput="msMudou()"/></div>'+
   (m?'<div><label>Próximo vencimento</label><div class="pqro">'+fhData(String(m.proximo).slice(0,10))+'</div></div>':'<div><label>1º vencimento</label><input id="ms_venc" type="date" onchange="msMudou()"/></div>')+'</div>'+
   '<label>Até quando</label><select id="ms_ate" onchange="msMudou()"><option value="sempre"'+(m&&m.fim?'':' selected')+'>Sem data pra terminar (até eu encerrar)</option><option value="data"'+(m&&m.fim?' selected':'')+'>Até uma data</option></select>'+
   '<div id="ms_fimL" class="'+(m&&m.fim?'':'hidden')+'"><label>Último vencimento</label><input id="ms_fim" type="date" value="'+(m&&m.fim?String(m.fim).slice(0,10):'')+'" onchange="msMudou()"/></div>'+
   (asOk?'<label class="asck" style="margin-top:12px"><input type="checkbox" id="ms_asaas"'+(comAs?' checked':'')+' onchange="msMudou()"/> Gerar a cobrança no Asaas todo mês, sozinho</label>'+
     '<div id="ms_formaL" class="'+(comAs?'':'hidden')+'">'+asFormaHtml('ms',m&&m.forma)+'</div>'+
     '<div id="ms_cpfL" class="hidden"><label>CPF ou CNPJ do cliente</label><input id="ms_cpf" inputmode="numeric" placeholder="Só números" maxlength="18"/></div>':
     (m&&m.cobrar_asaas?'<p class="mini" style="margin-top:10px">Esta cobrança mensal sai pelo Asaas. Só quem cuida do Asaas no escritório muda isso.</p>':''))+
   '<div class="pop fhres hidden" id="ms_res"></div>'+
   '<div class="erroMsg" id="ms_erro"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" id="ms_bt" onclick="salvarMensalidade(\\''+(m?m.id:'')+'\\')">'+(m?'Salvar alterações':'Criar cobrança mensal')+'</button>');
  if(asOk)asFormaMudou('ms');
  msMudou();modalBase();
}
function msMudou(){
  var g=function(i){return document.getElementById(i)};
  var ate=g('ms_ate'),fl=g('ms_fimL');if(!ate)return;
  var e0=g('ms_erro');if(e0)e0.textContent='';
  if(fl)fl.classList.toggle('hidden',ate.value!=='data');
  var ck=g('ms_asaas'),fm=g('ms_formaL');if(fm)fm.classList.toggle('hidden',!(ck&&ck.checked));
  var v=numF('ms_valor'),venc=(g('ms_venc')||{}).value||'',fim=ate.value==='data'?((g('ms_fim')||{}).value||''):'',res=g('ms_res');
  var t='';
  if(v>0&&(!g('ms_venc')||/^\\d{4}-\\d{2}-\\d{2}$/.test(venc))){
    t='<b>'+brl(v)+' por mês</b>'+(venc?', todo dia '+Number(venc.slice(8,10))+', a partir de '+fhData(venc):'')+(fim&&/^\\d{4}-\\d{2}-\\d{2}$/.test(fim)?', até '+fhData(fim):(ate.value==='data'?'':', sem data pra terminar'))+'.'+
      '<div class="mini" style="margin-top:4px">A parcela de cada mês aparece em Honorários '+((MENS&&MENS.antecedencia)||10)+' dias antes do vencimento'+(ck&&ck.checked?', e a cobrança é gerada no Asaas na mesma hora':'')+'. Mudança de valor vale para as próximas parcelas; as que já saíram não mudam.</div>';
  }
  if(res){res.innerHTML=t;res.classList.toggle('hidden',!t)}
}
function salvarMensalidade(id){
  var g=function(i){return document.getElementById(i)};
  var er=g('ms_erro'),bt=g('ms_bt');er.textContent='';
  var v=numF('ms_valor'),desc=(g('ms_desc').value||'').trim(),ate=g('ms_ate').value,fim=ate==='data'?(g('ms_fim').value||''):'';
  if(!(v>0)){er.textContent='Informe o valor por mês.';return}
  if(!desc){er.textContent='Informe a descrição.';return}
  if(ate==='data'&&!/^(20\\d{2}|2100)-\\d{2}-\\d{2}$/.test(fim)){er.textContent='Informe o último vencimento (o ano com 4 números).';return}
  var ck=g('ms_asaas');var body={descricao:desc,valor:v,fim:fim||null};
  if(ck){body.cobrar_asaas=!!ck.checked;if(ck.checked){body.forma=asFormaVal('ms');if(!body.forma){er.textContent='Ligue pelo menos uma forma de pagamento.';return}}}
  if(!id){
    body.lead_id=g('ms_lead').value;body.primeiro_vencimento=g('ms_venc').value;
    if(!body.lead_id){er.textContent='Escolha o cliente.';return}
    if(!/^(20\\d{2}|2100)-\\d{2}-\\d{2}$/.test(body.primeiro_vencimento)){er.textContent='Informe o 1º vencimento (o ano com 4 números).';return}
    if(body.primeiro_vencimento<hojeISOf()){er.textContent='O 1º vencimento não pode estar no passado.';return}
    if(fim&&fim<body.primeiro_vencimento){er.textContent='O último vencimento vem antes do primeiro.';return}
    var cpf=g('ms_cpf');if(cpf&&cpf.value.trim())body.cpf=cpf.value.trim();
  }
  if(bt.disabled)return;bt.disabled=true;var rot=bt.textContent;bt.textContent='Salvando…';
  api(id?'/api/crm/fin/mensalidades/'+id:'/api/crm/fin/mensalidades',{method:id?'PATCH':'POST',body:JSON.stringify(body)})
    .then(function(d){fecharModal();
      toast(id?(d&&d.mensalidade&&d.mensalidade.ativo===false?'Cobrança mensal encerrada: a data final já passou da próxima parcela':'Cobrança mensal atualizada'):(d&&d.lancada?'Cobrança mensal criada — a primeira parcela já está em Honorários':'Cobrança mensal criada'));
      carregarFinanceiro()})
    .catch(function(e){bt.disabled=false;bt.textContent=rot;er.textContent=e.message;
      if(e.dados&&e.dados.precisaCpf){var l=g('ms_cpfL');if(l){l.classList.remove('hidden');var c=g('ms_cpf');if(c)c.focus()}}});
}
function encerrarMensalidade(id){
  var m=MENS&&MENS.lista.find(function(x){return x.id===id});if(!m)return;
  if(!confirm('Encerrar a cobrança mensal de '+((m.leads&&m.leads.nome)||'este cliente')+'?\\n\\nNenhuma parcela nova será lançada. As que já saíram continuam em Honorários.'))return;
  api('/api/crm/fin/mensalidades/'+id+'/encerrar',{method:'POST'}).then(function(){toast('Cobrança mensal encerrada');carregarFinanceiro()}).catch(function(e){toast(e.message,'erro')});
}
function renderHonorarios(){
  var el=document.getElementById('finConteudo');if(!el)return;
  if(MODS.asaas&&ASA===null){ASA={};carregarAsaas().then(function(){if(FIN.aba==='honorarios')renderHonorarios()})}
  if(MENS===null||MENS.recarregar)carregarMensalidades();
  var asOk=asaasPronto()&&ASA.podeEditar;
  var mes=hojeISOf().slice(0,7);
  var recMes=0,atr=0,pagoMes=0,pend=0;
  PARC.forEach(function(p){
    var st=stParc(p);var v=Number(p.valor)||0;
    if(st==='pago'){if(String(p.pago_em||'').slice(0,7)===mes)pagoMes+=v}
    else{pend+=v;
      if(st==='atrasado')atr+=v;
      if(String(p.vencimento).slice(0,7)===mes)recMes+=v}
  });
  var h='';
  h+='<p class="mini" style="margin:0 0 14px">Parcelas dos honorários com vencimento. Atrasadas geram aviso no celular todo dia de manhã (ative no seu perfil).</p>';
  h+='<div class="kpis" style="margin-bottom:14px">'+
    '<div class="kpi fk"><div class="n din">'+brl(recMes)+'</div><div class="l">A receber no mês</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-out)"><div class="n din">'+brl(atr)+'</div><div class="l"><i class="fdot" style="background:var(--fin-out)"></i>Atrasado</div></div>'+
    '<div class="kpi fk" style="--kc:var(--fin-in)"><div class="n din">'+brl(pagoMes)+'</div><div class="l"><i class="fdot" style="background:var(--fin-in)"></i>Recebido no mês</div></div>'+
    '<div class="kpi fk"><div class="n din">'+brl(pend)+'</div><div class="l">Pendente (total)</div></div></div>';
  if(PARC_MIG){h+='<div class="card">O financeiro ainda está sendo preparado pra este escritório — avise a HENRIQUECER.</div>';el.innerHTML=h;return}
  h+=mensHtml();
  if(!PARC.length){
    h+='<div class="card" style="text-align:center;color:var(--muted);padding:30px">Nenhuma parcela ainda.<br/>Clique em <b>+ Nova parcela</b> pra cadastrar os honorários parcelados de um cliente.</div>';
    h+='<div id="fechBox" style="margin-top:16px"></div>';
    el.innerHTML=h;carregarContratos();return}
  h+='<div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>Cliente / descrição</th><th>Valor</th><th>Vencimento</th><th>Status</th><th></th></tr></thead><tbody>';
  if(FIN.honLead){
    var nl=(PARC.find(function(p){return p.lead_id===FIN.honLead})||{}).leads;
    h='<div style="margin-bottom:10px"><span class="chip">Só '+esc((nl&&nl.nome)||'este cliente')+' <a href="#" onclick="FIN.honLead=null;renderFinanceiro();return false" style="margin-left:6px;color:var(--dourado)">× mostrar todos</a></span></div>'+h;
  }
  PARC.filter(function(p){return !FIN.honLead||p.lead_id===FIN.honLead}).forEach(function(p){
    var st=stParc(p);
    var nome=(p.leads&&p.leads.nome)||'';
    var rot=nome?esc(nome)+(p.descricao?' <span class="mini">· '+esc(p.descricao)+'</span>':''):esc(p.descricao||'—');
    if(!nome&&p.origem==='asaas')rot=esc(p.asaas_cliente_nome||'Pagador do Asaas')+(p.descricao?' <span class="mini">· '+esc(p.descricao)+'</span>':'')+' <span class="aschip av" title="Ligue a um cliente na aba Cobrança Asaas">sem cliente</span>';
    rot+=asChipParc(p);
    var vc=String(p.vencimento).split('-');var venc=vc.length===3?vc[2]+'/'+vc[1]+'/'+vc[0]:p.vencimento;
    h+='<tr><td>'+rot+'</td><td style="font-weight:700">'+brl(p.valor)+'</td><td>'+venc+'</td>'+
      '<td><span class="stp '+st+'">'+(st==='pago'?'Pago':(st==='atrasado'?'Atrasado':'Pendente'))+'</span></td>'+
      '<td style="white-space:nowrap;text-align:right">'+
      (st!=='pago'&&p.lead_id?'<button class="btn ghost sm" title="Envia a cobrança pelo WhatsApp do escritório (mensagem editável)" onclick="modalCobrar(\\''+p.id+'\\')">'+ic('chat',13)+' Cobrar</button> ':'')+
      (st!=='pago'&&p.asaas_url?'<button class="btn ghost sm" title="Copia o link de pagamento (Pix ou boleto) pra mandar ao cliente" onclick="copiarLinkAsaas(\\''+p.id+'\\')">'+ic('down',13)+' Link</button> ':'')+
      (st!=='pago'&&asOk&&p.lead_id&&!p.asaas_id?'<button class="btn ghost sm" title="Gera a cobrança (Pix ou boleto) no Asaas pra esta parcela" onclick="gerarCobrancaAsaas(\\''+p.id+'\\')">'+ic('wallet',13)+' Gerar cobrança</button> ':'')+
      (st==='pago'
        ?'<button class="btn ghost sm" onclick="mudarParcela(\\''+p.id+'\\',\\'pendente\\')">'+ic('undo',13)+' Reabrir</button>'
        :'<button class="btn ghost sm" onclick="mudarParcela(\\''+p.id+'\\',\\'pago\\')">'+ic('check',13)+' Pago</button>')+
      ' <button class="bico fx" title="Excluir" onclick="excluirParcela(\\''+p.id+'\\')">'+ic('x',14)+'</button></td></tr>';
  });
  h+='</tbody></table></div>';
  h+='<div id="fechBox" style="margin-top:16px"></div>';
  el.innerHTML=h;
  carregarContratos();
}
function carregarContratos(){
  var bx=document.getElementById('fechBox');if(!bx)return;
  api('/api/crm/fechamentos').then(function(d){
    bx=document.getElementById('fechBox');if(!bx)return;
    var lista=(d&&d.fechamentos)||[];
    if(!lista.length)return;
    var h='<div class="row" style="margin-bottom:10px"><h2 style="font-size:16px">Contratos fechados</h2><span class="chip">'+lista.length+' contrato(s)</span></div>';
    h+='<div class="twrap"><table><thead><tr><th>Cliente</th><th>Origem</th><th>Honorário inicial</th><th>Já recebido</th><th>Final (estimativa)</th><th>Fechado em</th></tr></thead><tbody>';
    lista.forEach(function(f){
      var nome=(f.leads&&f.leads.nome)||'—';
      h+='<tr style="cursor:default"><td><b>'+esc(nome)+'</b>'+(f.parcelas?'<div class="mini">'+esc(f.parcelas)+'</div>':'')+'</td>'+
        '<td>'+esc(f.origem||'—')+'</td>'+
        '<td style="font-weight:700">'+brl(f.honorario_inicial)+'</td>'+
        '<td style="color:var(--fin-in);font-weight:700">'+brl(f.inicial_recebido)+'</td>'+
        '<td style="color:var(--dourado);font-weight:700">'+(f.honorario_final_estimado?brl(f.honorario_final_estimado):'—')+'</td>'+
        '<td class="mini">'+(f.created_at?new Date(f.created_at).toLocaleDateString('pt-BR'):'—')+'</td></tr>';
    });
    bx.innerHTML=h+'</tbody></table></div>';
  }).catch(function(){});
}
function modalCobrar(id){
  var p=PARC.find(function(x){return x.id===id});if(!p)return;
  var nome=String((p.leads&&p.leads.nome)||'').trim().split(/\\s+/)[0]||'';
  var vc=String(p.vencimento).split('-');var venc=vc.length===3?vc[2]+'/'+vc[1]:p.vencimento;
  var st=stParc(p);
  var txt='Olá'+(nome?', '+nome:'')+'! Tudo bem? 😊\\n\\n'+
    (st==='atrasado'
      ?'Passando pra lembrar da parcela de '+brl(p.valor)+' que venceu em '+venc+'. Se o pagamento já foi feito, pode desconsiderar!'
      :'Passando pra lembrar da parcela de '+brl(p.valor)+' que vence em '+venc+'.')+
    '\\n\\nQualquer dúvida, ou pra combinar o pagamento, é só responder por aqui. 💛';
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('chat')+' Cobrar pelo WhatsApp</h3>'+
   '<p class="mini">A mensagem sai agora pelo WhatsApp do escritório, como mensagem sua — a Júria pausa 24h nessa conversa pra resposta ficar com vocês. Edite à vontade antes de enviar.</p>'+
   '<label>Mensagem</label><textarea id="cb_tx" rows="7">'+esc(txt)+'</textarea>'+
   '<div class="erroMsg" id="cb_err"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" id="cb_bt" onclick="enviarCobranca(\\''+p.id+'\\')">Enviar cobrança</button>');
}
function enviarCobranca(id){
  var tx=((document.getElementById('cb_tx')||{}).value||'').trim();
  var er=document.getElementById('cb_err');var bt=document.getElementById('cb_bt');
  if(!tx){if(er)er.textContent='Escreva a mensagem.';return}
  if(bt){bt.disabled=true;bt.textContent='Enviando…'}
  api('/api/crm/parcelas/'+id+'/cobrar',{method:'POST',body:JSON.stringify({texto:tx})})
    .then(function(){fecharModal();toast('Cobrança enviada no WhatsApp ✓')})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Enviar cobrança'}if(er)er.textContent=e.message});
}
function mudarParcela(id,st){api('/api/crm/parcelas/'+id,{method:'PATCH',body:JSON.stringify({status:st})}).then(function(d){if(d&&d.aviso)toast(d.aviso,'erro');carregarFinanceiro()}).catch(function(e){toast(e.message,'erro')})}
function excluirParcela(id){if(!confirm('Excluir esta parcela?'))return;api('/api/crm/parcelas/'+id,{method:'DELETE'}).then(function(d){if(d&&d.aviso)toast(d.aviso,'erro');carregarFinanceiro()}).catch(function(e){toast(e.message,'erro')})}
// Em quantas vezes: de 1 a 24 sem pular nenhuma, e os prazos longos mais comuns
var VEZES_PARC=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,30,36,48];
// o que já foi gravado nesta janela (se o salvamento parar no meio, salvar de novo não repete a entrada)
var PC={entFeita:false,ids:[]};
// lista "em quantas vezes": com o valor a parcelar informado, cada opção já mostra quanto fica a parcela
function vezesPintar(sel,rest,umaSo){
  if(!sel)return;
  for(var i=0;i<sel.options.length;i++){
    var o=sel.options[i],n=parseInt(o.value,10)||0;if(!n)continue;
    var tx=rest>0?(n===1?umaSo[1]+brl(rest):n+'x de '+brl(Math.round(rest/n*100)/100)):(n===1?umaSo[0]:n+'x (uma por mês)');
    if(o.textContent!==tx)o.textContent=tx;
  }
}
// valor da parcela: com um valor a dividir, é só a conta (o campo some: o valor já está na lista de vezes e no resumo);
// sem valor a dividir, o campo aparece pra digitar quanto é cada parcela
function parcelaCalc(inp,trava){
  if(!inp)return;
  inp.readOnly=!!trava;
  if(inp.parentNode)inp.parentNode.classList.toggle('hidden',!!trava);
}
// divisão automática: quanto fica a última parcela pra soma fechar com o total (0 = não precisa de ajuste)
function pcUltima(rest,n,v){
  if(!(n>1)||!(rest>0)||Math.round(v*100)!==Math.round(rest/n*100))return 0;
  var u=Math.round((rest-v*(n-1))*100)/100;
  return u>0&&Math.round(u*100)!==Math.round(v*100)?u:0;
}
function modalParcela(leadId){
  PC={entFeita:false,ids:[]};
  var ops='<option value="">(sem vínculo com cliente)</option>';
  LEADS.slice().sort(function(a,b){return String(a.nome||'').localeCompare(String(b.nome||''))}).forEach(function(l){
    if(l.nome)ops+='<option value="'+l.id+'"'+(l.id===leadId?' selected':'')+'>'+esc(l.nome)+(l.etapa==='fechado'?' · cliente':'')+'</option>';
  });
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Lançar honorários</h3>'+
   '<label>Cliente</label><select id="pc_lead">'+ops+'</select>'+
   '<label>Descrição (opcional)</label><input id="pc_desc" placeholder="Ex.: honorário inicial"/>'+
   '<div class="duo"><div><label>Valor total (R$)</label><input id="pc_total" type="number" min="0" step="0.01" placeholder="Ex.: 7000" oninput="pcMudou(1)"/></div>'+
   '<div><label>Entrada (R$) — se houver</label><input id="pc_ent" type="number" min="0" step="0.01" placeholder="0" oninput="pcMudou(1)"/></div></div>'+
   '<label class="asck hidden" id="pc_entpg_l" style="margin-top:8px"><input type="checkbox" id="pc_entpg" onchange="pcMudou(0)"/> <span>A entrada já foi recebida</span></label>'+
   '<div class="duo"><div><label>Em quantas vezes</label><select id="pc_rep" onchange="pcMudou(1)">'+VEZES_PARC.map(function(n){return '<option value="'+n+'">'+(n===1?'À vista (1 parcela)':n+'x (uma por mês)')+'</option>'}).join('')+'</select></div>'+
   '<div><label>Valor de cada parcela (R$)</label><input id="pc_valor" type="number" min="0" step="0.01" placeholder="1500" oninput="pcMudou(0)"/></div></div>'+
   '<label>1º vencimento</label><input id="pc_venc" type="date" value="'+hojeISOf()+'" onchange="pcMudou(0)"/>'+
   '<div class="pop fhres hidden" id="pc_res"></div>'+
   (asaasPronto()&&ASA.podeEditar?'<label class="asck" style="margin-top:12px"><input type="checkbox" id="pc_asaas" checked onchange="document.getElementById(\\'pc_formaL\\').classList.toggle(\\'hidden\\',!this.checked)"/> Gerar a cobrança no Asaas</label>'+
     '<div id="pc_formaL">'+asFormaHtml('pc')+'</div>':'')+
   '<div class="erroMsg" id="pc_erro"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" id="pc_bt" onclick="salvarParcela()">Salvar</button>');
  asFormaMudou('pc');
}
// recalc=1: mexeu no total, na entrada ou no número de vezes → o valor da parcela é calculado sozinho
function pcMudou(recalc){
  var sel=document.getElementById('pc_rep');if(!sel)return;
  var tot=numF('pc_total'),ent=numF('pc_ent'),n=parseInt(sel.value||'1',10)||1,vp=document.getElementById('pc_valor');
  var rest=Math.max(0,Math.round((tot-ent)*100)/100);
  // com valor total, a parcela é sempre a conta (não se digita); sem total, digita-se o valor de cada parcela
  if(vp&&tot>0)vp.value=rest>0?(Math.round(rest/n*100)/100).toFixed(2):'';
  vezesPintar(sel,tot>0?rest:0,['À vista (1 parcela)','À vista — ']);
  parcelaCalc(vp,tot>0);
  var v=numF('pc_valor'),venc=(document.getElementById('pc_venc')||{}).value||'',res=document.getElementById('pc_res');
  var el=document.getElementById('pc_entpg_l');if(el)el.classList.toggle('hidden',!(ent>0));
  var t='';
  var ult=tot>0?pcUltima(rest,n,v):0;
  if(tot>0&&ent>tot)t='A entrada é maior que o valor total.';
  else if(ent>0&&tot>0&&rest===0)t='Só a entrada de <b>'+brl(ent)+'</b>, sem parcelas.';
  else if(v>0){
    t=(ent>0?'Entrada de <b>'+brl(ent)+'</b> + ':'')+'<b>'+(n===1?'1 parcela de ':ult?(n-1)+'x de ':n+'x de ')+brl(v)+(ult?' e a última de '+brl(ult):'')+'</b>';
    if(/^\\d{4}-\\d{2}-\\d{2}$/.test(venc))t+=n===1?' · vence em '+fhData(venc):' · 1ª em '+fhData(venc)+' · última em '+fhData(fhVenc(venc,n-1));
    var soma=Math.round(((ult?(n-1)*v+ult:n*v)+ent)*100)/100;
    t+='<div class="mini" style="margin-top:4px">Total lançado: '+brl(soma)+(tot>0&&Math.abs(soma-tot)>0.009?' — o valor total informado é '+brl(tot)+' (diferença de '+brl(Math.abs(soma-tot))+', por causa do arredondamento ou de ajuste na parcela)':'')+'</div>';
  }
  if(res){res.innerHTML=t;res.classList.toggle('hidden',!t)}
}
function salvarParcela(){
  var er=document.getElementById('pc_erro'),bt=document.getElementById('pc_bt');
  var lead=document.getElementById('pc_lead').value||null,desc=document.getElementById('pc_desc').value;
  var tot=numF('pc_total'),ent=numF('pc_ent'),v=numF('pc_valor'),venc=document.getElementById('pc_venc').value;
  var n=parseInt(document.getElementById('pc_rep').value||'1',10)||1;
  var entPaga=!!((document.getElementById('pc_entpg')||{}).checked);
  if(tot>0&&ent>tot){er.textContent='A entrada é maior que o valor total.';return}
  var soEntrada=ent>0&&tot>0&&Math.round((tot-ent)*100)===0;
  if(!soEntrada&&!(v>0)){er.textContent='Informe o valor total ou o valor de cada parcela.';return}
  if(!/^(20\\d{2}|2100)-\\d{2}-\\d{2}$/.test(venc)){er.textContent=venc?'Confira o 1º vencimento: o ano precisa ter 4 números (ex.: 2027).':'Informe o vencimento.';return}
  var ckAs=document.getElementById('pc_asaas');var comAsaas=!!(ckAs&&ckAs.checked&&lead);var formaAs=asFormaVal('pc');
  if(comAsaas&&!formaAs){er.textContent='Ligue pelo menos uma forma de pagamento.';return}
  if(bt){bt.disabled=true;bt.textContent='Salvando…'}
  var ids=PC.ids;
  var passo=Promise.resolve();
  // entrada: uma parcela à parte, vencendo hoje (já marcada como paga, se for o caso). Gravada uma vez só:
  // se as parcelas falharem depois, salvar de novo não lança a entrada em dobro.
  if(ent>0&&!PC.entFeita)passo=passo.then(function(){
    var be={lead_id:lead,descricao:(desc?desc+' — ':'')+'Entrada',valor:ent,vencimento:hojeISOf(),repetir:1};if(entPaga)be.status='pago';
    return api('/api/crm/parcelas',{method:'POST',body:JSON.stringify(be)}).then(function(d){
      PC.entFeita=true;
      ['pc_ent','pc_entpg','pc_lead'].forEach(function(i){var c=document.getElementById(i);if(c)c.disabled=true});
      if(!entPaga&&d&&d.parcelas)d.parcelas.forEach(function(x){ids.push(x.id)})});
  });
  if(!soEntrada)passo=passo.then(function(){
    var bp={lead_id:lead,descricao:desc,valor:v,vencimento:venc,repetir:n};
    // divisão que não dá conta redonda: os centavos vão na última parcela, pra soma fechar com o combinado
    var rest=Math.max(0,Math.round((tot-ent)*100)/100);
    if(tot>0&&pcUltima(rest,n,v))bp.soma=rest;
    return api('/api/crm/parcelas',{method:'POST',body:JSON.stringify(bp)}).then(function(d){if(d&&d.parcelas)d.parcelas.forEach(function(x){ids.push(x.id)})});
  });
  passo.then(function(){fecharModal();toast(ent>0&&!soEntrada?'Entrada e parcelas lançadas':soEntrada?'Entrada lançada':'Parcelas criadas');
    if(comAsaas&&ids.length){gerarCobrancaAsaas(ids,null,formaAs);return}
    if(CASO)abrirCaso(CASO.lead.id);else carregarFinanceiro()})
   .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Salvar'}er.textContent=e.message+(PC.entFeita?' — a entrada já foi lançada. Corrija o que falta e salve de novo: só as parcelas serão criadas.':'');
     if(PC.entFeita){MODAL_MEXEU=true;MODAL_PERGUNTA='A entrada já foi lançada, mas as parcelas ainda não. Fechar assim mesmo? (A entrada fica gravada em Honorários.)';
       if(CASO)abrirCaso(CASO.lead.id);else carregarFinanceiro()}});
}

// =============== ASAAS (cobrança, WhatsApp de avisos e régua) ===============
var ASA=null;var ASA_X={sem:[],previa:null,avisos:[],qrN:0};
function carregarAsaas(){return api('/api/crm/asaas').then(function(d){ASA=d;return d}).catch(function(){ASA={ligado:false};return ASA})}
function asaasPronto(){return !!(MODS.asaas&&ASA&&ASA.ligado&&ASA.conectado)}
function asDataHora(iso){var d=new Date(iso);if(isNaN(d))return '';return d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' às '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
function asEtapaRot(id){var e=((ASA&&ASA.regua&&ASA.regua.etapas)||[]).find(function(x){return x.id===id});if(!e)return esc(String(id||''));
  return e.dias===0?'No dia do vencimento':(Math.abs(e.dias)+(Math.abs(e.dias)===1?' dia ':' dias ')+(e.dias<0?'antes':'depois'))}
function asLinha(tit,sub,id,on,pode,campo){
  return '<div class="aslinha"><span><b>'+tit+'</b><small>'+sub+'</small></span><label class="sw"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+(pode?'':' disabled')+' onchange="salvarPrefAsaas(\\''+campo+'\\',this.checked,this)"/><i></i></label></div>';
}
// O que a conferência automática da baixa viu por último. Na fase de teste (modo observar) ela só olha:
// se o resultado não for o esperado, mostra um código pra HENRIQUECER conferir, sem alarmar o escritório.
function asVigiaHtml(){
  var v=ASA&&ASA.vigia;if(!v||!v.em)return '';
  var q=asDataHora(v.em),t;
  if(v.ok&&v.motivo==='ok')t='Conferência automática: o aviso de pagamentos está ativo no Asaas'+(q?' · conferido em '+q:'')+'.';
  else if(v.modo==='observar')t='Conferência automática em fase de teste: resultado a confirmar pela HENRIQUECER (cód. '+esc(String(v.codigo||'').slice(0,60))+' · '+esc(String(v.motivo||''))+'). Nada foi alterado na sua conta.';
  else return '';
  return '<p class="mini asvig" id="as_vigia">'+t+'</p>';
}
function asSt(ok,tit,sub){return '<div class="asst '+(ok?'ok':'av')+'"><i></i><div><b>'+tit+'</b><span>'+sub+'</span></div></div>'}
function renderAsaas(){
  var el=document.getElementById('finConteudo');if(!el)return;
  el.innerHTML=skl();
  carregarAsaas().then(function(){
    if(FIN.aba!=='asaas')return;
    desenhaAsaas();
    if(ASA.ligado&&!ASA.pendenteMigracao){
      api('/api/crm/asaas/sem-vinculo').then(function(d){ASA_X.sem=d.parcelas||[];pintaSemVinculo()}).catch(function(){});
      carregarPreviaRegua();
      api('/api/crm/asaas/avisos').then(function(d){ASA_X.avisos=d.avisos||[];pintaAvisosAsaas()}).catch(function(){});
    }
  });
}
function desenhaAsaas(){
  var el=document.getElementById('finConteudo');if(!el||!ASA)return;
  if(!ASA.ligado){el.innerHTML='<div class="card">A cobrança pelo Asaas está desligada neste escritório. O administrador liga em <b>Módulos</b>.</div>';return}
  if(ASA.pendenteMigracao){el.innerHTML='<div class="card">A cobrança pelo Asaas ainda está sendo preparada pra este escritório — avise a HENRIQUECER.</div>';return}
  var adm=!!ASA.podeConfigurar,dis=adm?'':' disabled',h='';
  if(ASA.reconectar)h+='<div class="asalerta">'+ic('lock',15)+'<span>A chave guardada não pôde ser lida. Cole a chave da API de novo para reconectar.</span></div>';
  if(ASA.ultimoErro)h+='<div class="asalerta">'+ic('clock',15)+'<span>'+esc(ASA.ultimoErro)+'</span></div>';
  h+='<div class="asgrid"><div class="card"><h3 class="cth">'+ic('wallet',16)+'Conta do Asaas</h3>';
  if(ASA.conectado){
    h+=asSt(true,'Conectada'+(ASA.contaNome?' · '+esc(ASA.contaNome):''),(ASA.ambiente==='sandbox'?'Ambiente de teste (sandbox): nenhuma cobrança é de verdade':'Conta de produção')+' · chave terminada em '+esc(ASA.chaveFinal||''));
    h+=asSt(!!ASA.webhookOk,ASA.webhookOk?'Baixa automática ligada':'Baixa automática desligada',ASA.webhookOk?'Quando o cliente paga, a parcela fica paga aqui sozinha.'+(ASA.ultimoWebhookEm?' Último aviso do Asaas: '+asDataHora(ASA.ultimoWebhookEm)+'.':''):'O Asaas não está avisando os pagamentos. Desconecte e conecte de novo.');
    h+=asVigiaHtml();
    h+=asLinha('Desligar os avisos pagos do Asaas','O Asaas cobra pelos e-mails, SMS e mensagens que ele mesmo envia. Ligue isto se os lembretes vão sair pelo WhatsApp do escritório.','as_notif',ASA.desligarNotif,adm,'desligar_notif');
    h+='<div class="asbts">'+(ASA.podeEditar?'<button class="btn ghost sm" id="as_sinc" title="Busca no Asaas as cobranças dos últimos 90 dias" onclick="sincronizarAsaas()">Sincronizar agora</button>':'')+
      (adm?'<button class="btn ghost sm" style="color:var(--erro)" onclick="desconectarAsaas()">Desconectar</button>':'')+'</div>';
  }else if(adm){
    h+='<p class="mini" style="margin:0 0 10px">Cole a chave da API da conta do escritório. No Asaas: menu do usuário, <b>Integrações</b>, <b>Chaves de API</b>. Ela fica guardada criptografada e não aparece de novo na tela.</p>'+
      '<label>Chave da API</label><input id="as_chave" type="password" autocomplete="off" spellcheck="false" placeholder="$aact_..." onkeydown="if(event.key===\\'Enter\\')conectarAsaas()"/>'+
      '<div class="erroMsg" id="as_err"></div><button class="btn" id="as_con" style="margin-top:10px" onclick="conectarAsaas()">Conectar conta</button>';
  }else h+='<p class="mini" style="margin:0">A conta do Asaas ainda não foi conectada. Só o administrador do escritório faz isso.</p>';
  h+='</div>';
  var av=ASA.avisos||{},avOk=av.conectado===true;
  h+='<div class="card"><h3 class="cth">'+ic('chat',16)+'WhatsApp de avisos e cobrança</h3>'+
    '<p class="mini" style="margin:0 0 10px">Conecte pelo QR Code um número <b>só para o financeiro</b>. A Júria nunca responde nele.</p>'+
    '<div class="pop" style="margin:0 0 10px"><b>Recomendação:</b> não use o mesmo WhatsApp que atende os leads. Cobrança em volume pode levar o WhatsApp a restringir o número, e o atendimento pararia junto. Com o mesmo número nas duas pontas, as mensagens ficam duplicadas nas Conversas e a Júria para de responder quem recebe lembrete.</div>'+
    asSt(avOk,avOk?'Número conectado':(av.temNumero?'Número desconectado':'Nenhum número conectado'),avOk?'Os lembretes saem por ele. As respostas dos clientes aparecem em Conversas, com a marca Cobrança.':'Sem este número, os lembretes automáticos não são enviados. A cobrança manual, pelo botão da parcela, continua funcionando.');
  if(adm)h+='<div class="asbts">'+(avOk?'<button class="btn ghost sm" style="color:var(--erro)" onclick="desconectarAvisos()">Desconectar número</button>':'<button class="btn sm" id="as_qr" onclick="conectarAvisos()">'+(av.temNumero?'Reconectar número':'Conectar número')+'</button>')+'</div>';
  h+='</div></div>';
  var r=ASA.regua||{etapas:[]};
  h+='<div class="card" style="margin-top:14px"><div class="row" style="margin-bottom:4px"><h3 class="cth">'+ic('clock',16)+'Régua de lembretes</h3>'+
    '<label class="asck" style="margin:0"><span>'+(r.ativa?'Ligada':'Desligada')+'</span><label class="sw" title="Liga ou desliga os lembretes automáticos"><input type="checkbox" id="rg_ativa"'+(r.ativa?' checked':'')+dis+' onchange="this.parentNode.previousSibling.textContent=this.checked?\\'Ligada\\':\\'Desligada\\'"/><i></i></label></label></div>'+
    '<p class="mini" style="margin:0 0 12px;max-width:720px">Mensagens prontas, sem IA, enviadas pelo WhatsApp do escritório nos dias que você definir. Pagou, os lembretes daquela parcela param.</p>'+
    '<div class="asopc"><label>Enviar a partir das <select id="rg_hora"'+dis+'>'+[7,8,9,10,11,12,13,14,15,16,17,18,19].map(function(x){return '<option value="'+x+'"'+(r.hora===x?' selected':'')+'>'+x+'h</option>'}).join('')+'</select></label>'+
    '<label class="asck"><input type="checkbox" id="rg_fds"'+(r.fds?' checked':'')+dis+'/> Enviar também no sábado e no domingo</label></div>';
  r.etapas.forEach(function(e,i){
    var antes=e.dias<0,nodia=e.dias===0;
    h+='<div class="aset"><div class="asetc"><label class="sw" title="Liga ou desliga esta etapa"><input type="checkbox" id="rg_on'+i+'"'+(e.on?' checked':'')+dis+'/><i></i></label>'+
      (nodia?'<b>No dia do vencimento</b>':'<input type="number" id="rg_d'+i+'" min="1" max="'+(antes?30:60)+'" value="'+Math.abs(e.dias)+'"'+dis+' aria-label="Quantos dias"/><b>'+(antes?'dias antes':'dias depois')+'</b>')+'</div>'+
      '<textarea id="rg_t'+i+'" rows="4" maxlength="700"'+dis+' aria-label="Texto do lembrete">'+esc(e.texto)+'</textarea></div>';
  });
  h+='<div class="mini" style="margin-top:8px">Campos que o sistema preenche: <code>{nome}</code> <code>{valor}</code> <code>{vencimento}</code> <code>{link}</code> <code>{escritorio}</code>. Parcela sem cobrança no Asaas vai sem a linha do link. Lembrete que cairia no fim de semana é adiantado para a sexta; o de atraso vai na segunda.</div>';
  if(adm)h+='<div class="asbts"><button class="btn sm" id="rg_bt" onclick="salvarRegua()">Salvar régua</button></div>';
  h+='<div id="rg_previa"></div></div><div id="as_sem"></div><div id="as_avisos"></div>';
  el.innerHTML=h;
  pintaSemVinculo();pintaPreviaRegua();pintaAvisosAsaas();
}
function conectarAsaas(){
  var inp=document.getElementById('as_chave'),er=document.getElementById('as_err'),bt=document.getElementById('as_con');
  var chave=((inp&&inp.value)||'').trim();
  if(chave.length<20){if(er)er.textContent='Cole a chave inteira (ela começa com $aact_).';return}
  if(bt){bt.disabled=true;bt.textContent='Conferindo a chave…'}
  api('/api/crm/asaas/conectar',{method:'POST',body:JSON.stringify({chave:chave})})
    .then(function(d){if(inp)inp.value='';toast(d.aviso||('Conta conectada'+(d.ambiente==='sandbox'?' (ambiente de teste)':'')),d.aviso?'erro':undefined);
      if(d.trocouDeConta)toast('É uma conta diferente da anterior: as cobranças em aberto perderam o link antigo. Gere de novo as que precisar.','erro');
      ASA=null;renderAsaas()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Conectar conta'}if(er)er.textContent=e.message});
}
function desconectarAsaas(){
  if(!confirm('Desconectar a conta do Asaas?\\n\\nAs parcelas e cobranças já geradas continuam aqui, mas a baixa automática para de funcionar.'))return;
  api('/api/crm/asaas/desconectar',{method:'POST'}).then(function(){toast('Conta desconectada');ASA=null;renderAsaas()}).catch(function(e){toast(e.message,'erro')});
}
function sincronizarAsaas(){
  var bt=document.getElementById('as_sinc');if(bt){bt.disabled=true;bt.textContent='Sincronizando…'}
  api('/api/crm/asaas/sincronizar',{method:'POST'})
    .then(function(d){toast('Sincronizado: '+(d.novas||0)+' nova(s), '+(d.atualizadas||0)+' atualizada(s)'+(d.incompleta?'. A conta tem muitas cobranças: vieram as 1.000 primeiras.':''));carregarFinanceiro()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Sincronizar agora'}toast(e.message,'erro')});
}
function salvarPrefAsaas(campo,valor,inp){
  if(inp)inp.disabled=true;var b={};b[campo]=valor;
  api('/api/crm/asaas/config',{method:'PATCH',body:JSON.stringify(b)})
    .then(function(){if(inp)inp.disabled=false;if(campo==='desligar_notif')ASA.desligarNotif=valor;toast('Salvo');carregarPreviaRegua()})
    .catch(function(e){if(inp){inp.disabled=false;inp.checked=!valor}toast(e.message,'erro')});
}
function conectarAvisos(){
  var bt=document.getElementById('as_qr');if(bt)bt.disabled=true;
  api('/api/crm/asaas/whatsapp/conectar',{method:'POST'}).then(function(d){
    if(bt)bt.disabled=false;
    if(d.conectado){toast('Número já conectado');ASA=null;renderAsaas();return}
    abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Conectar o WhatsApp de avisos</h3>'+
      '<p class="mini" style="margin-top:-4px">Use um número <b>diferente</b> do que a Júria atende. No celular desse número: WhatsApp, <b>Aparelhos conectados</b>, <b>Conectar um aparelho</b>, e aponte para o código.</p>'+
      '<div class="asqr"><img id="as_qrimg" alt="Código QR para conectar o WhatsApp" src="'+esc(d.qr)+'"/></div>'+
      '<div class="mini" id="as_qrst" style="text-align:center">Aguardando a leitura do código…</div>'+
      '<button class="btn ghost" style="width:100%;margin-top:10px" onclick="conectarAvisos()">Gerar outro código</button>');
    var meu=++ASA_X.qrN,voltas=0;
    (function olhar(){
      if(meu!==ASA_X.qrN||!document.getElementById('as_qrimg')||++voltas>40)return;
      setTimeout(function(){
        if(meu!==ASA_X.qrN||!document.getElementById('as_qrimg'))return;
        api('/api/crm/asaas').then(function(s){
          if(s.avisos&&s.avisos.conectado===true){fecharModal();toast('WhatsApp de avisos conectado');ASA=null;if(FIN.aba==='asaas')renderAsaas()}else olhar();
        }).catch(olhar);
      },3000);
    })();
  }).catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function desconectarAvisos(){
  if(!confirm('Desconectar o WhatsApp de avisos?\\n\\nOs lembretes param de sair até você conectar de novo.'))return;
  api('/api/crm/asaas/whatsapp/desconectar',{method:'POST'}).then(function(){toast('Número desconectado');ASA=null;renderAsaas()}).catch(function(e){toast(e.message,'erro')});
}
// chaves entre { } que a régua não sabe preencher (iriam cruas pro cliente)
function asChavesFora(tx){
  var ok=['nome','valor','vencimento','link','escritorio'],fora=[],re=/\\{\\s*([A-Za-zÀ-ÿ_]{1,30})\\s*\\}/g,m;
  while((m=re.exec(String(tx||'').normalize('NFC')))){var k=m[1].normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();if(ok.indexOf(k)<0&&fora.indexOf('{'+m[1]+'}')<0)fora.push('{'+m[1]+'}')}
  return fora;
}
function salvarRegua(){
  var bt=document.getElementById('rg_bt');var r=ASA.regua;
  var nova={ativa:document.getElementById('rg_ativa').checked,hora:parseInt(document.getElementById('rg_hora').value,10),fds:document.getElementById('rg_fds').checked,etapas:[]};
  for(var i=0;i<r.etapas.length;i++){
    var e=r.etapas[i],d=document.getElementById('rg_d'+i),tx=(document.getElementById('rg_t'+i).value||'').trim();
    if(!tx){toast('O texto da etapa "'+asEtapaRot(e.id)+'" está vazio.','erro');return}
    var fora=nova.ativa?asChavesFora(tx):[];
    if(fora.length){toast('Na etapa "'+asEtapaRot(e.id)+'", não conheço '+fora.join(', ')+'. Use só {nome}, {valor}, {vencimento}, {link} e {escritorio}.','erro');return}
    var n=d?Math.max(1,parseInt(d.value,10)||Math.abs(e.dias)):0;
    nova.etapas.push({id:e.id,dias:e.dias<0?-n:(e.dias===0?0:n),on:document.getElementById('rg_on'+i).checked,texto:tx});
  }
  if(nova.ativa&&!(ASA.avisos&&ASA.avisos.conectado===true)&&!confirm('O WhatsApp de avisos não está conectado.\\n\\nA régua fica ligada, mas nenhum lembrete sai até você conectar o número. Salvar assim mesmo?'))return;
  if(bt){bt.disabled=true;bt.textContent='Salvando…'}
  api('/api/crm/asaas/config',{method:'PATCH',body:JSON.stringify({regua:nova})})
    .then(function(d){ASA.regua=d.regua;toast(d.regua.ativa?'Régua salva e ligada':'Régua salva (desligada)');desenhaAsaas();carregarPreviaRegua()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Salvar régua'}toast(e.message,'erro')});
}
function carregarPreviaRegua(){api('/api/crm/asaas/regua/previa').then(function(d){ASA_X.previa=d;pintaPreviaRegua()}).catch(function(){})}
function pintaPreviaRegua(){
  var el=document.getElementById('rg_previa'),p=ASA_X.previa;if(!el||!p)return;
  var h='<div class="asprev"><b>'+(p.total?(p.ativa?'Hoje saem ':'Se a régua estivesse ligada, hoje sairiam ')+p.total+(p.total===1?' lembrete':' lembretes'):'Nenhum lembrete para hoje')+'</b>';
  if(p.ativa&&p.motivoParado)h+='<div class="asalerta" style="margin:8px 0 0">'+ic('clock',15)+'<span>Parado: '+esc(p.motivoParado)+'.</span></div>';
  else if(p.total&&p.canal)h+='<span class="mini"> · pelo número de avisos</span>';
  (p.hoje||[]).slice(0,8).forEach(function(x,i){
    h+='<div class="asprl"><span><b>'+esc(x.cliente)+'</b> · '+brl(x.valor)+' · vence '+dataBR(x.vencimento)+' · '+asEtapaRot(x.etapa)+(x.temLink?'':' · sem link do Asaas')+'</span>'+
      '<button class="btn ghost sm" onclick="var t=document.getElementById(\\'aspt'+i+'\\');t.classList.toggle(\\'hidden\\')">Ver texto</button></div><pre class="aspt hidden" id="aspt'+i+'">'+esc(x.texto)+'</pre>';
  });
  if(p.total>8)h+='<div class="mini">e mais '+(p.total-8)+'.</div>';
  el.innerHTML=h+'</div>';
}
function pintaSemVinculo(){
  var el=document.getElementById('as_sem');if(!el)return;var L=ASA_X.sem||[];
  if(!L.length){el.innerHTML='';return}
  var ops='<option value="">Escolha o cliente…</option>'+LEADS.slice().sort(function(a,b){return String(a.nome||'').localeCompare(String(b.nome||''))}).map(function(l){return l.nome?'<option value="'+l.id+'">'+esc(l.nome)+'</option>':''}).join('');
  var h='<div class="card" style="margin-top:14px;padding:0;overflow:auto"><div style="padding:14px 16px 4px"><h3 class="cth">'+ic('wallet',16)+'Cobranças do Asaas sem cliente no CRM</h3>'+
    '<p class="mini" style="margin:0 0 6px">Foram criadas direto no Asaas e não encontrei o cliente pelo CPF nem pelo telefone. Ligue uma vez e as próximas do mesmo pagador entram sozinhas.</p></div>'+
    '<table><thead><tr><th>Pagador no Asaas</th><th>Valor</th><th>Vencimento</th><th>Cliente no CRM</th><th></th></tr></thead><tbody>';
  L.forEach(function(p,i){
    h+='<tr><td>'+esc(p.asaas_cliente_nome||'Sem nome')+(p.descricao?' <span class="mini">· '+esc(p.descricao)+'</span>':'')+'</td><td style="font-weight:600">'+brl(p.valor)+'</td><td>'+dataBR(String(p.vencimento).slice(0,10))+'</td>'+
      '<td><select id="as_v'+i+'" style="min-width:160px"'+(ASA.podeEditar?'':' disabled')+'>'+ops+'</select></td>'+
      '<td style="text-align:right">'+(ASA.podeEditar?'<button class="btn ghost sm" onclick="vincularAsaas('+i+')">Vincular</button>':'')+'</td></tr>';
  });
  el.innerHTML=h+'</tbody></table></div>';
}
function vincularAsaas(i){
  var p=(ASA_X.sem||[])[i],s=document.getElementById('as_v'+i);if(!p||!s)return;
  if(!s.value){toast('Escolha o cliente primeiro.','erro');return}
  api('/api/crm/asaas/vincular',{method:'POST',body:JSON.stringify({parcela:p.id,lead_id:s.value})})
    .then(function(d){toast(d.ligadas>1?d.ligadas+' cobranças ligadas ao cliente':'Cobrança ligada ao cliente');carregarFinanceiro()})
    .catch(function(e){toast(e.message,'erro')});
}
function pintaAvisosAsaas(){
  var el=document.getElementById('as_avisos');if(!el)return;var L=ASA_X.avisos||[];
  if(!L.length){el.innerHTML='';return}
  var h='<div class="card" style="margin-top:14px"><h3 class="cth">'+ic('chat',16)+'Últimos lembretes enviados</h3>';
  L.slice(0,12).forEach(function(a){
    h+='<div class="asprl"><span><i class="fdot" style="background:'+(a.status==='enviado'?'var(--fin-in)':'var(--fin-out)')+'"></i>'+asDataHora(a.created_at)+' · '+asEtapaRot(a.etapa)+' · '+(a.status==='enviado'?'enviado':'não enviado'+(a.erro?' ('+esc(String(a.erro).slice(0,60))+')':''))+
      '</span><span class="mini" style="max-width:55%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(String(a.texto||'').replace(/\\s+/g,' ').slice(0,90))+'</span></div>';
  });
  el.innerHTML=h+'</div>';
}
// ----- cobrança da parcela (Honorários) -----
function gerarCobrancaAsaas(ids,cpf,forma){
  ids=[].concat(ids);
  var b={parcelas:ids};if(cpf)b.cpf=cpf;if(forma)b.forma=forma;
  toast(ids.length>1?'Gerando '+ids.length+' cobranças no Asaas…':'Gerando a cobrança no Asaas…');
  return api('/api/crm/asaas/cobrancas',{method:'POST',body:JSON.stringify(b)}).then(function(d){
    fecharModal();
    var f=(d.falhas||[]).length;
    if(f)toast(((d.feitas||[]).length)+' cobrança(s) gerada(s); '+f+' não: '+d.falhas[0].erro,'erro');
    else toast(ids.length>1?'Cobranças geradas no Asaas':'Cobrança gerada. Use o botão Link para copiar e mandar ao cliente.');
    var vf=document.getElementById('vw-financeiro');
    if(CASO)abrirCaso(CASO.lead.id);else if(vf&&!vf.classList.contains('hidden'))carregarFinanceiro();
  }).catch(function(e){
    if(e.dados&&e.dados.precisaCpf){modalCpfAsaas(ids,e.message,cpf,forma);return}
    var er=document.getElementById('cpf_err');if(er)er.textContent=e.message;else toast(e.message,'erro');
    var bt=document.getElementById('cpf_bt');if(bt){bt.disabled=false;bt.textContent='Gerar cobrança'}
  });
}
// formas de pagamento da cobrança: cartão fica de fora (nele o Asaas desconta taxa e o escritório recebe menos que a parcela)
// p = prefixo dos ids (cpf, pc, f). Dois liga/desliga: Pix e Boleto.
function asFormaHtml(p,sel){
  function ln(id,rot,on){return '<div class="aslinha asfm"><span><b>'+rot+'</b></span><label class="sw"><input type="checkbox" id="'+p+'_'+id+'"'+(on?' checked':'')+' onchange="asFormaMudou(\\''+p+'\\')"/><i></i></label></div>'}
  return '<label>Como o cliente paga</label>'+ln('pix','Pix',true)+ln('bol','Boleto',sel!=='PIX')+'<p class="mini" id="'+p+'_fnota" style="margin-top:6px"></p>';
}
// o que vai pro Asaas: BOLETO (o boleto dele já traz o QR Code do Pix) ou PIX (só Pix); '' = nenhuma ligada
function asFormaVal(p){
  var a=document.getElementById(p+'_pix'),b=document.getElementById(p+'_bol');
  if(!a||!b)return 'BOLETO';
  return b.checked?'BOLETO':(a.checked?'PIX':'');
}
function asFormaMudou(p){
  var a=document.getElementById(p+'_pix'),b=document.getElementById(p+'_bol'),n=document.getElementById(p+'_fnota');if(!a||!b||!n)return;
  var nada=!a.checked&&!b.checked;
  n.textContent=nada?'Ligue pelo menos uma forma de pagamento.':(b.checked?(a.checked?'O boleto sai com o QR Code do Pix junto (se a conta do Asaas tiver chave Pix), e o cliente escolhe.':'O boleto do Asaas já sai com o QR Code do Pix junto quando a conta tem chave Pix: não dá pra tirar.'):'O cliente recebe só o Pix (QR Code e copia e cola).');
  n.style.color=nada?'var(--erro)':'';
  var e=document.getElementById(p==='f'?'f_erro':(p==='pc'?'pc_erro':'cpf_err'));if(e&&!nada&&/forma de pagamento/.test(e.textContent))e.textContent='';
}
function modalCpfAsaas(ids,msg,tentado,forma){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>CPF ou CNPJ do cliente</h3>'+
    '<p class="mini" style="margin-top:-4px">O Asaas exige o documento de quem vai pagar. Ele fica guardado no cadastro do cliente e não é pedido de novo.</p>'+
    '<label>CPF ou CNPJ</label><input id="cpf_in" inputmode="numeric" autocomplete="off" placeholder="000.000.000-00" value="'+esc(tentado||'')+'" onkeydown="if(event.key===\\'Enter\\')confirmarCpfAsaas()"/>'+
    asFormaHtml('cpf',forma)+
    '<div class="erroMsg" id="cpf_err">'+(tentado?esc(msg||''):'')+'</div>'+
    '<button class="btn" id="cpf_bt" style="width:100%;margin-top:10px" onclick="confirmarCpfAsaas()">Gerar cobrança</button>');
  ASA_X.cpfIds=ids;asFormaMudou('cpf');
  var i=document.getElementById('cpf_in');if(i)i.focus();
}
function confirmarCpfAsaas(){
  var v=((document.getElementById('cpf_in')||{}).value||'').replace(/\\D/g,''),er=document.getElementById('cpf_err'),bt=document.getElementById('cpf_bt');
  if(v.length!==11&&v.length!==14){if(er)er.textContent='Digite os 11 números do CPF ou os 14 do CNPJ.';return}
  var fm=asFormaVal('cpf');if(!fm){if(er)er.textContent='Ligue pelo menos uma forma de pagamento.';return}
  if(bt){bt.disabled=true;bt.textContent='Gerando…'}
  gerarCobrancaAsaas(ASA_X.cpfIds||[],v,fm);
}
function copiarLinkAsaas(id){
  var p=PARC.find(function(x){return x.id===id});if(!p||!p.asaas_url)return;
  var ok=function(){toast('Link da cobrança copiado')};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(p.asaas_url).then(ok,function(){window.prompt('Copie o link:',p.asaas_url)});
  else window.prompt('Copie o link:',p.asaas_url);
}
function asChipParc(p){
  if(p.asaas_status==='REFUNDED')return ' <span class="aschip av" title="O pagamento foi estornado no Asaas">estornada no Asaas</span>';
  if(p.asaas_status==='DELETED')return ' <span class="aschip av" title="A cobrança foi excluída no painel do Asaas. A parcela continua aqui.">cobrança excluída no Asaas</span>';
  // paga aqui à mão, mas o Asaas não registrou a baixa: o link que o cliente tem ainda aceita pagamento
  if(p.asaas_id&&p.status==='pago'&&['RECEIVED','CONFIRMED','RECEIVED_IN_CASH','DUNNING_RECEIVED'].indexOf(String(p.asaas_status))<0)return ' <span class="aschip av" title="A parcela está paga aqui, mas a cobrança continua valendo no Asaas. Cancele a cobrança no painel do Asaas pra o cliente não pagar duas vezes.">cobrança aberta no Asaas</span>';
  if(p.asaas_id)return ' <span class="aschip" title="'+(p.origem==='asaas'?'Cobrança criada no Asaas':'Tem cobrança gerada no Asaas')+'">Asaas</span>';
  return '';
}
// ----- conversa: por qual número a resposta sai -----
var CANAL_RESP=null;
function ajustarCanalChat(){
  var el=document.getElementById('wcanal');if(!el)return;
  var tem=(MSGS_CHAT||[]).some(function(m){return m.canal==='avisos'});
  // só quem vê o Financeiro fala pelo número de cobrança (o servidor confere de novo)
  var podeCob=!!MODS.asaas&&!!EU&&(!!EU.admin||(EU.financeiro&&EU.financeiro!=='nao'));
  if(!tem||!podeCob){CANAL_RESP=null;el.classList.add('hidden');el.innerHTML='';return}
  var ult=null;(MSGS_CHAT||[]).forEach(function(m){if(m.role==='user')ult=m});
  CANAL_RESP=ult&&ult.canal==='avisos'?'avisos':null;
  pintaCanalChat();
}
function pintaCanalChat(){
  var el=document.getElementById('wcanal');if(!el)return;
  el.classList.remove('hidden');
  el.innerHTML='<span>Texto sai pelo:</span><button class="'+(CANAL_RESP?'':'on')+'" onclick="CANAL_RESP=null;pintaCanalChat()">Número principal</button>'+
    '<button class="'+(CANAL_RESP?'on':'')+'" onclick="CANAL_RESP=\\'avisos\\';pintaCanalChat()" title="Arquivos e áudios continuam saindo pelo número principal">Número de cobrança</button>';
}

// =============== AGENDA ===============
var AG={modo:'mes',ref:new Date(),filtro:'todos'};
function stEv(e){return e.status||(e.concluido?'realizada':'pendente')}
function setFiltroAg(f){AG.filtro=f;desenharAgenda()}
function evVisivel(e){
  var s=stEv(e);
  if(AG.filtro==='todos')return true;
  if(AG.filtro==='pendentes')return s==='pendente';
  if(AG.filtro==='realizadas')return s==='realizada';
  if(AG.filtro==='faltas')return s==='nao_compareceu';
  return true;
}
function clsEv(e){var s=stEv(e);return (s==='realizada'?' re':'')+(s==='nao_compareceu'?' nc':'')+(e.tipo==='audiencia'?' au':'')}
function tipoEvLabel(e){return e.tipo==='followup'?'Follow-up':e.tipo==='audiencia'?'⚖️ Audiência':'Reunião'}
function renderAgenda(){
  var ini,fim,ref=AG.ref;
  ini=new Date(ref.getFullYear(),ref.getMonth()-1,1);fim=new Date(ref.getFullYear(),ref.getMonth()+2,1);
  api('/api/crm/eventos?de='+ini.toISOString()+'&ate='+fim.toISOString()).then(function(d){
    EVENTOS=d.eventos;desenharAgenda();
  }).catch(function(e){document.getElementById('vw-agenda').innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function mudarAgenda(delta){
  var r=AG.ref;
  if(AG.modo==='mes')AG.ref=new Date(r.getFullYear(),r.getMonth()+delta,1);
  if(AG.modo==='semana')AG.ref=new Date(r.getTime()+delta*7*86400000);
  if(AG.modo==='dia')AG.ref=new Date(r.getTime()+delta*86400000);
  renderAgenda();
}
function setModo(m){AG.modo=m;desenharAgenda()}
function evsDoDia(d){
  var chave=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  return EVENTOS.filter(function(e){if(!evVisivel(e))return false;var x=new Date(e.inicio);
    return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')===chave});
}
function desenharAgenda(){
  var el=document.getElementById('vw-agenda'),ref=AG.ref,h='';
  var meses=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  var titulo=AG.modo==='mes'?meses[ref.getMonth()]+' de '+ref.getFullYear():
    AG.modo==='semana'?'Semana de '+ref.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):
    ref.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'});
  h+='<div class="row"><h2>'+titulo+'</h2><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'+
     '<div class="vsw"><button class="'+(AG.modo==='mes'?'on':'')+'" onclick="setModo(\\'mes\\')">Mês</button>'+
     '<button class="'+(AG.modo==='semana'?'on':'')+'" onclick="setModo(\\'semana\\')">Semana</button>'+
     '<button class="'+(AG.modo==='dia'?'on':'')+'" onclick="setModo(\\'dia\\')">Dia</button></div>'+
     '<button class="btn ghost sm" onclick="mudarAgenda(-1)">‹</button><button class="btn ghost sm" onclick="mudarAgenda(1)">›</button>'+
     '<button class="btn" onclick="modalAgendar()">+ Agendar</button></div></div>';
  h+='<div class="row" style="margin-top:-4px"><div class="vsw">'+
     [['todos','Todos'],['pendentes','Pendentes'],['realizadas','Realizadas'],['faltas','Não compareceu']].map(function(f){
       return '<button class="'+(AG.filtro===f[0]?'on':'')+'" onclick="setFiltroAg(\\''+f[0]+'\\')">'+f[1]+'</button>'}).join('')+
     '</div></div>';
  var hojeStr=new Date().toDateString();
  if(AG.modo==='mes'){
    h+='<div class="wkhd"><div>dom</div><div>seg</div><div>ter</div><div>qua</div><div>qui</div><div>sex</div><div>sáb</div></div><div class="mes">';
    var prim=new Date(ref.getFullYear(),ref.getMonth(),1);
    var nDias=new Date(ref.getFullYear(),ref.getMonth()+1,0).getDate();
    for(var i=0;i<prim.getDay();i++)h+='<div class="mdia vazio2"></div>';
    for(var dnum=1;dnum<=nDias;dnum++){
      var d=new Date(ref.getFullYear(),ref.getMonth(),dnum);
      var cls='mdia'+((d.getDay()===0||d.getDay()===6)?' fds':'')+(d.toDateString()===hojeStr?' hoje':'');
      h+='<div class="'+cls+'"><span class="num">'+dnum+(d.toDateString()===hojeStr?' · hoje':'')+'</span>';
      evsDoDia(d).forEach(function(e){
        var hh=new Date(e.inicio).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
        h+='<span class="evm'+(e.tipo==='followup'?' f':'')+clsEv(e)+'" onclick="abrirEvento(\\''+e.id+'\\')">'+hh+' '+esc(e.titulo)+'</span>'});
      h+='</div>'}
    h+='</div>';
  }
  if(AG.modo==='semana'){
    var dow=ref.getDay();var dom=new Date(ref.getTime()-dow*86400000);
    var nomes=['DOM','SEG','TER','QUA','QUI','SEX','SÁB'];
    h+='<div class="sem7">';
    for(var j=0;j<7;j++){
      var dj=new Date(dom.getTime()+j*86400000);
      h+='<div class="dia7'+((j===0||j===6)?' fds':'')+'"><h5>'+nomes[j]+'<b>'+dj.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+(dj.toDateString()===hojeStr?' · hoje':'')+'</b></h5>';
      evsDoDia(dj).forEach(function(e){
        var hh=new Date(e.inicio).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
        h+='<div class="ev'+(e.tipo==='followup'?' f':'')+clsEv(e)+'" onclick="abrirEvento(\\''+e.id+'\\')"><b>'+tipoEvLabel(e)+'</b>'+esc(e.titulo)+' · '+hh+'</div>'});
      h+='</div>'}
    h+='</div>';
  }
  if(AG.modo==='dia'){
    var lista=evsDoDia(ref).sort(function(a,b){return a.inicio.localeCompare(b.inicio)});
    h+='<div class="card" style="max-width:560px">';
    if(!lista.length)h+='<div class="vazio">Nenhum compromisso neste dia. 🍃</div>';
    lista.forEach(function(e){
      var hh=new Date(e.inicio).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      h+='<div class="ev'+(e.tipo==='followup'?' f':'')+clsEv(e)+'" style="margin-bottom:10px" onclick="abrirEvento(\\''+e.id+'\\')"><b>'+hh+' · '+(e.tipo==='followup'?'Follow-up':tipoEvLabel(e)+' · '+esc(e.local||''))+'</b>'+esc(e.titulo)+(e.notas?'<div class="mini">'+esc(e.notas)+'</div>':'')+'</div>'});
    h+='</div>';
  }
  h+='<p class="mini" style="margin-top:12px"><span class="dotleg" style="background:var(--dourado)"></span>pendente · <span class="dotleg" style="background:var(--ok)"></span>realizada · <span class="dotleg" style="background:var(--erro)"></span>não compareceu · <span class="dotleg" style="background:var(--azul)"></span>follow-up · <span class="dotleg" style="background:var(--roxo)"></span>audiência · clique num evento para atualizar o status</p>';
  el.innerHTML=h;
}
// ---- Google Agenda: evento pré-preenchido (sem login, sem custo) ----
function gcalData(iso,mais){return new Date(new Date(iso).getTime()+(mais||0)).toISOString().replace(/[-:]/g,'').replace(/\\.\\d{3}/,'')}
function gcalUrl(titulo,inicio,local,notas,leadNome){
  var escr=(localStorage.getItem('crm_esc')||'').trim();
  var partes=[];
  if(escr)partes.push(escr);
  if(leadNome)partes.push(leadNome);
  var texto=(partes.length?partes.join(' <> ')+' — ':'')+titulo;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE'+
    '&text='+encodeURIComponent(texto)+
    '&dates='+gcalData(inicio,0)+'/'+gcalData(inicio,3600000)+
    (local?'&location='+encodeURIComponent(local):'')+
    '&details='+encodeURIComponent((notas?notas+'\\n\\n':'')+'Agendado pelo CRM HENRIQUECER');
}
function abrirNoGoogle(id){
  var e=evAchar(id);if(!e)return;
  var leadNome=(e.leads&&e.leads.nome)||'';
  window.open(gcalUrl(e.titulo,e.inicio,e.local,e.notas,leadNome),'_blank');
}
// =============== AUDIÊNCIAS: destaque no Painel, criar pela demanda, avisar o cliente ===============
var AUD={lista:[],avisados:{},ev:{}};
// o compromisso pode estar na Agenda (mês na tela), no bloco de audiências do Painel (90 dias) ou ter acabado de ser criado
function evAchar(id){return EVENTOS.find(function(x){return x.id===id})||AUD.lista.find(function(x){return x.id===id})||AUD.ev[id]||null}
function evAplicar(id,mud){[EVENTOS.find(function(x){return x.id===id}),AUD.lista.find(function(x){return x.id===id}),AUD.ev[id]].forEach(function(o){if(o)Object.assign(o,mud)})}
function evTirar(id){EVENTOS=EVENTOS.filter(function(x){return x.id!==id});AUD.lista=AUD.lista.filter(function(x){return x.id!==id});delete AUD.ev[id]}
function leadTemWhats(id){var l=LEADS.find(function(x){return x.id===id});return !!(l&&l.conversation_id&&l.conversations&&l.conversations.contato)}
function quandoFalta(dt){
  var h0=new Date();h0.setHours(0,0,0,0);var d0=new Date(dt);d0.setHours(0,0,0,0);
  var n=Math.round((d0.getTime()-h0.getTime())/86400000);
  return n<=0?'HOJE':n===1?'amanhã':'em '+n+' dias';
}
// Painel: as próximas audiências ficam no topo, pra nenhuma passar batida (olha 90 dias pra frente)
function carregarAudiencias(){
  var box=document.getElementById('audBox');if(!box)return;
  if(EU&&EU.acessos&&EU.acessos.agenda==='nao'&&!EU.admin){box.innerHTML='';return}
  var agora=new Date();var ini=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate()).toISOString(),fim=new Date(agora.getTime()+90*86400000).toISOString();
  api('/api/crm/eventos?de='+encodeURIComponent(ini)+'&ate='+encodeURIComponent(fim)).then(function(d){
    var bx=document.getElementById('audBox');if(!bx)return;
    var l=((d&&d.eventos)||[]).filter(function(e){return e.tipo==='audiencia'&&stEv(e)==='pendente'&&new Date(e.inicio).getTime()>=agora.getTime()-3600000});
    l.sort(function(a,b){return String(a.inicio)<String(b.inicio)?-1:1});
    AUD.lista=l;
    if(!l.length){bx.innerHTML='';return}
    var h='<div class="card audcard"><h3 class="cth">'+ic('scale',16)+'Próximas audiências <small class="mini" style="font-weight:500">'+l.length+(l.length===1?' marcada':' marcadas')+'</small></h3>';
    l.slice(0,5).forEach(function(e){
      var dt=new Date(e.inicio),falta=quandoFalta(dt),perto=falta==='HOJE'||falta==='amanhã';
      h+='<div class="meet audrow" onclick="abrirAudPainel(\\''+e.id+'\\')" title="Abrir a audiência">'+
        '<div class="dt"><b>'+dt.getDate()+'</b><small>'+dt.toLocaleDateString('pt-BR',{month:'short'}).replace('.','')+'</small></div>'+
        '<div style="flex:1;min-width:0"><b>'+esc(e.titulo)+'</b><div class="mini">'+dt.toLocaleDateString('pt-BR',{weekday:'long'})+' · '+dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+(e.local?' · '+esc(e.local):'')+((e.leads&&e.leads.nome)?' · '+esc(e.leads.nome):'')+'</div></div>'+
        '<span class="chip audq'+(perto?' perto':'')+'">'+falta+'</span></div>';
    });
    if(l.length>5)h+='<button class="btn ghost sm" style="margin-top:8px" onclick="irPara(\\'agenda\\')">Ver as '+l.length+' na Agenda</button>';
    bx.innerHTML=h+'</div>';
  }).catch(function(){});
}
function abrirAudPainel(id){
  var e=AUD.lista.find(function(x){return x.id===id});if(!e)return;
  AUD.ev[id]=e;evAplicar(id,e); // o bloco do Painel acabou de ser lido do servidor: vale ele
  // no Painel a lista de clientes pode não estar carregada ainda (é ela que diz se o cliente tem WhatsApp)
  if(LEADS.length)abrirEvento(id);else carregarLeads().then(function(){abrirEvento(id)}).catch(function(){abrirEvento(id)});
}
// Demanda → audiência: abre o agendamento já como audiência, com o cliente. A data e a hora ficam em branco de propósito:
// o prazo da demanda é um prazo interno, não a data da audiência — quem informa é o advogado.
function audienciaDaDemanda(id){
  var d=DEMANDAS.find(function(x){return x.id===id});if(!d)return;
  if(modalSujo()&&!confirm('Há alterações não salvas nesta demanda. Continuar sem salvar?'))return;
  var nomeLead=(d.leads&&d.leads.nome)||'';
  modalAgendar(d.lead_id||'',{tipo:'audiencia',titulo:'Audiência'+(nomeLead?' — '+nomeLead:''),notas:'Criada a partir da demanda: '+String(d.titulo||'')});
}
// Avisar o cliente do compromisso pelo WhatsApp do escritório (o advogado revisa o texto antes)
function textoAvisoEvento(e){
  var l=LEADS.find(function(x){return x.id===e.lead_id})||{};
  var nome=String(l.nome||(e.leads&&e.leads.nome)||'').trim().split(/\\s+/)[0]||'';
  var dt=new Date(e.inicio);
  var dia=dt.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}),hora=dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  var esc_=(localStorage.getItem('crm_esc')||'').trim();
  var oque=e.tipo==='audiencia'?'a sua audiência está marcada':'o nosso compromisso está marcado';
  return 'Olá'+(nome?', '+nome:'')+'! Tudo bem?\\n\\n'+
    'Passando pra avisar que '+oque+':\\n'+
    '*'+dia+', às '+hora+'*'+(e.local?'\\nLocal: '+String(e.local).trim():'')+'\\n\\n'+
    'Qualquer dúvida, é só responder por aqui.'+(esc_?'\\n\\n'+esc_:'');
}
function avisarEvento(id){
  var e=evAchar(id);if(!e||!e.lead_id)return;
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('chat')+' Avisar o cliente'+(e.tipo==='audiencia'?' da audiência':'')+'</h3>'+
   '<p class="mini">A mensagem sai agora pelo WhatsApp do escritório, como mensagem sua. Confira a data, a hora e o local, e edite à vontade antes de enviar.</p>'+
   '<label>Mensagem</label><textarea id="ae_tx" rows="9">'+esc(textoAvisoEvento(e))+'</textarea>'+
   '<div class="erroMsg" id="ae_err"></div>'+
   '<div class="duo" style="margin-top:10px"><button class="btn" id="ae_bt" onclick="enviarAvisoEvento(\\''+e.id+'\\')">Enviar pro cliente</button><button class="btn ghost" onclick="fecharModal()">Agora não</button></div>');
}
function enviarAvisoEvento(id){
  var e=evAchar(id);
  var tx=((document.getElementById('ae_tx')||{}).value||'').trim();
  var er=document.getElementById('ae_err'),bt=document.getElementById('ae_bt');
  if(!e||!e.lead_id){if(er)er.textContent='Não encontrei mais este compromisso. Feche esta janela e abra o compromisso de novo.';return}
  if(!tx){if(er)er.textContent='Escreva a mensagem.';return}
  if(bt){if(bt.disabled)return;bt.disabled=true;bt.textContent='Enviando…'}
  api('/api/crm/leads/'+e.lead_id+'/responder',{method:'POST',body:JSON.stringify({texto:tx})})
    .then(function(){
      AUD.avisados[id]=true;fecharModal();toast('Cliente avisado no WhatsApp ✓');
      // fica registrado no próprio compromisso (se não der pra gravar, o aviso já foi enviado do mesmo jeito)
      var agora=new Date();var marca='Cliente avisado pelo WhatsApp em '+agora.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' às '+agora.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.';
      var notas=(e.notas?String(e.notas).trim()+'\\n':'')+marca;
      api('/api/crm/eventos/'+id,{method:'PATCH',body:JSON.stringify({notas:notas})}).then(function(){evAplicar(id,{notas:notas});e.notas=notas}).catch(function(){});
    })
    .catch(function(err){if(bt){bt.disabled=false;bt.textContent='Enviar pro cliente'}if(er)er.textContent=err.message});
}
function modalAgendar(leadId,pre){
  var opts='<option value="">— sem vínculo —</option>'+LEADS.map(function(l){
    return '<option value="'+l.id+'"'+(l.id===leadId?' selected':'')+'>'+esc(l.nome||'(sem nome)')+'</option>'}).join('');
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Agendar</h3>'+
  '<label>Tipo</label><select id="a_tipo"><option value="reuniao">Reunião</option><option value="audiencia">⚖️ Audiência</option><option value="followup">Follow-up (lembrete)</option></select>'+
  '<label>Título *</label><input id="a_tit" placeholder="Reunião com João Pereira"/>'+
  '<label>Lead</label><select id="a_lead">'+opts+'</select>'+
  '<div class="duo"><div><label>Data *</label><input id="a_data" type="date"/></div><div><label>Hora *</label><input id="a_hora" type="time"/></div></div>'+
  '<label>Local</label><input id="a_loc" list="a_locs" value="Meet" maxlength="160" placeholder="Meet, presencial, fórum e vara…" onfocus="this.select()"/><datalist id="a_locs"><option>Meet</option><option>presencial</option><option>telefone</option><option>Fórum</option></datalist>'+
  '<label>Notas (cole o link do Meet aqui)</label><textarea id="a_notas" rows="2"></textarea>'+
  '<label class="pushl" style="margin-top:10px"><input type="checkbox" id="a_gcal"'+(localStorage.getItem('crm_gcal')==='1'?' checked':'')+'/> <span><b>📆 Mandar pro Google Agenda</b><small>Abre o Google Agenda com o compromisso pronto — é só clicar em Salvar lá</small></span></label>'+
  '<div class="erroMsg" id="a_erro"></div><button class="btn" style="width:100%;margin-top:12px" onclick="salvarEvento()">Salvar</button>';
  abrirModal(h);
  if(pre){
    var g=function(i){return document.getElementById(i)};
    if(pre.tipo&&g('a_tipo'))g('a_tipo').value=pre.tipo;
    if(pre.titulo&&g('a_tit'))g('a_tit').value=pre.titulo;
    if(pre.notas&&g('a_notas'))g('a_notas').value=pre.notas;
    if(pre.tipo==='audiencia'&&g('a_loc'))g('a_loc').value='';
    modalBase();
  }
}
function salvarEvento(){
  var data=document.getElementById('a_data').value,hora=document.getElementById('a_hora').value;
  var tit=document.getElementById('a_tit').value.trim();
  if(!tit||!data||!hora){document.getElementById('a_erro').textContent='Preencha título, data e hora.';return}
  var body={tipo:document.getElementById('a_tipo').value,titulo:tit,lead_id:document.getElementById('a_lead').value||null,
    inicio:new Date(data+'T'+hora).toISOString(),local:document.getElementById('a_loc').value.trim().slice(0,160),notas:document.getElementById('a_notas').value};
  var gc=document.getElementById('a_gcal');
  var mandarGcal=!!(gc&&gc.checked);
  localStorage.setItem('crm_gcal',mandarGcal?'1':'0');
  // a aba do Google precisa abrir AINDA no clique (senão o bloqueador de
  // pop-up derruba) — abrimos vazia agora e apontamos a URL depois de salvar
  var abaGoogle=null;
  if(mandarGcal){try{abaGoogle=window.open('','_blank')}catch(e){abaGoogle=null}}
  api('/api/crm/eventos',{method:'POST',body:JSON.stringify(body)})
    .then(function(d){fecharModal();toast('Compromisso salvo');
      var novo=d&&d.evento;
      if(mandarGcal){
        var ld=LEADS.find(function(x){return x.id===body.lead_id});
        var url=gcalUrl(tit,body.inicio,body.local,body.notas,(ld&&ld.nome)||'');
        if(abaGoogle)abaGoogle.location=url;else window.open(url,'_blank');
      }
      if(CASO)abrirCaso(CASO.lead.id);else renderAgenda();
      carregarAudiencias();
      // audiência com cliente que tem WhatsApp: já oferece avisar (o advogado confere o texto e decide)
      if(novo&&novo.id&&body.tipo==='audiencia'&&body.lead_id&&leadTemWhats(body.lead_id)&&podeConv()){
        AUD.ev[novo.id]=novo;
        setTimeout(function(){avisarEvento(novo.id)},350);
      }})
    .catch(function(e){if(abaGoogle)try{abaGoogle.close()}catch(e2){}
      document.getElementById('a_erro').textContent='Erro: '+e.message});
}
function abrirEvento(id){
  var e=evAchar(id);if(!e)return;
  var dt=new Date(e.inicio);var s=stEv(e);
  var rot={pendente:'Pendente',realizada:'Realizada',nao_compareceu:'Não compareceu'};
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+tipoEvLabel(e)+'</h3>'+
  '<p><b>'+esc(e.titulo)+'</b><br/><span class="mini">'+dt.toLocaleString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' · '+esc(e.local||'')+' · status: <b>'+rot[s]+'</b></span></p>'+
  (e.notas?'<p class="mini">'+esc(e.notas)+'</p>':'')+
  '<div class="duo">'+
  '<button class="btn ghost sm" onclick="modalEditarEvento(\\''+e.id+'\\')">Editar</button>'+
  '<button class="btn ghost sm" title="Abre o Google Agenda com este compromisso pronto" onclick="abrirNoGoogle(\\''+e.id+'\\')">'+ic('cal',13)+' Google</button>'+
  (e.tipo!=='followup'&&e.lead_id&&leadTemWhats(e.lead_id)&&podeConv()?'<button class="btn ghost sm" id="evAvisar" title="Manda a data, a hora e o local pro WhatsApp do cliente — você revisa o texto antes" onclick="avisarEvento(\\''+e.id+'\\')">'+ic('chat',13)+(AUD.avisados[e.id]||/Cliente avisado pelo WhatsApp/.test(String(e.notas||''))?' Avisar de novo':' Avisar cliente')+'</button>':'')+
  (s==='pendente'?'<button class="btn ghost sm" title="Empurra o compromisso em 24 horas" onclick="adiarEvento(\\''+e.id+'\\')">+1 dia</button>':'')+
  (s!=='realizada'?'<button class="btn sm" onclick="marcarEvento(\\''+e.id+'\\',\\'realizada\\')">Realizada</button>':'')+
  (e.tipo!=='followup'&&s!=='nao_compareceu'?'<button class="btn ghost sm" onclick="marcarEvento(\\''+e.id+'\\',\\'nao_compareceu\\')">Não compareceu</button>':'')+
  (s!=='pendente'?'<button class="btn ghost sm" onclick="marcarEvento(\\''+e.id+'\\',\\'pendente\\')">Reabrir</button>':'')+
  '<button class="btn danger sm" onclick="excluirEvento(\\''+e.id+'\\')">Excluir</button></div>';
  abrirModal(h);
}
function modalEditarEvento(id){
  var e=evAchar(id);if(!e)return;
  var dt=new Date(e.inicio);
  var pad=function(n){return (n<10?'0':'')+n};
  var vd=dt.getFullYear()+'-'+pad(dt.getMonth()+1)+'-'+pad(dt.getDate());
  var vh=pad(dt.getHours())+':'+pad(dt.getMinutes());
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Editar compromisso</h3>'+
  '<label>Título</label><input id="ee_tit" value="'+esc(e.titulo)+'"/>'+
  '<div class="duo"><div><label>Data</label><input id="ee_data" type="date" value="'+vd+'"/></div>'+
  '<div><label>Hora</label><input id="ee_hora" type="time" value="'+vh+'"/></div></div>'+
  '<label>Local</label><input id="ee_loc" list="ee_locs" maxlength="160" value="'+esc(e.local||'')+'"/><datalist id="ee_locs"><option>Meet</option><option>presencial</option><option>telefone</option><option>Fórum</option></datalist>'+
  '<label>Notas</label><textarea id="ee_notas" rows="2">'+esc(e.notas||'')+'</textarea>'+
  '<div class="erroMsg" id="ee_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarEdicaoEvento(\\''+e.id+'\\')">Salvar alterações</button>';
  abrirModal(h);
}
function salvarEdicaoEvento(id){
  var data=(document.getElementById('ee_data')||{}).value,hora=(document.getElementById('ee_hora')||{}).value;
  var tit=((document.getElementById('ee_tit')||{}).value||'').trim();
  var er=document.getElementById('ee_erro');
  if(!tit||!data||!hora){if(er)er.textContent='Preencha título, data e hora.';return}
  var mud={titulo:tit,inicio:new Date(data+'T'+hora).toISOString(),local:(document.getElementById('ee_loc')||{}).value,notas:(document.getElementById('ee_notas')||{}).value};
  api('/api/crm/eventos/'+id,{method:'PATCH',body:JSON.stringify(mud)})
    .then(function(){evAplicar(id,mud);fecharModal();renderAgenda();carregarAudiencias();toast('Compromisso atualizado')})
    .catch(function(e){if(er)er.textContent='Erro: '+e.message});
}
function marcarEvento(id,s){
  api('/api/crm/eventos/'+id,{method:'PATCH',body:JSON.stringify({status:s,concluido:s==='realizada'})}).then(function(){evAplicar(id,{status:s,concluido:s==='realizada'});fecharModal();renderAgenda();carregarAudiencias()}).catch(function(e){toast(e.message,'erro')});
}
function adiarEvento(id){
  var e=evAchar(id);if(!e)return;
  var novo=new Date(new Date(e.inicio).getTime()+86400000);
  api('/api/crm/eventos/'+id,{method:'PATCH',body:JSON.stringify({inicio:novo.toISOString()})})
    .then(function(){evAplicar(id,{inicio:novo.toISOString()});fecharModal();renderAgenda();carregarAudiencias();toast('Adiado pra '+novo.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}))})
    .catch(function(e2){toast(e2.message,'erro')});
}
function excluirEvento(id){
  if(!confirm('Excluir este compromisso?'))return;
  api('/api/crm/eventos/'+id,{method:'DELETE'}).then(function(){evTirar(id);fecharModal();renderAgenda();carregarAudiencias()}).catch(function(e){toast(e.message,'erro')});
}

// =============== DEMANDAS ===============
var DEMANDAS=[]; var DM={modo:'quadro',resp:'',minhas:false,d3:false,eu:'',admin:false};
// ---------- Demandas com dono: pra quem, grupos, quem vê, feita → conferida, histórico ----------
var TIME=[],GRUPOS=[],ENV_TMP=[],GRUPO_TMP='',LEADQ_SEL='';
function euId(){return DM.eu||(EU&&EU.id)||''}
function souCriador(d){return !!d.criado_por&&d.criado_por===euId()}
function envolvidosDe(d){return Array.isArray(d.envolvidos)?d.envolvidos:[]}
function paraConferir(d){return d.status==='feita'&&(souCriador(d)||(!d.criado_por&&DM.admin))}
function nomeTime(id){var m=TIME.find(function(x){return x.id===id});return m?String(m.nome||'').split(/\\s+/)[0]:''}
function carregarTime(){
  return Promise.all([api('/api/crm/time').catch(function(){return {membros:[]}}),api('/api/crm/grupos').catch(function(){return {grupos:[]}})])
    .then(function(r){TIME=r[0].membros||[];if(r[0].eu)DM.eu=r[0].eu;if(r[0].d3!==undefined)DM.d3=!!r[0].d3;if(r[0].admin!==undefined)DM.admin=!!r[0].admin;GRUPOS=r[1].grupos||[]});
}
function usaPraQuem(){return DM.d3&&TIME.length>1}
var PQ_RO=false;
function praQuemHtml(d){
  PQ_RO=false;
  if(usaPraQuem()&&d&&d.criado_por&&!souCriador(d)&&!DM.admin){
    // quem recebeu não muda pra quem vai nem quem vê: só quem passou (ou o administrador)
    PQ_RO=true;
    var nomes=envolvidosDe(d).map(nomeTime).filter(Boolean).join(', ')||d.responsavel||'—';
    return '<label>Com quem está</label><div class="pqro">'+esc(nomes)+' · '+(d.visibilidade==='envolvidos'?'só quem está nela vê':'todo o escritório vê')+'</div>';
  }
  if(!usaPraQuem())return '<label>Responsável</label><input id="d_resp" placeholder="Ex: Dra. Ana" value="'+esc(d?d.responsavel||'':'')+'"/>';
  var vis=d?(d.visibilidade||'todos'):'envolvidos';
  var h='<label>Pra quem</label><div class="pqwrap" id="d_pq"></div>';
  if(GRUPOS.length){
    h+='<div class="duo"><div><label>Ou um grupo</label><select id="d_grp" onchange="GRUPO_TMP=this.value;pintarPraQuem()"><option value="">— nenhum —</option>'+
      GRUPOS.map(function(g){return '<option value="'+g.id+'"'+(GRUPO_TMP===g.id?' selected':'')+'>'+esc(g.nome)+'</option>'}).join('')+'</select></div>';
  }else h+='<div class="duo"><div><label>Grupo</label><button class="btn ghost sm" style="width:100%" onclick="abrirGrupos()">+ Criar grupo</button></div>';
  h+='<div><label>Quem vê</label><select id="d_vis"><option value="envolvidos"'+(vis==='envolvidos'?' selected':'')+'>Só quem está nela</option><option value="todos"'+(vis==='todos'?' selected':'')+'>Todo o escritório</option></select></div></div>'+
    '<p class="mini" style="margin:4px 0 0">"Só quem está nela": quem passou, quem recebeu e o administrador. Quem você citar com @ nos comentários também passa a ver.</p>';
  if(d&&d.responsavel&&!envolvidosDe(d).length)h+='<p class="mini" style="margin:4px 0 0">Responsável anotado antes: <b>'+esc(d.responsavel)+'</b>. Marque a pessoa acima pra ela receber de verdade.</p>';
  return h;
}
function pintarPraQuem(){
  var el=document.getElementById('d_pq');if(!el)return;
  var doGrupo=[];
  if(GRUPO_TMP){var g=GRUPOS.find(function(x){return x.id===GRUPO_TMP});if(g&&Array.isArray(g.membros))doGrupo=g.membros}
  el.innerHTML=TIME.map(function(m){
    var on=ENV_TMP.indexOf(m.id)>-1||doGrupo.indexOf(m.id)>-1;
    var trav=doGrupo.indexOf(m.id)>-1;
    return '<button type="button" class="pq'+(on?' on':'')+'"'+(trav?' title="Faz parte do grupo escolhido"':'')+' onclick="alternarPq(\\''+m.id+'\\')">'+(on?ic('check',12)+' ':'')+esc(String(m.nome||'').split(/\\s+/).slice(0,2).join(' '))+(m.id===euId()?' (eu)':'')+'</button>';
  }).join('');
}
function alternarPq(id){var i=ENV_TMP.indexOf(id);if(i>-1)ENV_TMP.splice(i,1);else ENV_TMP.push(id);MODAL_MEXEU=true;pintarPraQuem()}
function camposPraQuem(body){
  if(PQ_RO)return body;
  if(!usaPraQuem()){var r=document.getElementById('d_resp');body.responsavel=r?r.value.trim():'';return body}
  body.envolvidos=ENV_TMP.slice();body.grupo_id=GRUPO_TMP||null;
  var v=document.getElementById('d_vis');body.visibilidade=v?v.value:'todos';
  return body;
}
// ---- busca de cliente: nome, telefone, nº do processo ou observações ----
function leadBuscaHtml(sel){
  LEADQ_SEL=sel||'';
  var l=sel?LEADS.find(function(x){return x.id===sel}):null;
  return '<label>Cliente / lead vinculado</label><div class="lqwrap"><input id="d_leadq" autocomplete="off" placeholder="Busque por nome, telefone, nº do processo ou observação" value="'+esc(l?(l.nome||''):'')+'" oninput="buscarLeadDem(this.value)" onfocus="buscarLeadDem(this.value)"/>'+
    '<input type="hidden" id="d_lead" value="'+esc(sel||'')+'"/><div id="d_leadr" class="lqres"></div></div>';
}
function procNum(l){var c=l&&l.crm_casos;if(Array.isArray(c))c=c[0];return c&&c.numero_processo?String(c.numero_processo):''}
function buscarLeadDem(q){
  var box=document.getElementById('d_leadr');if(!box)return;
  var hid=document.getElementById('d_lead');
  var t=normB(String(q||'').trim());
  if(!t){if(hid)hid.value='';box.innerHTML='';return}
  if(hid){var atual=LEADS.find(function(x){return x.id===hid.value});if(!atual||normB(atual.nome||'')!==t)hid.value=''}
  var dig=t.replace(/\\D/g,'');
  var res=LEADS.filter(function(l){
    var c=l.conversations||{};
    var tx=normB([l.nome,c.nome_contato,l.notas,l.resumo_caso,l.area_juridica].join(' '));
    if(tx.indexOf(t)>-1)return true;
    if(dig.length>=4){var tel=String(c.contato||l.telefone||'').replace(/\\D/g,'');var pr=procNum(l).replace(/\\D/g,'');if(tel.indexOf(dig)>-1||pr.indexOf(dig)>-1)return true}
    return false;
  }).slice(0,8);
  if(!res.length){box.innerHTML='<div class="lqvz">Ninguém com "'+esc(q)+'". Tente o telefone, o nº do processo ou outro nome.</div>';return}
  box.innerHTML=res.map(function(l){
    var c=l.conversations||{};var extra=[];
    if(c.nome_contato&&normB(c.nome_contato)!==normB(l.nome||''))extra.push('WhatsApp: '+c.nome_contato);
    if(procNum(l))extra.push('Proc. '+procNum(l));
    else if(c.contato)extra.push(String(c.contato).replace(/@.*/,''));
    return '<button type="button" onclick="escolherLeadDem(\\''+l.id+'\\')"><b>'+esc(l.nome||'(sem nome)')+'</b>'+(extra.length?'<small>'+esc(extra.join(' · '))+'</small>':'')+'</button>';
  }).join('');
}
function escolherLeadDem(id){
  var l=LEADS.find(function(x){return x.id===id});if(!l)return;
  document.getElementById('d_lead').value=id;document.getElementById('d_leadq').value=l.nome||'';
  document.getElementById('d_leadr').innerHTML='';
}
// ---- anexo em comentário de demanda (PDF, imagem, Word, Excel — até 3 por comentário, 8 MB cada) ----
var CMT_ARQ=[],CMT_ENVIANDO=false,CMT_DEM='';
var CMT_EXT={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',doc:'application/msword',xls:'application/vnd.ms-excel',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
var CMT_TIPOS={'image/jpeg':1,'image/png':1,'image/webp':1,'application/pdf':1,'application/msword':1,'application/vnd.ms-excel':1,'application/vnd.openxmlformats-officedocument.wordprocessingml.document':1,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':1};
function tamArq(n){n=Number(n)||0;return n>=1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB'}
function pintarCmtArq(){
  var el=document.getElementById('cmtArqs');if(!el)return;
  el.innerHTML=CMT_ARQ.map(function(a,i){return '<span class="cmtchip">'+ic('clip',12)+'<span>'+esc(a.nome)+' · '+tamArq(a.tamanho)+'</span><button type="button" title="Tirar este arquivo" aria-label="Tirar este arquivo" onclick="CMT_ARQ.splice('+i+',1);pintarCmtArq()">×</button></span>'}).join('');
  el.classList.toggle('hidden',!CMT_ARQ.length);
}
function escolherCmtArq(inp){
  var fs=Array.prototype.slice.call(inp.files||[]);inp.value='';
  // alguns aparelhos não dizem o tipo do arquivo (Word antigo, por exemplo): vale a extensão; o servidor confere o conteúdo
  var tipoDe=function(f){return f.type||CMT_EXT[String(f.name||'').split('.').pop().toLowerCase()]||''};
  var ler=function(f){return new Promise(function(ok,falha){var r=new FileReader();r.onload=function(){ok({nome:f.name,mime:tipoDe(f),tamanho:f.size,b64:String(r.result).split(',')[1]||''})};r.onerror=function(){falha(new Error('não consegui ler o arquivo'))};r.readAsDataURL(f)})};
  var fila=Promise.resolve();
  fs.forEach(function(f){fila=fila.then(function(){
    if(CMT_ARQ.length>=3){toast('No máximo 3 arquivos por comentário','erro');return}
    if(!CMT_TIPOS[tipoDe(f)]){toast('"'+f.name+'": tipo não aceito. Envie PDF, imagem, Word ou Excel','erro');return}
    if(f.size>8*1024*1024){toast('"'+f.name+'" passa de 8 MB','erro');return}
    if(!f.size){toast('"'+f.name+'" está vazio','erro');return}
    return ler(f).then(function(a){CMT_ARQ.push(a);pintarCmtArq()});
  })});
  fila.catch(function(e){toast(e.message,'erro')});
}
function baixarAnexoCmt(cid,n,bt){
  if(bt){if(bt.disabled)return;bt.disabled=true}
  fetch('/api/crm/comentarios/'+encodeURIComponent(cid)+'/anexo/'+n,{headers:{'Authorization':'Bearer '+tk()}})
    .then(function(r){if(!r.ok)throw new Error(r.status===404?'arquivo não encontrado':'erro '+r.status);return r.blob()})
    .then(function(b){
      var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=(bt&&bt.dataset.nome)||'arquivo';
      document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},60000);
    })
    .catch(function(e){toast('Não consegui baixar: '+e.message,'erro')})
    .then(function(){if(bt)bt.disabled=false});
}
function anexosCmtHtml(c){
  if(!c.anexos||!c.anexos.length)return '';
  return '<div class="cmtanxs">'+c.anexos.slice(0,3).map(function(a,i){
    return '<button type="button" class="cmtanx" data-nome="'+esc(a.nome||'arquivo')+'" title="Baixar" onclick="baixarAnexoCmt(\\''+c.id+'\\','+i+',this)">'+ic('clip',13)+'<span>'+esc(a.nome||'arquivo')+'</span><small>'+tamArq(a.tamanho)+'</small></button>'}).join('')+'</div>';
}
// ---- histórico (linha do tempo) ----
function dtHist(iso){return new Date(iso).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})}
function histHtml(id){
  CMT_ARQ=[];CMT_ENVIANDO=false;CMT_DEM=id;
  return '<h3 class="dhtit">Histórico</h3><div id="dHist" class="mini">Carregando…</div>'+
    '<div id="cmtArqs" class="cmtarqs hidden"></div>'+
    '<div class="cmtform"><button type="button" class="bic cmtclip hidden" id="cmtClip" title="Anexar arquivo: PDF, imagem, Word ou Excel (até 3, 8 MB cada)" aria-label="Anexar arquivo" onclick="document.getElementById(\\'cmtFile\\').click()">'+ic('clip',16)+'</button>'+
    '<input type="file" id="cmtFile" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,application/pdf,image/jpeg,image/png,image/webp" onchange="escolherCmtArq(this)"/>'+
    '<input id="cmtTxt" placeholder="Comente aqui… quem está na demanda é avisado. Use @nome pra chamar mais alguém" onkeydown="if(event.key===\\'Enter\\')comentarDem(\\''+id+'\\')"/>'+
    '<button class="btn sm" id="cmtBt" onclick="comentarDem(\\''+id+'\\')">Enviar</button></div>';
}
function carregarHist(id){
  api('/api/crm/demandas/'+id+'/historico').then(function(r){
    var box=document.getElementById('dHist');if(!box)return;
    var d=r.demanda||{};var it=[];
    if(!r.d3||!(r.eventos||[]).some(function(e){return e.tipo==='criada'}))
      it.push({em:d.created_at,tipo:'criada',autor:d.criado_por_nome||'',texto:'Demanda criada'+(d.responsavel?' · responsável: '+d.responsavel:'')});
    (r.eventos||[]).forEach(function(e){it.push({em:e.created_at,tipo:e.tipo,autor:e.autor_nome,texto:e.texto})});
    (r.comentarios||[]).forEach(function(c){it.push({em:c.created_at,tipo:'comentario',autor:c.autor,texto:c.texto,id:c.id,autor_id:c.autor_id,anexos:c.anexos})});
    var clip=document.getElementById('cmtClip');if(clip)clip.classList.toggle('hidden',!r.anexos);
    var fim=d.feita_em||d.concluida_em;
    if(d.prazo){
      var pz=String(d.prazo).slice(0,10);
      var venceu=(fim?String(fim).slice(0,10):hojeISOf())>pz;
      if(venceu)it.push({em:pz+'T23:59:00',tipo:'prazo_venceu',autor:'',texto:'Prazo venceu ('+pz.slice(8,10)+'/'+pz.slice(5,7)+')'});
    }
    it.sort(function(a,b){return String(a.em)<String(b.em)?-1:1});
    var res='';
    if(d.prazo&&fim){
      var dias=Math.round((new Date(String(fim).slice(0,10)+'T12:00:00')-new Date(String(d.prazo).slice(0,10)+'T12:00:00'))/86400000);
      res=dias>0?'<div class="dhres atr">'+ic('alerta',13)+' Feita '+dias+' dia'+(dias>1?'s':'')+' depois do prazo</div>':'<div class="dhres ok">'+ic('check',13)+' Feita dentro do prazo</div>';
    }else if(d.prazo&&String(d.prazo).slice(0,10)<hojeISOf()&&d.status!=='concluida'){
      res='<div class="dhres atr">'+ic('alerta',13)+' Prazo vencido e ainda não feita</div>';
    }
    box.innerHTML=res+'<div class="dhl">'+it.map(function(x){
      if(x.tipo==='comentario'){
        var meu=x.autor_id?x.autor_id===euId():false;
        var apaga=(meu||DM.admin)?'<button class="bico cmtx" title="Apagar comentário" onclick="apagarCmtDem(\\''+x.id+'\\',\\''+id+'\\')">'+ic('x',12)+'</button>':'';
        return '<div class="dhi c">'+apaga+'<i></i><div><b>'+esc(x.autor||'—')+'</b> <small>'+dtHist(x.em)+'</small><p>'+esc(x.texto)+'</p>'+anexosCmtHtml(x)+'</div></div>';
      }
      var cls=x.tipo==='prazo_venceu'?' v':(x.tipo==='feita'||x.tipo==='conferida'||x.tipo==='concluida'?' ok':(x.tipo==='devolvida'?' dv':''));
      var qdo=x.tipo==='prazo_venceu'?String(x.em).slice(8,10)+'/'+String(x.em).slice(5,7):dtHist(x.em);
      return '<div class="dhi'+cls+'"><i></i><div>'+(x.autor?'<b>'+esc(x.autor)+'</b> ':'')+esc(x.texto)+' <small>'+qdo+'</small></div></div>';
    }).join('')+'</div>'+(!r.d3?'<p class="mini" style="opacity:.7">O histórico completo (quem passou, quando mudou o prazo, quando foi feita) começa a ser gravado depois da atualização do banco.</p>':'');
  }).catch(function(e){var box=document.getElementById('dHist');if(box)box.innerHTML='<i>'+esc(e.message)+'</i>'});
}
function comentarDem(id){
  var inp=document.getElementById('cmtTxt');var t=(inp.value||'').trim();
  if((!t&&!CMT_ARQ.length)||CMT_ENVIANDO)return;
  var arqs=CMT_ARQ.map(function(a){return {nome:a.nome,mime:a.mime,b64:a.b64}});
  var bt=document.getElementById('cmtBt');
  // com arquivo o envio demora: trava o botão e só limpa o que foi digitado depois que o servidor confirmar
  if(arqs.length){CMT_ENVIANDO=true;if(bt){bt.disabled=true;bt.textContent='Enviando…'}}else inp.value='';
  var corpo={texto:t,demanda_id:id};if(arqs.length)corpo.anexos=arqs;
  api('/api/crm/comentarios',{method:'POST',body:JSON.stringify(corpo)})
    .then(function(){
      // a pessoa pode ter fechado esta demanda e aberto outra enquanto o arquivo subia: não mexe na janela da outra
      if(CMT_DEM!==id||!document.getElementById('dHist')){if(arqs.length)toast('Comentário com anexo enviado');return}
      if(arqs.length){var i2=document.getElementById('cmtTxt');if(i2)i2.value='';CMT_ARQ=[];pintarCmtArq()}carregarHist(id)})
    .catch(function(e){toast(e.message,'erro')})
    .then(function(){if(CMT_DEM!==id)return;CMT_ENVIANDO=false;var b2=document.getElementById('cmtBt');if(b2){b2.disabled=false;b2.textContent='Enviar'}});
}
function apagarCmtDem(cid,id){
  if(!confirm('Apagar este comentário?'))return;
  api('/api/crm/comentarios/'+encodeURIComponent(cid),{method:'DELETE'}).then(function(){carregarHist(id)}).catch(function(e){toast(e.message,'erro')});
}
// ---- feita / conferir / devolver ----
function aposMover(r,st){
  fecharModal();carregarDemandas();
  if(r&&r.status==='feita'&&st!=='feita'){
    toast('Marcada como feita. Foi pra quem passou conferir');
  }else if(r&&r.status==='concluida'&&st==='concluida')toast('Demanda encerrada');
}
function devolverDemanda(id){
  var m=prompt('O que precisa ajustar? (a pessoa recebe esse recado)');
  if(m===null)return;
  api('/api/crm/demandas/'+id,{method:'PATCH',body:JSON.stringify({status:'em_andamento',motivo:m})})
    .then(function(){fecharModal();carregarDemandas();toast('Devolvida pra ajustar')})
    .catch(function(e){toast(e.message,'erro')});
}
// ---- grupos de trabalho ----
function abrirGrupos(){
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('users')+' Grupos de trabalho</h3>'+
    '<p class="mini">Ex.: "Superendividamento" com o João e a Fábia. Na demanda, escolha o grupo e todo mundo dele recebe.</p><div id="grLista">';
  if(!GRUPOS.length)h+='<p class="mini" style="opacity:.7">Nenhum grupo ainda.</p>';
  GRUPOS.forEach(function(g){
    h+='<div class="grrow"><div><b>'+esc(g.nome)+'</b><small>'+esc((g.membros||[]).map(nomeTime).filter(Boolean).join(', ')||'—')+'</small></div>'+
      '<div style="display:flex;gap:4px"><button class="bico" title="Editar grupo" onclick="editarGrupo(\\''+g.id+'\\')">'+ic('pen',14)+'</button>'+
      '<button class="bico" title="Excluir grupo" onclick="excluirGrupo(\\''+g.id+'\\')">'+ic('x',14)+'</button></div></div>';
  });
  h+='</div><label>Novo grupo</label><input id="gr_nome" placeholder="Ex: Superendividamento"/><div class="pqwrap" id="gr_pq"></div>'+
    '<div class="erroMsg" id="gr_err"></div><button class="btn" id="gr_bt" style="width:100%;margin-top:10px" onclick="criarGrupo()">Criar grupo</button>';
  abrirModal(h);GR_TMP=[];GR_EDIT='';pintarGrPq();
}
var GR_TMP=[],GR_EDIT='';
function editarGrupo(id){
  var g=GRUPOS.find(function(x){return x.id===id});if(!g)return;
  GR_EDIT=id;GR_TMP=(g.membros||[]).slice();
  document.getElementById('gr_nome').value=g.nome||'';pintarGrPq();
  var bt=document.getElementById('gr_bt');if(bt)bt.textContent='Salvar grupo';
  document.getElementById('gr_nome').focus();
}
function pintarGrPq(){
  var el=document.getElementById('gr_pq');if(!el)return;
  el.innerHTML=TIME.map(function(m){var on=GR_TMP.indexOf(m.id)>-1;
    return '<button type="button" class="pq'+(on?' on':'')+'" onclick="alternarGr(\\''+m.id+'\\')">'+(on?ic('check',12)+' ':'')+esc(String(m.nome||'').split(/\\s+/).slice(0,2).join(' '))+'</button>'}).join('');
}
function alternarGr(id){var i=GR_TMP.indexOf(id);if(i>-1)GR_TMP.splice(i,1);else GR_TMP.push(id);pintarGrPq()}
function criarGrupo(){
  var n=(document.getElementById('gr_nome').value||'').trim();var er=document.getElementById('gr_err');
  if(!n){er.textContent='Dê um nome ao grupo.';return}
  if(!GR_TMP.length){er.textContent='Escolha pelo menos uma pessoa.';return}
  api(GR_EDIT?'/api/crm/grupos/'+GR_EDIT:'/api/crm/grupos',{method:GR_EDIT?'PATCH':'POST',body:JSON.stringify({nome:n,membros:GR_TMP})})
    .then(function(){return carregarTime()}).then(function(){toast(GR_EDIT?'Grupo salvo':'Grupo criado');abrirGrupos()})
    .catch(function(e){er.textContent=e.message});
}
function excluirGrupo(id){
  if(!confirm('Excluir este grupo? As demandas já passadas continuam com as pessoas.'))return;
  api('/api/crm/grupos/'+id,{method:'DELETE'}).then(function(){return carregarTime()}).then(abrirGrupos).catch(function(e){toast(e.message,'erro')});
}

var ST_DEM=[['a_fazer','A fazer'],['em_andamento','Em andamento'],['concluida','Concluídas']];
function stDemLabel(s){if(s==='feita')return 'Feita, aguardando conferência';var f=ST_DEM.filter(function(x){return x[0]===s});return f.length?f[0][1]:s}
function priW(d){var w={urgente:0,alta:1,normal:2,baixa:3};return w[d.prioridade]!==undefined?w[d.prioridade]:2}
function ehMeu(d){if(DM.d3&&(d.criado_por||envolvidosDe(d).length))return envolvidosDe(d).indexOf(euId())>-1||paraConferir(d);var n=normB((localStorage.getItem('crm_nome')||'').trim());if(!n)return true;var r=normB(String(d.responsavel||'').trim());return !!r&&(r===n||r.indexOf(n)>-1||n.indexOf(r)>-1)}
function passaDem(d){if(DM.resp&&d.responsavel!==DM.resp)return false;if(DM.minhas&&!ehMeu(d))return false;return true}
function carregarDemandas(){
  var el=document.getElementById('vw-demandas');
  el.innerHTML=skl();
  Promise.all([api('/api/crm/demandas'),LEADS.length?Promise.resolve({leads:LEADS}):api('/api/crm/leads'),carregarTime().catch(function(){})])
    .then(function(r){DEMANDAS=r[0].demandas||[];DM.d3=!!r[0].d3;if(r[0].eu)DM.eu=r[0].eu;DM.admin=!!r[0].admin;LEADS=r[1].leads||LEADS;renderDemandas()})
    .catch(function(e){el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function przInfo(d){
  if(!d.prazo)return null;
  var hoje=new Date();hoje.setHours(0,0,0,0);
  var p=new Date(String(d.prazo).slice(0,10)+'T12:00:00');p.setHours(0,0,0,0);
  var diff=Math.round((p-hoje)/86400000);
  var rot=p.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
  if(d.status==='concluida'||d.status==='feita')return {cls:'',txt:rot};
  if(diff<0)return {cls:' atr',txt:rot+' · atrasada'};
  if(diff===0)return {cls:' hj',txt:'vence hoje'};
  if(diff===1)return {cls:' hj',txt:'vence amanhã'};
  return {cls:'',txt:rot};
}
function ordDemanda(a,b){
  var pa=a.prazo?String(a.prazo).slice(0,10):'9999-12-31';
  var pb=b.prazo?String(b.prazo).slice(0,10):'9999-12-31';
  if(pa!==pb)return pa<pb?-1:1;
  return priW(a)-priW(b);
}
// ---- visão "Por dia" (o que eu faço AGORA?) ----
function dataISOdias(n){var d=new Date(Date.now()+n*86400000);var p=function(x){return(x<10?'0':'')+x};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function colDia(d){
  if(d.status==='feita'){if(paraConferir(d))return 'hoje';return String(d.feita_em||'').slice(0,10)===hojeISOf()?'feitohoje':null}
  if(d.status==='concluida')return String(d.concluida_em||'').slice(0,10)===hojeISOf()?'feitohoje':null;
  if(!d.prazo)return 'semprazo';
  var p=String(d.prazo).slice(0,10),hj=hojeISOf();
  if(p<hj)return 'atrasadas';
  if(p===hj)return 'hoje';
  return 'proximos';
}
function soltarDemandaDia(ev,colEl){
  ev.preventDefault();colEl.classList.remove('drag');
  var id=ev.dataTransfer.getData('text');var alvo=colEl.dataset.dia;
  var d=DEMANDAS.find(function(x){return x.id===id});
  if(!d||colDia(d)===alvo)return;
  var body=null;
  if(alvo==='hoje')body={prazo:hojeISOf()};
  else if(alvo==='proximos')body={prazo:dataISOdias(1)};
  else if(alvo==='semprazo')body={prazo:''};
  else if(alvo==='feitohoje')body={status:'concluida'};
  else {toast('Ninguém quer ir pra Atrasadas 😅 — arraste pra Hoje ou Próximos dias.','erro');return}
  if(alvo!=='feitohoje'&&d.status==='concluida')body.status='a_fazer';
  api('/api/crm/demandas/'+id,{method:'PATCH',body:JSON.stringify(body)})
    .then(function(r){if(r&&r.status==='feita'&&body.status)toast('Marcada como feita. Foi pra quem passou conferir');carregarDemandas()})
    .catch(function(e){toast(e.message,'erro')});
}
function colQ(d){var s=d.status||'a_fazer';if(s==='feita')return paraConferir(d)?'conferir':'concluida';return s}
function cardDemanda(d){
  var pi=przInfo(d);
  var atras=pi&&pi.cls===' atr';
  var pri=(d.prioridade&&d.prioridade!=='normal')?' pri-'+d.prioridade:'';
  var h='<div class="leadc'+(atras?' atrasada':'')+((d.status==='concluida'||(d.status==='feita'&&!paraConferir(d)))?' feita':'')+pri+'" draggable="true" ondragstart="event.dataTransfer.setData(\\'text\\','+JSON.stringify(d.id).replace(/"/g,'&quot;')+')" onclick="abrirDemanda(\\''+d.id+'\\')">';
  h+='<b>'+esc(d.titulo)+'</b>';
  var tags='';
  if(d.prioridade==='urgente')tags+='<span class="prib u">urgente</span>';
  else if(d.prioridade==='alta')tags+='<span class="prib a2">alta</span>';
  var ckL=Array.isArray(d.checklist)?d.checklist:[];
  if(ckL.length){var ckOk=ckL.filter(function(i){return i.ok}).length;tags+='<span class="ckchip'+(ckOk===ckL.length?' full':'')+'">'+ckOk+'/'+ckL.length+'</span>';}
  if(d.status==='feita')tags+=paraConferir(d)?'<span class="prib cf">conferir</span>':'<span class="prib ag">aguardando conferência</span>';
  if(d.visibilidade==='envolvidos')tags+='<span class="lockb" title="Só quem está na demanda vê">'+ic('lock',10)+'</span>';
  if(d.responsavel)tags+='<span class="resp">'+esc(d.responsavel)+'</span>';
  if(d.criado_por_nome&&d.criado_por&&!souCriador(d))tags+='<span class="deb">de '+esc(String(d.criado_por_nome).split(/\\s+/)[0])+'</span>';
  if(d.leads&&d.leads.nome)tags+='<span class="a">'+esc(d.leads.nome)+'</span>';
  if(tags)h+='<br/>'+tags;
  if(pi)h+='<br/><span class="prz'+pi.cls+'">'+esc(pi.txt)+'</span>';
  if(d.recorrencia)h+=(pi?'':'<br/>')+'<span class="recb">↻ '+(d.recorrencia==='semanal'?'toda semana':'todo mês')+'</span>';
  if(d.descricao)h+='<div class="m">'+esc(String(d.descricao).slice(0,80))+'</div>';
  return h+'</div>';
}
function renderDemandas(){
  var el=document.getElementById('vw-demandas'),h='';
  var atrasadas=DEMANDAS.filter(function(d){var p=przInfo(d);return p&&p.cls===' atr'}).length;
  var pend=DEMANDAS.filter(function(d){return d.status!=='concluida'&&(d.status!=='feita'||paraConferir(d))}).length;
  var aConf=DEMANDAS.filter(paraConferir).length;
  var resps={};DEMANDAS.forEach(function(d){if(d.responsavel)resps[d.responsavel]=1});
  h+='<div class="row"><h2>Demandas</h2><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'+
     '<div class="vsw"><button class="'+(DM.modo==='quadro'?'on':'')+'" onclick="DM.modo=\\'quadro\\';renderDemandas()">Quadro</button>'+
     '<button class="'+(DM.modo==='dia'?'on':'')+'" onclick="DM.modo=\\'dia\\';renderDemandas()">Por dia</button>'+
     '<button class="'+(DM.modo==='lista'?'on':'')+'" onclick="DM.modo=\\'lista\\';renderDemandas()">Lista</button></div>'+
     (Object.keys(resps).length?'<select style="max-width:160px" onchange="DM.resp=this.value;renderDemandas()"><option value="">Toda a equipe</option>'+
       Object.keys(resps).map(function(r){return '<option'+(DM.resp===r?' selected':'')+'>'+esc(r)+'</option>'}).join('')+'</select>':'')+
     '<button class="btn sm '+(DM.minhas?'':'ghost ')+'" title="Só as demandas que estão com você (e as que você precisa conferir)" onclick="DM.minhas=!DM.minhas;renderDemandas()">Minhas</button>'+
     (usaPraQuem()?'<button class="btn ghost sm" title="Grupos de pessoas pra passar demandas de uma vez" onclick="abrirGrupos()">'+ic('users',14)+' Grupos</button>':'')+
     '<button class="btn ghost sm" title="Passo a passo padrão por tipo de caso" onclick="abrirRotinas()">Rotinas</button>'+
     '<button class="btn" onclick="modalNovaDemanda()">+ Nova demanda</button></div></div>';
  h+='<div class="row" style="margin-top:-6px"><div style="display:flex;gap:8px;flex-wrap:wrap">'+
     '<span class="chip">'+pend+' pendente(s)</span>'+
     (atrasadas?'<span class="chip" style="border-color:rgba(255,107,94,.5);color:var(--erro)">'+atrasadas+' atrasada(s)</span>':'')+
     (aConf?'<span class="chip" style="border-color:rgba(232,184,75,.5);color:var(--dourado)">'+aConf+' pra você conferir</span>':'')+
     '</div></div>';
  if(DM.modo==='quadro'){
    h+='<div class="kb">';
    var colsQ=ST_DEM.slice();
    if(DEMANDAS.some(function(d){return passaDem(d)&&colQ(d)==='conferir'}))colsQ.splice(2,0,['conferir','Para conferir']);
    colsQ.forEach(function(st){
      var lista=DEMANDAS.filter(function(d){return passaDem(d)&&colQ(d)===st[0]}).sort(ordDemanda);
      h+='<div class="col" style="min-width:250px;flex:1" data-st="'+st[0]+'" ondragover="event.preventDefault();this.classList.add(\\'drag\\')" ondragleave="this.classList.remove(\\'drag\\')" ondrop="soltarDemanda(event,this)">';
      h+='<h4><b>'+st[1]+'</b><span class="ct">'+lista.length+'</span></h4>';
      if(!lista.length)h+='<div class="colvz">'+(st[0]==='a_fazer'?'Nenhuma demanda a fazer<small>Crie em + Nova demanda</small>':(st[0]==='em_andamento'?'Nada em andamento<small>Arraste uma demanda pra cá ao começar</small>':(st[0]==='conferir'?'Nada pra conferir':'Nada concluído ainda<small>Arraste pra cá ao terminar</small>')))+'</div>';
      lista.forEach(function(d){h+=cardDemanda(d)});
      h+='</div>'});
    h+='</div><p class="mini">Arraste as demandas entre as colunas. Vencidas ficam em vermelho e no topo. Clique numa demanda para editar.</p>';
  }else if(DM.modo==='dia'){
    var COLS_DIA=[['atrasadas','🔥 Atrasadas'],['hoje','Hoje'],['proximos','Próximos dias'],['semprazo','Sem prazo'],['feitohoje','✓ Concluídas hoje']];
    h+='<div class="kb">';
    COLS_DIA.forEach(function(cd){
      var lista=DEMANDAS.filter(function(d){return passaDem(d)&&colDia(d)===cd[0]}).sort(ordDemanda);
      h+='<div class="col" data-dia="'+cd[0]+'" ondragover="event.preventDefault();this.classList.add(\\'drag\\')" ondragleave="this.classList.remove(\\'drag\\')" ondrop="soltarDemandaDia(event,this)">';
      h+='<h4><b'+(cd[0]==='atrasadas'&&lista.length?' style="color:var(--erro)"':(cd[0]==='feitohoje'&&lista.length?' style="color:var(--ok)"':''))+'>'+cd[1]+'</b><span class="ct">'+lista.length+'</span></h4>';
      if(!lista.length)h+='<div class="mini" style="padding:4px 4px 8px;opacity:.6">Nada por aqui 🍃</div>';
      lista.forEach(function(d){h+=cardDemanda(d)});
      h+='</div>'});
    h+='</div><p class="mini">A visão de quem pergunta "o que eu faço agora?". Arraste pra <b>Hoje</b>, <b>Próximos dias</b> ou <b>Concluídas</b> — o prazo se ajusta sozinho.</p>';
  }else{
    var lista=DEMANDAS.filter(passaDem).sort(function(a,b){
      var ca=colQ(a)==='concluida'?1:0, cb=colQ(b)==='concluida'?1:0;
      if(ca!==cb)return ca-cb;
      return ordDemanda(a,b)});
    h+='<div class="twrap"><table><thead><tr><th>Demanda</th><th>Responsável</th><th>Lead</th><th>Prazo</th><th>Status</th></tr></thead><tbody>';
    if(!lista.length)h+='<tr><td colspan="5">'+vz('Nenhuma demanda ainda','Organize as tarefas do escritório aqui — clique em + Nova demanda pra começar.')+'</td></tr>';
    lista.forEach(function(d){
      var pi=przInfo(d);
      h+='<tr onclick="abrirDemanda(\\''+d.id+'\\')"><td><b>'+esc(d.titulo)+'</b>'+(d.descricao?'<div class="mini">'+esc(String(d.descricao).slice(0,90))+'</div>':'')+'</td>'+
         '<td>'+esc(d.responsavel||'—')+'</td><td>'+esc((d.leads&&d.leads.nome)||'—')+'</td>'+
         '<td>'+(pi?'<span class="prz'+pi.cls+'" style="margin-top:0">'+esc(pi.txt)+'</span>':'—')+'</td>'+
         '<td><span class="st'+(d.status==='concluida'?' fechado':(d.status==='em_andamento'||d.status==='feita'?' reuniao':''))+'">'+(paraConferir(d)?'Pra você conferir':stDemLabel(d.status))+'</span></td></tr>'});
    h+='</tbody></table></div>';
  }
  el.innerHTML=h;
  // veio de um aviso de menção? abre a demanda citada
  if(DEM_ABRIR){var dAbrir=DEM_ABRIR;DEM_ABRIR=null;abrirDemanda(dAbrir)}
}
function soltarDemanda(ev,colEl){
  ev.preventDefault();colEl.classList.remove('drag');
  var id=ev.dataTransfer.getData('text');var st=colEl.dataset.st;
  var d=DEMANDAS.find(function(x){return x.id===id});
  if(!d||colQ(d)===st)return;
  if(st==='conferir')st='concluida';
  api('/api/crm/demandas/'+id,{method:'PATCH',body:JSON.stringify({status:st})})
    .then(function(r){if(r&&r.status==='feita'&&st==='concluida')toast('Marcada como feita. Foi pra quem passou conferir');carregarDemandas()})
    .catch(function(e){toast(e.message,'erro')});
}
var MOVS_CASO=[];
// ---------- 📄 modelos de documento preenchidos com os dados do caso ----------
function dadosDoc(){
  var d=CASO||{};var l=d.lead||{};var c=l.conversations||{};var f=(d.fechamentos||[])[0]||{};var meta=d.caso||{};
  var esc_=function(x){return String(x||'')};
  return {
    escr:esc_(localStorage.getItem('crm_esc')||'______________________________'),
    adv:esc_((meta.responsavel)||localStorage.getItem('crm_nome')||'______________________________'),
    cliente:esc_(l.nome||'______________________________'),
    contato:esc_(c.contato||'____________________'),
    area:esc_(l.area_juridica||'____________________'),
    processo:esc_(meta.numero_processo||'____________________'),
    hi:f.honorario_inicial?brl(f.honorario_inicial):'R$ __________',
    parcelas:esc_(f.parcelas||'__________'),
    hf:f.honorario_final_estimado?brl(f.honorario_final_estimado):null,
    hoje:new Date().toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'})
  };
}
var LACUNA='______________________________';
function gerarDoc(tipo){
  var D=dadosDoc();var titulo='';var corpo='';
  if(tipo==='procuracao'){
    titulo='PROCURAÇÃO AD JUDICIA ET EXTRA';
    corpo='OUTORGANTE: '+D.cliente+', nacionalidade ____________, estado civil ____________, profissão ____________, portador(a) do RG nº ____________ e CPF nº ____________, residente e domiciliado(a) em '+LACUNA+', telefone '+D.contato+'.\\n\\n'+
    'OUTORGADO(A): '+D.adv+', inscrito(a) na OAB sob o nº ____________, com escritório profissional ('+D.escr+') em '+LACUNA+'.\\n\\n'+
    'PODERES: Por este instrumento particular de procuração, o(a) outorgante nomeia e constitui o(a) outorgado(a) como seu(sua) procurador(a), outorgando-lhe os poderes das cláusulas ad judicia et extra (art. 105 do CPC), para o foro em geral, podendo propor as ações que julgar convenientes, defender os interesses do(a) outorgante em qualquer juízo, instância ou tribunal, especialmente no que se refere a: '+D.area+(D.processo.indexOf('_')!==0?' (processo nº '+D.processo+')':'')+', podendo ainda receber citação, confessar, reconhecer a procedência do pedido, transigir, desistir, renunciar ao direito sobre o qual se funda a ação, receber, dar quitação, firmar compromisso, assinar declaração de hipossuficiência econômica e substabelecer esta com ou sem reserva de poderes.\\n\\n'+
    LACUNA.slice(0,20)+', '+D.hoje+'.\\n\\n\\n_____________________________________\\n'+D.cliente+'\\nOUTORGANTE';
  }else if(tipo==='contrato'){
    titulo='CONTRATO DE HONORÁRIOS ADVOCATÍCIOS';
    corpo='CONTRATANTE: '+D.cliente+', portador(a) do CPF nº ____________, telefone '+D.contato+', residente e domiciliado(a) em '+LACUNA+'.\\n\\n'+
    'CONTRATADO(A): '+D.adv+' ('+D.escr+'), inscrito(a) na OAB sob o nº ____________.\\n\\n'+
    'CLÁUSULA 1ª — DO OBJETO. O presente contrato tem por objeto a prestação de serviços advocatícios na área de '+D.area+(D.processo.indexOf('_')!==0?', referente ao processo nº '+D.processo:'')+', compreendendo o acompanhamento administrativo e/ou judicial até decisão final.\\n\\n'+
    'CLÁUSULA 2ª — DOS HONORÁRIOS. Pelos serviços contratados, o(a) CONTRATANTE pagará honorários iniciais de '+D.hi+(D.parcelas.indexOf('_')!==0?' ('+D.parcelas+')':'')+(D.hf?', além de honorários de êxito estimados em '+D.hf+' ao final da demanda':'')+'.\\n\\n'+
    'CLÁUSULA 3ª — DAS OBRIGAÇÕES. O(A) CONTRATADO(A) empregará toda a diligência profissional na condução da causa, mantendo o(a) CONTRATANTE informado(a); o(a) CONTRATANTE fornecerá documentos e informações verdadeiras necessárias à defesa dos seus interesses.\\n\\n'+
    'CLÁUSULA 4ª — DA RESCISÃO. Em caso de revogação do mandato sem justa causa, serão devidos os honorários proporcionais ao trabalho realizado.\\n\\n'+
    'E por estarem justos e contratados, firmam o presente em duas vias de igual teor.\\n\\n'+
    LACUNA.slice(0,20)+', '+D.hoje+'.\\n\\n\\n_____________________________________\\n'+D.cliente+'\\nCONTRATANTE\\n\\n\\n_____________________________________\\n'+D.adv+'\\nCONTRATADO(A)';
  }else{
    titulo='DECLARAÇÃO DE HIPOSSUFICIÊNCIA ECONÔMICA';
    corpo='Eu, '+D.cliente+', nacionalidade ____________, estado civil ____________, profissão ____________, portador(a) do RG nº ____________ e CPF nº ____________, residente e domiciliado(a) em '+LACUNA+', DECLARO, sob as penas da lei e nos termos do art. 98 e seguintes do Código de Processo Civil, que não possuo condições financeiras de arcar com as custas, despesas processuais e honorários advocatícios sem prejuízo do meu sustento e de minha família, razão pela qual requeiro os benefícios da JUSTIÇA GRATUITA.\\n\\n'+
    'Por ser expressão da verdade, firmo a presente declaração.\\n\\n'+
    LACUNA.slice(0,20)+', '+D.hoje+'.\\n\\n\\n_____________________________________\\n'+D.cliente;
  }
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('doc')+' '+titulo.charAt(0)+titulo.slice(1).toLowerCase()+'</h3>'+
    '<p class="mini">Minuta gerada com os dados do caso — modelo de uso livre, no padrão do mercado. Os espaços (______) são pra completar, e a revisão e adequação do teor final são responsabilidade do(a) advogado(a) que assina. Nada aqui é parecer jurídico.</p>'+
    '<textarea id="docTx" rows="14" style="font-size:12.5px;line-height:1.55">'+esc(corpo)+'</textarea>'+
    '<div style="display:flex;gap:8px;margin-top:10px">'+
    '<button class="btn" style="flex:1" onclick="copiarDoc(this)">Copiar texto</button>'+
    '<button class="btn ghost" style="flex:1" onclick="imprimirDoc(\\''+tipo+'\\')">Imprimir</button></div>');
  window.__docTitulo=titulo;
}
function copiarDoc(bt){
  var t=document.getElementById('docTx');if(!t)return;
  t.select();try{navigator.clipboard.writeText(t.value)}catch(e){document.execCommand('copy')}
  bt.textContent='✓ Copiado!';setTimeout(function(){bt.textContent='Copiar texto'},1500);
}
function imprimirDoc(){
  var t=document.getElementById('docTx');if(!t)return;
  var w=window.open('','_blank');if(!w){toast('Libere pop-ups pra imprimir.','erro');return}
  var titulo=window.__docTitulo||'Documento';
  w.document.write('<html><head><title>'+esc(titulo)+'</title><style>body{font-family:Georgia,serif;max-width:720px;margin:48px auto;line-height:1.8;font-size:13.5pt;padding:0 32px}h1{font-size:15pt;text-align:center;letter-spacing:1px;margin-bottom:36px}pre{white-space:pre-wrap;font-family:inherit;text-align:justify}</style></head><body><h1>'+esc(titulo)+'</h1><pre>'+esc(t.value)+'</pre></body></html>');
  w.document.close();w.focus();setTimeout(function(){w.print()},300);
}
// ---------- Radar de Intimações (DJEN/CNJ por OAB) ----------
var INTIM={config:null,lista:[],naoLidas:0,pend:false,oabs:[],temOabs:false,maxOabs:3};
var UFS_BR=['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];
// ---------- Importar carteira: processos citados nas intimações ----------
var IMPP=[];
function importarProcessosIntim(){
  api('/api/crm/intimacoes/processos').then(function(d){
    IMPP=(d.processos||[]).map(function(p){return {processo:p.processo,tribunal:p.tribunal,qtd:p.qtd,ultima:p.ultima||'',sel:true,nome:''}});
    if(!IMPP.length){toast('Nenhum processo novo nas publicações — os que apareceram já estão vigiados.');return}
    var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Importar processos das intimações</h3>'+
      '<p class="mini" style="margin-top:-6px">Estes processos apareceram nas publicações da sua OAB e ainda não têm pasta no CRM. Cada um vira um caso com o radar de andamentos ligado. Dê o nome do cliente — dá pra renomear depois.</p>'+
      '<div style="display:flex;gap:8px;margin:4px 0 6px"><button class="btn ghost sm" onclick="IMPP.forEach(function(p){p.sel=true});if(MODAL_SUJO)MODAL_MEXEU=true;renderImp()">Marcar todos ('+IMPP.length+')</button><button class="btn ghost sm" onclick="IMPP.forEach(function(p){p.sel=false});if(MODAL_SUJO)MODAL_MEXEU=true;renderImp()">Desmarcar todos</button></div>'+
      '<div id="impLista" style="max-height:340px;overflow:auto"></div>'+
      '<div class="erroMsg" id="impErr"></div>'+
      '<button class="btn" style="width:100%;margin-top:12px" id="impBt" onclick="confirmarImportacao()">Criar casos e vigiar</button>';
    abrirModal(h);renderImp();
  }).catch(function(e){toast(e.message,'erro')});
}
function renderImp(){
  var el=document.getElementById('impLista');if(!el)return;
  var h='';
  IMPP.forEach(function(p,ix){
    h+='<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--linha)">'+
      '<input type="checkbox" style="width:auto"'+(p.sel?' checked':'')+' onchange="IMPP['+ix+'].sel=this.checked;atualizaImpBt()"/>'+
      '<div style="flex:1;min-width:0"><b style="font-size:12px">'+esc(p.processo)+'</b><div class="mini">'+esc(p.tribunal||'')+' · '+p.qtd+' publicação(ões)'+(p.ultima?' · última '+p.ultima.slice(8,10)+'/'+p.ultima.slice(5,7):'')+'</div></div>'+
      '<input placeholder="Nome do cliente" style="max-width:180px" value="'+esc(p.nome)+'" oninput="IMPP['+ix+'].nome=this.value"/></div>';
  });
  el.innerHTML=h;atualizaImpBt();
}
function atualizaImpBt(){
  var bt=document.getElementById('impBt');if(!bt)return;
  var n=IMPP.filter(function(p){return p.sel}).length;
  bt.textContent=n?('Criar '+n+' caso(s) e vigiar'):'Escolha pelo menos um';bt.disabled=!n;
}
function confirmarImportacao(){
  var itens=IMPP.filter(function(p){return p.sel}).map(function(p){return {processo:p.processo,nome:p.nome.trim()}});
  if(!itens.length)return;
  var bt=document.getElementById('impBt');bt.disabled=true;
  // o servidor aceita 50 por vez: manda em lotes, um depois do outro
  var lotes=[];for(var k=0;k<itens.length;k+=50)lotes.push(itens.slice(k,k+50));
  var criados=0,feitos=0;
  function proximo(){
    if(feitos>=lotes.length){fecharModal();toast(criados+' caso(s) criados — o radar de andamentos já está de olho');if(!INTIM_PG)renderCasos();return}
    bt.textContent='Criando… '+Math.min(itens.length,(feitos+1)*50)+' de '+itens.length;
    api('/api/crm/intimacoes/processos/importar',{method:'POST',body:JSON.stringify({itens:lotes[feitos]})})
      .then(function(r){criados+=(r.criados||0);feitos++;proximo()})
      .catch(function(e){bt.disabled=false;atualizaImpBt();var ee=document.getElementById('impErr');if(ee)ee.textContent='Erro: '+e.message+(criados?' ('+criados+' caso(s) já criados antes do erro)':'')});
  }
  proximo();
}
function carregarIntimacoes(){
  var box=document.getElementById('intimBox');if(!box)return;
  api('/api/crm/intimacoes').then(function(d){
    INTIM.config=d.config||null;INTIM.lista=d.intimacoes||[];INTIM.naoLidas=d.naoLidas||0;INTIM.pend=!!d.pendenteMigracao;
    INTIM.naoTratadas=d.naoTratadas||0;INTIM.temTrat=!!d.temTratamento;
    INTIM.oabs=d.oabs||[];INTIM.temOabs=!!d.temOabs;if(d.maxOabs)INTIM.maxOabs=d.maxOabs;
    if(d.temIgnorar)IP.temIgn=true;
    desenhaIntimacoes();aplicarModulos();pintarBadgeIntim();
  }).catch(function(){});
}
function desenhaIntimacoes(){
  var box=document.getElementById('intimBox');if(!box)return;
  var h='<div class="card" style="margin-bottom:14px">';
  if(INTIM.pend){
    h+='<h3>'+ic('scale')+' Radar de intimações <small>· DJEN/CNJ</small></h3><div class="mini" style="margin-top:6px">Peça pra HENRIQUECER ativar (migração das intimações no banco).</div></div>';
    box.innerHTML=h;return;
  }
  if(!INTIM.config){
    h+='<h3>'+ic('scale')+' Radar de intimações <small>· DJEN/CNJ</small></h3>'+
      '<div class="mini" style="margin:6px 0 10px">Cadastre a OAB do escritório e o CRM vigia o Diário de Justiça Eletrônico Nacional: cada publicação no seu nome aparece aqui e avisa no celular — e vira demanda com prazo em 1 clique.</div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
      '<input id="oabNum" placeholder="Número da OAB" inputmode="numeric" style="max-width:170px"/>'+
      '<select id="oabUf" style="max-width:110px"><option value="">UF</option>'+UFS_BR.map(function(u){return '<option>'+u+'</option>'}).join('')+'</select>'+
      '<button class="btn" onclick="salvarOabIntim()" id="oabBt">Ativar radar</button></div>'+
      '<div class="erroMsg" id="oabErr"></div></div>';
    box.innerHTML=h;return;
  }
  h+='<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap">'+
    '<h3 style="margin:0">'+ic('scale')+' Intimações <small>· OAB '+esc(INTIM.config.oab)+'/'+esc(INTIM.config.uf||'')+' · DJEN</small>'+(INTIM.naoLidas?' <span class="chip" style="background:var(--erro);color:#fff;border:none">'+INTIM.naoLidas+' nova(s)</span>':'')+(INTIM.temTrat&&INTIM.naoTratadas?' <span class="chip" style="border-color:rgba(232,163,61,.6);color:#e8a33d">'+INTIM.naoTratadas+' sem destino</span>':'')+'</h3>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" onclick="syncIntim(this)">'+ic('rfs',12)+' Verificar agora</button>'+
    '<button class="btn ghost sm" title="Os processos citados nas publicações viram casos vigiados" onclick="importarProcessosIntim()">Importar processos</button>'+
    '<button class="btn ghost sm" onclick="editarOabIntim()">Trocar OAB</button>'+
    '<button class="btn ghost sm" style="color:var(--erro)" onclick="desativarIntim(this)">Desativar</button></div></div>';
  if(!INTIM.lista.length){
    h+='<div class="mini" style="margin-top:8px">Nenhuma comunicação encontrada nos últimos 30 dias. O radar verifica 2x por dia, sozinho.</div>';
  }else{
    var vistos=0;
    INTIM.lista.forEach(function(i,ix){
      if(vistos>=6)return;vistos++;
      h+='<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--linha);font-size:12.5px;cursor:pointer;align-items:baseline'+(i.lida?';opacity:.55':'')+'" onclick="abrirIntimacao('+ix+')">'+
        '<span class="mini" style="white-space:nowrap;font-variant-numeric:tabular-nums">'+(i.data?i.data.slice(8,10)+'/'+i.data.slice(5,7):'—')+'</span>'+
        '<span style="min-width:0;flex:1"><b>'+esc(i.tribunal||'')+(i.tipo?' · '+esc(i.tipo):'')+'</b>'+(i.lida?'':' <span class="chip" style="font-size:9px;padding:1px 7px">nova</span>')+(INTIM.temTrat&&i.tratada===false?' <span class="chip" style="font-size:9px;padding:1px 7px;border-color:rgba(232,163,61,.6);color:#e8a33d">sem destino</span>':'')+
        '<br/><span class="mini">'+esc(i.processo||'')+(i.orgao?' · '+esc(String(i.orgao).slice(0,60)):'')+'</span></span>'+
        '<button class="btn ghost sm" style="flex-shrink:0;padding:2px 9px;font-size:10.5px" onclick="event.stopPropagation();demandaDaIntim('+ix+')">+ prazo</button></div>';
    });
    h+='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap"><span class="mini">'+(INTIM.lista.length>6?'Mostrando 6 das mais recentes':'Clique numa intimação pra ver o teor completo')+'</span>'+
      '<button class="btn sm" onclick="irPara(\\'intimacoes\\')">Ver todas e triar'+(INTIM.temTrat&&INTIM.naoTratadas?' ('+INTIM.naoTratadas+' sem destino)':'')+'</button></div>';
  }
  h+='<div class="mini" style="margin-top:9px;opacity:.75">Fonte: DJEN/CNJ (comunicações oficiais) · confira sempre o teor no documento oficial</div></div>';
  box.innerHTML=h;
}
function salvarOabIntim(px){
  px=px||'';
  var num=((document.getElementById('oabNum'+px)||{}).value||'').trim();
  var uf=((document.getElementById('oabUf'+px)||{}).value||'').trim();
  var er=document.getElementById('oabErr'+px);var bt=document.getElementById('oabBt'+px);
  if(!num){if(er)er.textContent='Informe o número da OAB.';return}
  if(!uf){if(er)er.textContent='Escolha a UF.';return}
  if(bt){bt.disabled=true;bt.textContent='Ativando…'}
  api('/api/crm/intimacoes/config',{method:'POST',body:JSON.stringify({oab:num,uf:uf})})
    .then(function(){
      toast('Radar de intimações ativado — buscando as publicações dos últimos 30 dias…');
      [4000,10000,20000,35000,60000].forEach(function(ms){setTimeout(function(){carregarIntimacoes();if(INTIM_PG)renderIntimPg()},ms)});
      carregarIntimacoes();if(INTIM_PG)renderIntimPg();
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Ativar radar'}if(er)er.textContent=e.message});
}
// ---------- primeiro acesso: OAB do escritório ----------
// Logo depois de entrar (e do tour, se houver), o administrador é convidado a cadastrar a OAB — é ela
// que faz as publicações do Diário chegarem aqui. Dá pra pular: quem pula ganha um lembrete discreto
// no Painel. Não é obrigatório de propósito: OAB inventada só pra passar traria publicação de outro advogado.
var OAB_BV={pedindo:false};
function oabChave(s){return 'crm_oab_'+s+'_'+((EU&&EU.id)||'')}
function oabGuardou(s){try{return !!localStorage.getItem(oabChave(s))}catch(e){return true}}
function oabGuarda(s){try{localStorage.setItem(oabChave(s),'1')}catch(e){}}
// só o administrador de verdade do escritório (a conta de suporte da agência não é convidada)
function oabPodeOferecer(){return !!EU&&EU.admin===true&&!!EU.id&&!/@henriquecer\\.crm$/.test(String(EU.email||''))&&MODS.intimacoes!==false}
function oabTelaOcupada(){var m=document.getElementById('modal');return !!document.getElementById('tourOv')||!!(m&&m.innerHTML)}
function oferecerOab(){
  if(OAB_BV.pedindo||!oabPodeOferecer()||oabGuardou('visto')||oabTelaOcupada())return;
  OAB_BV.pedindo=true;
  api('/api/crm/intimacoes?limite=1').then(function(d){
    OAB_BV.pedindo=false;
    // só quando o servidor diz, com todas as letras, que não há OAB cadastrada
    if(!d||d.config!==null||d.pendenteMigracao||oabTelaOcupada())return;
    oabGuarda('visto');
    abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('scale')+' Receba as intimações do escritório aqui</h3>'+
      '<p class="mini" style="margin:6px 0 12px;line-height:1.55">Com a OAB cadastrada, o CRM confere o Diário de Justiça Eletrônico Nacional todos os dias. Cada publicação no nome do advogado aparece em <b>Intimações</b> e avisa no celular.</p>'+
      '<div class="duo"><div><label>Número da OAB</label><input id="oabNumB" inputmode="numeric" maxlength="10" placeholder="Só os números" onkeydown="if(event.key===\\'Enter\\')salvarOabBoasVindas()"/></div>'+
      '<div style="flex:0 0 96px"><label>UF</label><select id="oabUfB"><option value="">UF</option>'+UFS_BR.map(function(u){return '<option>'+u+'</option>'}).join('')+'</select></div></div>'+
      '<div class="mini" style="margin-top:8px;line-height:1.5">Use a OAB verdadeira do advogado responsável: é por ela que as publicações são encontradas. Dá pra trocar depois, em Intimações.</div>'+
      '<div class="erroMsg" id="oabErrB"></div>'+
      '<div style="display:flex;gap:8px;margin-top:4px"><button class="btn" style="flex:1" id="oabBtB" onclick="salvarOabBoasVindas()">Ativar radar</button>'+
      '<button class="btn ghost" style="flex:1" id="oabPularB" onclick="pularOabBoasVindas()">Agora não</button></div>');
    setTimeout(function(){var i=document.getElementById('oabNumB');if(i&&window.innerWidth>760)i.focus()},80);
  }).catch(function(){OAB_BV.pedindo=false});
}
function salvarOabBoasVindas(){
  var num=((document.getElementById('oabNumB')||{}).value||'').replace(/\\D/g,''),uf=((document.getElementById('oabUfB')||{}).value||'').trim();
  var er=document.getElementById('oabErrB'),bt=document.getElementById('oabBtB');
  if(num.length<2||num.length>8){if(er)er.textContent='Informe o número da OAB (só os números).';return}
  if(!uf){if(er)er.textContent='Escolha a UF da OAB.';return}
  if(bt){bt.disabled=true;bt.textContent='Ativando…'}
  api('/api/crm/intimacoes/config',{method:'POST',body:JSON.stringify({oab:num,uf:uf})})
    .then(function(){
      fecharModal();var l=document.getElementById('oabLembrete');if(l)l.remove();carregarChecklist();
      toast('Radar de intimações ativado — buscando as publicações dos últimos 30 dias…');
      [5000,15000,35000].forEach(function(ms){setTimeout(atualizarBadgeIntim,ms)});
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Ativar radar'}if(er)er.textContent=e.message});
}
function pularOabBoasVindas(){fecharModal();toast('Sem problema. Quando quiser, cadastre a OAB em Intimações.')}
function dispensarLembreteOab(){oabGuarda('semlembrete');var l=document.getElementById('oabLembrete');if(l)l.remove()}
// ---------- mais de uma OAB no escritório (outro advogado ou inscrição em outro estado) ----------
function oabsDoEscritorio(){return INTIM.oabs||[]}
function oabRotulo(ref){
  var L=oabsDoEscritorio();
  for(var k=0;k<L.length;k++){if(L[k].ref===ref)return L[k].nome||('OAB '+ref)}
  return 'OAB '+ref;
}
// etiqueta em cada publicação: só aparece quando o escritório tem mais de uma OAB
function oabsChips(i){
  if(oabsDoEscritorio().length<2||!i||!Array.isArray(i.oabs)||!i.oabs.length)return '';
  return i.oabs.slice(0,3).map(function(r){return ' <span class="chip ipc oabtag" title="OAB '+esc(r)+'">'+esc(oabRotulo(r))+'</span>'}).join('')+(i.oabs.length>3?' <span class="chip ipc oabtag">+'+(i.oabs.length-3)+'</span>':'');
}
function oabsListaHtml(){
  return oabsDoEscritorio().map(function(o){
    return '<div class="oabrow"><div class="oabid"><b>'+esc(o.oab)+'/'+esc(o.uf)+'</b>'+
      (o.principal?' <span class="chip ipc">principal</span>':(o.buscando?' <span class="chip ipc am">buscando…</span>':(o.semResposta?' <span class="chip ipc am" title="O Diário ainda não respondeu pra esta OAB. O radar tenta de novo sozinho; confira se o número e a UF estão certos.">sem resposta do Diário</span>':'')))+
      '<div class="mini">'+(o.principal?(o.nome?esc(o.nome)+' · ':'')+'é ela que liga o radar':esc(o.nome||'Sem nome'))+'</div></div>'+
      (o.principal?'<button class="btn ghost sm" onclick="renomearOab(\\'principal\\')">Renomear</button><button class="btn ghost sm" onclick="fecharModal();editarOabIntim()">Trocar</button>':
        '<button class="btn ghost sm" onclick="renomearOab(\\''+esc(o.id)+'\\')">Renomear</button><button class="btn ghost sm" style="color:var(--erro)" onclick="removerOab(\\''+esc(o.id)+'\\',this)">Remover</button>')+
      '</div>';
  }).join('');
}
function oabsRepintar(){var l=document.getElementById('oabLista');if(l)l.innerHTML=oabsListaHtml()}
function abrirOabs(){
  var max=INTIM.maxOabs||3,cheio=oabsDoEscritorio().length>=max;
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('scale')+' OABs do escritório</h3>'+
    '<p class="mini" style="margin:6px 0 10px;line-height:1.55">O radar confere o Diário pra cada OAB daqui: a de outro advogado do escritório ou a inscrição em outro estado. Publicação que cita mais de uma aparece uma vez só e gera um aviso só, dizendo em nome de quem está. Dê um nome a cada OAB pra isso ficar claro.</p>'+
    '<div id="oabLista">'+oabsListaHtml()+'</div>';
  if(cheio)h+='<div class="mini" style="margin-top:12px">O escritório chegou ao limite de '+max+' OABs. Se precisar de mais, chame a gente no menu Suporte.</div>';
  else h+='<div class="fhsec" style="margin-top:16px">Adicionar outra OAB</div>'+
    '<div class="duo"><div><label>Número</label><input id="oxNum" inputmode="numeric" maxlength="10" placeholder="Só os números" onkeydown="if(event.key===\\'Enter\\')adicionarOab()"/></div>'+
    '<div style="flex:0 0 96px"><label>UF</label><select id="oxUf"><option value="">UF</option>'+UFS_BR.map(function(u){return '<option>'+u+'</option>'}).join('')+'</select></div></div>'+
    '<label>De quem é (opcional)</label><input id="oxNome" maxlength="60" placeholder="Ex.: Dra. Ana Lima ou Suplementar SP" onkeydown="if(event.key===\\'Enter\\')adicionarOab()"/>'+
    '<div class="mini" style="margin-top:8px;line-height:1.5">Use a OAB verdadeira: é por ela que as publicações são encontradas. A primeira busca traz os últimos 30 dias, sem disparar aviso no celular.</div>'+
    '<div class="erroMsg" id="oxErr"></div>'+
    '<button class="btn" style="width:100%;margin-top:8px" id="oxBt" onclick="adicionarOab()">Adicionar OAB</button>';
  abrirModal(h);
}
function adicionarOab(){
  var num=((document.getElementById('oxNum')||{}).value||'').replace(/\\D/g,''),uf=((document.getElementById('oxUf')||{}).value||'').trim(),nome=((document.getElementById('oxNome')||{}).value||'').trim();
  var er=document.getElementById('oxErr'),bt=document.getElementById('oxBt');
  if(bt&&bt.disabled)return;
  if(num.length<2||num.length>8){if(er)er.textContent='Informe o número da OAB (só os números).';return}
  if(!uf){if(er)er.textContent='Escolha a UF da OAB.';return}
  if(er)er.textContent='';
  if(bt){bt.disabled=true;bt.textContent='Adicionando…'}
  api('/api/crm/intimacoes/oabs',{method:'POST',body:JSON.stringify({oab:num,uf:uf,nome:nome})})
    .then(function(d){
      if(d&&d.oab)INTIM.oabs=oabsDoEscritorio().concat([d.oab]);
      toast('OAB '+num+'/'+uf+' adicionada. Buscando as publicações dos últimos 30 dias…');
      abrirOabs();
      if(INTIM_PG)desenhaIntimPg();
      // a busca roda em segundo plano: a lista se atualiza sozinha (sem atrapalhar quem está selecionando publicações)
      [4000,10000,20000,40000].forEach(function(ms){setTimeout(function(){if(INTIM_PG&&!Object.keys(IP.sel).length&&!IP.offset&&!IP.trocando)carregarIntimPg(false)},ms)});
    })
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Adicionar OAB'}if(er)er.textContent=e.message});
}
function renomearOab(id){
  var o=oabsDoEscritorio().filter(function(x){return id==='principal'?x.principal:x.id===id})[0];if(!o)return;
  var nome=prompt('De quem é a OAB '+o.oab+'/'+o.uf+'? (ex.: Dra. Ana Lima)',o.nome||'');
  if(nome===null)return;
  nome=String(nome).replace(/\\s+/g,' ').trim().slice(0,60);
  api('/api/crm/intimacoes/oabs/'+id,{method:'PATCH',body:JSON.stringify({nome:nome})})
    .then(function(){o.nome=nome||null;oabsRepintar();if(INTIM_PG)desenhaIntimPg();toast('Nome salvo')})
    .catch(function(e){toast(e.message,'erro')});
}
function removerOab(id,bt){
  var o=oabsDoEscritorio().filter(function(x){return x.id===id})[0];if(!o)return;
  if(!confirm('Remover a OAB '+o.oab+'/'+o.uf+(o.nome?' ('+o.nome+')':'')+'?\\n\\nAs publicações que só ela encontrou saem do CRM (continuam no Diário oficial). As que outra OAB do escritório também encontrou ficam.'))return;
  if(bt)bt.disabled=true;
  api('/api/crm/intimacoes/oabs/'+id,{method:'DELETE'})
    .then(function(d){
      INTIM.oabs=oabsDoEscritorio().filter(function(x){return x.id!==id});
      if(IP.oab===o.ref)IP.oab='';
      toast(d&&d.aviso?d.aviso:'OAB '+o.oab+'/'+o.uf+' removida',d&&d.aviso?'erro':undefined);
      abrirOabs();
      if(INTIM_PG)recarregarIntimPg();
    })
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function editarOabIntim(){INTIM.config=null;IP.trocando=true;if(INTIM_PG)desenhaIntimPg();else desenhaIntimacoes()}
function desativarIntim(bt){
  var nx=Math.max(0,oabsDoEscritorio().length-1);
  if(!confirm('Desativar o radar de intimações? As comunicações carregadas serão apagadas do CRM (continuam no Diário oficial)'+(nx?' e a'+(nx>1?'s '+nx+' OABs adicionais saem':' OAB adicional sai')+' do cadastro':'')+'.'))return;
  if(bt)bt.disabled=true;
  api('/api/crm/intimacoes/config',{method:'DELETE'})
    .then(function(){toast('Radar de intimações desativado');INTIM.config=null;INTIM.oabs=[];IP.oab='';INTIM.lista=[];INTIM.naoLidas=0;INTIM.naoTratadas=0;pintarBadgeIntim();if(INTIM_PG)renderIntimPg();else desenhaIntimacoes()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function syncIntim(bt){
  if(bt){bt.disabled=true}
  api('/api/crm/intimacoes/sync',{method:'POST'})
    .then(function(d){if(d&&d.aviso)toast(d.aviso,'erro');else toast(d.novas?('⚖️ '+d.novas+' intimação(ões) nova(s)!'):'Consulta feita — sem novidade');carregarIntimacoes()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro');carregarIntimacoes()});
}
function abrirIntimacao(ix){
  var i=listaIntim()[ix];if(!i)return;
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('scale')+' '+esc(i.tribunal||'Intimação')+(i.tipo?' · '+esc(i.tipo):'')+'</h3>'+
    '<div class="mini" style="margin:4px 0 10px">'+(i.data?i.data.slice(8,10)+'/'+i.data.slice(5,7)+'/'+i.data.slice(0,4)+' · ':'')+esc(i.orgao||'')+(i.classe?' · '+esc(i.classe):'')+'</div>'+
    (oabsChips(i)?'<div class="mini" style="margin:-4px 0 10px">Encontrada pela'+(i.oabs.length>1?'s':'')+oabsChips(i)+'</div>':'')+
    (i.processo?'<label>Processo</label><input value="'+esc(i.processo)+'" readonly onclick="this.select()"/>':'')+
    '<label>Teor da comunicação</label><textarea rows="9" readonly style="font-size:12.5px;line-height:1.55">'+esc(i.teor||'(sem teor disponível — veja no link oficial)')+'</textarea>'+
    (i.link&&/^https?:\\/\\//i.test(String(i.link))?'<a class="btn ghost sm" style="margin-top:8px;display:inline-flex" href="'+esc(i.link)+'" target="_blank" rel="noopener">Abrir documento oficial</a>':'')+
    '<div style="display:flex;gap:8px;margin-top:12px">'+
    '<button class="btn" style="flex:1" onclick="fecharModal();demandaDaIntim('+ix+')">+ Criar demanda com prazo</button>'+
    (INTIM.temTrat&&i.tratada===false?'<button class="btn ghost" style="flex:1" title="Vista e sem prazo a cumprir — sai da lista de pendentes" onclick="tratarIntim('+ix+',this)">Ciente — sem prazo</button>':
      (i.lida?'':'<button class="btn ghost" style="flex:1" onclick="lidaIntim('+ix+',this)">Marcar como lida</button>'))+'</div>'+
    (IP.temIgn&&i.processo?'<button class="btn ghost sm" style="width:100%;margin-top:8px;color:var(--muted)" title="Homônimo ou número parecido" onclick="naoEMeu('+ix+')">Não é meu — ignorar este processo</button>':''));
  if(!i.lida)lidaIntimSilenciosa(ix);
}
function lidaIntimSilenciosa(ix){
  var i=listaIntim()[ix];if(!i||i.lida)return;
  i.lida=true;INTIM.naoLidas=Math.max(0,INTIM.naoLidas-1);
  api('/api/crm/intimacoes/'+i.id+'/lida',{method:'POST',body:JSON.stringify({lida:true})}).catch(function(){});
  redesenhaIntim();
}
function lidaIntim(ix,bt){if(bt)bt.disabled=true;lidaIntimSilenciosa(ix);fecharModal()}
var INTIM_TRATAR_ID=null;
function tratarIntim(ix,bt){
  var i=listaIntim()[ix];if(!i)return;
  if(bt){bt.disabled=true;bt.textContent='Salvando…'}
  api('/api/crm/intimacoes/'+i.id+'/tratar',{method:'POST',body:'{}'})
    .then(function(){i.tratada=true;i.lida=true;INTIM.naoTratadas=Math.max(0,INTIM.naoTratadas-1);fecharModal();toast('Publicação tratada — sem prazo a cumprir');redesenhaIntim()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Ciente — sem prazo'}toast(e.message,'erro')});
}
function tratarIntimSilenciosa(id){
  api('/api/crm/intimacoes/'+id+'/tratar',{method:'POST',body:'{}'}).catch(function(){});
  var achou=false;
  [INTIM.lista,IP.lista].forEach(function(L){
    for(var k=0;k<L.length;k++){if(L[k].id===id&&L[k].tratada===false){L[k].tratada=true;L[k].lida=true;achou=true}}
  });
  if(achou)INTIM.naoTratadas=Math.max(0,INTIM.naoTratadas-1);
  redesenhaIntim();
}
function demandaDaIntim(ix){
  var i=listaIntim()[ix];if(!i)return;
  // Inteligência honesta: o prazo vem do PRÓPRIO teor quando ele diz
  // ("no prazo de 15 (quinze) dias úteis"). Sem menção = campo vazio,
  // advogado define. Nada de número inventado em prazo processual.
  var teor=String(i.teor||'');
  var m=teor.match(/prazos?\\s+(?:comum\\s+|legal\\s+)?de\\s+(\\d{1,3})\\s*(?:\\([^)]*\\))?\\s*dias?(\\s+[uú]teis)?/i);
  var dias=m?parseInt(m[1],10):null;
  var pre={titulo:'Intimação '+(i.tribunal||'')+(i.processo?' · '+i.processo:'')};
  if(dias&&dias>0&&dias<=120){
    pre.prazo=dataISOdias(dias);
    pre.detalhes='Prazo de '+dias+' dia(s)'+(m[2]?' ÚTEIS':'')+' detectado no teor da intimação.'+(m[2]?' ATENÇÃO: o campo acima conta dias corridos — ajuste pela contagem útil.':'')+' Confira o termo inicial antes de protocolar.';
  }else{
    pre.detalhes='Não encontrei prazo expresso no teor — defina a data conforme a intimação.';
  }
  modalNovaDemanda(null,pre);
  INTIM_TRATAR_ID=(INTIM.temTrat&&i.tratada===false)?i.id:null;
}
// ---------- Página de Intimações (v2.7) — triagem do volume todo ----------
var INTIM_PG=false;
var IP={status:'sem_destino',q:'',tribunal:'',oab:'',de:'',ate:'',offset:0,lista:[],total:0,sel:{},tribunais:[],temIgn:false,hist:null,ign:null,carregando:false};
var IP_BUSCA_T=null,IP_HIST_T=null;
function listaIntim(){return INTIM_PG?IP.lista:INTIM.lista}
function redesenhaIntim(){desenhaIntimacoes();if(INTIM_PG)desenhaIntimPg();pintarBadgeIntim()}
function pintarBadgeIntim(){
  var b=document.getElementById('intN');if(!b)return;
  var n=INTIM.temTrat?(INTIM.naoTratadas||0):0;
  b.textContent=n>99?'99+':String(n);b.classList.toggle('hidden',!n);
}
function atualizarBadgeIntim(){
  api('/api/crm/intimacoes?limite=1').then(function(d){
    if(!d||!d.config)return;
    INTIM.naoLidas=d.naoLidas||0;INTIM.naoTratadas=d.naoTratadas||0;INTIM.temTrat=!!d.temTratamento;
    pintarBadgeIntim();
  }).catch(function(){});
}
function renderIntimPg(){
  var el=document.getElementById('vw-intimacoes');if(!el)return;
  IP.offset=0;IP.sel={};IP.lista=[];IP.ign=null;IP.trocando=false;
  el.innerHTML='<div class="row"><h2>Intimações</h2></div>'+skl();
  carregarIntimPg(true);
}
function qsIntimPg(extra){
  var p=['status='+encodeURIComponent(IP.status==='ignorados'?'todas':IP.status),'limite=50','offset='+IP.offset];
  if(IP.q)p.push('q='+encodeURIComponent(IP.q));
  if(IP.tribunal)p.push('tribunal='+encodeURIComponent(IP.tribunal));
  if(IP.oab)p.push('oab='+encodeURIComponent(IP.oab));
  if(IP.de)p.push('de='+IP.de);
  if(IP.ate)p.push('ate='+IP.ate);
  if(extra)p.push(extra);
  return '/api/crm/intimacoes?'+p.join('&');
}
function carregarIntimPg(primeira){
  if(IP.carregando)return;IP.carregando=true;
  api(qsIntimPg(primeira?'tribunais=1':'')).then(function(d){
    IP.carregando=false;
    INTIM.config=d.config||null;INTIM.pend=!!d.pendenteMigracao;
    INTIM.naoLidas=d.naoLidas||0;INTIM.naoTratadas=d.naoTratadas||0;INTIM.temTrat=!!d.temTratamento;
    IP.temIgn=!!d.temIgnorar;
    INTIM.oabs=d.oabs||[];INTIM.temOabs=!!d.temOabs;if(d.maxOabs)INTIM.maxOabs=d.maxOabs;
    if(IP.oab&&!INTIM.oabs.some(function(o){return o.ref===IP.oab}))IP.oab='';
    if(d.tribunais)IP.tribunais=d.tribunais;
    IP.lista=IP.offset?IP.lista.concat(d.intimacoes||[]):(d.intimacoes||[]);
    IP.total=d.total||IP.lista.length;
    IP.hist=d.historico||null;
    if(IP.hist&&IP.hist.rodando)vigiarHistorico();
    desenhaIntimPg();pintarBadgeIntim();oabsRepintar();
  }).catch(function(e){IP.carregando=false;var el=document.getElementById('vw-intimacoes');if(el)el.innerHTML='<div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
function desenhaIntimPg(){
  var el=document.getElementById('vw-intimacoes');if(!el||!INTIM_PG)return;
  var nOabs=oabsDoEscritorio().length;
  var h='<div class="row"><h2>Intimações'+(INTIM.config?' <small class="mini" style="font-weight:500">· '+(nOabs>1?nOabs+' OABs':'OAB '+esc(INTIM.config.oab)+'/'+esc(INTIM.config.uf||''))+' · DJEN</small>':'')+'</h2>';
  if(INTIM.config){
    h+='<div class="ipacoes"><button class="btn ghost sm" onclick="syncIntimPg(this)">'+ic('rfs',12)+' Verificar agora</button>'+
      '<button class="btn ghost sm" title="Publicações antigas do Diário — pra migrar a carteira de uma vez" onclick="modalHistorico()">Buscar histórico</button>'+
      '<button class="btn ghost sm" title="Os processos citados nas publicações viram casos vigiados" onclick="importarProcessosIntim()">Importar processos</button>'+
      (EU.admin?(INTIM.temOabs?'<button class="btn ghost sm" id="ipOabsBt" title="Cadastrar a OAB de outro advogado ou de outro estado, ou trocar a principal" onclick="abrirOabs()">OABs do escritório'+(nOabs>1?' ('+nOabs+')':'')+'</button>':'<button class="btn ghost sm" title="Vigiar outro número de OAB" onclick="editarOabIntim()">Trocar OAB</button>')+'<button class="btn ghost sm" style="color:var(--erro)" onclick="desativarIntim(this)">Desativar</button>':'')+'</div>';
  }
  h+='</div>';
  if(INTIM.pend){el.innerHTML=h+'<div class="card">Peça pra HENRIQUECER ativar o radar (migração das intimações no banco).</div>';return}
  if(!INTIM.config){
    el.innerHTML=h+'<div class="card"><h3>'+ic('scale')+' Radar de intimações <small>· DJEN/CNJ</small></h3>'+
      '<div class="mini" style="margin:6px 0 10px">Cadastre a OAB do escritório e o CRM vigia o Diário de Justiça Eletrônico Nacional: cada publicação no seu nome aparece aqui, avisa no celular e pede um destino — vira demanda com prazo ou "ciente".</div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
      '<input id="oabNumP" placeholder="Número da OAB" inputmode="numeric" style="max-width:170px"/>'+
      '<select id="oabUfP" style="max-width:110px"><option value="">UF</option>'+UFS_BR.map(function(u){return '<option>'+u+'</option>'}).join('')+'</select>'+
      '<button class="btn" onclick="salvarOabIntim(\\'P\\')" id="oabBtP">Ativar radar</button>'+(IP.trocando?'<button class="btn ghost" onclick="IP.trocando=false;renderIntimPg()">Cancelar</button>':'')+'</div>'+
      '<div class="erroMsg" id="oabErrP"></div></div>';
    return;
  }
  // histórico em andamento
  if(IP.hist&&IP.hist.rodando){
    var pc=Math.round(100*(IP.hist.feitas||0)/Math.max(1,IP.hist.janelas||1));
    h+='<div class="card iphist"><b>Buscando o histórico no Diário…</b> <span class="mini">'+(IP.hist.feitas||0)+' de '+(IP.hist.janelas||0)+(IP.hist.oabs>1?' buscas ('+IP.hist.oabs+' OABs) · ':' meses · ')+(IP.hist.novas||0)+' publicação(ões) nova(s)</span>'+
      '<div class="ipbar"><i style="width:'+pc+'%"></i></div><div class="mini">Pode continuar usando o CRM — a lista atualiza sozinha quando terminar.</div></div>';
  }
  // abas de status
  var abas=[['sem_destino','Sem destino',INTIM.temTrat?INTIM.naoTratadas:null],['novas','Novas',INTIM.naoLidas],['todas','Todas',null],['tratadas','Tratadas',null],['ignorados','Não é meu',null]];
  if(!INTIM.temTrat)abas=abas.filter(function(a){return a[0]!=='sem_destino'&&a[0]!=='tratadas'});
  if(!IP.temIgn)abas=abas.filter(function(a){return a[0]!=='ignorados'});
  h+='<div class="ipabas">'+abas.map(function(a){
    return '<button class="'+(IP.status===a[0]?'on':'')+'" onclick="mudarAbaIntim(\\''+a[0]+'\\')">'+a[1]+(a[2]?' <span class="ipn'+(a[0]==='sem_destino'?' am':'')+'">'+a[2]+'</span>':'')+'</button>'}).join('')+'</div>';
  if(IP.status==='ignorados'){el.innerHTML=h+'<div id="ipIgn" class="card">'+skl()+'</div>';carregarIgnorados();return}
  // filtros
  h+='<div class="ipfiltros">'+
    '<input id="ipQ" placeholder="Buscar por nº do processo, nome da parte ou palavra do teor" value="'+esc(IP.q)+'" oninput="buscarIntimPg(this.value)"/>'+
    '<select onchange="IP.tribunal=this.value;recarregarIntimPg()"><option value="">Todos os tribunais</option>'+IP.tribunais.map(function(t){return '<option'+(t===IP.tribunal?' selected':'')+'>'+esc(t)+'</option>'}).join('')+'</select>'+
    (nOabs>1?'<select id="ipOab" title="Ver só as publicações de uma OAB" onchange="IP.oab=this.value;recarregarIntimPg()"><option value="">Todas as OABs</option>'+oabsDoEscritorio().map(function(o){return '<option value="'+esc(o.ref)+'"'+(o.ref===IP.oab?' selected':'')+'>'+esc((o.nome?o.nome+' · ':'')+o.oab+'/'+o.uf)+'</option>'}).join('')+'</select>':'')+
    '<label class="ipdt">de <input type="date" value="'+esc(IP.de)+'" onchange="IP.de=this.value;recarregarIntimPg()"/></label>'+
    '<label class="ipdt">até <input type="date" value="'+esc(IP.ate)+'" onchange="IP.ate=this.value;recarregarIntimPg()"/></label>'+
    (IP.q||IP.tribunal||IP.oab||IP.de||IP.ate?'<button class="btn ghost sm" onclick="limparFiltrosIntim()">Limpar filtros</button>':'')+
    '</div>';
  // barra de lote
  var nsel=Object.keys(IP.sel).length;
  h+='<div class="iplote'+(nsel?'':' hidden')+'" id="ipLote"><b id="ipLoteN">'+nsel+' selecionada(s)</b>'+
    (INTIM.temTrat?'<button class="btn sm" onclick="loteIntim(\\'ciente\\',this)" title="Vistas e sem prazo a cumprir">Ciente — sem prazo</button>':'')+
    '<button class="btn ghost sm" onclick="loteIntim(\\'lida\\',this)">Marcar como lidas</button>'+
    '<button class="btn ghost sm" onclick="IP.sel={};desenhaIntimPg()">Limpar seleção</button></div>';
  // lista
  if(!IP.lista.length){
    var msg=IP.status==='sem_destino'?['Tudo com destino','Nenhuma publicação esperando decisão. Cada nova que chegar aparece aqui até alguém criar a demanda ou marcar "ciente".']:
      (IP.q||IP.tribunal||IP.oab||IP.de||IP.ate)?['Nada encontrado','Nenhuma publicação com esses filtros.']:['Nenhuma publicação aqui','O radar confere o Diário às 7h45, 9h20 e a cada 12h — sozinho.'];
    h+='<div class="card">'+vz(msg[0],msg[1])+'</div>';
    el.innerHTML=h;return;
  }
  var todasSel=IP.lista.length&&IP.lista.every(function(i){return IP.sel[i.id]});
  h+='<div class="card iplista"><div class="iphead"><label><input type="checkbox" style="width:auto"'+(todasSel?' checked':'')+' onchange="selTodasIntim(this.checked)"/> Selecionar as '+IP.lista.length+' carregadas</label>'+
    '<span class="mini">'+IP.lista.length+' de '+IP.total+'</span></div>';
  IP.lista.forEach(function(i,ix){
    var sd=INTIM.temTrat&&i.tratada===false;
    var teor=String(i.teor||'');
    h+='<div class="iprow'+(i.lida?' lida':'')+'">'+
      '<input type="checkbox" style="width:auto;margin-top:3px"'+(IP.sel[i.id]?' checked':'')+' onchange="selIntim(\\''+i.id+'\\',this.checked)"/>'+
      '<div class="ipdata">'+(i.data?i.data.slice(8,10)+'/'+i.data.slice(5,7)+'<small>'+i.data.slice(0,4)+'</small>':'—')+'</div>'+
      '<div class="ipcorpo" onclick="abrirIntimacao('+ix+')">'+
        '<div><b>'+esc(i.tribunal||'')+(i.tipo?' · '+esc(i.tipo):'')+'</b>'+(i.lida?'':' <span class="chip ipc">nova</span>')+(sd?' <span class="chip ipc am">sem destino</span>':'')+oabsChips(i)+'</div>'+
        '<div class="mini">'+esc(i.processo||'sem nº de processo')+(i.orgao?' · '+esc(String(i.orgao).slice(0,70)):'')+'</div>'+
        (teor?'<div class="ipteor">'+esc(teor.slice(0,220))+(teor.length>220?'…':'')+'</div>':'')+
      '</div>'+
      '<div class="ipbts">'+
        '<button class="btn sm" onclick="demandaDaIntim('+ix+')">+ prazo</button>'+
        (sd?'<button class="btn ghost sm" onclick="tratarIntim('+ix+',this)">Ciente</button>':'')+
        (IP.temIgn&&i.processo?'<button class="btn ghost sm ipnm" title="Homônimo ou número parecido: some daqui e não avisa mais" onclick="naoEMeu('+ix+')">Não é meu</button>':'')+
      '</div></div>';
  });
  if(IP.lista.length<IP.total)h+='<button class="btn ghost" style="width:100%;margin-top:10px" onclick="maisIntimPg(this)">Carregar mais ('+(IP.total-IP.lista.length)+' restantes)</button>';
  h+='<div class="mini" style="margin-top:10px;opacity:.75">Fonte: DJEN/CNJ (comunicações oficiais) · confira sempre o teor no documento oficial</div></div>';
  el.innerHTML=h;
}
function mudarAbaIntim(a){IP.status=a;IP.offset=0;IP.sel={};if(a==='ignorados'){desenhaIntimPg();return}recarregarIntimPg()}
function recarregarIntimPg(){IP.offset=0;IP.sel={};carregarIntimPg(false)}
function maisIntimPg(bt){if(bt){bt.disabled=true;bt.textContent='Carregando…'}IP.offset=IP.lista.length;carregarIntimPg(false)}
function buscarIntimPg(v){
  clearTimeout(IP_BUSCA_T);
  IP_BUSCA_T=setTimeout(function(){
    IP.q=String(v||'').trim();recarregarIntimPg();
    setTimeout(function(){var i=document.getElementById('ipQ');if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length)}catch(e){}}},350);
  },450);
}
function limparFiltrosIntim(){IP.q='';IP.tribunal='';IP.oab='';IP.de='';IP.ate='';recarregarIntimPg()}
function selIntim(id,on){
  if(on)IP.sel[id]=1;else delete IP.sel[id];
  var n=Object.keys(IP.sel).length;
  var b=document.getElementById('ipLote');if(b)b.classList.toggle('hidden',!n);
  var t=document.getElementById('ipLoteN');if(t)t.textContent=n+' selecionada(s)';
}
function selTodasIntim(on){IP.lista.forEach(function(i){if(on)IP.sel[i.id]=1;else delete IP.sel[i.id]});desenhaIntimPg()}
function loteIntim(acao,bt){
  var ids=Object.keys(IP.sel);if(!ids.length)return;
  if(acao==='ciente'&&!confirm('Marcar '+ids.length+' publicação(ões) como "ciente — sem prazo"?\\n\\nUse só pras que não geram prazo. As que geram, crie a demanda pelo "+ prazo".'))return;
  if(bt){bt.disabled=true}
  api('/api/crm/intimacoes/lote',{method:'POST',body:JSON.stringify({ids:ids,acao:acao})})
    .then(function(r){IP.sel={};toast((r.alteradas||0)+' publicação(ões) '+(acao==='ciente'?'tratadas':'marcadas como lidas'));recarregarIntimPg()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function syncIntimPg(bt){
  if(bt)bt.disabled=true;
  api('/api/crm/intimacoes/sync',{method:'POST'})
    .then(function(d){if(d&&d.aviso)toast(d.aviso,'erro');else toast(d.novas?(d.novas+' intimação(ões) nova(s)!'):'Consulta feita — sem novidade');renderIntimPg()})
    .catch(function(e){toast(e.message,'erro');renderIntimPg()});
}
// ----- "Não é meu" -----
function naoEMeu(ix){
  var i=listaIntim()[ix];if(!i||!i.processo)return;
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Não é meu</h3>'+
    '<p class="mini" style="margin-top:-2px">O processo <b>'+esc(i.processo)+'</b> sai da sua lista e as próximas publicações dele não avisam mais ninguém. Dá pra desfazer quando quiser, na aba "Não é meu".</p>'+
    '<label>Motivo (opcional)</label><input id="nmMot" placeholder="Ex: homônimo — outro Francisco"/>'+
    '<div class="erroMsg" id="nmErr"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" id="nmBt" onclick="confirmarNaoEMeu('+ix+')">Ignorar este processo</button>');
}
function confirmarNaoEMeu(ix){
  var i=listaIntim()[ix];if(!i)return;
  var bt=document.getElementById('nmBt');if(bt){bt.disabled=true;bt.textContent='Salvando…'}
  var mot=((document.getElementById('nmMot')||{}).value||'').trim();
  api('/api/crm/intimacoes/ignorar',{method:'POST',body:JSON.stringify({processo:i.processo,motivo:mot})})
    .then(function(r){fecharModal();toast('Processo ignorado — '+(r.ocultadas||0)+' publicação(ões) saíram da lista');if(INTIM_PG)recarregarIntimPg();else carregarIntimacoes()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Ignorar este processo'}var er=document.getElementById('nmErr');if(er)er.textContent=e.message});
}
function carregarIgnorados(){
  api('/api/crm/intimacoes/ignorados').then(function(d){
    IP.ign=d.ignorados||[];
    var box=document.getElementById('ipIgn');if(!box)return;
    if(!IP.ign.length){box.innerHTML=vz('Nenhum processo ignorado','Quando aparecer publicação que não é sua (homônimo, número parecido), use "Não é meu" nela — o processo vem pra cá e para de avisar.');return}
    box.innerHTML='<div class="mini" style="margin-bottom:8px">Publicações destes processos continuam guardadas, mas não aparecem nem avisam. "Desfazer" traz tudo de volta.</div>'+
      IP.ign.map(function(g,k){
        return '<div class="iprow" style="align-items:center"><div class="ipcorpo" style="cursor:default"><b>'+esc(g.processo)+'</b><div class="mini">'+(g.motivo?esc(g.motivo)+' · ':'')+'desde '+new Date(g.created_at).toLocaleDateString('pt-BR')+'</div></div>'+
          '<div class="ipbts"><button class="btn ghost sm" onclick="desfazerIgnorado('+k+',this)">Desfazer</button></div></div>'}).join('');
  }).catch(function(e){var box=document.getElementById('ipIgn');if(box)box.innerHTML='<i>'+esc(e.message)+'</i>'});
}
function desfazerIgnorado(k,bt){
  var g=(IP.ign||[])[k];if(!g)return;
  if(bt)bt.disabled=true;
  api('/api/crm/intimacoes/ignorados/'+encodeURIComponent(g.id),{method:'DELETE'})
    .then(function(r){toast('Processo de volta — '+(r.voltaram||0)+' publicação(ões) voltaram pra lista');carregarIgnorados();atualizarBadgeIntim()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
// ----- Histórico do Diário (período escolhido pelo escritório) -----
function modalHistorico(){
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Buscar publicações antigas</h3>'+
    '<p style="font-size:13.5px;line-height:1.6;margin-top:6px">O CRM busca no Diário oficial as publicações antigas da sua OAB — é o jeito de trazer a carteira inteira num dia só.</p>'+
    '<label>Quanto tempo pra trás?</label><select id="hiMeses"><option value="3">Últimos 3 meses</option><option value="6">Últimos 6 meses</option><option value="12" selected>Último ano</option><option value="24">Últimos 2 anos</option><option value="36">Últimos 3 anos</option></select>'+
    '<div class="mini" style="margin:4px 0 8px">O Diário nacional (DJEN) é recente: cada tribunal entrou numa data. Período antes disso simplesmente volta vazio.</div>'+
    '<ul class="novlist"><li>As dos <b>últimos 30 dias</b> entram como pendentes (pedem destino, como sempre).</li>'+
    '<li>As <b>mais antigas</b> entram como histórico já tratado — servem pra montar a carteira e a pasta de cada processo, sem enxurrada de avisos.</li>'+
    '<li>Leva alguns minutos e não dispara notificação. Depois, use <b>Importar processos</b> pra criar as pastas.</li></ul>'+
    '<div class="erroMsg" id="hiErr"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" id="hiBt" onclick="iniciarHistoricoIntim()">Buscar agora</button>');
}
function iniciarHistoricoIntim(){
  var bt=document.getElementById('hiBt');if(bt){bt.disabled=true;bt.textContent='Iniciando…'}
  api('/api/crm/intimacoes/historico',{method:'POST',body:JSON.stringify({meses:parseInt(((document.getElementById('hiMeses')||{}).value)||'12',10)})})
    .then(function(r){fecharModal();IP.hist=r.historico||null;toast('Buscando as publicações antigas no Diário — pode continuar usando o CRM');desenhaIntimPg();vigiarHistorico()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Buscar agora'}var er=document.getElementById('hiErr');if(er)er.textContent=e.message});
}
function vigiarHistorico(){
  clearTimeout(IP_HIST_T);
  IP_HIST_T=setTimeout(function(){
    api('/api/crm/intimacoes/historico').then(function(d){
      IP.hist=d.historico||null;
      if(IP.hist&&IP.hist.rodando){if(INTIM_PG)desenhaIntimPg();vigiarHistorico();return}
      if(IP.hist){toast('Histórico pronto: '+(IP.hist.novas||0)+' publicação(ões) trazidas'+(IP.hist.falhas?' ('+IP.hist.falhas+' mês(es) sem resposta do Diário — tente de novo mais tarde)':''),IP.hist.falhas?'erro':'')}
      if(INTIM_PG)renderIntimPg();
    }).catch(function(){vigiarHistorico()});
  },4000);
}
// ---------- Módulos do escritório ----------
var MODS={};var MOD_CAT=[];var MOD_PEND=false;
var MOD_INFO={
  aviso_cliente:['msg','Aviso de andamento ao cliente','Quando o processo anda, o cliente recebe a novidade no WhatsApp em linguagem simples. Você aprova antes de enviar.'],
  inpi:['tag','Marcas no INPI','Lê a revista semanal do INPI e avisa cada despacho dos processos de marca do escritório. Depois de ligar, abra Marcas (INPI) no menu e cadastre os processos.'],
  asaas:['din','Cobrança Asaas','Boleto e Pix gerados no Financeiro, baixa automática quando o cliente paga e lembretes pelo WhatsApp do escritório — sem pagar aviso ao Asaas.']
};
var MOD_SVG={
  scale:'<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-3 6a3 3 0 0 0 6 0z"/><path d="M19 7l-3 6a3 3 0 0 0 6 0z"/><path d="M8 21h8"/>',
  msg:'<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  pen:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  tag:'<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  din:'<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'
};
function carregarModulos(){
  return api('/api/crm/modulos').then(function(d){
    MODS=d.modulos||MODS;MOD_CAT=d.catalogo||[];MOD_PEND=!!d.pendenteMigracao;aplicarModulos();
  }).catch(function(){});
}
function aplicarModulos(){
  var b=document.querySelector('aside .mi[data-v="intimacoes"]');
  if(b)b.classList.toggle('hidden',MODS.intimacoes===false||!!(EU.acessos&&EU.acessos.intimacoes==='nao'));
  var box=document.getElementById('intimBox');
  if(box)box.classList.toggle('hidden',MODS.intimacoes===false);
  aplicarInpiMenu();atualizarBadgeInpi();
}
function renderModulos(){
  var el=document.getElementById('vw-modulos');if(!el)return;
  el.innerHTML='<div class="row"><h2>Módulos</h2></div>'+skl();
  carregarModulos().then(desenhaModulos);
}
function desenhaModulos(){
  var el=document.getElementById('vw-modulos');if(!el)return;
  var h='<div class="row"><h2>Módulos</h2></div>'+
    '<p class="mini" style="margin:-6px 0 16px;max-width:640px">Os próximos recursos chegam por aqui. Quando um ficar pronto, você liga só o que faz sentido pro seu escritório — e desliga quando quiser, sem perder nada.</p>';
  if(MOD_PEND)h+='<div class="card mini" style="margin-bottom:12px">Peça pra HENRIQUECER ativar os módulos (migração no banco) — por enquanto vale o padrão.</div>';
  h+='<div class="modgrid">';
  var cat=MOD_CAT;
  cat.forEach(function(m){
    var inf=MOD_INFO[m.id];if(!inf)return;
    var on=!!MODS[m.id];
    h+='<div class="modc'+(m.pronto?'':' breve')+'"><div class="modi"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(MOD_SVG[inf[0]]||'')+'</svg></div>'+
      '<div style="flex:1;min-width:0"><b>'+esc(inf[1])+'</b><p class="mini">'+esc(inf[2])+'</p></div>'+
      (m.pronto?'<label class="sw" title="'+(on?'Desligar':'Ligar')+'"><input type="checkbox"'+(on?' checked':'')+(MOD_PEND?' disabled':'')+' onchange="mudarModulo(\\''+m.id+'\\',this.checked,this)"/><i></i></label>':'<span class="chip ipc">Em breve</span>')+
      '</div>';
  });
  h+='</div>';
  el.innerHTML=h;
}
function mudarModulo(id,on,inp){
  if(inp)inp.disabled=true;
  api('/api/crm/modulos',{method:'PATCH',body:JSON.stringify({id:id,ligado:on})})
    .then(function(d){MODS=d.modulos||MODS;aplicarModulos();desenhaModulos();toast((MOD_INFO[id]||['',id])[1]+(on?' ligado — já está no menu':' desligado — saiu do menu'))})
    .catch(function(e){if(inp){inp.disabled=false;inp.checked=!on}toast(e.message,'erro')});
}
// =============== MARCAS NO INPI (módulo) ===============
// O escritório cadastra os processos de marca (e, se quiser, o nome do procurador). Toda semana o
// servidor lê a revista do INPI e os despachos aparecem aqui pedindo um destino: demanda ou "ciente".
var MK={ligado:false,pend:false,marcas:[],lista:[],total:0,naoTratadas:0,status:'sem_destino',q:'',offset:0,sel:{},verificando:false,conferidoAte:null,janela:6,limites:{},carregando:false,voltas:0};
var MK_TRATAR_ID=null,MK_BUSCA_T=null,MK_POLL_T=null;
function inpiVisivel(){return MODS.inpi===true&&!(EU.acessos&&EU.acessos.intimacoes==='nao')}
function inpiEdita(){return !!EU.admin||!EU.acessos||EU.acessos.intimacoes==='edita'}
function inpiNaTela(){var el=document.getElementById('vw-inpi');return !!el&&!el.classList.contains('hidden')}
function aplicarInpiMenu(){
  var b=document.querySelector('aside .mi[data-v="inpi"]');if(b)b.classList.toggle('hidden',!inpiVisivel());
  if(!inpiVisivel()){MK.naoTratadas=0;if(inpiNaTela())irPara('modulos')}
  pintarBadgeInpi();
}
function pintarBadgeInpi(){
  var b=document.getElementById('inpiN');if(!b)return;
  var n=inpiVisivel()?(MK.naoTratadas||0):0;
  b.textContent=n>99?'99+':String(n);b.classList.toggle('hidden',!n);
}
function atualizarBadgeInpi(){
  if(!inpiVisivel())return;
  api('/api/crm/inpi?limite=1').then(function(d){if(!d||!d.ligado||d.pendenteMigracao)return;MK.naoTratadas=d.naoTratadas||0;pintarBadgeInpi()}).catch(function(){});
}
function mkNome(p){
  var m=null;for(var k=0;k<MK.marcas.length;k++){if(MK.marcas[k].tipo==='processo'&&MK.marcas[k].valor===p.processo&&MK.marcas[k].rotulo){m=MK.marcas[k].rotulo;break}}
  return m||p.marca||('Processo '+p.processo);
}
function mkData(p){var d=String(p.data||'');return d.length===10?d.slice(8,10)+'/'+d.slice(5,7):'—'}
function mkUrl(){
  var st=MK.status==='acomp'?'sem_destino':MK.status;
  var p=['status='+st,'limite=50','offset='+(MK.offset||0)];
  if(MK.q)p.push('q='+encodeURIComponent(MK.q));
  return '/api/crm/inpi?'+p.join('&');
}
function renderInpi(){
  var el=document.getElementById('vw-inpi');if(!el)return;
  el.innerHTML='<div class="row"><h2>Marcas <small class="mini" style="font-weight:500">· INPI</small></h2></div>'+skl();
  MK.offset=0;MK.sel={};MK.voltas=0;carregarInpi();
}
function carregarInpi(){
  if(MK.carregando)return;MK.carregando=true;clearTimeout(MK_POLL_T);
  api(mkUrl()).then(function(d){
    MK.carregando=false;
    MK.ligado=!!(d&&d.ligado);MK.pend=!!(d&&d.pendenteMigracao);
    if(MK.ligado&&!MK.pend){
      MK.marcas=d.marcas||[];
      MK.lista=MK.offset?MK.lista.concat(d.publicacoes||[]):(d.publicacoes||[]);
      MK.total=d.total||0;MK.naoTratadas=d.naoTratadas||0;MK.verificando=!!d.verificando;MK.conferidoAte=d.conferidoAte||null;MK.falha=d.revistaComFalha||null;MK.janela=d.janela||6;MK.limites=d.limites||{};
      if(!MK.marcas.length&&MK.status!=='acomp')MK.status='acomp';
    }
    desenhaInpi();pintarBadgeInpi();
    // cadastro novo ainda sendo procurado nas revistas anteriores: olha de novo daqui a pouco
    if(MK.verificando&&MK.voltas<40&&inpiNaTela()){MK.voltas++;MK_POLL_T=setTimeout(function(){if(inpiNaTela())mkAtualizaQuieto()},4000)}
  }).catch(function(e){MK.carregando=false;var el=document.getElementById('vw-inpi');if(el)el.innerHTML='<div class="row"><h2>Marcas <small class="mini" style="font-weight:500">· INPI</small></h2></div><div class="vazio">Erro: '+esc(e.message)+'</div>'});
}
// atualiza sem atrapalhar quem está digitando ou com um despacho aberto
function mkAtualizaQuieto(){
  var a=document.activeElement,el=document.getElementById('vw-inpi');
  var ocupado=(a&&el&&el.contains(a)&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA')&&a.value)||Object.keys(MK.sel).length||!!(document.getElementById('modal')&&document.getElementById('modal').innerHTML);
  if(ocupado){MK_POLL_T=setTimeout(function(){if(inpiNaTela())mkAtualizaQuieto()},4000);return}
  MK.offset=0;carregarInpi();
}
function mkAbasHtml(){
  var abas=[['sem_destino','Sem destino',MK.naoTratadas],['todas','Todos',null],['tratadas','Tratados',null],['acomp','Acompanhados',MK.marcas.length]];
  return '<div class="ipabas">'+abas.map(function(a){
    return '<button class="'+(MK.status===a[0]?'on':'')+'" onclick="mudarAbaInpi(\\''+a[0]+'\\')">'+a[1]+(a[2]?' <span class="ipn'+(a[0]==='sem_destino'?' am':'')+'">'+a[2]+'</span>':'')+'</button>'}).join('')+'</div>';
}
function desenhaInpi(){
  var el=document.getElementById('vw-inpi');if(!el)return;
  var h='<div class="row"><h2>Marcas <small class="mini" style="font-weight:500">· INPI</small></h2>';
  if(MK.ligado&&!MK.pend&&MK.marcas.length&&MK.status!=='acomp'&&inpiEdita())h+='<div class="ipacoes"><button class="btn sm" onclick="mudarAbaInpi(\\'acomp\\')">+ Acompanhar processo</button></div>';
  h+='</div>';
  if(!MK.ligado){el.innerHTML=h+'<div class="card">O módulo Marcas no INPI está desligado neste escritório. O administrador liga em <b>Módulos</b>.</div>';return}
  if(MK.pend){el.innerHTML=h+'<div class="card">O módulo Marcas no INPI ainda está sendo preparado pra este escritório — avise a HENRIQUECER.</div>';return}
  if(!MK.marcas.length){
    h+='<div class="card"><h3>'+ic('tag')+' Acompanhe as marcas dos seus clientes</h3>'+
      '<div class="mini" style="margin:6px 0 2px;max-width:660px">O INPI publica a Revista da Propriedade Industrial toda terça-feira. Cadastre o número do processo de cada marca e o CRM lê a revista por você: cada despacho aparece aqui, avisa no celular e pede um destino — vira demanda ou "ciente".</div></div>';
    el.innerHTML=h+mkAcompHtml();return;
  }
  h+='<div class="mkst" id="mkst">'+(MK.verificando?ic('clock',13)+' Procurando nas últimas '+MK.janela+' revistas… a lista atualiza sozinha.':(MK.conferidoAte?ic('check',13)+' Revista conferida até a nº '+esc(String(MK.conferidoAte))+'. A próxima sai na terça-feira.':''))+'</div>';
  if(MK.falha)h+='<div class="asalerta" id="mkfalha">'+ic('clock',15)+'<span>Não estou conseguindo ler a revista nº '+esc(String(MK.falha))+' no site do INPI. Sigo tentando sozinho, e as revistas seguintes esperam por ela. Enquanto isso, confira essa revista direto no <a href="https://revistas.inpi.gov.br/rpi/" target="_blank" rel="noopener">site do INPI</a>.</span></div>';
  h+=mkAbasHtml();
  if(MK.status==='acomp'){el.innerHTML=h+mkAcompHtml();return}
  h+='<div class="ipfiltros"><input id="mkQ" placeholder="Buscar por nº do processo, nome da marca, titular ou despacho" value="'+esc(MK.q)+'" oninput="buscarInpi(this.value)"/>'+(MK.q?'<button class="btn ghost sm" onclick="MK.q=\\'\\';recarregarInpi()">Limpar busca</button>':'')+'</div>';
  var ed=inpiEdita(),nsel=Object.keys(MK.sel).length;
  h+='<div class="iplote'+(nsel?'':' hidden')+'" id="mkLote"><b id="mkLoteN">'+nsel+' selecionado(s)</b>'+
    (MK.status==='tratadas'?'<button class="btn sm" onclick="loteInpi(\\'reabrir\\',this)">Voltar pra sem destino</button>':'<button class="btn sm" onclick="loteInpi(\\'tratar\\',this)" title="Vistos e sem providência a tomar">Ciente — sem prazo</button>')+
    '<button class="btn ghost sm" onclick="MK.sel={};desenhaInpi()">Limpar seleção</button></div>';
  if(!MK.lista.length){
    var msg=MK.q?['Nada encontrado','Nenhum despacho com essa busca.']:MK.status==='sem_destino'?['Tudo com destino','Nenhum despacho esperando decisão. Quando sair algo na revista, aparece aqui.']:MK.status==='tratadas'?['Nenhum despacho tratado ainda','Os despachos que virarem demanda ou ganharem "ciente" ficam aqui.']:['Nenhum despacho ainda','Nada saiu nas últimas revistas pros processos acompanhados.'];
    el.innerHTML=h+'<div class="card">'+vz(msg[0],msg[1])+'</div>';return;
  }
  var todasSel=MK.lista.every(function(i){return MK.sel[i.id]});
  h+='<div class="card iplista"><div class="iphead">'+(ed?'<label><input type="checkbox" style="width:auto"'+(todasSel?' checked':'')+' onchange="selTodasInpi(this.checked)"/> Selecionar os '+MK.lista.length+' carregados</label>':'<span></span>')+
    '<span class="mini">'+MK.lista.length+' de '+MK.total+'</span></div>';
  MK.lista.forEach(function(p,ix){
    var tx=String(p.referencia||p.texto||'');
    h+='<div class="iprow'+(p.lida?' lida':'')+'">'+
      (ed?'<input type="checkbox" style="width:auto;margin-top:3px"'+(MK.sel[p.id]?' checked':'')+' onchange="selInpi(\\''+p.id+'\\',this.checked)"/>':'')+
      '<div class="ipdata">'+mkData(p)+'<small>RPI '+esc(String(p.revista||''))+'</small></div>'+
      '<div class="ipcorpo" onclick="abrirInpi('+ix+')">'+
        '<div><b>'+esc(mkNome(p))+'</b>'+(p.lida?'':' <span class="chip ipc">novo</span>')+(p.tratada===false?' <span class="chip ipc am">sem destino</span>':'')+(p.via==='procurador'?' <span class="chip ipc" title="Entrou pelo nome do procurador cadastrado">procurador</span>':'')+'</div>'+
        '<div class="mkdesp">'+esc(p.despacho||'Despacho')+'</div>'+
        '<div class="mini">Processo '+esc(p.processo)+(p.titular?' · '+esc(String(p.titular).slice(0,80)):'')+(p.classes?' · classe '+esc(p.classes):'')+'</div>'+
        (tx?'<div class="ipteor">'+esc(tx.slice(0,220))+(tx.length>220?'…':'')+'</div>':'')+
      '</div>'+
      (ed?'<div class="ipbts"><button class="btn sm" onclick="demandaDoInpi('+ix+')">+ demanda</button>'+(p.tratada===false?'<button class="btn ghost sm" onclick="tratarInpi('+ix+',this)">Ciente</button>':'')+'</div>':'')+
      '</div>';
  });
  if(MK.lista.length<MK.total)h+='<button class="btn ghost" style="width:100%;margin-top:10px" onclick="maisInpi(this)">Carregar mais ('+(MK.total-MK.lista.length)+' restantes)</button>';
  h+='<div class="mini" style="margin-top:10px;opacity:.75">Fonte: Revista da Propriedade Industrial (INPI) · confira sempre o despacho na revista oficial</div></div>';
  el.innerHTML=h;
}
function mkAcompHtml(){
  var ed=inpiEdita();
  var procs=MK.marcas.filter(function(m){return m.tipo==='processo'}),nomes=MK.marcas.filter(function(m){return m.tipo==='procurador'});
  var sit=function(m){return m.verificado_ate?'conferido até a RPI '+esc(String(m.verificado_ate)):'procurando nas últimas '+MK.janela+' revistas…'};
  var h='<div class="card"><h3 class="cth">'+ic('tag',16)+'Processos de marca <small class="mini" style="font-weight:500">'+procs.length+(MK.limites.processos?' de '+MK.limites.processos:'')+'</small></h3>';
  if(ed)h+='<div class="mkform"><input id="mk_num" inputmode="numeric" maxlength="16" placeholder="Número do processo (9 dígitos)" onkeydown="if(event.key===\\'Enter\\')addMarcaInpi(\\'processo\\')"/>'+
    '<input id="mk_rot" maxlength="120" placeholder="Apelido — marca e cliente (opcional)" onkeydown="if(event.key===\\'Enter\\')addMarcaInpi(\\'processo\\')"/>'+
    '<button class="btn" id="mk_bt" onclick="addMarcaInpi(\\'processo\\')">Acompanhar</button></div><div class="erroMsg" id="mk_err"></div>';
  if(!procs.length)h+='<div class="mini" style="margin-top:4px">Nenhum processo cadastrado ainda.'+(ed?' O número fica no protocolo do pedido e na busca de marcas do INPI.':'')+'</div>';
  procs.forEach(function(m){
    h+='<div class="mkrow"><div class="mkid"><b>'+esc(m.valor)+'</b>'+(m.rotulo?'<span>'+esc(m.rotulo)+'</span>':'')+'</div><span class="mini">'+sit(m)+'</span>'+
      (ed?'<button class="btn ghost sm" title="Trocar o apelido" onclick="renomearMarcaInpi(\\''+m.id+'\\')">Apelido</button><button class="btn ghost sm" style="color:var(--erro)" onclick="removerMarcaInpi(\\''+m.id+'\\',this)">Remover</button>':'')+'</div>';
  });
  h+='</div>';
  h+='<div class="card"><h3 class="cth">'+ic('scale',16)+'Pelo nome do procurador <small class="mini" style="font-weight:500">opcional</small></h3>'+
    '<p class="mini" style="margin:0 0 10px;max-width:660px">Escreva o nome do escritório ou do advogado <b>como ele sai nas publicações do INPI</b>. O CRM passa a trazer todo processo em que esse nome aparece como procurador, inclusive os que ninguém cadastrou aqui. Maiúsculas, acentos e pontuação não importam; o resto do nome precisa ser igual.</p>';
  if(ed)h+='<div class="mkform"><input id="mk_proc" maxlength="160" placeholder="Nome do procurador, igual ao da revista" onkeydown="if(event.key===\\'Enter\\')addMarcaInpi(\\'procurador\\')"/>'+
    '<button class="btn" id="mk_bt2" onclick="addMarcaInpi(\\'procurador\\')">Acompanhar</button></div><div class="erroMsg" id="mk_err2"></div>';
  nomes.forEach(function(m){
    h+='<div class="mkrow"><div class="mkid"><b>'+esc(m.rotulo||m.valor)+'</b></div><span class="mini">'+sit(m)+'</span>'+
      (ed?'<button class="btn ghost sm" style="color:var(--erro)" onclick="removerMarcaInpi(\\''+m.id+'\\',this)">Remover</button>':'')+'</div>';
  });
  return h+'</div>';
}
function mudarAbaInpi(a){MK.status=a;MK.offset=0;MK.sel={};MK.q='';carregarInpi()}
function recarregarInpi(){MK.offset=0;MK.sel={};carregarInpi()}
function maisInpi(bt){if(bt){bt.disabled=true;bt.textContent='Carregando…'}MK.offset=MK.lista.length;carregarInpi()}
function buscarInpi(v){
  clearTimeout(MK_BUSCA_T);
  MK_BUSCA_T=setTimeout(function(){
    MK.q=String(v||'').trim();recarregarInpi();
    setTimeout(function(){var i=document.getElementById('mkQ');if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length)}catch(e){}}},350);
  },450);
}
function selInpi(id,on){
  if(on)MK.sel[id]=1;else delete MK.sel[id];
  var n=Object.keys(MK.sel).length,b=document.getElementById('mkLote'),t=document.getElementById('mkLoteN');
  if(b)b.classList.toggle('hidden',!n);if(t)t.textContent=n+' selecionado(s)';
}
function selTodasInpi(on){MK.sel={};if(on)MK.lista.forEach(function(p){MK.sel[p.id]=1});desenhaInpi()}
function loteInpi(acao,bt){
  var ids=Object.keys(MK.sel);if(!ids.length)return;
  if(bt)bt.disabled=true;
  api('/api/crm/inpi/publicacoes/lote',{method:'POST',body:JSON.stringify({ids:ids,acao:acao})})
    .then(function(d){toast((d.alteradas||0)+(acao==='reabrir'?' despacho(s) de volta em sem destino':' despacho(s) marcado(s) como ciente'));recarregarInpi()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function addMarcaInpi(tipo){
  var proc=tipo==='procurador';
  var inp=document.getElementById(proc?'mk_proc':'mk_num'),rot=document.getElementById('mk_rot'),err=document.getElementById(proc?'mk_err2':'mk_err'),bt=document.getElementById(proc?'mk_bt2':'mk_bt');
  if(!inp||!err)return;err.textContent='';
  var v=inp.value.trim();
  if(!proc){var dg=v.replace(/\\D/g,'');if(dg.length<6||dg.length>9){err.textContent='O número do processo de marca tem 9 dígitos — confira.';inp.focus();return}}
  else if(v.length<5){err.textContent='Escreva o nome como ele aparece nas publicações do INPI.';inp.focus();return}
  if(bt)bt.disabled=true;
  api('/api/crm/inpi/marcas',{method:'POST',body:JSON.stringify({tipo:tipo,valor:v,rotulo:proc?'':(rot?rot.value.trim():'')})})
    .then(function(){toast(proc?'Procurador cadastrado — procurando nas últimas revistas':'Processo cadastrado — procurando nas últimas revistas');MK.status='acomp';MK.voltas=0;MK.offset=0;carregarInpi()})
    .catch(function(e){if(bt)bt.disabled=false;err.textContent=e.message});
}
function renomearMarcaInpi(id){
  var m=null;MK.marcas.forEach(function(x){if(x.id===id)m=x});if(!m)return;
  var v=prompt('Apelido do processo '+m.valor+' (ex.: nome da marca e do cliente):',m.rotulo||'');
  if(v===null)return;
  api('/api/crm/inpi/marcas/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({rotulo:v})})
    .then(function(){m.rotulo=String(v).trim().slice(0,120)||null;desenhaInpi()}).catch(function(e){toast(e.message,'erro')});
}
function removerMarcaInpi(id,bt){
  if(!confirm('Parar de acompanhar? Os despachos já recebidos continuam na lista; só não chegam os próximos.'))return;
  if(bt)bt.disabled=true;
  api('/api/crm/inpi/marcas/'+encodeURIComponent(id),{method:'DELETE'})
    .then(function(){toast('Removido da lista de acompanhados');MK.offset=0;carregarInpi()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function abrirInpi(ix){
  var p=MK.lista[ix];if(!p)return;
  var ed=inpiEdita();
  var linha=function(r,v){return v?'<div class="mkcampo"><span>'+r+'</span><b>'+esc(v)+'</b></div>':''};
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('tag')+' '+esc(p.despacho||'Despacho')+'</h3>'+
    '<div class="mini" style="margin:4px 0 10px">Revista '+esc(String(p.revista||''))+(p.data?' · '+dataBR(p.data):'')+(p.codigo?' · '+esc(p.codigo):'')+'</div>'+
    '<label>Processo</label><input value="'+esc(p.processo)+'" readonly onclick="this.select()"/>'+
    '<div class="mkcampos">'+linha('Marca',p.marca?(p.marca+(p.apresentacao?' ('+p.apresentacao+')':'')):'')+linha('Titular',p.titular)+linha('Procurador',p.procurador)+linha('Classe',p.classes)+'</div>'+
    (p.texto?'<label>Texto do despacho</label><textarea rows="7" readonly style="font-size:12.5px;line-height:1.55">'+esc(p.texto)+'</textarea>':'<div class="mini" style="margin-top:8px">Este despacho saiu sem texto complementar na revista.</div>')+
    (p.referencia?'<div class="pop" style="margin:10px 0 0"><b>Referência da lei:</b> '+esc(p.referencia)+' A data da demanda não é preenchida sozinha — confira o prazo e a contagem.</div>':'')+
    '<a class="btn ghost sm" style="margin-top:8px;display:inline-flex" href="https://revistas.inpi.gov.br/rpi/" target="_blank" rel="noopener">Abrir a revista no site do INPI</a>'+
    (ed?'<div style="display:flex;gap:8px;margin-top:12px"><button class="btn" style="flex:1" onclick="fecharModal();demandaDoInpi('+ix+')">+ Criar demanda</button>'+
      (p.tratada===false?'<button class="btn ghost" style="flex:1" title="Visto e sem providência — sai da lista de pendentes" onclick="tratarInpi('+ix+',this)">Ciente — sem prazo</button>':'<button class="btn ghost" style="flex:1" onclick="reabrirInpi('+ix+',this)">Voltar pra sem destino</button>')+'</div>':''));
  if(!p.lida&&ed){p.lida=true;api('/api/crm/inpi/publicacoes/lote',{method:'POST',body:JSON.stringify({ids:[p.id],acao:'lida'})}).catch(function(){});desenhaInpi()}
}
function tratarInpi(ix,bt){
  var p=MK.lista[ix];if(!p)return;
  if(bt){bt.disabled=true;bt.textContent='Salvando…'}
  api('/api/crm/inpi/publicacoes/lote',{method:'POST',body:JSON.stringify({ids:[p.id],acao:'tratar'})})
    .then(function(){fecharModal();toast('Despacho tratado — sem prazo a cumprir');recarregarInpi()})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Ciente'}toast(e.message,'erro')});
}
function reabrirInpi(ix,bt){
  var p=MK.lista[ix];if(!p)return;
  if(bt)bt.disabled=true;
  api('/api/crm/inpi/publicacoes/lote',{method:'POST',body:JSON.stringify({ids:[p.id],acao:'reabrir'})})
    .then(function(){fecharModal();toast('Despacho de volta em sem destino');recarregarInpi()})
    .catch(function(e){if(bt)bt.disabled=false;toast(e.message,'erro')});
}
function tratarInpiSilencioso(id){
  api('/api/crm/inpi/publicacoes/lote',{method:'POST',body:JSON.stringify({ids:[id],acao:'tratar'})}).then(function(){if(inpiNaTela())recarregarInpi();else atualizarBadgeInpi()}).catch(function(){});
}
function demandaDoInpi(ix){
  var p=MK.lista[ix];if(!p)return;
  // Prazo honesto: a lei é citada como referência, mas a data fica em branco — quem conta é o advogado.
  var pre={titulo:('INPI · '+mkNome(p)+' · '+(p.despacho||'despacho')).slice(0,140),
    detalhes:'Processo de marca nº '+p.processo+' — despacho publicado na Revista da Propriedade Industrial '+(p.revista||'')+(p.data?' de '+dataBR(p.data):'')+'.'+(p.referencia?'\\nReferência da lei: '+p.referencia:'')+'\\nConfira o prazo e a contagem antes de protocolar.'};
  modalNovaDemanda(null,pre);
  MK_TRATAR_ID=p.tratada===false?p.id:null;
}
// ----- aviso de andamento ao cliente (manual: o advogado revisa e envia) -----
var MOVS_AVISADAS={};
function chaveMov(m){return ((CASO&&CASO.lead&&CASO.lead.id)||'')+'|'+String(m.data||'')+'|'+String(m.nome||'')}
function avisarMov(i){
  var m=(MOVS_CASO||[])[i];if(!m||!CASO||!CASO.lead)return;
  var nome=String(CASO.lead.nome||'').trim().split(/\\s+/)[0]||'';
  var d0=new Date(m.data);var quando=isNaN(d0.getTime())?'':' em '+d0.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
  var txt='Olá'+(nome?', '+nome:'')+'! Tudo bem?\\n\\n'+
    'Passando pra te manter por dentro: o seu processo teve uma movimentação'+quando+': '+String(m.nome||'').trim()+(m.complemento?' ('+String(m.complemento).trim()+')':'')+'.\\n\\n'+
    'Seguimos acompanhando de perto. Se for preciso alguma providência da sua parte, a gente te avisa por aqui. Qualquer dúvida, é só responder.';
  abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>'+ic('chat')+' Avisar o cliente do andamento</h3>'+
   '<p class="mini">A mensagem sai agora pelo WhatsApp do escritório, como mensagem sua. Edite à vontade antes de enviar.</p>'+
   '<p class="mini" style="margin-top:6px">O nome da movimentação vem do tribunal, em linguagem técnica. Explique com as suas palavras e confira a decisão antes de falar em resultado.</p>'+
   '<label>Mensagem</label><textarea id="av_tx" rows="8">'+esc(txt)+'</textarea>'+
   '<div class="erroMsg" id="av_err"></div>'+
   '<button class="btn" style="width:100%;margin-top:10px" id="av_bt" onclick="enviarAvisoMov('+i+')">Enviar pro cliente</button>');
}
function enviarAvisoMov(i){
  var m=(MOVS_CASO||[])[i];if(!m||!CASO||!CASO.lead)return;
  var tx=((document.getElementById('av_tx')||{}).value||'').trim();
  var er=document.getElementById('av_err');var bt=document.getElementById('av_bt');
  if(!tx){if(er)er.textContent='Escreva a mensagem.';return}
  if(bt){if(bt.disabled)return;bt.disabled=true;bt.textContent='Enviando…'}
  var chave=chaveMov(m);
  api('/api/crm/leads/'+CASO.lead.id+'/responder',{method:'POST',body:JSON.stringify({texto:tx})})
    .then(function(){MOVS_AVISADAS[chave]=true;fecharModal();toast('Aviso enviado pro cliente no WhatsApp ✓');var b=document.getElementById('avmov'+i);if(b)b.textContent='Avisado ✓'})
    .catch(function(e){if(bt){bt.disabled=false;bt.textContent='Enviar pro cliente'}if(er)er.textContent=e.message});
}
function demandaDaMov(i){
  var m=(MOVS_CASO||[])[i];if(!m)return;
  modalNovaDemanda(CASO,{titulo:'Processo: '+m.nome,prazo:dataISOdias(5),detalhes:'Prazo padrão de 5 dias só pra não esquecer — ajuste conforme o ato e o caso.'});
}
function modalNovaDemanda(leadId,pre){
  var selLead=leadId&&typeof leadId==='object'?((leadId.lead&&leadId.lead.id)||leadId.id||''):(leadId||'');
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Nova demanda</h3>'+
  '<label>O que precisa ser feito? *</label><input id="d_tit" placeholder="Ex: protocolar petição do João"/>'+
  '<label>Detalhes (opcional)</label><textarea id="d_desc" rows="2"></textarea>'+
  praQuemHtml(null)+
  '<div class="duo"><div><label>Prazo</label><input id="d_prazo" type="date"/></div><div></div></div>'+
  '<div class="duo"><div><label>Prioridade</label><select id="d_pri"><option value="baixa">Baixa</option><option value="normal" selected>Normal</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></div>'+
  '<div><label>Repetir</label><select id="d_rec"><option value="">Não repete</option><option value="semanal">Toda semana</option><option value="mensal">Todo mês</option></select></div></div>'+
  '<label>Checklist (opcional)</label><div id="d_ck"></div>'+
  '<div style="display:flex;gap:6px;margin-top:4px"><input id="d_ckn" placeholder="Ex: juntar documentos" style="flex:1" onkeydown="if(event.key===\\'Enter\\'){event.preventDefault();addCk()}"/><button class="btn ghost sm" onclick="addCk()">+ Passo</button></div>'+
  leadBuscaHtml(selLead)+
  '<div class="erroMsg" id="d_erro"></div>'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarNovaDemanda()">Criar demanda</button>';
  abrirModal(h);
  ENV_TMP=[];GRUPO_TMP='';pintarPraQuem();
  CK_TMP=[];CK_DEM=null;INTIM_TRATAR_ID=null;MK_TRATAR_ID=null;renderCk();
  if(pre){
    var pt=document.getElementById('d_tit');if(pt&&pre.titulo)pt.value=pre.titulo;
    var pp=document.getElementById('d_prazo');if(pp&&pre.prazo)pp.value=pre.prazo;
    var pd=document.getElementById('d_desc');if(pd&&pre.detalhes)pd.value=pre.detalhes;
    modalBase();
  }
}
function salvarNovaDemanda(){
  var body={titulo:document.getElementById('d_tit').value.trim(),descricao:document.getElementById('d_desc').value.trim(),
    prazo:document.getElementById('d_prazo').value||null,
    recorrencia:document.getElementById('d_rec').value,
    prioridade:document.getElementById('d_pri').value,checklist:CK_TMP,
    lead_id:document.getElementById('d_lead').value||null};
  camposPraQuem(body);
  if(INTIM_TRATAR_ID)body.origem='intimacao';
  if(!body.titulo){document.getElementById('d_erro').textContent='Descreva a demanda.';return}
  api('/api/crm/demandas',{method:'POST',body:JSON.stringify(body)})
    .then(function(){if(INTIM_TRATAR_ID){tratarIntimSilenciosa(INTIM_TRATAR_ID);INTIM_TRATAR_ID=null}if(MK_TRATAR_ID){tratarInpiSilencioso(MK_TRATAR_ID);MK_TRATAR_ID=null}fecharModal();toast('Demanda criada');
      if(CASO)abrirCaso(CASO.lead.id);else carregarDemandas()})
    .catch(function(e){document.getElementById('d_erro').textContent='Erro: '+e.message});
}
function abrirDemanda(id){
  var d=DEMANDAS.find(function(x){return x.id===id});if(!d)return;
  ENV_TMP=envolvidosDe(d).slice();GRUPO_TMP=d.grupo_id||'';
  var podeApagar=!d.criado_por||souCriador(d)||DM.admin;
  var botaoFeito='';
  if(d.status==='feita'){
    botaoFeito=paraConferir(d)||DM.admin
      ?'<button class="btn ghost sm" style="color:var(--ok);border-color:rgba(62,207,142,.5)" onclick="moverDemanda(\\''+d.id+'\\',\\'concluida\\')">'+ic('check',13)+' Conferir e encerrar</button><button class="btn ghost sm" onclick="devolverDemanda(\\''+d.id+'\\')">Devolver</button>'
      :'<span class="mini" style="align-self:center">Aguardando '+esc(String(d.criado_por_nome||'quem passou').split(/\\s+/)[0])+' conferir</span>';
  }else if(d.status!=='concluida'){
    botaoFeito='<button class="btn ghost sm" style="color:var(--ok);border-color:rgba(62,207,142,.5)" onclick="moverDemanda(\\''+d.id+'\\',\\'concluida\\')">'+ic('check',13)+' '+(d.criado_por&&!souCriador(d)?'Marcar como feita':'Concluir')+'</button>';
  }else botaoFeito='<button class="btn ghost sm" onclick="moverDemanda(\\''+d.id+'\\',\\'a_fazer\\')">Reabrir</button>';
  var quem=d.criado_por_nome?'<p class="mini" style="margin:-4px 0 6px">Passada por <b>'+esc(d.criado_por_nome)+'</b> em '+new Date(d.created_at).toLocaleDateString('pt-BR')+(d.visibilidade==='envolvidos'?' · '+ic('lock',11)+' só quem está nela vê':'')+'</p>':'';
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Demanda</h3>'+quem+
  '<label>Título</label><input id="d_tit" value="'+esc(d.titulo)+'"/>'+
  '<label>Detalhes</label><textarea id="d_desc" rows="2">'+esc(d.descricao||'')+'</textarea>'+
  praQuemHtml(d)+
  '<div class="duo"><div><label>Prazo</label><input id="d_prazo" type="date" value="'+esc(d.prazo?String(d.prazo).slice(0,10):'')+'"/></div><div></div></div>'+
  '<div class="duo"><div><label>Prioridade</label><select id="d_pri">'+
    ['baixa','normal','alta','urgente'].map(function(p){return '<option value="'+p+'"'+((d.prioridade||'normal')===p?' selected':'')+'>'+p.charAt(0).toUpperCase()+p.slice(1)+'</option>'}).join('')+'</select></div>'+
  '<div><label>Repetir</label><select id="d_rec">'+
    '<option value=""'+(!d.recorrencia?' selected':'')+'>Não repete</option>'+
    '<option value="semanal"'+(d.recorrencia==='semanal'?' selected':'')+'>Toda semana</option>'+
    '<option value="mensal"'+(d.recorrencia==='mensal'?' selected':'')+'>Todo mês</option></select></div></div>'+
  (d.recorrencia?'<p class="mini" style="margin:4px 0 0">↻ Recorrente: ao concluir, a próxima é criada sozinha com o prazo seguinte.</p>':'')+
  leadBuscaHtml(d.lead_id)+
  '<label>Checklist</label><div id="d_ck"></div>'+
  '<div style="display:flex;gap:6px;margin-top:4px"><input id="d_ckn" placeholder="Novo passo" style="flex:1" onkeydown="if(event.key===\\'Enter\\'){event.preventDefault();addCk()}"/><button class="btn ghost sm" onclick="addCk()">+ Passo</button></div>'+
  '<div class="erroMsg" id="d_erro"></div>'+
  '<div class="dmfoot"><button class="btn sm" onclick="salvarDemanda(\\''+d.id+'\\')">Salvar</button>'+
  (d.status==='a_fazer'?'<button class="btn ghost sm" onclick="moverDemanda(\\''+d.id+'\\',\\'em_andamento\\')">Iniciar</button>':'')+
  botaoFeito+
  (podeAgendaEd()?'<button class="btn ghost sm" id="dmAud" title="Abre o agendamento já como audiência, com o cliente desta demanda. A data e a hora você informa" onclick="audienciaDaDemanda(\\''+d.id+'\\')">'+ic('scale',13)+' Criar audiência</button>':'')+
  (podeApagar?'<button class="btn danger sm" onclick="excluirDemanda(\\''+d.id+'\\')">Excluir</button>':'')+'</div>'+
  histHtml(d.id);
  abrirModal(h);
  pintarPraQuem();
  CK_TMP=(Array.isArray(d.checklist)?d.checklist:[]).map(function(i){return {t:i.t,ok:!!i.ok}});CK_DEM=d.id;renderCk();
  carregarHist(d.id);
}
function salvarDemanda(id){
  var body={titulo:document.getElementById('d_tit').value.trim(),descricao:document.getElementById('d_desc').value.trim(),
    prazo:document.getElementById('d_prazo').value||null,
    recorrencia:document.getElementById('d_rec').value,
    prioridade:document.getElementById('d_pri').value,checklist:CK_TMP,
    lead_id:document.getElementById('d_lead').value||null};
  camposPraQuem(body);
  api('/api/crm/demandas/'+id,{method:'PATCH',body:JSON.stringify(body)})
    .then(function(){fecharModal();carregarDemandas()})
    .catch(function(e){document.getElementById('d_erro').textContent='Erro: '+e.message});
}
function moverDemanda(id,st){
  api('/api/crm/demandas/'+id,{method:'PATCH',body:JSON.stringify({status:st})})
    .then(function(r){aposMover(r,st)})
    .catch(function(e){toast(e.message,'erro')});
}
function excluirDemanda(id){
  if(!confirm('Excluir esta demanda?'))return;
  api('/api/crm/demandas/'+id,{method:'DELETE'}).then(function(){fecharModal();carregarDemandas()}).catch(function(e){toast(e.message,'erro')});
}
function concluirDemandaCaso(id){
  api('/api/crm/demandas/'+id,{method:'PATCH',body:JSON.stringify({status:'concluida'})})
    .then(function(r){toast(r&&r.status==='feita'?'Marcada como feita. Foi pra quem passou conferir':'Demanda concluída');if(CASO)abrirCaso(CASO.lead.id)})
    .catch(function(e){toast(e.message,'erro')});
}
// ---------- Checklist da demanda (passos) ----------
var CK_TMP=[],CK_DEM=null;
function renderCk(){
  var el=document.getElementById('d_ck');if(!el)return;
  if(!CK_TMP.length){el.innerHTML='<p class="mini" style="margin:2px 0">Sem passos — adicione abaixo pra quebrar a demanda em etapas.</p>';return}
  var h='';
  CK_TMP.forEach(function(i,ix){
    h+='<div class="ckrow"><label style="display:flex;gap:8px;align-items:center;margin:0;cursor:pointer;flex:1;font-size:13px;text-transform:none;letter-spacing:0">'+
       '<input type="checkbox" style="width:auto"'+(i.ok?' checked':'')+' onchange="toggleCk('+ix+')"/>'+
       '<span'+(i.ok?' style="opacity:.55;text-decoration:line-through"':'')+'>'+esc(i.t)+'</span></label>'+
       '<button class="bic" title="Remover passo" onclick="delCk('+ix+')">×</button></div>';
  });
  el.innerHTML=h;
}
function ckSalvar(){
  if(!CK_DEM)return;
  api('/api/crm/demandas/'+CK_DEM,{method:'PATCH',body:JSON.stringify({checklist:CK_TMP})})
    .then(function(){var d=DEMANDAS.find(function(x){return x.id===CK_DEM});if(d)d.checklist=CK_TMP.slice()})
    .catch(function(e){toast(e.message,'erro')});
}
function toggleCk(ix){if(!CK_TMP[ix])return;CK_TMP[ix].ok=!CK_TMP[ix].ok;if(!CK_DEM)MODAL_MEXEU=true;renderCk();ckSalvar()}
function addCk(){var i=document.getElementById('d_ckn');var t=(i&&i.value||'').trim();if(!t)return;CK_TMP.push({t:t,ok:false});if(i)i.value='';if(!CK_DEM)MODAL_MEXEU=true;renderCk();ckSalvar()}
function delCk(ix){CK_TMP.splice(ix,1);if(!CK_DEM)MODAL_MEXEU=true;renderCk();ckSalvar()}
// ---------- Rotinas (passo a passo padrão por tipo de caso) ----------
var WFS=[],WF_TMP=[],WF_ID=null;
function abrirRotinas(){
  api('/api/crm/workflows').then(function(r){
    WFS=r.workflows||[];
    if(r.pendenteMigracao){toast('Peça ao suporte pra ativar as Rotinas (migração pendente)','erro');return}
    var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Rotinas do escritório</h3>'+
      '<p class="mini" style="margin-top:-6px">O passo a passo padrão de cada tipo de caso. Aplicou no cliente, todas as demandas nascem de uma vez — com prazos contados de hoje.</p>';
    if(!WFS.length)h+='<p class="mini">Nenhuma rotina ainda. Ex.: "Aposentadoria INSS" com os passos procuração, documentos, requerimento e acompanhamento.</p>';
    WFS.forEach(function(w,ix){
      h+='<div style="display:flex;gap:8px;align-items:center;padding:9px 0;border-bottom:1px solid var(--linha)">'+
        '<div style="flex:1;min-width:0"><b style="font-size:13.5px">'+esc(w.nome)+'</b><div class="mini">'+(w.itens||[]).length+' passo(s)</div></div>'+
        '<button class="btn sm" onclick="modalAplicarRotina('+ix+')">Aplicar</button>'+
        '<button class="btn ghost sm" onclick="modalEditarRotina('+ix+')">Editar</button>'+
        '<button class="bic" title="Excluir rotina" onclick="excluirRotina('+ix+')">×</button></div>';
    });
    h+='<button class="btn" style="width:100%;margin-top:12px" onclick="modalEditarRotina(null)">+ Nova rotina</button>';
    abrirModal(h);
  }).catch(function(e){toast(e.message,'erro')});
}
function modalEditarRotina(ix){
  var w=ix===null?null:WFS[ix];
  WF_ID=w?w.id:null;
  WF_TMP=w?(w.itens||[]).map(function(i){return {titulo:i.titulo,prazo_dias:(i.prazo_dias===0||i.prazo_dias)?i.prazo_dias:null,prioridade:i.prioridade||'normal'}}):[];
  var h='<button class="fechar" onclick="fecharModal()">×</button><h3>'+(w?'Editar rotina':'Nova rotina')+'</h3>'+
    '<label>Nome da rotina *</label><input id="wf_nome" placeholder="Ex: Aposentadoria INSS" value="'+esc(w?w.nome:'')+'"/>'+
    '<label>Passos — cada um vira uma demanda (prazo em dias a partir da aplicação)</label><div id="wf_itens"></div>'+
    '<button class="btn ghost sm" style="margin-top:6px" onclick="addPassoWf()">+ Passo</button>'+
    '<div class="erroMsg" id="wf_erro"></div>'+
    '<button class="btn" style="width:100%;margin-top:12px" onclick="salvarRotina()">Salvar rotina</button>';
  abrirModal(h);
  if(!WF_TMP.length)WF_TMP.push({titulo:'',prazo_dias:null,prioridade:'normal'});
  renderPassosWf();
}
function renderPassosWf(){
  var el=document.getElementById('wf_itens');if(!el)return;
  var h='';
  WF_TMP.forEach(function(p,ix){
    h+='<div style="display:flex;gap:6px;margin:6px 0;align-items:center">'+
      '<span class="mini" style="min-width:16px;text-align:right">'+(ix+1)+'.</span>'+
      '<input style="flex:1;min-width:0" placeholder="O que fazer" value="'+esc(p.titulo||'')+'" oninput="WF_TMP['+ix+'].titulo=this.value"/>'+
      '<input type="number" min="0" max="365" style="width:70px" placeholder="dias" title="Prazo em dias" value="'+((p.prazo_dias===0||p.prazo_dias)?p.prazo_dias:'')+'" oninput="WF_TMP['+ix+'].prazo_dias=this.value===\\'\\'?null:parseInt(this.value,10)"/>'+
      '<select style="width:96px" onchange="WF_TMP['+ix+'].prioridade=this.value">'+
        ['baixa','normal','alta','urgente'].map(function(pr){return '<option value="'+pr+'"'+((p.prioridade||'normal')===pr?' selected':'')+'>'+pr+'</option>'}).join('')+'</select>'+
      '<button class="bic" title="Remover" onclick="WF_TMP.splice('+ix+',1);MODAL_MEXEU=true;renderPassosWf()">×</button></div>';
  });
  el.innerHTML=h;
}
function addPassoWf(){WF_TMP.push({titulo:'',prazo_dias:null,prioridade:'normal'});if(MODAL_SUJO)MODAL_MEXEU=true;renderPassosWf()}
function salvarRotina(){
  var nome=document.getElementById('wf_nome').value.trim();
  var itens=WF_TMP.filter(function(p){return (p.titulo||'').trim()});
  if(!nome){document.getElementById('wf_erro').textContent='Dê um nome pra rotina.';return}
  if(!itens.length){document.getElementById('wf_erro').textContent='Adicione pelo menos um passo.';return}
  var req=WF_ID?api('/api/crm/workflows/'+WF_ID,{method:'PATCH',body:JSON.stringify({nome:nome,itens:itens})})
              :api('/api/crm/workflows',{method:'POST',body:JSON.stringify({nome:nome,itens:itens})});
  req.then(function(){toast('Rotina salva');abrirRotinas()})
     .catch(function(e){document.getElementById('wf_erro').textContent='Erro: '+e.message});
}
function excluirRotina(ix){
  var w=WFS[ix];if(!w)return;
  if(!confirm('Excluir a rotina "'+w.nome+'"? As demandas já criadas continuam.'))return;
  api('/api/crm/workflows/'+w.id,{method:'DELETE'}).then(function(){abrirRotinas()}).catch(function(e){toast(e.message,'erro')});
}
function modalAplicarRotina(ix,leadId){
  var abrir=function(){
    if(!WFS.length){toast('Crie uma rotina primeiro: aba Demandas, botão Rotinas','erro');return}
    var optsW=WFS.map(function(w,i){return '<option value="'+i+'"'+(i===ix?' selected':'')+'>'+esc(w.nome)+' ('+(w.itens||[]).length+' passos)</option>'}).join('');
    var optsL='<option value="">— escolha o cliente —</option>'+LEADS.map(function(l){return '<option value="'+l.id+'"'+(l.id===leadId?' selected':'')+'>'+esc(l.nome||'(sem nome)')+'</option>'}).join('');
    var h='<button class="fechar" onclick="fecharModal()">×</button><h3>Aplicar rotina</h3>'+
      '<label>Rotina</label><select id="ap_wf">'+optsW+'</select>'+
      '<label>Cliente</label><select id="ap_lead">'+optsL+'</select>'+
      '<label>Responsável (opcional)</label><input id="ap_resp" placeholder="Quem toca — recebe aviso no celular"/>'+
      '<div class="erroMsg" id="ap_erro"></div>'+
      '<button class="btn" style="width:100%;margin-top:12px" onclick="aplicarRotina()">Criar as demandas</button>';
    abrirModal(h);
  };
  var prontoLeads=LEADS.length?Promise.resolve():api('/api/crm/leads').then(function(r){LEADS=r.leads||[]});
  var prontoWfs=WFS.length?Promise.resolve():api('/api/crm/workflows').then(function(r){WFS=r.workflows||[]});
  Promise.all([prontoLeads,prontoWfs]).then(abrir).catch(function(e){toast(e.message,'erro')});
}
function aplicarRotina(){
  var w=WFS[parseInt(document.getElementById('ap_wf').value,10)];
  var lead=document.getElementById('ap_lead').value;
  if(!w){document.getElementById('ap_erro').textContent='Escolha a rotina.';return}
  if(!lead){document.getElementById('ap_erro').textContent='Escolha o cliente.';return}
  api('/api/crm/workflows/'+w.id+'/aplicar',{method:'POST',body:JSON.stringify({lead_id:lead,responsavel:document.getElementById('ap_resp').value.trim()})})
    .then(function(r){fecharModal();toast((r.criadas||0)+' demanda(s) criadas da rotina');if(typeof CASO!=='undefined'&&CASO)abrirCaso(CASO.lead.id);else carregarDemandas()})
    .catch(function(e){document.getElementById('ap_erro').textContent='Erro: '+e.message});
}

// boot
document.getElementById('lSenha').addEventListener('keydown',function(e){if(e.key==='Enter')fazerLogin()});
var lgv=document.getElementById('lgver');if(lgv)lgv.textContent='v'+VERSAO;
var ACESSO=new URLSearchParams(location.search).get('acesso');
if(ACESSO){
  fetch('/api/crm/acesso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ACESSO})})
    .then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'erro');return d})})
    .then(function(d){
      localStorage.setItem(TK,d.token);
      localStorage.setItem('crm_nome',d.nome||'');
      localStorage.setItem('crm_esc',d.escritorio||'');
      history.replaceState(null,'','/crm');
      iniciar();
    })
    .catch(function(e){var el=document.getElementById('lErro');if(el)el.textContent=e.message});
}
else if(CONVITE){telaCadastro()}
else if(tk()){api('/api/crm/leads').then(iniciar).catch(function(){sair()})}
</script>
</body>
</html>`;

// ---------- PWA: manifest, service worker e ícones ----------
const MANIFEST = JSON.stringify({
  name: 'HENRIQUECER CRM',
  short_name: 'Henriquecer',
  start_url: '/crm',
  scope: '/crm',
  display: 'standalone',
  background_color: '#0b0a07',
  theme_color: '#0b0a07',
  icons: [
    { src: '/crm/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: '/crm/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
});

// Service worker: recebe o push e mostra a notificação; clique abre o CRM.
const SW = `self.addEventListener('install',function(e){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(clients.claim())});
self.addEventListener('fetch',function(){});
self.addEventListener('push',function(e){
  var d={};try{d=e.data?e.data.json():{}}catch(err){}
  e.waitUntil(self.registration.showNotification(d.titulo||'HENRIQUECER CRM',{
    body:d.corpo||'',icon:'/crm/icone-192.png',badge:'/crm/icone-192.png',
    tag:(d.tipo||'crm')+Date.now(),data:{url:'/crm'}}));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(function(ws){
    for(var i=0;i<ws.length;i++){if(ws[i].url.indexOf('/crm')>-1)return ws[i].focus()}
    return clients.openWindow('/crm');
  }));
});`;

export async function crmAppRoutes(app: FastifyInstance): Promise<void> {
  // comprimidas uma vez, na subida do servidor (a tela do CRM é grande: ~600 KB sem compressão)
  const HTML_PRONTO = prepararTexto(HTML);
  const PRINT_PRONTO = HTML2CANVAS ? prepararTexto(HTML2CANVAS) : null;
  app.get('/crm', async (req, reply) => enviarTexto(req, reply, 'text/html; charset=utf-8', HTML_PRONTO));
  app.get('/crm/print.js', async (req, reply) => {
    if (!PRINT_PRONTO) return reply.code(404).send('');
    return enviarTexto(req, reply, 'text/javascript; charset=utf-8', PRINT_PRONTO, 'public, max-age=86400');
  });
  app.get('/crm/manifest.json', async (_req, reply) => {
    reply.header('Content-Type', 'application/manifest+json').send(MANIFEST);
  });
  // Na raiz pra poder controlar o escopo /crm
  app.get('/crm-sw.js', async (_req, reply) => {
    reply.header('Content-Type', 'text/javascript; charset=utf-8').send(SW);
  });
  const icones: Array<[string, string]> = [
    ['/crm/icone-512.png', ICONE_512],
    ['/crm/icone-192.png', ICONE_192],
    ['/crm/icone-180.png', ICONE_180],
  ];
  for (const [rota, b64] of icones) {
    app.get(rota, async (_req, reply) => {
      reply
        .header('Content-Type', 'image/png')
        .header('Cache-Control', 'public, max-age=86400')
        .send(Buffer.from(b64, 'base64'));
    });
  }
}

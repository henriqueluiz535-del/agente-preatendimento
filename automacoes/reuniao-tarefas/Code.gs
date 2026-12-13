/**
 * ============================================================
 * HENRIQUECER — Squad 1: Reunião → Tarefas
 * ============================================================
 * Roda dentro do Google Workspace (Apps Script). A cada 10 min procura
 * transcrições novas do Meet no Drive desta conta, manda para o Gemini e:
 *   1. registra tudo na planilha "HENRIQUECER — Tarefas das reuniões";
 *   2. envia por e-mail o resumo + tarefas + rascunho de recado ao cliente;
 *   3. (opcional) posta no grupo da operação no WhatsApp via Júria.
 *
 * Instalação (uma vez por Workspace — operação e comercial):
 *   1. script.google.com → Novo projeto → cole este arquivo.
 *   2. Configurações do projeto (engrenagem) → Propriedades do script:
 *        GEMINI_API_KEY   = chave do Gemini (AI Studio)
 *        EMAILS           = henrique@..., messias@...   (separados por vírgula)
 *        TIPO             = operacao   ou   comercial
 *      (opcionais, fase 2 — WhatsApp)
 *        JURIA_URL        = https://seu-dominio-da-juria
 *        JURIA_ADMIN_KEY  = a ADMIN_API_KEY do .env da Júria
 *        GRUPO_OPERACAO   = JID do grupo (ex: 1203630...@g.us)
 *   3. Selecione a função  instalar  e clique em Executar. Autorize.
 * ============================================================
 */

const MODELO = 'gemini-3.8-flash';
const JANELA_INICIAL_HORAS = 24; // na 1ª execução, olha só as últimas 24h

// ------------------------------------------------------------ instalação

function instalar() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'processarNovas')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('processarNovas').timeBased().everyMinutes(10).create();
  planilha_(); // cria a planilha se não existir
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ULTIMA_VERIFICACAO')) {
    p.setProperty('ULTIMA_VERIFICACAO', new Date(Date.now() - JANELA_INICIAL_HORAS * 3600e3).toISOString());
  }
  Logger.log('✅ Instalado. Planilha: ' + planilha_().getUrl());
  processarNovas();
}

// ------------------------------------------------------------ rotina

function processarNovas() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const p = PropertiesService.getScriptProperties();
    const desde = new Date(p.getProperty('ULTIMA_VERIFICACAO') || Date.now() - JANELA_INICIAL_HORAS * 3600e3);
    const agora = new Date();
    const feitos = idsProcessados_();

    const q =
      "mimeType = 'application/vnd.google-apps.document' and modifiedDate > '" +
      desde.toISOString() +
      "' and (title contains 'Transcri' or title contains 'Transcript' or title contains 'Anotações')";
    const arquivos = DriveApp.searchFiles(q);
    let n = 0;
    while (arquivos.hasNext() && n < 10) {
      const arq = arquivos.next();
      if (feitos.has(arq.getId())) continue;
      // Espera a transcrição "assentar" (o Meet escreve aos poucos).
      if (agora - arq.getLastUpdated() < 5 * 60e3) continue;
      try {
        processarArquivo_(arq);
        n++;
      } catch (e) {
        console.error('Falha em ' + arq.getName() + ': ' + e);
      }
    }
    // Recua 15 min para não perder arquivos que ainda estavam "assentando".
    p.setProperty('ULTIMA_VERIFICACAO', new Date(agora.getTime() - 15 * 60e3).toISOString());
  } finally {
    lock.releaseLock();
  }
}

function processarArquivo_(arq) {
  const texto = DocumentApp.openById(arq.getId()).getBody().getText();
  if (texto.trim().length < 300) return; // reunião vazia/curta demais
  const tipo = (prop_('TIPO') || 'operacao').toLowerCase();
  const r = analisar_(arq.getName(), texto.slice(0, 120000), tipo);
  registrar_(arq, r, tipo);
  enviarEmail_(arq, r, tipo);
  enviarWhatsApp_(r, tipo);
}

// ------------------------------------------------------------ IA

function contexto_(tipo) {
  const base =
    'Você é o assistente de operação da HENRIQUECER Assessoria Digital, agência de tráfego pago e tecnologia para ADVOGADOS. ' +
    'Time: Henrique (diretor, closer, financeiro, decisões), Isaac (SDR; às vezes faz reunião de venda) e Messias (gestor de tráfego, design, edição de vídeo, landing pages e atendimento ao cliente). ' +
    'Produtos: gestão de tráfego (Meta/Google), Júria (assistente de IA no WhatsApp que faz a triagem dos leads do escritório), CRM no celular, Academy. ' +
    'Regras: nenhuma mudança de verba, preço ou negociação é feita sem aprovação do Henrique; ' +
    'material de advogado respeita a publicidade da OAB (sem prometer resultado, sem captação indevida, sem mercantilização). ' +
    'Responda em português do Brasil, objetivo, sem inventar nada que não esteja na transcrição.';
  if (tipo === 'comercial') {
    return (
      base +
      ' Esta é uma REUNIÃO DE VENDA. Além das tarefas, monte a passagem de bastão para a operação: ' +
      'o que foi vendido, dados do escritório, áreas de atuação, dores, promessas feitas pelo vendedor e objeções. ' +
      'E dê um feedback ao vendedor (Henrique ou Isaac): o que fez bem, onde perdeu força, como tratou as objeções e uma sugestão prática para a próxima. ' +
      'Se o vendedor prometeu algo que a HENRIQUECER não entrega ou que fere a OAB, coloque nos alertas.'
    );
  }
  return base + ' Esta é uma reunião da OPERAÇÃO com um cliente (alinhamento, onboarding, resultado, pedido de ajuste).';
}

const ESQUEMA = {
  type: 'object',
  properties: {
    cliente: { type: 'string', description: 'Nome do escritório/advogado cliente, se identificável.' },
    resumo: { type: 'string', description: 'Resumo em 3-6 frases do que foi tratado e decidido.' },
    tarefas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tarefa: { type: 'string' },
          responsavel: { type: 'string', enum: ['Messias', 'Henrique', 'Isaac', 'Cliente', 'IA'] },
          frente: { type: 'string', enum: ['tráfego', 'criativo', 'vídeo', 'landing page', 'Júria/CRM', 'atendimento', 'comercial', 'financeiro', 'outro'] },
          prazo: { type: 'string', description: 'Prazo combinado ou sugerido (ex: hoje, 48h, sexta).' },
          ia_adianta: { type: 'boolean', description: 'true se a IA consegue rascunhar isso (copy, roteiro, texto de LP, relatório, configuração da Júria).' },
          precisa_aprovacao: { type: 'boolean', description: 'true se envolve verba, preço, contrato ou promessa ao cliente.' },
        },
        required: ['tarefa', 'responsavel', 'frente', 'prazo'],
      },
    },
    alertas: {
      type: 'array',
      items: { type: 'string' },
      description: 'Riscos: cliente insatisfeito ou falando em cancelar, pedido que fere a OAB, promessa perigosa, cobrança/pagamento.',
    },
    passagem_de_bastao: {
      type: 'string',
      description: 'Só em reunião de venda: o que foi vendido, dados do escritório, áreas, dores, promessas e objeções. Vazio nas demais.',
    },
    vendedor: { type: 'string', description: 'Só em reunião de venda: quem conduziu (Henrique, Isaac ou outro).' },
    feedback_vendedor: {
      type: 'string',
      description: 'Só em reunião de venda: o que fez bem, onde perdeu força, objeções e uma sugestão prática. Vazio nas demais.',
    },
    resultado_venda: { type: 'string', enum: ['fechou', 'proposta enviada', 'follow-up', 'perdida', 'não se aplica'] },
    mensagem_cliente: {
      type: 'string',
      description: 'Rascunho curto para o grupo do cliente no WhatsApp: "o que combinamos e próximos passos". Tom cordial e profissional. Um humano revisa antes de enviar.',
    },
  },
  required: ['resumo', 'tarefas', 'alertas', 'mensagem_cliente'],
};

function analisar_(titulo, transcricao, tipo) {
  const corpo = {
    systemInstruction: { parts: [{ text: contexto_(tipo) }] },
    contents: [{ role: 'user', parts: [{ text: 'Título da reunião: ' + titulo + '\n\nTRANSCRIÇÃO:\n' + transcricao }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: ESQUEMA,
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingLevel: 'LOW' },
    },
  };
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODELO + ':generateContent';
  let ultimoErro = '';
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': prop_('GEMINI_API_KEY') },
      payload: JSON.stringify(corpo),
      muteHttpExceptions: true,
    });
    const code = resp.getResponseCode();
    if (code === 200) {
      const j = JSON.parse(resp.getContentText());
      const parts = (j.candidates && j.candidates[0].content && j.candidates[0].content.parts) || [];
      const bruto = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join('');
      return JSON.parse(bruto);
    }
    ultimoErro = code + ' ' + resp.getContentText().slice(0, 300);
    Utilities.sleep(5000 * (tentativa + 1));
  }
  throw new Error('Gemini falhou: ' + ultimoErro);
}

// ------------------------------------------------------------ saídas

function planilha_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('PLANILHA_ID');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {}
  }
  const ss = SpreadsheetApp.create('HENRIQUECER — Tarefas das reuniões');
  const t = ss.getSheets()[0].setName('Tarefas');
  t.appendRow(['Data', 'Cliente', 'Tarefa', 'Responsável', 'Frente', 'Prazo', 'IA adianta', 'Precisa aprovação', 'Status', 'Reunião']);
  t.setFrozenRows(1);
  const r = ss.insertSheet('Reuniões');
  r.appendRow(['Data', 'Tipo', 'Cliente', 'Resumo', 'Alertas', 'Passagem de bastão', 'Recado para o cliente', 'Arquivo', 'arquivo_id', 'Vendedor', 'Resultado', 'Feedback do vendedor']);
  r.setFrozenRows(1);
  p.setProperty('PLANILHA_ID', ss.getId());
  return ss;
}

function idsProcessados_() {
  const aba = planilha_().getSheetByName('Reuniões');
  const n = aba.getLastRow();
  if (n < 2) return new Set();
  return new Set(aba.getRange(2, 9, n - 1, 1).getValues().map((l) => l[0]));
}

function registrar_(arq, r, tipo) {
  const ss = planilha_();
  const data = arq.getDateCreated();
  const cliente = r.cliente || arq.getName();
  ss.getSheetByName('Reuniões').appendRow([
    data, tipo, cliente, r.resumo, (r.alertas || []).join('\n'), r.passagem_de_bastao || '', r.mensagem_cliente, arq.getUrl(), arq.getId(),
    r.vendedor || '', r.resultado_venda || '', r.feedback_vendedor || '',
  ]);
  const t = ss.getSheetByName('Tarefas');
  (r.tarefas || []).forEach((x) =>
    t.appendRow([data, cliente, x.tarefa, x.responsavel, x.frente, x.prazo, x.ia_adianta ? 'sim' : '', x.precisa_aprovacao ? 'SIM' : '', 'a fazer', arq.getUrl()])
  );
}

function enviarEmail_(arq, r, tipo) {
  const emails = prop_('EMAILS');
  if (!emails) return;
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const linhas = (r.tarefas || [])
    .map(
      (x) =>
        '<tr><td>' + esc(x.tarefa) + '</td><td>' + esc(x.responsavel) + '</td><td>' + esc(x.frente) + '</td><td>' + esc(x.prazo) +
        '</td><td>' + (x.ia_adianta ? '✦ IA' : '') + (x.precisa_aprovacao ? ' ⚠️ aprovar' : '') + '</td></tr>'
    )
    .join('');
  const alertas = (r.alertas || []).length
    ? '<h3 style="color:#b00">⚠️ Alertas</h3><ul>' + r.alertas.map((a) => '<li>' + esc(a) + '</li>').join('') + '</ul>'
    : '';
  const bastao = r.passagem_de_bastao ? '<h3>Passagem de bastão para a operação</h3><p>' + esc(r.passagem_de_bastao) + '</p>' : '';
  const feedback = r.feedback_vendedor
    ? '<h3>Feedback para ' + esc(r.vendedor || 'o vendedor') + (r.resultado_venda ? ' · ' + esc(r.resultado_venda) : '') + '</h3><p>' + esc(r.feedback_vendedor) + '</p>'
    : '';
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:720px">' +
    '<h2>' + esc(r.cliente || arq.getName()) + '</h2><p>' + esc(r.resumo) + '</p>' + alertas + bastao + feedback +
    '<h3>Tarefas</h3><table border="1" cellpadding="6" style="border-collapse:collapse;font-size:14px">' +
    '<tr><th>Tarefa</th><th>Quem</th><th>Frente</th><th>Prazo</th><th></th></tr>' + linhas + '</table>' +
    '<h3>Rascunho de recado para o grupo do cliente</h3><p style="background:#f4f4f4;padding:10px;white-space:pre-wrap">' + esc(r.mensagem_cliente) + '</p>' +
    '<p style="color:#888;font-size:12px">Revise antes de enviar ao cliente. <a href="' + arq.getUrl() + '">Transcrição</a> · <a href="' + planilha_().getUrl() + '">Planilha de tarefas</a></p></div>';
  const prefixo = (r.alertas || []).length ? '⚠️ ' : '';
  MailApp.sendEmail({
    to: emails,
    subject: prefixo + '[' + (tipo === 'comercial' ? 'Venda' : 'Reunião') + '] ' + (r.cliente || arq.getName()) + ' — ' + (r.tarefas || []).length + ' tarefa(s)',
    htmlBody: html,
  });
}

function enviarWhatsApp_(r, tipo) {
  const url = prop_('JURIA_URL'), chave = prop_('JURIA_ADMIN_KEY'), grupo = prop_('GRUPO_OPERACAO');
  if (!url || !chave || !grupo) return; // fase 2
  const tarefas = (r.tarefas || []).map((x) => '• ' + x.tarefa + ' — *' + x.responsavel + '* (' + x.prazo + ')' + (x.precisa_aprovacao ? ' ⚠️' : '')).join('\n');
  const alertas = (r.alertas || []).length ? '\n\n⚠️ ' + r.alertas.join('\n⚠️ ') : '';
  const texto = '📋 *' + (tipo === 'comercial' ? 'Venda' : 'Reunião') + ': ' + (r.cliente || '') + '*\n' + r.resumo + '\n\n' + tarefas + alertas;
  UrlFetchApp.fetch(url.replace(/\/$/, '') + '/admin/agencia/mensagem', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-admin-key': chave },
    payload: JSON.stringify({ grupo: grupo, texto: texto }),
    muteHttpExceptions: true,
  });
}

function prop_(nome) {
  return PropertiesService.getScriptProperties().getProperty(nome);
}

// Teste manual: processa a transcrição mais recente, mesmo que já vista.
function testarUltima() {
  const it = DriveApp.searchFiles(
    "mimeType = 'application/vnd.google-apps.document' and (title contains 'Transcri' or title contains 'Transcript' or title contains 'Anotações')"
  );
  let maisNova = null;
  while (it.hasNext()) {
    const f = it.next();
    if (!maisNova || f.getLastUpdated() > maisNova.getLastUpdated()) maisNova = f;
  }
  if (!maisNova) return Logger.log('Nenhuma transcrição encontrada no Drive desta conta.');
  processarArquivo_(maisNova);
  Logger.log('✅ Processado: ' + maisNova.getName() + ' — veja o e-mail e a planilha.');
}

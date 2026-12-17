module.exports.MOCKS = () => {
  document.getElementById('telaLogin').classList.add('hidden');
  document.getElementById('telaApp').classList.remove('hidden');
  document.getElementById('temaBt').classList.remove('hidden');
  document.getElementById('uNome').textContent = 'Dra. Ana Silva';
  document.getElementById('uEsc').textContent = 'Silva & Andrade Advocacia';
  window.aplicarTema();
  const agora = Date.now();
  const iso = (off) => new Date(agora + off).toISOString();
  const d10 = (off) => iso(off).slice(0, 10);
  const H = 3600000, D = 86400000;

  window.LEADS = [
    { id: 'l1', nome: 'Maria Souza', etapa: 'qualificado', area_juridica: 'Salário-maternidade', urgencia: 'alta', resumo_caso: 'INSS negou o pedido; bebê nasceu em outubro', origem: 'anúncio', created_at: iso(-D - 2 * H), updated_at: iso(-600000), conversation_id: 'c1', conversations: { contato: '5582999110001', status: 'encaminhado', nome_contato: 'Maria Souza' } },
    { id: 'l2', nome: 'João Pereira', etapa: 'novo', area_juridica: 'BPC/LOAS', resumo_caso: 'Filho autista, primeira solicitação', origem: 'anúncio', created_at: iso(-D - 5 * H), updated_at: iso(-2 * H), conversation_id: 'c2', conversations: { contato: '5582999110002', status: 'ativo', nome_contato: 'João Pereira' } },
    { id: 'l7', nome: 'Paula Ferreira', etapa: 'novo', area_juridica: 'Pensão por morte', origem: 'anúncio', created_at: iso(-D - 8 * H), updated_at: iso(-D - 8 * H), conversation_id: 'c7', conversations: { contato: '5582999110007', status: 'ativo', nome_contato: 'Paula Ferreira' } },
    { id: 'l3', nome: 'Rita Almeida', etapa: 'reuniao', area_juridica: 'Revisão de benefício', origem: 'indicação', created_at: iso(-3 * D), updated_at: iso(-D), conversation_id: 'c3', conversations: { contato: '5582999110003', status: 'pausado', nome_contato: 'Rita Almeida' } },
    { id: 'l4', nome: 'Carlos Mota', etapa: 'proposta', area_juridica: 'Trabalhista', origem: 'anúncio', created_at: iso(-5 * D), updated_at: iso(-2 * D), conversation_id: 'c4', conversations: { contato: '5582999110004', status: 'encaminhado', nome_contato: 'Carlos Mota' } },
    { id: 'l5', nome: 'Fernanda Lima', etapa: 'fechado', area_juridica: 'Previdenciário', origem: 'indicação', created_at: iso(-20 * D), updated_at: iso(-2 * D), conversation_id: 'c5', conversations: { contato: '5582999110005', status: 'encaminhado', nome_contato: 'Fernanda Lima' } },
    { id: 'l6', nome: 'Roberto Nunes', etapa: 'fechado', area_juridica: 'Trabalhista', origem: 'anúncio', created_at: iso(-30 * D), updated_at: iso(-8 * D), conversation_id: 'c6', conversations: { contato: '5582999110006', status: 'encaminhado', nome_contato: 'Roberto Nunes' } },
  ];

  const serie7 = []; const tot7 = [3, 5, 2, 7, 4, 6, 3];
  for (let i = 6; i >= 0; i--) serie7.push({ dia: d10(-i * D), total: tot7[6 - i] });
  const serie14 = []; const tot14 = [2, 3, 1, 4, 2, 3, 4, 3, 5, 2, 7, 4, 6, 3];
  for (let i = 13; i >= 0; i--) serie14.push({ dia: d10(-i * D), total: tot14[13 - i] });

  const eventosMes = [
    { id: 'e1', tipo: 'reuniao', titulo: 'Reunião com Maria Souza', inicio: iso(3 * H), local: 'Meet', status: 'pendente', lead_id: 'l1' },
    { id: 'e2', tipo: 'audiencia', titulo: 'Audiência — Fernanda Lima × INSS', inicio: iso(5 * H), local: 'Fórum de Maceió', status: 'pendente', lead_id: 'l5' },
    { id: 'e3', tipo: 'followup', titulo: 'Cobrar documentos do Carlos', inicio: iso(D + 2 * H), status: 'pendente', lead_id: 'l4' },
    { id: 'e4', tipo: 'reuniao', titulo: 'Rita Almeida — revisão', inicio: iso(2 * D + 4 * H), local: 'presencial', status: 'pendente', lead_id: 'l3' },
    { id: 'e5', tipo: 'reuniao', titulo: 'Fechamento — João Pereira', inicio: iso(6 * D + 3 * H), local: 'Meet', status: 'pendente', lead_id: 'l2' },
    { id: 'e6', tipo: 'audiencia', titulo: 'Audiência trabalhista — Roberto', inicio: iso(9 * D + 2 * H), local: '2ª Vara do Trabalho', status: 'pendente', lead_id: 'l6' },
    { id: 'e7', tipo: 'reuniao', titulo: 'Reunião de alinhamento — Fernanda', inicio: iso(-2 * D), local: 'Meet', status: 'realizada', lead_id: 'l5' },
  ];

  const mensagensL1 = [
    { role: 'user', content: 'Boa noite, vi o anúncio de vocês. O INSS negou meu salário-maternidade e eu não sei o que fazer 😔', created_at: iso(-D - 2 * H) },
    { role: 'assistant', content: 'Boa noite, Maria! Eu sou a Júria, assistente do Silva & Andrade. Sinto muito pela negativa — vou te fazer algumas perguntas rápidas pra adiantar seu caso com a equipe, tudo bem?', created_at: iso(-D - 2 * H + 60000) },
    { role: 'user', content: 'Tudo bem!', created_at: iso(-D - 2 * H + 150000) },
    { role: 'assistant', content: 'Perfeito! Me conta: seu bebê nasceu quando? E você trabalhava registrada antes do parto?', created_at: iso(-D - 2 * H + 200000) },
    { role: 'user', content: 'Nasceu em outubro. Trabalhei registrada 3 anos, saí em maio', created_at: iso(-D - 2 * H + 420000) },
    { role: 'assistant', content: 'Ótimo, Maria — com esse histórico o seu caso tem bons fundamentos. Já passei tudo pra equipe da Dra. Ana, que vai falar com você ainda hoje. 💛', created_at: iso(-D - 2 * H + 480000) },
    { role: 'advogado', origem: 'crm', content: 'Bom dia, Maria! Aqui é a Dra. Ana. Analisei o que você mandou e você tem direito, sim. Consegue vir amanhã às 10h pra assinarmos a procuração?', created_at: iso(-2 * H) },
    { role: 'user', content: 'Consigo sim, doutora! Muito obrigada 🙏', created_at: iso(-2 * H + 300000) },
  ];

  const casosLista = {
    metaDisponivel: true,
    casos: [
      { lead: { id: 'l5', nome: 'Fernanda Lima', area_juridica: 'Salário-maternidade', origem: 'indicação', updated_at: iso(-D), conversation_id: 'c5', conversations: { contato: '5582999110005' } },
        fechamento: { honorario_inicial: 4500, inicial_recebido: 1500, honorario_final_estimado: 18000, parcelas: '3x de R$ 1.500', created_at: iso(-20 * D) },
        parcelas: { pagas: 1, pendentes: 2, atrasadas: 1 },
        caso: { status: 'ativo', numero_processo: '0801234-55.2026.8.02.0001' } },
      { lead: { id: 'l6', nome: 'Roberto Nunes', area_juridica: 'Reclamação trabalhista', origem: 'anúncio', updated_at: iso(-3 * D), conversation_id: 'c6', conversations: { contato: '5582999110006' } },
        fechamento: { honorario_inicial: 2800, inicial_recebido: 2800, honorario_final_estimado: 0, created_at: iso(-8 * D) },
        parcelas: { pagas: 1, pendentes: 0, atrasadas: 0 },
        caso: { status: 'ativo', numero_processo: '0000832-35.2026.5.19.0001' } },
    ],
  };

  const dossie = {
    metaDisponivel: true,
    lead: { id: 'l5', nome: 'Fernanda Lima', area_juridica: 'Salário-maternidade', origem: 'indicação', resumo_caso: 'INSS negou o salário-maternidade; bebê nasceu em outubro. Cliente tem toda a documentação do vínculo anterior.', conversation_id: 'c5', conversations: { contato: '5582999110005' } },
    fechamentos: [{ honorario_inicial: 4500, inicial_recebido: 1500, honorario_final_estimado: 18000, parcelas: '3x de R$ 1.500' }],
    parcelas: [
      { id: 'p1', valor: 1500, vencimento: d10(-20 * D), status: 'pago', descricao: 'inicial 1/3' },
      { id: 'p2', valor: 1500, vencimento: d10(-D), status: 'pendente', descricao: 'inicial 2/3' },
      { id: 'p3', valor: 1500, vencimento: d10(25 * D), status: 'pendente', descricao: 'inicial 3/3' },
    ],
    eventos: [
      { id: 'e2', tipo: 'audiencia', titulo: 'Audiência — Fernanda Lima × INSS', inicio: iso(5 * H), local: 'Fórum de Maceió', status: 'pendente' },
      { id: 'e7', tipo: 'reuniao', titulo: 'Reunião de alinhamento', inicio: iso(-2 * D), local: 'Meet', status: 'realizada' },
    ],
    demandas: [
      { id: 'd1', titulo: 'Protocolar réplica', status: 'em_andamento', prazo: d10(2 * D), responsavel: 'Dra. Ana' },
      { id: 'd2', titulo: 'Juntar comprovantes de vínculo', status: 'concluida', prazo: d10(-5 * D), responsavel: 'Isaac' },
    ],
    caso: { status: 'ativo', numero_processo: '0801234-55.2026.8.02.0001', notas: 'Cliente prefere contato à tarde.', radar_status: 'ok', radar_checado_em: iso(-2 * H), radar_detalhe: 'Procedimento Comum Cível · 3ª Vara Cível de Maceió · TJAL', responsavel: 'Dra. Ana Silva', valor_causa: 24000, protocolo: null },
    movimentos: [
      { data: iso(-2 * D), nome: 'Juntada de Petição', complemento: 'petição intermediária' },
      { data: iso(-9 * D), nome: 'Conclusos para despacho', complemento: null },
      { data: iso(-15 * D), nome: 'Expedição de documento', complemento: 'ofício' },
      { data: iso(-30 * D), nome: 'Distribuído por sorteio', complemento: null },
    ],
    documentos: [
      { path: 't1/anexos/certidao-nascimento.pdf', em: iso(-15 * D), de: 'user' },
      { path: 't1/anexos/carteira-trabalho.jpg', em: iso(-14 * D), de: 'user' },
      { path: 't1/anexos/contrato-honorarios-assinado.pdf', em: iso(-12 * D), de: 'advogado' },
    ],
  };

  window.api = function (path) {
    if (path.indexOf('/api/crm/dashboard') === 0) {
      const quinze = path.indexOf('dias=14') > -1;
      return Promise.resolve({
        kpis: { leads_novos: quinze ? 49 : 35, em_triagem: 6, reunioes_agendadas: quinze ? 12 : 9, reunioes_realizadas: quinze ? 9 : 7, fechadas: quinze ? 5 : 4, tempo_medio_min: 4 },
        serie: quinze ? serie14 : serie7,
        serie_vendas: quinze ? serie14.map((s, i) => ({ dia: s.dia, total: [0, 2000, 0, 0, 1500, 0, 0, 3300, 0, 4500, 0, 2000, 0, 2800][i] })) : undefined,
        serie_reunioes: quinze ? serie14.map((s, i) => ({ dia: s.dia, total: [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 2, 1, 0, 1][i] })) : undefined,
        reunioes_semana: eventosMes.slice(0, 4),
        honorarios: { inicial_recebido: 14500, inicial_total: 22000, finais_estimados: 86000, contratos: 4 },
        origens: { 'anúncio': 9, 'indicação': 3 },
      });
    }
    if (path === '/api/crm/resumo-dia') return Promise.resolve({
      hoje: d10(0),
      eventos: [
        { id: 'e1', tipo: 'reuniao', titulo: 'Reunião com Maria Souza', inicio: iso(3 * H), local: 'Meet', status: 'pendente' },
        { id: 'e2', tipo: 'audiencia', titulo: 'Audiência — Fernanda Lima × INSS', inicio: iso(5 * H), local: 'Fórum de Maceió', status: 'pendente' },
      ],
      parcelas: { atrasadas: 1, atrasado_valor: 1500, hoje: 0, hoje_valor: 0, semana: 2 },
      demandas: { vencidas: 1, hoje: 2 },
      precisam: 3,
    });
    if (path === '/api/crm/leads') return Promise.resolve({ leads: window.LEADS });
    if (path.indexOf('/api/crm/eventos') === 0) return Promise.resolve({ eventos: eventosMes });
    if (path === '/api/crm/demandas') return Promise.resolve({ demandas: [
      { id: 'd1', titulo: 'Protocolar petição da Maria', responsavel: 'Dra. Ana', status: 'a_fazer', prazo: d10(-D), leads: { nome: 'Maria Souza' } },
      { id: 'd2', titulo: 'Juntar laudo médico do João', responsavel: 'Isaac', status: 'a_fazer', prazo: d10(0), leads: { nome: 'João Pereira' } },
      { id: 'd3', titulo: 'Preparar audiência da Fernanda', responsavel: 'Dra. Ana', status: 'em_andamento', prazo: d10(0), leads: { nome: 'Fernanda Lima' } },
      { id: 'd4', titulo: 'Revisar contrato do Carlos', responsavel: 'Dra. Ana', status: 'a_fazer', prazo: d10(2 * D), leads: { nome: 'Carlos Mota' } },
      { id: 'd5', titulo: 'Emitir guia de custas', responsavel: 'Isaac', status: 'a_fazer', prazo: d10(5 * D) },
      { id: 'd6', titulo: 'Organizar arquivo morto', responsavel: 'Isaac', status: 'a_fazer', prazo: null },
      { id: 'd7', titulo: 'Responder e-mail da perícia', responsavel: 'Dra. Ana', status: 'concluida', prazo: d10(0), concluida_em: iso(-H) },
    ] });
    if (path === '/api/crm/parcelas') return Promise.resolve({ parcelas: [
      { id: 'p1', lead_id: 'l5', leads: { nome: 'Fernanda Lima' }, descricao: 'honorário inicial 1/3', valor: 1500, vencimento: d10(-5 * D), status: 'pago', pago_em: iso(-5 * D) },
      { id: 'p2', lead_id: 'l5', leads: { nome: 'Fernanda Lima' }, descricao: 'honorário inicial 2/3', valor: 1500, vencimento: d10(-D), status: 'pendente' },
      { id: 'p3', lead_id: 'l5', leads: { nome: 'Fernanda Lima' }, descricao: 'honorário inicial 3/3', valor: 1500, vencimento: d10(25 * D), status: 'pendente' },
      { id: 'p4', lead_id: 'l6', leads: { nome: 'Roberto Nunes' }, descricao: 'entrada', valor: 2800, vencimento: d10(10 * D), status: 'pendente' },
    ] });
    if (path === '/api/crm/casos') return Promise.resolve(casosLista);
    if (path === '/api/crm/casos/l5') return Promise.resolve(JSON.parse(JSON.stringify(dossie)));
    if (path.indexOf('/api/crm/leads/l1/mensagens') === 0) return Promise.resolve({ mensagens: mensagensL1 });
    if (path.indexOf('/mensagens') > -1) return Promise.resolve({ mensagens: [] });
    if (path === '/api/crm/conversas-previa') return Promise.resolve({ previas: {
      l1: { role: 'user', content: 'Consigo sim, doutora! Muito obrigada 🙏' },
      l2: { role: 'assistant', content: 'Pode me mandar uma foto do laudo do seu filho?' },
      l7: { role: 'assistant', content: 'Entendi, Paula. E ele era aposentado ou ainda trabalhava?' },
      l3: { role: 'user', content: 'Doutora, consegui o extrato que a senhora pediu' },
      l4: { role: 'advogado', content: 'Carlos, segue a minuta do contrato pra você ler' },
      l5: { role: 'advogado', content: 'Fernanda, audiência confirmada pra hoje às 14h!' },
    } });
    if (path === '/api/crm/suporte') return Promise.resolve({ mensagens: [
      { id: 's1', autor: 'escritorio', autor_nome: 'Dra. Ana Silva', texto: 'Oi! Tem como colocar mais uma pessoa da equipe no CRM? A Carol entrou essa semana.', created_at: iso(-2 * D) },
      { id: 's2', autor: 'henriquecer', autor_nome: 'Suporte HENRIQUECER', texto: 'Oi, Dra. Ana! Claro — acabei de gerar o convite e mandei no WhatsApp do escritório. Ela cria a senha pelo link. 💛', created_at: iso(-2 * D + H) },
      { id: 's3', autor: 'escritorio', autor_nome: 'Dra. Ana Silva', texto: 'Perfeito, deu certo! Aproveitando: dá pra exportar os leads pra planilha?', created_at: iso(-H) },
      { id: 's4', autor: 'henriquecer', autor_nome: 'Suporte HENRIQUECER', texto: 'Dá sim — saiu hoje! Na aba Leads, botão ⬇ Exportar. Ele respeita os filtros da tela. 😉', created_at: iso(-600000) },
    ] });
    if (path === '/api/crm/sugestoes') return Promise.resolve({ sugestoes: [] });
    if (path === '/api/crm/notificacoes') return Promise.resolve({ notificacoes: [], novas: 0, suporte_novas: 0 });
    if (path === '/api/crm/fechamentos') return Promise.resolve({ fechamentos: [
      { id: 'f1', lead_id: 'l5', leads: { nome: 'Fernanda Lima' }, honorario_inicial: 4500, inicial_recebido: 1500, honorario_final_estimado: 18000, created_at: iso(-20 * D) },
      { id: 'f2', lead_id: 'l6', leads: { nome: 'Roberto Nunes' }, honorario_inicial: 2800, inicial_recebido: 2800, honorario_final_estimado: 0, created_at: iso(-8 * D) },
    ] });
    if (path === '/api/crm/fixadas') return Promise.resolve({ fixadas: ['l1'] });
    if (path === '/api/crm/whats/status') return Promise.resolve({ conectado: true });
    if (path === '/api/crm/rapidas') return Promise.resolve({ rapidas: [
      { id: 'r1', titulo: 'Documentos iniciais', tipo: 'texto', texto: 'Pra gente avançar, me manda: RG, CPF, comprovante de residência e a carta do INSS.' },
    ] });
    if (path === '/api/crm/outros') return Promise.resolve({ conversas: [] });
    if (path.indexOf('/foto') > -1) return Promise.resolve({ url: null });
    if (path.indexOf('/agendadas') > -1) return Promise.resolve({ agendadas: [] });
    if (path.indexOf('/comentarios') > -1) return Promise.resolve({ comentarios: [
      { autor: 'Isaac', texto: 'Laudo médico chegou, está na pasta do Drive também.', created_at: iso(-2 * D) },
    ] });
    return Promise.resolve({});
  };
};

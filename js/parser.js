/*
 * Produtivo — "pré-programação" que transforma fala solta em checklist.
 *
 * Não é IA: é um conjunto de regras em português.
 *  1. Quebra a fala em tokens (vírgulas, "e", "aí", "também"... viram separadores).
 *  2. Ignora muletas ("porra", "tipo", "né", "sei lá", "eu tô vendo"...).
 *  3. Reconhece OBJETOS de um dicionário (roupa, livro, relógio, fone...) e
 *     gera a ação certa pra cada um ("Colocar relógio no carregador").
 *  4. Lê o ESTADO logo depois do objeto ("no chão", "fora do lugar", "sujo").
 *  5. Reconhece frases com VERBO ("arrumar a cama", "tirar o lixo").
 *  6. Entende correções ("caderno, não, livro" → só livro).
 *  7. Palavras soltas e curtas viram itens "talvez"; frases longas sem objeto
 *     são consideradas conversa e descartadas.
 */
(function (root) {
  'use strict';

  const norm = (s) =>
    s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]/g, '');

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------------------------------------------------------------- categorias
  const CATEGORIES = {
    roupas: { label: 'Roupas', emoji: '👕', hue: 150 },
    calcados: { label: 'Calçados', emoji: '👟', hue: 30 },
    leitura: { label: 'Livros & papéis', emoji: '📚', hue: 35 },
    material: { label: 'Material', emoji: '✏️', hue: 50 },
    eletronicos: { label: 'Eletrônicos', emoji: '🎧', hue: 200 },
    cozinha: { label: 'Louça', emoji: '🍽️', hue: 20 },
    lixo: { label: 'Lixo', emoji: '🗑️', hue: 0 },
    decoracao: { label: 'Decoração', emoji: '🕯️', hue: 40 },
    cama: { label: 'Cama', emoji: '🛏️', hue: 220 },
    acessorios: { label: 'Acessórios', emoji: '🎒', hue: 280 },
    moveis: { label: 'Móveis & espaços', emoji: '🪑', hue: 100 },
    saude: { label: 'Saúde', emoji: '💊', hue: 340 },
    outros: { label: 'Outros', emoji: '📦', hue: 120 },
  };

  // ---------------------------------------------------------------- dicionário
  // [palavras (singular; plural regular é automático), categoria, ação, emoji opcional, ação se sujo]
  const OBJ = [
    [['roupa'], 'roupas', 'Dobrar e guardar {x}', '👕', 'Colocar {x} pra lavar'],
    [['camisa', 'camiseta', 'blusa', 'regata', 'polo'], 'roupas', 'Guardar {x}', '👕', 'Colocar {x} pra lavar'],
    [['calca', 'bermuda', 'short', 'shorts', 'saia', 'legging'], 'roupas', 'Dobrar e guardar {x}', '👖', 'Colocar {x} pra lavar'],
    [['casaco', 'moletom', 'jaqueta', 'blusao', 'agasalho'], 'roupas', 'Pendurar {x}', '🧥', 'Colocar {x} pra lavar'],
    [['cueca', 'calcinha', 'sutia', 'pijama', 'meia'], 'roupas', 'Guardar {x}', '🧦', 'Colocar {x} pra lavar'],
    [['toalha'], 'roupas', 'Estender {x}', '🧺', 'Colocar {x} pra lavar'],
    [['tenis', 'sapato', 'chinelo', 'sandalia', 'bota', 'pantufa'], 'calcados', 'Guardar {x} no lugar', '👟'],
    [['livro'], 'leitura', 'Guardar {x} na estante', '📚'],
    [['caderno', 'agenda', 'apostila', 'bloco', 'fichario'], 'leitura', 'Guardar {x}', '📓'],
    [['revista', 'gibi', 'jornal'], 'leitura', 'Guardar {x}', '📰'],
    [['papel', 'papeis', 'folha', 'documento', 'conta', 'boleto', 'nota', 'recibo', 'envelope', 'carta'], 'leitura', 'Organizar {x}', '📄'],
    [['diploma', 'certificado'], 'leitura', 'Pendurar ou guardar {x}', '🎓'],
    [['estojo', 'caneta', 'lapis', 'borracha', 'marcador', 'lapiseira', 'regua', 'tesoura', 'grampeador', 'post-it'], 'material', 'Guardar {x}', '✏️'],
    [['fone', 'headphone', 'headset', 'airpod', 'airpods'], 'eletronicos', 'Guardar {x} no lugar', '🎧'],
    [['relogio', 'smartwatch'], 'eletronicos', 'Colocar {x} no carregador', '⌚'],
    [['celular', 'tablet', 'kindle', 'ipad'], 'eletronicos', 'Colocar {x} pra carregar', '📱'],
    [['notebook', 'laptop', 'computador', 'pc'], 'eletronicos', 'Guardar ou carregar {x}', '💻'],
    [['carregador', 'cabo', 'fio', 'extensao', 'adaptador', 'filtro'], 'eletronicos', 'Enrolar e guardar {x}', '🔌'],
    [['controle', 'joystick', 'videogame', 'console'], 'eletronicos', 'Guardar {x}', '🎮'],
    [['mouse', 'teclado', 'monitor', 'webcam', 'microfone', 'caixinha'], 'eletronicos', 'Ajeitar {x}', '⌨️'],
    [['ventilador', 'aquecedor', 'umidificador'], 'eletronicos', 'Limpar ou guardar {x}', '🌀'],
    [['pilha', 'bateria', 'powerbank'], 'eletronicos', 'Guardar {x}', '🔋'],
    [['copo', 'caneca', 'xicara', 'prato', 'talher', 'garfo', 'faca', 'colher', 'pote', 'tigela', 'louca', 'marmita', 'vasilha'], 'cozinha', 'Levar {x} pra cozinha', '🍽️'],
    [['garrafa', 'squeeze', 'garrafinha'], 'cozinha', 'Levar {x} pra cozinha', '🍶'],
    [['lixo', 'embalagem', 'sacola', 'saco', 'lata', 'latinha', 'guardanapo', 'lenco', 'casca', 'resto', 'bituca'], 'lixo', 'Jogar {x} fora', '🗑️'],
    [['caixa', 'papelao'], 'lixo', 'Desmontar ou guardar {x}', '📦'],
    [['vela', 'incenso', 'enfeite', 'porta-retrato', 'vaso'], 'decoracao', 'Colocar {x} no lugar', '🕯️'],
    [['planta'], 'decoracao', 'Regar {x}', '🪴'],
    [['quadro', 'poster', 'pôster'], 'decoracao', 'Pendurar {x}', '🖼️'],
    [['luminaria', 'abajur', 'lampada'], 'decoracao', 'Ajeitar {x}', '💡'],
    [['perfume', 'desodorante', 'creme', 'hidratante'], 'decoracao', 'Guardar {x}', '🧴'],
    [['cama'], 'cama', 'Arrumar {x}', '🛏️'],
    [['lencol', 'lencois', 'coberta', 'cobertor', 'edredom', 'manta', 'fronha'], 'cama', 'Dobrar {x}', '🛏️', 'Colocar {x} pra lavar'],
    [['travesseiro', 'almofada'], 'cama', 'Ajeitar {x}', '🛏️'],
    [['mochila', 'bolsa', 'carteira', 'necessaire', 'mala'], 'acessorios', 'Guardar {x} no lugar', '🎒'],
    [['chave', 'oculos', 'bone', 'chapeu', 'cinto', 'anel', 'aneis', 'pulseira', 'colar', 'brinco'], 'acessorios', 'Guardar {x} no lugar', '🔑'],
    [['remedio', 'vitamina', 'suplemento'], 'saude', 'Guardar {x}', '💊'],
    [['mesa', 'escrivaninha', 'bancada'], 'moveis', 'Organizar {x}', '🪑'],
    [['cadeira', 'poltrona', 'sofa'], 'moveis', 'Liberar {x}', '🪑'],
    [['gaveta', 'armario', 'guarda-roupa', 'prateleira', 'estante', 'rack', 'nicho'], 'moveis', 'Organizar {x}', '🗄️'],
    [['chao'], 'moveis', 'Varrer {x}', '🧹'],
    [['poeira', 'po'], 'moveis', 'Tirar {x}', '🧹'],
    [['brinquedo', 'jogo', 'bola', 'cubo'], 'outros', 'Guardar {x}', '🧸'],
    [['sacola', 'compras'], 'outros', 'Guardar {x}', '🛍️'],
  ];

  const IRREGULAR_PLURAL = { papeis: 'papel', lencois: 'lencol', aneis: 'anel', oculos: 'oculos', tenis: 'tenis', lapis: 'lapis', calcas: 'calca' };

  const OBJECTS = new Map();
  for (const [words, cat, action, emoji, dirty] of OBJ) {
    for (const w of words) {
      const k = norm(w);
      if (!OBJECTS.has(k)) OBJECTS.set(k, { key: k, cat, action, emoji, dirty });
    }
  }

  function lookupObject(n) {
    if (!n || n.length < 2) return null;
    if (OBJECTS.has(n)) return OBJECTS.get(n);
    if (IRREGULAR_PLURAL[n]) return OBJECTS.get(IRREGULAR_PLURAL[n]) || null;
    if (n.endsWith('es') && OBJECTS.has(n.slice(0, -2))) return OBJECTS.get(n.slice(0, -2));
    if (n.endsWith('s') && OBJECTS.has(n.slice(0, -1))) return OBJECTS.get(n.slice(0, -1));
    if (n.endsWith('oes') && OBJECTS.has(n.slice(0, -3) + 'ao')) return OBJECTS.get(n.slice(0, -3) + 'ao');
    return null;
  }

  // Complementos que grudam no objeto: "fone de ouvido", "garrafa de água"
  const COMPLEMENTS = new Set(['ouvido', 'agua', 'bala', 'celular', 'notebook', 'relogio', 'computador', 'cama', 'banho', 'rosto', 'mesa', 'cafe', 'cha', 'papel', 'roupa', 'sol', 'grau', 'leitura', 'luz', 'tomada', 'pao', 'escola', 'faculdade', 'trabalho', 'academia', 'ginastica', 'corrida', 'casa', 'carro', 'video-game', 'videogame', 'mao']);

  // ---------------------------------------------------------------- verbos
  const VERBS = {
    arrumar: 'arrumar', arruma: 'arrumar', guardar: 'guardar', guarda: 'guardar', lavar: 'lavar', lava: 'lavar',
    dobrar: 'dobrar', dobra: 'dobrar', limpar: 'limpar', limpa: 'limpar', jogar: 'jogar', joga: 'jogar',
    tirar: 'tirar', tira: 'tirar', colocar: 'colocar', coloca: 'colocar', botar: 'botar', bota: 'botar', por: 'pôr', poe: 'pôr',
    levar: 'levar', leva: 'levar', carregar: 'carregar', carrega: 'carregar', organizar: 'organizar', organiza: 'organizar',
    trocar: 'trocar', troca: 'trocar', varrer: 'varrer', varre: 'varrer', passar: 'passar', estender: 'estender', estende: 'estender',
    recolher: 'recolher', recolhe: 'recolher', devolver: 'devolver', devolve: 'devolver', consertar: 'consertar', conserta: 'consertar',
    pendurar: 'pendurar', pendura: 'pendurar', separar: 'separar', separa: 'separar', descartar: 'descartar', regar: 'regar', rega: 'regar',
    secar: 'secar', aspirar: 'aspirar', ajeitar: 'ajeitar', ajeita: 'ajeitar', juntar: 'juntar', junta: 'juntar', enrolar: 'enrolar',
    esvaziar: 'esvaziar', esvazia: 'esvaziar', encher: 'encher', desmontar: 'desmontar', montar: 'montar', comprar: 'comprar',
    pagar: 'pagar', vender: 'vender', doar: 'doar', imprimir: 'imprimir', responder: 'responder', buscar: 'buscar',
    pegar: 'pegar', terminar: 'terminar', fechar: 'fechar', abrir: 'abrir', trancar: 'trancar', desligar: 'desligar',
    ligar: 'ligar', tirar_o: 'tirar', lembrar: 'lembrar', marcar: 'marcar', agendar: 'agendar', jogarfora: 'jogar',
    esfregar: 'esfregar', passar_pano: 'passar', tirarpo: 'tirar', espanar: 'espanar', higienizar: 'higienizar',
  };

  // ---------------------------------------------------------------- ruído
  const FILLER_PHRASES = [
    'tipo assim', 'sei la', 'deixa eu ver', 'vamos ver', 'deixa ver', 'eu to vendo', 'eu tô vendo', 'eu estou vendo', 'estou vendo',
    'to vendo', 'eu vejo', 'eu vi', 'tem aqui', 'aqui tem', 'o que mais', 'que mais', 'e isso', 'isso ai', 'pra mim', 'olha so',
    'tenho que', 'tem que', 'preciso de', 'eu preciso', 'preciso', 'falta', 'lembrar de', 'nao esquecer de', 'nao esquecer',
    'eu acho que', 'acho que', 'por exemplo', 'de novo', 'mais um', 'mais uma', 'um monte de', 'monte de', 'um pouco de', 'varios', 'varias',
    'as coisas que', 'as coisas', 'coisa', 'coisas',
  ].map((p) => p.split(' ').map(norm));
  FILLER_PHRASES.sort((a, b) => b.length - a.length);

  const FILLERS = new Set([
    'porra', 'caralho', 'merda', 'tipo', 'ne', 'cara', 'mano', 'velho', 'vei', 'assim', 'entao', 'bom', 'enfim', 'beleza', 'pa', 'ah', 'eh',
    'hum', 'hm', 'uhm', 'humm', 'olha', 'ok', 'okay', 'isso', 'pronto', 'opa', 'ta', 'tá', 'aqui', 'ali', 'la', 'agora', 'ainda', 'tambem',
    'vamos', 'bora', 'galera', 'fodase', 'foda-se', 'po', 'poxa', 'nossa', 'putz', 'oi', 'alo', 'tem', 'temos', 'acho',
  ]);
  // "po" (poeira) conflita com "pô"; tratamos "pô" como muleta.
  FILLERS.delete('po');
  const FILLER_EXACT_RAW = new Set(['pô']);

  const STOP = new Set([
    'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'que', 'esta', 'estao', 'tao', 'meu', 'minha',
    'meus', 'minhas', 'seu', 'sua', 'seus', 'suas', 'esse', 'essa', 'esses', 'essas', 'este', 'estes', 'estas', 'aquele', 'aquela',
    'eu', 'me', 'mim', 'pra', 'para', 'pro', 'com', 'em', 'no', 'na', 'nos', 'nas', 'num', 'numa', 'ao', 'aos', 'se', 'ja', 'so',
    'muito', 'muita', 'muitos', 'muitas', 'todo', 'toda', 'todos', 'todas', 'outro', 'outra', 'outros', 'outras', 'ele', 'ela', 'eles',
    'elas', 'voce', 'la', 'sao', 'e', 'é', 'foi', 'era', 'ser', 'estar', 'ficar', 'fica', 'ficou', 'tava', 'estava', 'estou', 'to', 'tô',
    'tipo', 'bem', 'mais', 'menos', 'quase', 'tudo', 'nada', 'algum', 'alguma', 'alguns', 'algumas', 'dois', 'duas', 'tres', 'quatro',
    'cinco', 'pouco', 'pouca', 'por', 'pelo', 'pela', 'pelos', 'pelas', 'sobre', 'entre', 'ate', 'como', 'quando', 'onde', 'porque',
  ]);

  const CHATTER = new Set([
    'importante', 'gente', 'vez', 'vezes', 'hoje', 'ontem', 'amanha', 'dia', 'bagunca', 'quarto', 'escritorio', 'aplicativo', 'app',
    'sempre', 'nunca', 'legal', 'ruim', 'certo', 'verdade', 'jeito', 'lugar', 'negocio', 'parada', 'bagulho', 'treco', 'troco', 'casa',
    'ideia', 'problema', 'vida', 'tempo', 'hora', 'minuto', 'semana', 'mes', 'ano', 'lista', 'listar', 'checklist', 'sim', 'nao', 'talvez',
    'acho', 'sei', 'quero', 'queria', 'gostaria', 'pode', 'posso', 'vou', 'vai', 'faz', 'fazer', 'falar', 'falei', 'disse', 'olhar',
    'ver', 'vendo', 'vejo', 'pensar', 'pensando', 'entendeu', 'entende', 'saber', 'sabe', 'obrigado', 'valeu', 'tchau', 'mais', 'grande',
    'pequeno', 'novo', 'velho', 'primeiro', 'segundo', 'ultimo', 'cheio', 'cheia', 'vazio', 'mesmo', 'mesma', 'aqui', 'ali', 'coisa',
  ]);

  // Palavras que viram separador
  const SEP_WORDS = new Set(['e', 'tambem', 'depois', 'ai', 'alem', 'mais', 'ou', 'proximo', 'proxima', 'seguinte']);

  // Correções
  const CORRECTION_SOFT = new Set(['nao']); // só vale se o próximo for objeto/verbo
  const CORRECTION_PHRASES = [['quer', 'dizer'], ['ou', 'melhor'], ['na', 'verdade'], ['alias'], ['digo'], ['errei'], ['corrigindo']];
  const CANCEL_PHRASES = [['esquece'], ['esquece', 'isso'], ['apaga'], ['apaga', 'isso'], ['cancela'], ['tira', 'isso'], ['risca', 'isso']];

  // ---------------------------------------------------------------- estados
  const PLACES = {
    chao: 'chão', cama: 'cama', mesa: 'mesa', cadeira: 'cadeira', sofa: 'sofá', escrivaninha: 'escrivaninha', estante: 'estante',
    janela: 'janela', armario: 'armário', gaveta: 'gaveta', pia: 'pia', banheiro: 'banheiro', bancada: 'bancada', poltrona: 'poltrona',
    porta: 'porta', tapete: 'tapete', rack: 'rack', prateleira: 'prateleira', cozinha: 'cozinha', sala: 'sala', varanda: 'varanda',
    computador: 'computador', notebook: 'notebook', teclado: 'teclado', criado: 'criado-mudo', 'criado-mudo': 'criado-mudo',
  };
  const PLACE_PREPS = [
    [['em', 'cima', 'da'], 'em cima da'], [['em', 'cima', 'do'], 'em cima do'], [['encima', 'da'], 'em cima da'], [['encima', 'do'], 'em cima do'],
    [['embaixo', 'da'], 'embaixo da'], [['embaixo', 'do'], 'embaixo do'], [['debaixo', 'da'], 'debaixo da'], [['debaixo', 'do'], 'debaixo do'],
    [['atras', 'da'], 'atrás da'], [['atras', 'do'], 'atrás do'], [['perto', 'da'], 'perto da'], [['perto', 'do'], 'perto do'],
    [['jogado', 'no'], 'no'], [['jogada', 'no'], 'no'], [['jogados', 'no'], 'no'], [['jogadas', 'no'], 'no'],
    [['jogado', 'na'], 'na'], [['jogada', 'na'], 'na'], [['jogados', 'na'], 'na'], [['jogadas', 'na'], 'na'],
    [['pelo'], 'pelo'], [['pela'], 'pela'], [['no'], 'no'], [['na'], 'na'], [['nos'], 'nos'], [['nas'], 'nas'],
  ];
  const STATES = [
    [['nao', 'esta', 'no', 'lugar'], 'fora do lugar'], [['nao', 'ta', 'no', 'lugar'], 'fora do lugar'],
    [['fora', 'do', 'lugar'], 'fora do lugar'], [['fora', 'de', 'lugar'], 'fora do lugar'], [['no', 'lugar', 'errado'], 'fora do lugar'],
    [['sem', 'estar', 'no', 'carregador'], 'sem carregar'], [['sem', 'estar', 'carregando'], 'sem carregar'],
    [['fora', 'do', 'carregador'], 'sem carregar'], [['sem', 'carregar'], 'sem carregar'], [['sem', 'bateria'], 'sem bateria'],
    [['nao', 'esta', 'carregando'], 'sem carregar'], [['nao', 'ta', 'carregando'], 'sem carregar'],
    [['descarregado'], 'sem bateria'], [['descarregada'], 'sem bateria'],
    [['sujo'], 'sujo', 'dirty'], [['suja'], 'suja', 'dirty'], [['sujos'], 'sujos', 'dirty'], [['sujas'], 'sujas', 'dirty'],
    [['pra', 'lavar'], 'pra lavar', 'dirty'], [['para', 'lavar'], 'pra lavar', 'dirty'], [['usado'], 'usado', 'dirty'], [['usada'], 'usada', 'dirty'],
    [['usados'], 'usados', 'dirty'], [['usadas'], 'usadas', 'dirty'],
    [['jogado'], 'jogado'], [['jogada'], 'jogada'], [['jogados'], 'jogados'], [['jogadas'], 'jogadas'],
    [['espalhado'], 'espalhado'], [['espalhada'], 'espalhada'], [['espalhados'], 'espalhados'], [['espalhadas'], 'espalhadas'],
    [['baguncado'], 'bagunçado'], [['baguncada'], 'bagunçada'], [['baguncados'], 'bagunçados'], [['baguncadas'], 'bagunçadas'],
    [['amontoado'], 'amontoado'], [['amontoados'], 'amontoados'], [['empilhado'], 'empilhado'], [['empilhados'], 'empilhados'],
    [['aberto'], 'aberto'], [['aberta'], 'aberta'], [['abertos'], 'abertos'], [['quebrado'], 'quebrado'], [['quebrada'], 'quebrada'],
    [['molhado'], 'molhado'], [['molhada'], 'molhada'], [['empoeirado'], 'empoeirado'], [['empoeirada'], 'empoeirada'],
    [['vazio'], 'vazio'], [['vazia'], 'vazia'], [['cheio'], 'cheio'], [['cheia'], 'cheia'], [['amassado'], 'amassado'], [['amassada'], 'amassada'],
    [['embolado'], 'embolado'], [['embolada'], 'embolada'], [['embolados'], 'embolados'], [['emaranhado'], 'emaranhado'], [['enrolado'], 'enrolado'], [['solto'], 'solto'], [['solta'], 'solta'], [['soltos'], 'soltos'],
  ];
  STATES.sort((a, b) => b[0].length - a[0].length);

  // ---------------------------------------------------------------- tokenização
  function tokenize(text) {
    const out = [];
    const re = /([^\s,.;:!?\n…()"“”]+)|([,.;:!?\n…]+)/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[2]) out.push({ sep: true });
      else {
        const raw = m[1];
        const n = norm(raw);
        if (!n) continue;
        if (FILLER_EXACT_RAW.has(raw.toLowerCase())) continue;
        out.push({ raw, n, sep: SEP_WORDS.has(n) });
      }
    }
    return out;
  }

  const seqAt = (toks, i, seq) => {
    for (let k = 0; k < seq.length; k++) {
      const t = toks[i + k];
      if (!t || t.sep || t.n !== seq[k]) return false;
    }
    return true;
  };

  function matchList(toks, i, list) {
    for (const item of list) {
      const seq = Array.isArray(item[0]) ? item[0] : item;
      if (seqAt(toks, i, seq)) return { len: seq.length, item };
    }
    return null;
  }

  function isFillerAt(toks, i) {
    const p = matchList(toks, i, FILLER_PHRASES.map((s) => [s]));
    if (p) return p.len;
    const t = toks[i];
    if (t && !t.sep && FILLERS.has(t.n)) return 1;
    return 0;
  }

  function nextMeaningful(toks, i) {
    while (i < toks.length) {
      const t = toks[i];
      if (t.sep) { i++; continue; }
      const f = isFillerAt(toks, i);
      if (f) { i += f; continue; }
      if (STOP.has(t.n)) { i++; continue; }
      return i;
    }
    return -1;
  }

  function startsTask(toks, i) {
    if (i < 0) return false;
    const t = toks[i];
    return !!(lookupObject(t.n) || VERBS[t.n]);
  }

  // Estado/lugar logo depois de um objeto
  function readState(toks, i) {
    const notes = [];
    let dirty = false;
    let j = i;
    let guard = 0;
    while (j < toks.length && guard++ < 12) {
      const t = toks[j];
      if (t.sep) break;
      const st = matchList(toks, j, STATES);
      if (st) {
        notes.push(st.item[1]);
        if (st.item[2] === 'dirty') dirty = true;
        j += st.len;
        continue;
      }
      let placed = false;
      for (const [seq, label] of PLACE_PREPS) {
        if (seqAt(toks, j, seq)) {
          const p = toks[j + seq.length];
          if (p && !p.sep && PLACES[p.n]) {
            notes.push(label + ' ' + PLACES[p.n]);
            j += seq.length + 1;
            placed = true;
          }
          break;
        }
      }
      if (placed) continue;
      if (t.n === 'nao' || t.n === 'ta' || t.n === 'esta' || t.n === 'estao' || t.n === 'tao' || STOP.has(t.n) || FILLERS.has(t.n)) {
        // só consome conectivos se algo útil vier logo depois
        const look = matchList(toks, j + 1, STATES);
        let lookPlace = false;
        for (const [seq] of PLACE_PREPS) {
          if (seqAt(toks, j + 1, seq)) { const p = toks[j + 1 + seq.length]; lookPlace = !!(p && !p.sep && PLACES[p.n]); break; }
        }
        if (look || lookPlace || (STOP.has(t.n) && !lookupObject((toks[j + 1] || {}).n) && !VERBS[(toks[j + 1] || {}).n] && j + 1 < toks.length && (toks[j + 1].sep || STOP.has(toks[j + 1].n)))) {
          j++;
          continue;
        }
      }
      break;
    }
    return { notes: [...new Set(notes)], dirty, end: j };
  }

  // ---------------------------------------------------------------- parse
  function parse(text, opts = {}) {
    const toks = tokenize(text || '');
    const items = new Map(); // título normalizado -> item
    let lastKey = null;
    let armed = false;
    let loose = [];

    const emit = (item) => {
      if (armed && lastKey) items.delete(lastKey);
      armed = false;
      const key = norm(item.title.replace(/\s+/g, ''));
      if (items.has(key)) {
        const prev = items.get(key);
        for (const n of item.notes) if (!prev.notes.includes(n)) prev.notes.push(n);
        prev.count++;
        items.delete(key);
        items.set(key, prev); // move pro fim (ordem de fala)
      } else {
        items.set(key, { ...item, key, count: 1 });
      }
      lastKey = key;
    };

    const flushLoose = () => {
      if (!loose.length) return;
      const raw = loose;
      loose = [];
      const content = raw.filter((t) => !STOP.has(t.n) && !FILLERS.has(t.n));
      if (!content.length) return;
      if (raw.length > 3 || content.length > 2) return; // conversa
      if (content.some((t) => CHATTER.has(t.n) || t.n.endsWith('mente') || t.n.endsWith('ndo') || /^\d+$/.test(t.n) || t.n.length < 3)) return;
      // verbo conjugado solto (ex: "acho", "falei") -> descarta
      if (content.length === 1 && /(ei|ou|amos|emos|imos|aram|eram|iram)$/.test(content[0].n)) return;
      const words = content.map((t) => t.raw.toLowerCase()).join(' ');
      emit({ title: 'Organizar ' + words, object: words, cat: 'outros', emoji: '📦', notes: [], maybe: true });
    };

    let i = 0;
    while (i < toks.length) {
      const t = toks[i];

      if (t.sep) { flushLoose(); i++; continue; }

      // cancelar último
      const cancel = matchList(toks, i, CANCEL_PHRASES.map((s) => [s]));
      if (cancel) {
        flushLoose();
        if (lastKey) { items.delete(lastKey); lastKey = null; }
        armed = false;
        i += cancel.len;
        continue;
      }
      // correção explícita
      const corr = matchList(toks, i, CORRECTION_PHRASES.map((s) => [s]));
      if (corr) { flushLoose(); armed = true; i += corr.len; continue; }
      // "não" como correção: só se o próximo significativo for objeto/verbo
      if (CORRECTION_SOFT.has(t.n)) {
        const nx = nextMeaningful(toks, i + 1);
        if (lastKey && startsTask(toks, nx)) { flushLoose(); armed = true; i++; continue; }
        loose.push(t); i++; continue;
      }

      const f = isFillerAt(toks, i);
      if (f) { i += f; continue; }

      // frase com verbo
      if (VERBS[t.n]) {
        flushLoose();
        const verb = VERBS[t.n];
        const words = [cap(verb)];
        let obj = null;
        let j = i + 1;
        let n = 0;
        // "jogar fora o lixo", "tirar o lixo", "arrumar a cama"
        while (j < toks.length && n < 8) {
          const w = toks[j];
          if (w.sep && !(w.n === 'e' && n === 0)) break;
          if (w.sep) break;
          if (VERBS[w.n] && n > 0) break;
          if (CORRECTION_SOFT.has(w.n) || matchList(toks, j, CORRECTION_PHRASES.map((s) => [s]))) break;
          if (isFillerAt(toks, j)) { j += isFillerAt(toks, j); continue; }
          const o = lookupObject(w.n);
          if (o && !obj) obj = o;
          words.push(w.raw.toLowerCase());
          j++; n++;
        }
        // remove conectivos pendurados no fim
        while (words.length > 1 && STOP.has(norm(words[words.length - 1]))) words.pop();
        if (words.length > 1) {
          const cat = obj ? obj.cat : 'outros';
          emit({ title: words.join(' '), object: obj ? obj.key : null, cat, emoji: obj ? obj.emoji : '✅', notes: [], maybe: false });
        }
        i = j;
        continue;
      }

      // objeto conhecido
      const o = lookupObject(t.n);
      if (o) {
        flushLoose();
        let name = t.raw.toLowerCase();
        let j = i + 1;
        // complemento: "fone de ouvido"
        const a = toks[j], b = toks[j + 1];
        if (a && b && !a.sep && !b.sep && ['de', 'do', 'da'].includes(a.n) && (COMPLEMENTS.has(b.n) || lookupObject(b.n))) {
          name += ' ' + a.raw.toLowerCase() + ' ' + b.raw.toLowerCase();
          j += 2;
        }
        // "roupa suja" etc.
        const st = readState(toks, j);
        let tpl = st.dirty && o.dirty ? o.dirty : o.action;
        // se já está "no lugar" errado de forma óbvia, a ação padrão continua válida
        const title = tpl.replace('{x}', name);
        emit({ title: cap(title), object: o.key, cat: o.cat, emoji: o.emoji, notes: st.notes, maybe: false });
        i = st.end > j ? st.end : j;
        continue;
      }

      loose.push(t);
      i++;
    }
    flushLoose();

    let list = [...items.values()];
    if (opts.existing && opts.existing.length) {
      const pending = new Set(opts.existing.filter((x) => !x.done).map((x) => norm(x.title.replace(/\s+/g, ''))));
      list = list.map((x) => ({ ...x, duplicate: pending.has(x.key) }));
    }
    return list;
  }

  const api = { parse, CATEGORIES, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ProdutivoParser = api;
})(typeof window !== 'undefined' ? window : globalThis);

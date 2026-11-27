(() => {
  if (window.__saipos_users_extension_loaded) return;
  window.__saipos_users_extension_loaded = true;
  window.__saipos_users_stop = false;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const normal = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const log = msg => chrome.runtime.sendMessage({ log: msg }).catch(() => {});

  function randomInt(max) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  }

  function randomChar(chars) {
    return chars[randomInt(chars.length)];
  }

  // Gera exatamente 10 caracteres, garantindo pelo menos:
  // 1 maiúscula, 1 minúscula, 1 número e 1 caractere especial.
  //
  // Regra extra do Saipos:
  // não permitir caracteres repetidos em sequência. Na prática, a função
  // evita até 2 caracteres iguais lado a lado, então nunca será possível
  // ocorrer 3 caracteres iguais consecutivos.
  function generatePassword() {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const special = '!@#$%&*';
    const all = upper + lower + digits + special;

    function hasRequiredGroups(password) {
      return /[A-Z]/.test(password) &&
             /[a-z]/.test(password) &&
             /[0-9]/.test(password) &&
             /[!@#$%&*]/.test(password);
    }

    function hasAdjacentRepeatedChar(password) {
      return /(.)\1/.test(password);
    }

    // Gera novamente até obter uma senha que satisfaça todas as regras.
    // O limite é apenas uma proteção; com estes conjuntos a chance de
    // precisar de muitas tentativas é extremamente baixa.
    for (let attempt = 0; attempt < 500; attempt++) {
      const chars = [
        randomChar(upper),
        randomChar(lower),
        randomChar(digits),
        randomChar(special)
      ];

      while (chars.length < 10) {
        chars.push(randomChar(all));
      }

      // Fisher-Yates usando crypto para não deixar os caracteres obrigatórios
      // sempre nas mesmas posições.
      for (let i = chars.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }

      const password = chars.join('');

      if (
        password.length === 10 &&
        hasRequiredGroups(password) &&
        !hasAdjacentRepeatedChar(password)
      ) {
        return password;
      }
    }

    // Fallback extremamente improvável: monta caractere por caractere
    // impedindo repetição consecutiva.
    const chars = [];
    const required = [upper, lower, digits, special];

    for (const group of required) {
      let c;
      do {
        c = randomChar(group);
      } while (chars.length && chars[chars.length - 1] === c);
      chars.push(c);
    }

    while (chars.length < 10) {
      let c;
      do {
        c = randomChar(all);
      } while (chars.length && chars[chars.length - 1] === c);
      chars.push(c);
    }

    return chars.join('');
  }

  function visible(el) {
    if (!el) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && el.getClientRects().length > 0;
  }

  function getOpenUserModal() {
    // No Saipos o formulário de criação fica em um modal. Trabalhar sempre dentro
    // do modal visível evita pegar os campos de filtro da tela que fica atrás.
    const candidates = Array.from(document.querySelectorAll('.modal, [role=dialog], .modal-dialog, .modal-content'))
      .filter(visible);
    return candidates.find(el => normal(el.textContent).includes('criar usuario')) ||
           candidates.find(el => normal(el.textContent).includes('senha para acessar o sistema')) ||
           candidates[0] || null;
  }

  async function waitUntil(fn, timeout = 15000, interval = 150, message = 'elemento') {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const value = fn();
      if (value) return value;
      await sleep(interval);
    }
    throw new Error(`Tempo esgotado esperando ${message}.`);
  }

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype :
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc?.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function labels(root = document) {
    return Array.from(root.querySelectorAll('label'));
  }

  function findFieldByLabel(labelText, types = 'input,textarea,select', root = document) {
    const wanted = normal(labelText);
    const label = labels(root).find(l => visible(l) && normal(l.textContent).includes(wanted));
    if (!label) return null;

    const forId = label.getAttribute('for');
    if (forId) {
      const byId = document.getElementById(forId);
      if (byId && byId.matches(types) && visible(byId) && root.contains(byId)) return byId;
    }

    const parent = label.parentElement;
    if (parent) {
      const inParent = Array.from(parent.querySelectorAll(types)).find(visible);
      if (inParent) return inParent;
    }

    let node = label.nextElementSibling;
    while (node) {
      if (node.matches?.(types) && visible(node)) return node;
      const inside = Array.from(node.querySelectorAll?.(types) || []).find(visible);
      if (inside) return inside;
      node = node.nextElementSibling;
    }
    return null;
  }

  function findInputByPlaceholderOrLabel(labelText, placeholderHint = '', root = document) {
    // Primeiro procura por placeholder exato dentro do modal. No cadastro do Saipos
    // isso é especialmente útil para Nome/E-mail/Senha.
    const wantedPlaceholder = normal(placeholderHint || labelText);
    const visibleFields = Array.from(root.querySelectorAll('input:not([type=checkbox]):not([type=radio]),textarea')).filter(visible);
    const exact = visibleFields.find(el => normal(el.placeholder) === wantedPlaceholder);
    if (exact) return exact;

    const byLabel = findFieldByLabel(labelText, 'input:not([type=checkbox]):not([type=radio]),textarea', root);
    if (byLabel) return byLabel;

    return visibleFields.find(el => normal(el.placeholder).includes(wantedPlaceholder));
  }

  async function fill(labelText, value, placeholderHint = '') {
    const root = getOpenUserModal() || document;
    const el = await waitUntil(() => findInputByPlaceholderOrLabel(labelText, placeholderHint, root), 10000, 150, `campo ${labelText}`);
    el.scrollIntoView({ block: 'center' });
    el.focus();
    setNativeValue(el, '');
    await sleep(50);
    setNativeValue(el, value);
    // Eventos extras ajudam o AngularJS/Material a atualizar validações.
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(180);

    if (el.value !== value) {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (el.value !== value) throw new Error(`Não consegui preencher o campo ${labelText}.`);
    return el;
  }

  async function selectOption(labelText, optionCandidates) {
    const candidates = Array.isArray(optionCandidates) ? optionCandidates : [optionCandidates];
    const targetNorms = candidates.map(normal);
    const root = getOpenUserModal() || document;

    const matchesTarget = (text) => {
      const txt = normal(text);
      return targetNorms.some(t => txt === t || txt.includes(t));
    };

    // 1) SELECT nativo associado à label.
    const select = findFieldByLabel(labelText, 'select', root);
    if (select) {
      const option = Array.from(select.options).find(o => matchesTarget(o.textContent) || matchesTarget(o.value));
      if (!option) throw new Error(`Opção "${candidates.join(' / ')}" não encontrada em ${labelText}.`);
      setNativeValue(select, option.value);
      try {
        if (window.jQuery) window.jQuery(select).trigger('chosen:updated').trigger('change');
      } catch (_) {}
      await sleep(350);
      return;
    }

    // 2) Angular Material / dropdown customizado. No Saipos o campo "Tipo de Usuário"
    // é um md-select: clicamos no controle que mostra o valor atual e depois no md-option.
    const label = labels(root).find(l => visible(l) && normal(l.textContent).includes(normal(labelText)));
    if (!label) throw new Error(`Campo ${labelText} não encontrado.`);

    const fieldArea = label.parentElement || root;
    let clickable =
      fieldArea.querySelector('md-select, [role=combobox], .md-select-value, .chosen-container, .select2-container, .ui-select-container, .dropdown-toggle') ||
      label.nextElementSibling;

    // Em alguns layouts a label e o md-select ficam como irmãos no mesmo bloco.
    if (!clickable) {
      let node = label.nextElementSibling;
      while (node && !clickable) {
        if (node.matches?.('md-select, [role=combobox], .md-select-value')) clickable = node;
        else clickable = node.querySelector?.('md-select, [role=combobox], .md-select-value');
        node = node.nextElementSibling;
      }
    }

    if (!clickable) throw new Error(`Dropdown ${labelText} não encontrado.`);

    // Se encontramos apenas o span do valor, prefere o md-select pai.
    const mdSelect = clickable.closest?.('md-select');
    if (mdSelect) clickable = mdSelect;

    clickable.scrollIntoView({ block: 'center' });
    clickable.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    clickable.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    clickable.click();
    await sleep(450);

    const item = await waitUntil(() => {
      // Angular Material usa md-option; também cobrimos outros componentes.
      const all = Array.from(document.querySelectorAll(
        'md-option, [role=option], .md-option, .select2-results__option, .chosen-results li, .ui-select-choices-row, li'
      ));
      return all.find(el => visible(el) && matchesTarget(el.textContent));
    }, 10000, 150, `opção ${candidates.join(' / ')}`);

    item.scrollIntoView({ block: 'nearest' });
    item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    await sleep(80);
    item.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    item.click();
    await sleep(500);

    // Confirma visualmente que o valor escolhido ficou aplicado. Se o componente
    // ainda estiver aberto, tenta clicar no texto interno do md-option uma vez.
    const currentText = normal((fieldArea.querySelector('md-select, [role=combobox], .md-select-value') || fieldArea).textContent);
    if (!targetNorms.some(t => currentText.includes(t))) {
      const inner = item.querySelector('.md-text, span, div');
      if (inner && visible(inner)) {
        inner.click();
        await sleep(400);
      }
    }
  }

  function findButtonByText(...texts) {
    const wanted = texts.map(normal);
    return Array.from(document.querySelectorAll('button,a')).find(el => {
      const txt = normal(el.textContent || el.title || el.getAttribute('aria-label'));
      return visible(el) && wanted.some(t => txt === t || txt.includes(t));
    });
  }

  async function clickNewUser() {
    const btn = await waitUntil(() =>
      findButtonByText('Incluir novo usuário', 'Incluir novo usuario') ||
      Array.from(document.querySelectorAll('button')).find(b => visible(b) && (b.title === 'Incluir' || b.querySelector('.zmdi-plus,.fa-plus'))),
      10000, 150, 'botão Incluir novo usuário');
    btn.click();
    await waitUntil(() => labels().some(l => normal(l.textContent).includes('tipo de usuario')) || normal(document.body.innerText).includes('criar usuario'), 10000, 150, 'modal Criar Usuário');
    await sleep(250);
  }

  async function setCheckbox(labelText, checked) {
    const root = getOpenUserModal() || document;
    const wanted = normal(labelText);
    const label = labels(root).find(l => visible(l) && normal(l.textContent).includes(wanted));
    let cb = null;
    if (label) {
      const id = label.getAttribute('for');
      if (id) cb = document.getElementById(id);
      if (!cb) cb = label.querySelector('input[type=checkbox]') || label.parentElement?.querySelector('input[type=checkbox]');
    }
    if (!cb) {
      cb = Array.from(root.querySelectorAll('input[type=checkbox]')).find(x => {
        const p = normal(x.parentElement?.textContent);
        return p.includes(wanted);
      });
    }
    if (!cb) return false;
    if (!!cb.checked !== !!checked) cb.click();
    await sleep(100);
    return true;
  }


  async function selectPrintQueueMode(useSingleQueue) {
    const root = getOpenUserModal() || document;
    const wanted = useSingleQueue ? 'utilizando fila unica de impressao' : 'nesse usuario';

    // Primeiro tenta radio nativo.
    const nativeRadios = Array.from(root.querySelectorAll('input[type=radio]'));
    const native = nativeRadios.find(r => normal(r.parentElement?.textContent).includes(wanted));
    if (native) {
      if (!native.checked) {
        native.scrollIntoView({ block: 'center' });
        native.click();
        await sleep(250);
      }
      return;
    }

    // O Saipos costuma usar Angular Material (md-radio-button), sem input nativo visível.
    let radio = Array.from(root.querySelectorAll('md-radio-button, [role=radio], .md-radio-button')).find(el =>
      visible(el) && normal(el.textContent).includes(wanted)
    );

    // Fallback: encontra o texto e sobe até o componente clicável.
    if (!radio) {
      const textEl = Array.from(root.querySelectorAll('label,span,div,p')).find(el =>
        visible(el) && normal(el.textContent) === wanted
      );
      radio = textEl?.closest?.('md-radio-button, [role=radio], .md-radio-button') || textEl;
    }

    if (!radio) throw new Error(`Opção de impressão "${useSingleQueue ? 'Utilizando fila única de impressão' : 'Nesse usuário'}" não encontrada.`);

    const isChecked = () =>
      radio.getAttribute?.('aria-checked') === 'true' ||
      radio.classList?.contains('md-checked') ||
      radio.querySelector?.('input[type=radio]:checked');

    if (!isChecked()) {
      radio.scrollIntoView({ block: 'center' });
      radio.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
      await sleep(60);
      radio.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
      radio.click();
      await sleep(350);
    }

    // Validação tolerante: em alguns componentes o estado fica no pai.
    const parent = radio.closest?.('md-radio-button, [role=radio], .md-radio-button') || radio;
    const checked = parent.getAttribute?.('aria-checked') === 'true' || parent.classList?.contains('md-checked') || parent.querySelector?.('input[type=radio]:checked');
    if (!checked) {
      // Se não conseguimos ler o estado, ao menos confirma se o texto-alvo continua no componente;
      // só falha quando existe indicação explícita de aria-checked=false.
      if (parent.getAttribute?.('aria-checked') === 'false') {
        throw new Error(`Não consegui selecionar "${useSingleQueue ? 'Utilizando fila única de impressão' : 'Nesse usuário'}".`);
      }
    }
  }

  async function saveUser() {
    const modalBefore = getOpenUserModal();
    if (!modalBefore) throw new Error('Modal Criar Usuário não encontrado antes de salvar.');

    const btn = await waitUntil(() => {
      const buttons = Array.from(modalBefore.querySelectorAll('button,a')).filter(visible);
      return buttons.find(b => {
        const txt = normal(b.textContent || b.title || b.getAttribute('aria-label'));
        const ngClick = normal(b.getAttribute('ng-click'));
        return txt === 'salvar' || txt.startsWith('salvar ') || ngClick.includes('save');
      });
    }, 12000, 150, 'botão Salvar');

    const start = Date.now();
    while ((btn.disabled || btn.getAttribute('aria-disabled') === 'true') && Date.now() - start < 12000) {
      await sleep(200);
    }

    if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') {
      throw new Error('Botão Salvar continua desabilitado; confira Nome, E-mail, Senha e Tipo de Usuário.');
    }

    log('💾 Clicando em SALVAR...');
    btn.scrollIntoView({ block: 'center' });
    await sleep(200);
    btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    btn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    btn.click();

    // Espera ESTE modal desaparecer antes de abrir o próximo usuário.
    await waitUntil(() => !document.contains(modalBefore) || !visible(modalBefore), 20000, 250, 'fechamento do modal após Salvar');
    await sleep(900);
  }

  function makeUsers(config) {
    const users = [];
    for (let i = 0; i < config.qtdCaixa; i++) {
      const n = config.inicioCaixa + i;
      users.push({
        kind: 'caixa',
        name: `Caixa ${n}`,
        email: `caixa${n}@${config.dominio}`,
        typeOptions: ['I - Loja', 'Loja']
      });
    }
    for (let i = 0; i < config.qtdGarcom; i++) {
      const n = config.inicioGarcom + i;
      users.push({
        kind: 'garcom',
        name: `Garçom ${n}`,
        email: `garcom${n}@${config.dominio}`,
        typeOptions: ['4 - APP Garçom', 'APP Garçom', 'App Garçom']
      });
    }
    return users;
  }

  async function createOne(user, config) {
    log(`➡️ Criando ${user.name} (${user.email})...`);
    await clickNewUser();

    const generatedPassword = generatePassword();

    const nomeEl = await fill('Nome', user.name, 'Nome');
    const emailEl = await fill('E-mail', user.email, 'E-mail');
    await fill('Senha para acessar o sistema', generatedPassword, 'Senha');
    log(`🔐 Senha de ${user.name}: ${generatedPassword}`);
    await selectOption('Tipo de Usuário', user.typeOptions);

    if (normal(nomeEl.value) !== normal(user.name)) throw new Error(`Nome não ficou preenchido como "${user.name}".`);
    if (normal(emailEl.value) !== normal(user.email)) throw new Error(`E-mail não ficou preenchido como "${user.email}".`);

    // Caixa imprime neste próprio usuário. Garçom deve usar a fila única de impressão.
    if (user.kind === 'garcom') {
      log('🖨️ Selecionando "Utilizando fila única de impressão"...');
      await selectPrintQueueMode(true);
    } else {
      await selectPrintQueueMode(false);
    }

    if (config.senhaAutorizacao) {
      await fill('Senha para autorizações', config.senhaAutorizacao, 'Senha para autorizações');
    }

    await setCheckbox('Usuário ativo', true);

    // Mantém opções extras desligadas por segurança, quando existirem.
    await setCheckbox('Apenas processar e imprimir pedidos automaticamente', false);
    await setCheckbox('Mostrar notificação de novo pedido', false);

    await saveUser();
    log(`✅ ${user.name} criado.`);
    return {
      nome: user.name,
      email: user.email,
      senha: generatedPassword,
      tipo: user.kind === 'garcom' ? '4 - APP Garçom' : '1 - Loja'
    };
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request?.action === 'STOP_USERS') {
      window.__saipos_users_stop = true;
      log('⏹️ Automação marcada para parar após a etapa atual.');
      sendResponse?.({ ok: true });
      return;
    }

    if (request?.action !== 'START_USERS') return;
    window.__saipos_users_stop = false;

    (async () => {
      const config = request.config;
      const users = makeUsers(config);
      log(`Serão criados ${users.length} usuário(s): ${config.qtdCaixa} Caixa e ${config.qtdGarcom} Garçom.`);

      const created = [];
      for (const user of users) {
        if (window.__saipos_users_stop) {
          log('⏹️ Processo interrompido pelo usuário.');
          break;
        }
        try {
          const result = await createOne(user, config);
          created.push(result);
        } catch (e) {
          log(`❌ Erro em ${user.name}: ${e?.message || e}`);
          log('Processo interrompido para evitar cadastros incorretos.');
          break;
        }
      }

      log(`Fim. ${created.length}/${users.length} usuário(s) criado(s).`);
      if (created.length) {
        log('📋 RESUMO DOS USUÁRIOS CRIADOS:');
        created.forEach(u => log(`• ${u.nome} | ${u.email} | ${u.tipo} | Senha: ${u.senha}`));
      }

      const summary = {
        createdAt: new Date().toISOString(),
        totalRequested: users.length,
        users: created
      };
      // Envia o resumo somente ao popup atualmente aberto. Não persiste senhas.
      try { chrome.runtime.sendMessage({ usersSummary: summary }); } catch (_) {}
    })();

    sendResponse?.({ ok: true });
    return true;
  });
})();

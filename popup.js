const logDiv = document.getElementById('log');
const resumoDiv = document.getElementById('resumo');
const loginsDiv = document.getElementById('logins');

function log(msg) {
  logDiv.textContent += msg + '\n';
  logDiv.scrollTop = logDiv.scrollHeight;
}

function value(id) {
  return document.getElementById(id).value.trim();
}

function num(id) {
  return Math.max(0, parseInt(document.getElementById(id).value || '0', 10));
}

function gerarDominio(valor) {
  let raw = (valor || '').trim();
  if (!raw) return '';

  raw = raw
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/^@/, '')
    .replace(/\/.*$/, '')
    .trim();

  // Se o usuário informou um domínio de verdade (ex.: loja.com.br), mantém o domínio.
  if (!/\s/.test(raw) && raw.includes('.')) {
    return raw
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, '')
      .replace(/\.{2,}/g, '.')
      .replace(/^\.+|\.+$/g, '');
  }

  // Se informou o nome da loja, transforma em domínio automaticamente.
  // Ex.: "Bem Querer Donuts - São Roque" -> "bemquererdonutssaoroque.com"
  const slug = raw
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  return slug ? `${slug}.com` : '';
}

// O resumo existe somente enquanto ESTE popup estiver aberto.
// Ao fechar a extensão/popup, ele some e não é recuperado depois.
function renderSummary(summary) {
  const users = summary?.users || [];
  if (!users.length) {
    resumoDiv.style.display = 'none';
    loginsDiv.replaceChildren();
    return;
  }

  loginsDiv.replaceChildren();

  const label = document.createElement('div');
  label.className = 'login-label';
  label.textContent = 'Login do sistema:';
  loginsDiv.appendChild(label);

  for (const u of users) {
    const credentials = document.createElement('div');
    credentials.className = 'credentials login-line';

    const email = document.createElement('span');
    email.textContent = u.email;

    const separator = document.createTextNode(' | Senha: ');

    const password = document.createElement('strong');
    password.textContent = u.senha;

    credentials.append(email, separator, password);
    loginsDiv.appendChild(credentials);
  }

  resumoDiv.style.display = 'block';
  resumoDiv.scrollIntoView({ block: 'nearest' });
}

document.getElementById('cadastrar').addEventListener('click', async () => {
  logDiv.textContent = '';
  renderSummary(null);

  const config = {
    qtdCaixa: num('qtdCaixa'),
    qtdGarcom: num('qtdGarcom'),
    inicioCaixa: Math.max(1, num('inicioCaixa')),
    inicioGarcom: Math.max(1, num('inicioGarcom')),
    dominio: gerarDominio(value('dominio')),
    senhaAutorizacao: ''
  };

  if (!config.qtdCaixa && !config.qtdGarcom) return log('Informe pelo menos 1 usuário.');
  if (!config.dominio) return log('Informe o nome da loja ou o domínio do e-mail.');
  log(`Domínio gerado: ${config.dominio}`);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return log('Não encontrei a aba ativa.');

  log('Iniciando automação...');
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content_script.js'] });
    await chrome.tabs.sendMessage(tab.id, { action: 'START_USERS', config });
  } catch (e) {
    log('Erro ao iniciar: ' + (e?.message || e));
  }
});

document.getElementById('parar').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    try { await chrome.tabs.sendMessage(tab.id, { action: 'STOP_USERS' }); } catch (_) {}
  }
  log('Solicitação de parada enviada.');
});

chrome.runtime.onMessage.addListener((request) => {
  if (request?.log) log(request.log);
  if (request?.usersSummary) renderSummary(request.usersSummary);
});

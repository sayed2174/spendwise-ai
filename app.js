import { SpendWiseAI, CATEGORIES } from './ai-engine.js';

const STORAGE_KEY = 'spendwise_expenses_v1';
const SETTINGS_KEY = 'spendwise_settings_v1';
const THEME_KEY = 'spendwise_theme_v1';

const ai = new SpendWiseAI();

let state = {
  expenses: loadJSON(STORAGE_KEY, []),
  settings: loadJSON(SETTINGS_KEY, {
    currency: '₹',
    geminiKey: '',
    geminiModel: 'gemini-2.5-flash'
  }),
  searchQuery: '',
  filterCategory: 'ALL'
};

// DOM Elements
const el = {
  statusPill: document.getElementById('ai-status-pill'),
  statusText: document.getElementById('ai-status-text'),
  modeBadge: document.getElementById('mode-badge'),
  themeToggle: document.getElementById('theme-toggle'),
  settingsBtn: document.getElementById('settings-btn'),
  settingsModal: document.getElementById('settings-modal'),
  closeSettingsBtn: document.getElementById('close-settings-btn'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),
  clearKeyBtn: document.getElementById('clear-key-btn'),
  currencySelect: document.getElementById('currency-select'),
  geminiKeyInput: document.getElementById('gemini-key-input'),
  geminiModelSelect: document.getElementById('gemini-model-select'),
  expenseInput: document.getElementById('expense-input'),
  parseBtn: document.getElementById('parse-btn'),
  parseBtnText: document.getElementById('parse-btn-text'),
  demoBtn: document.getElementById('demo-btn'),
  voiceBtn: document.getElementById('voice-btn'),
  feedback: document.getElementById('parse-feedback'),
  kpiTotal: document.getElementById('kpi-total'),
  kpiCount: document.getElementById('kpi-count'),
  kpiNet: document.getElementById('kpi-net'),
  kpiOwed: document.getElementById('kpi-owed'),
  kpiSplitsCount: document.getElementById('kpi-splits-count'),
  kpiTopCat: document.getElementById('kpi-top-cat'),
  kpiTopAmt: document.getElementById('kpi-top-amt'),
  chart: document.getElementById('category-chart'),
  insightsBox: document.getElementById('insights-box'),
  semanticSearch: document.getElementById('semantic-search'),
  clearSearchBtn: document.getElementById('clear-search-btn'),
  aiQuestion: document.getElementById('ai-question'),
  askAiBtn: document.getElementById('ask-ai-btn'),
  aiAnswerBox: document.getElementById('ai-answer-box'),
  filterCategory: document.getElementById('filter-category'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  clearAllBtn: document.getElementById('clear-all-btn'),
  ledgerBody: document.getElementById('ledger-body')
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveExpenses() {
  // Strip cached embedding vectors before saving to keep localStorage lightweight
  const slim = state.expenses.map(({ vector, ...rest }) => rest);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
}

function fmtMoney(num) {
  return `${state.settings.currency}${Number(num || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  })}`;
}

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function showFeedback(msg, isError = false) {
  el.feedback.textContent = msg;
  el.feedback.classList.remove('hidden', 'error');
  if (isError) el.feedback.classList.add('error');
  setTimeout(() => el.feedback.classList.add('hidden'), 5000);
}

function updateModeStatus(status, message) {
  el.statusPill.classList.remove('loading', 'ready', 'cloud');
  if (state.settings.geminiKey) {
    el.statusPill.classList.add('cloud');
    el.statusText.textContent = `Gemini BYOK + Local AI`;
    el.modeBadge.textContent = 'Gemini LLM + Local';
    return;
  }
  if (status === 'ready') {
    el.statusPill.classList.add('ready');
    el.modeBadge.textContent = 'Local Neural AI';
  } else {
    el.statusPill.classList.add('loading');
    el.modeBadge.textContent = 'Instant NLP';
  }
  el.statusText.textContent = message;
}

function populateCategoryFilter() {
  CATEGORIES.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.name;
    opt.textContent = `${c.icon} ${c.name}`;
    el.filterCategory.appendChild(opt);
  });
}

function renderKPIs(expenses) {
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const net = expenses.reduce((s, e) => s + e.myShare, 0);
  const owed = expenses.reduce((s, e) => s + e.owedToMe, 0);
  const sharedCount = expenses.filter((e) => e.splitWith?.length > 0).length;

  el.kpiTotal.textContent = fmtMoney(total);
  el.kpiCount.textContent = `${expenses.length} transaction${expenses.length === 1 ? '' : 's'}`;
  el.kpiNet.textContent = fmtMoney(net);
  el.kpiOwed.textContent = fmtMoney(owed);
  el.kpiSplitsCount.textContent = `${sharedCount} shared bill${sharedCount === 1 ? '' : 's'}`;

  const byCat = {};
  expenses.forEach((e) => {
    byCat[e.category] = (byCat[e.category] || 0) + e.myShare;
  });
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  if (top) {
    el.kpiTopCat.textContent = top[0];
    el.kpiTopAmt.textContent = `${fmtMoney(top[1])} (your share)`;
  } else {
    el.kpiTopCat.textContent = '—';
    el.kpiTopAmt.textContent = fmtMoney(0);
  }
}

function renderChart(expenses) {
  if (!expenses.length) {
    el.chart.innerHTML = '<p class="empty-state">Add an expense to see category analytics.</p>';
    return;
  }

  const byCat = {};
  let totalNet = 0;
  expenses.forEach((e) => {
    byCat[e.category] = (byCat[e.category] || 0) + e.myShare;
    totalNet += e.myShare;
  });

  const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  el.chart.innerHTML = sorted
    .map(([cat, amt]) => {
      const pct = totalNet > 0 ? Math.round((amt / totalNet) * 100) : 0;
      const meta = CATEGORIES.find((c) => c.name === cat) || { icon: '📦' };
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span>${meta.icon} ${escapeHTML(cat)}</span>
            <span>${fmtMoney(amt)} (${pct}%)</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderInsights(expenses) {
  if (!expenses.length) {
    el.insightsBox.innerHTML = '<p class="empty-state">Insights will appear once you log expenses.</p>';
    return;
  }

  const totalNet = expenses.reduce((s, e) => s + e.myShare, 0);
  const owed = expenses.reduce((s, e) => s + e.owedToMe, 0);
  const upiCount = expenses.filter((e) => e.paymentMethod === 'UPI').length;
  const largest = [...expenses].sort((a, b) => b.myShare - a.myShare)[0];

  const tips = [];
  tips.push(`📌 <strong>Biggest personal spend:</strong> ${escapeHTML(largest.description)} (${fmtMoney(largest.myShare)}).`);
  if (owed > 0) {
    tips.push(`🤝 <strong>Pending settlements:</strong> Friends owe you <strong>${fmtMoney(owed)}</strong> across shared bills.`);
  }
  if (upiCount > 0) {
    tips.push(`📱 <strong>Payment habit:</strong> ${Math.round((upiCount / expenses.length) * 100)}% of logged entries were paid via UPI.`);
  }
  const avg = totalNet / expenses.length;
  tips.push(`📊 <strong>Average spend per entry:</strong> ${fmtMoney(avg)}.`);

  el.insightsBox.innerHTML = tips.map((t) => `<div>${t}</div>`).join('');
}

async function renderLedger() {
  let list = [...state.expenses];

  if (state.filterCategory !== 'ALL') {
    list = list.filter((e) => e.category === state.filterCategory);
  }

  if (state.searchQuery.trim()) {
    list = await ai.semanticSearch(state.searchQuery, list);
  }

  if (!list.length) {
    el.ledgerBody.innerHTML = '<tr><td colspan="7" class="empty-state">No matching expenses found.</td></tr>';
    return;
  }

  el.ledgerBody.innerHTML = list
    .map((e) => {
      const splitInfo = e.splitWith?.length
        ? `${fmtMoney(e.myShare)} <br><small class="accent-green">Owed ${fmtMoney(e.owedToMe)} by ${escapeHTML(e.splitWith.join(', '))}</small>`
        : fmtMoney(e.myShare);

      return `
        <tr>
          <td>${escapeHTML(e.date)}</td>
          <td><strong>${escapeHTML(e.description)}</strong></td>
          <td>
            <span class="cat-chip">${e.icon || '📦'} ${escapeHTML(e.category)}</span>
            <div class="conf-tag">${escapeHTML(e.aiMethod || 'AI')} (${Math.round((e.confidence || 0.7) * 100)}%)</div>
          </td>
          <td>${escapeHTML(e.paymentMethod)}</td>
          <td>${fmtMoney(e.amount)}</td>
          <td>${splitInfo}</td>
          <td>
            <button class="btn btn-sm btn-ghost delete-btn" data-id="${escapeHTML(e.id)}" title="Delete">🗑️</button>
          </td>
        </tr>
      `;
    })
    .join('');

  document.querySelectorAll('.delete-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      state.expenses = state.expenses.filter((item) => item.id !== id);
      saveExpenses();
      refreshAll();
    });
  });
}

async function refreshAll() {
  renderKPIs(state.expenses);
  renderChart(state.expenses);
  renderInsights(state.expenses);
  await renderLedger();
}

// Event Handlers
async function handleParse() {
  const raw = el.expenseInput.value.trim();
  if (!raw) {
    showFeedback('Please type or speak at least one expense.', true);
    return;
  }

  el.parseBtn.disabled = true;
  el.parseBtnText.textContent = 'Analyzing...';

  try {
    const geminiConfig = state.settings.geminiKey
      ? { apiKey: state.settings.geminiKey, model: state.settings.geminiModel }
      : null;

    const added = await ai.parseExpenses(raw, geminiConfig);
    if (!added.length) {
      showFeedback('Could not detect any valid amount. Try e.g. "180 for auto".', true);
    } else {
      state.expenses = [...added, ...state.expenses];
      saveExpenses();
      el.expenseInput.value = '';
      showFeedback(`Added ${added.length} expense${added.length > 1 ? 's' : ''} using ${added[0].aiMethod}!`);
      await refreshAll();
    }
  } catch (err) {
    showFeedback(`Error: ${err.message}`, true);
  } finally {
    el.parseBtn.disabled = false;
    el.parseBtnText.textContent = '✨ Analyze & Add';
  }
}

function setupVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    el.voiceBtn.title = 'Voice input requires Chrome or Edge';
    el.voiceBtn.addEventListener('click', () => {
      showFeedback('Speech recognition is not supported in this browser. Please type your expenses.', true);
    });
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'en-IN';
  recognition.interimResults = false;
  let active = false;

  el.voiceBtn.addEventListener('click', () => {
    if (active) {
      recognition.stop();
      return;
    }
    recognition.start();
    active = true;
    el.voiceBtn.classList.add('listening');
    el.voiceBtn.textContent = '⏹ Listening...';
  });

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    el.expenseInput.value = el.expenseInput.value
      ? `${el.expenseInput.value}, ${transcript}`
      : transcript;
  };

  recognition.onend = () => {
    active = false;
    el.voiceBtn.classList.remove('listening');
    el.voiceBtn.textContent = '🎙️ Voice Input';
  };

  recognition.onerror = () => {
    active = false;
    el.voiceBtn.classList.remove('listening');
    el.voiceBtn.textContent = '🎙️ Voice Input';
    showFeedback('Could not capture voice. Check microphone permissions.', true);
  };
}

function exportCSV() {
  if (!state.expenses.length) {
    showFeedback('No expenses to export.', true);
    return;
  }
  const headers = ['Date', 'Description', 'Category', 'Method', 'Total', 'MyShare', 'OwedToMe', 'SplitWith'];
  const rows = state.expenses.map((e) => [
    e.date,
    `"${(e.description || '').replace(/"/g, '""')}"`,
    `"${e.category}"`,
    e.paymentMethod,
    e.amount,
    e.myShare,
    e.owedToMe,
    `"${(e.splitWith || []).join('; ')}"`
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spendwise-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
  el.themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
}

// Initialize App
function init() {
  const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
  applyTheme(savedTheme);
  populateCategoryFilter();

  el.currencySelect.value = state.settings.currency;
  el.geminiKeyInput.value = state.settings.geminiKey;
  el.geminiModelSelect.value = state.settings.geminiModel;

  el.parseBtn.addEventListener('click', handleParse);
  el.expenseInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleParse();
  });

  el.demoBtn.addEventListener('click', () => {
    el.expenseInput.value =
      'Paid 180 for auto to office, 450 groceries via UPI, 1200 dinner split with Rahul and Priya, 85 for morning latte, 699 electricity bill via card';
  });

  el.themeToggle.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  el.settingsBtn.addEventListener('click', () => el.settingsModal.classList.remove('hidden'));
  el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));

  el.saveSettingsBtn.addEventListener('click', () => {
    state.settings = {
      currency: el.currencySelect.value,
      geminiKey: el.geminiKeyInput.value.trim(),
      geminiModel: el.geminiModelSelect.value
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    el.settingsModal.classList.add('hidden');
    updateModeStatus(ai.isReady ? 'ready' : 'fallback', ai.isReady ? 'Local Neural AI Ready' : 'Instant NLP Mode');
    refreshAll();
    showFeedback('Settings saved locally.');
  });

  el.clearKeyBtn.addEventListener('click', () => {
    el.geminiKeyInput.value = '';
    state.settings.geminiKey = '';
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    updateModeStatus(ai.isReady ? 'ready' : 'fallback', ai.isReady ? 'Local Neural AI Ready' : 'Instant NLP Mode');
    showFeedback('API key removed.');
  });

  el.filterCategory.addEventListener('change', (e) => {
    state.filterCategory = e.target.value;
    renderLedger();
  });

  let searchTimer;
  el.semanticSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    el.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderLedger(), 200);
  });

  el.clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    el.semanticSearch.value = '';
    el.clearSearchBtn.classList.add('hidden');
    renderLedger();
  });

  el.askAiBtn.addEventListener('click', async () => {
    const q = el.aiQuestion.value.trim();
    if (!q) return;
    el.aiAnswerBox.classList.remove('hidden');
    el.aiAnswerBox.textContent = 'Thinking...';
    try {
      const answer = await ai.askCoach(q, state.expenses, state.settings.currency, {
        apiKey: state.settings.geminiKey,
        model: state.settings.geminiModel
      });
      el.aiAnswerBox.textContent = answer;
    } catch (err) {
      el.aiAnswerBox.textContent = err.message;
    }
  });

  el.exportCsvBtn.addEventListener('click', exportCSV);
  el.clearAllBtn.addEventListener('click', () => {
    if (confirm('Delete all logged expenses from this browser?')) {
      state.expenses = [];
      saveExpenses();
      refreshAll();
    }
  });

  setupVoiceInput();
  refreshAll();

  if (state.settings.geminiKey) {
    updateModeStatus('cloud', 'Gemini BYOK + Local AI');
  }
  ai.initLocalModel((status, msg) => updateModeStatus(status, msg));
}

init();
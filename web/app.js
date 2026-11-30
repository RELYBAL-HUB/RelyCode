/* RelyCode web client — vanilla JavaScript, no dependencies, no backend.
 * Settings, keys and chats stay in this browser. Requests go directly to the
 * provider the user selects. No analytics, no telemetry, no account.
 */
(function () {
  'use strict';

  var STORE = {
    settings: 'relycode.settings.v1',
    chats: 'relycode.chats.v2',
    legacyChat: 'relycode.chat.v1'
  };

  var RELEASE = 'https://github.com/RELYBAL-HUB/RelyCode/releases/download/v1.0.6/';

  var PROVIDERS = {
    anthropic: {
      label: 'Anthropic',
      defaultModel: 'claude-sonnet-4-5',
      models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
      short: function (m) { return m.indexOf('sonnet') > -1 ? 'Sonnet 4.5' : m.indexOf('opus') > -1 ? 'Opus 4.1' : m.indexOf('haiku') > -1 ? 'Haiku 3.5' : m; },
      base: 'https://api.anthropic.com/v1',
      needsKey: true,
      placeholder: 'sk-ant-',
      hint: 'Direct browser calls work. RelyCode sends the required browser-access header. Your key goes straight to Anthropic.'
    },
    openai: {
      label: 'OpenAI',
      defaultModel: 'gpt-4o',
      models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o3-mini'],
      short: function (m) { return m.replace('gpt-', 'GPT-'); },
      base: 'https://api.openai.com/v1',
      needsKey: true,
      placeholder: 'sk-',
      hint: 'OpenAI may block direct browser calls with CORS. If a request fails, use OpenRouter or enter a proxy you control.'
    },
    gemini: {
      label: 'Google Gemini',
      defaultModel: 'gemini-2.5-flash',
      models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
      short: function (m) { return m.replace('gemini-', 'Gemini '); },
      base: 'https://generativelanguage.googleapis.com/v1beta',
      needsKey: true,
      placeholder: 'AIza',
      hint: 'Gemini may block direct browser calls with CORS. OpenRouter is the browser-friendly alternative.'
    },
    openrouter: {
      label: 'OpenRouter',
      defaultModel: 'anthropic/claude-sonnet-4.5',
      models: ['anthropic/claude-sonnet-4.5', 'openai/gpt-4o', 'google/gemini-2.5-flash-preview', 'deepseek/deepseek-chat', 'meta-llama/llama-3.3-70b-instruct'],
      short: function (m) { return String(m).split('/').pop(); },
      base: 'https://openrouter.ai/api/v1',
      needsKey: true,
      placeholder: 'sk-or-',
      hint: 'OpenRouter supports browser CORS. Any OpenRouter model ID works. Your key is sent only to OpenRouter.'
    },
    deepseek: {
      label: 'DeepSeek',
      defaultModel: 'deepseek-chat',
      models: ['deepseek-chat', 'deepseek-reasoner'],
      short: function (m) { return m === 'deepseek-chat' ? 'DeepSeek V3' : 'DeepSeek R1'; },
      base: 'https://api.deepseek.com/v1',
      needsKey: true,
      placeholder: 'sk-',
      hint: 'DeepSeek may block direct browser calls with CORS. Use OpenRouter or a proxy you control if needed.'
    },
    groq: {
      label: 'Groq',
      defaultModel: 'llama-3.3-70b-versatile',
      models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b'],
      short: function (m) { return String(m).split('/').pop(); },
      base: 'https://api.groq.com/openai/v1',
      needsKey: true,
      placeholder: 'gsk_',
      hint: 'Groq may block direct browser calls with CORS. Use OpenRouter or a proxy you control if needed.'
    },
    ollama: {
      label: 'Ollama',
      defaultModel: 'qwen2.5-coder:7b',
      models: ['qwen2.5-coder:7b', 'llama3.2', 'codellama', 'deepseek-coder-v2'],
      short: function (m) { return m.split(':')[0]; },
      base: 'http://localhost:11434',
      needsKey: false,
      placeholder: 'No key needed',
      hint: 'Runs on your own machine, free and offline. Start it with OLLAMA_ORIGINS=https://code.relybal.com and pull a model with ollama pull qwen2.5-coder:7b.'
    }
  };

  var PROVIDER_ORDER = ['anthropic', 'openai', 'gemini', 'openrouter', 'deepseek', 'groq', 'ollama'];
  var MODES = ['Ask', 'Edits', 'Plan', 'Auto'];

  // Original RelyCode skill prompts. The desktop CLI also has local file
  // analyzers for the skills that can read a project directory.
  var SKILL_PROMPTS = {
    ponytail: 'Review this project for code I do not need: unused exports, dead files, and redundant abstractions. Give a short removal list with reasons.',
    hallmark: 'Audit this UI for AI-looking design patterns: gradients, glows, emoji labels, uppercase tracked labels, uniform grids, and filler copy. Propose quiet, specific replacements.',
    last30days: 'Research this topic using recent public sources. If you cannot access the web, say so plainly and ask for links. Structure: what changed, why it matters, what to do next, sources.',
    humanizer: 'Rewrite the following text so it sounds like a real person wrote it. Keep the meaning exactly, remove buzzwords, vary sentence length, and return only the rewritten text.\n\n',
    impeccable: 'Review this frontend for AI-looking patterns and give a short list of specific fixes with before/after snippets. Do not rewrite the whole file.\n\n',
    rea: 'Explain how this feature is built in the project: entry point, data flow, key files, and where to change it. Start by reading the relevant files.\n\n',
    graphify: 'Map this project as a dependency graph. Show modules, their relationships, and the best entry point for a query. Use Mermaid when useful.',
    taste: 'Extract the design signals from this URL and describe them as reusable tokens: colors, type, spacing, and tone. Do not copy content.\n\n',
    scrapling: 'Fetch and summarize the text content of this URL. Include only what the page actually says.\n\n',
    diagram: 'Create a clean Mermaid diagram for this system. Use short labels and the project\'s existing colors and type conventions when stated.\n\n'
  };

  var SYSTEM_PROMPT = [
    'You are RelyCode, an open-source, model-agnostic coding agent powered by RELYBAL.',
    'Read existing code before suggesting changes. Make the smallest correct change and explain trade-offs briefly.',
    'Use fenced code blocks with a language tag. Say when you are unsure instead of guessing.',
    'Be concise and direct. Never claim to have run commands or edited files in this browser session.'
  ].join(' ');

  var MODE_PROMPTS = {
    Ask: 'Mode: Ask. Answer questions and explain code. Do not propose edits unless asked.',
    Edits: 'Mode: Edits. Propose concrete, minimal code changes and explain why.',
    Plan: 'Mode: Plan. Produce a short ordered plan with risks and verification steps.',
    Auto: 'Mode: Auto. Work step by step toward the goal, stating assumptions.'
  };

  var PRICES = {
    'claude-sonnet-4-5': [3, 15], 'claude-opus-4-1': [15, 75],
    'claude-3-7-sonnet-latest': [3, 15], 'claude-3-5-haiku-latest': [0.8, 4],
    'gpt-4o': [2.5, 10], 'gpt-4o-mini': [0.15, 0.6], 'gpt-4.1': [2, 8], 'gpt-4.1-mini': [0.4, 1.6], 'o3-mini': [1.1, 4.4],
    'gemini-2.5-flash': [0.3, 2.5], 'gemini-2.5-pro': [1.25, 10], 'gemini-2.0-flash': [0.1, 0.4],
    'deepseek-chat': [0.27, 1.1], 'deepseek-reasoner': [0.55, 2.19],
    'llama-3.3-70b-versatile': [0.59, 0.79], 'openai/gpt-oss-120b': [0.15, 0.6]
  };
  var FALLBACK = { anthropic: [3, 15], openai: [2.5, 10], gemini: [0.3, 2.5], openrouter: [1, 5], deepseek: [0.27, 1.1], groq: [0.6, 0.8], ollama: [0, 0] };

  var DEFAULTS = {
    displayName: '',
    provider: 'anthropic',
    model: 'claude-sonnet-4-5',
    apiKey: '',
    customBaseUrl: '',
    ollamaUrl: 'http://localhost:11434',
    mode: 'Ask'
  };

  var $ = function (id) { return document.getElementById(id); };
  var settings = loadSettings();
  var chats = loadChats();
  var activeId = chats.length ? chats[0].id : null;
  var controller = null;
  var lastUsage = null;
  var toastTimer = null;
  var sortRecent = true;
  var recognition = null;

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { toast('This browser blocked local storage.'); return false; } }
  function safeRemove(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function loadSettings() {
    var out = Object.assign({}, DEFAULTS);
    try {
      var raw = JSON.parse(safeGet(STORE.settings) || '{}');
      Object.keys(DEFAULTS).forEach(function (k) { if (typeof raw[k] === 'string') out[k] = raw[k]; });
    } catch (e) { /* keep defaults */ }
    if (!PROVIDERS[out.provider]) out.provider = DEFAULTS.provider;
    if (MODES.indexOf(out.mode) === -1) out.mode = 'Ask';
    return out;
  }

  function normalizeMessages(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (m) {
      return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
    }).map(function (m) {
      return { role: m.role, content: m.content, ts: Number(m.ts) || Date.now(), error: Boolean(m.error) };
    });
  }

  function loadChats() {
    try {
      var raw = JSON.parse(safeGet(STORE.chats) || 'null');
      if (Array.isArray(raw) && raw.length) {
        return raw.filter(function (c) { return c && c.id; }).map(function (c) {
          return { id: String(c.id), title: String(c.title || 'New chat'), ts: Number(c.ts) || Date.now(), messages: normalizeMessages(c.messages) };
        });
      }
    } catch (e) { /* try legacy */ }
    try {
      var old = JSON.parse(safeGet(STORE.legacyChat) || '[]');
      if (Array.isArray(old) && old.length) {
        return [{ id: uid(), title: chatTitle(normalizeMessages(old)), ts: Date.now(), messages: normalizeMessages(old) }];
      }
    } catch (e) { /* empty */ }
    return [];
  }

  function saveSettings() { safeSet(STORE.settings, JSON.stringify(settings)); }
  function saveChats() { safeSet(STORE.chats, JSON.stringify(chats)); }
  function activeChat() {
    var found = chats.filter(function (c) { return c.id === activeId; })[0];
    if (!found && chats.length) { activeId = chats[0].id; found = chats[0]; }
    return found;
  }

  function chatTitle(messages) {
    var first = messages.filter(function (m) { return m.role === 'user'; })[0];
    if (!first) return 'New chat';
    var line = first.content.replace(/\s+/g, ' ').trim();
    return line.length > 42 ? line.slice(0, 42) + '…' : line;
  }

  /* ── Short helpers ─────────────────────────────────────────────── */

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3000);
  }

  function timeLabel(ts) {
    var d = new Date(ts);
    var today = new Date();
    if (d.toDateString() === today.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function greeting() {
    var h = new Date().getHours();
    var part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    var name = settings.displayName.trim();
    $('greetingText').textContent = name ? part + ', ' + name : part;
    $('userName').textContent = name || 'Local user';
    $('userAvatar').textContent = (name || 'L').charAt(0).toUpperCase();
  }

  function modelText() {
    var p = PROVIDERS[settings.provider];
    return p.short(settings.model) + ' · ' + p.label;
  }

  function updateChrome() {
    greeting();
    $('modelLabel').textContent = modelText();
    $('statusMode').textContent = settings.mode;
    $('settingsError').hidden = true;
    var p = PROVIDERS[settings.provider];
    $('providerHint').textContent = p.hint;
    $('keyField').hidden = !p.needsKey;
    $('proxyField').hidden = settings.provider === 'ollama' || settings.provider === 'anthropic' || settings.provider === 'gemini';
    $('ollamaField').hidden = settings.provider !== 'ollama';
    $('apiKeyInput').placeholder = p.placeholder;
    var list = $('modelSuggestions');
    list.replaceChildren();
    p.models.forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m;
      list.appendChild(opt);
    });
    var sel = $('providerSelect');
    if (!sel.options.length) {
      PROVIDER_ORDER.forEach(function (id) {
        var opt = document.createElement('option');
        opt.value = id;
        opt.textContent = PROVIDERS[id].label;
        sel.appendChild(opt);
      });
    }
    updateStatus();
    renderChatList();
  }

  function syncSettingsForm() {
    Object.keys(DEFAULTS).forEach(function (k) {
      var el = document.querySelector('[data-setting="' + k + '"]');
      if (el && el.value !== settings[k]) el.value = settings[k];
    });
    updateChrome();
  }

  /* ── Chat list and panels ──────────────────────────────────────── */

  function renderChatList() {
    var list = $('chatList');
    list.replaceChildren();
    var query = ($('chatSearch').value || '').toLowerCase().trim();
    var items = chats.slice();
    if (sortRecent) items.sort(function (a, b) { return b.ts - a.ts; });
    else items.sort(function (a, b) { return a.title.localeCompare(b.title); });
    items = items.filter(function (c) { return !query || c.title.toLowerCase().indexOf(query) > -1; });
    if (!items.length) {
      var li = document.createElement('li');
      li.className = 'panel-empty';
      li.textContent = query ? 'No matching chats' : 'No chats yet';
      list.appendChild(li);
      return;
    }
    items.forEach(function (c) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.className = 'chat-item' + (c.id === activeId ? ' active' : '');
      btn.dataset.chatId = c.id;
      var label = document.createElement('span');
      label.textContent = c.title;
      var time = document.createElement('time');
      time.textContent = timeLabel(c.ts);
      btn.appendChild(label);
      btn.appendChild(time);
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function selectChat(id) {
    activeId = id;
    renderChatList();
    renderChat();
    updateStatus();
  }

  function newChat() {
    if (controller) stopStream();
    var chat = { id: uid(), title: 'New chat', ts: Date.now(), messages: [] };
    chats.unshift(chat);
    activeId = chat.id;
    saveChats();
    renderChatList();
    renderChat();
    updateStatus();
    $('prompt').focus();
  }

  function stepChat(direction) {
    if (!chats.length) return;
    var index = chats.findIndex(function (c) { return c.id === activeId; });
    var next = Math.max(0, Math.min(chats.length - 1, index + direction));
    if (next !== index) selectChat(chats[next].id);
  }

  function showPanel(title, html) {
    $('panelTitle').textContent = title;
    $('panelBody').innerHTML = html;
    $('sidePanel').hidden = false;
  }

  function showProjects() {
    var rows = chats.slice().sort(function (a, b) { return b.ts - a.ts; }).map(function (c) {
      return '<li>' + escapeHtml(c.title) + ' <span class="muted">' + c.messages.length + ' messages</span></li>';
    }).join('');
    showPanel('Projects', '<p>Each chat is stored locally in this browser. Pick a chat from the list to continue it.</p><ul class="mini-list">' + (rows || '<li>No chats yet</li>') + '</ul>');
  }

  function showArtifacts() {
    var blocks = [];
    chats.forEach(function (c) {
      c.messages.forEach(function (m) {
        if (m.role !== 'assistant') return;
        var re = /```([\w+#.-]*)\n([\s\S]*?)```/g;
        var match;
        while ((match = re.exec(m.content)) !== null) {
          blocks.push({ lang: match[1] || 'text', code: match[2], chat: c.title });
        }
      });
    });
    var rows = blocks.slice(0, 20).map(function (b) {
      var first = b.code.split('\n').filter(function (l) { return l.trim(); })[0] || 'code';
      return '<li><code>' + escapeHtml(b.lang) + '</code> · ' + escapeHtml(first.slice(0, 48)) + '</li>';
    }).join('');
    showPanel('Artifacts', '<p>Code blocks from your conversations, kept locally.</p><ul class="mini-list">' + (rows || '<li>No code blocks yet</li>') + '</ul>');
  }

  function showTools() {
    showPanel('Tools', '<p>The terminal app includes Read, Search, List, Update, Write, Bash and Undo. This browser page answers questions and writes code blocks; it does not edit your files.</p><p><a href="https://github.com/RELYBAL-HUB/RelyCode#slash-commands" target="_blank" rel="noopener noreferrer">See all commands</a></p>');
  }

  function showSkills() {
    var names = Object.keys(SKILL_PROMPTS);
    var rows = names.map(function (name, index) {
      return '<li><button type="button" class="skill-row" data-skill="' + name + '">' +
        String(index + 1).padStart(2, '0') + ' ' + name + '</button></li>';
    }).join('');
    showPanel('Skills', '<p>Ten built-in skills. Click one to load its prompt into the composer. In the desktop app, local skills can also scan your project files.</p><ul class="mini-list">' + rows + '</ul>');
  }

  /* ── Message rendering ─────────────────────────────────────────── */

  function renderInline(raw) {
    var codeStore = [];
    var linkStore = [];
    var s = escapeHtml(raw);
    s = s.replace(/`([^`]+)`/g, function (all, code) {
      var token = '\uE000' + codeStore.length + '\uE001';
      codeStore.push('<code class="inline-code">' + code + '</code>');
      return token;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (all, label, url) {
      if (!/^(https?:\/\/|mailto:)/i.test(url)) return all;
      var token = '\uE002' + linkStore.length + '\uE003';
      linkStore.push('<a href="' + url.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer">' + label + '</a>');
      return token;
    });
    s = s.replace(/\uE002(\d+)\uE003/g, function (all, i) { return linkStore[Number(i)] || ''; });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
    s = s.replace(/\uE000(\d+)\uE001/g, function (all, i) { return codeStore[Number(i)] || ''; });
    return s;
  }

  function markdownToHtml(md) {
    var lines = String(md || '').split('\n');
    var out = [];
    var para = [];
    var listType = null;
    var inFence = false;
    var fenceLang = '';
    var fenceLines = [];

    function flushPara() {
      if (!para.length) return;
      out.push('<p>' + renderInline(para.join('\n')).replace(/\n/g, '<br>') + '</p>');
      para = [];
    }
    function closeList() { if (listType) { out.push('</' + listType + '>'); listType = null; } }
    function openList(type) { closeList(); out.push('<' + type + '>'); listType = type; }
    function flushFence() {
      var lang = fenceLang || 'text';
      out.push('<div class="code-block"><div class="code-head"><span class="code-lang">' + escapeHtml(lang) + '</span>' +
        '<button type="button" class="code-copy" aria-label="Copy code"><svg class="ico" aria-hidden="true"><use href="#i-copy"/></svg><span>Copy</span></button></div>' +
        '<pre><code>' + escapeHtml(fenceLines.join('\n')) + '</code></pre></div>');
      fenceLines = [];
      fenceLang = '';
    }

    lines.forEach(function (line) {
      if (inFence) {
        if (/^\s*(```|~~~)\s*$/.test(line)) { flushFence(); inFence = false; }
        else fenceLines.push(line);
        return;
      }
      var fence = line.match(/^\s*(```|~~~)\s*([\w+#.-]*)\s*$/);
      if (fence) { flushPara(); closeList(); inFence = true; fenceLang = fence[2] || ''; return; }
      var heading = line.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        flushPara(); closeList();
        out.push('<h' + heading[1].length + '>' + renderInline(heading[2]) + '</h' + heading[1].length + '>');
        return;
      }
      if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) { flushPara(); closeList(); out.push('<hr>'); return; }
      var quote = line.match(/^\s*>\s?(.*)$/);
      if (quote) { flushPara(); closeList(); out.push('<blockquote>' + renderInline(quote[1]) + '</blockquote>'); return; }
      var ul = line.match(/^\s*[-*+]\s+(.*)$/);
      if (ul) { flushPara(); if (listType !== 'ul') openList('ul'); out.push('<li>' + renderInline(ul[1]) + '</li>'); return; }
      var ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ol) { flushPara(); if (listType !== 'ol') openList('ol'); out.push('<li>' + renderInline(ol[1]) + '</li>'); return; }
      if (!line.trim()) { flushPara(); closeList(); return; }
      para.push(line);
    });
    if (inFence) flushFence();
    flushPara();
    closeList();
    return out.join('\n');
  }

  function buildMessage(m) {
    var el = document.createElement('article');
    el.className = 'msg ' + m.role + (m.error ? ' error' : '');
    var body = document.createElement('div');
    body.className = 'msg-body';
    if (m.role === 'user' || m.error) body.textContent = m.content;
    else body.innerHTML = markdownToHtml(m.content);
    el.appendChild(body);
    return el;
  }

  function renderChat() {
    var container = $('chat');
    container.replaceChildren();
    var chat = activeChat();
    var messages = chat ? chat.messages : [];
    messages.forEach(function (m) { container.appendChild(buildMessage(m)); });
    $('stage').classList.toggle('has-chat', messages.length > 0);
    container.scrollTop = container.scrollHeight;
  }

  /* ── Status and cost ───────────────────────────────────────────── */

  function countTokens(text) { return Math.max(0, Math.ceil(String(text || '').length / 4)); }
  function formatTokens(n) { return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n); }
  function formatCost(n) {
    if (n == null || !isFinite(n)) return 'unknown';
    if (n === 0) return '$0.00';
    return '$' + (n < 0.01 ? n.toFixed(4) : n.toFixed(2));
  }
  function estimateCost(inTok, outTok) {
    var p = PROVIDERS[settings.provider];
    if (settings.provider === 'ollama') return 0;
    var price = PRICES[settings.model] || FALLBACK[settings.provider] || p && FALLBACK[settings.provider];
    if (!price) return null;
    return (inTok * price[0] + outTok * price[1]) / 1000000;
  }
  function updateStatus() {
    var chat = activeChat();
    var messages = chat ? chat.messages : [];
    var userText = messages.filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.content; }).join('\n');
    var assistantText = messages.filter(function (m) { return m.role === 'assistant'; }).map(function (m) { return m.content; }).join('\n');
    var inTok = countTokens(SYSTEM_PROMPT + userText);
    var outTok = countTokens(assistantText);
    if (lastUsage) {
      if (isFinite(lastUsage.promptTokens)) inTok = lastUsage.promptTokens;
      if (isFinite(lastUsage.completionTokens)) outTok = lastUsage.completionTokens;
    }
    $('statusMode').textContent = settings.mode;
    $('statusTokens').textContent = formatTokens(inTok + outTok) + ' tokens';
    $('statusCost').textContent = formatCost(estimateCost(inTok, outTok));
  }

  /* ── Requests and streaming ────────────────────────────────────── */

  function normalizeBaseUrl(raw, allowHttp) {
    var v = String(raw || '').trim().replace(/\/+$/, '');
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = (allowHttp || /^(localhost|127\.0\.0\.1)(:|$)/i.test(v) ? 'http://' : 'https://') + v;
    try {
      var u = new URL(v);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? v : '';
    } catch (e) { return ''; }
  }

  function buildRequest(history) {
    var s = settings;
    var model = s.model.trim();
    var key = s.apiKey.trim();
    var system = SYSTEM_PROMPT + '\n\n' + MODE_PROMPTS[s.mode];
    if (s.provider === 'anthropic') {
      return { kind: 'anthropic', url: PROVIDERS.anthropic.base + '/messages', headers: {
        'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      }, body: JSON.stringify({ model: model, max_tokens: 4096, stream: true, system: system,
        messages: history.map(function (m) { return { role: m.role, content: m.content }; }) }) };
    }
    if (s.provider === 'gemini') {
      var gbase = normalizeBaseUrl(s.customBaseUrl) || PROVIDERS.gemini.base;
      return { kind: 'gemini', url: gbase + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: history.map(function (m) {
          return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
        }), systemInstruction: { parts: [{ text: system }] } }) };
    }
    var base;
    if (s.provider === 'ollama') {
      base = (normalizeBaseUrl(s.ollamaUrl, true) || PROVIDERS.ollama.base).replace(/\/+$/, '');
      if (!/\/v1$/i.test(base)) base += '/v1';
    } else {
      base = (normalizeBaseUrl(s.customBaseUrl) || PROVIDERS[s.provider].base).replace(/\/+$/, '');
    }
    var headers = { 'content-type': 'application/json' };
    if (key && s.provider !== 'ollama') headers.authorization = 'Bearer ' + key;
    var url = /\/chat\/completions$/i.test(base) ? base : base + '/chat/completions';
    return { kind: 'openai', url: url, headers: headers, body: JSON.stringify({ model: model, stream: true,
      messages: [{ role: 'system', content: system }].concat(history.map(function (m) { return { role: m.role, content: m.content }; })) }) };
  }

  async function streamSSE(response, onEvent, signal) {
    if (!response.body) throw new Error('The provider returned an empty stream.');
    var reader = response.body.getReader();
    var decoder = new TextDecoder('utf-8');
    var buffer = '';
    var onAbort = function () { try { reader.cancel(); } catch (e) { /* ignore */ } };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    function handle(block) {
      var name = '';
      var data = '';
      block.split('\n').forEach(function (line) {
        if (!line || line.charAt(0) === ':') return;
        if (line.indexOf('event:') === 0) name = line.slice(6).trim();
        else if (line.indexOf('data:') === 0) data += (data ? '\n' : '') + line.slice(5).replace(/^ /, '');
      });
      if (data.trim()) onEvent({ event: name || 'message', data: data });
    }
    try {
      for (;;) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r\n/g, '\n');
        var idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) { handle(buffer.slice(0, idx)); buffer = buffer.slice(idx + 2); }
      }
      buffer += decoder.decode().replace(/\r\n/g, '\n');
      if (buffer.trim()) handle(buffer);
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
      try { reader.releaseLock(); } catch (e) { /* ignore */ }
    }
  }

  function streamOpenAI(response, onText, onUsage, signal) {
    return streamSSE(response, function (evt) {
      if (evt.data.trim() === '[DONE]') return;
      var json;
      try { json = JSON.parse(evt.data); } catch (e) { return; }
      if (json.error) throw new Error(json.error.message || String(json.error));
      var choice = json.choices && json.choices[0];
      var delta = choice && choice.delta && choice.delta.content;
      if (Array.isArray(delta)) delta = delta.map(function (p) { return typeof p === 'string' ? p : (p && p.text) || ''; }).join('');
      if (typeof delta === 'string' && delta) onText(delta);
      if (json.usage) onUsage(json.usage);
    }, signal);
  }

  function streamAnthropic(response, onText, onUsage, signal) {
    return streamSSE(response, function (evt) {
      var json;
      try { json = JSON.parse(evt.data); } catch (e) { return; }
      if (evt.event === 'error' || json.type === 'error') throw new Error((json.error && json.error.message) || json.message || 'Stream error');
      if (evt.event === 'content_block_delta' && json.delta && json.delta.type === 'text_delta') onText(json.delta.text || '');
      if (evt.event === 'message_start' && json.message && json.message.usage) onUsage(json.message.usage);
      if (evt.event === 'message_delta' && json.usage) onUsage(json.usage);
    }, signal);
  }

  function streamGemini(response, onText, onUsage, signal) {
    return streamSSE(response, function (evt) {
      var json;
      try { json = JSON.parse(evt.data); } catch (e) { return; }
      if (json.error) throw new Error(json.error.message || String(json.error));
      var parts = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
      if (parts) parts.forEach(function (p) { if (typeof p.text === 'string' && p.text) onText(p.text); });
      if (json.usageMetadata) onUsage(json.usageMetadata);
    }, signal);
  }

  function normalizeUsage(u) {
    if (!u) return null;
    function pick() {
      for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && isFinite(arguments[i])) return arguments[i];
      return null;
    }
    return { promptTokens: pick(u.prompt_tokens, u.input_tokens, u.promptTokenCount),
      completionTokens: pick(u.completion_tokens, u.output_tokens, u.candidatesTokenCount, u.completionTokenCount) };
  }

  async function readError(response) {
    var detail = '';
    try {
      var text = await response.text();
      try { var j = JSON.parse(text); detail = (j.error && j.error.message) || j.message || j.error || text; }
      catch (e) { detail = text; }
    } catch (e) { detail = response.statusText; }
    detail = String(detail || '').replace(/\s+/g, ' ').slice(0, 320);
    return new Error('HTTP ' + response.status + (detail ? ' ' + detail : ''));
  }

  function hintForError(err) {
    var msg = String((err && err.message) || err || '');
    if (!/failed to fetch|networkerror|load failed|network error/i.test(msg)) {
      return 'Check the key, model and provider in Settings. Nothing is stored on a RelyCode server.';
    }
    if (settings.provider === 'ollama') return 'Start Ollama with OLLAMA_ORIGINS=https://code.relybal.com and pull a model with ollama pull ' + settings.model + '.';
    if (settings.provider === 'openrouter' || settings.provider === 'anthropic') return 'Check your connection and key. Direct browser access is supported for this provider.';
    return 'This provider may block browser requests with CORS. Use OpenRouter, or set a custom proxy in Settings.';
  }

  function setBusy(busy) {
    $('sendBtn').hidden = busy;
    $('stopBtn').hidden = !busy;
    if (busy) controller = new AbortController();
    else controller = null;
  }

  function stopStream() { if (controller) { controller.abort(); $('stopBtn').disabled = true; } }

  async function sendMessage(text) {
    var chat = activeChat();
    if (!chat) { newChat(); chat = activeChat(); }
    var userMsg = { role: 'user', content: text, ts: Date.now() };
    var assistantMsg = { role: 'assistant', content: '', ts: Date.now(), error: false };
    var history = chat.messages.map(function (m) { return { role: m.role, content: m.content }; });
    history.push({ role: 'user', content: text });
    chat.messages.push(userMsg, assistantMsg);
    if (chat.title === 'New chat') chat.title = chatTitle(chat.messages);
    chat.ts = Date.now();
    saveChats();
    renderChatList();
    renderChat();
    var assistantEl = $('chat').lastElementChild;
    var bodyEl = assistantEl.querySelector('.msg-body');
    setBusy(true);
    var signal = controller.signal;
    lastUsage = null;
    var fullText = '';
    var finalContent = '';
    var hadError = false;
    var scheduled = false;

    function paint(value) { bodyEl.innerHTML = markdownToHtml(value); assistantMsg.content = value; $('chat').scrollTop = $('chat').scrollHeight; updateStatus(); }
    function onText(chunk) {
      if (!chunk) return;
      fullText += chunk;
      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(function () { scheduled = false; paint(fullText); });
      }
    }
    function onUsage(u) {
      var n = normalizeUsage(u);
      if (!n) return;
      lastUsage = lastUsage || {};
      if (n.promptTokens !== null) lastUsage.promptTokens = n.promptTokens;
      if (n.completionTokens !== null) lastUsage.completionTokens = n.completionTokens;
      updateStatus();
    }

    try {
      var req = buildRequest(history);
      var response = await fetch(req.url, { method: 'POST', headers: req.headers, body: req.body, signal: signal, cache: 'no-store', credentials: 'omit' });
      if (!response.ok) throw await readError(response);
      if (req.kind === 'anthropic') await streamAnthropic(response, onText, onUsage, signal);
      else if (req.kind === 'gemini') await streamGemini(response, onText, onUsage, signal);
      else await streamOpenAI(response, onText, onUsage, signal);
      finalContent = fullText || 'No text was returned. Check the model name and try again.';
    } catch (err) {
      if (err && err.name === 'AbortError') finalContent = fullText ? fullText + '\n\nStopped.' : 'Stopped.';
      else { hadError = true; finalContent = 'Request failed: ' + String((err && err.message) || err) + '\n\n' + hintForError(err); }
    } finally {
      scheduled = false;
      assistantMsg.content = finalContent;
      assistantMsg.error = hadError;
      assistantEl.classList.toggle('error', hadError);
      paint(finalContent);
      setBusy(false);
      saveChats();
      updateStatus();
      $('prompt').focus();
    }
  }

  /* ── Menus and dialogs ─────────────────────────────────────────── */

  function closeMenus() {
    $('modelMenu').hidden = true;
    $('userMenu').hidden = true;
    $('modelBtn').setAttribute('aria-expanded', 'false');
    $('userBtn').setAttribute('aria-expanded', 'false');
  }

  function toggleMenu(id, btnId) {
    var menu = $(id);
    var wasHidden = menu.hidden;
    closeMenus();
    if (wasHidden) {
      if (id === 'modelMenu') renderModelMenu();
      menu.hidden = false;
      $(btnId).setAttribute('aria-expanded', 'true');
    }
  }

  function renderModelMenu() {
    var menu = $('modelMenu');
    menu.replaceChildren();
    PROVIDER_ORDER.forEach(function (id) {
      var p = PROVIDERS[id];
      var title = document.createElement('div');
      title.className = 'menu-title';
      title.textContent = p.label + (p.needsKey ? (settings.apiKey && id === settings.provider ? ' · key saved' : '') : ' · no key needed');
      menu.appendChild(title);
      p.models.forEach(function (model) {
        var btn = document.createElement('button');
        var selected = id === settings.provider && model === settings.model;
        btn.className = selected ? 'selected' : '';
        var name = document.createElement('span');
        name.textContent = p.short(model);
        btn.appendChild(name);
        var meta = document.createElement('small');
        meta.textContent = selected ? 'current' : '';
        btn.appendChild(meta);
        btn.addEventListener('click', function () {
          settings.provider = id;
          settings.model = model;
          saveSettings();
          syncSettingsForm();
          closeMenus();
          toast('Using ' + p.short(model) + ' on ' + p.label + '.');
          $('prompt').focus();
        });
        menu.appendChild(btn);
      });
    });
    var rule = document.createElement('div');
    rule.className = 'menu-rule';
    menu.appendChild(rule);
    var a = document.createElement('button');
    a.textContent = 'Manage settings and keys';
    a.addEventListener('click', function () { closeMenus(); openSettings(); });
    menu.appendChild(a);
    var b = document.createElement('button');
    b.textContent = 'Install on any computer';
    b.addEventListener('click', function () { closeMenus(); openInstall(); });
    menu.appendChild(b);
  }

  function openDialog(id) {
    closeMenus();
    var dialog = $(id);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }
  function closeDialog(id) {
    var dialog = $(id);
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }
  function openSettings() { syncSettingsForm(); openDialog('settingsDialog'); }
  function openInstall() {
    var raw = 'https://raw.githubusercontent.com/RELYBAL-HUB/RelyCode/main/';
    $('cmdOneWindows').textContent = 'irm ' + raw + 'install.ps1 | iex; relycode';
    $('cmdOneUnix').textContent = 'curl -fsSL ' + raw + 'install.sh | sh && relycode';
    $('cmdWindows').textContent = 'iwr "' + RELEASE + 'relycode-win-x64.exe" -OutFile "$env:USERPROFILE\\relycode.exe"; & "$env:USERPROFILE\\relycode.exe"';
    $('cmdMacArm').textContent = 'curl -L ' + RELEASE + 'relycode-macos-arm64 -o /usr/local/bin/relycode && chmod +x /usr/local/bin/relycode && relycode';
    $('cmdMacIntel').textContent = 'curl -L ' + RELEASE + 'relycode-macos-x64 -o /usr/local/bin/relycode && chmod +x /usr/local/bin/relycode && relycode';
    $('cmdLinux').textContent = 'curl -L ' + RELEASE + 'relycode-linux-x64 -o /usr/local/bin/relycode && chmod +x /usr/local/bin/relycode && relycode';
    openDialog('installDialog');
  }

  function saveSettingsFromForm(e) {
    e.preventDefault();
    var p = PROVIDERS[$('providerSelect').value];
    var model = $('modelInput').value.trim();
    var key = $('apiKeyInput').value.trim();
    if (!model) {
      $('settingsError').textContent = 'Enter a model name, for example ' + p.defaultModel + '.';
      $('settingsError').hidden = false;
      return;
    }
    if (p.needsKey && !key) {
      $('settingsError').textContent = 'Add a ' + p.label + ' key, or choose Ollama for a free local model.';
      $('settingsError').hidden = false;
      return;
    }
    settings.displayName = $('displayName').value.trim();
    settings.provider = $('providerSelect').value;
    settings.model = model;
    settings.apiKey = key;
    settings.customBaseUrl = $('baseUrlInput').value.trim();
    settings.ollamaUrl = $('ollamaInput').value.trim() || DEFAULTS.ollamaUrl;
    settings.mode = $('modeSelect').value;
    saveSettings();
    closeDialog('settingsDialog');
    syncSettingsForm();
    toast('Settings saved in this browser.');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
    return ok;
  }

  function exportTranscript() {
    var chat = activeChat();
    if (!chat || !chat.messages.length) { toast('Nothing to export yet.'); return; }
    var lines = ['# RelyCode transcript', '', 'Exported: ' + new Date().toISOString(),
      'Provider: ' + settings.provider, 'Model: ' + settings.model, '',
      '> Open-source coding agent powered by RELYBAL.', ''];
    chat.messages.forEach(function (m) {
      lines.push('## ' + (m.role === 'user' ? 'You' : 'RelyCode'), '', m.content, '');
    });
    var url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'relycode-chat.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Transcript downloaded.');
  }

  function deleteAll() {
    Object.keys(STORE).forEach(safeRemove);
    settings = Object.assign({}, DEFAULTS);
    chats = [];
    activeId = null;
    lastUsage = null;
    saveSettings();
    saveChats();
    syncSettingsForm();
    renderChat();
    updateStatus();
    toast('Local data deleted.');
  }

  function resizePrompt() {
    var el = $('prompt');
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 190) + 'px';
  }

  function startVoice() {
    var Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) { toast('Voice input is not supported by this browser.'); return; }
    if (recognition) { recognition.stop(); recognition = null; return; }
    recognition = new Speech();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = false;
    recognition.onresult = function (e) {
      var text = e.results[0][0].transcript;
      $('prompt').value = ($('prompt').value ? $('prompt').value + ' ' : '') + text;
      resizePrompt();
      $('prompt').focus();
    };
    recognition.onerror = function () { toast('Voice input failed. Type your message instead.'); recognition = null; };
    recognition.onend = function () { recognition = null; };
    try { recognition.start(); toast('Listening…'); }
    catch (e) { toast('Voice input could not start.'); recognition = null; }
  }

  /* ── Events ────────────────────────────────────────────────────── */

  function readyToSend() {
    if (!settings.model.trim()) { openSettings(); toast('Choose a model first.'); return false; }
    var p = PROVIDERS[settings.provider];
    if (p.needsKey && !settings.apiKey.trim()) { openSettings(); toast('Add a ' + p.label + ' key, or choose Ollama.'); return false; }
    return true;
  }

  function onSubmit(e) {
    e.preventDefault();
    var text = $('prompt').value.trim();
    if (!text) return;
    if (controller) { toast('Wait for the response, or press Esc to stop it.'); return; }
    if (!readyToSend()) return;
    $('prompt').value = '';
    resizePrompt();
    sendMessage(text);
  }

  function onGlobalClick(e) {
    var t = e.target;
    var close = t.closest && t.closest('[data-close]');
    if (close) { closeDialog(close.dataset.close); return; }
    var toggle = t.closest && t.closest('[data-toggle]');
    if (toggle) {
      var input = $(toggle.dataset.toggle);
      if (input) input.type = input.type === 'password' ? 'text' : 'password';
      return;
    }
    var copy = t.closest && t.closest('.code-copy');
    if (copy) {
      var code = copy.closest('.code-block').querySelector('code');
      if (code) copyText(code.textContent).then(function () {
        var label = copy.querySelector('span');
        if (label) label.textContent = 'Copied';
        setTimeout(function () { if (label) label.textContent = 'Copy'; }, 1400);
      });
      return;
    }
    var quick = t.closest && t.closest('[data-prompt]');
    if (quick) { $('prompt').value = quick.dataset.prompt; resizePrompt(); $('prompt').focus(); return; }
    var skill = t.closest && t.closest('[data-skill]');
    if (skill) {
      $('prompt').value = SKILL_PROMPTS[skill.dataset.skill] || '';
      resizePrompt();
      $('prompt').focus();
      toast(skill.dataset.skill + ' prompt loaded.');
      return;
    }
    var chatBtn = t.closest && t.closest('[data-chat-id]');
    if (chatBtn) { selectChat(chatBtn.dataset.chatId); return; }
    if (!t.closest || (!t.closest('#modelMenu') && !t.closest('#modelBtn'))) $('modelMenu').hidden = true;
    if (!t.closest || (!t.closest('#userMenu') && !t.closest('#userBtn'))) $('userMenu').hidden = true;
    if (t.closest && t.closest('.scrim')) setSidebar(false);
  }

  function setSidebar(open) {
    $('app').classList.toggle('sidebar-open', open);
    $('scrim').hidden = !open || window.innerWidth > 900;
  }

  function onGlobalKeydown(e) {
    if (e.key === 'Escape') {
      if (controller) stopStream();
      else if (!$('modelMenu').hidden || !$('userMenu').hidden) closeMenus();
      else if ($('app').classList.contains('sidebar-open')) setSidebar(false);
    }
    if (e.key === 'Enter' && e.target.id === 'prompt' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('composer').requestSubmit();
    }
  }

  function init() {
    $('providerSelect').addEventListener('change', function () {
      var p = PROVIDERS[$('providerSelect').value];
      $('modelInput').value = p.defaultModel;
      updateChrome();
    });
    $('settingsForm').addEventListener('submit', saveSettingsFromForm);
    $('composer').addEventListener('submit', onSubmit);
    $('prompt').addEventListener('input', resizePrompt);
    document.addEventListener('click', onGlobalClick);
    document.addEventListener('keydown', onGlobalKeydown);

    $('menuBtn').addEventListener('click', function () { setSidebar(!$('app').classList.contains('sidebar-open')); });
    $('collapseBtn').addEventListener('click', function () { setSidebar(false); });
    $('backBtn').addEventListener('click', function () { stepChat(-1); });
    $('forwardBtn').addEventListener('click', function () { stepChat(1); });
    $('newChatBtn').addEventListener('click', newChat);
    $('modelBtn').addEventListener('click', function () { toggleMenu('modelMenu', 'modelBtn'); });
    $('userBtn').addEventListener('click', function () { toggleMenu('userMenu', 'userBtn'); });
    $('stopBtn').addEventListener('click', stopStream);
    $('micBtn').addEventListener('click', startVoice);
    $('attachBtn').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var body = String(reader.result || '');
        $('prompt').value = $('prompt').value + ( $('prompt').value ? '\n\n' : '' ) + file.name + '\n```\n' + body + '\n```';
        resizePrompt();
        $('prompt').focus();
        toast(file.name + ' added to the message.');
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('settingsBtn').addEventListener('click', openSettings);
    $('installBtn').addEventListener('click', openInstall);
    $('installTopBtn').addEventListener('click', openInstall);
    $('exportBtn').addEventListener('click', exportTranscript);
    $('deleteBtn').addEventListener('click', function () { openDialog('confirmDialog'); });
    $('confirmDelete').addEventListener('click', function () { closeDialog('confirmDialog'); deleteAll(); });

    $('searchBtn').addEventListener('click', function () {
      var box = $('searchBox');
      box.hidden = !box.hidden;
      if (!box.hidden) $('chatSearch').focus();
    });
    $('chatSearch').addEventListener('input', renderChatList);
    $('filterBtn').addEventListener('click', function () { sortRecent = !sortRecent; renderChatList(); toast(sortRecent ? 'Sorted by recent' : 'Sorted by title'); });
    $('projectsBtn').addEventListener('click', showProjects);
    $('artifactsBtn').addEventListener('click', showArtifacts);
    $('pluginsBtn').addEventListener('click', showTools);
    $('skillsBtn').addEventListener('click', showSkills);
    $('panelClose').addEventListener('click', function () { $('sidePanel').hidden = true; });
    $('scrim').addEventListener('click', function () { setSidebar(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 900) setSidebar(false); });

    // When running inside the Tauri desktop shell, read native information
    // from the Rust backend. No network call and no telemetry involved.
    var invoke = window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke;
    if (typeof invoke === 'function') {
      invoke('native_info').then(function (info) {
        var node = document.querySelector('.status-right');
        if (node && info && info.version) {
          node.textContent = 'Native ' + info.version + ' · No telemetry';
        }
      }).catch(function () { /* the web app works without the native bridge */ });
    }

    syncSettingsForm();
    renderChat();
    updateStatus();
    resizePrompt();
  }

  init();
})();

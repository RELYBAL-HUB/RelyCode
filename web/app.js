/* RelyCode — browser UI (vanilla JS, zero dependencies).
 *
 * Privacy contract:
 *   - Settings, API key and chat live only in this browser's localStorage.
 *   - No sign-in, no account, no telemetry, no analytics, no tracking pixels.
 *   - No RelyCode server or backend exists. Requests go directly from this
 *     page to whichever LLM provider the user chooses (or to a proxy the
 *     user configures themselves).
 */
(function () {
  'use strict';

  /* ─────────────────────────── Constants ─────────────────────────── */

  var STORE = {
    settings: 'relycode.settings.v1',
    chat: 'relycode.chat.v1',
    onboarded: 'relycode.onboarded.v1'
  };

  var DEFAULTS = {
    provider: 'anthropic',
    model: 'claude-sonnet-4-5',
    apiKey: '',
    customBaseUrl: '',
    ollamaUrl: 'http://localhost:11434',
    mode: 'Ask'
  };

  // Provider metadata: defaults, suggestions, endpoint bases and honest CORS notes.
  var PROVIDERS = {
    anthropic: {
      label: 'Anthropic',
      defaultModel: 'claude-sonnet-4-5',
      models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
      base: 'https://api.anthropic.com/v1',
      needsKey: true,
      placeholder: 'sk-ant-…',
      hint: '<strong>Anthropic</strong> allows direct browser calls from this app: RelyCode sends the required <code>anthropic-dangerous-direct-browser-access: true</code> header. Your key goes straight to Anthropic — never through a RelyCode server.'
    },
    openai: {
      label: 'OpenAI',
      defaultModel: 'gpt-4o',
      models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o3-mini'],
      base: 'https://api.openai.com/v1',
      needsKey: true,
      placeholder: 'sk-…',
      hint: '<strong>OpenAI</strong> may block direct browser requests with CORS. If you see “Failed to fetch”, use <strong>OpenRouter</strong> (browser-friendly) or enter a <strong>Custom base URL</strong> pointing to an OpenAI-compatible proxy you control. RelyCode does not proxy anything.'
    },
    gemini: {
      label: 'Google Gemini',
      defaultModel: 'gemini-2.5-flash',
      models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-1.5-pro'],
      base: 'https://generativelanguage.googleapis.com/v1beta',
      needsKey: true,
      placeholder: 'AIza…',
      hint: '<strong>Gemini</strong> may block direct browser requests with CORS. If blocked, use a Gemini-compatible proxy in the Custom base URL field (it must speak the Generative Language API), or switch to <strong>OpenRouter</strong>, which supports browser CORS.'
    },
    openrouter: {
      label: 'OpenRouter',
      defaultModel: 'anthropic/claude-sonnet-4.5',
      models: ['anthropic/claude-sonnet-4.5', 'openai/gpt-4o', 'google/gemini-2.5-flash-preview', 'deepseek/deepseek-chat', 'meta-llama/llama-3.3-70b-instruct'],
      base: 'https://openrouter.ai/api/v1',
      needsKey: true,
      placeholder: 'sk-or-…',
      hint: '<strong>OpenRouter</strong> supports browser CORS, so direct calls from this page work. Use any model ID from OpenRouter. Your key is sent only to OpenRouter.'
    },
    deepseek: {
      label: 'DeepSeek',
      defaultModel: 'deepseek-chat',
      models: ['deepseek-chat', 'deepseek-reasoner'],
      base: 'https://api.deepseek.com/v1',
      needsKey: true,
      placeholder: 'sk-…',
      hint: '<strong>DeepSeek</strong> may block direct browser requests with CORS. If blocked, enter a Custom base URL for an OpenAI-compatible proxy you control, or use <strong>OpenRouter</strong>.'
    },
    groq: {
      label: 'Groq',
      defaultModel: 'llama-3.3-70b-versatile',
      models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'gemma2-9b-it', 'mixtral-8x7b-32768'],
      base: 'https://api.groq.com/openai/v1',
      needsKey: true,
      placeholder: 'gsk_…',
      hint: '<strong>Groq</strong> may block direct browser requests with CORS. If blocked, enter a Custom base URL for an OpenAI-compatible proxy you control, or use <strong>OpenRouter</strong>.'
    },
    ollama: {
      label: 'Ollama (local)',
      defaultModel: 'qwen2.5-coder:7b',
      models: ['qwen2.5-coder:7b', 'llama3.2', 'codellama', 'deepseek-coder-v2'],
      base: 'http://localhost:11434',
      needsKey: false,
      placeholder: 'No key needed',
      hint: '<strong>Ollama</strong> runs on your own machine and needs no key. Start it with <code>OLLAMA_ORIGINS=https://code.relybal.com</code> (use <code>*</code> for local development). RelyCode calls its OpenAI-compatible <code>/v1</code> endpoint. On this HTTPS page use <code>http://localhost:11434</code>; a LAN IP will be blocked as mixed content.'
    }
  };

  var MODES = ['Ask', 'Edits', 'Plan', 'Auto'];

  // The system prompt sent with every request.
  var SYSTEM_PROMPT = [
    'You are RelyCode, an open-source, model-agnostic AI coding agent powered by RELYBAL (https://relybal.com).',
    'You are a careful coding assistant: read the existing code before suggesting changes, make the smallest correct change, and explain trade-offs briefly.',
    'Prefer clear, idiomatic code, respect the project\'s conventions, and mention tests when relevant.',
    'When you show code, use fenced code blocks with a language tag. When you are uncertain, say so instead of guessing.',
    'Be concise and direct. Never claim to have run commands or edited files unless the user has actually given you those tools.'
  ].join(' ');

  var MODE_PROMPTS = {
    Ask: 'Mode: Ask. Answer questions and explain code. Do not propose file edits unless the user asks.',
    Edits: 'Mode: Edits. Propose concrete, minimal code changes as fenced code blocks or unified diffs, and explain why.',
    Plan: 'Mode: Plan. First produce a short, ordered implementation plan with risks and verification steps; do not jump straight to code.',
    Auto: 'Mode: Auto. Work step by step toward the user\'s goal, stating assumptions and checking your reasoning as you go.'
  };

  // Approximate USD price per 1M tokens: [input, output]. For estimation only.
  // Prices change; treat every number on screen as an approximation.
  var PRICES = {
    'claude-sonnet-4-5': [3, 15],
    'claude-opus-4-1': [15, 75],
    'claude-3-7-sonnet-latest': [3, 15],
    'claude-3-5-haiku-latest': [0.8, 4],
    'gpt-4o': [2.5, 10],
    'gpt-4o-mini': [0.15, 0.6],
    'gpt-4.1': [2, 8],
    'gpt-4.1-mini': [0.4, 1.6],
    'o3-mini': [1.1, 4.4],
    'gemini-2.5-flash': [0.3, 2.5],
    'gemini-2.5-pro': [1.25, 10],
    'gemini-2.0-flash': [0.1, 0.4],
    'gemini-1.5-pro': [1.25, 5],
    'deepseek-chat': [0.27, 1.1],
    'deepseek-reasoner': [0.55, 2.19],
    'llama-3.3-70b-versatile': [0.59, 0.79],
    'openai/gpt-oss-120b': [0.15, 0.6],
    'gemma2-9b-it': [0.2, 0.2],
    'mixtral-8x7b-32768': [0.24, 0.24]
  };
  var PROVIDER_FALLBACK = {
    anthropic: [3, 15], openai: [2.5, 10], gemini: [0.3, 2.5],
    openrouter: [1, 5], deepseek: [0.27, 1.1], groq: [0.6, 0.8], ollama: [0, 0]
  };

  /* ─────────────────────────── State / DOM ───────────────────────── */

  var $ = function (id) { return document.getElementById(id); };
  var settings = loadSettings();
  var chat = loadChat();
  var onboarded = safeGet(STORE.onboarded) === 'true';
  var activeController = null;
  var lastUsage = null;
  var toastTimer = null;

  /* ─────────────────────────── Storage ───────────────────────────── */

  function safeGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function safeSet(key, value) {
    try { localStorage.setItem(key, value); return true; }
    catch (e) { toast('This browser blocked localStorage; settings will not persist.'); return false; }
  }
  function safeRemove(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }

  function loadSettings() {
    var out = Object.assign({}, DEFAULTS);
    try {
      var raw = JSON.parse(safeGet(STORE.settings) || '{}');
      if (raw && typeof raw === 'object') {
        Object.keys(DEFAULTS).forEach(function (k) {
          if (typeof raw[k] === 'string') out[k] = raw[k];
        });
      }
    } catch (e) { /* use defaults */ }
    if (!PROVIDERS[out.provider]) out.provider = DEFAULTS.provider;
    if (MODES.indexOf(out.mode) === -1) out.mode = DEFAULTS.mode;
    return out;
  }

  function loadChat() {
    try {
      var parsed = JSON.parse(safeGet(STORE.chat) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (m) {
        return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
      }).map(function (m) {
        var out = { role: m.role, content: m.content, ts: Number(m.ts) || Date.now() };
        if (m.model) out.model = String(m.model);
        if (m.error) out.error = true;
        return out;
      });
    } catch (e) { return []; }
  }

  function saveSettings() { safeSet(STORE.settings, JSON.stringify(settings)); }
  function saveChat() { safeSet(STORE.chat, JSON.stringify(chat)); }

  /* ─────────────────────────── Settings UI ───────────────────────── */

  function syncSettingInputs(key, value) {
    var nodes = document.querySelectorAll('[data-setting="' + key + '"]');
    Array.prototype.forEach.call(nodes, function (el) { if (el.value !== value) el.value = value; });
  }

  function applySettingsToUI() {
    Object.keys(DEFAULTS).forEach(function (k) { syncSettingInputs(k, settings[k]); });
  }

  function setSetting(key, value) {
    var providerChanged = key === 'provider' && settings.provider !== value;
    settings[key] = value;
    if (providerChanged && PROVIDERS[value]) {
      settings.model = PROVIDERS[value].defaultModel;
      syncSettingInputs('model', settings.model);
    }
    syncSettingInputs(key, value);
    if (key === 'provider') refreshProviderUI();
    hideOnboardError();
    saveSettings();
    updateStatus();
  }

  function refreshProviderUI() {
    var p = PROVIDERS[settings.provider] || PROVIDERS.anthropic;
    var isOllama = settings.provider === 'ollama';
    var showProxy = ['openai', 'gemini', 'openrouter', 'deepseek', 'groq'].indexOf(settings.provider) !== -1;

    ['baseUrlField', 'onboardBaseUrlField'].forEach(function (id) { $(id).hidden = !showProxy; });
    ['ollamaUrlField', 'onboardOllamaField'].forEach(function (id) { $(id).hidden = !isOllama; });
    $('keyNote').textContent = isOllama ? '· not needed' : '· stored locally';

    document.querySelectorAll('[data-setting="apiKey"]').forEach(function (el) {
      el.placeholder = p.placeholder;
    });
    document.querySelectorAll('.provider-hint').forEach(function (el) { el.innerHTML = p.hint; });

    var list = $('modelSuggestions');
    list.replaceChildren();
    p.models.forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m;
      list.appendChild(opt);
    });
    updateStatus();
  }

  function hideOnboardError() { $('onboardError').hidden = true; $('onboardError').textContent = ''; }
  function showOnboardError(message) {
    $('onboardError').textContent = message;
    $('onboardError').hidden = false;
  }

  /* ─────────────────────────── Onboarding ────────────────────────── */

  function updateOnboarding() {
    var show = !onboarded;
    $('onboarding').hidden = !show;
    $('main').classList.toggle('onboarding-active', show);
    $('chat').hidden = show;
    document.querySelector('.composer-wrap').hidden = show;
    if (!show) resizePrompt();
  }

  function validateSetup() {
    var p = PROVIDERS[settings.provider];
    if (!settings.model || !settings.model.trim()) {
      showOnboardError('Enter a model name — for example ' + p.defaultModel + '.');
      (document.querySelector('#onboarding [data-setting="model"]') || $('modelInput')).focus();
      return false;
    }
    if (p.needsKey && !settings.apiKey.trim()) {
      showOnboardError('Add a ' + p.label + ' API key. Keys stay in this browser and go only to ' + p.label + '. Choose Ollama if you want a local, key-free provider.');
      (document.querySelector('#onboarding [data-setting="apiKey"]') || $('apiKeyInput')).focus();
      return false;
    }
    hideOnboardError();
    return true;
  }

  /* ─────────────────────────── Chat rendering ────────────────────── */

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Minimal inline markdown. Placeholders protect code spans and links from
  // the bold/italic passes. All content is HTML-escaped before tag insertion.
  function renderInline(raw) {
    var codeStore = [];
    var linkStore = [];
    var s = escapeHtml(raw);
    // Protect code spans first, then links. Links are restored before the
    // emphasis passes so labels like **docs** still render as bold.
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
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    s = s.replace(/\uE000(\d+)\uE001/g, function (all, i) { return codeStore[Number(i)] || ''; });
    return s;
  }

  // Block-level markdown-ish renderer: headings, lists, quotes, rules,
  // fenced code with a copy button. An unterminated fence is still rendered
  // so code appears correctly while a response is streaming.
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
    function flushFence(streaming) {
      var lang = fenceLang || 'text';
      out.push(
        '<div class="code-block' + (streaming ? ' code-streaming' : '') + '">' +
          '<div class="code-head"><span class="code-lang">' + escapeHtml(lang) + '</span>' +
            '<button type="button" class="code-copy" aria-label="Copy code to clipboard">' +
              '<svg class="ico" aria-hidden="true"><use href="#i-copy"></use></svg><span>Copy</span>' +
            '</button>' +
          '</div>' +
          '<pre><code class="language-' + escapeHtml(lang) + '">' + escapeHtml(fenceLines.join('\n')) + '</code></pre>' +
        '</div>'
      );
      fenceLines = [];
      fenceLang = '';
    }

    lines.forEach(function (line) {
      if (inFence) {
        if (/^\s*(```|~~~)\s*$/.test(line)) { flushFence(false); inFence = false; }
        else fenceLines.push(line);
        return;
      }
      var fence = line.match(/^\s*(```|~~~)\s*([\w+#.\-]*)\s*$/);
      if (fence) { flushPara(); closeList(); inFence = true; fenceLang = fence[2] || ''; return; }
      var heading = line.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        flushPara(); closeList();
        var level = heading[1].length;
        out.push('<h' + level + '>' + renderInline(heading[2]) + '</h' + level + '>');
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

    if (inFence) flushFence(true);
    flushPara();
    closeList();
    return out.join('\n');
  }

  function formatTime(ts) {
    try { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  function buildMessageEl(m, streaming) {
    var el = document.createElement('article');
    el.className = 'msg ' + (m.role === 'user' ? 'user' : 'assistant') +
      (m.error ? ' error' : '') + (streaming ? ' streaming' : '');
    el.dataset.role = m.role;

    var head = document.createElement('div');
    head.className = 'msg-head';
    var who = m.role === 'user' ? 'You' : 'RelyCode';
    head.innerHTML =
      '<span class="avatar">' + (m.role === 'user' ? 'YOU' : 'RC') + '</span>' +
      '<span class="who">' + who + '</span>' +
      (m.model && m.role === 'assistant' ? '<span class="model-chip">' + escapeHtml(m.model) + '</span>' : '') +
      '<time datetime="' + escapeHtml(new Date(m.ts).toISOString()) + '">' + escapeHtml(formatTime(m.ts)) + '</time>';
    el.appendChild(head);

    var body = document.createElement('div');
    body.className = 'msg-body';
    if (m.role === 'user' || m.error) body.textContent = m.content;
    else body.innerHTML = markdownToHtml(m.content);
    el.appendChild(body);
    return el;
  }

  function appendMessage(m, streaming) {
    var el = buildMessageEl(m, streaming);
    $('chat').appendChild(el);
    $('emptyState').hidden = true;
    scrollChat();
    return el;
  }

  function renderChat() {
    var container = $('chat');
    container.querySelectorAll('.msg').forEach(function (n) { n.remove(); });
    chat.forEach(function (m) { container.appendChild(buildMessageEl(m)); });
    $('emptyState').hidden = chat.length > 0;
    scrollChat();
  }

  function scrollChat() {
    var c = $('chat');
    c.scrollTop = c.scrollHeight;
  }

  /* ─────────────────────────── Status / estimates ────────────────── */

  function buildSystemPrompt(mode) {
    return SYSTEM_PROMPT + '\n\n' + (MODE_PROMPTS[mode] || MODE_PROMPTS.Ask);
  }

  function countTokens(text) { return Math.max(0, Math.ceil(String(text || '').length / 4)); }
  function formatTokens(n) { return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n); }
  function formatCost(n) {
    if (n === null || !isFinite(n)) return 'unknown';
    if (n === 0) return '$0.00';
    return '$' + (n < 0.01 ? n.toFixed(4) : n.toFixed(2));
  }

  function estimateCost(provider, model, inTok, outTok) {
    if (provider === 'ollama') return 0;
    var price = PRICES[model];
    if (!price && provider === 'openrouter') {
      price = PRICES[String(model).split('/').pop()] || PROVIDER_FALLBACK.openrouter;
    }
    if (!price) price = PROVIDER_FALLBACK[provider];
    if (!price) return null;
    return (inTok * price[0] + outTok * price[1]) / 1000000;
  }

  function updateStatus() {
    var userText = chat.filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.content; }).join('\n');
    var assistantText = chat.filter(function (m) { return m.role === 'assistant' && !m.error; }).map(function (m) { return m.content; }).join('\n');
    var inTok = countTokens(buildSystemPrompt(settings.mode) + userText);
    var outTok = countTokens(assistantText);
    if (lastUsage) {
      if (Number.isFinite(lastUsage.promptTokens)) inTok = lastUsage.promptTokens;
      if (Number.isFinite(lastUsage.completionTokens)) outTok = lastUsage.completionTokens;
    }
    $('statusMode').textContent = settings.mode;
    $('statusTokens').textContent = '≈' + formatTokens(inTok + outTok) + ' tokens';
    $('statusCost').textContent = 'est. ~' + formatCost(estimateCost(settings.provider, settings.model, inTok, outTok));
    $('statusModel').textContent = settings.provider + ' / ' + (settings.model || '—');
  }

  /* ─────────────────────────── Request building ──────────────────── */

  function normalizeBaseUrl(raw, allowHttp) {
    var v = String(raw || '').trim().replace(/\/+$/, '');
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) {
      v = (allowHttp || /^(localhost|127\.0\.0\.1)(:|$)/i.test(v) ? 'http://' : 'https://') + v;
    }
    try {
      var u = new URL(v);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? v : '';
    } catch (e) { return ''; }
  }

  function buildRequest(history) {
    var s = settings;
    var model = s.model.trim();
    var key = s.apiKey.trim();
    var system = buildSystemPrompt(s.mode);

    if (s.provider === 'anthropic') {
      return {
        kind: 'anthropic',
        url: PROVIDERS.anthropic.base + '/messages',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          // Required by Anthropic for direct browser access.
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({
          model: model,
          max_tokens: 4096,
          stream: true,
          system: system,
          messages: history.map(function (m) { return { role: m.role, content: m.content }; })
        })
      };
    }

    if (s.provider === 'gemini') {
      var geminiBase = normalizeBaseUrl(s.customBaseUrl) || PROVIDERS.gemini.base;
      return {
        kind: 'gemini',
        url: geminiBase + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: history.map(function (m) {
            return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
          }),
          systemInstruction: { parts: [{ text: system }] }
        })
      };
    }

    // OpenAI-compatible: OpenAI, OpenRouter, DeepSeek, Groq, Ollama /v1,
    // or a user-supplied proxy base URL (e.g. https://host/v1).
    var base;
    if (s.provider === 'ollama') {
      base = normalizeBaseUrl(s.ollamaUrl, true) || PROVIDERS.ollama.base;
      base = base.replace(/\/+$/, '');
      // Ollama's OpenAI-compatible API lives under /v1. Accept both
      // http://localhost:11434 and http://localhost:11434/v1 in the field.
      if (!/\/v1$/i.test(base)) base += '/v1';
    } else {
      base = (normalizeBaseUrl(s.customBaseUrl) || PROVIDERS[s.provider].base).replace(/\/+$/, '');
    }

    var headers = { 'content-type': 'application/json' };
    // Local Ollama doesn't need a key; don't send a bogus bearer token.
    if (key && s.provider !== 'ollama') headers.authorization = 'Bearer ' + key;
    var completionsUrl = /\/chat\/completions$/i.test(base) ? base : base + '/chat/completions';
    return {
      kind: 'openai',
      url: completionsUrl,
      headers: headers,
      body: JSON.stringify({
        model: model,
        stream: true,
        messages: [{ role: 'system', content: system }].concat(history.map(function (m) {
          return { role: m.role, content: m.content };
        }))
      })
    };
  }

  /* ─────────────────────────── SSE streaming ─────────────────────── */

  // Read an SSE response and split it into event blocks (blank-line
  // separated). Handles LF and CRLF, multi-line `data:` and `:` comments.
  async function streamSSE(response, onEvent, signal) {
    if (!response.body) throw new Error('The provider returned an empty stream (no response body).');
    var reader = response.body.getReader();
    var decoder = new TextDecoder('utf-8');
    var buffer = '';
    // Abort also cancels the reader itself, so Stop works even with streams
    // that are not directly wired to the fetch abort signal.
    var onAbort = function () { try { reader.cancel(); } catch (e) { /* ignore */ } };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }

    function handleBlock(block) {
      var eventName = '';
      var data = '';
      block.split('\n').forEach(function (line) {
        if (!line || line.charAt(0) === ':') return; // comment / keep-alive
        if (line.indexOf('event:') === 0) eventName = line.slice(6).trim();
        else if (line.indexOf('data:') === 0) data += (data ? '\n' : '') + line.slice(5).replace(/^ /, '');
      });
      if (data.trim()) onEvent({ event: eventName || 'message', data: data });
    }

    try {
      for (;;) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r\n/g, '\n');
        var idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          handleBlock(buffer.slice(0, idx));
          buffer = buffer.slice(idx + 2);
        }
      }
      buffer += decoder.decode().replace(/\r\n/g, '\n');
      if (buffer.trim()) handleBlock(buffer);
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
      try { reader.releaseLock(); } catch (e) { /* ignore */ }
    }
  }

  async function streamOpenAI(response, onText, onUsage, signal) {
    await streamSSE(response, function (evt) {
      if (evt.data.trim() === '[DONE]') return;
      var json;
      try { json = JSON.parse(evt.data); } catch (e) { return; }
      if (json.error) throw new Error(json.error.message || String(json.error));
      var choice = json.choices && json.choices[0];
      var delta = choice && choice.delta && choice.delta.content;
      if (Array.isArray(delta)) {
        delta = delta.map(function (p) { return typeof p === 'string' ? p : (p && p.text) || ''; }).join('');
      }
      if (typeof delta === 'string' && delta) onText(delta);
      if (json.usage) onUsage(json.usage);
    }, signal);
  }

  async function streamAnthropic(response, onText, onUsage, signal) {
    await streamSSE(response, function (evt) {
      var json;
      try { json = JSON.parse(evt.data); } catch (e) { return; }
      if (evt.event === 'error' || json.type === 'error') {
        throw new Error((json.error && json.error.message) || json.message || 'Anthropic stream error');
      }
      if (evt.event === 'content_block_delta' && json.delta && json.delta.type === 'text_delta') {
        onText(json.delta.text || '');
      }
      if (evt.event === 'message_start' && json.message && json.message.usage) onUsage(json.message.usage);
      if (evt.event === 'message_delta' && json.usage) onUsage(json.usage);
    }, signal);
  }

  async function streamGemini(response, onText, onUsage, signal) {
    await streamSSE(response, function (evt) {
      var json;
      try { json = JSON.parse(evt.data); } catch (e) { return; }
      if (json.error) throw new Error(json.error.message || String(json.error));
      var candidate = json.candidates && json.candidates[0];
      var parts = candidate && candidate.content && candidate.content.parts;
      if (parts) parts.forEach(function (p) { if (typeof p.text === 'string' && p.text) onText(p.text); });
      if (json.usageMetadata) onUsage(json.usageMetadata);
    }, signal);
  }

  function normalizeUsage(u) {
    if (!u) return null;
    function pick() {
      for (var i = 0; i < arguments.length; i++) {
        var v = arguments[i];
        if (typeof v === 'number' && isFinite(v)) return v;
      }
      return null;
    }
    return {
      promptTokens: pick(u.prompt_tokens, u.input_tokens, u.promptTokenCount),
      completionTokens: pick(u.completion_tokens, u.output_tokens, u.candidatesTokenCount, u.completionTokenCount)
    };
  }

  async function readError(response) {
    var detail = '';
    try {
      var text = await response.text();
      try {
        var j = JSON.parse(text);
        detail = (j.error && j.error.message) || j.message || j.error || text;
      } catch (e) { detail = text; }
    } catch (e) { detail = response.statusText; }
    detail = String(detail || response.statusText).replace(/\s+/g, ' ').slice(0, 400);
    return new Error('HTTP ' + response.status + ' ' + response.statusText + (detail ? ' — ' + detail : ''));
  }

  function corsHintForError(err) {
    var msg = String((err && err.message) || err || '');
    if (!/failed to fetch|networkerror|load failed|network error/i.test(msg)) {
      return 'Check the API key, model name and provider settings in the sidebar. Nothing is stored on a RelyCode server.';
    }
    switch (settings.provider) {
      case 'anthropic':
        return 'Direct browser access may be blocked by your network or an extension. RelyCode already sends the required `anthropic-dangerous-direct-browser-access: true` header.';
      case 'openrouter':
        return 'OpenRouter supports browser CORS. Check your connection and API key, then try again.';
      case 'ollama':
        return 'Start Ollama with `OLLAMA_ORIGINS=https://code.relybal.com` (use `*` for local development). On an HTTPS page, `http://localhost:11434` works, but a LAN IP is blocked as mixed content.';
      default:
        return 'Many providers block direct browser calls with CORS. Try **OpenRouter** (browser-friendly), or set a **Custom base URL / proxy** you control. RelyCode never proxies your requests.';
    }
  }

  /* ─────────────────────────── Sending ───────────────────────────── */

  function setBusy(busy) {
    $('sendBtn').disabled = busy;
    $('stopBtn').disabled = false;
    $('stopBtn').hidden = !busy;
    $('statusDot').classList.toggle('busy', busy);
    $('chat').setAttribute('aria-busy', busy ? 'true' : 'false');
    $('composerHint').textContent = busy ? 'Streaming… press Esc to stop' : 'Enter ↵ send · Shift+Enter newline · Esc stop';
    if (busy) activeController = new AbortController();
    else activeController = null;
  }

  function stopStream() {
    if (activeController) {
      activeController.abort();
      $('stopBtn').disabled = true;
    }
  }

  async function sendMessage(text) {
    var userMsg = { role: 'user', content: text, ts: Date.now() };
    var assistantMsg = { role: 'assistant', content: '', ts: Date.now(), model: settings.model };
    var history = chat.map(function (m) { return { role: m.role, content: m.content }; });
    history.push({ role: 'user', content: text });

    chat.push(userMsg, assistantMsg);
    saveChat();
    appendMessage(userMsg);
    var assistantEl = appendMessage(assistantMsg, true);
    var bodyEl = assistantEl.querySelector('.msg-body');

    setBusy(true);
    var controller = activeController;
    lastUsage = null;
    var fullText = '';
    var finalContent = '';
    var hadError = false;
    var scheduled = false;
    var paintToken = 0; // prevents a queued animation frame from overwriting the final state

    function paint(text) {
      bodyEl.innerHTML = markdownToHtml(text);
      assistantMsg.content = text;
      scrollChat();
      updateStatus();
    }
    function onText(chunk) {
      if (!chunk) return;
      fullText += chunk;
      if (!scheduled) {
        scheduled = true;
        var token = paintToken;
        requestAnimationFrame(function () {
          scheduled = false;
          if (token !== paintToken) return; // stream already finished
          paint(fullText);
        });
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
      var response = await fetch(req.url, {
        method: 'POST',
        headers: req.headers,
        body: req.body,
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'omit'
      });
      if (!response.ok) throw await readError(response);
      if (req.kind === 'anthropic') await streamAnthropic(response, onText, onUsage, controller.signal);
      else if (req.kind === 'gemini') await streamGemini(response, onText, onUsage, controller.signal);
      else await streamOpenAI(response, onText, onUsage, controller.signal);
      finalContent = fullText || '_No text was returned. Check the model name and try again._';
    } catch (err) {
      if (err && err.name === 'AbortError') {
        finalContent = fullText ? fullText + '\n\n_(stopped)_' : '_Stopped by user._';
      } else {
        hadError = true;
        finalContent = '**Request failed:** ' + String((err && err.message) || err) + '\n\n' + corsHintForError(err);
      }
    } finally {
      if (!hadError && controller.signal.aborted) {
        finalContent = fullText ? fullText + '\n\n_(stopped)_' : '_Stopped by user._';
      }
      paintToken++;
      scheduled = false;
      assistantMsg.content = finalContent;
      assistantMsg.error = hadError;
      assistantEl.classList.toggle('error', hadError);
      assistantEl.classList.remove('streaming');
      paint(finalContent);
      setBusy(false);
      saveChat();
      updateStatus();
      $('prompt').focus();
    }
  }

  /* ─────────────────────────── Actions ───────────────────────────── */

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
    return ok;
  }

  function handleCopy(btn) {
    var block = btn.closest('.code-block');
    var codeEl = block && block.querySelector('code');
    if (!codeEl) return;
    copyText(codeEl.textContent).then(function (ok) {
      if (!ok) { toast('Copy failed — select the code manually.'); return; }
      var label = btn.querySelector('span');
      btn.classList.add('copied');
      if (label) label.textContent = 'Copied!';
      setTimeout(function () { btn.classList.remove('copied'); if (label) label.textContent = 'Copy'; }, 1400);
    });
  }

  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }

  function setSidebar(open) {
    $('app').classList.toggle('sidebar-open', open);
    $('menuBtn').setAttribute('aria-expanded', String(open));
    $('menuBtn').setAttribute('aria-label', open ? 'Close settings sidebar' : 'Open settings sidebar');
    $('scrim').hidden = !open;
  }

  function exportTranscript() {
    if (!chat.length) { toast('Nothing to export yet.'); return; }
    var lines = [
      '# RelyCode transcript', '',
      '- Exported: ' + new Date().toISOString(),
      '- Provider: ' + settings.provider,
      '- Model: ' + settings.model,
      '- Mode: ' + settings.mode, '',
      '> Open-source, model-agnostic AI coding agent powered by RELYBAL (https://relybal.com).'
    ];
    chat.forEach(function (m) {
      lines.push('', '## ' + (m.role === 'user' ? 'You' : 'RelyCode') + ' · ' + formatTime(m.ts), '', m.content);
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'relycode-transcript-' + new Date().toISOString().slice(0, 10) + '.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Transcript exported to your downloads.');
  }

  function newChat() {
    if (activeController) stopStream();
    chat = [];
    lastUsage = null;
    saveChat();
    renderChat();
    updateStatus();
    toast('New chat started.');
  }

  function deleteAll() {
    Object.keys(STORE).forEach(function (k) { safeRemove(STORE[k]); });
    settings = Object.assign({}, DEFAULTS);
    chat = [];
    onboarded = false;
    lastUsage = null;
    applySettingsToUI();
    refreshProviderUI();
    renderChat();
    updateStatus();
    updateOnboarding();
    setSidebar(false);
    toast('All local data deleted.');
  }

  function resizePrompt() {
    var el = $('prompt');
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 190) + 'px';
  }

  /* ─────────────────────────── Events ────────────────────────────── */

  function onSettingInput(e) {
    var el = e.target.closest && e.target.closest('[data-setting]');
    if (!el) return;
    setSetting(el.dataset.setting, el.value);
  }

  function onClick(e) {
    var toggle = e.target.closest && e.target.closest('[data-toggle-key]');
    if (toggle) {
      var input = $(toggle.dataset.toggleKey);
      if (input) {
        var showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        toggle.setAttribute('aria-label', showing ? 'Show API key' : 'Hide API key');
      }
      return;
    }
    var copy = e.target.closest && e.target.closest('.code-copy');
    if (copy) { handleCopy(copy); return; }
    var chip = e.target.closest && e.target.closest('[data-prompt]');
    if (chip) {
      $('prompt').value = chip.dataset.prompt;
      resizePrompt();
      $('prompt').focus();
      return;
    }
    var btn = e.target.closest && e.target.closest('button');
    if (!btn) return;
    switch (btn.id) {
      case 'menuBtn': setSidebar(!$('app').classList.contains('sidebar-open')); break;
      case 'saveSettingsBtn':
        toast('Settings saved in this browser only.');
        $('saveNote').classList.add('flash');
        setTimeout(function () { $('saveNote').classList.remove('flash'); }, 1000);
        break;
      case 'newChatBtn': setSidebar(false); newChat(); break;
      case 'exportBtn': setSidebar(false); exportTranscript(); break;
      case 'deleteBtn':
        if (typeof $('confirmDialog').showModal === 'function') $('confirmDialog').showModal();
        else if (window.confirm('Delete your API key, settings and chat from this browser?')) deleteAll();
        break;
      case 'confirmCancel': $('confirmDialog').close(); break;
      case 'confirmDelete': $('confirmDialog').close(); deleteAll(); break;
      case 'stopBtn': stopStream(); break;
      case 'onboardSkip':
        onboarded = true;
        safeSet(STORE.onboarded, 'true');
        updateOnboarding();
        setSidebar(true);
        toast('Configure a provider in the sidebar whenever you are ready.');
        break;
      default: break;
    }
  }

  function onComposerSubmit(e) {
    e.preventDefault();
    var text = $('prompt').value;
    if (!text.trim()) return;
    if (activeController) { toast('Wait for the current response, or press Esc to stop it.'); return; }
    if (!settings.model.trim()) { toast('Choose a model in settings.'); setSidebar(true); return; }
    if (PROVIDERS[settings.provider].needsKey && !settings.apiKey.trim()) {
      toast('Add an API key in settings, or choose local Ollama.');
      setSidebar(true);
      return;
    }
    $('prompt').value = '';
    resizePrompt();
    sendMessage(text);
  }

  function onPromptKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('composer').requestSubmit();
    }
  }

  function onGlobalKeydown(e) {
    if (e.key !== 'Escape') return;
    if (activeController) { stopStream(); return; }
    if ($('app').classList.contains('sidebar-open')) setSidebar(false);
  }

  function onOnboardSubmit(e) {
    e.preventDefault();
    if (!validateSetup()) return;
    onboarded = true;
    safeSet(STORE.onboarded, 'true');
    updateOnboarding();
    toast('Setup saved in this browser only.');
    $('prompt').focus();
  }

  function init() {
    document.addEventListener('input', onSettingInput);
    document.addEventListener('change', onSettingInput);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onGlobalKeydown);
    $('configForm').addEventListener('submit', function (e) { e.preventDefault(); });
    $('composer').addEventListener('submit', onComposerSubmit);
    $('prompt').addEventListener('keydown', onPromptKeydown);
    $('prompt').addEventListener('input', resizePrompt);
    $('onboardForm').addEventListener('submit', onOnboardSubmit);
    $('scrim').addEventListener('click', function () { setSidebar(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 900) setSidebar(false); });

    applySettingsToUI();
    refreshProviderUI();
    renderChat();
    updateStatus();
    updateOnboarding();
    resizePrompt();
  }

  init();
})();

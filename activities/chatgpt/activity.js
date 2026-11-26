/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';
  const ORIGIN = 'https://chatgpt.com';
  const LOGO = 'https://chatgpt.com/cdn/assets/favicon-180x180.9e0103ce69.png';
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;

  const EXCLUDED_PREFIXES = [
    '/auth',
    '/settings',
    '/admin',
    '/billing',
    '/checkout',
    '/payment',
    '/pricing',
    '/account',
    '/invite',
    '/shopping',
    '/subscribe',
    '/usage',
  ];

  const STATIC_ROUTES = Object.freeze({
    '/gpts': { key: 'gpts', logKind: 'gpts', title: 'GPTs', details: 'Browsing GPTs' },
    '/gpts/mine': { key: 'gpts-mine', logKind: 'gpts-mine', title: 'My GPTs', details: 'Viewing My GPTs' },
    '/gpts/editor': { key: 'gpts-editor', logKind: 'gpts-editor', title: 'GPT editor', details: 'Editing a GPT' },
    '/images': { key: 'images', logKind: 'images', title: 'Images', details: 'Creating images' },
    '/scheduled': { key: 'scheduled', logKind: 'scheduled', title: 'Scheduled', details: 'Viewing Scheduled tasks' },
    '/library': { key: 'library', logKind: 'library', title: 'Library', details: 'Browsing Library' },
    '/plugins': { key: 'plugins', logKind: 'plugins', title: 'Plugins', details: 'Browsing Plugins' },
    '/skills': { key: 'skills', logKind: 'skills', title: 'Skills', details: 'Browsing Skills' },
    '/health': { key: 'health', logKind: 'health', title: 'Health', details: 'Using ChatGPT Health' },
    '/finances': { key: 'finances', logKind: 'finances', title: 'Finances', details: 'Using ChatGPT Finances' },
    '/maps': { key: 'maps', logKind: 'maps', title: 'Maps', details: 'Exploring Maps' },
  });

  const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

  function normalizePath(pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '';
    return pathname.replace(/\/+$/, '') || '/';
  }

  function parseModel(label) {
    const raw = text(label);
    if (!raw || raw.includes('[redacted') || raw.length > 48) return '';
    if (/^(?:chatgpt|select chatgpt model)$/i.test(raw)) return '';
    return raw;
  }

  function isTempChat(page, label) {
    const param = text(page?.query?.['temporary-chat']).toLowerCase();
    if (param === 'true' || param === '1') return true;
    return text(label).toLowerCase() === 'turn off temporary chat';
  }

  // The host supplies page.info().title only while the user has the
  // shareChatTitle setting on, so a title here is one the user chose to show.
  // ChatGPT uses a saved chat's title as the whole tab title, with no suffix,
  // and "ChatGPT" until a chat has one. Placeholders keep the generic wording.
  function parseChatTitle(value) {
    const raw = text(value);
    if (!raw || raw.includes('[redacted')) return '';
    if (/^(?:chatgpt|new chat|temporary chat)$/i.test(raw)) return '';
    return raw.slice(0, 128).trim();
  }

  function buildState(parts) {
    const unique = [];
    for (const part of parts) {
      if (part && !unique.includes(part)) unique.push(part);
    }
    return unique.join(' · ').slice(0, 256);
  }

  function resolveRoute(page, ui) {
    if (page?.origin !== ORIGIN) return null;
    const path = normalizePath(page.pathname);
    if (!path) return null;
    if (EXCLUDED_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) return null;

    const state = buildState([ui.model]);

    if (path === '/') {
      return ui.tempChat
        ? {
            key: 'temp-chat',
            logKind: 'temp-chat',
            title: 'Temporary chat',
            details: 'Starting a temporary chat',
            state,
          }
        : {
            key: 'home',
            logKind: 'home',
            title: 'New chat',
            details: 'Starting a new chat',
            state,
          };
    }

    const chatMatch = /^\/c\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (chatMatch) {
      // A temporary chat never shows its title, even with the setting on.
      const chatTitle = ui.tempChat ? '' : ui.chatTitle;
      return {
        key: `chat:${chatMatch[1]}:${ui.tempChat ? 'temp' : 'std'}`,
        logKind: ui.tempChat ? 'temp-chat-active' : chatTitle ? 'chat-titled' : 'chat',
        title: ui.tempChat ? 'Temporary chat' : chatTitle || 'Chatting with ChatGPT',
        details: ui.tempChat ? 'Chatting in a temporary chat' : chatTitle || 'Chatting with ChatGPT',
        state,
      };
    }

    const projectMatch = /^\/g\/(g-p-[A-Za-z0-9_-]{4,128})(?:\/(project|c\/([A-Za-z0-9_-]{4,128})))?$/.exec(path);
    if (projectMatch) {
      const projectId = projectMatch[1];
      const chatId = projectMatch[3] || '';
      return chatId
        ? {
            key: `project-chat:${projectId}:${chatId}`,
            logKind: 'project-chat',
            title: 'Project chat',
            details: 'Chatting in a Project',
            state,
          }
        : {
            key: `project:${projectId}`,
            logKind: 'project',
            title: 'Project',
            details: 'Working in a Project',
            state,
          };
    }

    const gptMatch = /^\/g\/(?!g-p-)(g-[A-Za-z0-9_-]{4,160})(?:\/c\/([A-Za-z0-9_-]{4,128}))?$/.exec(path);
    if (gptMatch) {
      const gptId = gptMatch[1];
      const chatId = gptMatch[2] || '';
      return {
        key: `gpt:${gptId}:${chatId}`,
        logKind: chatId ? 'gpt-chat' : 'gpt',
        title: 'ChatGPT GPT',
        details: chatId ? 'Chatting with a GPT' : 'Starting a GPT chat',
        state,
      };
    }

    const gptEditorMatch = /^\/gpts\/editor\/(g-[A-Za-z0-9_-]{4,160})$/.exec(path);
    if (gptEditorMatch) {
      return {
        key: `gpt-editor:${gptEditorMatch[1]}`,
        logKind: 'gpt-editor',
        title: 'GPT editor',
        details: 'Editing a GPT',
        state: '',
      };
    }

    const pluginMatch = /^\/plugins\/([A-Za-z0-9_-]{2,128})$/.exec(path);
    if (pluginMatch) {
      return {
        key: `plugin:${pluginMatch[1]}`,
        logKind: 'plugin',
        title: 'Plugins',
        details: 'Viewing a Plugin',
        state: '',
      };
    }

    const shareMatch = /^\/share\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (shareMatch) {
      return {
        key: `share:${shareMatch[1]}`,
        logKind: 'share',
        title: 'Shared chat',
        details: 'Viewing a shared chat',
        state: '',
      };
    }

    const staticRoute = Object.prototype.hasOwnProperty.call(STATIC_ROUTES, path) ? STATIC_ROUTES[path] : null;
    if (staticRoute) return { ...staticRoute, state: '' };

    return null;
  }

  let session = null;
  let missingSince = null;
  let lastOutcome = '';

  async function logOnce(level, signature, message, detail) {
    if (signature === lastOutcome) return;
    lastOutcome = signature;
    await ChudPresence.log[level](message, detail);
  }

  function isPageReady() {
    return (
      ChudPresence.page.read('appShell') !== null ||
      ChudPresence.page.read('tempChatLabel') !== null ||
      ChudPresence.page.read('sidebarNav') !== null
    );
  }

  ChudPresence.onUpdate(async () => {
    const page = ChudPresence.page.info();
    const now = Date.now();
    const ready = isPageReady();
    if (ready) missingSince = null;
    else missingSince ??= now;

    const ui = ready
      ? {
          model: parseModel(ChudPresence.page.read('modelLabel')),
          tempChat: isTempChat(page, ChudPresence.page.read('tempChatLabel')),
          chatTitle: parseChatTitle(page?.title),
        }
      : {
          model: '',
          tempChat: session?.tempChat === true || isTempChat(page, null),
          chatTitle: '',
        };

    const current = resolveRoute(page, ui);
    if (!current || (!ready && (!session || now - missingSince >= GRACE_MS))) {
      const reason = !current
        ? (page?.origin !== ORIGIN ? 'wrong-origin' : 'unsupported-route')
        : 'not-ready';
      session = null;
      await logOnce('debug', `clear:${reason}`, 'ChatGPT: waiting for a supported page', { reason });
      await ChudPresence.clear();
      return;
    }

    if (session?.key !== current.key) {
      session = { key: current.key, startedAt: now, tempChat: ui.tempChat };
    } else if (ready) {
      session.tempChat = ui.tempChat;
    }

    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: current.title },
      display: {
        name: 'ChatGPT',
        details: current.details,
        state: current.state,
        statusDisplay: 'name',
        // With no second line, the Workspace choice shows ChatGPT instead of nothing.
        ...(current.state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position: Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000)),
      },
      artwork: { large: LOGO, largeText: 'ChatGPT' },
      buttons: [{ label: 'Open ChatGPT', url: `${ORIGIN}/` }],
    });

    await logOnce('info', `report:${current.logKind}`, 'ChatGPT: reporting workspace activity', {
      route: current.logKind,
    });
  });
})();

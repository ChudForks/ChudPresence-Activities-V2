/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';
  const ORIGIN = 'https://gemini.google.com';
  const LOGO = 'https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png';
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;

  const PREMADE_GEMS = Object.freeze({
    'chess-champ': 'Chess champ',
    storybook: 'Storybook',
    brainstormer: 'Brainstormer',
    'career-guide': 'Career guide',
    'coding-partner': 'Coding partner',
    'learning-coach': 'Learning coach',
    'productivity-helper': 'Productivity helper',
    'writing-editor': 'Writing editor',
  });

  const EXCLUDED_PREFIXES = [
    '/shopping',
    '/personalization-settings',
    '/import',
    '/sharing',
    '/usage',
  ];

  const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

  function normalizePath(pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '';
    const withoutAccount = pathname.replace(/^\/u\/\d+(?=\/|$)/, '') || '/';
    return withoutAccount.length > 1 ? withoutAccount.replace(/\/+$/, '') : withoutAccount;
  }

  function parseMode(label) {
    const raw = text(label);
    if (!raw || raw.includes('[redacted')) return '';
    const match = /^Open mode picker,\s*currently\s+(.+)$/i.exec(raw);
    const mode = match ? text(match[1]) : raw;
    return mode && mode.length <= 48 ? mode : '';
  }

  function parseTool(label) {
    const raw = text(label);
    if (!raw || raw.includes('[redacted') || raw.length > 48) return '';
    return raw;
  }

  function parseComposerMode(label) {
    return text(label) === 'Task' ? 'Task' : '';
  }

  function isTempChat(label) {
    return text(label).toLowerCase() === 'turn off temporary chat';
  }

  // The host supplies page.info().title only while the user has the
  // shareChatTitle setting on, so a title here is one the user chose to show.
  // Gemini titles a saved chat "<chat title> - Google Gemini". Anything else
  // (a new or untitled chat, an error page) keeps the generic wording.
  function parseChatTitle(value) {
    const raw = text(value);
    if (!raw || raw.includes('[redacted')) return '';
    const match = /^(.+) - Google Gemini$/.exec(raw);
    const title = match ? text(match[1]) : '';
    return title.slice(0, 128).trim();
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

    const composerParts = [ui.mode, ui.tool, ui.composerMode];

    if (path === '/' || path === '/app') {
      return ui.tempChat
        ? {
            key: 'temp-chat',
            logKind: 'temp-chat',
            title: 'Temporary chat',
            details: 'Starting a temporary chat',
            state: buildState(composerParts),
          }
        : {
            key: 'home',
            logKind: 'home',
            title: 'New chat',
            details: 'Starting a new chat',
            state: buildState(composerParts),
          };
    }

    const chatMatch = /^\/app\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (chatMatch) {
      // A temporary chat never shows its title, even with the setting on.
      const chatTitle = ui.tempChat ? '' : ui.chatTitle;
      return {
        key: `chat:${chatMatch[1]}`,
        logKind: ui.tempChat ? 'temp-chat-active' : chatTitle ? 'chat-titled' : 'chat',
        title: ui.tempChat ? 'Temporary chat' : chatTitle || 'Chatting with Gemini',
        details: ui.tempChat ? 'Chatting in a temporary chat' : chatTitle || 'Chatting with Gemini',
        state: buildState(composerParts),
      };
    }

    if (path === '/gems/view') {
      return {
        key: 'gems-manager',
        logKind: 'gems-manager',
        title: 'Gem manager',
        details: 'Browsing Gems',
        state: '',
      };
    }

    const gemMatch = /^\/gem\/([A-Za-z0-9_-]{1,128})(?:\/([A-Za-z0-9_-]{4,128}))?$/.exec(path);
    if (gemMatch) {
      const slug = gemMatch[1];
      const chatId = gemMatch[2] || '';
      if (Object.prototype.hasOwnProperty.call(PREMADE_GEMS, slug)) {
        const gemName = PREMADE_GEMS[slug];
        return {
          key: `gem:${slug}:${chatId}`,
          logKind: 'gem-premade',
          title: gemName,
          details: `Chatting with ${gemName}`,
          state: buildState(['Gem', ...composerParts]),
        };
      }
      return {
        key: `gem-custom:${slug}:${chatId}`,
        logKind: 'gem-custom',
        title: 'Gemini Gem',
        details: 'Chatting with a Gem',
        state: buildState(composerParts),
      };
    }

    if (path === '/images') {
      return {
        key: 'images',
        logKind: 'images',
        title: 'Create images',
        details: 'Creating images',
        state: buildState([ui.mode]),
      };
    }

    if (path === '/videos') {
      return {
        key: 'videos',
        logKind: 'videos',
        title: 'Create videos',
        details: 'Creating videos',
        state: buildState([ui.mode]),
      };
    }

    if (path === '/library') {
      return {
        key: 'library',
        logKind: 'library',
        title: 'Library',
        details: 'Browsing Library',
        state: '',
      };
    }

    if (path === '/scheduled') {
      return {
        key: 'scheduled',
        logKind: 'scheduled',
        title: 'Scheduled',
        details: 'Viewing Scheduled actions',
        state: '',
      };
    }

    if (path === '/daily-brief') {
      return {
        key: 'daily-brief',
        logKind: 'daily-brief',
        title: 'Daily brief',
        details: 'Viewing Daily brief',
        state: '',
      };
    }

    const notebookMatch = /^\/notebooks(?:\/([A-Za-z0-9_-]{1,128}))?$/.exec(path);
    if (notebookMatch) {
      const segment = notebookMatch[1] || '';
      if (!segment || segment === 'create' || segment === 'splash') {
        return {
          key: 'notebooks-explore',
          logKind: 'notebooks-explore',
          title: 'Notebooks',
          details: 'Exploring Notebooks',
          state: '',
        };
      }
      return {
        key: `notebook:${segment}`,
        logKind: 'notebook',
        title: 'Notebook',
        details: 'Working in a Notebook',
        state: '',
      };
    }

    if (path === '/customize') {
      return {
        key: 'customize',
        logKind: 'customize',
        title: 'Customize Gemini',
        details: 'Customizing Gemini',
        state: '',
      };
    }

    if (path === '/customize/skills') {
      return {
        key: 'skills',
        logKind: 'skills',
        title: 'Skills',
        details: 'Browsing Skills',
        state: '',
      };
    }

    if (path === '/devmode') {
      return {
        key: 'devmode',
        logKind: 'devmode',
        title: 'Developer Mode',
        details: 'In Developer Mode',
        state: buildState(composerParts),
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
    const ogSiteName = text(ChudPresence.page.read('ogSiteName'));
    const ogUrl = text(ChudPresence.page.read('ogUrl'));
    return (ogSiteName === 'Gemini' || ogSiteName === 'Google Gemini') &&
      (ogUrl === ORIGIN || ogUrl.startsWith(`${ORIGIN}/`));
  }

  ChudPresence.onUpdate(async () => {
    const page = ChudPresence.page.info();
    const now = Date.now();
    const ready = isPageReady();
    if (ready) missingSince = null;
    else missingSince ??= now;

    const ui = ready
      ? {
          mode: parseMode(ChudPresence.page.read('modeLabel')),
          tool: parseTool(ChudPresence.page.read('selectedTool')),
          composerMode: parseComposerMode(ChudPresence.page.read('composerMode')),
          tempChat: isTempChat(ChudPresence.page.read('tempChatLabel')),
          chatTitle: parseChatTitle(page?.title),
        }
      : {
          mode: '',
          tool: '',
          composerMode: '',
          tempChat: session?.tempChat === true,
          chatTitle: '',
        };

    const current = resolveRoute(page, ui);
    if (!current || (!ready && (!session || now - missingSince >= GRACE_MS))) {
      const reason = !current
        ? (page?.origin !== ORIGIN ? 'wrong-origin' : 'unsupported-route')
        : 'not-ready';
      session = null;
      await logOnce('debug', `clear:${reason}`, 'Google Gemini: waiting for a supported page', { reason });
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
        name: 'Google Gemini',
        details: current.details,
        state: current.state,
        statusDisplay: 'name',
        // With no second line, the Workspace choice shows Google Gemini instead of nothing.
        ...(current.state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position: Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000)),
      },
      artwork: { large: LOGO, largeText: 'Google Gemini' },
      buttons: [{ label: 'Open Gemini', url: `${ORIGIN}/` }],
    });

    await logOnce('info', `report:${current.logKind}`, 'Google Gemini: reporting workspace activity', {
      route: current.logKind,
    });
  });
})();

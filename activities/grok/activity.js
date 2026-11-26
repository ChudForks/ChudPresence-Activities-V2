/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';
  const ORIGIN = 'https://grok.com';
  const LOGO = 'https://grok.com/icon-512x512.png';
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;

  const EXCLUDED_PREFIXES = [
    '/auth',
    '/auth-error',
    '/sign-in',
    '/sign-up',
    '/sign-out',
    '/logged-out',
    '/check-login',
    '/mfa',
    '/tos-gate',
    '/unconfirmed-email',
    '/account',
    '/account-blocked',
    '/billing',
    '/plans',
    '/subscription',
    '/supergrok',
    '/settings',
    '/workspace-settings',
    '/team-management',
    '/members',
    '/usage',
    '/finance',
    '/deleted-conversations',
    '/accept-invitation',
    '/refer',
    '/report-issue',
    '/connect-oauth',
    '/connectors-oauth',
    '/connectors-admin-consent-relay',
    '/user-feature-controls',
    '/user-feature-controls-static',
    '/organization-blocked',
    '/bot/download',
    '/imagine/download',
    '/dev',
    '/com',
    '/a',
    '/clear-cache',
    '/clear-cookies',
    '/context-limit',
    '/first-time-events',
    '/monitoring',
    '/new-location',
    '/unify',
    '/webhook',
    '/ws',
    '/http',
    '/api',
  ];

  const NEW_CHAT_PATHS = new Set(['/', '/c', '/chat']);
  const LIBRARY_TABS = new Set(['Media', 'Projects', 'Apps', 'Files']);
  const PROJECT_TABS = new Set(['Chats', 'Imagine']);

  const STATIC_ROUTES = Object.freeze({
    '/files': { key: 'files', logKind: 'files', title: 'Files', details: 'Browsing Files' },
    '/skills': { key: 'skills', logKind: 'skills', title: 'Skills', details: 'Browsing Skills' },
    '/connectors': { key: 'connectors', logKind: 'connectors', title: 'Connectors', details: 'Browsing Connectors' },
    '/skills-and-connectors': { key: 'skills-and-connectors', logKind: 'skills-and-connectors', title: 'Skills and Connectors', details: 'Browsing Skills and Connectors' },
    '/automations': { key: 'automations', logKind: 'automations', title: 'Automations', details: 'Viewing Automations' },
    '/history': { key: 'history', logKind: 'history', title: 'History', details: 'Browsing History' },
    '/build': { key: 'build', logKind: 'build', title: 'Grok Build', details: 'Exploring Grok Build' },
    '/builders': { key: 'builders', logKind: 'builders', title: 'Grok for Builders', details: 'Exploring Grok for Builders' },
    '/release-notes': { key: 'release-notes', logKind: 'release-notes', title: 'Release Notes', details: 'Reading Release Notes' },
    '/share-links': { key: 'share-links', logKind: 'share-links', title: 'Shared Conversations', details: 'Viewing Shared Conversations' },
    '/remix': { key: 'remix', logKind: 'remix', title: 'Remix', details: 'Remixing a Grok app' },
    '/bot': { key: 'bot-home', logKind: 'bot', title: 'Grok Bot', details: 'Viewing Grok Bot' },
  });

  const IMAGINE_STATIC_ROUTES = Object.freeze({
    '/imagine': { key: 'imagine', logKind: 'imagine', title: 'Grok Imagine', details: 'Exploring Grok Imagine' },
    '/imagine/canvas': { key: 'imagine-canvas-new', logKind: 'imagine-canvas', title: 'Imagine Canvas', details: 'Creating in Imagine Canvas' },
    '/imagine/canvas/new': { key: 'imagine-canvas-new', logKind: 'imagine-canvas', title: 'Imagine Canvas', details: 'Creating in Imagine Canvas' },
    '/imagine/director': { key: 'imagine-director-new', logKind: 'imagine-director', title: 'Imagine Director', details: 'Creating in Imagine Director' },
    '/imagine/director/new': { key: 'imagine-director-new', logKind: 'imagine-director', title: 'Imagine Director', details: 'Creating in Imagine Director' },
    '/imagine/director/recents': { key: 'imagine-director-recents', logKind: 'imagine-director', title: 'Imagine Director', details: 'Browsing Director recents' },
    '/imagine/agent': { key: 'imagine-agent', logKind: 'imagine-agent', title: 'Imagine Agent', details: 'Creating with Imagine Agent' },
    '/imagine/draw': { key: 'imagine-draw', logKind: 'imagine-draw', title: 'Imagine Draw', details: 'Drawing in Grok Imagine' },
    '/imagine/saved': { key: 'imagine-saved', logKind: 'imagine-saved', title: 'Imagine Saved', details: 'Browsing saved creations' },
    '/imagine/templates': { key: 'imagine-templates', logKind: 'imagine-templates', title: 'Imagine Templates', details: 'Browsing Imagine templates' },
    '/imagine/template': { key: 'imagine-templates', logKind: 'imagine-templates', title: 'Imagine Templates', details: 'Browsing Imagine templates' },
    '/imagine/my-templates': { key: 'imagine-my-templates', logKind: 'imagine-templates', title: 'Imagine Templates', details: 'Browsing my Imagine templates' },
    '/imagine/post': { key: 'imagine-post', logKind: 'imagine-post', title: 'Grok Imagine', details: 'Viewing an Imagine creation' },
  });

  const IMAGINE_PATTERN_ROUTES = [
    [/^\/imagine\/canvas\/share\/([A-Za-z0-9_-]{4,128})$/, id => ({ key: `imagine-canvas-share:${id}`, logKind: 'imagine-canvas-share', title: 'Imagine Canvas', details: 'Viewing a shared Canvas' })],
    [/^\/imagine\/canvas\/([A-Za-z0-9_-]{4,128})$/, id => ({ key: `imagine-canvas:${id}`, logKind: 'imagine-canvas', title: 'Imagine Canvas', details: 'Creating in Imagine Canvas' })],
    [/^\/imagine\/director\/share\/([A-Za-z0-9_-]{4,128})$/, id => ({ key: `imagine-director-share:${id}`, logKind: 'imagine-director-share', title: 'Imagine Director', details: 'Viewing a shared Director' })],
    [/^\/imagine\/director\/([A-Za-z0-9_-]{4,128})$/, id => ({ key: `imagine-director:${id}`, logKind: 'imagine-director', title: 'Imagine Director', details: 'Creating in Imagine Director' })],
    [/^\/imagine\/agent\/([A-Za-z0-9_-]{4,128})$/, id => ({ key: `imagine-agent:${id}`, logKind: 'imagine-agent', title: 'Imagine Agent', details: 'Creating with Imagine Agent' })],
    [/^\/imagine\/saved\/([A-Za-z0-9_-]{2,128})$/, id => ({ key: `imagine-saved:${id}`, logKind: 'imagine-saved', title: 'Imagine Saved', details: 'Browsing saved creations' })],
    [/^\/imagine\/templates?\/([A-Za-z0-9_-]{2,128})$/, id => ({ key: `imagine-template:${id}`, logKind: 'imagine-templates', title: 'Imagine Templates', details: 'Viewing an Imagine template' })],
    [/^\/imagine\/(?:post|more)\/([A-Za-z0-9_-]{4,128})$/, id => ({ key: `imagine-post:${id}`, logKind: 'imagine-post', title: 'Grok Imagine', details: 'Viewing an Imagine creation' })],
  ];

  const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

  function normalizePath(pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '';
    return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  }

  function isPrivateChat(label) {
    return text(label).toLowerCase() === 'exit private chat';
  }

  // The host supplies page.info().title only while the user has the
  // shareChatTitle setting on, so a title here is one the user chose to show.
  // Grok titles a saved chat "<chat title> - Grok" and shows "Grok" until the
  // chat has one. Anything else, and a placeholder name, keeps the generic wording.
  function parseChatTitle(value) {
    const raw = text(value);
    if (!raw || raw.includes('[redacted')) return '';
    const match = /^(.+) - Grok$/.exec(raw);
    const title = match ? text(match[1]) : '';
    if (/^(?:grok|new chat|untitled|private chat)$/i.test(title)) return '';
    return title.slice(0, 128).trim();
  }

  function parseAllowedTab(value, allowed) {
    const raw = text(value);
    return allowed.has(raw) ? raw : '';
  }

  function resolveImagineRoute(path) {
    if (Object.prototype.hasOwnProperty.call(IMAGINE_STATIC_ROUTES, path)) {
      return { ...IMAGINE_STATIC_ROUTES[path], state: '' };
    }
    for (const [pattern, build] of IMAGINE_PATTERN_ROUTES) {
      const match = pattern.exec(path);
      if (match) return { ...build(match[1]), state: '' };
    }
    return null;
  }

  function resolveRoute(page, ui) {
    if (page?.origin !== ORIGIN) return null;
    const path = normalizePath(page.pathname);
    if (!path) return null;
    if (EXCLUDED_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) {
      return null;
    }

    if (NEW_CHAT_PATHS.has(path)) {
      return ui.privateChat
        ? {
            key: 'private-new',
            logKind: 'private-new',
            title: 'Private chat',
            details: 'Starting a private chat',
            state: '',
          }
        : {
            key: 'new-chat',
            logKind: 'new-chat',
            title: 'New chat',
            details: 'Starting a new chat',
            state: '',
          };
    }

    const chatMatch = /^\/(?:c|chat)\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (chatMatch) {
      // A private chat never shows its title, even with the setting on.
      const chatTitle = ui.privateChat ? '' : ui.chatTitle;
      return {
        key: `${ui.privateChat ? 'private-chat' : 'chat'}:${chatMatch[1]}`,
        logKind: ui.privateChat ? 'private-chat' : chatTitle ? 'chat-titled' : 'chat',
        title: ui.privateChat ? 'Private chat' : chatTitle || 'Chatting with Grok',
        details: ui.privateChat ? 'Chatting in a private chat' : chatTitle || 'Chatting with Grok',
        state: '',
      };
    }

    if (path === '/library') {
      const tab = parseAllowedTab(ui.activeTab, LIBRARY_TABS);
      return {
        key: `library:${tab ? tab.toLowerCase() : 'all'}`,
        logKind: 'library',
        title: 'Library',
        details: 'Browsing Library',
        state: tab,
      };
    }

    if (path === '/project' || path === '/workspace') {
      const tab = path === '/project' ? parseAllowedTab(ui.activeTab, PROJECT_TABS) : '';
      return {
        key: `projects:${tab ? tab.toLowerCase() : 'all'}`,
        logKind: 'projects',
        title: 'Projects',
        details: 'Browsing Projects',
        state: tab,
      };
    }

    const projectMatch = /^\/project\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (projectMatch) {
      return {
        key: `project:${projectMatch[1]}`,
        logKind: 'project',
        title: 'Project',
        details: 'Working in a Project',
        state: '',
      };
    }

    const botMatch = /^\/bot\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (botMatch) {
      return {
        key: `bot:${botMatch[1]}`,
        logKind: 'bot-session',
        title: 'Grok Bot',
        details: 'Working with Grok Bot',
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

    if (path === '/imagine' || path.startsWith('/imagine/')) {
      return resolveImagineRoute(path);
    }

    if (Object.prototype.hasOwnProperty.call(STATIC_ROUTES, path)) {
      return { ...STATIC_ROUTES[path], state: '' };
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
    if (text(ChudPresence.page.read('ogSiteName')) !== 'Grok') return false;
    const skipLink = text(ChudPresence.page.read('skipLink'));
    const hasSkipLink = skipLink === ORIGIN || skipLink.startsWith(`${ORIGIN}/`);
    return (
      ChudPresence.page.read('appShell') !== null ||
      ChudPresence.page.read('sidebarShell') !== null ||
      ChudPresence.page.read('privateLabel') !== null ||
      hasSkipLink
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
          privateChat: isPrivateChat(ChudPresence.page.read('privateLabel')),
          activeTab: text(ChudPresence.page.read('activeTab')),
          chatTitle: parseChatTitle(page?.title),
        }
      : {
          privateChat: session?.privateChat === true,
          activeTab: session?.activeTab || '',
          chatTitle: '',
        };

    const current = resolveRoute(page, ui);
    if (!current || (!ready && (!session || now - missingSince >= GRACE_MS))) {
      const reason = !current
        ? (page?.origin !== ORIGIN ? 'wrong-origin' : 'unsupported-route')
        : 'not-ready';
      session = null;
      await logOnce('debug', `clear:${reason}`, 'Grok: waiting for a supported page', { reason });
      await ChudPresence.clear();
      return;
    }

    if (session?.key !== current.key) {
      session = {
        key: current.key,
        startedAt: now,
        privateChat: ui.privateChat,
        activeTab: ui.activeTab,
      };
    } else if (ready) {
      session.privateChat = ui.privateChat;
      session.activeTab = ui.activeTab;
    }

    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: current.title },
      display: {
        name: 'Grok',
        details: current.details,
        state: current.state,
        statusDisplay: 'name',
        // With no second line, the Workspace choice shows Grok instead of nothing.
        ...(current.state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position: Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000)),
      },
      artwork: { large: LOGO, largeText: 'Grok' },
      buttons: [{ label: 'Open Grok', url: `${ORIGIN}/` }],
    });

    await logOnce('info', `report:${current.logKind}`, 'Grok: reporting workspace activity', {
      route: current.logKind,
    });
  });
})();

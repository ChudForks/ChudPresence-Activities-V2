/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';
  const ORIGIN = 'https://claude.ai';
  const LOGO = 'https://claude.ai/apple-touch-icon.png';
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;

  const EXCLUDED_PREFIXES = [
    '/login',
    '/logout',
    '/sso-callback',
    '/oauth',
    '/magic-link',
    '/setup-2fa',
    '/device-code-verify',
    '/settings',
    '/admin-settings',
    '/billing',
    '/pricing',
    '/upgrade',
    '/downgrade',
    '/create',
    '/onboarding',
    '/join',
    '/invites',
    '/referral',
    '/gift',
    '/offers',
    '/team-promo',
    '/export',
    '/connect',
    '/connector',
    '/connector-consent',
    '/connected-apps',
    '/connect-github',
    '/org',
    '/org-discovery',
    '/no-organization',
    '/analytics',
    '/analytics-shared',
    '/account-advisor',
    '/age-verification',
    '/labs-verification',
    '/enterprise',
    '/restricted',
    '/unauthorized',
    '/maintenance',
    '/reported',
    '/downloads',
    '/download',
    '/desktop',
    '/desktop_landing',
    '/chrome',
    '/cli_landing',
    '/claude-code-install',
    '/claude-code',
    '/claude-science',
    '/security',
    '/directory',
    '/perks',
    '/lti',
    '/mobile',
    '/drive-auth',
    '/github-success',
    '/github-integration',
    '/setup-desktop-3p',
    '/link-check',
    '/linked-institutions',
    '/provision',
    '/email',
    '/build-info',
    '/idv-complete',
    '/logged-in',
    '/appeal-status',
    '/cloud-appeal',
    '/us-govt-system-warning',
    '/ch-tax-letter-2026',
    '/buying-specialist',
    '/all-employee',
    '/aws_marketplace',
    '/mcp',
    '/support',
    '/projects/no-permission',
    '/tasks/settings',
    '/spot/settings',
  ];

  const CODE_EXCLUDED = new Set([
    'disabled',
    'enroll',
    'family',
    'onboarding',
    'claim-credit',
    'memory',
    'mobile',
    'port',
  ]);

  const NEW_CHAT_PATHS = new Set([
    '/',
    '/new',
    '/new/start',
    '/chat',
    '/chat/new',
    '/chat/try/browser',
    '/chat/try/skill',
  ]);

  const STATIC_ROUTES = Object.freeze({
    '/projects': { key: 'projects', logKind: 'projects', title: 'Projects', details: 'Browsing Projects' },
    '/cowork/projects': { key: 'projects', logKind: 'projects', title: 'Projects', details: 'Browsing Projects' },
    '/projects/create': { key: 'projects-create', logKind: 'projects-create', title: 'New project', details: 'Creating a Project' },
    '/cowork/projects/create': { key: 'projects-create', logKind: 'projects-create', title: 'New project', details: 'Creating a Project' },
    '/cowork/agent': { key: 'cowork-agent', logKind: 'cowork-agent', title: 'Claude Cowork', details: 'Working in Cowork' },
    '/discover/cowork': { key: 'discover-cowork', logKind: 'discover-cowork', title: 'Claude Cowork', details: 'Exploring Cowork' },
    '/discover/code': { key: 'discover-code', logKind: 'discover-code', title: 'Claude Code', details: 'Exploring Claude Code' },
    '/artifacts': { key: 'artifacts', logKind: 'artifacts', title: 'Artifacts', details: 'Browsing Artifacts' },
    '/library': { key: 'artifacts', logKind: 'artifacts', title: 'Artifacts', details: 'Browsing Artifacts' },
    '/artifacts/design': { key: 'artifacts-design', logKind: 'artifacts-design', title: 'Design', details: 'Browsing Design Artifacts' },
    '/artifact': { key: 'artifact:index', logKind: 'artifact', title: 'Artifact', details: 'Viewing an Artifact' },
    '/cowork-artifact': { key: 'artifact:index', logKind: 'artifact', title: 'Artifact', details: 'Viewing an Artifact' },
    '/scheduled-task': { key: 'scheduled-task', logKind: 'scheduled-task', title: 'Scheduled tasks', details: 'Viewing Scheduled tasks' },
    '/scheduled-task/new': { key: 'scheduled-task-new', logKind: 'scheduled-task-new', title: 'Scheduled tasks', details: 'Creating a Scheduled task' },
    '/tasks': { key: 'tasks', logKind: 'tasks', title: 'Tasks', details: 'Working on Tasks' },
    '/task/examples': { key: 'tasks:examples', logKind: 'tasks', title: 'Tasks', details: 'Working on Tasks' },
    '/task/new': { key: 'tasks:new', logKind: 'tasks', title: 'Tasks', details: 'Working on Tasks' },
    '/customize': { key: 'customize', logKind: 'customize', title: 'Customize', details: 'Customizing Claude' },
    '/customize/skills': { key: 'customize-skills', logKind: 'customize-skills', title: 'Skills', details: 'Browsing Skills' },
    '/customize/connectors': { key: 'customize-connectors', logKind: 'customize-connectors', title: 'Connectors', details: 'Browsing Connectors' },
    '/customize/plugins': { key: 'plugins:index', logKind: 'plugins', title: 'Plugins', details: 'Browsing Plugins' },
    '/plugins': { key: 'plugins:index', logKind: 'plugins', title: 'Plugins', details: 'Browsing Plugins' },
    '/recents': { key: 'recents', logKind: 'recents', title: 'Recents', details: 'Browsing Recents' },
    '/chats': { key: 'recents', logKind: 'recents', title: 'Recents', details: 'Browsing Recents' },
    '/home': { key: 'recents', logKind: 'recents', title: 'Recents', details: 'Browsing Recents' },
    '/home/chats': { key: 'recents', logKind: 'recents', title: 'Recents', details: 'Browsing Recents' },
    '/explore': { key: 'explore', logKind: 'explore', title: 'Explore', details: 'Exploring Claude' },
    '/share': { key: 'share:index', logKind: 'share', title: 'Shared chat', details: 'Viewing a shared chat' },
  });

  const CODE_STATIC_ROUTES = Object.freeze({
    '/code/agents': { key: 'code-agents', logKind: 'code-agents', title: 'Claude Code', details: 'Viewing Code agents' },
    '/code/artifacts': { key: 'code-artifacts', logKind: 'code-artifacts', title: 'Artifacts', details: 'Browsing Code Artifacts' },
    '/code/scheduled': { key: 'code-scheduled', logKind: 'code-scheduled', title: 'Scheduled tasks', details: 'Viewing Scheduled tasks' },
    '/code/routines': { key: 'code-scheduled', logKind: 'code-scheduled', title: 'Scheduled tasks', details: 'Viewing Scheduled tasks' },
    '/code/scheduled/new': { key: 'code-scheduled-new', logKind: 'code-scheduled-new', title: 'Scheduled tasks', details: 'Creating a Scheduled task' },
    '/code/routines/new': { key: 'code-scheduled-new', logKind: 'code-scheduled-new', title: 'Scheduled tasks', details: 'Creating a Scheduled task' },
    '/code/sessions': { key: 'code-sessions', logKind: 'code-sessions', title: 'Claude Code', details: 'Browsing Code sessions' },
    '/code/search': { key: 'code-search', logKind: 'code-search', title: 'Claude Code', details: 'Searching in Claude Code' },
    '/code/security': { key: 'code-security', logKind: 'code-security', title: 'Claude Code', details: 'Reviewing Code security' },
    '/code/projects/browse': { key: 'code-projects', logKind: 'code-projects', title: 'Claude Code', details: 'Browsing Code projects' },
  });

  const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

  function normalizePath(pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '';
    return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  }

  function parseModel(label) {
    const raw = text(label).replace(/^Model:\s*/i, '');
    if (!raw || raw.includes('[redacted') || raw.length > 48) return '';
    if (/^(?:claude|select(?:\s+claude)?\s+model|model)$/i.test(raw)) return '';
    return raw;
  }

  function isIncognito(page, label) {
    const query = page?.query;
    if (query && Object.prototype.hasOwnProperty.call(query, 'incognito')) {
      const param = query.incognito;
      if (typeof param === 'string') {
        const normalized = text(param).toLowerCase();
        if (normalized !== 'false' && normalized !== '0') return true;
      }
    }
    return text(label).toLowerCase() === 'exit incognito';
  }

  // The host supplies page.info().title only while the user has the
  // shareChatTitle setting on, so a title here is one the user chose to show.
  // Claude titles a saved chat "<chat title> - Claude". Other pages use the
  // same form, so the caller applies this only on a chat route. Anything else,
  // and a placeholder name, keeps the generic wording.
  function parseChatTitle(value) {
    const raw = text(value);
    if (!raw || raw.includes('[redacted')) return '';
    const match = /^(.+) - Claude$/.exec(raw);
    const title = match ? text(match[1]) : '';
    if (/^(?:claude|new chat|new session|untitled|incognito chat|page not found)$/i.test(title)) return '';
    return title.slice(0, 128).trim();
  }

  function buildState(parts) {
    const unique = [];
    for (const part of parts) {
      if (part && !unique.includes(part)) unique.push(part);
    }
    return unique.join(' · ').slice(0, 256);
  }

  function resolveCodeRoute(path, codeState) {
    if (path === '/code' || path === '/code/new' || /^\/code\/new\/try\/model(?:\/[A-Za-z0-9_.-]{1,64})?$/.test(path)) {
      return { key: 'code-new', logKind: 'code-new', title: 'Claude Code', details: 'Starting a Claude Code session', state: codeState };
    }
    const subSegment = path.slice('/code/'.length).split('/')[0];
    if (CODE_EXCLUDED.has(subSegment)) return null;

    if (Object.prototype.hasOwnProperty.call(CODE_STATIC_ROUTES, path)) {
      return { ...CODE_STATIC_ROUTES[path], state: '' };
    }
    if (path === '/code/chat') {
      return { key: 'code-chat', logKind: 'code-chat', title: 'Claude Code', details: 'Working in Claude Code', state: codeState };
    }
    const hubMatch = /^\/code\/hub(?:\/([A-Za-z0-9_-]{4,128}))?$/.exec(path);
    if (hubMatch) {
      return {
        key: `code-hub:${hubMatch[1] || 'index'}`,
        logKind: 'code-hub',
        title: 'Claude Code',
        details: 'Working in Claude Code',
        state: codeState,
      };
    }
    const artifactMatch = /^\/code\/artifact\/([A-Za-z0-9_-]{4,128})(?:\/chat)?$/.exec(path);
    if (artifactMatch) {
      return { key: `code-artifact:${artifactMatch[1]}`, logKind: 'code-artifact', title: 'Artifact', details: 'Viewing an Artifact', state: '' };
    }
    const scheduledMatch = /^\/code\/(?:scheduled|routines)\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (scheduledMatch) {
      return { key: `code-scheduled:${scheduledMatch[1]}`, logKind: 'code-scheduled-item', title: 'Scheduled task', details: 'Viewing a Scheduled task', state: '' };
    }
    const projectMatch = /^\/code\/project\/(?:thread\/)?([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (projectMatch) {
      return { key: `code-project:${projectMatch[1]}`, logKind: 'code-project', title: 'Claude Code', details: 'Working in a Code project', state: codeState };
    }
    const shareMatch = /^\/code\/share\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (shareMatch) {
      return { key: `code-share:${shareMatch[1]}`, logKind: 'code-share', title: 'Shared session', details: 'Viewing a shared Code session', state: '' };
    }
    const previewMatch = /^\/code\/preview\/([A-Za-z0-9_-]{4,128})\/\d{1,5}$/.exec(path);
    if (previewMatch) {
      return { key: `code-preview:${previewMatch[1]}`, logKind: 'code-preview', title: 'Claude Code', details: 'Previewing in Claude Code', state: '' };
    }
    const sessionMatch = /^\/code\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (sessionMatch) {
      return { key: `code-session:${sessionMatch[1]}`, logKind: 'code-session', title: 'Claude Code', details: 'Coding with Claude Code', state: codeState };
    }
    return null;
  }

  function resolveRoute(page, ui) {
    if (page?.origin !== ORIGIN) return null;
    const path = normalizePath(page.pathname);
    if (!path) return null;
    if (/^\/ccr-/.test(path) || EXCLUDED_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) {
      return null;
    }

    if (path === '/design' || path.startsWith('/design/')) {
      return {
        isDesign: true,
        key: 'design',
        logKind: 'design',
        title: 'Claude Design',
        details: 'Designing in Claude Design',
        state: '',
      };
    }

    const state = buildState([ui.model]);
    const codeState = buildState([ui.codeModel]);

    if (NEW_CHAT_PATHS.has(path)) {
      return ui.incognito
        ? {
            key: 'incognito-new',
            logKind: 'incognito-new',
            title: 'Incognito chat',
            details: 'Starting an incognito chat',
            state,
          }
        : {
            key: 'new-chat',
            logKind: 'new-chat',
            title: 'New chat',
            details: 'Starting a new chat',
            state,
          };
    }

    const chatMatch = /^\/chat\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (chatMatch) {
      // An incognito chat never shows its title, even with the setting on.
      const chatTitle = ui.incognito ? '' : ui.chatTitle;
      return {
        key: `${ui.incognito ? 'incognito-chat' : 'chat'}:${chatMatch[1]}`,
        logKind: ui.incognito ? 'incognito-chat' : chatTitle ? 'chat-titled' : 'chat',
        title: ui.incognito ? 'Incognito chat' : chatTitle || 'Chatting with Claude',
        details: ui.incognito ? 'Chatting in incognito' : chatTitle || 'Chatting with Claude',
        state,
      };
    }

    if (path === '/code' || path.startsWith('/code/')) {
      return resolveCodeRoute(path, codeState);
    }

    if (Object.prototype.hasOwnProperty.call(STATIC_ROUTES, path)) {
      return { ...STATIC_ROUTES[path], state: '' };
    }

    const projectMatch = /^\/(?:cowork\/)?project\/([A-Za-z0-9_-]{4,128})(?:\/setup)?$/.exec(path);
    if (projectMatch) {
      return {
        key: `project:${projectMatch[1]}`,
        logKind: 'project',
        title: 'Project',
        details: 'Working in a Project',
        state,
      };
    }

    const coworkSessionMatch = /^\/(?:cowork\/agent\/session|cowork_sessions|local_sessions|cowork)\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (coworkSessionMatch && coworkSessionMatch[1] !== 'projects' && coworkSessionMatch[1] !== 'project' && coworkSessionMatch[1] !== 'agent') {
      return {
        key: `cowork-session:${coworkSessionMatch[1]}`,
        logKind: 'cowork-session',
        title: 'Claude Cowork',
        details: 'Working in a Cowork session',
        state: '',
      };
    }

    const artifactMatch = /^\/(?:artifact|cowork-artifact)\/([A-Za-z0-9_-]{4,128})(?:\/chat)?$/.exec(path);
    if (artifactMatch) {
      return {
        key: `artifact:${artifactMatch[1]}`,
        logKind: 'artifact',
        title: 'Artifact',
        details: 'Viewing an Artifact',
        state: '',
      };
    }

    const publicArtifactMatch = /^\/public\/artifacts\/([A-Za-z0-9_-]{4,128})(?:\/embed)?$/.exec(path);
    if (publicArtifactMatch) {
      return {
        key: `public-artifact:${publicArtifactMatch[1]}`,
        logKind: 'public-artifact',
        title: 'Shared artifact',
        details: 'Viewing a shared Artifact',
        state: '',
      };
    }

    const scheduledMatch = /^\/scheduled-task\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (scheduledMatch) {
      return {
        key: `scheduled-task:${scheduledMatch[1]}`,
        logKind: 'scheduled-task-item',
        title: 'Scheduled task',
        details: 'Viewing a Scheduled task',
        state: '',
      };
    }

    const taskMatch = /^\/task\/([A-Za-z0-9_-]{4,128})$/.exec(path);
    if (taskMatch) {
      return {
        key: `task:${taskMatch[1]}`,
        logKind: 'task',
        title: 'Tasks',
        details: 'Working on a Task',
        state: '',
      };
    }

    const pluginMatch = /^\/plugins\/([A-Za-z0-9_.-]{2,128})$/.exec(path);
    if (pluginMatch) {
      return {
        key: `plugin:${pluginMatch[1]}`,
        logKind: 'plugins',
        title: 'Plugins',
        details: 'Browsing Plugins',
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

  // Claude serves two designs. The original one names the site in
  // og:site_name and marks <body> with chat-ui-core; the newer one has
  // neither. Both keep the design-system root (html.cds-root), <main>, and a
  // labelled sidebar, which the selectors match in either design. Claude's 404
  // page has the root but no <main>, sidebar, or incognito toggle, so it is
  // never ready.
  function isMainAppReady() {
    const siteName = text(ChudPresence.page.read('ogSiteName'));
    if (siteName && siteName !== 'Claude') return false;
    return (
      ChudPresence.page.read('appShell') !== null ||
      ChudPresence.page.read('sidebarShell') !== null ||
      ChudPresence.page.read('incognitoLabel') !== null
    );
  }

  function isDesignReady() {
    const href = text(ChudPresence.page.read('designShell'));
    return href === `${ORIGIN}/design` || href.startsWith(`${ORIGIN}/design/`);
  }

  ChudPresence.onUpdate(async () => {
    const page = ChudPresence.page.info();
    const now = Date.now();
    const path = normalizePath(page?.pathname);
    const designRoute = path === '/design' || path.startsWith('/design/');
    const ready = designRoute ? isDesignReady() : isMainAppReady();
    if (ready) missingSince = null;
    else missingSince ??= now;

    const ui = ready
      ? {
          model: parseModel(ChudPresence.page.read('modelLabel')),
          codeModel: parseModel(ChudPresence.page.read('codeModelLabel')),
          incognito: isIncognito(page, ChudPresence.page.read('incognitoLabel')),
          chatTitle: parseChatTitle(page?.title),
        }
      : {
          model: '',
          codeModel: '',
          incognito: session?.incognito === true || isIncognito(page, null),
          chatTitle: '',
        };

    const current = resolveRoute(page, ui);
    if (!current || (!ready && (!session || now - missingSince >= GRACE_MS))) {
      const reason = !current
        ? (page?.origin !== ORIGIN ? 'wrong-origin' : 'unsupported-route')
        : 'not-ready';
      session = null;
      await logOnce('debug', `clear:${reason}`, 'Claude: waiting for a supported page', { reason });
      await ChudPresence.clear();
      return;
    }

    if (session?.key !== current.key) {
      session = { key: current.key, startedAt: now, incognito: ui.incognito };
    } else if (ready) {
      session.incognito = ui.incognito;
    }

    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: current.title },
      display: {
        name: 'Claude',
        details: current.details,
        state: current.state,
        statusDisplay: 'name',
        // With no second line, the Workspace choice shows Claude instead of nothing.
        ...(current.state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position: Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000)),
      },
      artwork: { large: LOGO, largeText: 'Claude' },
      buttons: [{ label: 'Open Claude', url: `${ORIGIN}/` }],
    });

    await logOnce('info', `report:${current.logKind}`, 'Claude: reporting workspace activity', {
      route: current.logKind,
    });
  });
})();

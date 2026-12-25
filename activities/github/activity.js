/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';
  const ORIGIN = 'https://github.com';
  const LOGO = 'https://avatars.githubusercontent.com/u/9919?s=460&v=4';
  const API_ROOT = 'https://api.github.com/repos/';
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;
  const SETTINGS_REFRESH_MS = 5000;
  const PUBLIC_TTL_MS = 12 * 60 * 60 * 1000;
  const HIDDEN_TTL_MS = 6 * 60 * 60 * 1000;
  const RETRY_MS = 60 * 1000;
  const RATE_LIMIT_RETRY_MS = 10 * 60 * 1000;
  const LOOKUP_TIMEOUT_MS = 8000;
  const STORAGE_KEY = 'repositories';
  const MAX_PUBLIC_ENTRIES = 96;
  const MAX_HIDDEN_ENTRIES = 128;
  const DOT = '·';

  const OWNER = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
  const REPO = /^[A-Za-z0-9._-]{1,100}$/;

  // First path segments that belong to GitHub itself. None of them can be a
  // user or organization, so they never read as a profile or repository.
  const TOP_ROUTES = Object.freeze({
    dashboard: { key: 'dashboard', details: 'Browsing the dashboard' },
    notifications: { key: 'notifications', details: 'Checking notifications' },
    pulls: { key: 'pulls', details: 'Browsing pull requests' },
    issues: { key: 'issues', details: 'Browsing issues' },
    discussions: { key: 'discussions', details: 'Browsing discussions' },
    search: { key: 'search', details: 'Searching GitHub' },
    explore: { key: 'explore', details: 'Exploring GitHub' },
    trending: { key: 'trending', details: 'Browsing trending repositories' },
    topics: { key: 'topics', details: 'Exploring topics' },
    collections: { key: 'collections', details: 'Exploring collections' },
    events: { key: 'explore', details: 'Exploring GitHub' },
    codespaces: { key: 'codespaces', details: 'Browsing Codespaces' },
    copilot: { key: 'copilot', details: 'Using GitHub Copilot' },
    stars: { key: 'stars', details: 'Browsing starred repositories' },
    watching: { key: 'watching', details: 'Browsing watched repositories' },
    repos: { key: 'repos', details: 'Browsing repositories' },
  });

  const MARKETING = new Set([
    'about', 'customer-stories', 'education', 'enterprise', 'features', 'home', 'mobile',
    'open-source', 'pricing', 'readme', 'resources', 'security', 'solutions', 'team', 'why-github',
  ]);

  // Sign-in, account, billing and installation pages clear presence. Other
  // GitHub-owned segments without a route here clear too, and never count as a
  // profile.
  const RESERVED = new Set([
    ...Object.keys(TOP_ROUTES), ...MARKETING,
    'new', 'marketplace', 'sponsors', 'orgs', 'users',
    'login', 'logout', 'session', 'sessions', 'signup', 'join', 'password_reset', 'settings',
    'account', 'organizations', 'enterprises', 'github-copilot', 'redeem', 'apps', 'auth',
    'oauth', 'contact', 'stafftools', 'site', 'gist', 'raw', 'assets', 'blog', 'careers',
    'downloads', 'git-guides', 'hovercards', 'integrations', 'models', 'nonprofit', 'partners',
    'premium-support', 'privacy', 'showcases', 'sitemap', 'spark', 'status', 'terms', 'webhooks',
    'advisories', 'achievements', 'accelerator', 'community', 'developer', 'packages', 'projects',
    'wiki', 'suggestions', 'autocomplete', 'archive', 'codesearch', 'shop', 'support', 'sso',
  ]);

  // Profile and organization tabs: the wording without a name, then with the
  // name once the page confirms whose profile it is.
  const PROFILE_TABS = Object.freeze({
    overview: ['Viewing a profile', name => `Viewing ${name}'s profile`],
    repositories: ['Browsing repositories', name => `Browsing ${name}'s repositories`],
    stars: ['Browsing starred repositories', name => `Browsing ${name}'s stars`],
    projects: ['Browsing projects', name => `Browsing ${name}'s projects`],
    packages: ['Browsing packages', name => `Browsing ${name}'s packages`],
    followers: ['Viewing followers', name => `Viewing ${name}'s followers`],
    following: ['Viewing followed accounts', name => `Viewing who ${name} follows`],
    achievements: ['Viewing achievements', name => `Viewing ${name}'s achievements`],
    sponsoring: ['Viewing sponsorships', name => `Viewing who ${name} sponsors`],
  });
  const ORG_TABS = Object.freeze({
    overview: PROFILE_TABS.overview,
    repositories: PROFILE_TABS.repositories,
    people: ['Viewing members', name => `Viewing ${name}'s members`],
    teams: ['Viewing teams', name => `Viewing ${name}'s teams`],
    projects: PROFILE_TABS.projects,
    packages: PROFILE_TABS.packages,
    discussions: ['Browsing discussions', name => `Browsing ${name}'s discussions`],
    sponsoring: PROFILE_TABS.sponsoring,
    insights: ['Viewing insights', name => `Viewing ${name}'s insights`],
  });

  // The kind of result in GitHub search. The search text is never read.
  const SEARCH_TYPES = Object.freeze({
    repositories: 'Searching repositories',
    code: 'Searching code',
    issues: 'Searching issues',
    pullrequests: 'Searching pull requests',
    discussions: 'Searching discussions',
    users: 'Searching users',
    commits: 'Searching commits',
    packages: 'Searching packages',
    topics: 'Searching topics',
    wikis: 'Searching wikis',
    marketplace: 'Searching the Marketplace',
  });

  const ITEM_LABELS = Object.freeze({ issue: 'View issue', pull: 'View pull request', discussion: 'View discussion' });
  const ITEM_PATHS = Object.freeze({ issue: 'issues', pull: 'pull', discussion: 'discussions' });

  const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

  function decode(segment) {
    try { return decodeURIComponent(segment); } catch { return ''; }
  }

  // A short public name from the path, such as a file or tag. Anything odd is dropped.
  function shortName(segment, limit = 64) {
    const value = text(decode(segment || ''));
    if (!value || value.length > limit || value.includes('[redacted') || /[\u0000-\u001f]/.test(value)) return '';
    return value;
  }

  function splitPath(pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith('/')) return null;
    return pathname.split('/').filter(Boolean);
  }

  function resolveRepoRoute(owner, name, rest) {
    const repo = { owner, name, key: `${owner}/${name}`.toLowerCase() };
    const [section = '', a = '', b = ''] = rest;
    const route = (part, logKind, details, extra = {}) => ({ repo, key: `repo:${repo.key}:${part}`, logKind, details, ...extra });
    const file = rest.length >= 3 ? shortName(rest[rest.length - 1]) : '';
    const number = /^\d{1,9}$/.test(a) ? Number(a) : 0;

    switch (section) {
      case '':
        return route('code', 'repository', 'Viewing a repository', { root: true });
      case 'tree':
        return route('code', 'tree', 'Browsing code');
      case 'blob':
        return route('code', 'file', 'Viewing a file', file ? { publicDetails: `Viewing ${file}` } : {});
      case 'blame':
        return route('code', 'blame', 'Viewing blame', file ? { publicDetails: `Viewing blame for ${file}` } : {});
      case 'find':
        return route('code', 'find', 'Finding a file');
      case 'edit':
        return route('edit', 'edit', 'Editing a file', file ? { publicDetails: `Editing ${file}` } : {});
      case 'new':
        return route('edit', 'new-file', 'Creating a file');
      case 'delete':
        return route('edit', 'delete-file', 'Deleting a file');
      case 'upload':
        return route('edit', 'upload', 'Uploading files');
      case 'commits':
        return route('commits', 'commits', 'Browsing commits');
      case 'commit': {
        const sha = /^[0-9a-f]{7,64}$/i.test(a) ? a.slice(0, 7).toLowerCase() : '';
        return route(`commit:${sha || 'other'}`, 'commit', 'Viewing a commit', sha ? { publicDetails: `Viewing commit ${sha}` } : {});
      }
      case 'branches':
        return route('branches', 'branches', 'Browsing branches');
      case 'tags':
        return route('tags', 'tags', 'Browsing tags');
      case 'releases': {
        if (a === 'tag' && b) {
          const tag = shortName(b);
          return route(`release:${tag || 'other'}`, 'release', 'Viewing a release', tag ? { publicDetails: `Viewing release ${tag}` } : {});
        }
        if (a === 'new') return route('release-new', 'release-new', 'Drafting a release');
        if (a === 'edit') return route('release-edit', 'release-edit', 'Editing a release');
        if (a === 'latest') return route('release-latest', 'release', 'Viewing the latest release');
        return route('releases', 'releases', 'Browsing releases');
      }
      case 'issues': {
        if (number) {
          return route(`issue:${number}`, 'issue', 'Viewing an issue', {
            item: { type: 'issue', number },
            publicDetails: `Viewing issue #${number}`,
          });
        }
        if (a === 'new') return route('issue-new', 'issue-new', 'Opening an issue');
        return route('issues', 'issues', 'Browsing issues');
      }
      case 'pull': {
        if (!number) return route('pulls', 'pulls', 'Browsing pull requests');
        const reviewing = b === 'files' || b === 'changes';
        const checking = b === 'checks';
        return route(`pull:${number}`, reviewing ? 'pull-files' : checking ? 'pull-checks' : 'pull', reviewing ? 'Reviewing a pull request' : checking ? 'Checking a pull request' : 'Viewing a pull request', {
          item: { type: 'pull', number },
          publicDetails: `${reviewing ? 'Reviewing' : checking ? 'Checking' : 'Viewing'} pull request #${number}`,
        });
      }
      case 'pulls':
        return route('pulls', 'pulls', 'Browsing pull requests');
      case 'compare':
        return route('compare', 'compare', 'Comparing changes');
      case 'actions': {
        if (a === 'runs' && /^\d{1,20}$/.test(b)) return route(`run:${b}`, 'workflow-run', 'Viewing a workflow run');
        if (a === 'workflows' && b) return route('workflow', 'workflow', 'Viewing a workflow');
        if (a === 'new') return route('workflow-new', 'workflow-new', 'Setting up a workflow');
        return route('actions', 'actions', 'Viewing Actions');
      }
      case 'discussions': {
        if (number) {
          return route(`discussion:${number}`, 'discussion', 'Viewing a discussion', {
            item: { type: 'discussion', number },
            publicDetails: `Viewing discussion #${number}`,
          });
        }
        if (a === 'new') return route('discussion-new', 'discussion-new', 'Starting a discussion');
        return route('discussions', 'discussions', 'Browsing discussions');
      }
      case 'wiki':
        return rest.some(part => part === '_new' || part === '_edit')
          ? route('wiki-edit', 'wiki-edit', 'Editing the wiki')
          : route('wiki', 'wiki', 'Reading the wiki');
      case 'projects':
        return route('projects', 'projects', 'Browsing projects');
      case 'security':
        return route('security', 'security', 'Reviewing security');
      case 'pulse':
      case 'graphs':
      case 'network':
      case 'insights':
      case 'community':
      case 'activity':
        return route('insights', 'insights', 'Viewing insights');
      case 'forks':
        return route('forks', 'forks', 'Browsing forks');
      case 'stargazers':
        return route('stargazers', 'stargazers', 'Viewing stargazers');
      case 'watchers':
        return route('watchers', 'watchers', 'Viewing watchers');
      case 'labels':
        return route('labels', 'labels', 'Browsing labels');
      case 'milestones':
      case 'milestone':
        return route('milestones', 'milestones', 'Browsing milestones');
      case 'packages':
      case 'pkgs':
        return route('packages', 'packages', 'Browsing packages');
      case 'deployments':
        return route('deployments', 'deployments', 'Viewing deployments');
      case 'settings':
      case 'invitations':
      case 'invitation':
        return null;
      default:
        return route('other', 'repository-other', 'Viewing a repository');
    }
  }

  function own(table, key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);
  }

  function queryValue(page, name) {
    const value = page?.query?.[name];
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  }

  function profileRoute(login, tab, org) {
    const table = org ? ORG_TABS : PROFILE_TABS;
    const key = own(table, tab) ? tab : 'overview';
    const [details, named] = table[key];
    return {
      key: `profile:${login.toLowerCase()}`,
      logKind: `${org ? 'organization' : 'profile'}-${key}`,
      details,
      profile: login,
      profileTab: key,
      org,
      named,
    };
  }

  function resolveTopRoute(first, rest, page) {
    if (first === 'search') {
      const type = queryValue(page, 'type');
      return { key: 'search', logKind: 'search', details: own(SEARCH_TYPES, type) ? SEARCH_TYPES[type] : 'Searching GitHub' };
    }
    if (first === 'topics' && rest.length === 1 && /^[a-z0-9][a-z0-9-]{0,49}$/i.test(rest[0])) {
      return { key: `topic:${rest[0].toLowerCase()}`, logKind: 'topic', details: 'Exploring topics', topic: rest[0].toLowerCase() };
    }
    if (Object.prototype.hasOwnProperty.call(TOP_ROUTES, first)) {
      const top = TOP_ROUTES[first];
      return { key: top.key, logKind: top.key, details: top.details };
    }
    if (MARKETING.has(first)) return { key: 'marketing', logKind: 'marketing', details: 'Browsing GitHub' };
    if (first === 'new') {
      if (!rest.length) return { key: 'new-repository', logKind: 'new-repository', details: 'Creating a repository' };
      if (rest[0] === 'import') return { key: 'import-repository', logKind: 'import-repository', details: 'Importing a repository' };
      return null;
    }
    if (first === 'marketplace') {
      // Listing names such as actions/checkout are ordinary pages; orders are not.
      if (rest.some(part => /^(?:order|orders|purchase|purchases)$/i.test(part))) return null;
      return { key: 'marketplace', logKind: 'marketplace', details: 'Browsing the Marketplace' };
    }
    if (first === 'sponsors') {
      return !rest.length || (rest.length === 1 && rest[0] === 'explore')
        ? { key: 'sponsors', logKind: 'sponsors', details: 'Exploring GitHub Sponsors' }
        : null;
    }
    if (first === 'users') {
      if (rest.length >= 2 && OWNER.test(rest[0]) && rest[1] === 'projects') {
        return /^\d{1,9}$/.test(rest[2] || '')
          ? { key: `project:${rest[0].toLowerCase()}:${rest[2]}`, logKind: 'project', details: 'Working in a project' }
          : { key: 'projects', logKind: 'projects', details: 'Browsing projects' };
      }
      return null;
    }
    if (first === 'orgs') {
      const org = rest[0] || '';
      if (!OWNER.test(org)) return null;
      const tab = rest[1] || '';
      // A project board can be private, so it is never named.
      if (tab === 'projects' && /^\d{1,9}$/.test(rest[2] || '')) {
        return { key: `project:${org.toLowerCase()}:${rest[2]}`, logKind: 'project', details: 'Working in a project' };
      }
      if (/^(?:settings|billing|invitation|invitations|sso|saml|policies|domains|audit-log)$/i.test(tab)) return null;
      return profileRoute(org, tab.toLowerCase(), true);
    }
    return null;
  }

  function resolveRoute(page) {
    if (page?.origin !== ORIGIN) return null;
    const parts = splitPath(page.pathname);
    if (!parts) return null;
    if (!parts.length) return { key: 'home', logKind: 'home', details: 'Browsing GitHub' };
    const first = parts[0].toLowerCase();
    if (RESERVED.has(first)) return resolveTopRoute(first, parts.slice(1), page);
    if (!OWNER.test(parts[0])) return null;
    if (parts.length === 1) return profileRoute(parts[0], queryValue(page, 'tab'), false);
    const name = parts[1];
    if (!REPO.test(name) || name === '.' || name === '..') return null;
    return resolveRepoRoute(parts[0], name, parts.slice(2));
  }

  // Repository visibility. A name is shown only once GitHub has confirmed the
  // repository is public: the Public label on its front page, or GitHub's API
  // answering an anonymous request, which never sees a private repository.
  // Public answers are remembered by name. Private ones are remembered only as
  // a hash, so storage holds no private repository names.
  const known = new Map();
  const hiddenHashes = new Map();
  const retryAt = new Map();
  const lookups = new Map();
  const avatarLookups = new Set();
  let rateLimitedUntil = 0;
  let storageState = 'unloaded';
  let storageDirty = false;

  function hashKey(key) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < key.length; index++) {
      hash ^= key.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  }

  function validFullName(value) {
    if (typeof value !== 'string') return false;
    const [owner, name, extra] = value.split('/');
    return extra === undefined && OWNER.test(owner || '') && REPO.test(name || '') && name !== '.' && name !== '..';
  }

  function remember(key, entry) {
    known.set(key, entry);
    if (entry.state === 'public') hiddenHashes.delete(hashKey(key));
    storageDirty = true;
  }

  function visibilityOf(key, now) {
    const entry = known.get(key);
    if (entry && now - entry.at < (entry.state === 'public' ? PUBLIC_TTL_MS : HIDDEN_TTL_MS)) return entry;
    const hiddenAt = hiddenHashes.get(hashKey(key));
    if (hiddenAt !== undefined && now - hiddenAt < HIDDEN_TTL_MS) return { state: 'hidden', at: hiddenAt };
    return null;
  }

  function restore(saved, now) {
    if (!saved || typeof saved !== 'object' || saved.v !== 1) return;
    const publicEntries = saved.public && typeof saved.public === 'object' ? saved.public : {};
    for (const [key, value] of Object.entries(publicEntries)) {
      if (!value || typeof value !== 'object' || !validFullName(value.n) || value.n.toLowerCase() !== key) continue;
      const at = Number(value.t);
      if (!Number.isFinite(at) || at > now || now - at >= PUBLIC_TTL_MS || known.has(key)) continue;
      const ownerId = Number.isSafeInteger(value.o) && value.o > 0 ? value.o : 0;
      known.set(key, { state: 'public', name: value.n, ownerId, at });
    }
    const hiddenEntries = saved.hidden && typeof saved.hidden === 'object' ? saved.hidden : {};
    for (const [hash, value] of Object.entries(hiddenEntries)) {
      const at = Number(value);
      if (!/^[0-9a-f]{8}$/.test(hash) || !Number.isFinite(at) || at > now || now - at >= HIDDEN_TTL_MS) continue;
      if (!hiddenHashes.has(hash)) hiddenHashes.set(hash, at);
    }
  }

  function serialize(now) {
    const publicEntries = [];
    const hidden = new Map(hiddenHashes);
    for (const [key, entry] of known) {
      if (entry.state === 'public' && now - entry.at < PUBLIC_TTL_MS) publicEntries.push([key, entry]);
      if (entry.state === 'hidden' && now - entry.at < HIDDEN_TTL_MS) hidden.set(hashKey(key), entry.at);
    }
    publicEntries.sort((left, right) => right[1].at - left[1].at);
    const hiddenEntries = [...hidden].filter(([, at]) => now - at < HIDDEN_TTL_MS).sort((left, right) => right[1] - left[1]);
    return {
      v: 1,
      public: Object.fromEntries(publicEntries.slice(0, MAX_PUBLIC_ENTRIES)
        .map(([key, entry]) => [key, { n: entry.name, o: entry.ownerId || 0, t: entry.at }])),
      hidden: Object.fromEntries(hiddenEntries.slice(0, MAX_HIDDEN_ENTRIES)),
    };
  }

  async function loadStorage(now) {
    if (storageState !== 'unloaded') return;
    storageState = 'loaded';
    if (typeof ChudPresence.storage?.get !== 'function') return;
    try { restore(await ChudPresence.storage.get(STORAGE_KEY), now); } catch { /* Start with an empty cache. */ }
  }

  async function saveStorage(now) {
    if (!storageDirty || typeof ChudPresence.storage?.set !== 'function') return;
    storageDirty = false;
    try { await ChudPresence.storage.set(STORAGE_KEY, serialize(now)); } catch { /* Try again after the next change. */ }
  }

  async function lookup(repo) {
    try {
      const response = await ChudPresence.net.fetch(`${API_ROOT}${repo.owner}/${repo.name}`, {
        headers: { Accept: 'application/vnd.github+json' },
        responseType: 'json',
        timeoutMs: LOOKUP_TIMEOUT_MS,
      });
      const status = response?.status;
      /** @type {any} */
      const data = response?.data;
      if (status === 200 && data && typeof data === 'object') {
        const isPublic = data.private === false && (data.visibility === undefined || data.visibility === 'public');
        if (!isPublic) {
          remember(repo.key, { state: 'hidden', at: Date.now() });
        } else if (validFullName(data.full_name) && data.full_name.toLowerCase() === repo.key) {
          const ownerId = Number.isSafeInteger(data.owner?.id) && data.owner.id > 0 ? data.owner.id : 0;
          remember(repo.key, { state: 'public', name: data.full_name, ownerId, at: Date.now() });
        } else {
          retryAt.set(repo.key, Date.now() + RETRY_MS);
        }
        return;
      }
      if (status === 404 || status === 451) {
        remember(repo.key, { state: 'hidden', at: Date.now() });
        return;
      }
      if (status === 403 || status === 429) {
        rateLimitedUntil = Date.now() + RATE_LIMIT_RETRY_MS;
        return;
      }
      retryAt.set(repo.key, Date.now() + RETRY_MS);
    } catch {
      // A timeout, a redirect from a renamed repository, or a missing grant.
      retryAt.set(repo.key, Date.now() + RETRY_MS);
    }
  }

  function scheduleLookup(repo, now) {
    if (lookups.has(repo.key) || now < rateLimitedUntil || now < (retryAt.get(repo.key) || 0)) return;
    if (typeof ChudPresence.net?.fetch !== 'function') return;
    retryAt.delete(repo.key);
    lookups.set(repo.key, lookup(repo).finally(() => lookups.delete(repo.key)));
  }

  // The front page's own label. It must sit beside a link to this repository,
  // so a header left over from the previous page is never trusted.
  function rootLabel(repo) {
    const link = text(ChudPresence.page.read('repoLink'));
    const label = text(ChudPresence.page.read('repoVisibility'));
    const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/.exec(link);
    if (!match || !label || `${match[1]}/${match[2]}`.toLowerCase() !== repo.key) return null;
    const name = `${match[1]}/${match[2]}`;
    if (/^Public(?: archive| template| mirror)?$/i.test(label) && validFullName(name)) return { state: 'public', name };
    if (/^(?:Private|Internal)(?: archive| template| mirror)?$/i.test(label)) return { state: 'hidden' };
    return null;
  }

  function resolveVisibility(repo, route, now) {
    const label = route.root ? rootLabel(repo) : null;
    if (label) {
      const current = known.get(repo.key);
      if (label.state === 'public') {
        if (current?.state !== 'public' || now - current.at >= PUBLIC_TTL_MS) {
          remember(repo.key, { state: 'public', name: label.name, ownerId: current?.state === 'public' ? current.ownerId : 0, at: now });
        }
        // The label has no avatar; GitHub's API adds the owner's, asked once
        // per repository so a disagreeing answer cannot repeat the request.
        if (!known.get(repo.key).ownerId && !avatarLookups.has(repo.key)) {
          avatarLookups.add(repo.key);
          scheduleLookup(repo, now);
        }
      } else if (current?.state !== 'hidden' || now - current.at >= HIDDEN_TTL_MS) {
        remember(repo.key, { state: 'hidden', at: now });
      }
    }
    const entry = visibilityOf(repo.key, now);
    if (!entry) scheduleLookup(repo, now);
    return entry || { state: 'unknown' };
  }

  // The tab title is released only while "Show issue, pull request, and
  // discussion titles" is on. It must name the same item and repository as the
  // address, so a title from the previous page is never shown.
  function itemTitle(raw, item, repoKey) {
    const value = text(raw).replace(new RegExp(` ${DOT} GitHub$`), '');
    if (!value || value.includes('[redacted')) return '';
    let match = null;
    let title = '';
    let number = '';
    let name = '';
    if (item.type === 'issue') {
      match = new RegExp(`^(.+) ${DOT} Issue #(\\d+) ${DOT} (\\S+)$`).exec(value);
      if (match) [, title, number, name] = match;
    } else if (item.type === 'pull') {
      match = new RegExp(`^(.+) by \\S+ ${DOT} Pull Request #(\\d+) ${DOT} (\\S+)$`).exec(value);
      if (match) [, title, number, name] = match;
    } else if (item.type === 'discussion') {
      match = new RegExp(`^(.+) ${DOT} (\\S+) ${DOT} Discussion #(\\d+)$`).exec(value);
      if (match) [, title, name, number] = match;
    }
    if (!match || number !== String(item.number) || name.toLowerCase() !== repoKey) return '';
    return text(title).slice(0, 100).trim();
  }

  // og:url names the account on user and organization pages, and a user's page
  // shows the username under their name. Either must match the address, so an
  // unknown GitHub page never reads as someone's profile. Both give GitHub's
  // own capitalization of the name.
  function profileName(profile) {
    const wanted = profile.toLowerCase();
    const match = /^https:\/\/github\.com\/([^/]+)\/?$/.exec(text(ChudPresence.page.read('pageUrl')));
    if (match && match[1].toLowerCase() === wanted && OWNER.test(match[1])) return match[1];
    const login = text(ChudPresence.page.read('profileLogin'));
    return login.toLowerCase() === wanted && OWNER.test(login) ? login : '';
  }

  function profileTabUrl(route, name) {
    if (route.profileTab === 'overview') return `${ORIGIN}/${name}`;
    return route.org ? `${ORIGIN}/orgs/${name}/${route.profileTab}` : `${ORIGIN}/${name}?tab=${route.profileTab}`;
  }

  const settings = { showRepository: true, readAt: -Infinity };
  async function refreshSettings(now) {
    if (now - settings.readAt < SETTINGS_REFRESH_MS) return;
    settings.readAt = now;
    try { settings.showRepository = await ChudPresence.settings.get('showRepository') !== false; } catch { /* Keep the last value. */ }
  }

  // Signed-in code pages (a repository's front page, folders, and files) use a
  // newer layout with no og: tags and no "Homepage" label; there the GitHub mark
  // in the top bar is the home link.
  function isReady() {
    if (text(ChudPresence.page.read('siteName')) === 'GitHub') return true;
    const home = text(ChudPresence.page.read('homeLink'));
    return home === `${ORIGIN}/`;
  }

  function avatarUrl(ownerId) {
    return ownerId ? `https://avatars.githubusercontent.com/u/${ownerId}?s=256&v=4` : '';
  }

  function buildPresence(route, page, now) {
    let details = route.details;
    let state = '';
    let detailsUrl = '';
    let stateUrl = '';
    let artwork = { large: LOGO, largeText: 'GitHub' };
    const buttons = [];
    let visibility = 'none';

    if (route.repo) {
      const wantsTitle = Boolean(route.item && text(page?.title));
      if (settings.showRepository || wantsTitle) {
        const entry = resolveVisibility(route.repo, route, now);
        visibility = entry.state;
        if (entry.state === 'public') {
          const fullName = entry.name;
          const repoUrl = `${ORIGIN}/${fullName}`;
          const itemUrl = route.item ? `${repoUrl}/${ITEM_PATHS[route.item.type]}/${route.item.number}` : '';
          const title = wantsTitle ? itemTitle(page.title, route.item, route.repo.key) : '';
          if (settings.showRepository) {
            if (route.publicDetails) details = route.publicDetails;
            state = fullName;
            stateUrl = repoUrl;
            if (itemUrl) {
              detailsUrl = itemUrl;
              buttons.push({ label: ITEM_LABELS[route.item.type], url: itemUrl });
            }
            buttons.push({ label: 'View repository', url: repoUrl });
            const avatar = avatarUrl(entry.ownerId);
            if (avatar) artwork = { large: avatar, largeText: fullName, small: LOGO, smallText: 'GitHub' };
          }
          if (title) details = `${route.publicDetails}: ${title}`;
        } else if (entry.state === 'hidden' && settings.showRepository) {
          state = 'Private repository';
        }
      }
    } else if (route.profile && settings.showRepository) {
      const name = profileName(route.profile);
      if (name) {
        // The name leads the first line, so the second stays empty.
        details = route.named(name);
        detailsUrl = profileTabUrl(route, name);
        if (route.profileTab === 'repositories') buttons.push({ label: 'View repositories', url: detailsUrl });
        buttons.push({ label: route.org ? 'View organization' : 'View profile', url: `${ORIGIN}/${name}` });
        visibility = 'public';
      }
    } else if (route.topic && settings.showRepository) {
      details = `Exploring the ${route.topic} topic`;
      detailsUrl = `${ORIGIN}/topics/${route.topic}`;
      buttons.push({ label: 'View topic', url: detailsUrl });
    }

    return { visibility, details, detailsUrl, state, stateUrl, artwork, buttons };
  }

  let session = null;
  let missingSince = null;
  let lastOutcome = '';

  async function logOnce(level, signature, message, detail) {
    if (signature === lastOutcome) return;
    lastOutcome = signature;
    await ChudPresence.log[level](message, detail);
  }

  ChudPresence.onUpdate(async () => {
    const page = ChudPresence.page.info();
    const now = Date.now();
    const ready = isReady();
    if (ready) missingSince = null;
    else missingSince ??= now;

    /** @type {any} */
    const current = resolveRoute(page);
    if (!current || (!ready && (!session || now - missingSince >= GRACE_MS))) {
      const reason = !current ? (page?.origin !== ORIGIN ? 'wrong-origin' : 'unsupported-route') : 'not-ready';
      session = null;
      await logOnce('debug', `clear:${reason}`, 'GitHub: waiting for a supported page', { reason });
      await ChudPresence.clear();
      return;
    }

    await refreshSettings(now);
    if (current.repo && (settings.showRepository || current.item)) await loadStorage(now);

    if (session?.key !== current.key) session = { key: current.key, startedAt: now };
    const { visibility, details, detailsUrl, state, stateUrl, artwork, buttons } = buildPresence(current, page, now);
    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: details },
      display: {
        name: 'GitHub',
        details,
        ...(detailsUrl ? { detailsUrl } : {}),
        state,
        ...(stateUrl ? { stateUrl } : {}),
        statusDisplay: 'name',
        // With no second line, the Repository choice shows GitHub instead of nothing.
        ...(state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position: Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000)),
      },
      artwork,
      ...(buttons.length ? { buttons } : {}),
    });
    await saveStorage(now);

    await logOnce('info', `report:${current.logKind}:${visibility}`, 'GitHub: reporting activity', {
      route: current.logKind,
      visibility,
    });
  });
})();

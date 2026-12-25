/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';
  const ORIGIN = 'https://x.com';
  const LOGO = 'https://pbs.twimg.com/profile_images/1955359038532653056/OSHY3ewP_400x400.jpg';
  const SITE_NAME = 'X (formerly Twitter)';
  // The name Discord shows after Playing or Watching, as the Activity's metadata names it.
  const NAME = 'X.com';
  // Discord rejects the whole presence when the logo's hover text is a single
  // character, so it is X's full site name rather than "X".
  const LOGO_TEXT = SITE_NAME;
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;
  const SETTINGS_REFRESH_MS = 5000;
  // A video that starts by itself counts as watched once it has played this
  // long with sound, so scrolling past autoplaying videos does not.
  const AUTOPLAY_SECONDS = 3;
  const MAX_POST_TEXT = 120;
  const MAX_QUERY = 100;

  const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
  const STATUS_ID = /^\d{1,25}$/;
  const NUMERIC_ID = /^\d{1,25}$/;
  const MEDIA_ID = /^[A-Za-z0-9]{5,32}$/;

  const FALLBACK = Object.freeze({ key: 'x', logKind: 'other', details: 'Browsing X' });
  const MESSAGES = Object.freeze({ key: 'messages', logKind: 'messages', details: 'Checking messages', noVideo: true });

  // Sign-in, sign-up, account and settings pages clear presence. The
  // metadata excludes them too; this is the same list for in-page navigation.
  const CLEARED = new Set(['login', 'logout', 'signup', 'settings', 'account', 'oauth', 'intent', 'share']);
  const CLEARED_INTERNAL = /^(?:flow|account_access|oauth2?|premium.*|verified.*|monetization|money|payments?)$/i;

  // First path segments that belong to X itself, so never read as an account.
  const RESERVED = new Set([
    ...CLEARED, 'home', 'explore', 'search', 'hashtag', 'notifications', 'messages', 'compose', 'i',
    'tos', 'privacy', 'about', 'rules', 'help', 'jobs', 'download', 'search-advanced', 'who_to_follow',
    'lists', 'topics', 'communities', 'places', 'premium', 'verified', 'en',
  ]);

  const EXPLORE_TABS = Object.freeze({ for_you: '', trending: 'Trending', news: 'News', sports: 'Sports', entertainment: 'Entertainment' });
  const SEARCH_TABS = Object.freeze({ live: 'Latest', user: 'People', media: 'Media', list: 'Lists' });
  const HOME_TABS = new Set(['For you', 'Following']);

  // Profile pages: the wording without a confirmed account, then with one,
  // whose name goes on the second line.
  const PROFILE_TABS = Object.freeze({
    '': ['Viewing a profile', 'Viewing a profile'],
    with_replies: ['Viewing a profile', 'Viewing replies'],
    highlights: ['Viewing a profile', 'Viewing highlights'],
    articles: ['Viewing a profile', 'Viewing articles'],
    media: ['Viewing a profile', 'Viewing media'],
    reposts: ['Viewing a profile', 'Viewing reposts'],
    superfollows: ['Viewing a profile', 'Viewing subscriber posts'],
    likes: ['Viewing liked posts', 'Viewing liked posts'],
    about: ['Viewing a profile', 'Viewing account details'],
    photo: ['Viewing a profile photo', 'Viewing a profile photo'],
    header_photo: ['Viewing a header photo', 'Viewing a header photo'],
  });
  // Follower lists show the account in the page header instead of a profile card.
  const PEOPLE_TABS = Object.freeze({
    followers: 'Viewing followers',
    verified_followers: 'Viewing followers',
    followers_you_follow: 'Viewing followers',
    following: 'Viewing followed accounts',
    affiliates: 'Viewing affiliates',
    subscriptions: 'Viewing subscriptions',
  });
  const POST_VIEWS = Object.freeze({
    '': 'Reading a post',
    photo: 'Viewing a photo',
    video: 'Watching a video',
    quotes: 'Viewing quotes',
    retweets: 'Viewing reposts',
    reposts: 'Viewing reposts',
    likes: 'Viewing likes',
    analytics: 'Viewing post analytics',
    history: 'Viewing edit history',
  });

  const read = name => ChudPresence.page.read(name);
  const text = value => (typeof value === 'string' && !value.includes('[redacted') ? value.replace(/\s+/g, ' ').trim() : '');
  const list = name => { const value = read(name); return Array.isArray(value) ? value : []; };
  const own = (table, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);
  const loose = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

  function clip(value, limit) {
    const chars = Array.from(value);
    return chars.length > limit ? `${chars.slice(0, limit - 1).join('').trimEnd()}…` : value;
  }

  function decode(segment) {
    try { return decodeURIComponent(segment); } catch { return ''; }
  }

  function queryValue(page, name) {
    const value = page?.query?.[name];
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  }

  // A display name from the page. Emoji drawn as images are not text, so a
  // name made only of them is empty and the handle is shown alone.
  function displayName(value) {
    const name = text(value);
    return name && !/[\u0000-\u001f]/.test(name) ? clip(name, 64) : '';
  }

  function formatAccount(name, handle) {
    return name && name.toLowerCase() !== handle.toLowerCase() ? `${name} (@${handle})` : `@${handle}`;
  }

  function parseStatusLink(value) {
    const match = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})\/?$/.exec(typeof value === 'string' ? value : '');
    return match ? { handle: match[1], id: match[2] } : null;
  }

  function hashtag(segment) {
    const tag = text(decode(segment || '')).replace(/^#/, '');
    return /^[\p{L}\p{N}_]{1,100}$/u.test(tag) ? tag : '';
  }

  function postRoute(handle, id, view) {
    const key = own(POST_VIEWS, view) ? view : '';
    return { key: `post:${id}`, logKind: `post-${key || 'read'}`, details: POST_VIEWS[key], post: { handle, id, view: key } };
  }

  function resolveInternal(rest) {
    const [section = '', a = '', b = ''] = rest;
    const name = section.toLowerCase();
    if (CLEARED_INTERNAL.test(name)) return null;
    switch (name) {
      case 'jf':
        if (/^onboarding/i.test(a)) return null;
        return a.toLowerCase() === 'grok' ? { key: 'grok', logKind: 'grok', details: 'Using Grok', noVideo: true } : FALLBACK;
      case 'grok':
        return { key: 'grok', logKind: 'grok', details: 'Using Grok', noVideo: true };
      case 'chat':
        return MESSAGES;
      case 'calls':
        return { key: 'calls', logKind: 'calls', details: 'Checking calls', noVideo: true };
      case 'bookmarks':
        return { key: 'bookmarks', logKind: 'bookmarks', details: 'Browsing bookmarks' };
      case 'history':
        return { key: 'history', logKind: 'history', details: 'Browsing history', historyTab: true };
      case 'lists':
        if (a === 'create') return { key: 'list-create', logKind: 'list-create', details: 'Creating a list' };
        if (NUMERIC_ID.test(a)) {
          if (b === 'members') return { key: `list:${a}`, logKind: 'list-members', details: 'Viewing list members' };
          if (b === 'followers') return { key: `list:${a}`, logKind: 'list-followers', details: 'Viewing list followers' };
          return { key: `list:${a}`, logKind: 'list', details: 'Browsing a list' };
        }
        return { key: 'lists', logKind: 'lists', details: 'Browsing lists' };
      case 'communities':
        return NUMERIC_ID.test(a)
          ? { key: `community:${a}`, logKind: 'community', details: 'Browsing a community' }
          : { key: 'communities', logKind: 'communities', details: 'Browsing communities' };
      case 'topics':
        return NUMERIC_ID.test(a)
          ? { key: `topic:${a}`, logKind: 'topic', details: 'Browsing a topic' }
          : { key: 'topics', logKind: 'topics', details: 'Browsing topics' };
      case 'spaces':
        return MEDIA_ID.test(a)
          ? { key: `space:${a}`, logKind: 'space', details: 'Listening to a Space' }
          : { key: 'spaces', logKind: 'spaces', details: 'Browsing Spaces' };
      case 'broadcasts':
        return MEDIA_ID.test(a)
          ? { key: `broadcast:${a}`, logKind: 'broadcast', details: 'Watching a live broadcast' }
          : FALLBACK;
      case 'events':
        return { key: 'event', logKind: 'event', details: 'Browsing an event' };
      case 'trends':
      case 'trending':
        return { key: 'trends', logKind: 'trends', details: 'Browsing trends' };
      case 'communitynotes':
      case 'birdwatch':
        return { key: 'community-notes', logKind: 'community-notes', details: 'Reviewing Community Notes' };
      case 'connect_people':
        return { key: 'connect', logKind: 'connect', details: 'Finding people to follow' };
      case 'article':
      case 'articles':
        return { key: 'article', logKind: 'article', details: 'Reading an article' };
      case 'status':
        return STATUS_ID.test(a) ? postRoute(null, a, (rest[2] || '').toLowerCase()) : FALLBACK;
      case 'web':
        return a === 'status' && STATUS_ID.test(b) ? postRoute(null, b, (rest[3] || '').toLowerCase()) : FALLBACK;
      default:
        return FALLBACK;
    }
  }

  function resolveAccount(handle, rest) {
    const [section = '', a = '', b = ''] = rest;
    const name = section.toLowerCase();
    if (name === 'status' || name === 'statuses') return STATUS_ID.test(a) ? postRoute(handle, a, b.toLowerCase()) : FALLBACK;
    const key = `profile:${handle.toLowerCase()}`;
    if (own(PROFILE_TABS, name)) {
      const [details, namedDetails] = PROFILE_TABS[name];
      return { key, logKind: `profile-${name || 'posts'}`, details, namedDetails, account: handle, via: 'profile' };
    }
    if (own(PEOPLE_TABS, name)) {
      return { key, logKind: `profile-${name}`, details: PEOPLE_TABS[name], namedDetails: PEOPLE_TABS[name], account: handle, via: 'header' };
    }
    // X sends /i/communities to the signed-in account's own address, so these
    // pages never name the account in the path.
    if (name === 'lists') return { key: 'lists', logKind: 'lists', details: 'Browsing lists' };
    if (name === 'communities') return { key: 'communities', logKind: 'communities', details: 'Browsing communities' };
    if (name === 'article') return { key: 'article', logKind: 'article', details: 'Reading an article' };
    return FALLBACK;
  }

  function resolveRoute(page) {
    if (page?.origin !== ORIGIN || typeof page.pathname !== 'string' || !page.pathname.startsWith('/')) return null;
    const parts = page.pathname.split('/').filter(Boolean);
    // Signed out, / is the sign-up page; signed in, X opens /home instead.
    if (!parts.length) return null;
    const first = parts[0].toLowerCase();
    const rest = parts.slice(1);
    if (CLEARED.has(first)) return null;
    switch (first) {
      case 'home':
        return { key: 'home', logKind: 'home', details: 'Browsing the timeline', homeTab: true };
      case 'explore': {
        const tab = rest[0] === 'tabs' && own(EXPLORE_TABS, rest[1]) ? EXPLORE_TABS[rest[1]] : '';
        return { key: 'explore', logKind: 'explore', details: 'Exploring X', state: tab };
      }
      case 'search':
        return { key: 'search', logKind: 'search', details: 'Searching X', search: true };
      case 'hashtag': {
        const tag = hashtag(rest[0]);
        return { key: `hashtag:${tag.toLowerCase()}`, logKind: 'hashtag', details: 'Browsing a hashtag', tag };
      }
      case 'notifications':
        return { key: 'notifications', logKind: 'notifications', details: 'Checking notifications' };
      case 'messages':
        return MESSAGES;
      case 'compose':
        return (rest[0] || '').toLowerCase() === 'articles'
          ? { key: 'compose-article', logKind: 'compose-article', details: 'Writing an article', noVideo: true }
          : { key: 'compose', logKind: 'compose', details: 'Writing a post', noVideo: true };
      case 'i':
        return resolveInternal(rest);
      default:
        break;
    }
    if (RESERVED.has(first) || !HANDLE.test(parts[0])) return FALLBACK;
    return resolveAccount(parts[0], rest);
  }

  // A profile is named only when the profile card (or, on follower lists, the
  // page header) shows the same handle as the address, and never when it
  // carries the protected-account lock. X's own capitalization is used.
  function profileAccount(route) {
    const wanted = route.account.toLowerCase();
    if (text(read('profileLocked'))) return { locked: true };
    if (route.via === 'header') {
      const handle = text(read('headerHandle')).replace(/^@/, '');
      if (handle.toLowerCase() !== wanted || !HANDLE.test(handle)) return null;
      return { handle, name: displayName(read('headerName')) };
    }
    const names = list('profileNames').map(text);
    const entry = names.find(value => value.startsWith('@') && value.slice(1).toLowerCase() === wanted);
    const handle = entry ? entry.slice(1) : '';
    if (!HANDLE.test(handle)) return null;
    return { handle, name: displayName(names.find(value => value && !value.startsWith('@'))) };
  }

  // A post is named only once its own timestamp link (which carries the
  // author's handle and the post ID) is on the page, and never when its card
  // carries the protected-account lock. Each post card has one timestamp link
  // and one author name, so the two lists pair up when their lengths agree.
  function postAccount(route) {
    const links = list('postLinks').map(parseStatusLink);
    const wanted = route.post.handle?.toLowerCase();
    const index = links.findIndex(link => link && link.id === route.post.id && (!wanted || link.handle.toLowerCase() === wanted));
    if (index < 0) return null;
    if (list('lockedPostLinks').some(value => parseStatusLink(value)?.id === route.post.id)) return { locked: true };
    const authors = list('postAuthors');
    return { handle: links[index].handle, id: route.post.id, name: authors.length === links.length ? displayName(authors[index]) : '' };
  }

  // Once confirmed, an account stays confirmed for the same page, so
  // scrolling a long thread past the post (which X then unloads) keeps it.
  let confirmed = null;
  function confirmAccount(route) {
    const result = route.post ? postAccount(route) : route.account ? profileAccount(route) : null;
    if (result) confirmed = { key: route.key, account: result };
    return result || (confirmed?.key === route.key ? confirmed.account : null);
  }

  function stripCount(title) {
    return title.replace(/^\(\d+\+?\)\s*/, '');
  }

  // The tab title is released only while "Show post text and search terms" is
  // on. A post's title is `<name> on X: "<text>" / X`, and its name must match
  // the post's author, so a title left over from another page is not used.
  function postText(page, account) {
    const title = stripCount(text(page?.title));
    const match = /^(.+?) on X: "(.*)$/.exec(title);
    if (!match) return '';
    let body = match[2];
    if (body.endsWith('" / X')) body = body.slice(0, -5);
    else if (title.length < 500) return '';
    if (account.name && loose(account.name) && loose(text(match[1])) !== loose(account.name)) return '';
    const value = text(body.replace(/https:\/\/t\.co\/[A-Za-z0-9]+/g, ''));
    return value ? `“${clip(value, MAX_POST_TEXT)}”` : '';
  }

  function searchQuery(page) {
    const match = /^(.+) - Search \/ X$/.exec(stripCount(text(page?.title)));
    return match ? clip(text(match[1]), MAX_QUERY) : '';
  }

  const settings = { showBrowsing: true, showAccounts: true, showPostText: false, readAt: -Infinity };
  // V2 has no settings event, and each read counts toward the sandbox's
  // request budget, so settings are read together at most every five seconds.
  async function refreshSettings(now) {
    if (now - settings.readAt < SETTINGS_REFRESH_MS) return;
    settings.readAt = now;
    try {
      const all = await ChudPresence.settings.getAll();
      if (all && typeof all === 'object') {
        settings.showBrowsing = all.showBrowsing !== false;
        settings.showAccounts = all.showAccounts !== false;
        settings.showPostText = all.showPostText === true;
      }
    } catch { /* Keep the last values. */ }
  }

  // Videos. Each post card with a video has one timestamp link, so when every
  // video on the page sits in its own post card, the Nth video belongs to the
  // Nth such link. A video inside a quoted post belongs to someone else and is
  // never named. In the full-screen viewer the video belongs to the post in
  // the address.
  function isWatchable(item, hidden) {
    if (!item || item.ended || item.muted || !(item.duration > 0)) return false;
    // GIFs are silent looping videos with a tweet_video_thumb poster.
    if (typeof item.poster === 'string' && item.poster.includes('/tweet_video_thumb/')) return false;
    if (!item.visible || !(item.visibleArea > 0) || !(item.readyState >= 2) || !item.scopes?.player) return false;
    return !(hidden && item.paused);
  }

  function attribute(media, index, route) {
    if (route.post?.view === 'video') {
      const account = postAccount(route);
      return { key: `video:${route.post.id}`, ...(account || {}), id: route.post.id };
    }
    const links = list('videoLinks');
    if (links.length !== media.length) return null;
    const link = parseStatusLink(links[index]);
    if (!link) return null;
    if (list('quotedVideoLinks').some(value => parseStatusLink(value)?.id === link.id)) return { key: `quote:${link.id}`, quoted: true };
    const locked = list('lockedPostLinks').some(value => parseStatusLink(value)?.id === link.id);
    if (locked) return { key: `video:${link.id}`, locked: true, id: link.id };
    const authors = list('videoAuthors');
    return { key: `video:${link.id}`, handle: link.handle, id: link.id, name: authors.length === links.length ? displayName(authors[index]) : '' };
  }

  let watching = null;
  function selectVideo(snapshot, route, hidden) {
    const media = Array.isArray(snapshot?.media) ? snapshot.media : [];
    if (route.noVideo) { watching = null; return null; }
    const candidates = media.map((item, index) => ({ item, index })).filter(({ item }) => isWatchable(item, hidden))
      .map(candidate => ({ ...candidate, who: attribute(media, candidate.index, route) }));
    // The video being watched stays while it is on screen, even when paused.
    const kept = watching && candidates.find(candidate => candidate.who?.key === watching);
    if (kept) return kept;
    const viewer = route.post?.view === 'video';
    const playing = candidates.filter(({ item }) => !item.paused && (viewer || item.currentTime >= AUTOPLAY_SECONDS))
      .sort((left, right) => right.item.visibleArea - left.item.visibleArea);
    if (!playing.length || (playing.length > 1 && playing[0].item.visibleArea === playing[1].item.visibleArea)) {
      watching = null;
      return null;
    }
    watching = playing[0].who?.key || null;
    return playing[0];
  }

  let session = null;
  let missingSince = null;
  let lastOutcome = '';

  async function logOnce(level, signature, message, detail) {
    if (signature === lastOutcome) return;
    lastOutcome = signature;
    await ChudPresence.log[level](message, detail);
  }

  async function clear(reason) {
    session = null;
    watching = null;
    await logOnce('debug', `clear:${reason}`, 'X: waiting for a supported page', { reason });
    await ChudPresence.clear();
  }

  function isReady() {
    if (text(read('siteName')) === SITE_NAME) return true;
    const home = text(read('homeLink'));
    return home === `${ORIGIN}/home` || home === `${ORIGIN}/`;
  }

  async function reportVideo(chosen, route, page) {
    session = null;
    const { item, who } = chosen;
    const named = who && !who.locked && !who.quoted && who.handle && settings.showAccounts ? who : null;
    let details = 'Watching a video';
    // With no account to name, the second line says where the video plays
    // instead of repeating the name.
    let state = 'On X';
    let detailsUrl = '';
    let stateUrl = '';
    const buttons = [];
    if (named) {
      const profileUrl = `${ORIGIN}/${named.handle}`;
      const postUrl = `${ORIGIN}/${named.handle}/status/${named.id}`;
      state = formatAccount(named.name, named.handle);
      stateUrl = profileUrl;
      detailsUrl = postUrl;
      buttons.push({ label: 'Watch on X', url: postUrl }, { label: 'View profile', url: profileUrl });
    }
    // The tab title describes the post in the address, so only its own video gets the text.
    if (settings.showPostText && who && who.handle && !who.locked && !who.quoted && route.post?.id === who.id) {
      details = postText(page, who) || details;
    }
    await ChudPresence.report({
      kind: 'video',
      media: { title: details, ...(named ? { creator: `@${named.handle}` } : {}) },
      display: {
        details,
        state,
        ...(detailsUrl ? { detailsUrl } : {}),
        ...(stateUrl ? { stateUrl } : {}),
        // With no account on the second line, the Account choice shows X.
        ...(named ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: item.paused ? 'paused' : 'playing',
        position: Math.min(item.currentTime, item.duration),
        duration: item.duration,
        rate: item.playbackRate > 0 ? item.playbackRate : 1,
      },
      artwork: { large: LOGO, largeText: LOGO_TEXT },
      ...(buttons.length ? { buttons } : {}),
    });
    await logOnce('info', `video:${route.logKind}:${named ? 'named' : 'unnamed'}`, 'X: reporting a video', {
      route: route.logKind,
      naming: named ? 'public' : who?.locked ? 'protected' : who?.quoted ? 'quoted' : 'none',
    });
  }

  function browsingView(route, page) {
    let details = route.details;
    let state = route.state || '';
    let detailsUrl = '';
    let stateUrl = '';
    const buttons = [];
    let naming = 'none';
    if (route.homeTab) {
      const tab = text(read('selectedTab'));
      if (HOME_TABS.has(tab)) state = tab;
    } else if (route.historyTab) {
      if (text(read('selectedTab')) === 'Bookmarks') details = 'Browsing bookmarks';
    } else if (route.search) {
      const tab = queryValue(page, 'f');
      state = own(SEARCH_TABS, tab) ? SEARCH_TABS[tab] : '';
      const query = settings.showPostText ? searchQuery(page) : '';
      if (query) details = `Searching for: ${query}`;
    } else if (route.tag !== undefined) {
      if (route.tag && settings.showPostText) {
        details = `Browsing #${route.tag}`;
        detailsUrl = `${ORIGIN}/hashtag/${encodeURIComponent(route.tag)}`;
        buttons.push({ label: 'View hashtag', url: detailsUrl });
      }
    } else if (route.account || route.post) {
      const account = confirmAccount(route);
      naming = !account ? 'unconfirmed' : account.locked ? 'protected' : 'public';
      if (naming === 'public' && settings.showAccounts) {
        const profileUrl = `${ORIGIN}/${account.handle}`;
        state = formatAccount(account.name, account.handle);
        stateUrl = profileUrl;
        if (route.post) {
          detailsUrl = `${ORIGIN}/${account.handle}/status/${route.post.id}`;
          buttons.push({ label: 'View post', url: detailsUrl });
        } else {
          details = route.namedDetails;
        }
        buttons.push({ label: 'View profile', url: profileUrl });
      }
      if (naming === 'public' && route.post?.view === '' && settings.showPostText) {
        details = postText(page, account) || details;
      }
    }
    return { details, state, detailsUrl, stateUrl, buttons, naming };
  }

  async function reportBrowsing(route, page, now) {
    if (!settings.showBrowsing) { await clear('browsing-off'); return; }
    const { details, state, detailsUrl, stateUrl, buttons, naming } = browsingView(route, page);
    if (session?.key !== route.key) session = { key: route.key, startedAt: now };
    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: details },
      display: {
        name: NAME,
        details,
        ...(detailsUrl ? { detailsUrl } : {}),
        state,
        ...(stateUrl ? { stateUrl } : {}),
        statusDisplay: 'name',
        ...(state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position: Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000)),
      },
      artwork: { large: LOGO, largeText: LOGO_TEXT },
      ...(buttons.length ? { buttons } : {}),
    });
    await logOnce('info', `browsing:${route.logKind}:${naming}`, 'X: reporting activity', { route: route.logKind, naming });
  }

  ChudPresence.onUpdate(async snapshot => {
    const page = ChudPresence.page.info();
    const now = Date.now();
    const route = resolveRoute(page);
    if (!route) {
      missingSince = null;
      await clear(page?.origin !== ORIGIN ? 'wrong-origin' : 'unsupported-route');
      return;
    }
    const ready = isReady();
    if (ready) missingSince = null;
    else missingSince ??= now;
    if (!ready && (!session || now - missingSince >= GRACE_MS)) {
      await clear('not-ready');
      return;
    }

    await refreshSettings(now);
    const video = selectVideo(snapshot, route, page.visibilityState === 'hidden');
    if (video) {
      await reportVideo(video, route, page);
      return;
    }
    await reportBrowsing(route, page, now);
  });
})();

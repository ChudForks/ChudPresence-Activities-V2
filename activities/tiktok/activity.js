/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  'use strict';

  const SERVICE_ORIGIN = 'https://www.tiktok.com';
  const ALLOWED_ORIGINS = new Set(['https://www.tiktok.com', 'https://tiktok.com']);
  const LOGO = 'https://sf-static.tiktokcdn.com/obj/eden-sg/uhtyvueh7nulogpoguhm/tiktok-icon2.png';
  const GRACE_MS = 4000;
  const MAX_POSITION_SECONDS = 31_536_000;

  const EXCLUDED_PREFIXES = [
    '/login',
    '/signup',
    '/logout',
    '/auth',
    '/oauth',
    '/passport',
    '/account',
    '/accounts',
    '/setting',
    '/settings',
    '/coin',
    '/wallet',
    '/checkout',
    '/payment',
    '/billing',
    '/verify',
    '/2sv',
    '/404',
    '/download',
    '/feedback',
    '/report',
  ];

  const FEED_NAMES = Object.freeze({
    '/': 'For You',
    '/following': 'Following',
    '/friends': 'Friends',
  });

  const SEARCH_TABS = Object.freeze({
    top: '',
    user: 'Users',
    video: 'Videos',
    live: 'LIVE',
    photo: 'Photos',
  });

  const read = name => ChudPresence.page.read(name);

  function publicText(value) {
    if (typeof value !== 'string' || value.includes('[redacted')) return '';
    return value.replace(/\s+/g, ' ').trim();
  }

  function text(value) {
    return publicText(value).slice(0, 256);
  }

  function normalizePath(pathname) {
    if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '';
    return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  }

  function isExcludedPath(path) {
    return EXCLUDED_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`));
  }

  function isTikTokUrl(value) {
    if (typeof value !== 'string') return false;
    for (const origin of ALLOWED_ORIGINS) {
      if (value.startsWith(`${origin}/`)) return true;
    }
    return false;
  }

  function publicPath(value) {
    if (typeof value !== 'string') return null;
    for (const origin of ALLOWED_ORIGINS) {
      if (value.startsWith(`${origin}/`)) {
        const path = value.slice(origin.length);
        return /[?\u0023%\\]/.test(path) ? null : path;
      }
    }
    return null;
  }

  function parseHandle(value) {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!/^[A-Za-z0-9_.]{1,32}$/.test(raw) || /^\.+$/.test(raw)) return '';
    return raw;
  }

  function handleFromPath(path) {
    const match = /^\/@([A-Za-z0-9_.]{1,32})\/?$/.exec(path || '');
    return match ? parseHandle(match[1]) : '';
  }

  function formatCreator(displayName, handle) {
    const cleanName = text(displayName);
    if (cleanName && cleanName.toLowerCase() !== handle.toLowerCase()) {
      return text(`${cleanName} (@${handle})`);
    }
    return `@${handle}`;
  }

  function parseMusicLabel(raw) {
    const cleaned = text(raw).replace(/^Watch more videos with music\s+/i, '').trim();
    return cleaned;
  }

  function decodeSegment(segment) {
    if (typeof segment !== 'string' || !segment) return '';
    try {
      const decoded = decodeURIComponent(segment).replace(/\s+/g, ' ').trim();
      if (!decoded || /[\u0000-\u001f\u007f?#\\]/.test(decoded)) return '';
      return decoded;
    } catch {
      return '';
    }
  }

  function formatLiveSegment(segment) {
    const decoded = decodeSegment(segment);
    if (!decoded) return '';
    const spaced = decoded.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    if (!spaced) return '';
    if (/^[a-z0-9 ]+$/.test(spaced)) {
      return spaced.replace(/\b[a-z]/g, ch => ch.toUpperCase());
    }
    return spaced;
  }

  function parseLiveDirectoryState(subpath) {
    if (!subpath) return '';
    const parts = subpath.split('/').filter(Boolean);
    if (!parts.length) return '';
    if (parts.length === 1 && parts[0].toLowerCase() === 'following') return 'Following';
    if (parts[0].toLowerCase() === 'category') {
      if (parts.length === 1) return 'Categories';
      const formatted = parts.slice(1, 3).map(formatLiveSegment).filter(Boolean);
      return text(formatted.join(' · '));
    }
    const formatted = parts.slice(0, 2).map(formatLiveSegment).filter(Boolean);
    return text(formatted.join(' · '));
  }

  function parseMusicSubtitle(raw) {
    const cleaned = publicText(raw);
    if (!cleaned) return '';
    if (/^[\d.,]+[KMB]?\s+videos?$/i.test(cleaned)) return '';
    const stripped = cleaned.replace(/\s*[∙·•]\s*[\d.,]+[KMB]?\s+videos?$/i, '').trim();
    return text(stripped);
  }

  function fallbackMusicTitleFromSlug(slug) {
    const cleaned = slug.replace(/-\d{6,32}$/, '').replace(/[-_]+/g, ' ').trim();
    return text(cleaned);
  }

  function hasValidGeometry(media) {
    return Boolean(media?.rect && media.rect.width >= 90 && media.rect.height >= 90);
  }

  function isZeroBox(media) {
    return Boolean(media?.rect && media.rect.width === 0 && media.rect.height === 0);
  }

  function isMediaReady(media) {
    return Boolean(media && !media.ended && (media.readyState === undefined || media.readyState >= 2));
  }

  function classifyBox(media) {
    const { y, height } = media.rect;
    if (y + height <= height * 0.15 || y < -height * 0.45) return 'above';
    if (y > height * 0.55) return 'below';
    return 'viewport';
  }

  function readFeedCards() {
    const cards = [];
    for (let index = 0; index < 3; index++) {
      const creatorHref = read(`card${index}CreatorHref`);
      const creatorText = text(read(`card${index}CreatorText`));
      const rawCaption = read(`card${index}Caption`);
      if (typeof rawCaption === 'string' && (rawCaption.length > 2048 || rawCaption.includes('[redacted'))) {
        return { cards: [], rejected: true };
      }
      const caption = text(rawCaption);
      const playLabel = text(read(`card${index}PlayLabel`));
      const music = parseMusicLabel(read(`card${index}Music`));
      const hasAny = Boolean(creatorHref || creatorText || caption || playLabel || music);
      if (!hasAny) break;
      cards.push({ creatorHref, creatorText, caption, playLabel, music });
    }
    return { cards, rejected: false };
  }

  function pairCardsAndMedia(cards, media) {
    if (!cards.length || !media.length) return null;
    if (cards.length === media.length) {
      return cards.map((card, index) => ({ card, media: media[index], index }));
    }
    const playingCards = cards.filter(card => card.playLabel === 'Pause');
    const playingMedia = media.filter(item => !item.paused && isMediaReady(item) && (hasValidGeometry(item) || isZeroBox(item)));
    if (playingCards.length === 1 && playingMedia.length === 1) {
      return [{ card: playingCards[0], media: playingMedia[0], index: 0 }];
    }
    return null;
  }

  function pickActivePair(pairs) {
    const ready = pairs.filter(pair => isMediaReady(pair.media));
    if (!ready.length) return null;

    const activePlaying = ready.filter(pair => {
      if (pair.media.paused) return false;
      if (hasValidGeometry(pair.media)) return classifyBox(pair.media) === 'viewport';
      return isZeroBox(pair.media);
    });
    if (activePlaying.length === 1) return activePlaying[0];
    if (activePlaying.length > 1) {
      const boxed = activePlaying.filter(pair => hasValidGeometry(pair.media));
      if (boxed.length === 1) return boxed[0];
      if (boxed.length > 1) {
        boxed.sort((a, b) => Math.abs(a.media.rect.y) - Math.abs(b.media.rect.y));
        if (Math.abs(boxed[0].media.rect.y) === Math.abs(boxed[1].media.rect.y)) return null;
        return boxed[0];
      }
      return null;
    }

    const viewportPaused = ready.filter(pair => hasValidGeometry(pair.media) && classifyBox(pair.media) === 'viewport');
    if (viewportPaused.length === 1) return viewportPaused[0];
    if (viewportPaused.length > 1) {
      viewportPaused.sort((a, b) => Math.abs(a.media.rect.y) - Math.abs(b.media.rect.y));
      if (Math.abs(viewportPaused[0].media.rect.y) === Math.abs(viewportPaused[1].media.rect.y)) return null;
      return viewportPaused[0];
    }

    const audioPaused = ready.filter(pair => {
      if (!isZeroBox(pair.media)) return false;
      const before = pairs.slice(0, pair.index).filter(prev => hasValidGeometry(prev.media));
      const after = pairs.slice(pair.index + 1).filter(next => hasValidGeometry(next.media));
      return before.every(prev => classifyBox(prev.media) === 'above') &&
        after.every(next => classifyBox(next.media) === 'below');
    });
    if (audioPaused.length === 1) return audioPaused[0];
    return null;
  }

  function selectActiveFeedCard(snapshot) {
    const { cards, rejected } = readFeedCards();
    if (rejected) return null;
    const media = Array.isArray(snapshot.media) ? snapshot.media : [];
    const pairs = pairCardsAndMedia(cards, media);
    if (!pairs) return null;
    const winner = pickActivePair(pairs);
    if (!winner) return null;
    const creatorPath = publicPath(winner.card.creatorHref);
    const handle = handleFromPath(creatorPath);
    if (!handle) return null;
    return {
      handle,
      displayName: winner.card.creatorText,
      caption: winner.card.caption,
      music: winner.card.music,
      media: winner.media,
    };
  }

  function selectLivePlayer(snapshot, handle) {
    const media = Array.isArray(snapshot.media) ? snapshot.media : [];
    const scoped = media.filter(item =>
      item.scopes?.liveRoom &&
      isMediaReady(item) &&
      item.duration === 0 &&
      item.rect?.width >= 160 &&
      item.rect?.height >= 90
    );
    if (scoped.length === 1) {
      const scope = scoped[0].scopes.liveRoom;
      if (scope.rejected?.length) return null;
      const scopedHandle = handleFromPath(publicPath(scope.reads?.hostHref));
      if (scopedHandle && scopedHandle.toLowerCase() !== handle.toLowerCase()) return null;
      return scoped[0];
    }
    if (scoped.length > 1) return null;

    const hostPath = publicPath(read('liveHostHref'));
    const hostHandle = handleFromPath(hostPath);
    if (!hostHandle || hostHandle.toLowerCase() !== handle.toLowerCase()) return null;
    const candidates = media.filter(item =>
      isMediaReady(item) &&
      item.duration === 0 &&
      item.rect?.width >= 160 &&
      item.rect?.height >= 90
    );
    return candidates.length === 1 ? candidates[0] : null;
  }

  function selectModalPlayer(snapshot, postType) {
    const media = Array.isArray(snapshot.media) ? snapshot.media : [];
    const eligible = media.filter(item => {
      if (!isMediaReady(item) || !(item.duration > 0)) return false;
      if (postType === 'photo') return isZeroBox(item) || media.length === 1;
      return item.rect?.width >= 160 && item.rect?.height >= 90;
    });
    if (eligible.length === 1) return eligible[0];
    const playing = eligible.filter(item => !item.paused);
    return playing.length === 1 ? playing[0] : null;
  }

  let session = null;
  let missingSince = null;
  let lastOutcome = '';

  async function logOnce(level, signature, message, detail) {
    if (signature === lastOutcome) return;
    lastOutcome = signature;
    await ChudPresence.log[level](message, detail);
  }

  async function clearPresence(reason, detail = {}) {
    session = null;
    await logOnce('debug', `clear:${reason}`, 'TikTok: waiting for a supported activity', { reason, ...detail });
    await ChudPresence.clear();
  }

  function elapsedFor(key, now) {
    if (session?.key !== key) session = { key, startedAt: now };
    return Math.min(MAX_POSITION_SECONDS, Math.max(0, (now - session.startedAt) / 1000));
  }

  // V2 has no settings event, and each read counts toward the sandbox's request
  // budget, so the browsing switch is read at most every five seconds.
  const browsingSetting = { on: true, readAt: -Infinity };
  async function browsingOn() {
    const now = Date.now();
    if (now - browsingSetting.readAt >= 5000) {
      browsingSetting.readAt = now;
      try { browsingSetting.on = await ChudPresence.settings.get('showBrowsing') !== false; } catch { /* Keep the last value. */ }
    }
    return browsingSetting.on;
  }

  async function reportBrowsing({ key, title, details, state = '', url = '', buttonLabel = '', logKind, now }) {
    if (!await browsingOn()) { await clearPresence('browsing-off'); return; }
    const position = elapsedFor(key, now);
    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title },
      display: {
        name: 'TikTok',
        details,
        state,
        statusDisplay: 'name',
        // With no second line, the Creator / section choice shows TikTok instead of nothing.
        ...(state ? {} : { statusFields: { artist: 'name' } }),
      },
      playback: {
        state: 'playing',
        elapsed: true,
        position,
      },
      artwork: {
        large: LOGO,
        largeText: 'TikTok',
      },
      buttons: url && buttonLabel && url.length <= 2048 ? [{ label: buttonLabel, url }] : [],
    });
    await logOnce('info', `browsing:${logKind}`, 'TikTok: reporting browsing activity', { route: logKind });
  }

  async function reportVideoPlayback({ caption, handle, displayName, music, media, detailsUrl, origin, fallbackTitle, logKind }) {
    session = null;
    const title = caption || fallbackTitle;
    const state = formatCreator(displayName, handle);
    const profileUrl = `${origin}/@${handle}`;
    await ChudPresence.report({
      kind: 'video',
      media: {
        title,
        creator: `@${handle}`,
        ...(music ? { subtitle: music } : {}),
      },
      display: {
        details: title,
        state,
        ...(detailsUrl ? { detailsUrl } : {}),
        stateUrl: profileUrl,
      },
      playback: {
        state: media.paused ? 'paused' : 'playing',
        position: Math.min(media.currentTime, media.duration),
        duration: media.duration,
        rate: media.playbackRate > 0 ? media.playbackRate : 1,
      },
      artwork: {
        large: LOGO,
        largeText: music ? text(`♪ ${music}`) : 'TikTok',
      },
      buttons: [
        ...(detailsUrl ? [{ label: fallbackTitle === 'Viewing photo post' ? 'View Post' : 'Watch Video', url: detailsUrl }] : []),
        { label: 'View Profile', url: profileUrl },
      ],
    });
    await logOnce('info', `video:${logKind}`, 'TikTok: reporting playback', { route: logKind });
  }

  async function reportLiveStream({ handle, displayName, media, origin, now }) {
    const key = `live:${handle.toLowerCase()}`;
    const position = elapsedFor(key, now);
    const cleanName = text(displayName);
    const details = cleanName ? text(`${cleanName} is LIVE`) : `@${handle} is LIVE`;
    const state = cleanName && cleanName.toLowerCase() !== handle.toLowerCase() ? `@${handle}` : 'TikTok LIVE';
    const liveUrl = `${origin}/@${handle}/live`;
    const profileUrl = `${origin}/@${handle}`;
    await ChudPresence.report({
      kind: 'stream',
      media: {
        title: details,
        creator: `@${handle}`,
      },
      display: {
        details,
        state,
        detailsUrl: liveUrl,
        stateUrl: profileUrl,
      },
      playback: {
        state: media.paused ? 'paused' : 'playing',
        live: true,
        position,
      },
      artwork: {
        large: LOGO,
        largeText: 'TikTok LIVE',
      },
      buttons: [
        { label: 'Watch LIVE', url: liveUrl },
        { label: 'View Profile', url: profileUrl },
      ],
    });
    await logOnce('info', 'live:stream', 'TikTok: reporting LIVE stream', { route: 'live-stream' });
  }

  function isPageReady() {
    return (
      isTikTokUrl(read('navLogo')) ||
      isTikTokUrl(read('appLink')) ||
      text(read('shareTitle')) !== '' ||
      text(read('dramaTitle')) !== '' ||
      isTikTokUrl(read('liveHostHref')) ||
      isTikTokUrl(read('modalUserHref')) ||
      isTikTokUrl(read('card0CreatorHref'))
    );
  }

  ChudPresence.onUpdate(async snapshot => {
    const page = ChudPresence.page.info();
    const origin = page?.origin || '';
    const path = normalizePath(page?.pathname || '');
    const now = Date.now();
    const vis = page?.visibilityState === 'hidden' ? 'hidden' : 'visible';

    if (!ALLOWED_ORIGINS.has(origin) || !path || isExcludedPath(path)) {
      missingSince = null;
      await clearPresence(!ALLOWED_ORIGINS.has(origin) ? 'wrong-origin' : 'excluded-route');
      return;
    }

    const ready = isPageReady();
    if (ready) missingSince = null;
    else missingSince ??= now;

    if (!ready && (!session || now - missingSince >= GRACE_MS)) {
      await clearPresence('not-ready', { visibility: vis });
      return;
    }

    // 1. LIVE room: /@<handle>/live
    const liveMatch = /^\/@([A-Za-z0-9_.]{1,32})\/live$/.exec(path);
    if (liveMatch) {
      const handle = parseHandle(liveMatch[1]);
      if (!handle) { await clearPresence('invalid-live-handle'); return; }
      const livePlayer = selectLivePlayer(snapshot, handle);
      if (!livePlayer || (vis === 'hidden' && livePlayer.paused)) {
        await clearPresence(!livePlayer ? 'no-live-player' : 'hidden-paused-live');
        return;
      }
      await reportLiveStream({
        handle,
        displayName: read('liveHostName'),
        media: livePlayer,
        origin,
        now,
      });
      return;
    }

    // 2. Dedicated Video or Photo post: /@<handle>/(video|photo)/<id>
    const postMatch = /^\/@([A-Za-z0-9_.]{1,32})\/(video|photo)\/([0-9]{1,32})$/.exec(path);
    if (postMatch) {
      const urlHandle = parseHandle(postMatch[1]);
      const postType = postMatch[2];
      const postId = postMatch[3];
      if (!urlHandle) { await clearPresence('invalid-post-handle'); return; }
      const fallbackTitle = postType === 'photo' ? 'Viewing photo post' : 'Watching TikTok';

      const feedSelected = selectActiveFeedCard(snapshot);
      if (feedSelected) {
        if (vis === 'hidden' && feedSelected.media.paused) {
          await clearPresence('hidden-paused-post');
          return;
        }
        const sameCreator = feedSelected.handle.toLowerCase() === urlHandle.toLowerCase();
        const detailsUrl = sameCreator ? `${origin}/@${urlHandle}/${postType}/${postId}` : '';
        if (feedSelected.media.duration > 0) {
          await reportVideoPlayback({
            caption: feedSelected.caption,
            handle: feedSelected.handle,
            displayName: feedSelected.displayName,
            music: feedSelected.music,
            media: feedSelected.media,
            detailsUrl,
            origin,
            fallbackTitle,
            logKind: `feed-${postType}`,
          });
          return;
        }
        await reportLiveStream({
          handle: feedSelected.handle,
          displayName: feedSelected.displayName,
          media: feedSelected.media,
          origin,
          now,
        });
        return;
      }

      const rawModalUserHref = read('modalUserHref');
      const modalHandleFromHref = handleFromPath(publicPath(rawModalUserHref));
      const modalHandleFromText = parseHandle(text(read('modalUser')).replace(/^@/, ''));
      const modalHandle = modalHandleFromHref || modalHandleFromText;
      if (modalHandle && modalHandle.toLowerCase() !== urlHandle.toLowerCase()) {
        await clearPresence('modal-handle-mismatch');
        return;
      }
      const rawModalCaption = read('modalCaption');
      if (typeof rawModalCaption === 'string' && (rawModalCaption.length > 2048 || rawModalCaption.includes('[redacted'))) {
        await clearPresence('modal-caption-invalid');
        return;
      }
      const modalCaption = text(rawModalCaption);
      const modalMusic = parseMusicLabel(read('modalMusic'));
      const modalPlayer = selectModalPlayer(snapshot, postType);
      const postUrl = `${origin}/@${urlHandle}/${postType}/${postId}`;
      const profileUrl = `${origin}/@${urlHandle}`;

      if (modalPlayer) {
        if (vis === 'hidden' && modalPlayer.paused) {
          await clearPresence('hidden-paused-modal');
          return;
        }
        await reportVideoPlayback({
          caption: modalCaption,
          handle: urlHandle,
          displayName: '',
          music: modalMusic,
          media: modalPlayer,
          detailsUrl: postUrl,
          origin,
          fallbackTitle,
          logKind: `modal-${postType}`,
        });
        return;
      }

      if (postType === 'photo' && (modalHandle || ready)) {
        await reportBrowsing({
          key: `photo:${urlHandle.toLowerCase()}:${postId}`,
          title: modalCaption || 'Photo post',
          details: modalCaption || 'Viewing photo post',
          state: `@${urlHandle}`,
          url: postUrl,
          buttonLabel: 'View Post',
          logKind: 'photo-browsing',
          now,
        });
        return;
      }

      if (modalHandle) {
        await reportBrowsing({
          key: `video:${urlHandle.toLowerCase()}:${postId}`,
          title: modalCaption || 'TikTok video',
          details: modalCaption || 'Viewing video',
          state: `@${urlHandle}`,
          url: profileUrl,
          buttonLabel: 'View Profile',
          logKind: 'video-browsing',
          now,
        });
        return;
      }

      await clearPresence('post-not-ready');
      return;
    }

    // 3. Feeds: /, /following, /friends
    if (Object.prototype.hasOwnProperty.call(FEED_NAMES, path)) {
      const feedName = FEED_NAMES[path];
      if (vis !== 'visible') {
        await clearPresence('hidden-feed');
        return;
      }
      const selected = selectActiveFeedCard(snapshot);
      if (selected) {
        if (selected.media.duration > 0) {
          const isPhoto = isZeroBox(selected.media);
          await reportVideoPlayback({
            caption: selected.caption,
            handle: selected.handle,
            displayName: selected.displayName,
            music: selected.music,
            media: selected.media,
            detailsUrl: '',
            origin,
            fallbackTitle: isPhoto ? 'Viewing photo post' : 'Watching TikTok',
            logKind: `feed:${feedName.toLowerCase()}`,
          });
          return;
        }
        await reportLiveStream({
          handle: selected.handle,
          displayName: selected.displayName,
          media: selected.media,
          origin,
          now,
        });
        return;
      }
      await reportBrowsing({
        key: `feed:${path}`,
        title: feedName,
        details: `Browsing ${feedName}`,
        url: `${origin}${path}`,
        buttonLabel: 'Open TikTok',
        logKind: `browsing-${feedName.toLowerCase()}`,
        now,
      });
      return;
    }

    // 4. Public Profile: /@<handle>
    const profileMatch = /^\/@([A-Za-z0-9_.]{1,32})(?:\/(?:videos|reposts|favorites|liked|drama))?$/.exec(path);
    if (profileMatch) {
      const handle = parseHandle(profileMatch[1]);
      if (!handle) { await clearPresence('invalid-profile-handle'); return; }
      const titleText = text(read('shareTitle'));
      const subText = text(read('shareSubtitle'));
      const subHandle = parseHandle(subText);
      if (subHandle && subHandle.toLowerCase() !== handle.toLowerCase()) {
        await clearPresence('profile-handle-mismatch');
        return;
      }
      if (!titleText && !subText) {
        await clearPresence('profile-not-ready');
        return;
      }
      await reportBrowsing({
        key: `profile:${handle.toLowerCase()}`,
        title: `@${handle}`,
        details: 'Viewing profile',
        state: formatCreator(titleText, handle),
        url: `${origin}/@${handle}`,
        buttonLabel: 'View Profile',
        logKind: 'profile',
        now,
      });
      return;
    }

    // Reject any other /@... unknown subpath cleanly instead of leaking path fragments
    if (path.startsWith('/@')) {
      await clearPresence('unsupported-user-route');
      return;
    }

    // 5. Explore
    if (path === '/explore') {
      const rawCat = text(read('exploreCategory'));
      const category = rawCat && rawCat !== 'All' && rawCat.length <= 64 ? rawCat : '';
      await reportBrowsing({
        key: `explore:${category.toLowerCase()}`,
        title: 'Explore',
        details: 'Browsing Explore',
        state: category,
        url: `${origin}/explore`,
        buttonLabel: 'Browse Explore',
        logKind: 'explore',
        now,
      });
      return;
    }

    // 6. LIVE directory: /live and /live/...
    if (path === '/live' || path.startsWith('/live/')) {
      const subpath = path === '/live' ? '' : path.slice('/live/'.length);
      const category = parseLiveDirectoryState(subpath);
      await reportBrowsing({
        key: `live-dir:${category.toLowerCase()}`,
        title: 'TikTok LIVE',
        details: 'Browsing TikTok LIVE',
        state: category,
        url: `${origin}${path}`,
        buttonLabel: 'Browse LIVE',
        logKind: 'live-directory',
        now,
      });
      return;
    }

    // 7. Short dramas
    if (path === '/shortdrama' || path.startsWith('/shortdrama/')) {
      const dramaHeading = text(read('dramaTitle'));
      const media = Array.isArray(snapshot.media) ? snapshot.media : [];
      const active = path.startsWith('/shortdrama/')
        ? media.find(item => isMediaReady(item) && item.duration > 0 && item.rect?.width >= 160 && item.rect?.height >= 90)
        : null;
      if (active) {
        session = null;
        const title = dramaHeading && dramaHeading !== 'Short dramas' ? dramaHeading : 'Short drama';
        await ChudPresence.report({
          kind: 'video',
          media: { title, series: 'Short dramas' },
          display: { details: title, state: 'Short dramas', detailsUrl: `${origin}${path}` },
          playback: {
            state: active.paused ? 'paused' : 'playing',
            position: Math.min(active.currentTime, active.duration),
            duration: active.duration,
            rate: active.playbackRate > 0 ? active.playbackRate : 1,
          },
          artwork: { large: LOGO, largeText: 'TikTok' },
          buttons: [{ label: 'Watch Short drama', url: `${origin}${path}` }],
        });
        await logOnce('info', 'video:shortdrama', 'TikTok: reporting Short drama playback', { route: 'shortdrama' });
        return;
      }
      await reportBrowsing({
        key: 'shortdrama',
        title: 'Short dramas',
        details: 'Browsing Short dramas',
        url: `${origin}/shortdrama`,
        buttonLabel: 'Browse Short dramas',
        logKind: 'shortdrama',
        now,
      });
      return;
    }

    // 8. Search
    const searchMatch = /^\/search(?:\/(top|user|video|live|photo))?$/.exec(path);
    if (searchMatch) {
      if (page?.queryDuplicates?.includes('q')) {
        await clearPresence('duplicate-query');
        return;
      }
      const rawQ = page?.query?.q;
      if (typeof rawQ === 'string' && rawQ.length > 1024) {
        await clearPresence('oversized-query');
        return;
      }
      const query = text(rawQ);
      if (typeof rawQ === 'string' && rawQ.trim() && !query) {
        await clearPresence('redacted-query');
        return;
      }
      const tab = searchMatch[1] || 'top';
      const tabLabel = SEARCH_TABS[tab] || '';
      const searchUrl = query ? `${origin}${path}?q=${encodeURIComponent(query)}` : `${origin}${path}`;
      await reportBrowsing({
        key: `search:${tab}:${query}`,
        title: query || 'Search',
        details: query ? text(`Searching for: ${query}`) : 'Searching TikTok',
        state: tabLabel,
        url: searchUrl.length <= 2048 ? searchUrl : `${origin}${path}`,
        buttonLabel: 'View Search',
        logKind: 'search',
        now,
      });
      return;
    }

    // 9. Tag / Hashtag: /tag/<slug>
    const tagMatch = /^\/tag\/([^/]+)$/.exec(path);
    if (tagMatch) {
      const slug = decodeSegment(tagMatch[1]);
      if (!slug || slug.length > 128) { await clearPresence('invalid-tag'); return; }
      const titleRead = text(read('shareTitle'));
      const cleanSlug = slug.replace(/^#+/, '');
      const tagLabel = titleRead && titleRead.startsWith('#') && titleRead.slice(1).toLowerCase() === cleanSlug.toLowerCase()
        ? titleRead
        : `#${cleanSlug}`;
      await reportBrowsing({
        key: `tag:${cleanSlug.toLowerCase()}`,
        title: tagLabel,
        details: 'Browsing hashtag',
        state: tagLabel,
        url: `${origin}${path}`,
        buttonLabel: 'View Tag',
        logKind: 'tag',
        now,
      });
      return;
    }

    // 10. Music / Sound: /music/<slug>
    const musicMatch = /^\/music\/([A-Za-z0-9_.-]{1,160})$/.exec(path);
    if (musicMatch) {
      const title = text(read('shareTitle')) || fallbackMusicTitleFromSlug(musicMatch[1]);
      const artist = parseMusicSubtitle(read('shareSubtitle'));
      await reportBrowsing({
        key: `music:${musicMatch[1]}`,
        title: title || 'TikTok Sound',
        details: title || 'Browsing sound',
        state: artist || 'TikTok Sound',
        url: `${origin}${path}`,
        buttonLabel: 'View Sound',
        logKind: 'music',
        now,
      });
      return;
    }

    // 11. Messages (route-only, zero private DOM reads)
    if (path === '/messages' || path.startsWith('/messages/')) {
      await reportBrowsing({
        key: 'messages',
        title: 'Messages',
        details: 'Messages',
        logKind: 'messages',
        now,
      });
      return;
    }

    // 12. TikTok Studio / Upload (route-only, zero private draft/title reads)
    if (path === '/upload' || path === '/tiktokstudio' || path.startsWith('/tiktokstudio/')) {
      const uploading = path === '/upload' || path === '/tiktokstudio/upload' || path.startsWith('/tiktokstudio/upload/');
      await reportBrowsing({
        key: uploading ? 'studio-upload' : 'studio',
        title: uploading ? 'Uploading a video' : 'TikTok Studio',
        details: uploading ? 'Uploading a video' : 'TikTok Studio',
        logKind: uploading ? 'studio-upload' : 'studio',
        now,
      });
      return;
    }

    // 13. Discover & safe TikTok fallback
    if (path === '/discover' || path.startsWith('/discover/')) {
      await reportBrowsing({
        key: 'discover',
        title: 'Discover',
        details: 'Browsing Discover',
        url: `${origin}/discover`,
        buttonLabel: 'Open TikTok',
        logKind: 'discover',
        now,
      });
      return;
    }

    await reportBrowsing({
      key: 'tiktok',
      title: 'TikTok',
      details: 'On TikTok',
      url: `${SERVICE_ORIGIN}/`,
      buttonLabel: 'Open TikTok',
      logKind: 'fallback',
      now,
    });
  });
})();

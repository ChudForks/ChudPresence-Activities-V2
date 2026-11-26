/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  const siteOrigins = new Set([
    'https://miruro.cx',
    'https://www.miruro.cx',
    'https://miruro.tv',
    'https://www.miruro.tv',
    'https://miruro.to',
    'https://www.miruro.to',
  ]);
  const playerOrigin = 'https://strm.cx';
  const activeSampleKey = 'strm:active';
  const defaultLogo = 'https://avatars.githubusercontent.com/u/157298438?s=512&v=4';
  const sampleTtlMs = 75_000;
  const maxDurationSec = 86_400;
  const playerRefreshPlayingMs = 15_000;
  const playerRefreshPausedMs = 25_000;
  const reportHeartbeatPlayingMs = 12_000;
  const reportHeartbeatPausedMs = 20_000;
  const browseHeartbeatMs = 15_000;
  const playerWriterId = `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;
  const read = name => ChudPresence.page.read(name);
  const publicText = value => typeof value === 'string' && !value.includes('[redacted]')
    ? value.replace(/\s+/g, ' ').trim() : '';
  const text = value => publicText(value).slice(0, 256);
  const normalizeTitle = value => publicText(value).toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-');

  // Miruro's cover <img> starts at opacity 0 and only fades in once the lazy
  // image loads, so on a cold first visit the extension can treat it as hidden
  // and the read comes back empty. AniList (the catalog Miruro itself uses) is
  // the fallback; covers are remembered per title once seen or fetched.
  const anilistEndpoint = 'https://graphql.anilist.co/';
  const anilistCoverQuery = 'query($search:String){Media(search:$search,type:ANIME,sort:SEARCH_MATCH){coverImage{extraLarge large}title{romaji english native}synonyms}}';
  const coverCacheMax = 64;
  const coverMissRetryMs = 10 * 60_000;
  const coverErrorRetryMs = 60_000;
  const coverLookupTimeoutMs = 6_000;
  // Explicit punctuation list: QuickJS mishandles negated \p{...} classes.
  const titleKey = value => normalizeTitle(value)
    .replace(/['‘’ʼ]/g, '')
    .replace(/[\s!-/:-@[-`{-~ -¿×÷ -⁯←-⯿　-〿・！-／：-＠]+/g, ' ')
    .trim();

  let pageSession = null;
  let lastWritten = null;
  let lastReport = null;
  let lastReadSample = null;
  const coverCache = new Map();
  const coverLookups = new Map();

  function artUrl(value) {
    if (typeof value !== 'string' || value.length > 256) return '';
    return /^https:\/\/(?:s4\.anilist\.co\/file\/anilistcdn\/|image\.tmdb\.org\/t\/p\/|media\.kitsu\.app\/|artworks\.thetvdb\.com\/|cdn\.myanimelist\.net\/)[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp)(?:\.webp)?$/i.test(value)
      ? value : '';
  }

  function firstArtUrl(values) {
    if (!Array.isArray(values)) return '';
    for (const value of values) {
      const url = artUrl(value);
      if (url) return url;
    }
    return '';
  }

  function cacheCover(key, url, retryMs = 0) {
    if (!key) return;
    coverCache.delete(key);
    coverCache.set(key, { url, retryAt: url ? Infinity : Date.now() + retryMs });
    while (coverCache.size > coverCacheMax) coverCache.delete(coverCache.keys().next().value);
  }

  function rememberCover(title, url) {
    if (url) cacheCover(titleKey(title), url);
  }

  function anilistTitles(media) {
    const names = [media?.title?.english, media?.title?.romaji, media?.title?.native,
      ...(Array.isArray(media?.synonyms) ? media.synonyms : [])];
    return new Set(names.filter(name => typeof name === 'string').map(titleKey).filter(Boolean));
  }

  async function fetchAnilistCover(title, key) {
    try {
      const response = await ChudPresence.net.fetch(anilistEndpoint, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        json: { query: anilistCoverQuery, variables: { search: title } },
        responseType: 'json',
        timeoutMs: coverLookupTimeoutMs,
      });
      if (!response?.ok) {
        cacheCover(key, '', coverErrorRetryMs);
        return '';
      }
      const media = response.data?.data?.Media;
      // Only trust an exact title match so a near miss never shows the wrong show.
      const url = media && anilistTitles(media).has(key)
        ? artUrl(media.coverImage?.extraLarge) || artUrl(media.coverImage?.large) : '';
      cacheCover(key, url, coverMissRetryMs);
      return url;
    } catch {
      // Includes a missing host grant; retry soon in case it is granted.
      cacheCover(key, '', coverErrorRetryMs);
      return '';
    }
  }

  async function coverForTitle(title) {
    const key = titleKey(title);
    if (!key) return '';
    const cached = coverCache.get(key);
    if (cached && (cached.url || Date.now() < cached.retryAt)) return cached.url;
    if (typeof ChudPresence.net?.fetch !== 'function') return '';
    if (!coverLookups.has(key)) {
      coverLookups.set(key, fetchAnilistCover(title, key).finally(() => coverLookups.delete(key)));
    }
    return coverLookups.get(key);
  }

  // Every miruro.* image sits behind Cloudflare bot protection, which Discord's
  // image fetcher cannot pass (it renders "?"). Use the official Miruro no Kuon
  // GitHub organization avatar instead: GitHub's avatar CDN serves bots.
  function logoForOrigin() {
    return defaultLogo;
  }

  function parseEpisodeNumber(value) {
    const raw = publicText(value);
    const match = /^(?:Episode\s+)?(\d{1,5})\.?$/i.exec(raw);
    if (!match) return null;
    const number = Number(match[1]);
    return Number.isInteger(number) && number >= 1 && number <= 10000 ? number : null;
  }

  function parseFormat(stats) {
    if (!Array.isArray(stats)) return '';
    for (const row of stats) {
      const match = /^Format:\s*([A-Za-z]+)$/i.exec(publicText(row));
      if (match) return match[1].toUpperCase();
    }
    return '';
  }

  function hrefMatchesAnimeId(href, animeId) {
    if (typeof href !== 'string' || !href) return true;
    const match = /^https:\/\/(?:www\.)?miruro\.(?:cx|tv|to)\/info\/([A-Za-z0-9_-]{4,64})(?:\/|$)/.exec(href);
    return Boolean(match && match[1] === animeId);
  }

  function reportSignature(payload) {
    return JSON.stringify({
      kind: payload.kind,
      focusPolicy: payload.focusPolicy ?? 'default',
      media: payload.media,
      display: payload.display,
      playback: {
        state: payload.playback?.state ?? 'playing',
        duration: payload.playback?.duration ?? 0,
        rate: payload.playback?.rate ?? 1,
        elapsed: Boolean(payload.playback?.elapsed),
        live: Boolean(payload.playback?.live),
      },
      artwork: payload.artwork,
      buttons: payload.buttons,
    });
  }

  async function safeClear() {
    pageSession = null;
    if (lastReport?.cleared) return;
    try {
      await ChudPresence.clear();
      lastReport = { cleared: true, at: Date.now() };
    } catch {
      lastReport = null;
    }
  }

  async function safeReport(payload, { vis = 'visible', now = Date.now(), heartbeatMs = reportHeartbeatPlayingMs } = {}) {
    const sig = reportSignature(payload);
    const state = payload.playback?.state ?? 'playing';
    const position = payload.playback?.position ?? 0;
    const rate = payload.playback?.rate ?? 1;
    if (lastReport && !lastReport.cleared && lastReport.sig === sig && lastReport.vis === vis) {
      const elapsedMs = now - lastReport.at;
      if (elapsedMs >= 0 && elapsedMs < heartbeatMs) {
        const expected = lastReport.state === 'playing'
          ? lastReport.position + (elapsedMs / 1000) * lastReport.rate
          : lastReport.position;
        if (Math.abs(position - expected) <= 1.5) return;
      }
    }
    try {
      await ChudPresence.report(payload);
      lastReport = { cleared: false, sig, vis, at: now, state, position, rate };
    } catch { /* retry on the next tick instead of failing the worker */ }
  }

  async function safeStorageGet(key) {
    try {
      return { ok: true, value: await ChudPresence.storage.get(key) };
    } catch {
      return { ok: false, value: null };
    }
  }

  async function writeSample(sample) {
    try {
      await ChudPresence.storage.set(activeSampleKey, sample);
      return true;
    } catch (error) {
      const code = String(error?.code || error?.message || '');
      // Avoid cascading storage RPCs on rate limits; only clear when storage quota/key limit trips.
      if (/limit|quota/i.test(code) && !/rate/i.test(code)) {
        try {
          await ChudPresence.storage.clear();
          await ChudPresence.storage.set(activeSampleKey, sample);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }

  async function deactivateOwnedSample(now) {
    if (!lastWritten?.active) return;
    if (lastWritten.vis === 'hidden') {
      const current = await safeStorageGet(activeSampleKey);
      if (current.ok && current.value?.writerId && current.value.writerId !== playerWriterId) {
        lastWritten = null;
        return;
      }
    }
    if (await writeSample({ active: false, writerId: playerWriterId, updatedAt: now })) {
      lastWritten = null;
    }
  }

  async function canHiddenPlayerWrite(state) {
    // Do not let an unstarted/paused background player steal ownership from a foreground tab.
    if (!lastWritten?.active && state === 'paused') return false;
    const current = await safeStorageGet(activeSampleKey);
    if (!current.ok) return Boolean(lastWritten?.active);
    const existing = current.value;
    if (!existing?.active) return Boolean(lastWritten?.active || state === 'playing');
    return existing.writerId === playerWriterId;
  }

  async function handlePlayerFrame(page) {
    if (page.queryDuplicates?.includes('embed') || page.query?.embed !== '1') {
      await deactivateOwnedSample(Date.now());
      await safeClear();
      return;
    }
    const title = text(read('strmTitle'));
    const idle = Boolean(publicText(read('strmIdlePlay')));
    const players = idle ? [] : ChudPresence.media.getAll().filter(media =>
      media.rect.width >= 160 && media.rect.height >= 90 &&
      (media.visible || !media.paused || Boolean(lastWritten?.active)) && !media.ended &&
      Number.isFinite(media.duration) && media.duration > 0 && media.duration <= maxDurationSec &&
      Number.isFinite(media.currentTime) && media.currentTime >= 0 && media.currentTime < media.duration &&
      Number.isFinite(media.playbackRate) && media.playbackRate > 0 && media.playbackRate <= 16);
    const player = players.length === 1 ? players[0] : null;
    const now = Date.now();
    if (!player) {
      await deactivateOwnedSample(now);
      await safeClear();
      return;
    }
    const vis = page.visibilityState === 'hidden' ? 'hidden' : 'visible';
    const state = player.paused ? 'paused' : 'playing';
    const poster = artUrl(player.poster);
    const elapsedSinceWrite = lastWritten ? Math.max(0, (now - lastWritten.updatedAt) / 1000) : 0;
    const expectedPosition = lastWritten && lastWritten.state === 'playing'
      ? lastWritten.position + elapsedSinceWrite * lastWritten.rate
      : (lastWritten?.position ?? 0);
    const seeked = !lastWritten || Math.abs(player.currentTime - expectedPosition) > 1.5;
    const visChanged = !lastWritten || lastWritten.vis !== vis;
    const timeRewound = !lastWritten || now < lastWritten.updatedAt;
    const refreshInterval = state === 'playing' ? playerRefreshPlayingMs : playerRefreshPausedMs;
    const changed = !lastWritten || !lastWritten.active ||
      lastWritten.title !== title || lastWritten.state !== state ||
      lastWritten.duration !== player.duration || lastWritten.rate !== player.playbackRate ||
      lastWritten.poster !== poster || seeked || visChanged || timeRewound;
    const needsWrite = changed || (now - lastWritten.updatedAt) >= refreshInterval;

    if (needsWrite) {
      if (vis === 'hidden' && !(await canHiddenPlayerWrite(state))) {
        lastWritten = null;
        await safeClear();
        return;
      }
      const sample = {
        active: true,
        writerId: playerWriterId,
        vis,
        title,
        state,
        position: player.currentTime,
        duration: player.duration,
        rate: player.playbackRate,
        poster,
        updatedAt: now,
      };
      if (await writeSample(sample)) {
        lastWritten = sample;
      }
    }
    await safeClear();
  }

  function sampleMatchesWatchPage(sampleTitle, { series, episodeTitle, episodeNumber }) {
    const normSample = normalizeTitle(sampleTitle);
    if (!normSample) return true;
    const targets = new Set();
    if (series) targets.add(normalizeTitle(series));
    if (episodeTitle) targets.add(normalizeTitle(episodeTitle));
    if (episodeNumber !== null) {
      targets.add(String(episodeNumber));
      targets.add(`episode ${episodeNumber}`);
    }
    return targets.has(normSample);
  }

  async function readFreshSample(vis, watchInfo, now) {
    const result = await safeStorageGet(activeSampleKey);
    if (result.ok) lastReadSample = result.value;
    const raw = result.ok ? result.value : lastReadSample;

    if (!raw || typeof raw !== 'object' || raw.active !== true) return null;
    if (vis === 'visible' && raw.vis && raw.vis !== 'visible') return null;
    if (!['playing', 'paused'].includes(raw.state)) return null;
    if (!Number.isFinite(raw.duration) || raw.duration <= 0 || raw.duration > maxDurationSec) return null;
    if (!Number.isFinite(raw.position) || raw.position < 0 || raw.position >= raw.duration) return null;
    if (!Number.isFinite(raw.rate) || raw.rate <= 0 || raw.rate > 16) return null;
    if (!Number.isFinite(raw.updatedAt) || now - raw.updatedAt > sampleTtlMs) return null;
    if (raw.title && !sampleMatchesWatchPage(raw.title, watchInfo)) return null;
    const ageSec = raw.state === 'playing' ? Math.max(0, (now - raw.updatedAt) / 1000) * raw.rate : 0;
    const position = raw.position + ageSec;
    if (position >= raw.duration) return null;
    return { ...raw, position };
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

  async function browsing(key, details, url, origin, vis, { artwork, artworkText, buttonLabel } = {}) {
    if (!await browsingOn()) { await safeClear(); return; }
    const now = Date.now();
    if (pageSession?.key !== key) pageSession = { key, start: now };
    await safeReport({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: details },
      display: { details, detailsUrl: url, statusDisplayOverride: 'name', hideState: true },
      playback: { state: 'playing', elapsed: true, position: Math.max(0, (now - pageSession.start) / 1000) },
      artwork: { large: artwork || logoForOrigin(origin), largeText: artworkText || 'Miruro' },
      buttons: [{ label: buttonLabel || 'Visit Miruro', url }],
    }, { vis, now, heartbeatMs: browseHeartbeatMs });
  }

  ChudPresence.onUpdate(async () => {
    const page = ChudPresence.page.info();
    const origin = page.origin || '';
    const vis = page.visibilityState === 'hidden' ? 'hidden' : 'visible';

    if (origin === playerOrigin) {
      await handlePlayerFrame(page);
      return;
    }

    if (!siteOrigins.has(origin)) {
      await safeClear();
      return;
    }

    const isMiruroBrand = publicText(read('ogSiteName')).toLowerCase() === 'miruro' ||
      /\bmiruro\b/i.test(publicText(read('ogTitle')));
    if (!isMiruroBrand) {
      await safeClear();
      return;
    }

    const rawPath = page.pathname || '/';
    const path = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '');

    if (/^\/(?:callback|settings)(?:\/|$)/.test(path)) {
      await safeClear();
      return;
    }

    // Generic labels only: never read the username or list contents, and link
    // the bare route so a profile subpath cannot leak into the button URL.
    const personalSection = /^\/(history|profile)(?:\/|$)/.exec(path);
    if (personalSection) {
      const sectionUrl = `${origin}/${personalSection[1]}`;
      const label = personalSection[1] === 'history' ? 'Viewing watch history' : 'Viewing profile';
      await browsing(sectionUrl, label, sectionUrl, origin, vis);
      return;
    }

    const sections = {
      '/': 'Browsing anime',
      '/trending': 'Browsing trending anime',
      '/discover': 'Discovering anime',
      '/schedule': 'Viewing airing schedule',
      '/airing-schedule': 'Viewing airing schedule',
      '/announcements': 'Viewing announcements',
    };
    if (Object.prototype.hasOwnProperty.call(sections, path)) {
      await browsing(`${origin}${path}`, sections[path], `${origin}${path}`, origin, vis);
      return;
    }

    if (path === '/search') {
      if (page.queryDuplicates?.includes('q') || page.queryDuplicates?.includes('query')) {
        await safeClear();
        return;
      }
      const useQ = page.query?.q !== null && page.query?.q !== undefined;
      const rawQuery = useQ ? page.query?.q : page.query?.query;
      const query = text(rawQuery);
      if (rawQuery && !query) {
        await safeClear();
        return;
      }
      const param = useQ ? 'q' : 'query';
      const url = `${origin}/search${query ? `?${param}=${encodeURIComponent(query)}` : ''}`;
      await browsing(url, query ? text(`Searching for: ${query}`) : 'Searching anime', url, origin, vis);
      return;
    }

    const infoMatch = /^\/info\/([A-Za-z0-9_-]{4,64})(?:\/([A-Za-z0-9_-]{1,128}))?$/.exec(path);
    if (infoMatch) {
      const title = text(read('cxInfoTitle')) || text(read('tvEpisodeTitle'));
      if (!title) {
        await safeClear();
        return;
      }
      const infoUrl = `${origin}${path}`;
      const infoCover = artUrl(read('cxInfoCover'));
      rememberCover(title, infoCover);
      const artwork = infoCover || await coverForTitle(title) || firstArtUrl(read('ogImage')) || logoForOrigin(origin);
      await browsing(infoUrl, text(`Viewing ${title}`), infoUrl, origin, vis, {
        artwork,
        artworkText: title,
        buttonLabel: 'View anime',
      });
      return;
    }

    const watchMatch = /^\/watch\/([A-Za-z0-9_-]{4,64})(?:\/([A-Za-z0-9_-]{1,128}))?$/.exec(path);
    if (!watchMatch) {
      await safeClear();
      return;
    }

    const animeId = watchMatch[1];
    const epParam = page.query?.ep;
    const hasEpParam = epParam !== null && epParam !== undefined;
    if (page.queryDuplicates?.includes('ep') || (hasEpParam && !/^[1-9]\d{0,4}$/.test(epParam))) {
      await safeClear();
      return;
    }
    const queryEp = hasEpParam ? Number(epParam) : null;
    if (queryEp !== null && queryEp > 10000) {
      await safeClear();
      return;
    }

    const cxSeries = text(read('cxSeriesTitle'));
    const tvSeries = text(read('tvSeriesTitle'));
    const isCx = Boolean(cxSeries);
    const series = isCx ? cxSeries : tvSeries;
    if (!series) {
      await safeClear();
      return;
    }

    const seriesHref = read(isCx ? 'cxSeriesHref' : 'tvSeriesHref');
    if (!hrefMatchesAnimeId(seriesHref, animeId)) {
      await safeClear();
      return;
    }

    const domEpNum = parseEpisodeNumber(read(isCx ? 'cxEpisodeNumber' : 'tvEpisodeLabel'));
    if (queryEp !== null && domEpNum !== null && queryEp !== domEpNum) {
      await safeClear();
      return;
    }

    const episodeNumber = queryEp ?? domEpNum;
    const episodeTitle = text(read(isCx ? 'cxEpisodeTitle' : 'tvEpisodeTitle'));
    const audio = text(read(isCx ? 'cxAudio' : 'tvAudio'));
    const pageCover = artUrl(read(isCx ? 'cxWatchCover' : 'tvWatchCover'));
    rememberCover(series, pageCover);
    const cover = pageCover || await coverForTitle(series);
    const format = isCx ? parseFormat(read('cxDetailsStats')) : '';
    const isMovie = format
      ? format === 'MOVIE'
      : (episodeNumber === null || episodeNumber === 1) && Boolean(episodeTitle) && normalizeTitle(episodeTitle) === normalizeTitle(series);

    const seriesUrl = `${origin}/info/${animeId}${watchMatch[2] ? `/${watchMatch[2]}` : ''}`;
    const watchUrl = `${origin}${path}${episodeNumber !== null ? `?ep=${episodeNumber}` : ''}`;
    const now = Date.now();
    const sample = await readFreshSample(vis, { series, episodeTitle, episodeNumber }, now);

    if (!sample) {
      const label = isMovie || episodeNumber === null
        ? text(`Viewing ${series}`)
        : text(`Viewing ${series} · Episode ${episodeNumber}`);
      await browsing(watchUrl, label, watchUrl, origin, vis, {
        artwork: cover || logoForOrigin(origin),
        artworkText: series,
        buttonLabel: 'Watch on Miruro',
      });
      return;
    }

    pageSession = null;
    const artwork = cover || artUrl(sample.poster) || logoForOrigin(origin);
    const heartbeatMs = sample.state === 'playing' ? reportHeartbeatPlayingMs : reportHeartbeatPausedMs;

    if (isMovie) {
      await safeReport({
        kind: 'movie',
        media: { title: series },
        display: {
          details: series,
          state: audio ? `${audio} · Movie` : 'Movie',
          detailsUrl: watchUrl,
          stateUrl: seriesUrl,
          // The second line only says Movie, so the Series choice shows the title instead.
          statusFields: { artist: 'details' },
        },
        playback: {
          state: sample.state,
          position: sample.position,
          duration: sample.duration,
          rate: sample.rate,
        },
        artwork: { large: artwork, largeText: series },
        buttons: [
          { label: 'Watch movie', url: watchUrl },
          { label: 'View anime', url: seriesUrl },
        ],
      }, { vis, now, heartbeatMs });
      return;
    }

    const epTitle = episodeTitle || (episodeNumber !== null ? `Episode ${episodeNumber}` : series);
    const subtitle = episodeNumber !== null
      ? `Episode ${episodeNumber}${audio ? ` · ${audio}` : ''}`
      : audio;
    const details = episodeNumber !== null
      ? (episodeTitle && !/^Episode\s+\d+$/i.test(episodeTitle) ? `Ep ${episodeNumber}. ${episodeTitle}` : `Episode ${episodeNumber}`)
      : epTitle;

    await safeReport({
      kind: 'episode',
      media: {
        title: epTitle,
        series,
        ...(episodeNumber !== null ? { episode: episodeNumber } : {}),
        ...(subtitle ? { subtitle } : {}),
      },
      display: {
        details: text(details),
        state: series,
        detailsUrl: watchUrl,
        stateUrl: seriesUrl,
      },
      playback: {
        state: sample.state,
        position: sample.position,
        duration: sample.duration,
        rate: sample.rate,
      },
      artwork: {
        large: artwork,
        largeText: text(subtitle ? `${series} · ${subtitle}` : series),
      },
      buttons: [
        { label: 'Watch episode', url: watchUrl },
        { label: 'View anime', url: seriesUrl },
      ],
    }, { vis, now, heartbeatMs });
  });
})();

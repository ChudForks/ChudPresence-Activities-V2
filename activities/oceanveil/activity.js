/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  const origin = 'https://oceanveil.net';
  const logo = 'https://image.oceanveil.net/public/logo/apple-touch-icon180.png';
  const read = name => ChudPresence.page.read(name);
  const publicText = value => typeof value === 'string' && !value.includes('[redacted]')
    ? value.replace(/\s+/g, ' ').trim() : '';
  const text = value => publicText(value).slice(0, 256);
  let pageSession = null;

  function titleArtwork(value, id) {
    const match = typeof value === 'string' && /^https:\/\/image\.oceanveil\.net\/public\/anime_titles\/\d{3}\/\d{6}\/(\d{9})\/(\d{9})_(?:horizontal|vertical_with_logo)\.(?:jpg|jpeg|png|webp)(?:\.webp)?$/i.exec(value);
    return match && Number(match[1]) === id && Number(match[2]) === id ? value : '';
  }

  function episodeArtwork(value, id) {
    const match = typeof value === 'string' && /^https:\/\/image\.oceanveil\.net\/public\/anime_episodes\/\d{3}\/\d{6}\/(\d{9})\/v_(\d{9})_wide\.(?:jpg|jpeg|png|webp)(?:\.webp)?$/i.exec(value);
    return match && Number(match[1]) === id && Number(match[2]) === id ? value : '';
  }

  function episodeHeading(value) {
    const match = /^Ep\s*(\d{1,5})\.\s*(.+)$/i.exec(publicText(value));
    return match && Number(match[1]) > 0 && Number(match[1]) <= 10000
      ? { number: Number(match[1]), title: publicText(match[2]) } : null;
  }

  async function clear() {
    pageSession = null;
    await ChudPresence.clear();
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

  async function browsing(key, details, url) {
    if (!await browsingOn()) { await clear(); return; }
    if (pageSession?.key !== key) pageSession = { key, start: Date.now() };
    await ChudPresence.report({
      kind: 'generic',
      focusPolicy: 'foreground',
      media: { title: details },
      display: { details, detailsUrl: url, statusDisplayOverride: 'name', hideState: true },
      playback: { state: 'playing', elapsed: true, position: Math.max(0, (Date.now() - pageSession.start) / 1000) },
      artwork: { large: logo, largeText: 'OceanVeil' },
      buttons: [{ label: 'Visit OceanVeil', url }],
    });
  }

  ChudPresence.onUpdate(async () => {
    const page = ChudPresence.page.info();
    const brands = read('brand');
    if (page.origin !== origin || !Array.isArray(brands) || !brands.some(value =>
      typeof value === 'string' && /^https:\/\/image\.oceanveil\.net\/public\/logo\/(?:logo-white-200|logomark-80-white)\.png$/.test(value))) {
      await clear();
      return;
    }
    const path = page.pathname || '';
    const titleRoute = /^\/anime_titles\/([1-9]\d{0,8})\/?$/.exec(path);
    if (!titleRoute) {
      const sections = {
        '/': 'Browsing anime',
        '/new_episodes': 'Browsing new episodes',
        '/ranking': 'Browsing rankings',
        '/lp/subscription_appeal': 'Browsing the premium catalog',
      };
      const route = path === '/' ? path : path.replace(/\/$/, '');
      if (route === '/search') {
        if (page.queryDuplicates?.includes('q')) { await clear(); return; }
        const rawQuery = page.query?.q;
        const query = text(rawQuery);
        if (rawQuery && !query) { await clear(); return; }
        const url = `${origin}/search${query ? `?q=${encodeURIComponent(query)}` : ''}`;
        await browsing(url, query ? text(`Searching for: ${query}`) : 'Browsing the anime catalog', url);
      } else if (Object.prototype.hasOwnProperty.call(sections, route)) {
        await browsing(route, sections[route], `${origin}${route}`);
      } else {
        await clear();
      }
      return;
    }

    const titleId = Number(titleRoute[1]);
    const titleUrl = `${origin}/anime_titles/${titleRoute[1]}`;
    // The canonical title URL must agree with the SPA route before using its
    // headings or artwork. Never reuse a previous title during navigation.
    if (![titleUrl, `${titleUrl}/`].includes(read('canonical'))) { await clear(); return; }
    const episodeId = page.query?.episode;
    const hasEpisode = episodeId !== null && episodeId !== undefined;
    if (page.queryDuplicates?.includes('episode') || hasEpisode && !/^[1-9]\d{0,8}$/.test(episodeId)) {
      await clear();
      return;
    }
    const series = text(read(hasEpisode ? 'series' : 'title'));
    if (!series) { await clear(); return; }
    const art = titleArtwork(read('artwork'), titleId) || logo;
    if (!hasEpisode) {
      await browsing(titleUrl, text(`Viewing ${series}`), titleUrl);
      return;
    }

    const episode = episodeHeading(read('episodeHeading'));
    const activeNumber = /^Ep\s*(\d{1,5})\.$/i.exec(text(read('activeNumber')));
    const activeTitle = publicText(read('activeTitle'));
    // Quasar marks its thumbnail IMG elements aria-hidden. Read the published
    // JSON-LD episode list instead of depending on those filtered attributes.
    const entries = read('episodes');
    const entry = Array.isArray(entries) ? entries.find(value =>
      value && typeof value === 'object' && episodeArtwork(value.thumbnailUrl, Number(episodeId))) : null;
    const structuredEpisode = entry && episodeHeading(entry.name);
    const thumb = entry ? episodeArtwork(entry.thumbnailUrl, Number(episodeId)) : '';
    // The highlighted card must agree with the current public heading. If the
    // episode ID is present in JSON-LD, its name must agree as well.
    if (!episode || !activeNumber || Number(activeNumber[1]) !== episode.number || activeTitle !== episode.title) {
      await clear();
      return;
    }
    if (entry && (!structuredEpisode || structuredEpisode.number !== episode.number || structuredEpisode.title !== episode.title)) {
      await browsing(titleUrl, text(`Viewing ${series}`), titleUrl);
      return;
    }
    const episodeUrl = `${titleUrl}?episode=${episodeId}`;
    // Very long JSON-LD lists can exceed the broker's capture budget. The
    // visible heading and selected card still describe the player; use series
    // artwork and a title link when no episode ID/thumbnail pair was captured.
    const link = thumb ? episodeUrl : titleUrl;
    const players = ChudPresence.media.getAll().filter(player =>
      player.rect.width >= 160 && player.rect.height >= 90);
    const player = players.length === 1 ? players[0] : null;
    const playable = player && player.visible && !player.ended && Number.isFinite(player.duration) && player.duration > 0 &&
      Number.isFinite(player.currentTime) && player.currentTime >= 0 && player.currentTime < player.duration &&
      Number.isFinite(player.playbackRate) && player.playbackRate > 0;
    if (read('playerLabel') !== 'Video Player' || !playable) {
      // A stopped preview, subscription gate or unloaded player is browsing,
      // rather than playback with a fabricated duration or running countdown.
      await browsing(episodeUrl, text(`Viewing ${series} · Episode ${episode.number}`), link);
      return;
    }
    pageSession = null;
    const preview = text(read('activeLabel')).toLowerCase() === 'preview';
    const subtitle = `Episode ${episode.number}${preview ? ' · Preview' : ''}`;
    await ChudPresence.report({
      kind: 'episode',
      media: { title: text(episode.title), series, episode: episode.number, subtitle },
      display: {
        details: text(`Ep ${episode.number}. ${episode.title}${preview ? ' · Preview' : ''}`),
        state: series,
        detailsUrl: link,
        stateUrl: titleUrl,
      },
      playback: {
        state: player.paused ? 'paused' : 'playing',
        position: player.currentTime,
        duration: player.duration,
        rate: player.playbackRate,
      },
      artwork: { large: thumb || art, largeText: text(`${series} · ${subtitle}`) },
      buttons: [{ label: !thumb ? 'View anime' : preview ? 'Watch preview' : 'Watch episode', url: link }],
    });
  });
})();

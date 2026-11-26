/// <reference path="../../schemas/activity-api-v2.d.ts" />
(() => {
  const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 256) : '';
  const same = (a, b) => text(a).toLowerCase() === text(b).toLowerCase();
  let retained = null;
  let session = null;

  function image(value) {
    // URL is deliberately unavailable in the guest. Only publish known Amazon
    // title-image paths; signed URLs and arbitrary destinations are excluded.
    // Prime can serve them through an /images/W/<experiment>/ prefix. The same
    // image is served without it, so that segment is dropped.
    if (typeof value !== 'string') return '';
    const plain = value.replace(/^(https:\/\/[^/]+)\/images\/W\/[A-Za-z0-9_-]{1,80}(?=\/images\/S\/)/, '$1');
    return /^https:\/\/(?:m\.media-amazon\.com|images-(?:na|eu|fe)\.ssl-images-amazon\.com)\/images\/S\/pv-target-images\/[a-f0-9]{64}(?:\.[a-z0-9_,.-]+)?\.(?:jpg|jpeg|png|webp|avif)$/i.test(plain) ? plain : '';
  }

  // Browsing shares the section, or the title on a title page. Search text is
  // never shared; account, settings, sign-up and unknown pages clear.
  const SECTIONS = [
    [/^\/(?:storefront(?:\/home)?)?$/, 'Browsing Prime Video'],
    [/^\/(?:storefront\/)?movies?$/, 'Browsing movies'],
    [/^\/(?:storefront\/)?tv$/, 'Browsing TV shows'],
    [/^\/(?:storefront\/)?sports$/, 'Browsing sports'],
    [/^\/(?:storefront\/)?news$/, 'Browsing news'],
    [/^\/(?:storefront\/)?livetv$/, 'Browsing Live TV'],
    [/^\/(?:storefront\/)?kids$/, 'Browsing kids'],
    [/^\/(?:addons|channels)(?:\/|$)/, 'Browsing channels'],
    [/^\/store(?:\/|$)/, 'Browsing the store'],
    [/^\/(?:mystuff|watchlist|library)(?:\/|$)/, 'Browsing My Stuff'],
    [/^\/search(?:\/|$)/, 'Searching Prime Video'],
    [/^\/(?:genre|collection|categories|browse)(?:\/|$)/, 'Browsing Prime Video'],
  ];

  // Shown only while the Prime tab is selected in the focused window, with time
  // on the page; the timer restarts when the page or title changes.
  function browsingReport(key, details, url, artwork) {
    if (session?.key !== key) session = { key, start: Date.now() };
    return {
      kind: 'generic', focusPolicy: 'foreground', media: { title: details },
      display: { details, detailsUrl: url, statusDisplayOverride: 'name', hideState: true },
      playback: { state: 'playing', elapsed: true, position: Math.max(0, (Date.now() - session.start) / 1000) },
      ...(artwork ? { artwork: { large: artwork, largeText: details.replace(/^Viewing /, '') } } : {}),
    };
  }

  function browsing(page, read) {
    // amazon.com/gp/video/… or primevideo.com[/region/xx][/-/xx]/…, without a
    // trailing /ref=… tracking segment.
    const pathname = String(page.pathname || '/').replace(/\/ref=[^/]*$/, '').replace(/\/+$/, '') || '/';
    const path = (/^https:\/\/(?:www\.)?amazon\.com$/.test(page.origin) ? pathname.replace(/^\/gp\/video/, '')
      : pathname.replace(/^\/region\/[a-z]{2}(?=\/|$)/, '').replace(/^\/-\/[a-z]{2}(?:[_-][a-z]{2})?(?=\/|$)/i, '')) || '/';
    const url = `${page.origin}${pathname}`;
    if (/^\/detail\/(?:[^/]+\/)?[A-Za-z0-9]{10,40}$/.test(path)) {
      const title = text(read('detailTitle')) || text(read('detailLogoTitle'));
      // A title page that has not drawn its heading yet clears until it has.
      if (!title || title.includes('[redacted]')) return null;
      const art = same(read('showImageAlt'), title) ? image(read('showImage')) : '';
      return browsingReport(url, text(`Viewing ${title}`), url, art);
    }
    const section = SECTIONS.find(([pattern]) => pattern.test(path));
    return section ? browsingReport(url, section[1], url, '') : null;
  }

  // Until the player's controls show the title once, the playing video is shown
  // without naming it, as Netflix's Activity does.
  function watching(player) {
    return {
      kind: 'video', media: { title: 'Prime Video' },
      display: { details: 'Watching Prime Video', statusDisplayOverride: 'name', hideState: true },
      playback: { state: player.paused ? 'paused' : 'playing', position: player.currentTime, duration: player.duration, rate: player.playbackRate },
    };
  }

  function parseEpisode(value) {
    const match = /^(?:S(?:eason)?\s*)(\d{1,5})\s*[,.:•-]?\s*E(?:p(?:isode)?)?\s*(\d{1,5})(?:\s*[:•–—-]?\s*(.*))?$/i.exec(text(value));
    if (!match || Number(match[1]) > 10000 || Number(match[2]) > 10000) return null;
    return { season: Number(match[1]), episode: Number(match[2]), title: text(match[3]) };
  }

  function describe(title, subtitle) {
    const read = name => ChudPresence.page.read(name);
    const numbers = parseEpisode(subtitle);
    let episodeName = numbers?.title || '';
    let artwork = '';
    const detailMatches = [read('detailTitle'), read('detailLogoTitle')].some(value => text(value) && same(value, title));
    if (detailMatches && numbers) {
      // Keep each row's label, heading, and image in separate fixed scalar reads.
      // Missing values cannot shift array indices and pair unrelated episodes.
      for (let index = 1; index <= 8; index++) {
        const label = /\bS\s*(\d{1,5})\s*E\s*(\d{1,5})\b/i.exec(text(read(`episode${index}Label`)));
        const heading = /^(\d{1,5})[.)]\s*(.+)$/.exec(text(read(`episode${index}Title`)));
        if (!label || !heading || Number(label[1]) !== numbers.season || Number(label[2]) !== numbers.episode ||
            Number(heading[1]) !== numbers.episode || episodeName && !same(episodeName, heading[2])) continue;
        episodeName ||= text(heading[2]);
        artwork = image(read(`episode${index}Image`));
        break;
      }
    }
    if (!artwork && detailMatches && same(read('showImageAlt'), title)) artwork = image(read('showImage'));
    const media = numbers ? {
      title: episodeName || `Episode ${numbers.episode}`, series: title,
      season: numbers.season, episode: numbers.episode,
      subtitle: `Season ${numbers.season}, Episode ${numbers.episode}`,
    } : { title };
    return {
      kind: numbers ? 'episode' : 'movie', media,
      // A movie's second line is the service, so the Title choice shows the movie instead.
      display: { details: media.title, state: numbers ? title : 'Prime Video', ...(numbers ? {} : { statusFields: { artist: 'details' } }) },
      ...(artwork ? { artwork: { large: artwork, largeText: numbers ? `${media.subtitle} • ${media.title}`.slice(0, 256) : title } } : {}),
    };
  }

  // Prime keeps its storefront and detail-page trailers in the DOM, muted and
  // paused, underneath the player. Snapshot media has no DOM identity, so keep
  // following the video already reported (same duration), else take the one that
  // is playing, else the one with sound. Anything still ambiguous clears.
  function choosePlayer(candidates) {
    const only = list => list.length === 1 ? list[0] : null;
    if (candidates.length < 2) return candidates[0] || null;
    const playing = candidates.filter(player => !player.paused);
    return (retained ? only(candidates.filter(player => player.duration === retained.duration)) : null) ||
      only(playing) || only((playing.length ? playing : candidates).filter(player => !player.muted));
  }

  // A rejected request (a broker quota, say) must not end the sandbox: the next
  // update, two seconds later, sends the current state again. A refused report
  // clears at once, so an older presence never stays up in its place.
  async function send(report) {
    try { await (report ? ChudPresence.report(report) : ChudPresence.clear()); }
    catch { if (report) try { await ChudPresence.clear(); } catch { /* Retried on the next update. */ } }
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

  ChudPresence.onUpdate(async () => {
    const read = name => ChudPresence.page.read(name);
    const page = ChudPresence.page.info();
    const allowed = ['https://primevideo.com', 'https://www.primevideo.com'].includes(page.origin) ||
      ['https://amazon.com', 'https://www.amazon.com'].includes(page.origin) && /^\/gp\/video\//.test(page.pathname || '');
    if (!allowed) { retained = null; session = null; await send(null); return; }
    // The public player-surface marker also supports Prime's aria-hidden VIDEO.
    // Without an open player the page is browsing.
    if (read('playerSurface') == null) {
      retained = null;
      const report = await browsingOn() ? browsing(page, read) : null;
      if (!report) session = null;
      await send(report);
      return;
    }
    session = null;
    const route = `${page.origin}${page.pathname}`;
    if (text(read('advertisement'))) {
      // Keep the sampled title through the break, as the other streaming Activities
      // do: an ad report hides presence until the title resumes.
      await send(retained?.route === route ? { ...retained.description, visibility: 'ad' } : null);
      return;
    }
    const player = choosePlayer(ChudPresence.media.getAll().filter(player =>
      !player.ended && player.duration > 0 && player.rect.width >= 160 && player.rect.height >= 90));
    if (!player) { retained = null; await send(null); return; }
    const rawTitle = read('title');
    const title = text(rawTitle);
    const subtitle = text(read('episode'));
    if (title && !title.includes('[redacted]')) {
      const description = describe(title, subtitle);
      // Controls can briefly retain the title while dropping episode information.
      if (!subtitle && retained?.title === title && retained.route === route && retained.duration === player.duration) {
        description.kind = retained.description.kind;
        description.media = retained.description.media;
        description.display = retained.description.display;
      }
      if (!description.artwork && retained?.title === title && retained.route === route &&
          retained.duration === player.duration && same(description.media.title, retained.description.media.title)) {
        description.artwork = retained.description.artwork;
      }
      retained = { route, duration: player.duration, title, description };
    } else if (rawTitle !== null && rawTitle !== undefined || retained?.route !== route || retained?.duration !== player.duration) {
      retained = null;
    }
    if (!retained) { await send(watching(player)); return; }
    await send({
      ...retained.description,
      playback: { state: player.paused ? 'paused' : 'playing', position: player.currentTime, duration: player.duration, rate: player.playbackRate },
    });
  });
})();

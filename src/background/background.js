importScripts('/src/shared/article-store.js', '/src/background/mp4-merge.js', '/src/shared/media-store.js');
const MEDIA_HOST_PATTERN = /(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/i;
const MEDIA_FETCH_TIMEOUT_MS = 120000;
const CLICK_WAIT_LIMIT_MS = 3000;
const UPDATE_WAIT_LIMIT_MS = 15000;
const activeDownloads = new Map();
async function readPostFromPage(postCode, waitLimitMs, storedMediaCount) {
  const waitUntil = async (isDone) => {
    const deadline = Date.now() + waitLimitMs;
    while (!isDone() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
  };
  const isRequestedPost = candidate => candidate?.code === postCode && 'caption' in candidate;
  let records = null;
  const findLoadedRecord = () => {
    const anyCard = document.querySelector('[data-pressable-container]');
    let fiber = anyCard?.[Object.keys(anyCard).find(key => key.startsWith('__reactFiber$'))];
    for (; fiber; fiber = fiber.return) {
      for (let context = fiber.dependencies?.firstContext; context; context = context.next) {
        const environment = context.memoizedValue?.environment;
        if (typeof environment?.getStore === 'function') {
          records = environment.getStore().getSource();
          return records.getRecordIDs().map(id => records.get(id)).find(isRequestedPost);
        }
      }
    }
    return null;
  };
  const findNestedPost = (value) => {
    if (!value || typeof value !== 'object') return null;
    if (isRequestedPost(value)) return value;
    for (const child of Object.values(value)) {
      const found = findNestedPost(child);
      if (found) return found;
    }
    return null;
  };
  const findServerRecord = () => {
    for (const { textContent } of document.querySelectorAll('script[type="application/json"]')) {
      const found = textContent.includes(`"code":"${postCode}"`) && findNestedPost(JSON.parse(textContent));
      if (found) return found;
    }
    return null;
  };
  const read = (source, field) => {
    const value = source?.[field];
    if (value?.__refs) return value.__refs.map(id => records.get(id));
    return value?.__ref ? records.get(value.__ref) : value;
  };
  let record = null;
  await waitUntil(() => {
    record = findLoadedRecord() ?? findServerRecord();
    return record;
  });
  const fragments = read(read(read(record, 'text_post_app_info'), 'text_fragments'), 'fragments') ?? [];
  const stickerCount = fragments.filter(fragment => fragment?.fragment_type === 'inline_sticker').length;
  const captionText = record?.caption === null ? '' : read(record, 'caption')?.text ?? null;
  const text = captionText?.match(/[▓□]/g)?.length === stickerCount ? captionText.replace(/[▓□]/g, '') : captionText;
  if (storedMediaCount === null) return { text };
  const expectedCount = read(record, 'carousel_media')?.length ?? ([1, 2].includes(record?.media_type) ? 1 : 0);
  const getLinkedPostCode = (element) => {
    const href = element.querySelector('time[datetime]')?.closest('a')?.getAttribute('href') || '';
    return href.match(/\/(?:post|t)\/([\w-]+)/)?.[1] || '';
  };
  const cardSelector = '[data-pressable-container]';
  let post = null;
  const isOwnMedia = (element) => {
    const link = element.closest('a[href]');
    if (link && link.host !== location.host) return false;
    let card = element.closest(cardSelector);
    while (card !== post && !card.querySelector('time[datetime]')) {
      card = card.parentElement.closest(cardSelector);
    }
    return card === post;
  };
  const readImage = (image) => {
    const candidates = image.srcset.split(',')
      .map(candidate => candidate.trim().split(/\s+/))
      .filter(([url]) => url)
      .map(([url, descriptor]) => ({ url, width: parseInt(descriptor, 10) || 0 }))
      .sort((a, b) => b.width - a.width);
    return { type: 'image', url: candidates[0]?.url || image.currentSrc || image.src };
  };
  const findPlayerProp = (video, name) => {
    const fiberKey = Object.keys(video).find(key => key.startsWith('__reactFiber$'));
    let fiber = fiberKey && video[fiberKey];
    for (let level = 0; fiber && level < 12; level++) {
      const value = fiber.memoizedProps?.[name];
      if (typeof value === 'string' && value) return value;
      fiber = fiber.return;
    }
    return '';
  };
  const readVideo = (manifest, hdSrc) => {
    if (!manifest.includes('<MPD')) return { type: 'video', videoUrl: hdSrc, audioUrl: '' };
    const tracks = [...new DOMParser().parseFromString(manifest, 'text/xml').querySelectorAll('Representation')]
      .map(track => ({
        url: track.querySelector('BaseURL')?.textContent.trim() || '',
        pixels: Number(track.getAttribute('width')) * Number(track.getAttribute('height')),
        bandwidth: Number(track.getAttribute('bandwidth'))
      }))
      .sort((a, b) => b.pixels - a.pixels || b.bandwidth - a.bandwidth);
    const picture = tracks.find(track => track.pixels > 0);
    if (!picture) return null;
    return {
      type: 'video',
      videoUrl: picture.url,
      audioUrl: tracks.find(track => track.pixels === 0)?.url || ''
    };
  };
  const boxSelector = '[style*="--x-aspectRatio"]';
  const readItems = () => {
    const boxes = [...post.querySelectorAll(boxSelector)].filter(box => !box.querySelector(boxSelector) && isOwnMedia(box));
    return [...post.querySelectorAll('picture img, video')].filter(isOwnMedia).flatMap((element) => {
      const item = element.tagName === 'VIDEO'
        ? readVideo(findPlayerProp(element, 'manifest'), findPlayerProp(element, 'hdSrc'))
        : readImage(element);
      const slot = boxes.length === expectedCount ? boxes.findIndex(box => box.contains(element)) : -1;
      return item ? [slot < 0 ? item : { ...item, slot }] : [];
    });
  };
  let items = null;
  await waitUntil(() => {
    post = [...document.querySelectorAll(cardSelector)].find(element => getLinkedPostCode(element) === postCode);
    const shownItems = post ? readItems() : [];
    if (post && shownItems.length >= (items?.length ?? 0)) items = shownItems;
    return items && Math.max(items.length, storedMediaCount) >= expectedCount;
  });
  if (items?.length === 0 && record?.media_type === 2) {
    const video = readVideo(read(record, 'video_dash_manifest') ?? '', '');
    if (video) items = [{ ...video, slot: 0 }];
  }
  return { items, expectedCount };
}
async function fetchMediaBlob(url, ...expectedTypes) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== 'https:' || !MEDIA_HOST_PATTERN.test(hostname)) {
    throw new Error(`不是 Threads 的媒體網址：${hostname}`);
  }
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(MEDIA_FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`下載失敗（${response.status}）`);
  const blob = await response.blob();
  if (!expectedTypes.includes(blob.type.split('/')[0])) throw new Error(`檔案類型不符：${blob.type}`);
  return blob;
}
async function downloadImage({ url }) {
  const blob = await fetchMediaBlob(url, 'image');
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  bitmap.close();
  return { blob, width, height };
}
async function downloadBestVideo({ videoUrl, audioUrl }) {
  if (!videoUrl) throw new Error('頁面上沒有影片清單');
  const video = await fetchMediaBlob(videoUrl, 'video');
  if (!audioUrl) return video;
  const audio = await fetchMediaBlob(audioUrl, 'audio', 'video');
  const merged = mergeMp4Tracks(await video.arrayBuffer(), await audio.arrayBuffer());
  return new Blob([merged], { type: 'video/mp4' });
}
async function getEmbedVideoUrls(postLink) {
  const embedPath = getThreadsEmbedPath(postLink);
  if (!embedPath) return [];
  const response = await fetch(new URL(embedPath, postLink), { credentials: 'omit', signal: AbortSignal.timeout(EMBED_CHECK_TIMEOUT_MS) });
  if (!response.ok) return [];
  const html = await response.text();
  return [...html.matchAll(/<video\b[^>]*>\s*<source\b[^>]*\bsrc="([^"]+)"/g)].map(([, url]) => url.replaceAll('&amp;', '&'));
}
async function downloadVideo(item, videoIndex, videoCount, postLink) {
  try {
    return { blob: await downloadBestVideo(item) };
  } catch (error) {
    console.warn('[Threadkeep] 最高畫質影片抓不到，改用內嵌頁版本:', error);
  }
  const embedUrls = await getEmbedVideoUrls(postLink);
  if (embedUrls.length !== videoCount) throw new Error('內嵌頁沒有對應的影片');
  return { blob: await fetchMediaBlob(embedUrls[videoIndex], 'video'), isFallback: true };
}
function findMissingMedia(items, storedFiles, expectedCount) {
  const isPartial = Math.max(items.length, storedFiles.length) < expectedCount;
  return items.filter(({ type, slot }) => {
    const files = storedFiles.filter(file => file.type === type);
    if (slot !== undefined && files.some(file => file.slot === slot)) return false;
    const isNumbered = slot !== undefined && files.every(file => file.slot !== undefined);
    return isNumbered || isPartial || files.length < items.filter(item => item.type === type).length;
  });
}
async function readPost({ tabId, postLink, waitLimitMs }, storedMediaCount) {
  const postCode = getArticleStorageKey({ postLink }).slice(ARTICLE_KEY_PREFIX.length);
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: readPostFromPage,
    args: [postCode, waitLimitMs, storedMediaCount]
  });
  return injection?.result ?? {};
}
function readOriginalText(request) {
  return readPost(request, null);
}
async function storeMissingMedia(postKey, postLink, items, expectedCount) {
  const total = Math.max(items.length, expectedCount);
  if (total === 0) return { total, failed: 0 };
  const storedFiles = await getPostMedia(postKey);
  const videos = items.filter(item => item.type === 'video');
  const takenPositions = new Set(storedFiles.map(({ position }) => position));
  let failed = 0;
  let addedCount = 0;
  for (const item of findMissingMedia(items, storedFiles, expectedCount)) {
    let position = item.slot ?? items.indexOf(item);
    while (takenPositions.has(position)) position++;
    const possibleCopies = storedFiles.filter(file => file.type === item.type && (file.slot === undefined || item.slot === undefined));
    try {
      const { blob, isFallback, ...dimensions } = item.type === 'video'
        ? await downloadVideo(item, videos.indexOf(item), videos.length, postLink)
        : await downloadImage(item);
      if (!await isPostStored(postKey)) return { total, failed: 0 };
      const storedCopy = possibleCopies.find(file => file.size === blob.size);
      if (storedCopy) {
        if (item.slot !== undefined) await putMediaFile(Object.assign(storedCopy, { slot: item.slot }));
        continue;
      }
      if (isFallback && possibleCopies.length > 0) throw new Error('這部影片可能已經存下，不另存低畫質版本');
      await putMediaFile({
        postKey,
        position,
        slot: item.slot,
        type: item.type,
        blob,
        size: blob.size,
        ...dimensions,
        savedAt: new Date().toISOString()
      });
      takenPositions.add(position);
      addedCount++;
    } catch (error) {
      if (possibleCopies.length === 0 || items.length > expectedCount) failed++;
      console.error(`[Threadkeep] 第 ${position + 1} 個媒體沒有存到:`, error);
    }
  }
  return { total, failed: Math.max(failed, total - storedFiles.length - addedCount) };
}
async function capturePostMedia(request) {
  const { postLink } = request;
  const postKey = getArticleStorageKey({ postLink });
  const { items, expectedCount } = await readPost(request, (await getPostMedia(postKey)).length);
  if (!items) throw new Error('頁面上找不到這篇貼文');
  const store = () => storeMissingMedia(postKey, postLink, items, expectedCount);
  const download = (activeDownloads.get(postKey) ?? Promise.resolve()).then(store, store);
  activeDownloads.set(postKey, download);
  try {
    return await download;
  } finally {
    if (activeDownloads.get(postKey) === download) activeDownloads.delete(postKey);
  }
}
const MESSAGE_HANDLERS = new Map([
  [SAVE_MEDIA_MESSAGE, capturePostMedia],
  [READ_ORIGINAL_TEXT_MESSAGE, readOriginalText]
]);
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handle = MESSAGE_HANDLERS.get(message?.type);
  if (!handle || !isThreadsPostLink(message.postLink)) return false;
  const target = message.tabId === undefined
    ? { tabId: sender.tab.id, waitLimitMs: CLICK_WAIT_LIMIT_MS }
    : { tabId: message.tabId, waitLimitMs: UPDATE_WAIT_LIMIT_MS };
  handle({ ...target, postLink: message.postLink }).then(sendResponse, (error) => {
    console.error(`[Threadkeep] ${message.type} 失敗:`, error);
    sendResponse({ error: error.message });
  });
  return true;
});
chrome.runtime.onStartup.addListener(() => discardOrphanMedia());

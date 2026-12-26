importScripts('/src/shared/article-store.js', '/src/background/mp4-merge.js', '/src/shared/media-store.js');
const MEDIA_HOST_PATTERN = /(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/i;
const MEDIA_FETCH_TIMEOUT_MS = 120000;
const MEDIA_RENDER_WAIT_MS = 1000;
const activeCaptures = new Map();
function collectPostMedia(postCode) {
  const getLinkedPostCode = (element) => {
    const href = element.querySelector('time[datetime]')?.closest('a')?.getAttribute('href') || '';
    return href.match(/\/(?:post|t)\/([\w-]+)/)?.[1] || '';
  };
  const cardSelector = '[data-pressable-container]';
  const post = [...document.querySelectorAll(cardSelector)]
    .find(element => getLinkedPostCode(element) === postCode);
  if (!post) return null;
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
  const readVideo = (video) => {
    const manifest = findPlayerProp(video, 'manifest');
    if (!manifest.includes('<MPD')) {
      return { type: 'video', videoUrl: findPlayerProp(video, 'hdSrc'), audioUrl: '' };
    }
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
  return [...post.querySelectorAll('picture img, video')]
    .filter(isOwnMedia)
    .map(element => (element.tagName === 'VIDEO' ? readVideo(element) : readImage(element)))
    .filter(Boolean);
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
  return { blob: await fetchMediaBlob(embedUrls[videoIndex], 'video') };
}
async function isPostStored(postKey) {
  return postKey in await chrome.storage.local.get([postKey]);
}
async function capturePostMedia({ tabId, postLink, onlyMissing }) {
  const postKey = getArticleStorageKey({ postLink });
  if (onlyMissing) await new Promise(resolve => setTimeout(resolve, MEDIA_RENDER_WAIT_MS));
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: collectPostMedia,
    args: [postKey.slice(ARTICLE_KEY_PREFIX.length)]
  });
  const items = injection?.result;
  if (!items) throw new Error('頁面上找不到這篇貼文');
  const total = items.length;
  if (total === 0 || (onlyMissing && await countPostMedia(postKey) >= total)) {
    return { total, failed: 0 };
  }
  const videos = items.filter(item => item.type === 'video');
  let failed = 0;
  for (const [position, item] of items.entries()) {
    try {
      const { blob, ...dimensions } = item.type === 'video'
        ? await downloadVideo(item, videos.indexOf(item), videos.length, postLink)
        : await downloadImage(item);
      if (!await isPostStored(postKey)) return { total, failed: 0 };
      await putMediaFile({
        postKey,
        position,
        type: item.type,
        blob,
        size: blob.size,
        ...dimensions,
        savedAt: new Date().toISOString()
      });
    } catch (error) {
      failed++;
      console.error(`[Threadkeep] 第 ${position + 1} 個媒體沒有存到:`, error);
    }
  }
  if (failed === 0) await deletePostMediaFrom(postKey, total);
  return { total, failed };
}
function captureOnce(request) {
  const postKey = getArticleStorageKey(request);
  if (!activeCaptures.has(postKey)) {
    activeCaptures.set(postKey, capturePostMedia(request).finally(() => activeCaptures.delete(postKey)));
  }
  return activeCaptures.get(postKey);
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== SAVE_MEDIA_MESSAGE || !isThreadsPostLink(message.postLink)) return false;
  captureOnce({
    tabId: message.tabId ?? sender.tab.id,
    postLink: message.postLink,
    onlyMissing: message.onlyMissing === true
  }).then(sendResponse, (error) => {
    console.error('[Threadkeep] 儲存圖片和影片失敗:', error);
    sendResponse({ error: error.message });
  });
  return true;
});
chrome.runtime.onStartup.addListener(() => discardOrphanMedia());

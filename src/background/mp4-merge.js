const MP4_BASE_DATA_OFFSET_FLAG = 0x000001;
const MP4_DEFAULT_BASE_IS_MOOF_FLAG = 0x020000;
function listMp4Boxes(view, start, end) {
  const boxes = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    let headerSize = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(offset + 8));
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerSize || offset + size > end) {
      throw new Error('MP4 檔案不完整');
    }
    const type = String.fromCharCode(...[4, 5, 6, 7].map(index => view.getUint8(offset + index)));
    boxes.push({ type, start: offset, end: offset + size, contentStart: offset + headerSize });
    offset += size;
  }
  return boxes;
}
function findMp4Box(view, parent, ...path) {
  return path.reduce(
    (box, type) => box && listMp4Boxes(view, box.contentStart, box.end).find(child => child.type === type),
    parent
  );
}
function requireMp4Box(view, parent, ...path) {
  const box = findMp4Box(view, parent, ...path);
  if (!box) throw new Error(`MP4 缺少 ${path.join('/')}`);
  return box;
}
function createMp4Box(type, parts) {
  const header = new Uint8Array(8);
  new DataView(header.buffer).setUint32(0, 8 + parts.reduce((size, part) => size + part.length, 0));
  header.set([...type].map(char => char.charCodeAt(0)), 4);
  return [header, ...parts];
}
function flattenMp4Parts(parts) {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  parts.forEach((part) => {
    bytes.set(part, offset);
    offset += part.length;
  });
  return bytes;
}
function isMp4Version1(view, box) {
  return view.getUint8(box.contentStart) === 1;
}
function readMp4Timescale(view, box) {
  return view.getUint32(box.contentStart + (isMp4Version1(view, box) ? 20 : 12));
}
function readMp4Track(buffer) {
  const view = new DataView(buffer);
  const topBoxes = listMp4Boxes(view, 0, buffer.byteLength);
  const moov = topBoxes.find(box => box.type === 'moov');
  const ftyp = topBoxes.find(box => box.type === 'ftyp');
  if (!moov || !ftyp) throw new Error('MP4 缺少檔頭');
  const mvhd = requireMp4Box(view, moov, 'mvhd');
  const trak = requireMp4Box(view, moov, 'trak');
  const timescale = readMp4Timescale(view, requireMp4Box(view, trak, 'mdia', 'mdhd'));
  const fragments = topBoxes.flatMap((moof, index) => {
    if (moof.type !== 'moof') return [];
    const mdat = topBoxes[index + 1];
    if (!mdat || mdat.type !== 'mdat') throw new Error('MP4 片段缺少內容');
    const tfhd = requireMp4Box(view, moof, 'traf', 'tfhd');
    const flags = view.getUint32(tfhd.contentStart) & 0xffffff;
    if (flags & MP4_BASE_DATA_OFFSET_FLAG || !(flags & MP4_DEFAULT_BASE_IS_MOOF_FLAG)) {
      throw new Error('不支援的 MP4 片段格式');
    }
    const tfdt = requireMp4Box(view, moof, 'traf', 'tfdt');
    const decodeTime = isMp4Version1(view, tfdt)
      ? Number(view.getBigUint64(tfdt.contentStart + 4))
      : view.getUint32(tfdt.contentStart + 4);
    return [{
      start: moof.start,
      end: mdat.end,
      startSeconds: decodeTime / timescale,
      trackIdOffset: tfhd.contentStart + 4,
      sequenceOffset: requireMp4Box(view, moof, 'mfhd').contentStart + 4
    }];
  });
  if (fragments.length === 0) throw new Error('MP4 沒有可合併的片段');
  return {
    view,
    ftyp,
    mvhd,
    trak,
    fragments,
    movieTimescale: readMp4Timescale(view, mvhd),
    tkhd: requireMp4Box(view, trak, 'tkhd'),
    elst: findMp4Box(view, trak, 'edts', 'elst'),
    mvex: requireMp4Box(view, moov, 'mvex'),
    trex: requireMp4Box(view, moov, 'mvex', 'trex'),
    copy: ({ start, end }) => new Uint8Array(buffer.slice(start, end))
  };
}
function setMp4TrackId(track, trackId) {
  const { view, tkhd, trex, fragments } = track;
  view.setUint32(tkhd.contentStart + (isMp4Version1(view, tkhd) ? 20 : 12), trackId);
  view.setUint32(trex.contentStart + 4, trackId);
  fragments.forEach(({ trackIdOffset }) => view.setUint32(trackIdOffset, trackId));
}
function scaleMp4Duration(view, offset, isVersion1, ratio) {
  if (isVersion1) {
    view.setBigUint64(offset, BigInt(Math.round(Number(view.getBigUint64(offset)) * ratio)));
  } else {
    view.setUint32(offset, Math.round(view.getUint32(offset) * ratio));
  }
}
function rescaleMp4MovieDurations(track, movieTimescale) {
  const { view, tkhd, elst } = track;
  const ratio = movieTimescale / track.movieTimescale;
  const isTkhdVersion1 = isMp4Version1(view, tkhd);
  scaleMp4Duration(view, tkhd.contentStart + (isTkhdVersion1 ? 28 : 20), isTkhdVersion1, ratio);
  if (!elst) return;
  const isElstVersion1 = isMp4Version1(view, elst);
  const entryCount = view.getUint32(elst.contentStart + 4);
  for (let index = 0; index < entryCount; index++) {
    scaleMp4Duration(view, elst.contentStart + 8 + index * (isElstVersion1 ? 20 : 12), isElstVersion1, ratio);
  }
}
function mergeMp4Tracks(videoBuffer, audioBuffer) {
  const video = readMp4Track(videoBuffer);
  const audio = readMp4Track(audioBuffer.slice(0));
  setMp4TrackId(video, 1);
  setMp4TrackId(audio, 2);
  rescaleMp4MovieDurations(audio, video.movieTimescale);
  const mvhd = video.copy(video.mvhd);
  new DataView(mvhd.buffer).setUint32(mvhd.length - 4, 3);
  const mehd = findMp4Box(video.view, video.mvex, 'mehd');
  const mvex = createMp4Box('mvex', [
    ...(mehd ? [video.copy(mehd)] : []),
    video.copy(video.trex),
    audio.copy(audio.trex)
  ]);
  const moov = createMp4Box('moov', [
    mvhd,
    video.copy(video.trak),
    audio.copy(audio.trak),
    flattenMp4Parts(mvex)
  ]);
  const fragments = [video, audio]
    .flatMap(track => track.fragments.map(fragment => ({ track, fragment })))
    .sort((a, b) => a.fragment.startSeconds - b.fragment.startSeconds)
    .map(({ track, fragment }, index) => {
      track.view.setUint32(fragment.sequenceOffset, index + 1);
      return track.copy(fragment);
    });
  return flattenMp4Parts([video.copy(video.ftyp), ...moov, ...fragments]);
}

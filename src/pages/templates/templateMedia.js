import { useEffect, useState } from 'react';
import { readMedia } from './headerMediaStore.js';

export function fileSize(bytes) {
  if (bytes < 1000) return bytes + ' B';
  return bytes < 1_000_000 ? (bytes / 1000).toFixed(1) + ' KB' : (bytes / 1_000_000).toFixed(1) + ' MB';
}

export function mediaDuration(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export function useMediaUrl(media) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!media) return;
    let url;
    let active = true;
    const blob = media.source === 'file' ? Promise.resolve(media.file) : readMedia(media.reference.id, media.reference.organizationId);
    blob.then(file => {
      if (!active) return;
      if (!file) throw Error('Missing saved file');
      url = URL.createObjectURL(file);
      setPreview({ media, url, mime: file.type });
    }).catch(() => {
      if (active) setPreview({ media, error: 'The saved file is unavailable in this browser. Replace it to restore the preview.' });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [media]);
  return media && preview?.media === media ? preview : {};
}


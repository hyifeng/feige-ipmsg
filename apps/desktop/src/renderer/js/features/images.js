import { t } from '../i18n/index.js';
import { escapeHtml, formatBytes } from '../core/format.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/notifications.js';
import { dom, state } from '../core/state.js';
import { findMessageById } from './messages.js';
import { closeModal } from './modals.js';
import { activePeer } from './peers.js';

function imagePath(message) {
  if (!message) return null;
  if (message.localPath) return message.localPath;
  if (message.direction === 'out' && message.path) return message.path;
  const transfer = state.transfers.get(message.transferId);
  if (transfer && transfer.direction === 'in' && transfer.root && transfer.files && transfer.files[0]) {
    return `${transfer.root}/${transfer.files[0].relPath}`;
  }
  return null;
}

function imageStatus(message) {
  const transfer = state.transfers.get(message.transferId);
  const stateValue = transfer ? transfer.status : (message.imageState && message.imageState.status) || 'waiting';
  const done = transfer ? transfer.doneBytes : (message.imageState && message.imageState.doneBytes) || 0;
  const total = transfer ? transfer.totalBytes : (message.imageState && message.imageState.totalBytes) || message.size || 0;
  const percent = stateValue === 'done' ? 100 : total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
  let label;
  let short;
  if (stateValue === 'done') {
    label = t(message.direction === 'out' ? 'common.status.sent' : 'common.status.received');
    short = label;
  } else if (stateValue === 'active') {
    label = t('image.status.receiving', { percent });
    short = t('common.status.transferring');
  } else if (stateValue === 'waiting') {
    label = t(message.direction === 'out' ? 'image.status.waitingPeer' : 'image.status.ready');
    short = t('common.status.waitingToReceive');
  } else if (stateValue === 'error') {
    label = (message.imageState && message.imageState.error) || t('image.status.failed');
    short = t('common.status.failed');
  } else if (stateValue === 'declined') {
    label = t('transfer.peerDeclined');
    short = t('common.status.rejected');
  } else if (stateValue === 'canceled') {
    label = t('image.status.canceled');
    short = t('common.status.canceled');
  } else {
    label = t('image.status.waiting');
    short = t('image.waiting');
  }
  return { state: stateValue, percent, label, short, error: stateValue === 'error' };
}

const thumbnailCache = new Map();
const thumbnailPromises = new Map();
const thumbnailFailed = new Set();

function thumbnailSourceFor(message, status) {
  const source = imagePath(message);
  if (!source) return '';
  if (message.direction === 'out') return source;
  return status.state === 'done' ? source : '';
}

function loadImageThumbnail(filePath) {
  if (!filePath) return Promise.resolve('');
  if (thumbnailCache.has(filePath)) return Promise.resolve(thumbnailCache.get(filePath));
  if (thumbnailFailed.has(filePath)) return Promise.resolve('');
  if (!thumbnailPromises.has(filePath)) {
    const request = window.feige && typeof window.feige.imageThumbnail === 'function'
      ? window.feige.imageThumbnail(filePath)
      : Promise.resolve('');
    const promise = Promise.resolve(request)
      .then((dataUrl) => {
        const value = typeof dataUrl === 'string' ? dataUrl : '';
        if (value) thumbnailCache.set(filePath, value);
        else thumbnailFailed.add(filePath);
        return value;
      })
      .catch(() => {
        thumbnailFailed.add(filePath);
        return '';
      })
      .finally(() => {
        thumbnailPromises.delete(filePath);
      });
    thumbnailPromises.set(filePath, promise);
  }
  return thumbnailPromises.get(filePath);
}

function applyImageThumbnail(image, dataUrl) {
  if (!image || !dataUrl) return;
  image.src = dataUrl;
  image.classList.remove('image-thumb-lazy');
  delete image.dataset.imageThumbLoading;
}

function replaceWithThumbnailPlaceholder(image) {
  if (!image || !image.parentNode) return;
  const placeholder = document.createElement('div');
  placeholder.className = 'image-placeholder';
  const open = image.getAttribute('data-image-open');
  if (open) placeholder.setAttribute('data-image-open', open);
  placeholder.innerHTML = `<span class="ico">${icon('image', 30)}</span><small>${escapeHtml(t('image.error.thumbnailFailed'))}</small>`;
  image.replaceWith(placeholder);
}

function hydrateImageThumbnails(root = document) {
  if (!root || !document) return;
  const scope = root.querySelectorAll ? root : document;
  const images = [...scope.querySelectorAll('img[data-image-thumb]')];
  if (root.nodeType === 1 && root.matches && root.matches('img[data-image-thumb]')) {
    images.unshift(root);
  }
  for (const image of images) {
    if (!image.isConnected) continue;
    if (image.getAttribute('src')) continue;
    const filePath = image.dataset.imageThumb || '';
    if (!filePath || image.dataset.imageThumbLoading === '1') continue;
    const cached = thumbnailCache.get(filePath);
    if (cached) {
      applyImageThumbnail(image, cached);
      continue;
    }
    if (thumbnailFailed.has(filePath)) {
      replaceWithThumbnailPlaceholder(image);
      continue;
    }
    image.dataset.imageThumbLoading = '1';
    loadImageThumbnail(filePath).then((dataUrl) => {
      if (!image.isConnected) return;
      if (dataUrl) applyImageThumbnail(image, dataUrl);
      else replaceWithThumbnailPlaceholder(image);
    });
  }
}

function imageMessageHtml(message) {
  const status = imageStatus(message);
  const name = message.name || t('common.image');
  const size = Number(message.size) || (state.transfers.get(message.transferId)?.totalBytes) || 0;
  const thumb = typeof message.thumb === 'string' ? message.thumb : '';
  const source = imagePath(message);
  const lazySource = thumbnailSourceFor(message, status);
  const cached = lazySource ? thumbnailCache.get(lazySource) || '' : '';
  const displayThumb = thumb || cached;
  const canOpen = source || displayThumb;
  const openAttr = canOpen ? 'data-image-open="1"' : '';
  const active = status.state === 'active' || status.state === 'waiting';
  let imageTag;
  if (displayThumb) {
    imageTag = `<img src="${escapeHtml(displayThumb)}" alt="${escapeHtml(name)}" ${openAttr} loading="lazy" />`;
  } else if (lazySource && !thumbnailFailed.has(lazySource)) {
    imageTag = `<img class="image-thumb-lazy" data-image-thumb="${escapeHtml(lazySource)}" alt="${escapeHtml(name)}" ${openAttr} loading="lazy" />`;
  } else {
    const hint = lazySource
      ? t('image.error.thumbnailFailed')
      : (source ? t('image.placeholder.click') : t('image.placeholder.afterReceive'));
    imageTag = `<div class="image-placeholder" ${openAttr}><span class="ico">${icon('image', 30)}</span><small>${escapeHtml(hint)}</small></div>`;
  }
  return `
    <div class="image-msg" data-image-transfer="${escapeHtml(message.transferId || '')}" data-image-status="${escapeHtml(status.state)}">
      <div class="image-card ${status.error ? 'error' : ''}" ${openAttr}>
        ${imageTag}
        <div class="image-progress ${active ? '' : 'is-hidden'}" data-image-progress><i style="width:${status.percent}%"></i></div>
        <span class="image-state-badge ${status.error ? 'error' : ''}" data-image-badge>${escapeHtml(status.short)}</span>
      </div>
      <div class="image-info">
        <span class="image-info-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <span class="image-info-meta" data-image-meta>${escapeHtml(formatBytes(size))} · ${escapeHtml(status.label)}</span>
      </div>
    </div>`;
}

function updateImageCards(transfer) {
  if (!transfer || !transfer.id) return;
  const nodes = document.querySelectorAll(`[data-image-transfer="${CSS.escape(transfer.id)}"]`);
  for (const node of nodes) {
    const message = findMessageById(node.closest('[data-message-id]')?.dataset.messageId);
    if (!message) continue;
    const status = imageStatus(message);
    node.dataset.imageStatus = status.state;
    node.querySelector('.image-card')?.classList.toggle('error', status.error);
    const progress = node.querySelector('[data-image-progress]');
    if (progress) progress.classList.toggle('is-hidden', !(status.state === 'active' || status.state === 'waiting'));
    const bar = node.querySelector('[data-image-progress] i');
    if (bar) bar.style.width = `${status.percent}%`;
    const badge = node.querySelector('[data-image-badge]');
    if (badge) {
      badge.textContent = status.short;
      badge.classList.toggle('error', status.error);
    }
    const meta = node.querySelector('[data-image-meta]');
    if (meta) meta.textContent = `${formatBytes(Number(message.size) || transfer.totalBytes || 0)} · ${status.label}`;
    const source = imagePath(message) || '';
    const thumb = typeof message.thumb === 'string' ? message.thumb : '';
    const cached = source ? thumbnailCache.get(source) || '' : '';
    let image = node.querySelector('img[data-image-open], img[data-image-thumb]');
    if (status.state === 'done' && source) {
      node.querySelector('.image-card')?.setAttribute('data-image-open', '1');
      if (!image && !thumbnailFailed.has(source)) {
        const placeholder = node.querySelector('.image-placeholder');
        if (placeholder) {
          image = document.createElement('img');
          image.alt = message.name || t('common.image');
          image.loading = 'lazy';
          image.dataset.imageOpen = '1';
          image.dataset.imageThumb = source;
          image.className = 'image-thumb-lazy';
          placeholder.replaceWith(image);
        }
      }
      if (image) {
        image.setAttribute('data-image-open', '1');
        image.dataset.imageThumb = source;
      }
    }
    if (image) {
      const displayThumb = thumb || cached;
      if (displayThumb) applyImageThumbnail(image, displayThumb);
      else if (image.dataset.imageThumb) hydrateImageThumbnails(node);
    }
  }
}

let imageMenuElement = null;
let imageMenuCleanup = null;

function closeImageMenu() {
  if (imageMenuCleanup) {
    imageMenuCleanup();
    imageMenuCleanup = null;
  }
  if (imageMenuElement) {
    imageMenuElement.remove();
    imageMenuElement = null;
  }
}

async function saveImageMessage(message) {
  const source = imagePath(message);
  if (!source) {
    toast(t('image.error.originalMissing'), 'warn');
    return;
  }
  try {
    const saved = await window.feige.saveFileCopy({
      path: source,
      name: message.name || t('common.image'),
    });
    if (saved) toast(t('image.toast.saved'), 'success');
  } catch (error) {
    toast(error.message || t('image.error.saveCopy'), 'error');
  }
}

function openImageMenu(event, message) {
  closeImageMenu();
  const source = imagePath(message);
  const menu = document.createElement('div');
  menu.className = 'image-menu';
  menu.innerHTML = `
    <button data-image-save>${icon('download', 15)}<span>${t('image.action.saveCopy')}</span></button>
    ${source ? `<button data-image-folder>${icon('folder', 15)}<span>${t('image.action.showInFolder')}</span></button>` : ''}`;
  document.body.appendChild(menu);
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(event.clientY, window.innerHeight - height - 8))}px`;
  imageMenuElement = menu;

  const onPointer = (pointerEvent) => {
    if (!menu.contains(pointerEvent.target)) closeImageMenu();
  };
  const onKey = (keyEvent) => {
    if (keyEvent.key === 'Escape') closeImageMenu();
  };
  const onScroll = () => closeImageMenu();
  document.addEventListener('pointerdown', onPointer, true);
  document.addEventListener('keydown', onKey);
  window.addEventListener('blur', onScroll);
  window.addEventListener('scroll', onScroll, true);
  imageMenuCleanup = () => {
    document.removeEventListener('pointerdown', onPointer, true);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', onScroll);
    window.removeEventListener('scroll', onScroll, true);
  };

  menu.addEventListener('click', async (clickEvent) => {
    if (clickEvent.target.closest('[data-image-save]')) {
      closeImageMenu();
      await saveImageMessage(message);
    } else if (clickEvent.target.closest('[data-image-folder]')) {
      closeImageMenu();
      if (source) window.feige.showInFolder(source);
    }
  });
}

async function openImageLightbox(message) {
  if (!message || state.modal) return;
  const source = imagePath(message);
  const thumb = typeof message.thumb === 'string' ? message.thumb : '';
  const cachedThumb = source ? thumbnailCache.get(source) || '' : '';
  const initialThumb = thumb || cachedThumb;
  const status = imageStatus(message);
  if (message.direction === 'in' && status.state !== 'done' && !message.localPath) {
    toast(t(status.state === 'error' ? 'image.error.cannotOpenOriginal' : 'image.error.originalReceiving'), 'info');
    return;
  }
  if (!source && !initialThumb) {
    toast(t('image.error.incomplete'), 'warn');
    return;
  }
  state.modal = { type: 'image-view' };
  const title = message.name || t('common.image');
  dom.modalRoot.innerHTML = `
    <div class="image-view" data-modal-backdrop data-image-view>
      <button class="lightbox-close" data-close-modal title="${t('common.close')}">${icon('x', 20)}</button>
      <button class="lightbox-zoom" data-lightbox-zoom>${t('image.lightbox.actualSize')}</button>
      <div class="lightbox-frame" data-lightbox-frame>
        <img id="lightboxImage" src="${escapeHtml(initialThumb)}" alt="${escapeHtml(title)}" />
        <div class="lightbox-caption">
          <span>${escapeHtml(title)}</span>
          <span class="mono">${formatBytes(message.size || 0)}</span>
          <span class="lightbox-hint" id="lightboxHint">${source ? t('image.lightbox.loading') : t('image.lightbox.thumbnailOnly')}</span>
        </div>
      </div>
    </div>`;
  const view = dom.modalRoot.querySelector('.image-view');
  const image = dom.modalRoot.querySelector('#lightboxImage');
  const hint = dom.modalRoot.querySelector('#lightboxHint');
  const zoomButton = dom.modalRoot.querySelector('[data-lightbox-zoom]');
  const toggleActual = () => {
    const actual = view.classList.toggle('actual');
    zoomButton.textContent = t(actual ? 'image.lightbox.fitWindow' : 'image.lightbox.actualSize');
    view.scrollTop = 0;
    view.scrollLeft = 0;
  };
  image.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleActual();
  });
  zoomButton.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleActual();
  });
  if (source) {
    image.classList.add('loading');
    try {
      const full = await window.feige.readImage(source);
      if (image.isConnected) {
        image.src = full;
        image.classList.remove('loading');
        if (hint) hint.textContent = t('image.lightbox.toggleHint');
      }
    } catch (error) {
      image.classList.remove('loading');
      if (hint) hint.textContent = t('image.lightbox.loadFailedThumbnail');
      toast(error.message || t('image.error.loadOriginal'), 'warn');
    }
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(t('image.error.read')));
    reader.readAsDataURL(blob);
  });
}

function createImageThumbnail(dataUrl) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        let max = 420;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const scale = Math.min(1, max / Math.max(image.width || 1, image.height || 1));
          const width = Math.max(1, Math.round((image.width || 1) * scale));
          const height = Math.max(1, Math.round((image.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error(t('image.error.thumbnailFailed'));
          context.drawImage(image, 0, 0, width, height);
          const quality = [0.68, 0.56, 0.46][attempt];
          const thumb = canvas.toDataURL('image/webp', quality);
          if (thumb.length <= 26000) {
            resolve(thumb);
            return;
          }
          max = attempt === 0 ? 300 : 200;
        }
        resolve('');
      } catch {
        resolve(dataUrl.length <= 20000 ? dataUrl : '');
      }
    };
    image.onerror = () => resolve('');
    image.src = dataUrl;
  });
}

function openImagePreview(image) {
  if (!image || state.modal) return;
  const peer = activePeer();
  if (!peer || !peer.online) {
    toast(t('common.selectOnlinePeer'), 'warn');
    return;
  }
  if (!state.self.ready) {
    toast(t('common.networkNotReady'), 'warn');
    return;
  }
  state.modal = { type: 'image-preview' };
  dom.modalRoot.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop>
      <div class="modal image-send-modal" role="dialog" aria-modal="true" aria-label="${t('image.send')}">
        <div class="modal-head">
          <div>
            <h3>${t('image.send')}</h3>
            <p>${t('image.preview.to', { name: escapeHtml(peer.user) })}</p>
          </div>
          <button class="modal-close" data-close-modal title="${t('common.close')}">${icon('x', 17)}</button>
        </div>
        <div class="image-preview-box">
          <img src="${escapeHtml(image.preview)}" alt="${escapeHtml(image.name)}" />
        </div>
        <div class="image-preview-meta">
          <span class="image-preview-name" title="${escapeHtml(image.name)}">${escapeHtml(image.name)}</span>
          <span class="mono">${formatBytes(image.size)}</span>
        </div>
        <input class="input image-caption-input" id="imageCaption" maxlength="500" placeholder="${t('image.preview.caption')}" />
        <div class="image-preview-note">${icon('lock', 12)} ${t('image.preview.note')}</div>
        <div class="modal-actions">
          <button class="btn ghost" data-close-modal>${t('common.cancel')}</button>
          <button class="btn primary" id="imageSendBtn">${icon('send', 15)} ${t('image.send')}</button>
        </div>
      </div>
    </div>`;

  const sendButton = dom.modalRoot.querySelector('#imageSendBtn');
  const captionInput = dom.modalRoot.querySelector('#imageCaption');
  captionInput.focus();
  captionInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendButton.click();
    }
  });
  sendButton.addEventListener('click', async () => {
    sendButton.disabled = true;
    sendButton.textContent = t('image.preview.processing');
    try {
      const thumb = await createImageThumbnail(image.preview);
      await window.feige.sendImage({
        peerKey: peer.key,
        path: image.path,
        name: image.name,
        thumb,
        caption: captionInput.value.trim(),
      });
      closeModal();
      toast(t('image.toast.sending'), 'success');
    } catch (error) {
      sendButton.disabled = false;
      sendButton.innerHTML = `${icon('send', 15)} ${t('image.send')}`;
      toast(error.message || t('image.error.sendFailed'), 'error');
    }
  });
}

async function chooseImageForActive() {
  if (!state.self.online) {
    toast(t('image.offline'), 'warn');
    return;
  }
  const peer = activePeer();
  if (!peer || !peer.online) {
    toast(t('common.selectOnlinePeer'), 'warn');
    return;
  }
  try {
    const image = await window.feige.pickImage();
    if (image) openImagePreview(image);
  } catch (error) {
    toast(error.message || t('image.error.select'), 'error');
  }
}

async function handleImagePaste(event) {
  if (!state.active || state.modal || !state.self.ready) return;
  if (!state.self.online) {
    toast(t('image.offline'), 'warn');
    return;
  }
  const items = [...(event.clipboardData?.items || [])];
  const imageItem = items.find((item) => item.type && item.type.startsWith('image/'));
  if (!imageItem) return;
  const peer = activePeer();
  if (!peer || !peer.online) return;
  event.preventDefault();
  try {
    const file = imageItem.getAsFile();
    if (!file) throw new Error(t('image.error.clipboardEmpty'));
    const dataUrl = await blobToDataUrl(file);
    const image = await window.feige.savePastedImage({
      dataUrl,
      name: file.name || t('image.defaultPastedName'),
    });
    openImagePreview(image);
  } catch (error) {
    toast(error.message || t('image.error.clipboardRead'), 'error');
  }
}

export { imagePath, imageStatus, imageMessageHtml, updateImageCards, hydrateImageThumbnails, closeImageMenu, saveImageMessage, openImageMenu, openImageLightbox, blobToDataUrl, createImageThumbnail, openImagePreview, chooseImageForActive, handleImagePaste };

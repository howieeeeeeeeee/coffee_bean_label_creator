import { $, t, modal, button, download, esc, dialog } from './core.js'

export function mailHint() {
  return `<small class="mail-hint">${t('要寄送電子郵件，在 iPhone 點「分享」，再選「郵件」。',
    'To email the file on iPhone, tap Share, then Mail.')}</small>`
}

export async function shareSticker(blob, name) {
  const file = new File([blob],name,{type:blob.type})
  const payload = {files:[file]}
  const supported = !!navigator.share && (!navigator.canShare || navigator.canShare(payload))
  if (supported) {
    try {
      await navigator.share(payload)
      return true
    } catch (error) {
      if (error.name === 'AbortError') return false
    }
  }
  // A slow render can outlast iOS's tap permission. Keep the finished file so a
  // second tap can open the native sheet synchronously, without rendering again.
  const fallback = t('請下載檔案，再從「檔案」分享或加到電子郵件附件。','Download the file, then share it from Files or attach it to an email.')
  modal(t('分享標籤','Share labels'),`
    <p>${esc(name)}</p>
    ${supported ? mailHint() : `<p>${fallback}</p>`}
    <div class="actions">
      ${button('file-download','download',t('下載','Download'),supported ? '' : 'primary')}
      ${supported ? button('file-share','share',t('分享','Share'),'primary') : ''}
    </div>`)
  return new Promise(resolve => {
    let sent = false
    dialog.addEventListener('close',()=>resolve(sent),{once:true})
    $('[data-action=file-download]',dialog).onclick = event => {
      event.stopPropagation()
      download(blob,name)
      sent = true
      dialog.close()
    }
    if (supported) $('[data-action=file-share]',dialog).onclick = async event => {
      event.stopPropagation()
      try {
        await navigator.share(payload)
        sent = true
        dialog.close()
      } catch (error) {
        if (error.name !== 'AbortError') $('.form-error',dialog).textContent = fallback
      }
    }
  })
}

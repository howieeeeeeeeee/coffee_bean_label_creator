import { icon } from './icons.js'

export const $ = (selector, parent = document) => parent.querySelector(selector)
export const config = JSON.parse($('#config').textContent)
export const ui = {
  lang: localStorage.getItem('lang') === 'en' ? 'en' : 'zh',
  data: null, revision: -1, busy: false, tab: 'beans',
  beanId: '', labelId: '', date: '', query: '', origin: '',
  sheet: { stock: {...config.stock}, items: [] }, page: 0, manual: false, stockDirty: false, stockOpen: false,
  menu: null, menuDirty: false, copyFrom: '', maps: {},
}
export const t = (zh, en) => ui.lang === 'en' ? en : zh
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
export const id = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
  byte => byte.toString(16).padStart(2,'0')).join('')
export const today = () => {
  const date = new Date()
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0,10)
}
export const origin = key => t(key, config.origins[key][0])
export const price = value => value == null ? '—' : 'NT$' + value
export const bean = key => pendingBeans.get(key) || ui.data.beans.find(b => b.id === key)
export const button = (action, symbol, label, kind = '', extra = '') =>
  `<button type="button" data-action="${action}" class="${kind}" ${extra}>${symbol ? icon(symbol) : ''}${esc(label)}</button>`
export const tool = (action, symbol, label, extra = '') =>
  button(action, symbol, '', 'tool', `aria-label="${esc(label)}" title="${esc(label)}" ${extra}`)
export const empty = (message, action = '') => `<div class="empty">${esc(message)}${action}</div>`
export const dialog = $('dialog')
dialog.addEventListener('close', () => {
  const live = $('#toast')
  if (live) document.body.append(live)
})
export function modal(title, body, style = '') {
  document.body.append($('#toast'))
  dialog.className = style
  dialog.innerHTML = `<div class="dialog-head"><h2>${esc(title)}</h2>${tool('close','close',t('關閉','Close'))}</div>
    ${body}<div class="form-error" role="alert"></div>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
let toastTimer
export function toast(message) {
  clearTimeout(toastTimer)
  const live = $('#toast')
  if (dialog.open) dialog.append(live)
  else document.body.append(live)
  live.textContent = message
  toastTimer = setTimeout(() => { live.textContent = ''; document.body.append(live) }, 3200)
}
const errors = {
  expired: ['此版本已過期，請重新開啟版本紀錄。','This version has expired. Reopen version history.'],
  invalid: ['請檢查欄位或備份檔格式。','Check the fields or the format of your backup.'],
  size: ['資料量超過 1.9 MB。','Workspace exceeds 1.9 MB.'],
  database: ['無法讀取豆庫，請稍後重試。','Could not access the shared library. Please try again.'],
  configuration: ['請檢查資料庫設定。','Check your database settings.'],
  conflict: ['其他人已更新資料，請重新載入後再編輯。','Someone else saved changes. Reload before editing.'],
  layout: ['標籤超出 A4 範圍，請調整尺寸或間距。','Labels extend beyond A4. Adjust the size or spacing.'],
  quantity: ['請檢查數量，最多 1,000 枚。','Check quantities. Maximum 1,000 labels.'],
}
export function problem(error) {
  if (error.name === 'AbortError') return
  const message = t(...(errors[error.message] || ['操作失敗，請再試一次。','Could not complete this action. Try again.']))
  if (dialog.open) $('.form-error', dialog).textContent = message
  else toast(message)
  if (!ui.data || error.message === 'conflict') showReload(message)
}
export function showReload(text = t('有其他人更新了資料。','Someone else saved changes.')) {
  $('#notice').innerHTML = `${esc(text)} ${button('reload','rotate',t('重新載入','Reload'))}`
}
export async function api(path, body, method = 'POST', signal) {
  if (/^(label\.png|menu\.png|sheet\.pdf)/.test(path)) {
    const {render} = await import('./artwork.js')
    return render(path, body, config, ui.maps, signal)
  }
  const json = body && JSON.stringify(body)
  // A small save can finish even if a phone backgrounds this page.
  const keepalive = method === 'PUT' && json.length < 16000
  const response = await fetch('/api/' + path, body ?
    {method, signal, keepalive, headers:{'Content-Type':'application/json'}, body:json} : {signal})
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.error || 'failed')
  }
  if (response.status === 204) return null
  return response.headers.get('Content-Type').includes('application/json') ? response.json() : response.blob()
}
async function write(update) {
  const data = structuredClone(ui.data)
  update(data)
  const result = await api('workspace', {revision:ui.revision, data}, 'PUT')
  ui.revision = result.revision
  ui.data = result.data
  $('#notice').replaceChildren()
}

export async function save(update) {
  if (ui.busy) throw new Error('busy')
  ui.busy = true
  try {
    if (ui.menuDirty) await flushMenu()
    await write(update)
  } finally {
    ui.busy = false
  }
}

// Keep menu editing responsive while one revision is being written. A newer
// edit is folded into the next write, never replaced by an older response.
const pendingBeans = new Map()
let pendingMenu = null
let menuEdit = 0
let menuError = null

export function menuStatus() {
  if (menuError) {
    const retry = menuError === 'conflict'
      ? button('reload','',t('重新載入','Reload'),'plain')
      : button('retry-menu','',t('重試','Retry'),'plain')
    return `<span class="error">${t('未儲存','Unsaved')}</span> ${retry}`
  }
  if (ui.menuDirty || ui.typingPrice) return t('儲存中…','Saving…')
  return ui.data.menus.some(m=>m.month===ui.menu?.month)
    ? t('已儲存','Saved') : t('自動儲存','Autosave on')
}
export function showMenuStatus() {
  for (const el of document.querySelectorAll('[data-menu-status]')) el.innerHTML = menuStatus()
}

export function storeMonth(data,menu) {
  data.menus = [menu,...data.menus.filter(m=>m.month!==menu.month)]
}

async function savePendingMenu() {
  while (ui.menuDirty) {
    const edit = menuEdit
    const snapshot = structuredClone(ui.menu)
    const beans = new Map(pendingBeans)
    await write(data=>{
      storeMonth(data,snapshot)
      if (beans.size) data.beans = data.beans.map(b=>beans.get(b.id) || b)
    })
    for (const [id,profile] of beans) {
      if (pendingBeans.get(id) === profile) pendingBeans.delete(id)
    }
    ui.menuDirty = edit !== menuEdit
  }
}

export function flushMenu() {
  if (pendingMenu) return pendingMenu
  if (!ui.menuDirty) return Promise.resolve()
  menuError = null
  showMenuStatus()
  pendingMenu = savePendingMenu().catch(error=>{
    menuError = error.message || 'database'
    throw error
  }).finally(()=>{
    pendingMenu = null
    showMenuStatus()
    if (!menuError && dialog.open && dialog.matches('.order-dialog,.price-dialog')) {
      $('.form-error',dialog).textContent = ''
    }
  })
  return pendingMenu
}

export function menuChanged(profile) {
  if (profile) pendingBeans.set(profile.id,profile)
  menuEdit++
  ui.menuDirty = true
  if (!pendingMenu) flushMenu().catch(problem)
}
window.addEventListener('online',()=>{
  if (ui.menuDirty && menuError !== 'conflict') flushMenu().catch(problem)
})

export function download(blob, name) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function canShare() {
  return navigator.canShare?.({files:[new File(['png'], 'test.png', {type:'image/png'})]})
}
export async function share(blob, name) {
  const file = new File([blob], name, {type:blob.type})
  try {
    if (navigator.canShare?.({files:[file]})) return await navigator.share({files:[file]})
  } catch (error) {
    if (error.name === 'AbortError') return
  }
  download(blob,name)
}
const previews = new WeakMap()
export async function preview(img, type, data, rotated = false) {
  previews.get(img)?.abort()
  const controller = new AbortController()
  previews.set(img, controller)
  img.classList.add('pending')
  try {
    const image = await api(type + '.png?preview=1' + (rotated ? '&rotate=1' : ''), data, 'POST', controller.signal)
    if (!img.isConnected || controller.signal.aborted) return
    const url = URL.createObjectURL(image)
    img.onload = () => { URL.revokeObjectURL(url); img.classList.remove('pending') }
    img.src = url
  } catch (e) {
    if (!controller.signal.aborted && img.isConnected) problem(e)
  }
}

export function orderedBeans() {
  const month = today().slice(0,7)
  const recent = ui.data.menus.filter(m => m.month <= month).sort((a,b) => b.month.localeCompare(a.month))
  const rank = new Map()
  for (const [index, menu] of recent.entries()) {
    for (const item of menu.items) if (!rank.has(item.id)) rank.set(item.id, index)
  }
  // An added profile stays above previous picks until it first appears on a menu.
  const priority = b => rank.get(b.id) ?? -1
  return ui.data.beans.map(b=>pendingBeans.get(b.id) || b).sort((a,b) => priority(a) - priority(b))
}

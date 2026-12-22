import { $, ui, t, esc, config, bean, orderedBeans, today, origin, price, modal,
  download, share, canShare, api, button, tool, empty, preview, menuStatus, menuChanged, flushMenu } from './core.js'
import { addButton } from './beans.js'
import { icon } from './icons.js'
import { orderedMenu, regionOf } from './menu-order.js'

export function openMonth(month = today().slice(0,7)) {
  const history = ui.data.menus
  const current = history.find(m => m.month === month)
  const previous = history.filter(m => m.month < month).sort((a,b) => b.month.localeCompare(a.month))[0]
  ui.copyFrom = !current && previous ? previous.month : ''
  ui.menuDirty = false
  ui.menu = current ? structuredClone(current) : {month, items:(previous?.items || []).map(item =>
    ({...(bean(item.id) || item), new:false}))}
  if (!current && previous?.customOrder) ui.menu.customOrder = true
  // Keep unchecked rows in this editor only. The menu snapshot contains checked beans.
  ui.menuRows = [...orderedMenu(ui.menu,config)]
}

export function monthBy(delta) {
  const [year, month] = ui.menu.month.split('-').map(Number)
  return new Date(Date.UTC(year,month - 1 + delta,1)).toISOString().slice(0,7)
}

function monthHeading(month) {
  const [y,m] = month.split('-')
  return t(`${y} 年 ${Number(m)} 月`,new Date(+y,+m-1).toLocaleDateString('en-US',{month:'long',year:'numeric'}))
}
export function monthPicker() {
  const month = ui.menu.month
  modal(t('選擇月份','Choose month'), `<form id="month-form">
    <label>${t('年 / 月','Year / month')}<input name="month" required type="month" value="${month}"
      min="1900-01" max="9999-12" pattern="[0-9]{4}-(0[1-9]|1[0-2])"></label>
    <div class="actions end"><button class="primary">${t('開啟豆單','Open menu')}</button></div></form>
    <h3>${t('已儲存的豆單','Saved menus')}</h3><div class="saved-list">
    ${[...ui.data.menus].sort((a,b)=>b.month.localeCompare(a.month)).map(m=>
      button('month','',monthHeading(m.month) + t(` · ${m.items.length} 款`,` · ${m.items.length} beans`),'wide',`data-month="${m.month}"`)).join('')}</div>`)
}

export function menuPage() {
  if (!ui.menu) openMonth()
  const {month,items} = ui.menu
  const disabled = items.length ? '' : 'disabled'
  const changed = items.some(item => {
    const {new:flag, ...snapshot} = item
    return bean(item.id) && Object.keys(snapshot).some(k => k !== 'cost' && snapshot[k] !== bean(item.id)[k])
  })
  const selected = new Map(items.map(b => [b.id,b]))
  ui.menuRows = orderedMenu({...ui.menu, items:ui.menuRows.map(b=>selected.get(b.id) || b)},config)
  const visible = new Set(ui.menuRows.map(b=>b.id))
  const available = orderedBeans().filter(b => !visible.has(b.id))
  const row = (b, inList) => {
    const title = esc(b.name)
    const attrs = `data-id="${b.id}"`
    const checked = selected.has(b.id)
    return `<div class="menu-row">
      <label class="menu-add">
        <input type="checkbox" data-select="${b.id}" ${checked ? 'checked' : ''} ${!checked && items.length === 10 ? 'disabled' : ''}>
        <strong>${title}</strong>
        <span class="menu-notes"><small>${[origin(b.origin),b.process,b.roast].filter(Boolean).map(part=>`<span>${esc(part)}</span>`).join(' · ')}</small>
        <small>${esc(b.flavor)}</small></span></label>
      <button type="button" class="prices" data-action="price" ${attrs} aria-label="${t('調整售價','Change prices')} ${title}">
        ${price(b.price)}<small>${price(b.drip)}</small></button>
      ${inList ? button('new-flag','',t('新品','New'), 'new-flag', `${attrs} ${checked?'':'disabled'} aria-pressed="${b.new}" aria-label="${t('標示新品','Mark as new')} ${title}"`) : ''}
      ${tool('edit','edit',t('編輯 ','Edit ') + b.name,attrs)}
    </div>`
  }
  return `<div class="heading"><h1>${t('每月豆單','Monthly menu')}</h1>
    <div class="month-controls">${tool('prev-month','prev',t('上個月','Previous month'))}
      ${button('pick-month','menu',monthHeading(month),'month')}
      ${tool('next-month','next',t('下個月','Next month'))}</div></div>
    <div class="columns menu-columns">
      <section class="list-pane">
        <div class="section-head split"><h2>${t('本月豆款','On the menu')} <span class="count">${items.length} / 10</span></h2>
          ${addButton()}</div>
        ${ui.copyFrom ? `<p class="hint">${t(`已帶入 ${ui.copyFrom} 的豆款，可勾選調整。`,`Started from ${ui.copyFrom}. Select this month’s beans below.`)}</p>` : ''}
        ${changed ? button('refresh-menu','rotate',t('套用豆庫最新資料','Use latest bean details'),'wide') : ''}
        <div class="surface"><div class="menu-key split"><span>${t('半磅豆包 / 十入濾掛','½ lb beans / 10 drip bags')} · ${t('點價格編輯','Tap price to edit')}</span>
          ${items.length > 1 ? button('reorder','sort',t('排序','Reorder'),'plain') : ''}</div>
          ${ui.menuRows.map(b => row(b,true)).join('') || empty(t('從下方勾選本月豆款','Choose beans below'))}</div>
        ${available.length ? `<h2 class="section-head">${t('其他豆款','Other beans')}</h2>
          <div class="surface">${available.map(b => row(b,false)).join('')}</div>` : ''}
      </section>
      <aside class="surface menu-proof">
        <div class="split proof-head"><h2>${t('豆單預覽','Menu preview')}</h2>
          ${items.length ? button('zoom-menu','expand',t('放大','Zoom'),'plain zoom-menu') : ''}</div>
        <div class="poster">${items.length ? `<img id="menu-image" data-action="zoom-menu" alt="${month}">`
          : empty(t('選擇豆款後即可預覽','Select a bean to preview'))}</div>
        <div class="menu-output"><div class="actions">
          ${button('menu-png','download',t('下載 PNG','Download PNG'),'primary',disabled)}
          ${canShare() ? button('share-menu','share',t('分享','Share'),'share-button',disabled) : ''}
        </div><small data-menu-status role="status">${menuStatus()}</small></div>
      </aside></div>`
}
export function previewMenu() {
  if ($('#menu-image')) preview($('#menu-image'),'menu',ui.menu)
}
export function toggleMenu(key,checked) {
  const active = new Set(ui.menu.items.map(b=>b.id))
  if (checked) {
    if (active.size >= 10) return
    if (!ui.menuRows.some(b=>b.id === key)) {
      const b = {...bean(key),new:false}
      const last = ui.menuRows.findLastIndex(row => regionOf(row,config) === regionOf(b,config))
      ui.menuRows.splice(last < 0 ? ui.menuRows.length : last + 1,0,b)
    }
    active.add(key)
  } else {
    active.delete(key)
  }
  ui.menu.items = ui.menuRows.filter(b=>active.has(b.id))
  menuChanged()
}
export async function exportMenu(action) {
  const menu = structuredClone(ui.menu)
  if (!ui.menuDirty && !ui.data.menus.some(m=>m.month===menu.month)) menuChanged()
  await flushMenu()
  const image = await api('menu.png',menu)
  const name = `${menu.month}-menu.png`
  if (action === 'share-menu') await share(image,name)
  else download(image,name)
}

export function reorderMenu(render) {
  const items = orderedMenu(ui.menu,config)
  modal(t('調整豆單順序','Reorder menu'), `
    <ol id="order-list">${items.map((b,i)=>`
      <li data-row="${i}" data-region="${regionOf(b,config)}">
        <span class="grip" aria-hidden="true">${icon('grip')}</span>
        <div><strong>${esc(b.name)}</strong><small>${esc([origin(b.origin),b.process].filter(Boolean).join(' · '))}</small></div>
        <button class="tool" data-move="-1" aria-label="${esc(t('上移 ','Move up ') + b.name)}">${icon('up')}</button>
        <button class="tool" data-move="1" aria-label="${esc(t('下移 ','Move down ') + b.name)}">${icon('arrow')}</button>
      </li>`).join('')}</ol>
    <small id="order-hint">${t('拖曳左側把手或點箭頭，調整同一洲內的順序。','Drag the handles or tap the arrows to reorder within a continent.')}</small>
    <small data-menu-status role="status">${menuStatus()}</small>
    <div class="actions">
      <button id="group-region">${t('依產區分組','Group by region')}</button>
      ${button('close','check',t('完成','Done'),'primary')}
    </div>`,'order-dialog')
  const list = $('#order-list')
  const rows = () => Array.from(list.children)
  const commit = () => {
    const ordered = rows().map(row=>items[row.dataset.row])
    if (ordered.every((b,i)=>b.id===ui.menu.items[i].id)) return
    const active = new Set(ordered.map(b=>b.id))
    let i = 0
    ui.menuRows = ui.menuRows.map(b=>active.has(b.id) ? ordered[i++] : b)
    ui.menu.items = ordered
    ui.menu.customOrder = true
    menuChanged()
    render()
  }
  const sameRegion = (row,other) => row.dataset.region === other?.dataset.region
  const update = () => {
    for (const row of rows()) {
      const first = !sameRegion(row,row.previousElementSibling)
      const last = !sameRegion(row,row.nextElementSibling)
      row.classList.toggle('region-start',first)
      row.querySelector('[data-move="-1"]').disabled = first
      row.querySelector('[data-move="1"]').disabled = last
      row.querySelector('.grip').classList.toggle('fixed',first && last)
    }
  }
  list.onclick = e => {
    const btn = e.target.closest('[data-move]')
    if (!btn || btn.disabled || ui.busy) return
    const row = btn.closest('li')
    if (btn.dataset.move === '-1') row.previousElementSibling?.before(row)
    else row.nextElementSibling?.after(row)
    update()
    commit()
    const focus = btn.disabled ? row.querySelector('button:enabled') : btn
    focus.focus({preventScroll:true})
    row.scrollIntoView({block:'nearest'})
  }
  // Capture on the list so moving a row never interrupts a touch drag.
  list.onpointerdown = e => {
    if (!e.isPrimary || e.button || !e.target.closest('.grip:not(.fixed)') || ui.busy) return
    e.preventDefault()
    const row = e.target.closest('li')
    const original = rows()
    let first = row, last = row
    while (sameRegion(row,first.previousElementSibling)) first = first.previousElementSibling
    while (sameRegion(row,last.nextElementSibling)) last = last.nextElementSibling
    const neighbors = original.slice(original.indexOf(first),original.indexOf(last)+1).filter(b=>b!==row)
    const boundary = last.nextElementSibling
    list.setPointerCapture(e.pointerId)
    row.classList.add('moving')
    let y = e.clientY, frame
    const move = () => {
      const bounds = list.getBoundingClientRect()
      const speed = y < bounds.top+30 ? -7 : y > bounds.bottom-30 ? 7 : 0
      list.scrollTop += speed
      const next = neighbors.find(other => {
        const rect = other.getBoundingClientRect()
        return y < rect.top + rect.height/2
      }) || boundary
      if (next !== row.nextElementSibling) {
        list.insertBefore(row,next)
        update()
      }
      if (speed) frame = requestAnimationFrame(move)
    }
    list.onpointermove = event => {
      if (event.pointerId !== e.pointerId) return
      y = event.clientY
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(move)
    }
    list.onlostpointercapture = list.onpointercancel = event => {
      if (event.pointerId !== e.pointerId) return
      cancelAnimationFrame(frame)
      if (event.type === 'pointercancel') list.append(...original)
      row.classList.remove('moving')
      list.onpointermove = list.onlostpointercapture = list.onpointercancel = null
      update()
      if (event.type !== 'pointercancel') commit()
    }
  }
  $('#group-region').onclick = () => {
    if (ui.busy) return
    const regions = Object.keys(config.regions)
    const rank = row => regions.indexOf(regionOf(items[row.dataset.row],config))
    list.append(...rows().sort((a,b)=>rank(a)-rank(b)))
    update()
    commit()
  }
  update()
}

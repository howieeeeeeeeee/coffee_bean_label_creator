import { mailHint, shareSticker } from './sticker-share.js'
import { $, ui, config, t, esc, origin, price, orderedBeans, tool, button, bean,
  empty, modal, dialog, save, id, today, toast, preview, download, api,
  menuStatus, menuChanged, storeMonth } from './core.js'
import { icon } from './icons.js'

const historyMode = () => ui.tab === 'labels' && !!ui.labelId
export function selected() {
  if (historyMode()) {
    const item = ui.data.labels.find(item => item.id === ui.labelId)
    return ui.printPreview ? {...item,date:ui.printPreview.date} : item
  }
  const b = bean(ui.beanId)
  return b && {bean:b, date:ui.date}
}
export const labelName = item => `${item.bean.name}${item.date ? ' · ' + item.date : ''}`
export const addButton = () => button('add','',t('新增豆款','Add bean'),'primary')
function options(selected = '衣索比亞') {
  return Object.keys(config.origins).map(key =>
    `<option value="${key}" ${selected === key ? 'selected' : ''}>${origin(key)}</option>`).join('')
}

export function library() {
  const records = ui.data.beans
  return `<div class="heading"><h1>${t('咖啡豆庫','Bean library')}
    <span class="count">${records.length}</span></h1>
    ${addButton()}</div>
    ${!records.length ? empty(t('新增第一款咖啡豆。','Add your first coffee.')) :
    `<section class="list-pane">
      <div class="filters">
        <label class="search">${icon('search')}<input type="search" id="search"
          aria-label="${t('搜尋','Search')}" value="${esc(ui.query)}" placeholder="${t('搜尋豆名、產地或風味','Search beans, origins or flavors')}"></label>
        <label class="origin-filter"><select id="origin" aria-label="${t('產地篩選','Filter by origin')}">
        <option value="">${t('所有產地','All origins')}</option>${options(ui.origin)}</select></label>
      </div><div id="rows" class="surface"></div></section>`}`
}
function matching() {
  const q = ui.query.toLowerCase().trim()
  return orderedBeans().filter(b => {
    return (!ui.origin || b.origin === ui.origin) &&
      [b.name, b.english, b.flavor, b.origin, config.origins[b.origin][0], b.process, b.roast]
        .join(' ').toLowerCase().includes(q)
  })
}
export function renderRows() {
  if (!$('#rows')) return
  const items = matching()
  const header = `<div class="entry table-head"><span>${t('豆款 / 產地','Coffee / origin')}</span>
    <span class="roast">${t('烘焙度','Roast')}</span>
    <span class="notes">${t('風味描述','Flavor notes')}</span>
    <span>${t('半磅豆包','½ lb')}</span><span>${t('十入濾掛','10 drip bags')}</span>
    <span>${t('操作','Actions')}</span></div>`
  const rows = items.map(b => {
    const desc = [origin(b.origin), b.process].filter(Boolean).join(' · ')
    const cost = b.cost == null ? '' : `<small class="green-cost">${t('生豆','Green')} ${price(b.cost.toLocaleString('zh-TW'))}${t('／公斤','/kg')}</small>`
    const attrs = `data-id="${b.id}"`
    const quick = `data-action="price" ${attrs}`
    const adjust = esc(t('調整售價 ','Adjust prices for ') + b.name)
    return `<div class="entry row">
      <div class="identity"><strong>${esc(b.name)}</strong>
        <div class="bean-info"><small>${esc(desc)}${b.roast ? `<span class="phone-only"> · ${esc(b.roast)}</span>` : ''}</small>${cost}</div>
      </div>
      <span class="roast">${esc(b.roast) || '—'}</span>
      <span class="notes">${esc(b.flavor) || '—'}</span>
      <button class="amount" ${quick} aria-label="${adjust} · ${t('半磅','½ lb')} ${price(b.price)} · ${t('十入','10 drip')} ${price(b.drip)}">
        <span class="phone-only">${t('半磅','½ lb')} </span>${price(b.price)}
        <small class="phone-only">${t('十入','10 drip')} ${price(b.drip)}</small>
      </button>
      <button class="amount drip" ${quick} aria-label="${adjust} · ${t('十入','10 drip')} ${price(b.drip)}">${price(b.drip)}</button>
      <div class="bean-tools">
        ${tool('edit','edit',t('編輯豆款 ','Edit bean ') + b.name,attrs)}
        ${tool('make-label','label',t('製作標籤 ','Label for ') + b.name,attrs)}
      </div>
    </div>`
  }).join('')
  $('#rows').innerHTML = rows ? header + rows : empty(t('找不到符合的豆款','No matching beans'))
}

export function labelPreview() {
  const item = selected()
  if (!item) return
  const b = item.bean
  const past = historyMode()
  const title = t('標籤預覽','Label preview')
  const content = `<div class="photo">
    <img id="label-image" alt="${esc(b.name)}" data-action="zoom-label">
    ${button('zoom-label','expand',t('放大','Zoom'),'zoom-button')}</div>
    <div class="details">
      <div class="split"><h3>${esc(b.name)}</h3>
        ${!past ? tool('edit','edit',t('編輯豆款','Edit bean'),`data-id="${b.id}"`) : ''}</div>
      <p>${esc([b.roast,b.flavor].filter(Boolean).join('  /  '))}</p>
      <label class="date">${t('烘焙日期','Roast date')}<input type="date" id="date" value="${esc(item.date)}" ${past ? 'readonly' : ''}></label>
      <div class="actions">
        ${button('png','download',t('下載 PNG','Download PNG'),'primary')}
        ${button('rotated','rotate','90°','rotate', 'aria-label="'+t('下載旋轉 90° 的 PNG','Download rotated PNG')+'"')}
        ${!past ? tool('save-label','save',t('儲存標籤','Save label')) : ''}
      </div>
      <div class="actions sticker-actions">
        ${button('queue','grid',t('加入列印清單','Add to print list'),'plain')}
        ${button('share-label','share',t('分享','Share'),'plain share-button')}
      </div>
      ${mailHint()}
    </div>`
  modal(title, content, 'label-dialog')
  preview($('#label-image', dialog), 'label', item)
}

function fields(b, kind) {
  const quick = kind === 'price'
  const auto = quick && ui.tab === 'menu'
  function input(key, label, max, type = 'text', extra = '') {
    return `<label>${label}<input type="${type}" name="${key}" value="${esc(b[key])}"
      maxlength="${max}" ${extra}></label>`
  }
  const priceField = (key, label) => input(key, label, 5, 'number','min="0" max="99999" inputmode="numeric"')
  const details = `
    ${input('name',t('咖啡豆名稱','Coffee name'),36,'text','required pattern=".*\\S.*"')}
    <label>${t('產地','Origin')}<select name="origin">${options(b.origin)}</select></label>
    ${input('process',t('處理法','Process'),25)}
    ${input('roast',t('烘焙度','Roast'),18,'text','list="roasts-'+kind+'"')}
    <datalist id="roasts-${kind}">${t(['淺焙','淺中焙','中焙','中深焙','深焙'],['Light','Medium light','Medium','Medium dark','Dark']).map(v=>`<option>${v}</option>`).join('')}</datalist>`
  const privateFields = `
    <div class="full">${input('english',t('英文名稱（選填）','English name (optional)'),65)}</div>
    <div class="full cost">${input('cost',t('生豆成本（NT$ / 公斤，選填）','Green bean cost (NT$ / kg, optional)'),9,
      'number','min="0" max="999999" step="0.01" inputmode="decimal"')}
      <small>${t('僅供內部記錄，不會印在標籤或豆單上。','For internal use only. Omitted from labels and menus.')}</small></div>`
  return `<form class="bean-form ${kind}" data-id="${b.id || ''}" ${auto?'data-menu-price':''}>
    <div class="fields">
      ${quick ? '' : details}
      ${priceField('price',t('半磅豆包（NT$）','½ lb beans (NT$)'))}
      ${priceField('drip',t('十入濾掛（NT$）','10 drip bags (NT$)'))}
      <div class="full">${input('flavor',t('風味描述','Flavor notes'),80)}</div>
      ${quick ? '' : privateFields}
    </div>
    <div class="actions end">
    ${auto ? `<small data-menu-status role="status">${menuStatus()}</small>` : button('close','',t('取消','Cancel'))}
    <button class="primary">${auto ? t('完成','Done') : quick ? t('儲存變更','Save changes') : t('儲存豆款','Save bean')}</button></div>
  </form>`
}
export function editor(key, quick = false) {
  const b = bean(key) || {}
  if (quick) {
    modal(b.name, `<p class="hint">${esc([origin(b.origin),b.process,b.roast].filter(Boolean).join(' · '))}</p>${fields(b,'price')}`,'price-dialog')
    return
  }
  modal(key ? t('編輯豆款','Edit bean') : t('新增豆款','Add bean'), fields(b,'complete'))
}

// Save only the three quick-edit fields. Other details on an old menu stay historical.
export function updateMenuPrice(form) {
  if (!form.checkValidity()) return false
  const current = bean(form.dataset.id)
  const changes = Object.fromEntries(new FormData(form))
  for (const key of ['price','drip']) changes[key] = changes[key] === '' ? null : Number(changes[key])
  changes.flavor = changes.flavor.trim()
  if (Object.keys(changes).every(key=>changes[key]===current[key])) return false
  const item = ui.menuRows.find(row=>row.id === current.id)
  if (item) Object.assign(item,changes)
  menuChanged({...current,...changes})
  return true
}

export async function submitBean(form) {
  const original = bean(form.dataset.id)
  const b = {...original, ...Object.fromEntries(new FormData(form))}
  b.id = form.dataset.id || id()
  for (const key of ['price','drip','cost']) b[key] = b[key] === '' || b[key] == null ? null : Number(b[key])
  const selected = ui.menu?.items.find(row=>row.id===b.id)
  const updateMonth = selected && (ui.tab==='menu' || ui.menu.month===today().slice(0,7))
  await save(data => {
    const index = data.beans.findIndex(row => row.id === b.id)
    if (index < 0) data.beans.unshift(b)
    else data.beans[index] = b
    if (updateMonth) {
      const menu = structuredClone(ui.menu)
      Object.assign(menu.items.find(row=>row.id===b.id),b)
      storeMonth(data,menu)
    }
  })
  ui.beanId = b.id
  if (!form.dataset.id || !matching().some(item => item.id === b.id)) ui.origin = ui.query = ''
  if (ui.menu) {
    if (updateMonth) {
      Object.assign(selected,bean(b.id))
      ui.copyFrom = ''
    } else if (!selected) {
      const paused = ui.menuRows.find(row=>row.id === b.id)
      if (paused) Object.assign(paused,bean(b.id))
    }
  }
  if (dialog.open) dialog.close()
  toast(t('豆款已儲存','Bean saved'))
}
export async function keepLabel(item) {
  const same = ui.data.labels.find(p => JSON.stringify(p.bean) === JSON.stringify(item.bean) && p.date === item.date)
  if (same) return
  await save(data => data.labels.unshift({bean:item.bean, date:item.date, id:id(), saved:new Date().toISOString()}))
}
export async function exportLabel(action, key) {
  const item = key ? ui.data.labels.find(row => row.id === key) : selected()
  const rotate = action === 'rotated'
  const blob = await api('label.png' + (rotate ? '?rotate=1' : ''), item)
  const name = labelName(item) + (rotate ? '_90' : '') + '.png'
  if (action === 'share-label') {
    if (!await shareSticker(blob,name)) return
  } else download(blob,name)
  if (!key && !item.saved) await keepLabel(item)
}

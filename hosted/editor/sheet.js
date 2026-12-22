import { mailHint, shareSticker } from './sticker-share.js'
import { $, ui, config, t, esc, button, tool, empty, api, save, download,
  orderedBeans, dialog, modal, origin } from './core.js'

const names = () => ({
  left:t('左邊界','Left'), top:t('上邊界','Top'), gapX:t('水平間距','Column gap'), gapY:t('垂直間距','Row gap'),
})
const count = items => items.reduce((n,item)=>n+item.qty,0)
const capacity = config.dimensions.cols * config.dimensions.rows

export function applyStock(direction) {
  ui.sheet.stock = {...config.stock,top:direction === 'bottom' ? 8.9 : 10.3}
  ui.stockDirty = true
}
export function distribute() {
  const {items} = ui.sheet
  ui.manual = false
  ui.page = 0
  if (!items.length) return
  const total = Math.ceil(items.length / capacity) * capacity
  const base = Math.floor(total / items.length)
  items.forEach((item,i) => item.qty = base + Number(i < total % items.length))
}
export function queueLabel(item) {
  const {items} = ui.sheet
  const match = items.find(row => item.id ? row.history === item.id : !row.history && row.bean.id === item.bean.id)
  if (match) match.date = item.date
  else items.push({bean:item.bean, date:item.date, qty:1, history:item.id})
  if (!ui.manual) distribute()
  if (dialog.open) dialog.close()
}
export function removeLabel(index) {
  ui.sheet.items.splice(index,1)
  if (!ui.manual || !ui.sheet.items.length) distribute()
}

export function savedLabels() {
  modal(t('已存標籤','Saved labels'), ui.data.labels.length ? `
    <input id="saved-query" type="search" aria-label="${t('搜尋已存標籤','Search labels')}"
      placeholder="${t('搜尋豆名、產地或日期','Search by name, origin or date')}">
    <div id="saved-labels"></div>` : empty(t('儲存或下載單張標籤後，就能在這裡重新下載。','Save or download a single label to find it here.')))
  if (!ui.data.labels.length) return
  const search = $('#saved-query')
  search.oninput = () => {
    const q = search.value.toLowerCase().trim()
    $('#saved-labels').innerHTML = ui.data.labels.filter(({bean:b,date,saved}) =>
      [b.name,b.english,b.origin,origin(b.origin),b.process,b.flavor,date,saved].join(' ').toLowerCase().includes(q)
    ).map(({id,bean:b,date,saved}) => {
      const attrs = `data-id="${id}"`
      const queued = ui.sheet.items.some(row => row.history === id)
      return `<div class="saved-item">
        <button class="plain" data-action="past-label" ${attrs}><strong>${esc(b.name)}</strong>
          <small>${esc(origin(b.origin))} · ${date ? t('烘焙 ','Roasted ') + esc(date) : t('儲存 ','Saved ') + esc(saved.slice(0,10))}</small></button>
        ${tool('quick-download','download',t('下載 PNG ','Download PNG ') + b.name,attrs)}
        ${tool('print-saved',queued?'check':'plus',t('加入列印清單 ','Add to print list ') + b.name,attrs + (queued?' disabled':''))}
      </div>`
    }).join('') || empty(t('找不到符合的標籤','No matching labels'))
  }
  search.oninput()
}
export function sheetPage() {
  const {stock,items} = ui.sheet
  const custom = stock.left !== config.stock.left || stock.gapX !== config.stock.gapX ||
    stock.gapY !== config.stock.gapY || ![10.3,8.9].includes(stock.top)
  const row = (b, index) => {
    const item = items[index]
    const name = esc(b.name)
    return `<div class="batch ${item ? 'picked' : ''}">
      <label class="batch-choice">
        <input type="checkbox" data-print="${b.id}" data-index="${index}" ${item ? 'checked' : ''}>
        <span><strong>${name}</strong><small>${item?.history ? t('已存標籤','Saved label') : esc([t(b.origin,config.origins[b.origin][0]),b.process].filter(Boolean).join(' · '))}</small></span>
      </label>
      ${button('single-label','label','PNG','plain single-label',`data-id="${b.id}" data-index="${index}" aria-label="${esc(t('預覽及下載標籤 ','Preview and download label for ')+b.name)}"`)}
      ${item ? `<div class="batch-fields">
        <label>${t('烘焙日期','Roast date')}<input type="date" data-batch-date="${index}" value="${esc(item.date)}"></label>
        <label>${t('數量','Copies')}<input type="number" required min="1" max="1000" data-qty="${index}" inputmode="numeric" value="${item.qty}"></label>
      </div>` : ''}
    </div>`
  }
  const options = orderedBeans().map(b => {
    const index = items.findIndex(item=>!item.history && item.bean.id===b.id)
    if (index !== -1) items[index].bean = b
    return row(b,index)
  })
  items.forEach((item,i) => { if (item.history) options.push(row(item.bean,i)) })
  return `<div class="heading"><h1>${t('標籤','Labels')}</h1>
      ${button('saved-labels','history',t('已存標籤','Saved labels'))}</div>
    <div class="columns sheet-columns"><section class="list-pane">
      <div class="surface layout">
        <div class="stock-head"><strong>鶴屋 L2437</strong><small>A4 · 36.8 × 23.8 mm · 5 × 11 · 55 ${t('枚','labels')}</small></div>
        <details ${ui.stockOpen || ui.stockDirty ? 'open' : ''}><summary>${t('進紙方向與邊界','Feed direction and margins')} (mm)</summary>
        <label class="feed">${t('貼紙邊界','Stock margins')}
          <select id="preset">
            <option value="top" ${stock.top===10.3 ? 'selected' : ''}>${t('上緣 10.3 / 下緣 8.9（原廠套印檔）','Top 10.3 / bottom 8.9 (print file)')}</option>
            <option value="bottom" ${stock.top===8.9 ? 'selected' : ''}>${t('上緣 8.9 / 下緣 10.3（規格圖）','Top 8.9 / bottom 10.3 (diagram)')}</option>
            <option value="custom" ${custom ? 'selected' : ''} disabled>${t('自訂邊界','Custom margins')}</option>
          </select>
        </label>
        <div class="measurements">${Object.entries(names()).map(([key,name]) =>
          `<label>${name}<input type="number" data-dim="${key}" min="0" max="297" step="any" inputmode="decimal" required value="${stock[key]}"></label>`).join('')}</div>
        <div class="actions end">${button('default-stock','rotate',t('恢復預設','Reset'))}
          ${button('save-stock','save',t('儲存邊界','Save margins'),'primary')}</div></details>
      </div>
      <div class="section-head split print-head"><h2>${t('列印清單','Print list')} <span class="count">${items.length}</span></h2>
        <div>${items.length ? button('clear-list','',t('清除','Clear'),'plain') : ''}
        ${button('distribute','grid',t('平均分配','Split evenly'),'',items.length ? '' : 'disabled')}</div></div>
      <p class="hint">${ui.manual ? t('已手動調整數量，按「平均分配」可重新分配。','Custom quantities. Split evenly to return to automatic counts.') :
        t('勾選後自動平均分配 55 枚，數量可個別調整。','Select beans to split 55 labels. Adjust any quantity afterwards.')}</p>
      <div class="surface">${options.join('') || empty(t('請先新增豆款。','Add a bean first.'))}</div>
      <p class="hint">${t('請用 A4 白紙以實際大小（100%）試印，確認位置後再印貼紙。','Test on plain A4 paper at actual size (100%) before using sticker stock.')}</p>
    </section>
    <aside class="surface paper-proof">
      <div class="split proof-head"><h2>${t('列印預覽','Print preview')}</h2><span id="total"></span></div>
      <div class="board"><div id="paper"></div></div>
      <div id="paging"></div><div class="actions">
        ${button('pdf','download',t('下載 PDF','Download PDF'),'primary')}
        ${button('share-sheet','share',t('分享 PDF','Share PDF'),'plain share-button')}
      </div>
      ${mailHint()}
    </aside></div>`
}

export async function saveStock() {
  if (ui.stockDirty) {
    const stock = {...ui.sheet.stock}
    await save(data => { data.stock = stock })
    ui.stockDirty = false
  }
}
export async function exportSheet(sharing = false) {
  const job = structuredClone(ui.sheet)
  await saveStock()
  const blob = await api('sheet.pdf',job)
  const name = 'coffee-L2437.pdf'
  if (sharing) await shareSticker(blob,name)
  else download(blob,name)
}

const images = new Map()
export function drawSheet() {
  const {items} = ui.sheet
  const l = {...config.dimensions,...ui.sheet.stock}
  const sheet = $('#paper')
  const total = count(items)
  const pages = Math.ceil(total / capacity)
  const invalid = $('.measurements input:invalid') || l.left + (l.width+l.gapX)*l.cols-l.gapX > 210.00001 ||
    l.top + (l.height+l.gapY)*l.rows-l.gapY > 297.00001
  $('[data-action="save-stock"]').disabled = !!invalid
  const error = invalid || $('.batch input:invalid') || items.some(item => !Number.isInteger(item.qty) || item.qty < 1) ? t('請檢查尺寸與數量，標籤不可超過 A4 範圍。','Check sizes and quantities. All labels must fit A4.')
    : total > 1000 || pages > 100 || items.length > 60 ? t('最多 60 款、1,000 枚。','Up to 60 designs and 1,000 labels.') : ''
  for (const btn of document.querySelectorAll('.paper-proof .actions button')) btn.disabled = !!error || !total
  sheet.replaceChildren()
  $('#total').textContent = t(`共 ${total} 枚`,`${total} labels`)
  $('#paging').innerHTML = ''
  if (error) { $('#paging').innerHTML = `<span class="error">${error}</span>`; return }
  ui.page = Math.max(0,Math.min(ui.page,pages-1))
  const cells = items.flatMap((item,i) => Array(item.qty).fill(i))
  if (pages) $('#paging').innerHTML = tool('prev-page','prev',t('上一頁','Previous page'),ui.page === 0 ? 'disabled' : '') +
     `<span>${ui.page+1} / ${pages}</span>` + tool('next-page','next',t('下一頁','Next page'),ui.page === pages-1 ? 'disabled' : '')
  const rotate = l.width > l.height
  for (let i=0; i<capacity; i++) {
    const slot = document.createElement('div')
    const item = items[cells[ui.page*capacity+i]]
    Object.assign(slot.style, {
      width:100*l.width/210+'%',height:100*l.height/297+'%',
      left:100*(l.left + i%l.cols*(l.width+l.gapX))/210+'%',
      top:100*(l.top + Math.floor(i/l.cols)*(l.height+l.gapY))/297+'%',
    })
    sheet.append(slot)
    if (!item) continue
    const key = JSON.stringify([item.bean,item.date,rotate])
    if (!images.has(key)) {
      const promise = api('label.png?preview=1'+(rotate ? '&rotate=1' : ''),item).then(blob =>
        new Promise(resolve => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.readAsDataURL(blob)
        }))
      if (images.size >= 35) images.delete(images.keys().next().value)
      images.set(key,promise)
    }
    images.get(key).then(src => {
      if (slot.isConnected) {
        const img = new Image()
        img.alt = ''
        img.src = src
        slot.append(img)
      }
    }).catch(()=> { images.delete(key); slot.textContent = '!' })
  }
}


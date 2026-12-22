import { startTransfer, sendToMac } from './mongo.js'
import { $, ui, config, t, esc, api, save, button, tool, toast, dialog, modal, bean, problem,
  download, preview, showReload, today, menuChanged, flushMenu, showMenuStatus } from './core.js'
import { library, renderRows, selected, editor, submitBean, updateMenuPrice, labelPreview, keepLabel, exportLabel } from './beans.js'
import { menuPage, previewMenu, openMonth, monthBy, monthPicker, toggleMenu, exportMenu, reorderMenu } from './menu.js'
import { sheetPage, savedLabels, applyStock, drawSheet, queueLabel, removeLabel, distribute, exportSheet, saveStock } from './sheet.js'

const tabs = {
  beans:['咖啡豆庫','Beans'], menu:['每月豆單','Menu'],
  labels:['標籤','Labels'],
}
const narrow = window.matchMedia('(max-width: 820px)')
narrow.addEventListener('change', () => {
  if (!ui.data) return
  if (dialog.classList.contains('mobile-label')) dialog.close()
  if ($('#rows')) renderRows()
})

function render() {
  $('html').lang = t('zh-Hant-TW','en')
  const [zh,en] = tabs[ui.tab]
  document.title = 'Cafe 59 Beans · ' + t(zh,en)
  $('nav').innerHTML = Object.entries(tabs).map(([key,[zh,en]]) =>
    `<a href="#${key}" ${key === ui.tab ? 'aria-current="page"' : ''}>${t(zh,en)}</a>`).join('')
  $('.tools').innerHTML = button('language','',t('EN','繁中'),'plain') +
    tool('backup','db',t('資料與備份','Data & backup'))
  if (!ui.data) return
  if (ui.tab === 'labels') {
    $('main').innerHTML = sheetPage()
    drawSheet()
  } else if (ui.tab === 'menu') {
    $('main').innerHTML = menuPage()
    previewMenu()
  } else {
    $('main').innerHTML = library()
    renderRows()
  }
}
function navigate() {
  if (location.hash === '#sheet') history.replaceState(null,'','#labels')
  ui.tab = Object.hasOwn(tabs, location.hash.slice(1)) ? location.hash.slice(1) : 'beans'
  ui.query = ui.origin = ''
  dialog.close()
  window.scrollTo(0,0)
  render()
}
function backup() {
  modal(t('資料與備份','Data & backup'), `
    <p>${t('ChatGPT Sites 共用豆庫','ChatGPT Sites shared library')}</p>
    <p class="hint">${t('JSON 備份包含所有豆款、生豆成本、標籤、貼紙邊界與每月豆單。','The JSON file contains bean profiles, green costs, labels, sticker margins and monthly menus.')}</p>
    <div class="saved-list">${button('download-backup','download',t('下載備份','Download backup'),'primary wide')}
    ${button('sync-mongo','db',t('同步至 MongoDB','Sync to MongoDB'),'wide')}
    ${button('import','history',t('從備份還原','Restore backup'),'wide')}</div>
    <input id="restore" type="file" accept=".json,application/json" hidden>`)
}
function backupFile() {
  download(new Blob([JSON.stringify(ui.data,null,2)],{type:'application/json'}),`coffee-${today()}.json`)
}
let restoreData
async function restorePrompt(file) {
  if (!file) return
  if (file.size > 10*1024*1024) throw new Error('size')
  try { restoreData = JSON.parse(await file.text()) } catch { throw new Error('invalid') }
  if (restoreData?.version !== 1 || !['beans','labels','menus'].every(k=>Array.isArray(restoreData[k]))) {
    throw new Error('invalid')
  }
  modal(t('還原備份？','Restore backup?'), `<p>${esc(file.name)}</p><p>${t(
    `將以備份的 ${restoreData.beans.length} 款豆子、${restoreData.labels.length} 張標籤、貼紙邊界及 ${restoreData.menus.length} 份豆單取代目前資料。還原前會先下載現有備份。`,
    `Replace shared data with ${restoreData.beans.length} beans, ${restoreData.labels.length} labels, sticker margins and ${restoreData.menus.length} menus. A backup of the current data downloads first.`)}</p>
    <div class="actions end">${button('close','',t('取消','Cancel'))}${button('restore','',t('確認還原','Replace data'),'primary')}</div>`)
}

async function switchMonth(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('invalid')
  await flushMenu()
  openMonth(month)
  dialog.close()
  render()
}
async function action(target) {
  const {action:a,id:key,index,month} = target.dataset
  switch (a) {
    case 'close': {
      const form = $('[data-menu-price]',dialog)
      if (form && !form.reportValidity()) return
      if (form) commitPrice(form)
      dialog.close()
      return
    }
    case 'language': ui.lang=t('en','zh'); localStorage.setItem('lang',ui.lang); break
    case 'reload': location.reload(); return
    case 'backup': await flushMenu(); return backup()
    case 'sync-mongo': return startTransfer()
    case 'sync-file': case 'send-to-mac': return sendToMac(a === 'sync-file')
    case 'download-backup': return backupFile()
    case 'import': return $('#restore').click()
    case 'restore':
      backupFile()
      await save(data => Object.assign(data,restoreData))
      ui.stockDirty = ui.menuDirty = false
      ui.drafts.clear()
      return location.reload()
    case 'select':
    case 'make-label':
      if (a === 'make-label' && ui.drafts.has(key)) {
        ui.beanId = key
        ui.showLabel = false
        renderRows()
        return toast(t('請先儲存變更，再製作標籤。','Save your changes before making a label.'))
      }
      ui.beanId = key
      ui.showLabel = a === 'make-label'
      if (narrow.matches) {
        if (ui.showLabel) labelPreview(true)
        else editor(key)
      } else renderRows()
      return
    case 'price':
      if (ui.tab === 'beans' && !narrow.matches) {
        ui.beanId = key
        ui.showLabel = false
        renderRows()
        const field = $('.inline [name="' + (target.classList.contains('drip') ? 'drip' : 'price') + '"]')
        field.focus()
        field.select()
      } else editor(key,true)
      return
    case 'profile': ui.showLabel = false; return labelPreview()
    case 'reset-profile': ui.drafts.delete(ui.beanId); return labelPreview()
    case 'add': case 'edit': return editor(key)
    case 'zoom-label': case 'zoom-menu': {
      const isMenu = a === 'zoom-menu'
      modal(isMenu ? t('豆單預覽','Menu preview') : t('標籤預覽','Label preview'),
        `<img class="large-image" alt="${isMenu ? ui.menu.month : esc(selected().bean.name)}">`,'zoom')
      const img = $('.large-image')
      const file = await api(isMenu ? 'menu.png' : 'label.png', isMenu ? ui.menu : selected())
      const url = URL.createObjectURL(file)
      img.onload = () => URL.revokeObjectURL(url)
      img.src = url
      return
    }
    case 'save-label':
      await keepLabel(selected()); return toast(t('已儲存標籤','Label saved'))
    case 'png': case 'rotated': case 'share-label': case 'quick-download': return exportLabel(a,key)
    case 'saved-labels': return savedLabels()
    case 'past-label':
      ui.labelId = key
      ui.printPreview = null
      return labelPreview(true)
    case 'single-label':
      ui.printPreview = ui.sheet.items[index]
      ui.labelId = ui.printPreview?.history
      ui.beanId = key
      ui.date = ui.printPreview?.date || ''
      return labelPreview(true)
    case 'print-saved':
      queueLabel(ui.data.labels.find(item=>item.id===key))
      break
    case 'queue':
      queueLabel(selected())
      if (ui.tab !== 'labels') { location.hash='labels'; return }
      break
    case 'reorder': return reorderMenu(render)
    case 'retry-menu': return flushMenu()
    case 'pick-month': return monthPicker()
    case 'next-month': case 'prev-month': return switchMonth(monthBy(a === 'next-month'?1:-1))
    case 'month': return switchMonth(month)
    case 'refresh-menu':
      ui.menu.items = ui.menu.items.map(item => ({...(bean(item.id)||item),new:item.new}))
      menuChanged()
      break
    case 'new-flag': {
      const b = ui.menu.items.find(row => row.id === key)
      b.new = !b.new
      menuChanged()
      break
    }
    case 'menu-png': case 'share-menu': return exportMenu(a)
    case 'save-stock':
      await saveStock()
      return toast(t('已儲存貼紙邊界','Margins saved'))
    case 'default-stock': applyStock('top'); break
    case 'distribute': distribute(); break
    case 'clear-list': ui.sheet.items = []; distribute(); break
    case 'next-page': case 'prev-page': ui.page += a === 'next-page' ? 1 : -1; return drawSheet()
    case 'pdf': return exportSheet()
  }
  render()
}

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]')
  if (!target || ui.busy || target.disabled) return
  target.disabled = true
  try { await action(target) } catch (error) { problem(error) }
  finally { target.disabled = false }
})
document.addEventListener('submit',async e => {
  e.preventDefault()
  if (ui.busy) return
  try {
    if (e.target.id === 'month-form') {
      await switchMonth(new FormData(e.target).get('month'))
      return
    }
    if (e.target.matches('[data-menu-price]')) {
      commitPrice(e.target)
      dialog.close()
      return
    }
    await submitBean(e.target)
    render()
  } catch (error) { problem(error) }
})
let quickTimer
function commitPrice(form) {
  clearTimeout(quickTimer)
  ui.typingPrice = false
  if (form?.isConnected && form.reportValidity() && updateMenuPrice(form)) render()
  showMenuStatus()
}
dialog.addEventListener('cancel',event=>{
  const form = $('[data-menu-price]',dialog)
  if (!form) return
  if (!form.reportValidity()) event.preventDefault()
  else commitPrice(form)
})
document.addEventListener('input',e => {
  const el = e.target
  if (el.form?.matches('[data-menu-price]')) {
    clearTimeout(quickTimer)
    ui.typingPrice = true
    showMenuStatus()
    if (!e.isComposing) quickTimer = setTimeout(()=>commitPrice(el.form),450)
    return
  }
  if (el.form?.classList.contains('inline')) {
    const key = el.form.dataset.id
    ui.drafts.set(key, {id:key, ...Object.fromEntries(new FormData(el.form))})
    $('.row.active')?.classList.add('edited')
    $('[data-action=reset-profile]',el.form).hidden = false
  }
  if (el.id === 'search') { ui.query = el.value; renderRows() }
  if (el.id === 'date') {
    ui.date = el.value
    preview($('#label-image',el.closest('.proof,dialog')), 'label', selected())
  }
  const {dim,qty,batchDate} = el.dataset
  if (dim || qty != null || batchDate != null) {
    if (dim) {
      ui.sheet.stock[dim] = Number(el.value)
      ui.stockDirty = true
      $('#preset').value = 'custom'
    }
    if (qty != null) {
      ui.sheet.items[qty].qty = Number(el.value)
      ui.manual = true
      $('.sheet-columns .hint').textContent = t('已手動調整數量，按「平均分配」可重新分配。','Custom quantities. Split evenly to return to automatic counts.')
    }
    if (batchDate != null) ui.sheet.items[batchDate].date = el.value
    drawSheet()
  }
})
document.addEventListener('change',e => {
  const el = e.target
  if (el.form?.matches('[data-menu-price]')) return commitPrice(el.form)
  if (el.id === 'origin') { ui.origin = el.value; renderRows() }
  if (el.id === 'restore') restorePrompt(el.files[0]).catch(problem)
  if (el.dataset.select) {
    const key = el.dataset.select
    const top = el.getBoundingClientRect().top
    const inList = ui.menuRows.some(b=>b.id === key)
    if (!ui.busy) toggleMenu(key,el.checked)
    render()
    if (inList) {
      const input = $(`[data-select="${key}"]`)
      input.focus({preventScroll:true})
      window.scrollBy(0,input.getBoundingClientRect().top-top)
    }
  }
  if (el.id === 'preset') { applyStock(el.value); render() }
  if (el.dataset.print) {
    if (el.checked) queueLabel({bean:bean(el.dataset.print),date:''})
    else removeLabel(Number(el.dataset.index))
    render()
  }
})
document.addEventListener('toggle', e => {
  if (e.target.matches('.layout details')) ui.stockOpen = e.target.open
}, true)
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && ui.typingPrice) commitPrice($('[data-menu-price]',dialog))
})
window.addEventListener('hashchange',navigate)
window.addEventListener('beforeunload',e => {
  if (ui.typingPrice || ui.menuDirty || ui.stockDirty || ui.drafts.size) { e.preventDefault(); e.returnValue = true }
})
async function refresh() {
  if (document.hidden || ui.busy || ui.menuDirty) return
  const revision = ui.revision
  const response = await api('workspace?revision=' + revision)
  if (!response || ui.busy || ui.menuDirty || revision !== ui.revision) return
  if (dialog.open || ui.menuDirty || ui.stockDirty || ui.drafts.size || document.activeElement?.matches('input,select')) {
    showReload()
    return
  }
  Object.assign(ui,response)
  ui.sheet.stock = {...ui.data.stock}
  if (ui.menu) openMonth(ui.menu.month)
  $('#notice').replaceChildren()
  render()
}
async function start() {
  render()
  const [shapes,data] = await Promise.all([fetch('/static/origins.json').then(r => r.json()),api('workspace')])
  for (const [key,rings] of Object.entries(shapes)) {
    const points = rings.flat()
    ui.maps[key] = {
      width:Math.max(...points.map(p=>p[0])), height:Math.max(...points.map(p=>p[1])),
      path:rings.map(r=>'M'+r.map(p=>p.join(',')).join('L')+'Z').join(''),
    }
  }
  Object.assign(ui,data)
  ui.sheet.stock = {...ui.data.stock}
  navigate()
  setInterval(() => refresh().catch(problem),20000)
  document.addEventListener('visibilitychange', () => refresh().catch(problem))
}
start().catch(error => { $('main').replaceChildren(); problem(error) })

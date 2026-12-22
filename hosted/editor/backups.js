import { $, ui, config, t, esc, price, api, save, button, dialog, modal, download, today } from './core.js'

let selected, restoreData
let pages = []

export function backup() {
  selected = restoreData = null
  pages = []
  const store = config.mode
    ? (config.mode === 'local' ? t('本機','Local') : t('線上','Online')) + ' MongoDB · ' + esc(config.database)
    : t('ChatGPT Sites 共用豆庫','ChatGPT Sites shared library')
  modal(t('資料與備份','Data & backup'), `
    <p class="hint">${store}</p>
    <div class="data-choices">
      ${button('versions','history',t('版本紀錄','Version history'))}
      ${button(config.mode ? 'mongo-sync' : 'sync-mongo','db',t('同步至 MongoDB','Sync to MongoDB'))}
      ${button('download-backup','download',t('下載備份','Download backup'))}
      ${button('import','rotate',t('從備份還原','Restore backup'))}
    </div>
    <small>${t('備份包含所有豆款、生豆成本、標籤、貼紙邊界與每月豆單。','Backups include beans, green costs, labels, margins and monthly menus.')}</small>
    <input id="restore" type="file" accept=".json,application/json" hidden>`)
}

export function backupFile(version) {
  const name = version ? `coffee-${new Date(version.createdAt).toISOString().slice(0,10)}-v${version.revision}` : `coffee-${today()}`
  download(new Blob([JSON.stringify(version?.data ?? ui.data,null,2)],{type:'application/json'}),name+'.json')
}

const stamp = version => new Date(version.createdAt).toLocaleString(t('zh-TW','en-US'),{
  year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',
}) + ' · v' + version.revision
const summary = ({beans,menus,labels}) =>
  t(`${beans} 款豆子 · ${menus} 份豆單 · ${labels} 張標籤`,`${beans} beans · ${menus} menus · ${labels} labels`)

export async function listVersions(target) {
  const {action,id} = target.dataset
  const next = action === 'older' ? [...pages,id] : action === 'newer' ? pages.slice(0,-1) : pages
  const {versions,more} = await api('versions' + (next.length ? '?before='+next.at(-1) : ''))
  if (!target.isConnected || !dialog.open) return
  pages = next
  selected = null
  modal(t('版本紀錄','Version history'), `
    <p class="hint">${t('儲存前自動保留當時的資料，每 10 分鐘最多一次，保留兩個月。時間依此裝置顯示。',
    'A copy is kept before a save, at most once every 10 minutes, for two months. Times are local.')}</p>
    <div class="version-list">${versions.map(v => `
      <button data-action="view-version" data-id="${v.revision}">
        <span>${esc(stamp(v))}<small>${summary(v)}</small></span><small>${t('查看','Review')}</small>
      </button>`).join('') || `<p>${t('目前沒有版本。下次儲存時會自動建立。','No versions yet. Your next save will create one.')}</p>`}</div>
    <div class="actions">
      ${button('backup','',t('資料與備份','Data & backup'),'plain')}
      ${pages.length ? button('newer','',t('較新','Newer'),'plain') : ''}
      ${more ? button('older','',t('較舊','Older'),'plain',`data-id="${versions.at(-1).revision}"`) : ''}
    </div>`,'versions')
}

export async function viewVersion(target) {
  const version = await api('versions?revision='+target.dataset.id)
  if (!target.isConnected || !dialog.open) return
  selected = version
  const {beans, menus, labels, stock} = selected.data
  modal(t('查看版本','Review version'), `
    <p>${esc(stamp(selected))}<small>${summary({beans:beans.length,menus:menus.length,labels:labels.length})}</small></p>
    <div class="version-preview">
      <details open><summary>${t('豆款 · 半磅豆包 / 十入濾掛','Beans · ½ lb / 10 drip bags')}</summary>
        ${beans.map(b=>`<div class="split"><span>${esc(b.name)}<small>${esc(b.flavor)}</small></span>
          <span>${price(b.price)} / ${price(b.drip)}</span></div>`).join('')}
      </details>
      <details><summary>${t('每月豆單','Monthly menus')}</summary>${menus.map(m=>`
        <p>${esc(m.month)}<small>${esc(m.items.map(b=>b.name).join(' · '))}</small></p>`).join('')}
      </details>
      <details><summary>${t('標籤與邊界','Labels and margins')}</summary>
        <p>${stock.type} · ${t('左 / 上','Left / top')} ${stock.left} / ${stock.top} mm · ${t('間距','Gaps')} ${stock.gapX} / ${stock.gapY} mm</p>
        ${labels.map(l=>`<p>${esc(l.bean.name)} · ${esc(l.date || l.saved.slice(0,10))}</p>`).join('')}
      </details>
    </div>
    <div class="actions">
      ${button('versions','',t('返回','Back'),'plain')}
      ${button('download-version','download','JSON')}
      ${button('restore-version','',t('還原此版本','Restore version'),'primary')}
    </div>`,'versions')
}

export function versionAction(action) {
  if (action === 'download-version') return backupFile(selected)
  confirmRestore(selected.data,stamp(selected),true)
}

export async function restorePrompt(file) {
  if (!file) return
  if (file.size > 10*1024*1024) throw new Error('size')
  let data
  try { data = JSON.parse(await file.text()) } catch { throw new Error('invalid') }
  if (data?.version !== 1 || !['beans','labels','menus'].every(k=>Array.isArray(data[k]))) {
    throw new Error('invalid')
  }
  confirmRestore(data,file.name,false)
}

function confirmRestore(data, name, historical) {
  restoreData = data
  const changed = ui.stockDirty || ui.sheet.items.length
  modal(historical ? t('還原此版本？','Restore this version?') : t('還原備份？','Restore backup?'), `
    <p>${esc(name)}<small>${summary({beans:data.beans.length,menus:data.menus.length,labels:data.labels.length})}</small></p>
    <p>${t('這會取代所有人共用的豆庫、豆單、標籤與貼紙邊界。還原前會先下載目前的備份。其他版本仍會保留。',
    'This replaces the shared beans, menus, labels and margins for everyone. A backup of the current data downloads first. Other versions stay available.')}</p>
    ${changed ? `<p class="error">${t('未儲存的變更和列印清單會清除。','Unsaved edits and the print list will be cleared.')}</p>` : ''}
    <div class="actions end">
      ${button(historical ? 'versions' : 'backup','',t('取消','Cancel'))}
      ${button('restore','',t('確認還原','Replace data'),'primary')}
    </div>`)
}

export async function restore() {
  backupFile()
  await save(data => Object.assign(data,restoreData))
  ui.stockDirty = ui.menuDirty = false
  location.reload()
}

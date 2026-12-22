const $ = id => document.getElementById(id)
const en = new URLSearchParams(location.search).get('lang') === 'en'
const t = (zh,eng)=>en ? eng : zh
document.documentElement.lang = t('zh-Hant-TW','en')
$('title').textContent = t('同步至 MongoDB','Sync to MongoDB')
$('source').textContent = t('選擇從 Cafe 59 Beans 下載的 JSON 同步檔。','Choose the JSON file downloaded from Cafe 59 Beans.')
$('file-label').firstElementChild.textContent = t('同步檔','Sync file')
$('target').textContent = t('目的地','Destination')
$('choose').textContent = t('選擇資料庫','Choose database')
$('atlas').textContent = t('線上 MongoDB','Online MongoDB') + ' · MONGO_URI'
$('local').textContent = t('本機 MongoDB','Local MongoDB') + ' · MONGO_URI_LOCAL'
$('preview').textContent = t('預覽變更','Review changes')
$('apply').textContent = t('確認寫入 MongoDB','Confirm sync to MongoDB')
$('explanation').textContent = t(
  '同一筆資料會以同步檔為準，僅存在目的地的資料會保留。若目的地已有資料，寫入前會在 Mac 建立備份。',
  'The incoming copy wins for matching records. Records found only in MongoDB stay in place. Existing data is backed up on your Mac before changes.')
const messages = {
  invalid: t('檔案格式錯誤。','Invalid file.'),
  permission: t('請在 Atlas 為此資料庫使用者加入下列資料庫的 readWrite 權限。','Grant this database user readWrite in Atlas for the database shown below.') + ' ' + document.querySelector('small').textContent,
  database: t('無法存取 MongoDB，請檢查連線、帳號權限與 IP 許可清單。','Cannot access MongoDB. Check the URI, database permissions and IP access list.'),
  configuration: t('請確認 Mac 上的 .env 設定。','Check the .env settings on your Mac.'),
  conflict: t('目的地有新資料，請重新預覽。','Destination changed. Review it again.'),
  backup:t('無法建立備份，已取消同步。','Backup failed. No changes made.'),
  size:t('檔案過大。','File is too large.')
}
let data, revision
function reset() {
  revision = undefined
  $('status').textContent=''
  $('apply').hidden=$('report').hidden=true
  $('preview').disabled=!data || !$('mode').value
}
$('mode').onchange=reset
$('file').onchange=async () => {
  data = null
  reset()
  const file = $('file').files[0]
  if (!file) return
  try {
    if (file.size>10*1024*1024) throw new Error('size')
    data=JSON.parse(await file.text())
    $('source').textContent=file.name
    reset()
  } catch(e){ $('status').textContent=messages[e.message] || messages.invalid }
}
function report(result) {
  revision=result.revision
  const table=document.querySelector('table')
  table.replaceChildren()
  const row=(values,tag='td')=>{
    const tr=table.insertRow()
    for(const value of values){
      const cell=document.createElement(tag)
      cell.textContent=value
      tr.append(cell)
    }
  }
  row(t(['項目','新增','更新','僅保留於目的地'],['Records','Added','Updated','Destination only']),'th')
  for(const [key,title] of [['beans',t('豆款','Beans')],['menus',t('豆單','Menus')],['labels',t('標籤','Labels')]]){
    const item=result.summary[key]
    row([title,item.new,item.updated,item.kept])
  }
  $('report').hidden=false
  $('margins').textContent=result.summary.stock ? t('將更新貼紙邊界','Sticker margins will update') : ''
  $('explanation').hidden=!result.changed
  $('apply').hidden=!result.changed
  $('status').textContent=result.changed?'':t('資料相同，無需寫入。','Already up to date. No write needed.')
}
async function transfer(action) {
  const mode=$('mode').value
  const source=data
  const body=JSON.stringify({mode,action,revision,data})
  const controls=[$('mode'),$('file'),$('preview'),$('apply')]
  controls.forEach(el=>el.disabled=true)
  $('status').textContent=t('處理中…','Working…')
  try {
    const res=await fetch('/api/mongo-sync',{method:'POST',headers:{'Content-Type':'application/json'},body})
    const result=await res.json()
    if(!res.ok) throw new Error(result.error)
    if(source!==data) return
    if(action==='preview') report(result)
    else {
      $('apply').hidden=$('report').hidden=true
      $('status').textContent=t('已同步。','Sync complete. ')+(result.backup?'db_backup/'+result.backup:'')
    }
  } catch(e) {
    reset()
    $('status').textContent=messages[e.message] || t('同步失敗，請重新預覽。','Sync failed. Preview again.')
  } finally {controls.forEach(el=>el.disabled=false)}
}
$('preview').onclick=()=>transfer('preview')
$('apply').onclick=()=>transfer('apply')
const site=document.body.dataset.origin
if (site && window.opener) {
  function receive(event) {
    if (event.origin!==site || event.source!==window.opener || event.data?.kind!=='bean-studio:preview') return
    window.removeEventListener('message',receive)
    data=event.data.data
    $('source').textContent=t('已從 ChatGPT Sites 收到資料。','Received saved data from ChatGPT Sites.')
    $('file-label').hidden=true
    reset()
  }
  window.addEventListener('message',receive)
  window.opener.postMessage('bean-studio:ready',site)
}

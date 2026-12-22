import { $, ui, t, modal, button, api, problem, download, today } from './core.js'

const mac = 'http://127.0.0.1:5001'
let transfer
export function startTransfer() {
  transfer?.abort()
  transfer = new AbortController()
  const {signal} = transfer
  modal(t('同步至 MongoDB','Sync to MongoDB'),`
    <p>${t('在執行 Cafe 59 Beans 的 Mac 上開啟同步視窗。確認差異後才會寫入 MongoDB。','Open the sync window on the Mac running Cafe 59 Beans. Review the changes there before writing to MongoDB.')}</p>
    <p class="hint">${t('只傳送已儲存的資料。使用手機或無法開啟視窗時，請下載 JSON 檔，再從 Mac 版的「資料與備份」匯入同步。','Only saved data is sent. On a phone, or if the window is blocked, download the JSON file and open Sync to MongoDB in Data & backup on your Mac.')}</p>
    <div class="saved-list">${button('send-to-mac','db',t('在 Mac 上檢視','Review on Mac'),'primary wide')}
      ${button('sync-file','download',t('下載同步檔','Download sync file'),'wide')}</div>
    <p class="hint" role="status" id="transfer-status"></p>`)
  $('dialog').addEventListener('close',()=>transfer.abort(),{once:true,signal})
}

export async function sendToMac(fileOnly) {
  const status = $('#transfer-status')
  if (fileOnly) {
    const {data} = await api('workspace')
    return download(new Blob([JSON.stringify(data)],{type:'application/json'}),`coffee-${today()}.json`)
  }
  const win = window.open(mac + '/mongo-sync?lang=' + ui.lang, '_blank')
  const fallback = t('請先在 Mac 啟動 Cafe 59 Beans，或改用同步檔。','Start Cafe 59 Beans on your Mac, or use the sync file.')
  if (!win) { status.textContent=fallback; return }
  status.textContent=t('等待 Mac 回應…','Waiting for your Mac…')
  const {signal}=transfer
  const timer=setTimeout(()=>{ status.textContent=fallback; window.removeEventListener('message',receive) },8000)
  async function receive(event) {
    if (event.source!==win || event.origin!==mac || event.data!=='bean-studio:ready') return
    clearTimeout(timer)
    window.removeEventListener('message',receive)
    try {
      const {data}=await api('workspace')
      if (signal.aborted) return
      win.postMessage({kind:'bean-studio:preview',data},mac)
      status.textContent=t('請在 Mac 視窗預覽並確認同步。','Review and confirm in the Mac window.')
    } catch (e) { problem(e) }
  }
  window.addEventListener('message',receive,{signal})
}

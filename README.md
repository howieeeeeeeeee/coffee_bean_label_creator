# Cafe 59 Beans

家用咖啡烘豆工作台，預設繁體中文，右上角可切換英文。ChatGPT Sites 版 使用獨立的雲端資料庫。Mac 版使用 Flask、MongoDB、Pillow 和 ReportLab。

## 使用方式

- **咖啡豆庫**　點鉛筆編輯完整資料，點標籤圖示開啟單張標籤。點價格可快速改半磅豆包、十入濾掛與風味。生豆成本以每公斤新台幣記錄，有填寫才會顯示在豆庫清單中。成本不會印在標籤或豆單上。
- **每月豆單**　預設開啟裝置當月。尚未儲存過的月份會帶入最近一期的豆款，套用最新資料並清除新品標記。勾選最多十款，按「新品」可切換標記。取消勾選時，豆款會留在原位，預覽、儲存與輸出只包含勾選的豆款。點「排序」後可拖曳把手或點箭頭調整同一洲內的順序，拖曳放開時即儲存。下個月會沿用順序。點月份可回到 2026 年 11 月的原始豆單。勾選、取消勾選、標示新品和套用豆庫資料都會自動儲存。快速調整售價或風味會一併更新豆庫與本月豆單。儲存失敗時會顯示「未儲存」，可按「重試」。清空豆單也會儲存，至少選一款才能下載或分享。圖片為 1920 × 3414 px。
- **標籤**　在豆庫點標籤圖示，或到「標籤」頁點豆款旁的「PNG」，填寫烘焙日期或留白。留白時，「烘焙日期」下方會預留約 10 mm 方便手寫。可下載一般或旋轉 90° 的 PNG、分享或加入列印清單。預覽、下載和分享都不會儲存標籤或建立版本紀錄。要更新舊豆單可選「套用豆庫最新資料」。
- **列印清單**　在「標籤」頁勾選豆款，系統會平均分配一張的 55 枚貼紙。多出的貼紙依勾選順序分配。可個別調整數量及日期，或按「平均分配」重新分配。超過一頁會自動接續。按「儲存邊界」才會更新共用的貼紙設定，重新整理就會清空列印清單。
- **分享貼紙**　單張標籤可分享 PNG，整份列印清單可分享多頁 PDF。在 iPhone 點「分享」或「分享 PDF」後選「郵件」，自行填入收件人並寄出。若瀏覽器無法直接分享，請下載後從「檔案」分享。
- **版本紀錄**　開啟右上角「資料與備份」→「版本紀錄」。每次儲存時，如果距離上次建立版本已滿 10 分鐘，就保留這次變更前的資料，保存兩個月。選擇時間可查看當時的價格、豆單與貼紙邊界，下載 JSON 或確認還原。還原會取代所有人共用的資料，並先下載一份目前的備份。無法回溯到啟用版本紀錄之前的變更。
- **備份**　右上角資料庫按鈕可下載 JSON，包含所有已儲存的資料及生豆成本。還原會取代目前共用資料，按確認時會先下載現有備份。請妥善保管備份檔。

## 從網站同步到 MongoDB

1. 在 Mac 的 `.env` 設定 `BEAN_SITE_ORIGIN=https://your-site.chatgpt.site` 和 `COFFEE_DB_NAME=coffee_bean_studio`。線上連線填入 `MONGO_URI`，本機連線填入 `MONGO_URI_LOCAL`。只需設定要使用的目的地。Atlas 資料庫使用者需有該資料庫的 `readWrite` 權限。請勿將密碼或連線字串填入網站。更改設定後重新啟動 Mac 版。
2. 在網站儲存變更。使用同一台 Mac 開啟「資料與備份」→「同步至 MongoDB」→「在 Mac 上檢視」。手機或彈出視窗受限時，點「下載同步檔」，再於 Mac 的[同步頁面](http://127.0.0.1:5001/mongo-sync)選擇檔案。
3. 選本機或線上資料庫，按「預覽變更」。核對資料後按「確認寫入 MongoDB」。已有資料時，Mac 會先在 `db_backup/` 建立備份。相同識別碼的豆款與舊版標籤、相同月份的豆單及貼紙邊界以網站為準，僅在 MongoDB 的紀錄仍會保留。
4. 此功能只將已儲存的網站資料複製到指定的 MongoDB。網站不會自動取得 Mac 的變更。需要完整取代網站資料時，可使用「從備份還原」。網站最多可儲存 1.9 MB 的資料。

網站的存取權限由 ChatGPT Sites 管理。可開啟網站的人都能編輯資料、查看生豆成本與還原備份。請只與信任的人分享。

## A4 列印

[鶴屋 L2437（50 號）](https://www.herwood.com.tw/downloads/L2437) 每張 A4 有 5 欄、11 列，共 55 枚。每枚寬 36.8 mm、高 23.8 mm。左邊界 8 mm，水平間距 2.5 mm，垂直間距 1.6 mm。

[原廠 Word 空白檔](https://hub.herwood.com.tw/storage/files/downloads/L2437/L2437.doc)的上邊界是 10.3 mm，表格固定欄寬 39.3 mm、列高 25.4 mm，已包含間距。Word 的下邊界設為 0，實際留白要從最後一枚貼紙的裁切線算起。11 列貼紙與 10 道間距共佔 11 × 23.8 + 10 × 1.6 = 277.8 mm，A4 紙上下共剩 19.2 mm。

- **原廠設定**　依包裝及原廠空白套印檔，上緣 10.3 mm，下緣 8.9 mm。
- **上下置中**　上緣與下緣各 9.6 mm。
- **反向進紙**　上緣 8.9 mm，下緣 10.3 mm。

在「進紙方向與邊界」下載校正頁，不需要先選豆款。請以 A4、實際大小 100% 在白紙試印，關閉「符合頁面」。確認刻度線為 100 mm，疊在貼紙上透光核對。若每格都偏上 1 mm，請把上邊界增加 1 mm。若每格都偏左 1 mm，請把左邊界增加 1 mm。若越往下偏差越大，請先檢查列印縮放和垂直間距。正式列印時，直式標籤會自動轉向並對齊校正頁的格子，預覽中的虛線不會印出。

## Hosted source

`hosted/` holds the ChatGPT Sites app and its D1 migrations, without the live Site ID. See [its setup instructions](hosted/README.md). The Sites plugin manages its own working copy under `sites/bean-studio/`. When updating this project, mirror changed source files between those directories, keeping the Site ID in the plugin checkout only.

## Run locally

Requires Python 3.11 and a running MongoDB server. The app binds to [127.0.0.1:5001](http://127.0.0.1:5001). On this Mac, the existing `.venv` and `.env` are ready. Run `.venv/bin/python app.py` or double-click `Start Cafe 59 Beans.command` after stopping any existing instance.

For a new checkout, create `.env` from [.env.example](.env.example) and install the dependencies.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

The lockfile also supports `pipenv sync --dev` followed by `pipenv run python app.py`.

## Shared editing and data

- Everyone who can reach the app can edit, restore backups and read costs. There is no login. Keep it on a trusted private network. Starting it with the command above limits access to this computer. For phone access on a trusted LAN, bind to the Mac’s LAN address with `.venv/bin/python -m flask --app app run --host <LAN-IP> --port 5001` and visit that address from the phone. Direct sharing appears when the browser supports file sharing. Otherwise save the PNG and share it from Files or Photos.
- All users of one running server share the same database. `DEFAULT_DB=local` reads `MONGO_URI_LOCAL`. `DEFAULT_DB=online` reads `MONGO_URI` after restart. Both explicitly select `COFFEE_DB_NAME=coffee_bean_studio`, independent of the database in the URI. Use a dedicated name beginning with `coffee_`. The two targets are independent. There is no automatic sync or fallback.
- The `workspace` collection holds one revisioned document. An empty database starts with the eight beans and November 2026 menu from the supplied photo. Writes require the last read revision. Idle clients check for changes every 20 seconds. Menu actions save automatically. Full bean forms and stock settings use explicit saves. A conflict asks you to reload rather than overwriting someone else’s edit. This small-workspace format has a 9 MiB JSON limit. Only data is stored, and files are rendered on demand.
- Each database keeps its own recovery points. Restoring a previous version, applying a confirmed MongoDB sync, importing JSON and autosaving all use the same policy. The newest version is checked on each save, without an idle timer. Versions expire after two calendar months at the same UTC time, clamped to the last day of a shorter month. Expired versions immediately disappear from reads. D1 uses an indexed delete in the save transaction. MongoDB prunes on the next eligible snapshot and uses a separate `workspace_versions` collection. Downloads and sync include the selected data only. They never copy version history.
- The historical `render.yaml` describes Render hosting. This project has no public access controls. Do not expose the admin app publicly. Keep `.env`, local exports, and backups out of Git.
- UI language is independent of the text on the stationery. Profile names, tasting notes and processing methods are printed as entered. See [artwork and fonts](ARTWORK.md).

## Verification

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q
```

Tests use an in-memory MongoDB substitute. They cover recovery, throttling, calendar expiry and interrupted writes. They check revision conflicts, bad imports, serving and rotating PNGs, hidden costs, menu sizes, PDF placement and pagination.

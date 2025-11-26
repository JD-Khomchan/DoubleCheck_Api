//------------------------------------------------------
//  DoubleCheck QC Monitor - Full app.js
//------------------------------------------------------

const status = document.getElementById('status');
const body = document.getElementById('body');
const hdr = document.getElementById('hdr');
const topInput = document.getElementById('top');
const hoursInput = document.getElementById('hours');
const filterLine = document.getElementById('filterLine');
const totalRows = document.getElementById('totalRows');
const lastUpdate = document.getElementById('lastUpdate');
const activeLines = document.getElementById('activeLines');
const nextRefresh = document.getElementById('nextRefresh');
const autoRefreshBtn = document.getElementById('autoRefresh');
const autoText = document.getElementById('autoText');
const viewMode = document.getElementById('viewMode');
const recentView = document.getElementById('recentView');
const timelineView = document.getElementById('timelineView');
const timelineContent = document.getElementById('timelineContent');
const hoursGroup = document.getElementById('hoursGroup');
const hourDetails = document.getElementById('hourDetails');
const hourDetailsTitle = document.getElementById('hourDetailsTitle');
const closeHourDetails = document.getElementById('closeHourDetails');
const hourHdr = document.getElementById('hourHdr');
const hourBody = document.getElementById('hourBody');

// Modal elements
const hourModalBackdrop = document.getElementById('hourModalBackdrop');
const hourModalTitle = document.getElementById('hourModalTitle');
const hourModalClose = document.getElementById('hourModalClose');
const hourModalHdr = document.getElementById('hourModalHdr');
const hourModalBody = document.getElementById('hourModalBody');
const hourModalSql = document.getElementById('hourModalSql');
const hourModalCopy = document.getElementById('hourModalCopy');
const hourModalSqlMode = document.getElementById('hourModalSqlMode');

let autoRefreshInterval = null;
let countdownInterval = null;
let nextRefreshTime = null;
let currentMode = 'recent';
let isFetching = false;
let timelineRowsMap = new Map(); // key -> array of rows for that hour

// Delegate clicks on timeline cards to support clicks on child elements
timelineContent.addEventListener('click', (e)=>{
    const card = e.target.closest && e.target.closest('.timeline-card');
    if (!card) return;
    const key = card.dataset.key;
    if (!key) return;

    console.debug('[timeline] card clicked, key=', key);

    // reconstruct frameDate from key: "YYYY-M-D-H"
    const parts = key.split('-').map(p=>Number(p));
    if (parts.length !== 4) return;
    const [y, m, d, h] = parts;
    const frameDate = new Date(y, m-1, d, h, 0, 0, 0);

    const rows = timelineRowsMap.get(key) || [];
    const statsItem = { RecordCount: rows.length };
    // visual flash to show click was received
    card.style.boxShadow = '0 6px 18px rgba(0,0,0,0.12), 0 0 0 4px rgba(250, 180, 50, 0.12)';
    setTimeout(()=>{ card.style.boxShadow = ''; }, 1200);

    showHourDetails(key, frameDate, statsItem);

    // fallback: if neither modal nor inline panel became visible, notify the user
    setTimeout(()=>{
        try{
            const modalOpen = hourModalBackdrop && hourModalBackdrop.style.display === 'flex';
            const inlineOpen = hourDetails && hourDetails.style.display === 'block';
            if (!modalOpen && !inlineOpen){
                alert(`คลิก: ${key} — แต่รายละเอียดยังไม่ปรากฏ (ลองเปิด DevTools Console เพื่อดู error)`);
            }
        }catch(e){ /* ignore */ }
    }, 300);
});

const VISIBLE_KEYS = [
    'LINE','MODEL','TYPE','FEEDER_NO',
    'BARCODE','PARTS_NO','LOAD_DT','validation_date'
];

const LABELS = {
    LINE: 'Line',
    MODEL: 'Model',
    TYPE: 'Type',
    FEEDER_NO: 'Feeder No',
    BARCODE: 'Barcode',
    PARTS_NO: 'Parts No',
    LOAD_DT: 'Load Time',
    validation_date: 'Validation Time'
};

// ------------------------------------------------------
// Helper Functions
// ------------------------------------------------------

function formatTime(v){
    if (!v) return '-';
    const d = new Date(v);
    if (isNaN(d)) return v;
    return d.toLocaleString('th-TH', {
        day:'2-digit', month:'2-digit', year:'numeric',
        hour:'2-digit', minute:'2-digit', second:'2-digit'
    });
}

function formatShortTime(v){
    if (!v) return '-';
    const d = new Date(v);
    if (isNaN(d)) return v;
    return d.toLocaleString('th-TH',{ hour:'2-digit', minute:'2-digit' });
}

function getTimeDiff(dateStr){
    if (!dateStr) return null;
    const now = new Date();
    const date = new Date(dateStr);
    return Math.floor((now - date)/60000);
}

// Prefer several possible load time fields from API rows
function getLoadDateFromRow(r){
    if (!r) return null;
    return r.LOAD_DT || r.load_dt || r.load_time || r.loadTime || r.Load_dt || r.LoadTime || null;
}

function buildHeaders(){
    hdr.innerHTML = '';
    VISIBLE_KEYS.forEach(k=>{
        const th = document.createElement('th');
        th.textContent = LABELS[k] || k;
        hdr.appendChild(th);
    });
}

function buildHourHeaders(){
    hourHdr.innerHTML = '';
    VISIBLE_KEYS.forEach(k=>{
        const th = document.createElement('th');
        th.textContent = LABELS[k] || k;
        hourHdr.appendChild(th);
    });
}

function buildModalHourHeaders(){
    if (!hourModalHdr) return;
    hourModalHdr.innerHTML = '';
    VISIBLE_KEYS.forEach(k=>{
        const th = document.createElement('th');
        th.textContent = LABELS[k] || k;
        hourModalHdr.appendChild(th);
    });
}

// ------------------------------------------------------
// Render Recent Table
// ------------------------------------------------------

function render(rows){
    body.innerHTML = '';
    if (!rows || rows.length === 0){
        body.innerHTML = '<tr><td colspan="8" class="no-data">ไม่มีข้อมูล</td></tr>';
        return;
    }

    buildHeaders();

    rows.forEach((r, idx)=>{
        const tr = document.createElement('tr');

        // ⭐ ไฮไลต์แถวแรก (ข้อมูลล่าสุดที่สุด)
        if (idx === 0) {
            tr.classList.add("highlight-row");
        }

        VISIBLE_KEYS.forEach(k=>{
            const td = document.createElement('td');
            const value = r[k];

            if (k === 'LINE'){
                td.innerHTML = `<span class="line-badge">${value || '-'}</span>`;
            }
            else if (k === 'LOAD_DT' || k === 'validation_date'){
                const formatted = formatTime(value);
                const mins = getTimeDiff(value);
                let cls = '';
                if (mins !== null){
                    if (mins < 60) cls = 'recent-data';
                    else if (mins > 240) cls = 'old-data';
                }
                td.innerHTML = `<span class="${cls}">${formatted}</span>`;
            }
            else{
                td.textContent = value || '-';
            }

            tr.appendChild(td);
        });

        body.appendChild(tr);
    });
}

// ------------------------------------------------------
// Render Timeline
// ------------------------------------------------------

function renderTimeline(stats) {
    timelineContent.innerHTML = '';

    const hoursBack = Number(hoursInput.value) || 24;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentDate = now.getDate();
    const currentHour = now.getHours();

    // Create full hour frame list
    let hourFrames = [];
    for (let i = 0; i < hoursBack; i++) {
        const d = new Date(currentYear, currentMonth, currentDate, currentHour - i, 0, 0, 0);

        hourFrames.push({
            date: d,
            hour: d.getHours(),
            stats: null
        });
    }

    // Match API stats into hour slots
    hourFrames.forEach(frame => {
        const found = stats.find(
            s =>
                new Date(s.Date).toDateString() === frame.date.toDateString() &&
                s.Hour === frame.hour
        );
        if (found) frame.stats = found;
    });

    // Render
    hourFrames.forEach(frame => {
        const s = frame.stats;

        const hasData = s && s.RecordCount > 0;

    const card = document.createElement('div');
        card.className = 'timeline-card';

        // Apply red/green theme
        if (hasData) {
            card.style.borderLeft = "6px solid #10b981";        // green
            card.style.background = "#E6F9F0";                  // soft green background
        } else {
            card.style.borderLeft = "6px solid #ef4444";        // red
            card.style.background = "#FDEDED";                  // soft red background
        }

        const dateStr = frame.date.toLocaleDateString('th-TH', {
            day: '2-digit',
            month: 'short'
        });
        const hourStr = `${String(frame.hour).padStart(2,'0')}:00 น.`;

        let count = s ? s.RecordCount : 0;
        let lines = s ? s.UniqueLines : 0;
        let first = s ? formatShortTime(s.FirstRecord) : "-";
        let last = s ? formatShortTime(s.LastRecord) : "-";

        // number coloring
        const numColor = hasData ? "#059669" : "#b91c1c";

        card.innerHTML = `
            <div class="timeline-hour" style="color:${numColor}; font-size:20px; font-weight:700;">
                ${dateStr} | ${hourStr}
            </div>

            <div class="timeline-stats">
                <div class="timeline-stat">
                    <div class="timeline-stat-label">จำนวนข้อมูล</div>
                    <div class="timeline-stat-value" style="color:${numColor}; font-size:20px;">
                        ${count}
                    </div>
                </div>

                <div class="timeline-stat">
                    <div class="timeline-stat-label">Lines</div>
                    <div class="timeline-stat-value">${lines}</div>
                </div>

                <div class="timeline-stat">
                    <div class="timeline-stat-label">Validation แรก</div>
                    <div class="timeline-stat-value">${first}</div>
                </div>

                <div class="timeline-stat">
                    <div class="timeline-stat-label">Validation สุดท้าย</div>
                    <div class="timeline-stat-value">${last}</div>
                </div>
            </div>
        `;

        // attach click handler to show details for this hour
        const key = `${frame.date.getFullYear()}-${frame.date.getMonth()+1}-${frame.date.getDate()}-${frame.date.getHours()}`;
        card.dataset.key = key;
        card.style.cursor = 'pointer';
        card.addEventListener('click', ()=> showHourDetails(key, frame.date, s));

        timelineContent.appendChild(card);
    });
}

function showHourDetails(key, frameDate, statsItem){
    // build title
    console.debug('[timeline] showHourDetails key=', key, 'statsItem=', statsItem);
    const dateStr = frameDate.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year:'numeric' });
    const hourStr = `${String(frameDate.getHours()).padStart(2,'0')}:00`;
    const count = statsItem && statsItem.RecordCount ? statsItem.RecordCount : (timelineRowsMap.get(key)||[]).length;
    const title = `รายละเอียด ${dateStr} | ${hourStr} — ${count} รายการ`;

    // Use modal if available
    const rows = timelineRowsMap.get(key) || [];
    // Build modal content (no record limit)
    if (hourModalBackdrop){
        hourModalTitle.textContent = title;
        buildModalHourHeaders();
        hourModalBody.innerHTML = '';
        // Populate SQL snippet for this hour so user can copy and run locally
        try{
            if (hourModalSql){
                const pad = s => String(s).padStart(2,'0');
                const y = frameDate.getFullYear();
                const m = pad(frameDate.getMonth()+1);
                const d = pad(frameDate.getDate());
                const h = pad(frameDate.getHours());
                const start = `${y}-${m}-${d} ${h}:00:00`;

                const sqlDatetime = `-- Rows for ${y}-${m}-${d} ${h}:00  (LOAD_DT is datetime/datetime2)\nDECLARE @Start DATETIME = '${start}';\nDECLARE @End DATETIME = DATEADD(hour,1,@Start);\n\nSELECT *\nFROM dbo.tbl_smt_doublecheck_qc\nWHERE LOAD_DT >= @Start\n  AND LOAD_DT <  @End\nORDER BY LOAD_DT DESC;`;

                const sqlString = `-- Rows for ${y}-${m}-${d} ${h}:00  (LOAD_DT is string)\nDECLARE @Start DATETIME = '${start}';\nDECLARE @End DATETIME = DATEADD(hour,1,@Start);\n\n-- Use ISDATE + CONVERT (compatible with older SQL Server).\n-- This uses CROSS APPLY to convert LOAD_DT once per row and then filter/order by the converted value.\nSELECT t.*\nFROM dbo.tbl_smt_doublecheck_qc AS t\nCROSS APPLY (SELECT CASE WHEN ISDATE(t.LOAD_DT)=1 THEN CONVERT(datetime, t.LOAD_DT) ELSE NULL END AS LOAD_DT_DT) AS d\nWHERE d.LOAD_DT_DT >= @Start\n  AND d.LOAD_DT_DT <  @End\nORDER BY d.LOAD_DT_DT DESC;`;

                // default to datetime mode
                hourModalSql.value = sqlDatetime;

                // wire selector if present
                if (hourModalSqlMode){
                    hourModalSqlMode.value = 'datetime';
                    hourModalSqlMode.onchange = ()=>{
                        hourModalSql.value = hourModalSqlMode.value === 'string' ? sqlString : sqlDatetime;
                    };
                }
            }
        }catch(e){ console.debug('failed to build sql snippet', e); }

        if (!rows.length) {
            hourModalBody.innerHTML = '<tr><td colspan="8">ไม่มีข้อมูล</td></tr>';
        } else {
            rows.sort((a,b)=> new Date(b.LOAD_DT||0) - new Date(a.LOAD_DT||0));
            rows.forEach(r=>{
                const tr = document.createElement('tr');
                VISIBLE_KEYS.forEach(k=>{
                    const td = document.createElement('td');
                    const value = r[k];
                    if (k === 'LINE') td.innerHTML = `<span class="line-badge">${value||'-'}</span>`;
                    else if (k === 'LOAD_DT' || k === 'validation_date') td.textContent = formatTime(r[k] || r.LOAD_DT || '-');
                    else td.textContent = value || '-';
                    tr.appendChild(td);
                });
                hourModalBody.appendChild(tr);
            });
        }

        hourModalBackdrop.style.display = 'flex';
        // wire up copy button
        if (hourModalCopy){
            hourModalCopy.onclick = async ()=>{
                try{
                    const text = hourModalSql ? hourModalSql.value : '';
                    if (navigator.clipboard && navigator.clipboard.writeText){
                        await navigator.clipboard.writeText(text);
                    } else {
                        // fallback
                        hourModalSql.select();
                        document.execCommand('copy');
                    }
                    hourModalCopy.textContent = 'คัดลอกแล้ว';
                    setTimeout(()=> hourModalCopy.textContent = 'คัดลอก SQL', 1200);
                }catch(e){
                    console.debug('copy failed', e);
                    alert('คัดลอกไม่สำเร็จ: ' + e?.message);
                }
            };
        }
        return;
    }

    // fallback: inline panel
    hourDetailsTitle.textContent = title;
    buildHourHeaders();
    hourBody.innerHTML = '';
        // also show SQL text in inline fallback (so the user can copy)
    try{
        const sqlContainerId = 'hourDetailsSql';
        let sqlEl = document.getElementById(sqlContainerId);
        if (!sqlEl){
            sqlEl = document.createElement('textarea');
            sqlEl.id = sqlContainerId;
            sqlEl.readOnly = true;
            sqlEl.style = 'width:100%; height:120px; margin-top:8px; padding:8px; font-family:Menlo,monospace; font-size:13px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc;';
            hourDetails.appendChild(sqlEl);
        }
        const pad = s => String(s).padStart(2,'0');
        const y = frameDate.getFullYear();
        const m = pad(frameDate.getMonth()+1);
        const d = pad(frameDate.getDate());
        const h = pad(frameDate.getHours());
        const start = `${y}-${m}-${d} ${h}:00:00`;
        const sqlDatetime = `-- Rows for ${y}-${m}-${d} ${h}:00  (LOAD_DT is datetime/datetime2)\nDECLARE @Start DATETIME = '${start}';\nDECLARE @End DATETIME = DATEADD(hour,1,@Start);\n\nSELECT *\nFROM dbo.tbl_smt_doublecheck_qc\nWHERE LOAD_DT >= @Start\n  AND LOAD_DT <  @End\nORDER BY LOAD_DT DESC;`;

        const sqlString = `-- Rows for ${y}-${m}-${d} ${h}:00  (LOAD_DT is string)\nDECLARE @Start DATETIME = '${start}';\nDECLARE @End DATETIME = DATEADD(hour,1,@Start);\n\n-- Use ISDATE + CONVERT (compatible with older SQL Server).\n-- This uses CROSS APPLY to convert LOAD_DT once per row and then filter/order by the converted value.\nSELECT t.*\nFROM dbo.tbl_smt_doublecheck_qc AS t\nCROSS APPLY (SELECT CASE WHEN ISDATE(t.LOAD_DT)=1 THEN CONVERT(datetime, t.LOAD_DT) ELSE NULL END AS LOAD_DT_DT) AS d\nWHERE d.LOAD_DT_DT >= @Start\n  AND d.LOAD_DT_DT <  @End\nORDER BY d.LOAD_DT_DT DESC;`;

        // show datetime variant first, then the string variant as comment
        sqlEl.value = sqlDatetime + "\n\n/* --- If LOAD_DT is stored as string, use this variant instead: */\n\n" + sqlString;
    }catch(e){/* ignore */}
    if (!rows.length){
        hourBody.innerHTML = '<tr><td colspan="8">ไม่มีข้อมูล</td></tr>';
    } else {
        rows.sort((a,b)=> new Date(b.LOAD_DT||0) - new Date(a.LOAD_DT||0));
        rows.forEach(r=>{
            const tr = document.createElement('tr');
            VISIBLE_KEYS.forEach(k=>{
                const td = document.createElement('td');
                const value = r[k];
                if (k === 'LINE') td.innerHTML = `<span class="line-badge">${value||'-'}</span>`;
                else if (k === 'LOAD_DT' || k === 'validation_date') td.textContent = formatTime(r[k] || r.LOAD_DT || '-');
                else td.textContent = value || '-';
                tr.appendChild(td);
            });
            hourBody.appendChild(tr);
        });
    }

    hourDetails.style.display = 'block';
    hourDetails.scrollIntoView({ behavior: 'smooth' });
}

closeHourDetails.addEventListener('click', ()=>{
    hourDetails.style.display = 'none';
});

// Modal close handler
if (hourModalClose && hourModalBackdrop){
    hourModalClose.addEventListener('click', ()=>{
        hourModalBackdrop.style.display = 'none';
    });

    // close when clicking backdrop outside modal
    hourModalBackdrop.addEventListener('click', (e)=>{
        if (e.target === hourModalBackdrop){
            hourModalBackdrop.style.display = 'none';
        }
    });
}

// ------------------------------------------------------
// Stats Update
// ------------------------------------------------------

viewMode.addEventListener('change', ()=>{
    currentMode = viewMode.value;

    const isTimeline = currentMode === 'timeline';

    recentView.style.display = isTimeline ? 'none' : 'block';
    timelineView.style.display = isTimeline ? 'block' : 'none';
    hoursGroup.style.display = isTimeline ? 'flex' : 'none';

    // ซ่อนจำนวนแถวใน timeline
    document.getElementById('top').parentElement.style.display = 
        isTimeline ? 'none' : 'flex';

    fetchData();
});


function updateStats(rows){
    totalRows.textContent = rows.length;
    lastUpdate.textContent = new Date().toLocaleTimeString('th-TH');
    activeLines.textContent = new Set(rows.map(r=>r.LINE)).size;
}

function updateCountdown(){
    if (!nextRefreshTime){
        nextRefresh.textContent = '-';
        return;
    }
    const diff = Math.max(0, Math.floor((nextRefreshTime - Date.now())/1000));
    nextRefresh.textContent = diff + 's';
}

// ------------------------------------------------------
// API Base
// ------------------------------------------------------

const API_BASE =
    (window.location.hostname === "localhost")
        ? window.location.origin
        : window.location.origin;

// ------------------------------------------------------
// Fetch Recent
// ------------------------------------------------------

async function fetchRecentData(){
    const top = Number(topInput.value) || 100;
    const url = `${API_BASE}/api/doublecheck?top=${top}`;
    status.innerHTML = '<span class="loading"></span> กำลังโหลด...';

    try{
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.statusText);

        const rows = await res.json();
        const line = filterLine.value.trim().toUpperCase();

        const filtered = line
            ? rows.filter(r => (r.LINE||'').includes(line))
            : rows;

        // Normalize load date field and sort by load time (latest first)
        const norm = filtered.map(r => ({
            ...r,
            LOAD_DT: getLoadDateFromRow(r) || r.LOAD_DT
        }));

        norm.sort((a,b)=>{
            const da = new Date(a.LOAD_DT || 0);
            const db = new Date(b.LOAD_DT || 0);
            return db - da; // latest first
        });

        render(norm);
        updateStats(norm);

        status.textContent = 'พร้อมใช้งาน';
    }
    catch(e){
        status.textContent = '❌ Error: ' + e.message;
        body.innerHTML = `<tr><td colspan="8">เกิดข้อผิดพลาด: ${e.message}</td></tr>`;
    }
}

// ------------------------------------------------------
// Fetch Timeline
// ------------------------------------------------------

async function fetchTimelineData(){
    // New behavior: fetch full rows and aggregate by LOAD_DT hour.
    const hours = Number(hoursInput.value) || 24;
    // Use server endpoint that returns rows in the requested recent hours window
    const url = `${API_BASE}/api/doublecheck/recent?hours=${hours}`;

    status.innerHTML = '<span class="loading"></span> กำลังโหลด Timeline...';

    try{
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.statusText);

        let rows = await res.json();

        // Optional line filter
        const lineFilter = filterLine.value.trim().toUpperCase();
        if (lineFilter){
            rows = rows.filter(r => (r.LINE||'').includes(lineFilter));
        }

    const now = new Date();
    const windowStart = new Date(now.getTime() - hours * 3600 * 1000);

        // Normalize load fields and group rows by year-month-day-hour using LOAD_DT
        rows = rows.map(r => ({ ...r, LOAD_DT: getLoadDateFromRow(r) || r.LOAD_DT }));

        // Group rows and also collect per-hour row lists for details
        const map = new Map();
        const perHourRows = new Map();
        rows.forEach(r => {
            const raw = r.LOAD_DT;
            if (!raw) return;
            const d = new Date(raw);
            if (isNaN(d)) return;

            // skip rows outside the requested window
            if (d < windowStart || d > now) return;

            const key = `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}-${d.getHours()}`;
            let entry = map.get(key);
            if (!entry){
                entry = {
                    Date: new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString(),
                    Hour: d.getHours(),
                    RecordCount: 0,
                    UniqueLinesSet: new Set(),
                    FirstRecord: d.toISOString(),
                    LastRecord: d.toISOString()
                };
                map.set(key, entry);
            }

            entry.RecordCount++;
            entry.UniqueLinesSet.add((r.LINE||'').toString());

            if (new Date(entry.FirstRecord) > d) entry.FirstRecord = d.toISOString();
            if (new Date(entry.LastRecord) < d) entry.LastRecord = d.toISOString();

            // add row to per-hour list
            const arr = perHourRows.get(key) || [];
            arr.push({ ...r, LOAD_DT: raw });
            perHourRows.set(key, arr);
        });

    // Save the per-hour rows map for click details
    timelineRowsMap = perHourRows;
    console.debug('[timeline] collected per-hour rows, keys=', Array.from(timelineRowsMap.keys()).slice(0,10));

    // Build stats array for the last `hours` frames (from now backwards)
        const stats = [];
        for (let i = 0; i < hours; i++){
            const frame = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - i, 0,0,0);
            const key = `${frame.getFullYear()}-${frame.getMonth()+1}-${frame.getDate()}-${frame.getHours()}`;
            const found = map.get(key);
            if (found){
                stats.push({
                    Date: found.Date,
                    Hour: found.Hour,
                    RecordCount: found.RecordCount,
                    UniqueLines: found.UniqueLinesSet.size,
                    FirstRecord: found.FirstRecord,
                    LastRecord: found.LastRecord
                });
            } else {
                stats.push({
                    Date: frame.toISOString(),
                    Hour: frame.getHours(),
                    RecordCount: 0,
                    UniqueLines: 0,
                    FirstRecord: null,
                    LastRecord: null
                });
            }
        }

        // Stats are in recent-to-older order (same as previous implementation)
        renderTimeline(stats);

        const total = stats.reduce((a,b)=>a+(b.RecordCount||0),0);
        totalRows.textContent = total;
        lastUpdate.textContent = new Date().toLocaleTimeString('th-TH');
        activeLines.textContent = stats.length ? Math.max(...stats.map(s=>s.UniqueLines||0)) : 0;

        status.textContent = 'พร้อมใช้งาน';
    }
    catch(e){
        status.textContent = '❌ Error: ' + e.message;
        timelineContent.innerHTML = `<div class="no-data">เกิดข้อผิดพลาด: ${e.message}</div>`;
    }
}

// ------------------------------------------------------
// Fetch Controller
// ------------------------------------------------------

async function fetchData(){
    if (isFetching) return;
    isFetching = true;

    try{
        if (currentMode === 'recent'){
            await fetchRecentData();
        } else {
            await fetchTimelineData();
        }

        if (autoRefreshInterval){
            nextRefreshTime = Date.now() + 60000;
        }
    }
    finally{
        isFetching = false;
    }
}

// ------------------------------------------------------
// Auto Refresh Functions
// ------------------------------------------------------

function startAuto(){
    if (autoRefreshInterval) return;

    fetchData();

    autoRefreshInterval = setInterval(fetchData, 60000);

    nextRefreshTime = Date.now() + 60000;

    countdownInterval = setInterval(updateCountdown, 1000);

    autoRefreshBtn.classList.add("active");
    autoText.textContent = "⏱ ปิดรีเฟรชอัตโนมัติ";
}

function stopAuto(){
    clearInterval(autoRefreshInterval);
    clearInterval(countdownInterval);

    autoRefreshInterval = null;
    countdownInterval = null;
    nextRefreshTime = null;
    nextRefresh.textContent = "-";

    autoRefreshBtn.classList.remove("active");
    autoText.textContent = "⏱ เปิดรีเฟรชอัตโนมัติ";
}

// ------------------------------------------------------
// Event Listeners
// ------------------------------------------------------

viewMode.addEventListener('change', ()=>{
    currentMode = viewMode.value;
    recentView.style.display = currentMode === 'recent' ? 'block' : 'none';
    timelineView.style.display = currentMode === 'timeline' ? 'block' : 'none';
    hoursGroup.style.display = currentMode === 'timeline' ? 'flex' : 'none';
    fetchData();
});

document.getElementById('refresh').addEventListener('click', ()=>{
    fetchData();
    if (autoRefreshInterval){
        nextRefreshTime = Date.now() + 60000;
    }
});

autoRefreshBtn.addEventListener('click', ()=>{
    if (autoRefreshInterval){
        stopAuto();
    } else {
        startAuto();
    }
});

filterLine.addEventListener('keyup', e=>{
    if (e.key === 'Enter') fetchData();
});

// ------------------------------------------------------
// INITIAL LOAD + Start Auto Refresh Immediately
// ------------------------------------------------------

fetchData();
startAuto();

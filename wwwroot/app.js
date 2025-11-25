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

let autoRefreshInterval = null;
let countdownInterval = null;
let nextRefreshTime = null;
let currentMode = 'recent';
let isFetching = false;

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

function buildHeaders(){
    hdr.innerHTML = '';
    VISIBLE_KEYS.forEach(k=>{
        const th = document.createElement('th');
        th.textContent = LABELS[k] || k;
        hdr.appendChild(th);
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

        timelineContent.appendChild(card);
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
    const url = `${API_BASE}/api/doublecheck`;
    status.innerHTML = '<span class="loading"></span> กำลังโหลด...';

    try{
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.statusText);

        const rows = await res.json();
        const line = filterLine.value.trim().toUpperCase();

        const filtered = line
            ? rows.filter(r => (r.LINE||'').includes(line))
            : rows;

        render(filtered);
        updateStats(filtered);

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
    const hours = Number(hoursInput.value) || 24;
    const url = `${API_BASE}/api/doublecheck/timeline?hours=${hours}`;

    status.innerHTML = '<span class="loading"></span> กำลังโหลด Timeline...';

    try{
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.statusText);

        let stats = await res.json();

        stats.sort((a,b)=>{
            if (a.Date === b.Date) return b.Hour - a.Hour;
            return new Date(b.Date) - new Date(a.Date);
        });

        renderTimeline(stats);

        const total = stats.reduce((a,b)=>a+(b.RecordCount||0),0);
        totalRows.textContent = total;
        lastUpdate.textContent = new Date().toLocaleTimeString('th-TH');
        activeLines.textContent = Math.max(...stats.map(s=>s.UniqueLines||0));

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

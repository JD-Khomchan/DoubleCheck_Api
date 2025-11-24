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
        return d.toLocaleString('th-TH',{
            hour:'2-digit', minute:'2-digit'
        });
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

    function render(rows){
        body.innerHTML = '';
        if (!rows || rows.length === 0){
            body.innerHTML = '<tr><td colspan="8" class="no-data">ไม่มีข้อมูล</td></tr>';
            return;
        }

        buildHeaders();

        rows.forEach(r=>{
            const tr = document.createElement('tr');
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

    function renderTimeline(stats){
        timelineContent.innerHTML = '';
        if (!stats || stats.length === 0){
            timelineContent.innerHTML = '<div class="no-data">ไม่มีข้อมูล Timeline</div>';
            return;
        }

        stats.forEach(s=>{
            const card = document.createElement('div');
            const hasData = s.RecordCount > 0;

            card.className = hasData
                ? 'timeline-card'
                : 'timeline-card no-data-hour';

            const date = new Date(s.Date);
            const dateStr = date.toLocaleDateString('th-TH',{day:'2-digit', month:'short'});
            const hourStr = `${String(s.Hour).padStart(2,'0')}:00`;

            card.innerHTML = `
                <div class="timeline-hour">
                    ${dateStr} | ${hourStr} น.
                    ${hasData ? '✅' : '❌ ไม่มีข้อมูล'}
                </div>
                ${hasData ? `
                <div class="timeline-stats">
                    <div class="timeline-stat">
                        <div class="timeline-stat-label">จำนวนข้อมูล</div>
                        <div class="timeline-stat-value">${s.RecordCount}</div>
                    </div>
                    <div class="timeline-stat">
                        <div class="timeline-stat-label">Lines</div>
                        <div class="timeline-stat-value">${s.UniqueLines}</div>
                    </div>
                    <div class="timeline-stat">
                        <div class="timeline-stat-label">Validation แรก</div>
                        <div class="timeline-stat-value">${formatShortTime(s.FirstRecord)}</div>
                    </div>
                    <div class="timeline-stat">
                        <div class="timeline-stat-label">Validation สุดท้าย</div>
                        <div class="timeline-stat-value">${formatShortTime(s.LastRecord)}</div>
                    </div>
                </div>` :
                `<div style="color:#ef4444; margin-top:8px;">
                    ⚠️ ช่วงเวลานี้ไม่มี snapshot
                </div>`}
            `;

            timelineContent.appendChild(card);
        });
    }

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

    const API_BASE = (window.location.port === '5500')
        ? 'http://localhost:5016'
        : window.location.origin;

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

            render(filtered);
            updateStats(filtered);

            status.textContent = 'พร้อมใช้งาน';
        }
        catch(e){
            status.textContent = '❌ Error: ' + e.message;
            body.innerHTML = `<tr><td colspan="8">เกิดข้อผิดพลาด: ${e.message}</td></tr>`;
        }
    }

    async function fetchTimelineData(){
        const hours = Number(hoursInput.value) || 24;
        const url = `${API_BASE}/api/doublecheck/timeline?hours=${hours}`;
        status.innerHTML = '<span class="loading"></span> กำลังโหลด Timeline...';

        try{
            const res = await fetch(url);
            if (!res.ok) throw new Error(res.statusText);

            const stats = await res.json();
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

    function startAutoRefresh(){
        if (autoRefreshInterval) return;

        autoRefreshInterval = setInterval(fetchData, 60000);
        countdownInterval = setInterval(updateCountdown,1000);
        nextRefreshTime = Date.now() + 60000;
        autoRefreshBtn.classList.add('active');
        autoText.textContent = 'ปิดรีเฟรชอัตโนมัติ';
    }

    function stopAutoRefresh(){
        clearInterval(autoRefreshInterval);
        clearInterval(countdownInterval);
        autoRefreshInterval = null;
        countdownInterval = null;
        nextRefreshTime = null;

        autoRefreshBtn.classList.remove('active');
        autoText.textContent = 'เปิดรีเฟรชอัตโนมัติ';
        nextRefresh.textContent = '-';
    }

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
            stopAutoRefresh();
        } else {
            startAutoRefresh();
        }
    });

    filterLine.addEventListener('keyup', e=>{
        if (e.key === 'Enter') fetchData();
    });

    fetchData();

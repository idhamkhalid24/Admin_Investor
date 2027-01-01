// ============================================================
// INVESTOR TRACKER - ADMIN PANEL
// Backend: Supabase (project yang sama dengan aplikasi_admin_only)
// ============================================================

// --- GANTI SESUAI KEBUTUHAN ---
const SUPABASE_URL = 'https://ismjupxoiywttkrekmfg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzbWp1cHhvaXl3dHRrcmVrbWZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyNzc4MDEsImV4cCI6MjA5NDg1MzgwMX0.WVwqEdkPQ_x9NWR8QXTm85mIAvN8d9V2FaMJ2NiAMC0';
const EDGE_FUNCTION_BASE_URL = 'https://ulxirpihvpgcgmkontnp.supabase.co/functions/v1/rocky-notif';
const SESSION_KEY = 'investor_tracker_admin_session_v2';
// --------------------------------

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function getStoredAdminSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token || !parsed.admin) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function getAdminData() {
  return getStoredAdminSession()?.admin || {};
}

async function callAdminEdge(path, payload = {}) {
  const session = getStoredAdminSession();
  const headers = { 'Content-Type': 'application/json' };
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  const res = await fetch(`${EDGE_FUNCTION_BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function verifyAdminInvestorPin(pin) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) return { ok: false, error: 'PIN wajib diisi' };
  const { res, data } = await callAdminEdge('/auth-admin-investor-verify', { pin: cleanPin });
  if (res.status === 401 && /sesi/i.test(String(data.error || ''))) {
    localStorage.removeItem(SESSION_KEY);
    toast(data.error || 'Sesi berakhir, silakan login ulang', true);
    renderPinScreen();
    return { ok: false, sessionExpired: true };
  }
  return { ok: Boolean(res.ok && data.ok), error: data.error || 'PIN salah' };
}

async function notifyInvestorDirect(investorId, type, title, body) {
  try {
    if (!investorId) return;
    await callAdminEdge('/notify-investor-direct', {
      investor_id: investorId,
      type,
      title,
      body,
    });
  } catch (err) {
    console.warn('[NOTIF INVESTOR] Gagal:', err);
  }
}
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const rp = (n) => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(Number(n || 0)))}`;
const now = () => new Date();
const dateKey = (d = now()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthKey = (d = now()) => dateKey(d).slice(0, 7);
const normName = (v) => String(v || '').replace(/\s+/g, ' ').trim().toUpperCase();

window.formatRupiahInput = function(el) {
  let val = el.value.replace(/[^0-9]/g, '');
  if (!val) { el.value = ''; return; }
  el.value = parseInt(val, 10).toLocaleString('id-ID');
};
window.parseRupiahInput = function(val) {
  return Number(String(val).replace(/[^0-9]/g, '')) || 0;
};
function last12Months() {
  const out = [];
  const base = now();
  for (let i = 0; i < 12; i++) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    out.push(monthKey(d));
  }
  return out;
}

const state = {
  page: 'dashboard',
  investors: [],
  projects: [],
  batches: [],
  investorProducts: [],
  distributions: [],
  batchStats: {},
  statsRange: 3,
  catalog: [],       // investment_batch_catalog
  purchases: [],     // investment_purchases dengan detail
};

function toast(msg, err = false) {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'toast show' + (err ? ' err' : '');
  setTimeout(() => { el.className = 'toast'; }, 2600);
}
function setBusy(v) { $('loading').className = v ? 'loading show' : 'loading'; }

// ============ AUTH (PIN) ============
let pinBuffer = '';
function renderPinScreen() {
  $('app').innerHTML = `
    <div class="pin-screen">
      <div style="text-align:center; margin-bottom:20px;">
        <div style="font-weight:900;font-size:24px;color:#000;">Investor Tracker</div>
        <div class="meta" style="color:#000;font-weight:700;">Masukkan Username dan PIN admin</div>
      </div>
      
      <div style="display:flex; flex-direction:column; gap:12px; margin-top:10px; width:100%; max-width:300px;">
        <input type="text" id="loginUsername" class="input" placeholder="Username (contoh: admin)" style="text-align:center;font-weight:bold;text-transform:lowercase; padding:12px">
        <div style="position:relative">
          <input type="password" pattern="[0-9]*" inputmode="numeric" id="loginPin" class="input" placeholder="PIN Angka" style="text-align:center;font-weight:bold;letter-spacing:4px; padding:12px; width:100%; box-sizing:border-box" onkeydown="if(event.key==='Enter') attemptLogin()">
          <button onclick="togglePin()" style="position:absolute; right:12px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--text-muted); cursor:pointer"><i id="eyeIcon" class="fas fa-eye"></i></button>
        </div>
      </div>
      <button class="btn success full" style="padding:14px; margin-top:20px; max-width:300px;" onclick="attemptLogin()"><i class="fas fa-sign-in-alt"></i> Masuk</button>
    </div>
  `;
}

window.togglePin = function() {
  const pinInput = $('loginPin');
  const eyeIcon = $('eyeIcon');
  if (pinInput.type === 'password') {
    pinInput.type = 'text'; 
    eyeIcon.className = 'fas fa-eye-slash';
  } else {
    pinInput.type = 'password';
    eyeIcon.className = 'fas fa-eye';
  }
};

window.attemptLogin = async function () {
  const username = ($('loginUsername')?.value || '').trim();
  const pin = ($('loginPin')?.value || '').trim();

  if (!username || !pin) return toast('Masukkan Username dan PIN!', true);

  setBusy(true);
  try {
    const res = await fetch(`${EDGE_FUNCTION_BASE_URL}/auth-admin-investor-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, pin }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.sessionToken || !data.admin) {
      return toast(data.error || 'Username atau PIN salah', true);
    }

    localStorage.removeItem('investor_tracker_admin_session_v1');
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: data.sessionToken, admin: data.admin }));
    boot();
  } catch (e) {
    console.error(e);
    toast('Gagal terhubung ke server login', true);
  } finally {
    setBusy(false);
  }
};
window.logoutAdmin = function () {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('investor_tracker_admin_session_v1');
  renderPinScreen();
};

// ============ DATA LOADERS ============
async function loadInvestors() {
  const { data, error } = await sb.from('investors').select('*').order('created_at', { ascending: false });
  if (!error) state.investors = data || [];
}
async function loadBatches() {
  const { data, error } = await sb.from('investment_batches').select('*, investors(name,phone)').order('created_at', { ascending: false });
  if (!error) state.batches = data || [];
}
async function loadProjects() {
  const { data, error } = await sb.from('projects').select('*').order('created_at', { ascending: false });
  if (!error) state.projects = data || [];
}
async function loadInvestorProducts() {
  const { data, error } = await sb.from('produk').select('*').eq('is_investor', true);
  if (!error) state.investorProducts = data || [];
}
async function loadDistributions() {
  const { data, error } = await sb.from('profit_distributions').select('*, investment_batches(batch_name, investor_id, investors(name))').order('created_at', { ascending: false }).limit(100);
  if (!error) state.distributions = data || [];
}

const adminInvestorArchiveClient = (typeof window !== 'undefined' && window.SamsungArchive)
  ? window.SamsungArchive.createClient({
      namespace: 'rocky_pusat',
      supabaseUrl: SUPABASE_URL,
      supabaseAnonKey: SUPABASE_ANON_KEY
    })
  : null;

// Ambil transaksi 1 bulan dari tabel `transactions` (gabung Live Supabase + Arsip Samsung tanpa duplikat).
async function fetchMonthTransactions(mk) {
  const out = [];
  let from = 0;
  const pageSize = 1000;
  for (let i = 0; i < 10; i++) {
    const to = from + pageSize - 1;
    const { data, error } = await sb.from('transactions').select('id,data')
      .eq('data->>monthKey', mk).range(from, to);
    if (error) { console.error('fetchMonthTransactions', error); break; }
    if (!data || !data.length) break;
    out.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  const liveRows = out.map(r => ({ id: r.id, ...(r.data || {}) }));
  if (adminInvestorArchiveClient && mk) {
    try {
      const lockedSet = await adminInvestorArchiveClient.getLockedMonthsSet().catch(() => new Set());
      if (mk < monthKey() || lockedSet.has(mk)) {
        const archRes = await adminInvestorArchiveClient.fetchRecords('transactions', { month: mk, lockedOnly: true });
        const archRows = (archRes?.rows || []).map(r => ({ id: r.id, ...((r && r.data && typeof r.data === 'object') ? r.data : r) }));
        if (archRows.length && window.SamsungArchive) {
          return window.SamsungArchive.mergeRows(archRows, liveRows, 'id');
        }
      }
    } catch (_) {}
  }
  return liveRows;
}

function parseNoteLines(note) {
  return String(note || '').split(/\r?\n/).map(line => {
    const parts = line.split(/ qty /i);
    const name = normName(parts[0] || '');
    const qty = parts.length > 1 ? (parseInt(parts[1], 10) || 1) : 1;
    return { name, qty };
  }).filter(l => l.name);
}

// Hitung omzet & modal per batch investor dari transaksi N bulan terakhir.
async function computeAllBatchStats(monthsBack = 3) {
  const finalStats = {};
  state.batches.forEach(b => {
    const bName = String(b.batch_name).trim().toLowerCase();
    const assignedProj = (state.projects || []).find(p => String(p.name).trim().toLowerCase() === bName);
    const projId = assignedProj ? assignedProj.id : null;
    
    const batchProduct = (state.investorProducts || []).find(p => 
      p.investor_batch_id === b.id || 
      (projId && p.investor_batch_id === projId)
    );
    const initPersen = batchProduct ? Number(batchProduct.persentase_keuntungan_investor || 30) : 30;

    finalStats[b.id] = { omzet: 0, modal: 0, netProfit: 0, investorShare: 0, ownerShare: 0, txCount: 0, needsReview: 0, persen: initPersen, batchName: b.batch_name };
  });
  const productMap = new Map(state.investorProducts.map(p => [normName(p.nama_produk), p]));
  if (!productMap.size) { state.batchStats = finalStats; return; }

  const months = last12Months();
  let monthIndex = 0;

  // Ambil batch yang statusnya AKTIF
  const activeBatches = state.batches.filter(b => String(b.status).toUpperCase() === 'ACTIVE');

  for (const mk of months) {
    const inPeriod = monthIndex < monthsBack;
    const isCurrentMonth = mk === monthKey();
    monthIndex++;
    const txs = await fetchMonthTransactions(mk);
    for (const t of txs) {
      if (t.deleted) continue;
      if (t.note && t.note.startsWith('[MANUAL_PROFIT]')) {
        const match = t.note.match(/BATCH_ID=([a-zA-Z0-9-]+)\s+AMOUNT=([-0-9.]+)/);
        if (match) {
          const bId = match[1];
          const pAmt = Number(match[2]);
          if (finalStats[bId]) {
            if (isCurrentMonth) finalStats[bId].currentShare = (finalStats[bId].currentShare || 0) + pAmt;
            else finalStats[bId].allShare = (finalStats[bId].allShare || 0) + pAmt;
            if (inPeriod) {
              finalStats[bId].investorShare += pAmt;
              finalStats[bId].netProfit += pAmt;
              finalStats[bId].txCount += 1;
            }
          }
        }
        continue;
      }
      const lines = parseNoteLines(t.note);
      if (!lines.length) continue;
      
      let lineTotal = 0;
      let txAssignedToBatch = new Set();
      
      for (const line of lines) {
        const prod = productMap.get(line.name);
        if (!prod) continue;
        const bId = prod.investor_batch_id;
        if (!bId) continue;
        
        let pName = '';
        const assignedBatch = state.batches.find(x => x.id === bId);
        if (assignedBatch) {
          pName = String(assignedBatch.batch_name).trim().toLowerCase();
        } else {
          const assignedProj = state.projects.find(x => x.id === bId);
          if (assignedProj) pName = String(assignedProj.name).trim().toLowerCase();
          else continue;
        }
        
        const txTime = new Date(t.created_at || t.createdAt || t.dateKey || 0).getTime();
        const eligibleBatches = activeBatches.filter(b => {
          if (String(b.batch_name).trim().toLowerCase() !== pName) return false;
          // Gunakan start_date (Bulan Aktif) jika ada, jika tidak fallback ke created_at
          const bTime = new Date(b.start_date || b.created_at || 0).getTime();
          return bTime <= txTime;
        });

        const eligibleProjCap = eligibleBatches.reduce((sum, b) => sum + Number(b.amount_invested || 0), 0);
        if (eligibleProjCap === 0) continue; // Abaikan jika belum ada investor yang join pada saat transaksi ini

        const omzetLine = line.qty * Number(prod.harga_jual || 0);
        const modalLine = line.qty * Number(prod.modal || 0);
        const persen = Number(prod.persentase_keuntungan_investor || 30);
        const netProfitLine = omzetLine - modalLine;
        const invShareLine = netProfitLine * (persen / 100);
        
        lineTotal += omzetLine;
        
        // Distribusi profit HANYA ke investor yang eligible pada tanggal transaksi
        for (const pb of eligibleBatches) {
          const ratio = Number(pb.amount_invested || 0) / eligibleProjCap;
          
          if (isCurrentMonth) finalStats[pb.id].currentShare = (finalStats[pb.id].currentShare || 0) + (invShareLine * ratio);
          else finalStats[pb.id].allShare = (finalStats[pb.id].allShare || 0) + (invShareLine * ratio);
          if (inPeriod) {
            finalStats[pb.id].omzet += (omzetLine * ratio);
            finalStats[pb.id].modal += (modalLine * ratio);
            finalStats[pb.id].netProfit += (netProfitLine * ratio);
            finalStats[pb.id].investorShare += (invShareLine * ratio);
            finalStats[pb.id].ownerShare += ((netProfitLine - invShareLine) * ratio);
          }
          finalStats[pb.id].persen = persen;
          
          txAssignedToBatch.add(pb.id);
        }
      }
      
      const mismatch = Math.abs(lineTotal - Number(t.amount || 0)) > 1;
      
      txAssignedToBatch.forEach(bId => {
        finalStats[bId].txCount += 1;
        if (mismatch) finalStats[bId].needsReview += 1;
      });
    }
  }

  // Hitung total profit yang sudah dicairkan (semua status, baik pending maupun paid)
  state.distributions.forEach(d => {
    if (finalStats[d.batch_id]) {
      finalStats[d.batch_id].withdrawnAmount = (finalStats[d.batch_id].withdrawnAmount || 0) + Number(d.investor_share_amount || 0);
    }
  });

  state.batchStats = finalStats;
}

// ============ RENDER ============
function tabBar() {
  const tabs = [
    ['dashboard', 'fa-gauge-high', 'Dashboard'],
    ['investors', 'fa-user-tie', 'Investor'],
    ['projects', 'fa-briefcase', 'Master Proyek'],
    ['batches', 'fa-layer-group', 'Batch Inv'],
    ['distribution', 'fa-hand-holding-dollar', 'Pencairan'],
    ['lotmgmt', 'fa-cart-shopping', 'Lot & Pembelian']
  ];
  return `<nav class="tabs">${tabs.map(([p, icon, label]) => `
    <button class="tab ${state.page === p ? 'active' : ''}" onclick="go('${p}')">
      <i class="fas ${icon}"></i><span>${label}</span>
    </button>`).join('')}</nav>`;
}
function header(title, sub) {
  return `<div class="header">
    <div class="row" style="align-items:flex-start">
      <div><h1>${esc(title)}</h1><div class="sub">${esc(sub || '')}</div></div>
      <div style="display:flex;gap:8px;">
        <button onclick="go('pengaturan')" style="background:#000;border:none;color:#fff;width:34px;height:34px;border-radius:8px;cursor:pointer"><i class="fas fa-cog"></i></button>
        <button onclick="logoutAdmin()" style="background:var(--danger);border:none;color:#000;width:34px;height:34px;border-radius:8px;cursor:pointer"><i class="fas fa-sign-out-alt"></i></button>
      </div>
    </div>
  </div>`;
}

window.go = function (page) {
  state.page = page;
  render();
  // Auto-refresh data saat buka tab Lot & Pembelian
  if (page === 'lotmgmt') {
    Promise.all([loadCatalog(), loadPurchases()]).then(() => render());
  }
};

function render() {
  let body = '';
  if (state.page === 'dashboard') body = renderDashboard();
  else if (state.page === 'investors') body = renderInvestors();
  else if (state.page === 'projects') body = renderProjects();
  else if (state.page === 'batches') body = renderBatches();
  else if (state.page === 'distribution') body = renderDistribution();
  else if (state.page === 'lotmgmt') body = renderLotManagement();
  else if (state.page === 'pengaturan') body = renderPengaturan();
  $('app').innerHTML = body + tabBar();
}

function renderDashboard() {
  const activeBatches = state.batches.filter(b => b.status === 'active');
  const totalInvested = state.batches.reduce((s, b) => s + Number(b.amount_invested || 0), 0);
  const statEntries = Object.entries(state.batchStats);
  const totalOmzet = statEntries.reduce((s, [, v]) => s + v.omzet, 0);
  const totalProfit = statEntries.reduce((s, [, v]) => s + v.netProfit, 0);

  return `
    ${header('Investor Tracker', 'Dashboard Owner')}
    <div class="content">
      <div class="grid2 mb">
        <div class="card pad">
          <div class="stat-label">Total Dana Masuk</div>
          <div class="stat-val">${rp(totalInvested)}</div>
        </div>
        <div class="card pad">
          <div class="stat-label">Batch Aktif</div>
          <div class="stat-val">${activeBatches.length}</div>
        </div>
      </div>
      <div class="card pad mb">
        <div class="row">
          <div>
            <div class="stat-label">Omzet Produk Investor (${state.statsRange} bln terakhir)</div>
            <div class="stat-val">${rp(totalOmzet)}</div>
            <div class="meta">Profit bersih: ${rp(totalProfit)}</div>
          </div>
          <button class="btn primary" onclick="refreshStats()"><i class="fas fa-rotate"></i> Hitung</button>
        </div>
        <div class="sep"></div>
        <div class="meta">Rentang: <select id="rangeSelect" class="input" style="display:inline-block;width:auto;padding:6px 10px;margin-left:6px" onchange="state.statsRange=Number(this.value)">
          ${[1,2,3,6,12].map(n => `<option value="${n}" ${state.statsRange===n?'selected':''}>${n} bulan</option>`).join('')}
        </select></div>
      </div>
      <div class="tiny mb">Per Batch / Proyek</div>
      ${(() => {
        if (!state.batches.length) return `<div class="empty">Belum ada batch investasi. Tambah di tab Batch.</div>`;
        
        // Group by batch_name
        const groups = {};
        state.batches.forEach(b => {
          const name = (b.batch_name || 'Tanpa Nama').trim();
          if (!groups[name]) groups[name] = [];
          groups[name].push(b);
        });

        return Object.entries(groups).map(([groupName, groupBatches]) => {
          // Calculate group totals
          let grpOmzet = 0, grpModal = 0, grpNetProfit = 0, grpInvestorShare = 0, grpWithdrawn = 0, grpNeedsReview = 0;
          let grpTotalInvested = 0;
          let isActive = false;
          let persen = 0;
          
          groupBatches.forEach(b => {
            if (b.status === 'active') isActive = true;
            grpTotalInvested += Number(b.amount_invested || 0);
            const s = state.batchStats[b.id];
            if (s) {
              grpOmzet += s.omzet;
              grpModal += s.modal;
              grpNetProfit += s.netProfit;
              grpInvestorShare += s.investorShare;
              grpWithdrawn += (s.withdrawnAmount || 0);
              grpNeedsReview += (s.needsReview || 0);
              if (s.persen > 0) persen = s.persen;
            }
          });
          
          const sisaBelumCair = grpInvestorShare - grpWithdrawn;
          const groupId = 'grp-' + groupName.replace(/[^a-zA-Z0-9]/g, '');

          return `
          <div class="card pad mb" style="border: 3px solid #000; border-radius: 8px;">
            <div class="row" style="cursor:pointer;" onclick="toggleGroup('${groupId}')">
              <div>
                <div class="title" style="font-size:1.2rem;font-weight:900;">${esc(groupName)}</div>
                <div class="meta">${groupBatches.length} Investor &bull; Total Modal ${rp(grpTotalInvested)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="chip ${isActive ? 'active' : 'closed'}">${isActive ? 'AKTIF' : 'CLOSED'}</span>
                <i id="icon-${groupId}" class="fas fa-chevron-down" style="color:var(--text-muted);transition:transform 0.3s;"></i>
              </div>
            </div>
            
            <div class="sep"></div>
            <div class="grid2" style="background:var(--bg); border:3px solid #000; border-radius:8px; padding:12px; margin-bottom:12px;">
              <div><div class="stat-label">Omzet Proyek</div><div style="font-weight:600">${rp(grpOmzet)}</div></div>
              <div><div class="stat-label">Modal Terjual</div><div style="font-weight:600">${rp(grpModal)}</div></div>
              <div><div class="stat-label">Profit Bersih</div><div style="font-weight:800">${rp(grpNetProfit)}</div></div>
              <div>
                <div class="stat-label">Bagian Investor (${persen}%)</div>
                <div style="font-weight:800;color:#000">${rp(grpInvestorShare)}</div>
              </div>
              ${grpWithdrawn ? `
              <div>
                <div class="stat-label">Telah Dicairkan</div>
                <div style="font-weight:600;color:var(--text-muted)">${rp(grpWithdrawn)}</div>
              </div>
              <div>
                <div class="stat-label">Sisa Belum Cair</div>
                <div style="font-weight:800;color:${sisaBelumCair > 0 ? 'var(--warning)' : 'var(--success)'}">${rp(sisaBelumCair)}</div>
              </div>
              ` : ''}
            </div>
            ${grpNeedsReview ? `<div class="meta" style="color:var(--danger);margin-bottom:12px"><i class="fas fa-triangle-exclamation"></i> ${grpNeedsReview} transaksi perlu dicek manual (harga_jual mungkin belum sesuai)</div>` : ''}
            
            <div id="${groupId}" style="display:none; margin-top:16px; border-top:1px dashed var(--border); padding-top:16px;">
              <h4 style="font-size:0.9rem; font-weight:800; color:var(--text-muted); margin-bottom:12px;">Rincian Tiap Investor:</h4>
              ${groupBatches.map(b => {
                const s = state.batchStats[b.id];
                return `
                <div style="background:#FFF; border:3px solid #000; border-radius:8px; padding:12px; margin-bottom:12px;">
                  <div class="row" style="margin-bottom:8px;">
                    <div>
                      <div style="font-weight:800;">${esc(b.investors?.name || '-')}</div>
                      <div class="meta">Modal ${rp(b.amount_invested)}</div>
                      ${s && s.ownershipRatio !== undefined ? `<div class="meta" style="color:#000;margin-top:2px;font-weight:700">Porsi Kepemilikan: ${s.ownershipRatio.toFixed(1)}%</div>` : ''}
                    </div>
                    <span class="chip ${b.status === 'active' ? 'active' : 'closed'}">${b.status === 'active' ? 'AKTIF' : 'CLOSED'}</span>
                  </div>
                  ${s ? `
                  <div class="grid2" style="background:var(--bg-body); border-radius:6px; padding:8px; margin-bottom:8px; border:2px solid #000;">
                    <div><div class="stat-label" style="font-size:0.7rem">Omzet Proyek (Porsi)</div><div style="font-weight:600;font-size:0.85rem">${rp(s.omzet)}</div></div>
                    <div><div class="stat-label" style="font-size:0.7rem">Profit Bersih (Porsi)</div><div style="font-weight:800;font-size:0.85rem">${rp(s.netProfit)}</div></div>
                    <div>
                      <div class="stat-label" style="font-size:0.7rem">Hak Profit Investor</div>
                      <div style="font-weight:800;font-size:0.85rem;color:#000">${rp(s.investorShare)}</div>
                    </div>
                    <div>
                      <div class="stat-label" style="font-size:0.7rem">Bulan Ini (cair bln depan)</div>
                      <div style="font-weight:800;font-size:0.85rem;color:#000">${rp(s.currentShare || 0)}</div>
                    </div>
                    <div>
                      <div class="stat-label" style="font-size:0.7rem">Sisa Belum Cair (s/d bln lalu)</div>
                      <div style="font-weight:800;font-size:0.85rem;color:${(s.allShare ?? s.investorShare) - (s.withdrawnAmount || 0) > 0 ? 'var(--warning)' : 'var(--success)'}">${rp((s.allShare ?? s.investorShare) - (s.withdrawnAmount || 0))}</div>
                    </div>
                  </div>
                  ${((s.allShare ?? s.investorShare) - (s.withdrawnAmount || 0)) > 0 ? `<button class="btn success full" style="padding:6px;font-size:0.85rem;" onclick="openCairkanModal('${b.id}')"><i class="fas fa-hand-holding-dollar"></i> Cairkan</button>` : `<div class="meta" style="text-align:center;color:var(--success);font-weight:700;"><i class="fas fa-check"></i> Sudah Lunas</div>`}
                  ` : `<div class="meta">Klik "Hitung" untuk lihat omzet & profit.</div>`}
                </div>`;
              }).join('')}
            </div>
          </div>`;
        }).join('');
      })()}
    </div>
    <div class="modal" id="cairkanModal"></div>
  `;
}

window.toggleGroup = function(groupId) {
  const el = document.getElementById(groupId);
  const icon = document.getElementById('icon-' + groupId);
  if (el) {
    if (el.style.display === 'none') {
      el.style.display = 'block';
      if (icon) icon.style.transform = 'rotate(180deg)';
    } else {
      el.style.display = 'none';
      if (icon) icon.style.transform = 'rotate(0deg)';
    }
  }
};

window.refreshStats = async function () {
  setBusy(true);
  try {
    await Promise.all([loadInvestorProducts(), loadProjects(), loadBatches()]);
    await computeAllBatchStats(state.statsRange);
    render();
    toast('Statistik diperbarui');
  } catch (err) {
    console.error(err);
    toast('Gagal menghitung statistik', true);
  } finally {
    setBusy(false);
  }
};

function renderInvestors() {
  const pending = state.investors.filter(i => i.pin === 'PENDING');
  const active = state.investors.filter(i => i.pin !== 'PENDING');

  let inboxHtml = '';
  if (pending.length > 0) {
    inboxHtml = `
      <div style="background:#FDE047; border:3px solid #000; padding:12px; border-radius:8px; margin-bottom:16px;">
        <div style="font-weight:800; color:#000; margin-bottom:8px;"><i class="fas fa-bell"></i> ${pending.length} Inbox Pendaftaran</div>
        ${pending.map(i => `
          <div style="background:#FFF; padding:10px; border-radius:6px; border:1px solid #000; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
            <div>
              <div style="font-weight:700;">${esc(i.name)}</div>
              <div style="font-size:0.8rem; color:var(--text-muted);">${esc(i.phone)}</div>
            </div>
            <div style="display:flex;gap:4px">
              <button class="btn sm success" onclick="openInvestorFormModal('${i.id}')">Setujui</button>
              <button class="btn sm err" onclick="deleteInvestor('${i.id}','${(i.name||'').replace(/'/g,"\\'")}')"><i class="fas fa-times"></i></button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  return `
    ${header('Investor', 'Kelola data investor')}
    <div class="content">
      ${inboxHtml}
      <button class="btn primary full mb" onclick="openInvestorFormModal()"><i class="fas fa-plus"></i> Tambah Investor</button>
      ${active.length ? active.map(i => `
        <div class="card pad mb">
          <div class="row">
            <div>
              <div class="title">${esc(i.name)}</div>
              <div class="meta">${esc(i.phone || '-')}</div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn" onclick="openInvestorFormModal('${i.id}')"><i class="fas fa-pen"></i></button>
              <button class="btn red" onclick="deleteInvestor('${i.id}','${(i.name||'').replace(/'/g,"\\'")}')"><i class="fas fa-trash"></i></button>
            </div>
          </div>
        </div>
      `).join('') : `<div class="empty">Belum ada investor aktif.</div>`}
    </div>
    <div class="modal" id="investorFormModal"></div>
  `;
}

function renderProjects() {
  return `
    ${header('Master Proyek', 'Kelola daftar proyek')}
    <div class="content">
      <button class="btn primary full mb" onclick="openProjectFormModal()"><i class="fas fa-plus"></i> Tambah Proyek</button>
      ${state.projects.length ? state.projects.map(p => `
        <div class="card pad mb">
          <div class="row">
            <div>
              <div class="title">${esc(p.name)}</div>
              ${p.target_amount ? `<div class="meta" style="color:#000; font-weight:700">Target Maksimal: ${rp(p.target_amount)}</div>` : '<div class="meta" style="color:#000; font-weight:700">Tanpa batas maksimal</div>'}
            </div>
            <span class="chip ${p.status === 'active' ? 'active' : 'closed'}">${p.status === 'active' ? 'AKTIF' : 'CLOSED'}</span>
          </div>
          <div style="display:flex;gap:6px;margin-top:10px">
            <button class="btn" style="flex:1" onclick="openProjectFormModal('${p.id}')"><i class="fas fa-pen"></i> Edit</button>
            <button class="btn red" style="flex:1" onclick="deleteProject('${p.id}','${(p.name||'').replace(/'/g,"\\'")}')"><i class="fas fa-trash"></i> Hapus</button>
          </div>
        </div>
      `).join('') : `<div class="empty">Belum ada proyek.</div>`}
    </div>
    <div class="modal" id="projectFormModal"></div>
  `;
}

function renderBatches() {
  const groups = {};
  state.batches.forEach(b => {
    const key = b.batch_name || 'Tanpa Nama';
    if (!groups[key]) groups[key] = [];
    groups[key].push(b);
  });

  const groupHtml = Object.keys(groups).length > 0 ? Object.entries(groups).map(([gName, batches]) => {
    const totalModal = batches.reduce((sum, b) => sum + (Number(b.amount_invested) || 0), 0);
    const activeCount = batches.filter(b => b.status === 'active').length;
    const groupId = 'grp_' + gName.replace(/[^a-zA-Z0-9]/g, '_');
    
    return `
      <div class="card mb" style="border: 2px solid #000; border-radius: 8px; overflow: hidden; padding: 0;">
        <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; cursor:pointer; background:#fff;" onclick="toggleBatchGroup('${groupId}')">
          <div>
            <div style="font-weight:900; font-size:1.1rem;">${esc(gName)}</div>
            <div class="meta" style="color:#000; font-weight:700; font-size:0.8rem;">${batches.length} Investor | Total Modal: ${rp(totalModal)}</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="chip ${activeCount > 0 ? 'active' : 'closed'}">${activeCount > 0 ? 'AKTIF' : 'CLOSED'}</span>
            <i class="fas fa-chevron-down" id="icon_${groupId}" style="transition:transform 0.2s;"></i>
          </div>
        </div>
        
        <div id="${groupId}" style="display:none; padding:12px; background:#fafafa; border-top:2px solid #000;">
          ${batches.map(b => `
            <div style="background:#fff; border:2px solid #000; border-radius:6px; padding:10px; margin-bottom:10px;">
              <div class="row" style="margin-bottom:8px;">
                <div>
                  <div style="font-weight:800;">${esc(b.investors?.name || '-')}</div>
                  <div class="meta" style="margin-top:4px; margin-bottom:4px;"><span style="background:#FDE047; color:#000; padding:2px 8px; border-radius:4px; font-weight:800; font-size:0.8rem; border:2px solid #000; display:inline-block;">Modal: ${rp(b.amount_invested)}</span></div>
                  ${b.target_amount ? `<div class="meta" style="color:#000; font-weight:700;">Target: ${rp(b.target_amount)}</div>` : ''}
                </div>
                <span class="chip ${b.status === 'active' ? 'active' : 'closed'}" style="font-size:10px;">${b.status === 'active' ? 'AKTIF' : 'CLOSED'}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn green" style="flex:1; padding:8px 0; font-size:12px;" onclick="openManualProfitModal('${b.id}', '${(b.investors?.name||'').replace(/'/g,"\\'").trim()}', '${(b.batch_name||'').replace(/'/g,"\\'").trim()}')"><i class="fas fa-plus"></i> Profit</button>
                <button class="btn" style="flex:1; padding:8px 0; font-size:12px;" onclick="openBatchFormModal('${b.id}')"><i class="fas fa-pen"></i> Edit</button>
                <button class="btn red" style="flex:1; padding:8px 0; font-size:12px;" onclick="deleteBatch('${b.id}','${(b.batch_name||'').replace(/'/g,"\\'")}')"><i class="fas fa-trash"></i> Hapus</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('') : `<div class="empty">Belum ada batch.</div>`;

  return `
    ${header('Batch Investasi', 'Kelola batch dana investor')}
    <div class="content">
      <button class="btn primary full mb" onclick="openBatchFormModal()"><i class="fas fa-plus"></i> Tambah Batch</button>
      ${groupHtml}
    </div>
    <div class="modal" id="batchFormModal" style="align-items:center;"></div>
  `;
}

window.toggleBatchGroup = function(id) {
  const el = document.getElementById(id);
  const icon = document.getElementById('icon_' + id);
  if (!el) return;
  const isHidden = el.style.display === 'none';
  el.style.display = isHidden ? 'block' : 'none';
  if (icon) icon.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
};

function renderDistribution() {
  return `
    ${header('Pencairan', 'Riwayat bagi hasil')}
    <div class="content">
      ${state.distributions.length ? state.distributions.map(d => `
        <div class="card pad mb">
          <div class="row">
            <div>
              <div class="title">${esc(d.investment_batches?.batch_name || '-')}</div>
              <div class="meta">${esc(d.investment_batches?.investors?.name || '-')} &bull; Periode ${esc(d.period)}</div>
            </div>
            <span class="chip ${d.paid_to_investor ? 'active' : 'closed'}">${d.paid_to_investor ? 'SUDAH CAIR' : 'PENDING'}</span>
          </div>
          <div class="sep"></div>
          <div class="grid2">
            <div><div class="stat-label">Profit Bersih</div><div style="font-weight:800">${rp(d.net_profit)}</div></div>
            <div><div class="stat-label">Bagian Investor</div><div style="font-weight:800;color:#000">${rp(d.investor_share_amount)}</div></div>
          </div>
          <div style="display:flex; gap:8px; margin-top:10px">
            ${!d.paid_to_investor ? `<button class="btn success" style="flex:1" onclick="markPaid('${d.id}')"><i class="fas fa-check"></i> Sudah Dicairkan</button>` : ''}
            <button class="btn danger" style="flex:${d.paid_to_investor ? '1' : '0 0 auto'}; padding:0 1rem; border-color:rgba(255,100,100,0.3)" onclick="deleteDistribution('${d.id}')" title="Batalkan/Hapus Pencairan"><i class="fas fa-trash"></i>${d.paid_to_investor ? ' Hapus Riwayat' : ' Batal'}</button>
          </div>
        </div>
      `).join('') : `<div class="empty">Belum ada histori pencairan.</div>`}
    </div>
  `;
}

function renderPengaturan() {
  const adminData = getAdminData();
  const isFallback = adminData.is_fallback;

  return `
    ${header('Pengaturan', 'Ubah kredensial admin')}
    <div class="content">
      ${isFallback ? `
        <div class="card pad mb" style="border-left: 4px solid var(--warning)">
          <div style="color:var(--warning); font-weight:bold; margin-bottom:8px"><i class="fas fa-exclamation-triangle"></i> Perhatian</div>
          <p style="font-size:0.875rem">Tabel <strong>admin_investor</strong> belum dibuat di Supabase. Anda login menggunakan kredensial bawaan. Silakan jalankan kode SQL untuk membuat tabel terlebih dahulu agar bisa mengubah Username/PIN.</p>
        </div>
      ` : ''}

      <div class="card pad mb">
        <h3 class="mb">Ubah Username & PIN</h3>
        <div class="form-group">
          <label>Username Baru</label>
          <input type="text" id="newAdminUser" class="input" placeholder="Masukkan username baru" value="${esc(adminData.username || '')}" ${isFallback ? 'disabled' : ''}>
        </div>
        <div class="form-group">
          <label>PIN Baru (Angka)</label>
          <input type="password" pattern="[0-9]*" inputmode="numeric" id="newAdminPin" class="input" placeholder="Masukkan PIN baru" value="" ${isFallback ? 'disabled' : ''}>
        </div>
        <button class="btn success full mt" onclick="updateAdminCredentials('${esc(adminData.id || '')}')" ${isFallback ? 'disabled' : ''}><i class="fas fa-save"></i> Simpan Perubahan</button>
      </div>
    </div>
  `;
}

window.updateAdminCredentials = async function(id) {
  if (!id || id === 'fallback') return;
  const username = ($('newAdminUser')?.value || '').trim();
  const pin = ($('newAdminPin')?.value || '').trim();

  if (!username || !pin) return toast('Username dan PIN tidak boleh kosong', true);

  const confirmPin = prompt('Masukkan PIN lama untuk verifikasi:');
  if (confirmPin === null) return;

  setBusy(true);
  try {
    const { res, data } = await callAdminEdge('/auth-admin-investor-update', {
      current_pin: String(confirmPin).trim(),
      username,
      pin,
    });
    if (!res.ok || !data.ok) {
      return toast(data.error || 'Gagal mengubah kredensial', true);
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: data.sessionToken, admin: data.admin }));
    const pinInput = $('newAdminPin');
    if (pinInput) pinInput.value = '';
    toast('Kredensial berhasil diubah!');
  } catch(err) {
    console.error(err);
    toast('Gagal mengubah kredensial', true);
  } finally {
    setBusy(false);
  }
};

// ============ MODALS: INVESTOR ============
window.openInvestorFormModal = function (id) {
  const inv = id ? state.investors.find(x => String(x.id) === String(id)) : null;
  const modal = $('investorFormModal');
  modal.innerHTML = `
    <div class="sheet">
      <div class="sheetHead">
        <div><div class="title">${inv ? 'Edit' : 'Tambah'} Investor</div></div>
        <button class="btn" onclick="closeModal('investorFormModal')"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="tiny">Nama</div>
      <input id="invName" class="input" style="margin-top:6px;margin-bottom:10px" value="${esc(inv?.name || '')}" placeholder="Nama investor">
      <div class="tiny">No. HP</div>
      <input id="invPhone" class="input" style="margin-top:6px;margin-bottom:10px" value="${esc(inv?.phone || '')}" placeholder="08xxxxxxxxxx">
      <div class="tiny">PIN Login Investor (4-6 digit)</div>
      <input id="invPin" class="input" style="margin-top:6px;margin-bottom:14px" type="text" inputmode="numeric" value="${esc(inv?.pin === 'PENDING' ? '' : (inv?.pin || ''))}" placeholder="misal 2468">
      <button class="btn primary full" onclick="saveInvestor(${inv ? `'${inv.id}'` : 'null'})"><i class="fas fa-check"></i> Simpan</button>
    </div>`;
  modal.className = 'modal show';
};
window.saveInvestor = async function (id) {
  const name = $('invName').value.trim();
  const phone = $('invPhone').value.trim();
  const pin = $('invPin').value.trim();
  if (!name) return toast('Nama wajib diisi', true);
  if (!pin) return toast('PIN wajib diisi', true);
  setBusy(true);
  try {
    if (id) {
      const { error } = await sb.from('investors').update({ name, phone, pin }).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await sb.from('investors').insert([{ name, phone, pin }]);
      if (error) throw error;
    }
    closeModal('investorFormModal');
    await loadInvestors();
    render();
    toast('Investor disimpan');
  } catch (err) {
    console.error(err);
    toast('Gagal menyimpan investor', true);
  } finally {
    setBusy(false);
  }
};
window.deleteInvestor = async function (id, name) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      const { error } = await sb.from('investors').delete().eq('id', id);
      if (error) throw error;
      await Promise.all([loadInvestors(), loadBatches()]);
      render();
      toast('Investor dihapus');
    } catch (err) {
      console.error(err);
      toast('Gagal menghapus investor', true);
    } finally {
      setBusy(false);
    }
  });
};

// ============ MODALS: PROJECT ============
window.openProjectFormModal = function (id) {
  const p = id ? state.projects.find(x => String(x.id) === String(id)) : null;
  const modal = $('projectFormModal');
  modal.innerHTML = `
    <div class="sheet">
      <div class="sheetHead">
        <div><div class="title">${p ? 'Edit' : 'Tambah'} Proyek</div></div>
        <button class="btn" onclick="closeModal('projectFormModal')"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="tiny">Nama Proyek (Batch)</div>
      <input id="projectName" class="input" style="margin-top:6px;margin-bottom:10px" value="${esc(p?.name || '')}" placeholder="misal Modal Hijab Segiempat">
      
      <div class="tiny">Target Maksimal Dana Proyek (Rp)</div>
      <input id="projectTargetAmount" class="input" style="margin-top:6px;margin-bottom:10px" type="text" inputmode="numeric" onkeyup="formatRupiahInput(this)" value="${p?.target_amount ? parseInt(p.target_amount, 10).toLocaleString('id-ID') : ''}" placeholder="Kosongkan jika tidak ada batas">
      
      <div class="tiny">Status</div>
      <select id="projectStatus" class="input" style="margin-top:6px;margin-bottom:14px">
        <option value="active" ${p?.status !== 'closed' ? 'selected' : ''}>Aktif</option>
        <option value="closed" ${p?.status === 'closed' ? 'selected' : ''}>Closed</option>
      </select>
      <button class="btn primary full" onclick="saveProject(${p ? `'${p.id}'` : 'null'})"><i class="fas fa-check"></i> Simpan</button>
    </div>`;
  modal.className = 'modal show';
};

window.saveProject = async function (id) {
  const name = $('projectName').value.trim();
  const target_amount = parseRupiahInput($('projectTargetAmount').value) || null;
  const status = $('projectStatus').value;
  if (!name) return toast('Nama proyek wajib diisi', true);
  
  setBusy(true);
  try {
    if (id) {
      const { error } = await sb.from('projects').update({ name, target_amount, status }).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await sb.from('projects').insert([{ name, target_amount, status }]);
      if (error) throw error;
      
      // Auto-create in investment_batch_catalog
      const pricePerLot = 200000; // Default 200rb
      const maxLots = target_amount ? Math.floor(target_amount / pricePerLot) : 0;
      await sb.from('investment_batch_catalog').insert([{
        batch_name: name,
        description: name,
        total_target: target_amount || 0,
        price_per_lot: pricePerLot,
        max_lots: maxLots,
        status: status === 'active' ? 'open' : 'closed',
        active_month: 'TBA'
      }]);
    }
    closeModal('projectFormModal');
    await loadProjects();
    await loadCatalog(); // Refresh catalog state too
    render();
    toast('Proyek disimpan');
  } catch (err) {
    console.error(err);
    toast('Error: ' + (err.message || 'Gagal menyimpan'), true);
  } finally {
    setBusy(false);
  }
};

window.deleteProject = async function (id, name) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      const { error } = await sb.from('projects').delete().eq('id', id);
      if (error) throw error;
      await loadProjects();
      render();
      toast('Proyek dihapus');
    } catch (err) {
      console.error(err);
      toast('Gagal menghapus proyek', true);
    } finally {
      setBusy(false);
    }
  });
};

// ============ MODALS: BATCH ============
window.openBatchFormModal = function (id) {
  const b = id ? state.batches.find(x => String(x.id) === String(id)) : null;
  const modal = $('batchFormModal');
  modal.innerHTML = `
    <div class="sheet">
      <div class="sheetHead">
        <div><div class="title">${b ? 'Edit' : 'Tambah'} Batch Investasi</div></div>
        <button class="btn" onclick="closeModal('batchFormModal')"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="tiny">Investor</div>
      <select id="batchInvestor" class="input" style="margin-top:6px;margin-bottom:10px">
        ${state.investors.map(i => `<option value="${i.id}" ${b?.investor_id === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('') || '<option value="">Belum ada investor</option>'}
      </select>
      <div class="tiny">Proyek / Master Batch</div>
      <select id="batchName" class="input" style="margin-top:6px;margin-bottom:10px">
        ${state.projects.map(p => `<option value="${esc(p.name)}" ${b?.batch_name === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('') || '<option value="">Belum ada master proyek</option>'}
      </select>
      <div class="tiny">Jumlah Lot (Kosongi jika tidak ingin memotong sisa lot katalog)</div>
      <input id="batchLots" class="input" style="margin-top:6px;margin-bottom:10px" type="number" min="0" value="0" onchange="autoCalculateAmount()">
      
      <div class="tiny">Dana Diinvestasikan Oleh Investor Ini (Rp)</div>
      <input id="batchAmount" class="input" style="margin-top:6px;margin-bottom:10px" type="text" inputmode="numeric" onkeyup="formatRupiahInput(this)" value="${b?.amount_invested ? parseInt(b.amount_invested, 10).toLocaleString('id-ID') : ''}" placeholder="10.000.000">
      <div class="tiny">Tanggal Aktif (Kosong = Otomatis Bulan Depan)</div>
      <input id="batchStartDate" class="input" style="margin-top:6px;margin-bottom:10px" type="date" value="${b?.start_date || ''}">
      <div class="tiny">Status</div>
      <select id="batchStatus" class="input" style="margin-top:6px;margin-bottom:14px">
        <option value="active" ${b?.status !== 'closed' ? 'selected' : ''}>Aktif</option>
        <option value="closed" ${b?.status === 'closed' ? 'selected' : ''}>Closed</option>
      </select>
      <button class="btn primary full" onclick="saveBatch(${b ? `'${b.id}'` : 'null'})"><i class="fas fa-check"></i> Simpan</button>
    </div>`;
  modal.className = 'modal show';
};

window.autoCalculateAmount = function() {
  const lots = Number($('batchLots').value) || 0;
  const batchName = $('batchName').value;
  if (!lots || !batchName) return;
  const catalog = state.catalog.find(c => c.batch_name.trim().toLowerCase() === batchName.trim().toLowerCase());
  if (catalog && catalog.price_per_lot) {
    const total = lots * Number(catalog.price_per_lot);
    $('batchAmount').value = total.toLocaleString('id-ID');
  }
};

window.saveBatch = async function (id) {
  const investor_id = $('batchInvestor').value;
  const batch_name = $('batchName').value;
  const amount_invested = parseRupiahInput($('batchAmount').value) || 0;
  const status = $('batchStatus').value;
  let start_date = $('batchStartDate').value;
  const inputLots = Number($('batchLots').value) || 0;
  
  if (!investor_id) return toast('Pilih investor dulu (tambah investor kalau belum ada)', true);
  if (!batch_name) return toast('Pilih master proyek dulu', true);

  // Get target_amount from master projects
  const proj = state.projects.find(p => p.name === batch_name);
  const target_amount = proj ? Number(proj.target_amount || 0) : 0;

  if (target_amount && target_amount > 0 && status === 'active') {
    const pName = batch_name.toLowerCase();
    const otherBatches = state.batches.filter(b => b.batch_name.trim().toLowerCase() === pName && b.status === 'active' && String(b.id) !== String(id));
    const totalExisting = otherBatches.reduce((acc, b) => acc + Number(b.amount_invested || 0), 0);
    const newTotal = totalExisting + amount_invested;
    if (newTotal > target_amount) {
      return toast(`Dana kepenuhan! Sisa slot maksimal proyek ini: Rp ${target_amount - totalExisting}`, true);
    }
  }

  if (!start_date) {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    start_date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
  }

  setBusy(true);
  try {
    if (id) {
      const { error } = await sb.from('investment_batches').update({ investor_id, batch_name, amount_invested, target_amount, status, start_date }).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await sb.from('investment_batches').insert([{ investor_id, batch_name, amount_invested, target_amount, status, start_date }]);
      if (error) throw error;
      
      // Update catalog lots_sold if lots > 0
      if (inputLots > 0) {
        const catalog = state.catalog.find(c => c.batch_name.trim().toLowerCase() === batch_name.trim().toLowerCase());
        if (catalog) {
          const newLotsSold = (Number(catalog.lots_sold) || 0) + inputLots;
          await sb.from('investment_batch_catalog').update({ lots_sold: newLotsSold }).eq('id', catalog.id);
        }
      }
    }
    closeModal('batchFormModal');
    await loadBatches();
    render();
    toast('Batch disimpan');
  } catch (err) {
    console.error(err);
    toast('Gagal menyimpan batch', true);
  } finally {
    setBusy(false);
  }
};
window.deleteBatch = async function (id, name) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      // Kembalikan lot terjual ke katalog supaya slotnya tidak hilang.
      // Lot dihitung dari pembelian yang terhubung ke batch ini; batch
      // manual tanpa pembelian dihitung dari nominal / harga per lot.
      const batchObj = state.batches.find(b => String(b.id) === String(id));
      const { data: linked } = await sb.from('investment_purchases')
        .select('lots, catalog_id').eq('batch_id', id);
      const { error } = await sb.from('investment_batches').delete().eq('id', id);
      if (error) throw error;
      const perCatalog = {};
      for (const p of linked || []) {
        if (p.catalog_id) perCatalog[p.catalog_id] = (perCatalog[p.catalog_id] || 0) + (Number(p.lots) || 0);
      }
      if (Object.keys(perCatalog).length === 0 && batchObj) {
        const cat = (state.catalog || []).find(c =>
          c.batch_name.trim().toLowerCase() === String(batchObj.batch_name || '').trim().toLowerCase());
        const price = Number(cat?.price_per_lot) || 0;
        const estLots = price > 0 ? Math.round((Number(batchObj.amount_invested) || 0) / price) : 0;
        if (cat && estLots > 0 && estLots * price === Number(batchObj.amount_invested)) {
          perCatalog[cat.id] = estLots;
        }
      }
      for (const [catalogId, lotsBack] of Object.entries(perCatalog)) {
        const { data: cat } = await sb.from('investment_batch_catalog')
          .select('lots_sold, max_lots').eq('id', catalogId).single();
        if (!cat) continue;
        const newSold = Math.max(0, (Number(cat.lots_sold) || 0) - lotsBack);
        await sb.from('investment_batch_catalog').update({
          lots_sold: newSold,
          status: newSold >= (Number(cat.max_lots) || 0) ? 'full' : 'open',
        }).eq('id', catalogId);
      }
      await loadCatalog();
      await loadBatches();
      render();
      toast('Batch dihapus');
    } catch (err) {
      console.error(err);
      toast('Gagal menghapus batch', true);
    } finally {
      setBusy(false);
    }
  });
};

window.openManualProfitModal = function (batchId, investorName, batchName) {
  const modal = $('batchFormModal');
  modal.innerHTML = `
    <div class="modal-content" style="background:#fff; border:3px solid #000; border-radius:8px; padding:20px; width:100%; max-width:400px;">
      <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
        <h2 style="margin:0; font-size:1.2rem;">Tambah Profit Manual</h2>
        <button class="close-btn" style="background:none; border:none; font-size:1.5rem; cursor:pointer;" onclick="closeModal('batchFormModal')"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body" style="font-size:0.95rem;">
        <p>Investor: <b>${esc(investorName)}</b></p>
        <p>Proyek: <b>${esc(batchName)}</b></p>
        <br/>
        <div class="form-group">
          <label>Aksi</label>
          <select id="manualProfitAction" class="input" style="margin-top:6px;margin-bottom:10px">
            <option value="add">Tambah Profit (+)</option>
            <option value="subtract">Kurangi Profit (-)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Nominal (Rp)</label>
          <input type="text" id="manualProfitAmount" class="input rupiah-input" placeholder="Contoh: 50.000" onkeyup="formatRupiahInput(this)">
        </div>
        <button class="btn primary full" onclick="saveManualProfit('${batchId}')"><i class="fas fa-check"></i> Simpan Manual Profit</button>
      </div>
    </div>`;
  modal.className = 'modal show';
};

window.saveManualProfit = async function (batchId) {
  const rawAmount = parseRupiahInput($('manualProfitAmount').value) || 0;
  if (rawAmount <= 0) return toast('Masukkan nominal yang valid', true);
  const action = $('manualProfitAction').value;
  const amount = action === 'subtract' ? -rawAmount : rawAmount;

  setBusy(true);
  try {
    const payload = {
      id: 'man_prof_' + Date.now() + '_' + Math.floor(Math.random()*1000),
      data: {
         amount: amount,
         note: `[MANUAL_PROFIT] BATCH_ID=${batchId} AMOUNT=${amount}`,
         monthKey: new Date().toISOString().substring(0, 7),
         dateKey: new Date().toISOString(),
         deleted: false
      }
    };
    const { error } = await sb.from('transactions').insert([payload]);
    if (error) throw error;
    
    closeModal('batchFormModal');
    toast('Profit manual ditambahkan!');
    await computeAllBatchStats(state.statsRange);
    render();
  } catch (err) {
    console.error(err);
    toast('Gagal menambah profit manual', true);
  } finally {
    setBusy(false);
  }
};

// ============ MODAL: CAIRKAN BAGI HASIL ============
window.openCairkanModal = function (batchId) {
  const s = state.batchStats[batchId];
  const b = state.batches.find(x => String(x.id) === String(batchId));
  if (!s || !b) return;
  const unwithdrawn = Math.round((s.allShare ?? s.investorShare) - (s.withdrawnAmount || 0));
  if (unwithdrawn <= 0) return toast('Tidak ada sisa profit yang bisa dicairkan', true);

  const modal = $('cairkanModal');
  modal.innerHTML = `
    <div class="sheet">
      <div class="sheetHead">
        <div><div class="title">Cairkan Bagi Hasil</div><div class="meta">${esc(b.batch_name)}</div></div>
        <button class="btn" onclick="closeModal('cairkanModal')"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="card pad mb" style="background:var(--primary-soft)">
        <div class="grid2">
          <div><div class="stat-label">Hak s/d Bulan Lalu</div><div style="font-weight:800">${rp(s.allShare ?? s.investorShare)}</div></div>
          <div><div class="stat-label">Sisa Belum Cair</div><div style="font-weight:800;color:var(--warning)">${rp(unwithdrawn)}</div></div>
          <div><div class="stat-label">Bulan Ini (cair bln depan)</div><div style="font-weight:800">${rp(s.currentShare || 0)}</div></div>
          <div><div class="stat-label">Sudah Dicairkan</div><div style="font-weight:800">${rp(s.withdrawnAmount || 0)}</div></div>
        </div>
      </div>
      <div class="tiny">Nominal Pencairan</div>
      <input id="distAmount" type="number" class="input" style="margin-top:6px;margin-bottom:10px; font-weight:bold" value="${unwithdrawn}" max="${unwithdrawn}">
      <div class="tiny">Periode</div>
      <input id="distPeriod" class="input" style="margin-top:6px;margin-bottom:10px" value="${monthKey()}" placeholder="2026-08">
      <div class="tiny">Catatan (opsional)</div>
      <input id="distNote" class="input" style="margin-top:6px;margin-bottom:14px" placeholder="misal transfer via BCA">
      <button class="btn success full" onclick="confirmCairkan('${batchId}')"><i class="fas fa-check"></i> Simpan Pencairan</button>
    </div>`;
  modal.className = 'modal show';
};
window.confirmCairkan = async function (batchId) {
  const s = state.batchStats[batchId];
  const period = $('distPeriod').value.trim() || monthKey();
  const note = $('distNote').value.trim();
  const amount = Number($('distAmount').value);
  const unwithdrawn = Math.round((s.allShare ?? s.investorShare) - (s.withdrawnAmount || 0));
  
  if (!amount || amount <= 0 || amount > unwithdrawn) {
    return toast('Nominal pencairan tidak valid', true);
  }

  const pin = prompt('Masukkan PIN admin untuk konfirmasi:');
  if (pin === null) return;
  setBusy(true);
  try {
    const verify = await verifyAdminInvestorPin(pin);
    if (!verify.ok) {
      if (!verify.sessionExpired) toast(verify.error || 'PIN salah', true);
      return;
    }

    const payload = {
      batch_id: batchId,
      period,
      gross_revenue: s.omzet,
      total_modal: s.modal,
      net_profit: s.netProfit,
      owner_share_amount: s.ownerShare,
      investor_share_amount: amount,
      paid_to_investor: false,
      note,
    };
    const { error } = await sb.from('profit_distributions').insert([payload]);
    if (error) throw error;
    closeModal('cairkanModal');
    await loadDistributions();
    const batchObj = state.batches.find(x => String(x.id) === String(batchId));
    notifyInvestorDirect(
      batchObj?.investor_id,
      'investor_distribution',
      'Pencairan Profit Diproses 📊',
      `Pencairan ${rp(amount)} untuk batch ${batchObj?.batch_name || ''} (${period}) telah dicatat admin.`
    );
    toast('Pencairan dicatat. Cek tab Pencairan untuk tandai sudah dibayar.');
    go('distribution');
  } catch (err) {
    console.error(err);
    toast('Gagal mencatat pencairan', true);
  } finally {
    setBusy(false);
  }
};
window.markPaid = async function (id) {
  if (!confirm('Tandai pencairan ini sudah dibayar ke investor?')) return;
  setBusy(true);
  try {
    const distObj = state.distributions.find(d => String(d.id) === String(id));
    const { error } = await sb.from('profit_distributions').update({ paid_to_investor: true, paid_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
    await loadDistributions();
    render();
    notifyInvestorDirect(
      distObj?.investment_batches?.investor_id,
      'investor_distribution_paid',
      'Profit Sudah Ditransfer 💸',
      `Pencairan ${rp(distObj?.investor_share_amount || 0)} untuk batch ${distObj?.investment_batches?.batch_name || ''} telah ditandai dibayar.`
    );
    toast('Ditandai sudah dicairkan');
  } catch (err) {
    console.error(err);
    toast('Gagal update status', true);
  } finally {
    setBusy(false);
  }
};
window.deleteDistribution = async function (id) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      const { error } = await sb.from('profit_distributions').delete().eq('id', id);
      if (error) throw error;
      await loadDistributions();
      await computeAllBatchStats(state.statsRange);
      render();
      toast('Pencairan berhasil dihapus');
    } catch (err) {
      console.error(err);
      toast('Gagal menghapus pencairan', true);
    } finally {
      setBusy(false);
    }
  });
};

window.closeModal = function (id) {
  const modal = $(id);
  if (modal) modal.className = 'modal';
};

// ============ BOOT ============
async function boot() {
  $('app').innerHTML = '';
  setBusy(true);
  try {
    await Promise.all([loadInvestors(), loadProjects(), loadBatches(), loadInvestorProducts(), loadDistributions(), loadCatalog(), loadPurchases()]);
    
    // ONE-TIME FIX: Set start_date for batches created recently (August 2026 onwards) that are missing it
    let needsRefetch = false;
    for (const b of state.batches) {
      if (!b.start_date && new Date(b.created_at).getTime() >= new Date('2026-08-01').getTime()) {
        const d = new Date(b.created_at);
        d.setMonth(d.getMonth() + 1);
        const start_date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
        await sb.from('investment_batches').update({ start_date }).eq('id', b.id);
        needsRefetch = true;
      }
    }
    if (needsRefetch) await loadBatches();

    await computeAllBatchStats(state.statsRange);
  } catch (err) {
    console.error(err);
    toast('Gagal memuat data awal', true);
  } finally {
    setBusy(false);
  }
  render();
}

if (getStoredAdminSession()) {
  boot();
} else {
  renderPinScreen();
}

// ============================================================
// LOT MANAGEMENT - CATALOG & PURCHASE APPROVAL
// ============================================================

async function loadCatalog() {
  const { data, error } = await sb.from('investment_batch_catalog')
    .select('*').order('created_at', { ascending: false });
  if (!error) state.catalog = data || [];
}

async function loadPurchases() {
  try {
    const yesterday = new Date();
    yesterday.setHours(0,0,0,0);
    // Ambil dulu yang akan dihapus supaya slot lots_pending-nya bisa dilepas,
    // kalau tidak slotnya nyangkut dan batch kelihatan lebih penuh.
    const { data: stale } = await sb.from('investment_purchases')
      .select('id, catalog_id, lots, approval_status')
      .in('payment_status', ['pending', 'failed'])
      .not('midtrans_order_id', 'like', 'CASH-%')
      .lt('created_at', yesterday.toISOString());
    if (stale && stale.length > 0) {
      await sb.from('investment_purchases').delete().in('id', stale.map(p => p.id));
      await releasePendingLotsBulk(stale);
    }
  } catch(e) {
    console.warn('Auto cleanup failed', e);
  }

  const { data, error } = await sb
    .from('investment_purchases')
    .select('*, investors(name, phone), investment_batch_catalog(batch_name, price_per_lot, active_month)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (!error) {
    state.purchases = data || [];
  }
}

function renderLotManagement() {
  const catalog = state.catalog || [];
  const purchases = state.purchases || [];
  const pendingPurchases = purchases.filter(p => p.approval_status === 'waiting' && (p.payment_status === 'paid' || String(p.midtrans_order_id || '').startsWith('CASH-')));

  const catalogRows = catalog.map(c => `
    <tr style="border-bottom: 1px solid var(--border);">
      <td style="padding:12px 8px;font-weight:800;">${esc(c.batch_name)}</td>
      <td style="padding:12px 8px;text-align:right;">${rp(c.price_per_lot)}</td>
      <td style="padding:12px 8px;text-align:center;">${c.lots_sold} / ${c.max_lots}</td>
      <td style="padding:12px 8px;text-align:center;"><span class="badge ${c.status === 'open' ? 'success' : c.status === 'full' ? 'pending' : 'err'}">${c.status.toUpperCase()}</span></td>
      <td style="padding:12px 8px;display:flex;gap:6px;justify-content:center;align-items:center;">
        <button class="btn sm" onclick="editCatalog('${c.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn sm err" onclick="deleteCatalog('${c.id}', '${esc(c.batch_name)}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');

  const purchaseRows = purchases.map(p => {
    const statusColor = { paid: '#059669', pending: '#D97706', expired: '#6B7280', failed: '#DC2626' }[p.payment_status] || '#6B7280';
    const isCash = String(p.midtrans_order_id || '').startsWith('CASH-');
    const canApprove = p.approval_status === 'waiting' && (p.payment_status === 'paid' || isCash);
    return `
    <tr style="border-bottom: 1px solid var(--border);">
      <td style="padding:12px 8px;font-weight:800;">${esc(p.investors?.name || '-')}</td>
      <td style="padding:12px 8px;">${esc(p.investment_batch_catalog?.batch_name || '-')}</td>
      <td style="padding:12px 8px;text-align:right;">${p.lots} lot<br><small style="color:var(--text-muted)">${rp(p.amount)}</small></td>
      <td style="padding:12px 8px;text-align:center;"><span style="color:${statusColor};font-weight:700;">${isCash ? '💵 CASH' : p.payment_status.toUpperCase()}</span></td>
      <td style="padding:12px 8px;text-align:center;"><span class="badge ${p.approval_status === 'approved' ? 'success' : p.approval_status === 'rejected' ? 'err' : 'pending'}">${p.approval_status === 'approved' ? 'DISETUJUI' : p.approval_status === 'rejected' ? 'DITOLAK' : 'MENUNGGU'}</span></td>
      <td style="padding:12px 8px;text-align:center;">${new Date(p.created_at).toLocaleDateString('id-ID')}</td>
      <td style="padding:12px 8px;display:flex;gap:4px;justify-content:center;align-items:center;">
        ${canApprove ? `
          <button class="btn sm success" onclick="approvePurchase('${p.id}', '${p.investor_id}', '${p.catalog_id}', ${p.lots}, ${p.amount})"><i class="fas fa-check"></i> Setuju</button>
          <button class="btn sm err" onclick="rejectPurchase('${p.id}')"><i class="fas fa-times"></i></button>
        ` : `
          <button class="btn sm err" onclick="deletePurchase('${p.id}')" title="Hapus"><i class="fas fa-trash"></i></button>
        `}
      </td>
    </tr>`;
  }).join('');

  return `
    ${header('Lot & Pembelian', `${pendingPurchases.length} menunggu persetujuan`)}
    <div class="content">
      ${pendingPurchases.length > 0 ? `
      <div class="card" style="border-left:4px solid #D97706;margin-bottom:16px;">
        <div style="font-weight:800;color:#D97706;"><i class="fas fa-bell"></i> ${pendingPurchases.length} Pembelian Menunggu Persetujuan</div>
        <div style="font-size:0.85rem;margin-top:4px;">Investor sudah bayar, silakan review dan setujui di tabel bawah.</div>
      </div>` : ''}

      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
        <h3 style="margin:0;"><i class="fas fa-list-ul"></i> Katalog Batch Aktif</h3>
        <button class="btn primary sm" onclick="openCatalogForm()"><i class="fas fa-plus"></i> Tambah Batch</button>
      </div>
      <div class="card" style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;font-size:0.9rem;">
        <thead><tr style="background:var(--bg-body); border-bottom: 2px solid var(--border);">
          <th style="padding:12px 8px;text-align:left;">Batch</th>
          <th style="padding:12px 8px;text-align:right;">Harga/Lot</th>
          <th style="padding:12px 8px;text-align:center;">Lot Terjual</th>
          <th style="padding:12px 8px;text-align:center;">Status</th>
          <th style="padding:12px 8px;text-align:center;">Aksi</th>
        </tr></thead>
        <tbody>${catalogRows || '<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--text-muted);">Belum ada katalog</td></tr>'}</tbody>
      </table></div>

      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin:2rem 0 1rem 0;">
        <h3 style="margin:0;"><i class="fas fa-receipt"></i> Riwayat Pembelian Investor</h3>
        <div style="display:flex; gap:8px;">
          <button class="btn sm err" onclick="deleteAllPendingPurchases()"><i class="fas fa-trash-alt"></i> Hapus Pending</button>
          <button class="btn sm" onclick="refreshLotMgmt()"><i class="fas fa-refresh"></i></button>
        </div>
      </div>
      <div class="card" style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;font-size:0.9rem;">
        <thead><tr style="background:var(--bg-body); border-bottom: 2px solid var(--border);">
          <th style="padding:12px 8px;text-align:left;">Investor</th>
          <th style="padding:12px 8px;text-align:left;">Batch</th>
          <th style="padding:12px 8px;text-align:right;">Lot</th>
          <th style="padding:12px 8px;text-align:center;">Bayar</th>
          <th style="padding:12px 8px;text-align:center;">Approval</th>
          <th style="padding:12px 8px;text-align:center;">Tanggal</th>
          <th style="padding:12px 8px;text-align:center;">Aksi</th>
        </tr></thead>
        <tbody>${purchaseRows || '<tr><td colspan="7" style="text-align:center;padding:16px;color:var(--text-muted);">Belum ada pembelian</td></tr>'}</tbody>
      </table></div>
    </div>

    <!-- Modal Catalog Form -->
    <div id="catalogModal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:1000;padding:20px;overflow-y:auto;">
      <div id="modalForm" style="background:#fff;border:3px solid #000;border-radius:8px;padding:20px;max-width:400px;margin:0 auto;">
        <h3 id="catalogModalTitle" style="margin-top:0"><i class="fas fa-box"></i> Form Batch / Katalog</h3>
        <input type="hidden" id="catalogId">
        <div style="margin-bottom:10px;"><label style="font-size:0.85rem;font-weight:700;">Nama Batch</label>
          <input type="text" id="cBatchName" class="input" placeholder="e.g. PARIS"></div>
        <div style="margin-bottom:10px;"><label style="font-size:0.85rem;font-weight:700;">Deskripsi</label>
          <input type="text" id="cDesc" class="input" placeholder="Opsional"></div>
        <div style="margin-bottom:10px;"><label style="font-size:0.85rem;font-weight:700;">Total Target Dana (Rp)</label>
          <input type="number" id="cTarget" class="input" placeholder="10000000" min="0"></div>
        <div style="margin-bottom:10px;"><label style="font-size:0.85rem;font-weight:700;">Harga per Lot (Rp)</label>
          <input type="number" id="cPricePerLot" class="input" placeholder="200000" min="1000"></div>
        <div style="margin-bottom:16px;"><label style="font-size:0.85rem;font-weight:700;">Status</label>
          <select id="cStatus" class="input"><option value="open">Open</option><option value="closed">Closed</option></select></div>
        <div style="display:flex;gap:8px;">
          <button class="btn primary" style="flex:1;" onclick="saveCatalog()">Simpan</button>
          <button class="btn" onclick="closeCatalogModal()">Batal</button>
        </div>
      </div>
    </div>`;
}

window.openCatalogForm = function() {
  $('catalogId').value = '';
  $('cBatchName').value = '';
  $('cDesc').value = '';
  $('cTarget').value = '';
  $('cPricePerLot').value = '';
  $('cStatus').value = 'open';
  $('catalogModalTitle').textContent = 'Tambah Batch Katalog';
  $('catalogModal').style.display = 'block';
};

window.editCatalog = function(id) {
  const c = state.catalog.find(x => x.id === id);
  if (!c) return;
  $('catalogId').value = c.id;
  $('cBatchName').value = c.batch_name;
  $('cDesc').value = c.description || '';
  $('cTarget').value = c.total_target;
  $('cPricePerLot').value = c.price_per_lot;
  $('cStatus').value = c.status;
  $('catalogModalTitle').textContent = 'Edit Batch Katalog';
  $('catalogModal').style.display = 'block';
};

window.closeCatalogModal = function() {
  $('catalogModal').style.display = 'none';
};

window.saveCatalog = async function() {
  const id = $('catalogId').value;
  const batchName = $('cBatchName').value.trim().toUpperCase();
  const description = $('cDesc').value.trim();
  const totalTarget = Number($('cTarget').value) || 0;
  const pricePerLot = Number($('cPricePerLot').value) || 0;
  const status = $('cStatus').value;

  if (!batchName) return toast('Nama batch wajib diisi', true);
  if (pricePerLot <= 0) return toast('Harga per lot harus > 0', true);

  const maxLots = pricePerLot > 0 ? Math.floor(totalTarget / pricePerLot) : 0;
  // Kita isi active_month dengan nilai dummy (TBA) karena sekarang dihitung otomatis per pembeli,
  // tapi database masih mewajibkan kolom ini diisi.
  const payload = { batch_name: batchName, description, total_target: totalTarget, price_per_lot: pricePerLot, max_lots: maxLots, status, active_month: 'TBA' };

  setBusy(true);
  try {
    if (id) {
      const { error } = await sb.from('investment_batch_catalog').update(payload).eq('id', id);
      if (error) throw error;
      
      // Auto-sync update ke tabel projects
      const { data: existingProjs } = await sb.from('projects').select('id').eq('name', batchName);
      if (existingProjs && existingProjs.length > 0) {
        await sb.from('projects').update({ target_amount: totalTarget, status: status === 'open' ? 'active' : 'closed' }).eq('name', batchName);
      } else {
        await sb.from('projects').insert({ name: batchName, target_amount: totalTarget, status: status === 'open' ? 'active' : 'closed' });
      }
      toast('Katalog & Master Proyek diperbarui!');
    } else {
      const { error } = await sb.from('investment_batch_catalog').insert({ ...payload, lots_sold: 0, lots_pending: 0 });
      if (error) throw error;
      
      // Auto-sync ke tabel projects (Master Proyek)
      await sb.from('projects').insert({
        name: batchName,
        target_amount: totalTarget,
        status: status === 'open' ? 'active' : 'closed'
      });
      
      toast('Katalog & Master Proyek ditambahkan!');
    }
    closeCatalogModal();
    await Promise.all([loadCatalog(), loadProjects()]);
    render();
  } catch (e) {
    toast('Gagal simpan: ' + (e.message || e), true);
  } finally {
    setBusy(false);
  }
};

window.deleteCatalog = async function(id, name) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      const { error } = await sb.from('investment_batch_catalog').delete().eq('id', id);
      if (error) throw error;
      toast('Katalog dihapus.');
      await loadCatalog();
      render();
    } catch (e) {
      toast('Gagal hapus: ' + (e.message || e), true);
    } finally {
      setBusy(false);
    }
  });
};

// Lepaskan slot lots_pending milik pembelian yang masih menunggu (Cash/online),
// dipakai saat pembelian ditolak atau dihapus agar slot tidak nyangkut selamanya.
async function releasePendingLots(purchase) {
  if (!purchase || purchase.approval_status !== 'waiting' || !purchase.catalog_id) return;
  const { data: cat } = await sb.from('investment_batch_catalog')
    .select('lots_pending').eq('id', purchase.catalog_id).single();
  if (!cat) return;
  await sb.from('investment_batch_catalog').update({
    lots_pending: Math.max(0, (Number(cat.lots_pending) || 0) - (Number(purchase.lots) || 0)),
  }).eq('id', purchase.catalog_id);
}

// Versi banyak pembelian sekaligus (Hapus Pending / bersih-bersih otomatis).
// Hanya yang masih 'waiting' yang slotnya dilepas; yang sudah ditolak slotnya
// sudah dilepas saat penolakan, jangan dilepas dua kali.
async function releasePendingLotsBulk(purchases) {
  const perCatalog = {};
  for (const p of purchases || []) {
    if (!p || p.approval_status !== 'waiting' || !p.catalog_id) continue;
    perCatalog[p.catalog_id] = (perCatalog[p.catalog_id] || 0) + (Number(p.lots) || 0);
  }
  for (const [catalogId, lots] of Object.entries(perCatalog)) {
    if (!lots) continue;
    const { data: cat } = await sb.from('investment_batch_catalog')
      .select('lots_pending').eq('id', catalogId).single();
    if (!cat) continue;
    await sb.from('investment_batch_catalog').update({
      lots_pending: Math.max(0, (Number(cat.lots_pending) || 0) - lots),
    }).eq('id', catalogId);
  }
}

window.approvePurchase = async function(purchaseId, investorId, catalogId, lots, amount) {
  // Pesanan Cash dicatat dari aplikasi investor, jadi nominalnya dicek dulu
  // terhadap harga katalog. Kalau tidak cocok, admin diperingatkan sebelum
  // batch dibuat (bukan diblokir, harga bisa saja berubah setelah pesan).
  const catalogCheck = state.catalog.find(c => c.id === catalogId);
  const expectedAmount = catalogCheck ? lots * (Number(catalogCheck.price_per_lot) || 0) : 0;
  if (expectedAmount > 0 && Number(amount) !== expectedAmount) {
    const lanjut = confirm(`Nominal pembelian ini ${rp(amount)}, tapi ${lots} lot x harga katalog ${rp(catalogCheck.price_per_lot)} = ${rp(expectedAmount)}.\n\nTetap setujui dengan nominal ${rp(amount)}?`);
    if (!lanjut) return;
  }
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const defaultDateStr = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`;
  

  const inputDate = prompt(`Setujui pembelian ini?\nBatch akan dibuat otomatis di investment_batches.\n\nKapan modal investor ini akan mulai aktif/dihitung persentasenya? (Format YYYY-MM-DD)`, defaultDateStr);
  if (inputDate === null) return;
  const activeMonthStr = inputDate.trim() || defaultDateStr;
  setBusy(true);
  try {
    const catalog = state.catalog.find(c => c.id === catalogId);
    const batchName = catalog?.batch_name || 'Investasi';
    // Klaim dulu pembelian yang masih menunggu, supaya klik ganda / dua tab
    // tidak membuat dua batch untuk pembelian yang sama.
    const { data: claimed, error: claimErr } = await sb.from('investment_purchases').update({
      approval_status: 'approved', payment_status: 'paid', paid_at: new Date().toISOString(), approved_at: new Date().toISOString(),
    }).eq('id', purchaseId).eq('approval_status', 'waiting').select();
    if (claimErr) throw claimErr;
    if (!claimed || claimed.length === 0) throw new Error('Pembelian ini sudah diproses sebelumnya.');
    let newBatch;
    try {
      const { data, error: batchErr } = await sb.from('investment_batches').insert({
        investor_id: investorId, batch_name: batchName, amount_invested: amount, status: 'active', start_date: activeMonthStr,
      }).select().single();
      if (batchErr) throw batchErr;
      newBatch = data;
    } catch (batchErr) {
      await sb.from('investment_purchases').update({ approval_status: 'waiting' }).eq('id', purchaseId);
      throw batchErr;
    }
    await sb.from('investment_purchases').update({ batch_id: newBatch.id }).eq('id', purchaseId);
    // Baca katalog segar, angka di memori halaman bisa ketinggalan
    // kalau ada pembelian lain yang baru disetujui.
    const { data: freshCat } = await sb.from('investment_batch_catalog')
      .select('lots_sold, lots_pending, max_lots').eq('id', catalogId).single();
    const baseSold = Number(freshCat?.lots_sold ?? catalog?.lots_sold) || 0;
    const basePending = Number(freshCat?.lots_pending ?? catalog?.lots_pending) || 0;
    const baseMax = Number(freshCat?.max_lots ?? catalog?.max_lots) || 0;
    await sb.from('investment_batch_catalog').update({
      lots_sold: baseSold + lots,
      lots_pending: Math.max(0, basePending - lots),
      status: (baseSold + lots) >= baseMax ? 'full' : 'open',
    }).eq('id', catalogId);
    notifyInvestorDirect(
      investorId,
      'investor_lot_approved',
      'Pembelian Lot Disetujui ✅',
      `Pembelian ${lots} lot ${batchName} (${rp(amount)}) telah disetujui admin & aktif mulai ${activeMonthStr}.`
    );
    toast('Pembelian disetujui! Batch investasi dibuat.');
    await Promise.all([loadCatalog(), loadPurchases()]);
    render();
  } catch (e) { toast('Gagal approve: ' + (e.message || e), true); }
  finally { setBusy(false); }
};

window.rejectPurchase = async function(id) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      const pObj = state.purchases.find(p => String(p.id) === String(id));
      const { data: rejected, error } = await sb.from('investment_purchases')
        .update({ approval_status: 'rejected' }).eq('id', id).eq('approval_status', 'waiting').select();
      if (error) throw error;
      if (rejected && rejected.length > 0) await releasePendingLots(pObj);
      notifyInvestorDirect(
        pObj?.investor_id,
        'investor_lot_rejected',
        'Pembelian Lot Ditolak',
        `Pembelian ${pObj?.lots || ''} lot ${pObj?.investment_batch_catalog?.batch_name || ''} tidak disetujui admin.`
      );
      await refreshLotMgmt();
      toast('Pembelian ditolak');
    } catch (err) { alert(err.message); }
    finally { setBusy(false); }
  });
};

window.deletePurchase = async function(id) {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      const pObj = state.purchases.find(p => String(p.id) === String(id));
      const { error } = await sb.from('investment_purchases').delete().eq('id', id);
      if (error) throw error;
      await releasePendingLots(pObj);
      await refreshLotMgmt();
      toast('Riwayat pembelian dihapus');
    } catch (err) { alert(err.message); }
    finally { setBusy(false); }
  });
};

window.deleteAllPendingPurchases = async function() {
  requireAdminPin(async () => {
    setBusy(true);
    try {
      // Pesanan Cash status bayarnya juga 'pending', jangan ikut terhapus.
      // Ambil dulu daftarnya supaya slot lots_pending yang terhapus dilepas.
      const { data: targets, error: selErr } = await sb.from('investment_purchases')
        .select('id, catalog_id, lots, approval_status')
        .in('payment_status', ['pending', 'failed'])
        .not('midtrans_order_id', 'like', 'CASH-%');
      if (selErr) throw selErr;
      if (targets && targets.length > 0) {
        const { error } = await sb.from('investment_purchases').delete()
          .in('id', targets.map(p => p.id));
        if (error) throw error;
        await releasePendingLotsBulk(targets);
      }
      await refreshLotMgmt();
      toast('Riwayat pending & gagal (selain Cash) telah dibersihkan');
    } catch (err) { alert(err.message); }
    finally { setBusy(false); }
  });
};

window.refreshLotMgmt = async function() {
  setBusy(true);
  try {
    await Promise.all([loadCatalog(), loadPurchases()]);
    render();
  } catch (err) { console.error(err); }
  finally { setBusy(false); }
};

window.requireAdminPin = function(callback) {
  const modal = document.createElement('div');
  modal.className = 'modal show';
  modal.style.alignItems = 'center';
  modal.innerHTML = `<div class="modal-content" style="background:#fff;border:3px solid #000;border-radius:8px;padding:20px;width:90%;max-width:300px;text-align:center;"><h3 style="margin-top:0;font-size:1.2rem;">Konfirmasi PIN</h3><p style="font-size:0.9rem;margin-bottom:16px;">Masukkan PIN Admin untuk konfirmasi tindakan ini.</p><input type="password" pattern="[0-9]*" inputmode="numeric" id="confirmActionPin" class="input" style="text-align:center;letter-spacing:4px;font-weight:bold;margin-bottom:16px;" placeholder="PIN" onkeydown="if(event.key==='Enter') document.getElementById('confirmActionBtn').click()"><div style="display:flex;gap:8px;"><button class="btn" style="flex:1" onclick="this.closest('.modal').remove()">Batal</button><button class="btn err" style="flex:1" id="confirmActionBtn">Konfirmasi</button></div></div>`;
  document.body.appendChild(modal);
  const input = modal.querySelector('#confirmActionPin');
  setTimeout(() => input.focus(), 100);
  const confirmBtn = modal.querySelector('#confirmActionBtn');
  confirmBtn.onclick = async () => {
    const rawPin = String(input.value || '').trim();
    if (!rawPin) { toast('PIN wajib diisi', true); input.focus(); return; }
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Memeriksa...';
    try {
      const verify = await verifyAdminInvestorPin(rawPin);
      if (verify.ok) {
        modal.remove();
        callback();
      } else {
        if (verify.sessionExpired) { modal.remove(); return; }
        toast(verify.error || 'PIN Salah!', true);
        input.value = '';
        input.focus();
      }
    } finally {
      if (confirmBtn.isConnected) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Konfirmasi';
      }
    }
  };
};

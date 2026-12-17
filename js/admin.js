(function () {
  'use strict';

  var config = window.TDTL_CONFIG || {};
  var SESSION_KEY = 'tdtl_admin_token';

  var loginCard = document.getElementById('loginCard');
  var loginForm = document.getElementById('loginForm');
  var loginSubmitBtn = document.getElementById('loginSubmitBtn');
  var loginError = document.getElementById('loginError');
  var usernameInput = document.getElementById('adminUsername');
  var passwordInput = document.getElementById('adminPassword');

  var dashboardView = document.getElementById('dashboardView');
  var logoutBtn = document.getElementById('logoutBtn');
  var refreshBtn = document.getElementById('refreshBtn');

  var kpiTotal = document.getElementById('kpiTotal');
  var kpiPending = document.getElementById('kpiPending');
  var kpiDone = document.getElementById('kpiDone');
  var kpiContact = document.getElementById('kpiContact');

  var searchInput = document.getElementById('searchInput');
  var statusFilter = document.getElementById('statusFilter');
  var fromDateInput = document.getElementById('fromDate');
  var toDateInput = document.getElementById('toDate');
  var resultCount = document.getElementById('resultCount');
  var feedbackList = document.getElementById('feedbackList');
  var adminAlert = document.getElementById('adminAlert');
  var trendChart = document.getElementById('trendChart');

  var allRecords = [];

  async function apiPost(payload) {
    var url = (config.APPS_SCRIPT_URL || '').trim();
    if (!url || url.indexOf('PASTE_YOUR_GOOGLE_APPS_SCRIPT') !== -1) {
      throw new Error('Chưa cấu hình APPS_SCRIPT_URL trong js/config.js.');
    }

    var res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error('Lỗi kết nối HTTP ' + res.status);
    }
    return res.json();
  }

  function getToken() {
    try {
      return sessionStorage.getItem(SESSION_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) sessionStorage.setItem(SESSION_KEY, token);
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {
      // Ignore
    }
  }

  function parseVNDate(ts) {
    // Format: dd/MM/yyyy HH:mm:ss
    var parts = String(ts || '').split(' ')[0].split('/');
    if (parts.length !== 3) return null;
    var day = Number(parts[0]);
    var month = Number(parts[1]) - 1;
    var year = Number(parts[2]);
    var d = new Date(year, month, day);
    return isNaN(d.getTime()) ? null : d;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateKpis(records) {
    kpiTotal.textContent = records.length;
    kpiPending.textContent = records.filter(function (r) { return r.status !== 'Đã xử lý'; }).length;
    kpiDone.textContent = records.filter(function (r) { return r.status === 'Đã xử lý'; }).length;
    kpiContact.textContent = records.filter(function (r) { return r.wantContact === 'Có'; }).length;
  }

  function drawChart(records) {
    var ctx = trendChart.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var width = trendChart.clientWidth || 600;
    var height = 220;
    trendChart.width = width * dpr;
    trendChart.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Tạo 7 ngày gần nhất
    var days = [];
    var counts = {};
    for (var i = 6; i >= 0; i--) {
      var d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      var label = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2);
      days.push({ date: d, label: label });
      counts[label] = 0;
    }

    records.forEach(function (r) {
      var dt = parseVNDate(r.timestamp);
      if (!dt) return;
      var key = ('0' + dt.getDate()).slice(-2) + '/' + ('0' + (dt.getMonth() + 1)).slice(-2);
      if (Object.prototype.hasOwnProperty.call(counts, key)) {
        counts[key] += 1;
      }
    });

    var maxVal = Math.max(1, Math.max.apply(null, days.map(function (d) { return counts[d.label]; })));
    var padX = 28;
    var padTop = 24;
    var padBottom = 34;
    var chartW = width - padX * 2;
    var chartH = height - padTop - padBottom;
    var step = chartW / days.length;
    var barW = Math.min(42, step * 0.56);

    ctx.strokeStyle = 'rgba(117, 0, 13, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, padTop + chartH);
    ctx.lineTo(width - padX, padTop + chartH);
    ctx.stroke();

    days.forEach(function (d, idx) {
      var c = counts[d.label];
      var barH = (c / maxVal) * (chartH - 10);
      var x = padX + idx * step + (step - barW) / 2;
      var y = padTop + chartH - barH;

      ctx.fillStyle = c > 0 ? '#B90000' : 'rgba(117, 0, 13, 0.18)';
      ctx.fillRect(x, y, barW, Math.max(barH, 3));

      ctx.fillStyle = '#75000D';
      ctx.font = 'bold 12px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(c), x + barW / 2, y - 6);

      ctx.fillStyle = '#6E1820';
      ctx.font = '11px "Be Vietnam Pro", sans-serif';
      ctx.fillText(d.label, x + barW / 2, height - 12);
    });
  }

  function applyFilters() {
    var query = searchInput.value.trim().toLowerCase();
    var mode = statusFilter.value;
    var fromVal = fromDateInput.value ? new Date(fromDateInput.value + 'T00:00:00') : null;
    var toVal = toDateInput.value ? new Date(toDateInput.value + 'T23:59:59') : null;

    var filtered = allRecords.filter(function (r) {
      if (query) {
        var haystack = [r.id, r.name, r.phone, r.generalNote].join(' ').toLowerCase();
        if (haystack.indexOf(query) === -1) return false;
      }
      if (mode === 'pending' && r.status === 'Đã xử lý') return false;
      if (mode === 'done' && r.status !== 'Đã xử lý') return false;
      if (mode === 'contact' && r.wantContact !== 'Có') return false;

      if (fromVal || toVal) {
        var dt = parseVNDate(r.timestamp);
        if (!dt) return false;
        if (fromVal && dt < fromVal) return false;
        if (toVal && dt > toVal) return false;
      }
      return true;
    });

    resultCount.textContent = filtered.length + ' kết quả';
    renderList(filtered);
  }

  function renderList(items) {
    if (!items.length) {
      feedbackList.innerHTML = '<p style="margin:0;opacity:0.85;">Chưa có phản hồi nào phù hợp với bộ lọc.</p>';
      return;
    }

    feedbackList.innerHTML = items.map(function (r) {
      var isDone = r.status === 'Đã xử lý';
      var attention = !isDone && r.wantContact === 'Có';

      return (
        '<article class="feedback-item ' + (attention ? 'feedback-item--attention' : '') + '">' +
          '<div class="badge-row" style="justify-content:space-between;">' +
            '<div class="badge-row">' +
              '<span class="timestamp-pill">' + escapeHtml(r.id) + '</span>' +
              '<span class="tag ' + (isDone ? 'tag--done' : 'tag--pending') + '">' + escapeHtml(r.status) + '</span>' +
              (r.wantContact === 'Có' ? '<span class="tag tag--contact">CẦN LIÊN HỆ</span>' : '') +
            '</div>' +
            '<span style="font-size:0.78rem;opacity:0.85;">' + escapeHtml(r.timestamp) + '</span>' +
          '</div>' +

          '<div style="font-size:0.94rem;">' +
            '<strong>' + escapeHtml(r.name) + '</strong> • ' +
            '<a href="tel:' + escapeHtml(r.phone) + '" style="color:#B90000;font-weight:700;">' + escapeHtml(r.phone) + '</a>' +
            (r.table ? ' • <span style="opacity:0.85;">Bàn: ' + escapeHtml(r.table) + '</span>' : '') +
          '</div>' +

          '<div style="background:rgba(117,0,13,0.06);padding:10px 12px;border-radius:10px;white-space:pre-line;font-size:0.9rem;">' +
            escapeHtml(r.generalNote) +
          '</div>' +

          '<div class="badge-row" style="justify-content:space-between;padding-top:4px;">' +
            '<span style="font-size:0.75rem;opacity:0.78;">Email: ' + escapeHtml(r.emailStatus || 'Chưa có') + '</span>' +
            '<button type="button" class="btn-secondary" data-toggle-id="' + escapeHtml(r.id) + '" data-next-status="' + (isDone ? 'Chờ xử lý' : 'Đã xử lý') + '">' +
              (isDone ? 'Mở lại chờ xử lý' : 'Đánh dấu đã xử lý') +
            '</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  async function loadDashboard() {
    adminAlert.hidden = true;
    try {
      var res = await apiPost({ action: 'getDashboardData', token: getToken() });
      if (!res.ok) {
        if (res.unauthorized) {
          showLogin();
          return;
        }
        throw new Error(res.error || 'Không tải được dữ liệu.');
      }
      allRecords = res.records || [];
      updateKpis(allRecords);
      drawChart(allRecords);
      applyFilters();
    } catch (err) {
      adminAlert.textContent = err.message || 'Lỗi tải dữ liệu.';
      adminAlert.hidden = false;
    }
  }

  function showDashboard() {
    loginCard.hidden = true;
    dashboardView.hidden = false;
    logoutBtn.hidden = false;
    loadDashboard();
  }

  function showLogin() {
    setToken('');
    dashboardView.hidden = true;
    logoutBtn.hidden = true;
    loginCard.hidden = false;
  }

  loginForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    loginError.hidden = true;
    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = 'ĐANG XÁC THỰC...';

    try {
      var res = await apiPost({
        action: 'adminLogin',
        username: usernameInput.value.trim(),
        password: passwordInput.value
      });
      if (!res.ok || !res.token) {
        throw new Error(res.error || 'Đăng nhập thất bại.');
      }
      setToken(res.token);
      passwordInput.value = '';
      showDashboard();
    } catch (err) {
      loginError.textContent = err.message || 'Đăng nhập thất bại.';
      loginError.hidden = false;
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.textContent = 'ĐĂNG NHẬP';
    }
  });

  logoutBtn.addEventListener('click', async function () {
    var token = getToken();
    showLogin();
    if (token) {
      try {
        await apiPost({ action: 'adminLogout', token: token });
      } catch (_) {
        // Ignore
      }
    }
  });

  refreshBtn.addEventListener('click', loadDashboard);
  searchInput.addEventListener('input', applyFilters);
  statusFilter.addEventListener('change', applyFilters);
  fromDateInput.addEventListener('change', applyFilters);
  toDateInput.addEventListener('change', applyFilters);
  window.addEventListener('resize', function () {
    if (!dashboardView.hidden) drawChart(allRecords);
  });

  feedbackList.addEventListener('click', async function (e) {
    var btn = e.target.closest('[data-toggle-id]');
    if (!btn) return;
    var id = btn.getAttribute('data-toggle-id');
    var nextStatus = btn.getAttribute('data-next-status');
    btn.disabled = true;

    try {
      var res = await apiPost({
        action: 'markProcessed',
        token: getToken(),
        id: id,
        status: nextStatus
      });
      if (!res.ok) {
        if (res.unauthorized) {
          showLogin();
          return;
        }
        throw new Error(res.error || 'Cập nhật thất bại.');
      }
      allRecords = allRecords.map(function (r) {
        return r.id === id ? Object.assign({}, r, { status: nextStatus }) : r;
      });
      updateKpis(allRecords);
      applyFilters();
    } catch (err) {
      adminAlert.textContent = err.message || 'Không cập nhật được trạng thái.';
      adminAlert.hidden = false;
      btn.disabled = false;
    }
  });

  if (getToken()) {
    showDashboard();
  } else {
    showLogin();
  }
})();

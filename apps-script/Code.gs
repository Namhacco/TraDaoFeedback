/**
 * ============================================================================
 * TRÀ ĐÀO THUỐC LÁ – GOOGLE APPS SCRIPT BACKEND (Sheets + Gmail + Admin Auth)
 * ============================================================================
 * Hướng dẫn nhanh:
 * 1. Mở Google Sheets -> Tiện ích mở rộng -> Apps Script -> dán toàn bộ file này.
 * 2. Chạy hàm `setupInitialSpreadsheet()` 1 lần để tạo sheet "Feedback" & tiêu đề cột.
 * 3. Chạy hàm `setupAdminAccount()` để cấu hình tài khoản quản trị trước khi dùng admin.html.
 * 4. Triển khai -> Triển khai mới -> Ứng dụng web:
 *    - Thực thi dưới danh nghĩa: Tôi (chủ sở hữu)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * ============================================================================
 */

var CONFIG = {
  OWNER_EMAIL: 'tradaothuocla.sg@gmail.com',
  BRAND_NAME: 'TRÀ ĐÀO THUỐC LÁ',
  SHEET_NAME: 'Feedback',
  TIMEZONE: 'Asia/Ho_Chi_Minh',
  SESSION_TTL_SECONDS: 7200,
  RATE_LIMIT_SECONDS: 25
};

var HEADERS = [
  'ID đánh giá',
  'Thời gian gửi',
  'Họ tên',
  'Số điện thoại',
  'Bàn / Nguồn QR',
  'Nội dung góp ý chung',
  'Yêu cầu liên hệ lại',
  'Trạng thái xử lý',
  'Trạng thái gửi email'
];

function setupInitialSpreadsheet() {
  var sheet = getOrCreateFeedbackSheet_();
  sheet.setFrozenRows(1);
  return 'Đã sẵn sàng sheet "' + CONFIG.SHEET_NAME + '".';
}

function setupAdminAccount() {
  var username = 'admin';
  var plainPassword = 'CHANGE_THIS_STRONG_PASSWORD_2026!';

  if (plainPassword === 'CHANGE_THIS_STRONG_PASSWORD_2026!') {
    throw new Error('Vui lòng đổi biến plainPassword thành mật khẩu thật của bạn trước khi chạy hàm setupAdminAccount().');
  }

  var salt = Utilities.getUuid();
  var hash = sha256Hex_(salt + ':' + plainPassword);

  var props = PropertiesService.getScriptProperties();
  props.setProperties({
    ADMIN_USERNAME: username,
    ADMIN_SALT: salt,
    ADMIN_PASSWORD_HASH: hash
  });

  return 'Đã lưu thông tin đăng nhập quản trị an toàn vào Script Properties.';
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: CONFIG.BRAND_NAME + ' - API Góp Ý Khách Hàng',
    timestamp: formatDateVN_(new Date())
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Thiếu dữ liệu gửi lên.' });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (_) {
      return jsonResponse_({ ok: false, error: 'Định dạng JSON không hợp lệ.' });
    }

    var action = String(payload.action || 'submitFeedback');

    if (action === 'submitFeedback') {
      return jsonResponse_(handleSubmitFeedback_(payload));
    }
    if (action === 'adminLogin') {
      return jsonResponse_(handleAdminLogin_(payload));
    }
    if (action === 'getDashboardData') {
      return jsonResponse_(handleGetDashboardData_(payload));
    }
    if (action === 'markProcessed') {
      return jsonResponse_(handleMarkProcessed_(payload));
    }
    if (action === 'adminLogout') {
      return jsonResponse_(handleAdminLogout_(payload));
    }

    return jsonResponse_({ ok: false, error: 'Hành động không được hỗ trợ.' });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: 'Lỗi hệ thống: ' + (err && err.message ? err.message : String(err))
    });
  }
}

// ============================================================================
// XỬ LÝ GỬI GÓP Ý TỪ KHÁCH HÀNG
// ============================================================================
function handleSubmitFeedback_(payload) {
  if (payload.website && String(payload.website).trim() !== '') {
    return { ok: false, error: 'Yêu cầu bị từ chối.' };
  }

  var validated = validateServerPayload_(payload);
  if (!validated.isValid) {
    return { ok: false, error: validated.error };
  }
  var data = validated.data;

  var cache = CacheService.getScriptCache();
  var requestId = String(payload.requestId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  if (requestId) {
    var existingId = cache.get('REQ_' + requestId);
    if (existingId) {
      return {
        ok: true,
        id: existingId,
        duplicate: true,
        message: 'Góp ý đã được ghi nhận trước đó.'
      };
    }
  }

  var rateKey = 'RATE_' + sha256Hex_(data.phone).slice(0, 24);
  if (cache.get(rateKey)) {
    return {
      ok: false,
      error: 'Bạn vừa gửi góp ý xong. Vui lòng đợi ít giây trước khi gửi lượt tiếp theo.'
    };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  var feedbackId = '';
  var now = new Date();
  var formattedTime = formatDateVN_(now);
  var sheet;
  var savedRowIndex = -1;

  try {
    sheet = getOrCreateFeedbackSheet_();
    feedbackId = generateUniqueFeedbackId_(now);

    var rowValues = [
      feedbackId,
      formattedTime,
      safeSheetText_(data.name),
      safeSheetText_(data.phone),
      safeSheetText_(data.table),
      safeSheetText_(data.generalNote),
      data.wantContact,
      'Chờ xử lý',
      'Đang gửi email...'
    ];

    savedRowIndex = sheet.getLastRow() + 1;
    var range = sheet.getRange(savedRowIndex, 1, 1, HEADERS.length);
    sheet.getRange(savedRowIndex, 2).setNumberFormat('@');
    sheet.getRange(savedRowIndex, 4).setNumberFormat('@');
    range.setValues([rowValues]);
    SpreadsheetApp.flush();

    if (requestId) {
      cache.put('REQ_' + requestId, feedbackId, 600);
    }
    cache.put(rateKey, '1', CONFIG.RATE_LIMIT_SECONDS);
  } finally {
    lock.releaseLock();
  }

  var emailSent = false;
  var emailStatusText = 'Đã gửi';

  var emailLockKey = 'EMAIL_SENT_' + feedbackId;
  if (!cache.get(emailLockKey)) {
    try {
      sendOwnerNotificationEmail_(feedbackId, formattedTime, data);
      cache.put(emailLockKey, '1', 3600);
      emailSent = true;
      emailStatusText = 'Đã gửi (' + formatDateVN_(new Date()) + ')';
    } catch (mailErr) {
      emailSent = false;
      emailStatusText = 'Lỗi gửi email: ' + (mailErr && mailErr.message ? mailErr.message : String(mailErr));
    }

    if (sheet && savedRowIndex > 1) {
      sheet.getRange(savedRowIndex, 9).setValue(emailStatusText);
      SpreadsheetApp.flush();
    }
  }

  return {
    ok: true,
    id: feedbackId,
    timestamp: formattedTime,
    emailSent: emailSent
  };
}

function validateServerPayload_(raw) {
  var name = normalizeSpace_(raw.name);
  var phone = normalizePhone_(raw.phone);
  var table = normalizeSpace_(raw.table).slice(0, 30);
  var generalNote = normalizeMultiline_(raw.generalNote);
  var wantContact = raw.wantContact === 'Có' ? 'Có' : 'Không';

  if (!name || name.length < 2 || name.length > 100) {
    return { isValid: false, error: 'Họ và tên không hợp lệ (2–100 ký tự).' };
  }
  if (!/^(0|\+84)(3|5|7|8|9)[0-9]{8}$/.test(phone)) {
    return { isValid: false, error: 'Số điện thoại Việt Nam không hợp lệ.' };
  }
  if (!generalNote || generalNote.length < 5 || generalNote.length > 2000) {
    return { isValid: false, error: 'Nội dung góp ý phải từ 5 đến 2000 ký tự.' };
  }

  return {
    isValid: true,
    data: {
      name: name,
      phone: phone,
      table: table,
      generalNote: generalNote,
      wantContact: wantContact
    }
  };
}

// ============================================================================
// GỬI EMAIL THÔNG BÁO QUA GMAIL (MailApp)
// ============================================================================
function sendOwnerNotificationEmail_(feedbackId, formattedTime, data) {
  var subjectPrefix = data.wantContact === 'Có' ? '[CẦN CHÚ Ý] ' : '';
  var subject = subjectPrefix + '[ĐÁNH GIÁ MỚI] - ' + CONFIG.BRAND_NAME;

  var htmlBody = buildNotificationEmailHtml_(feedbackId, formattedTime, data);
  var plainBody = [
    'ĐÁNH GIÁ MỚI - ' + CONFIG.BRAND_NAME,
    'Mã: ' + feedbackId,
    'Thời gian: ' + formattedTime,
    'Khách hàng: ' + data.name,
    'Số điện thoại: ' + data.phone,
    data.table ? 'Bàn/QR: ' + data.table : '',
    'Ý kiến đóng góp: ' + data.generalNote,
    'Yêu cầu liên hệ lại: ' + data.wantContact
  ].filter(Boolean).join('\n');

  MailApp.sendEmail({
    to: CONFIG.OWNER_EMAIL,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: CONFIG.BRAND_NAME + ' - Góp Ý Khách Hàng'
  });
}

function buildNotificationEmailHtml_(feedbackId, formattedTime, data) {
  var contactBadge = data.wantContact === 'Có'
    ? '<span style="display:inline-block;background:#D50000;color:#FFF5DF;padding:5px 12px;border-radius:999px;font-size:12px;font-weight:800;letter-spacing:0.5px;">CẦN LIÊN HỆ KHÁCH HÀNG</span>'
    : '<span style="display:inline-block;background:#F5EBD0;color:#75000D;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;">Không yêu cầu liên hệ</span>';

  return (
    '<div style="margin:0;padding:24px;background:#580009;font-family:Arial,Helvetica,sans-serif;">' +
      '<div style="max-width:600px;margin:0 auto;background:#FFF5DF;border-radius:16px;overflow:hidden;border:2px solid #F5EBD0;">' +
        '<div style="background:#75000D;padding:22px 24px;text-align:center;color:#FFF5DF;border-bottom:4px solid #D50000;">' +
          '<div style="display:inline-block;background:#F5EBD0;color:#D50000;padding:6px 14px;font-weight:900;font-size:13px;letter-spacing:1px;border-radius:4px;margin-bottom:10px;">TRÀ ĐÀO THUỐC LÁ</div>' +
          '<h1 style="margin:0;font-size:20px;font-weight:900;letter-spacing:0.6px;color:#FFF5DF;">PHẢN HỒI KHÁCH HÀNG MỚI</h1>' +
          '<p style="margin:6px 0 0;font-size:12px;color:#F5EBD0;">Mã: ' + escapeHtml_(feedbackId) + ' • ' + escapeHtml_(formattedTime) + '</p>' +
        '</div>' +

        '<div style="padding:22px 24px;color:#4a0007;">' +
          '<div style="margin-bottom:14px;">' + contactBadge + '</div>' +

          '<table style="width:100%;border-collapse:collapse;font-size:14px;background:#F5EBD0;border-radius:10px;overflow:hidden;">' +
            '<tr><td style="padding:10px 14px;font-weight:700;width:155px;border-bottom:1px solid rgba(117,0,13,0.12);">Họ tên khách</td><td style="padding:10px 14px;border-bottom:1px solid rgba(117,0,13,0.12);">' + escapeHtml_(data.name) + '</td></tr>' +
            '<tr><td style="padding:10px 14px;font-weight:700;border-bottom:1px solid rgba(117,0,13,0.12);">Số điện thoại</td><td style="padding:10px 14px;border-bottom:1px solid rgba(117,0,13,0.12);font-weight:700;color:#B90000;">' + escapeHtml_(data.phone) + '</td></tr>' +
            (data.table ? '<tr><td style="padding:10px 14px;font-weight:700;border-bottom:1px solid rgba(117,0,13,0.12);">Bàn / Mã QR</td><td style="padding:10px 14px;border-bottom:1px solid rgba(117,0,13,0.12);">' + escapeHtml_(data.table) + '</td></tr>' : '') +
            '<tr><td style="padding:10px 14px;font-weight:700;">Thời gian gửi</td><td style="padding:10px 14px;">' + escapeHtml_(formattedTime) + '</td></tr>' +
          '</table>' +

          '<div style="margin-top:16px;padding:16px;border-radius:12px;background:#F5EBD0;border-left:4px solid #D50000;">' +
            '<div style="font-size:12px;font-weight:800;letter-spacing:0.8px;color:#B90000;text-transform:uppercase;margin-bottom:6px;">Ý KIẾN ĐÓNG GÓP CỦA KHÁCH</div>' +
            '<div style="font-size:14px;line-height:1.6;white-space:pre-line;color:#3d0006;">' + escapeHtml_(data.generalNote) + '</div>' +
          '</div>' +

          '<p style="margin:20px 0 0;font-size:12px;color:#75000D;text-align:center;">Email tự động từ hệ thống QR Góp Ý — ' + CONFIG.BRAND_NAME + '</p>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

// ============================================================================
// XÁC THỰC & API TRANG QUẢN TRỊ
// ============================================================================
function handleAdminLogin_(payload) {
  var props = PropertiesService.getScriptProperties();
  var storedUser = props.getProperty('ADMIN_USERNAME');
  var storedSalt = props.getProperty('ADMIN_SALT');
  var storedHash = props.getProperty('ADMIN_PASSWORD_HASH');

  if (!storedUser || !storedSalt || !storedHash) {
    return {
      ok: false,
      error: 'Tài khoản quản trị chưa được cấu hình. Hãy mở Apps Script và chạy hàm setupAdminAccount().'
    };
  }

  var username = String(payload.username || '').trim();
  var password = String(payload.password || '');

  var cache = CacheService.getScriptCache();
  var failKey = 'ADMIN_FAIL_' + sha256Hex_(username || 'anon').slice(0, 16);
  var failCount = Number(cache.get(failKey) || '0');
  if (failCount >= 8) {
    return { ok: false, error: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút.' };
  }

  var candidateHash = sha256Hex_(storedSalt + ':' + password);
  if (username !== storedUser || !constantTimeEquals_(candidateHash, storedHash)) {
    cache.put(failKey, String(failCount + 1), 300);
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }

  cache.remove(failKey);
  var token = Utilities.getUuid() + '-' + sha256Hex_(Utilities.getUuid()).slice(0, 16);
  cache.put('ADMIN_SESSION_' + token, storedUser, CONFIG.SESSION_TTL_SECONDS);

  return {
    ok: true,
    token: token,
    username: storedUser,
    expiresInSeconds: CONFIG.SESSION_TTL_SECONDS
  };
}

function handleAdminLogout_(payload) {
  var token = String(payload.token || '').trim();
  if (token) {
    CacheService.getScriptCache().remove('ADMIN_SESSION_' + token);
  }
  return { ok: true };
}

function requireAdminSession_(payload) {
  var token = String(payload.token || '').trim();
  if (!token) return null;
  var username = CacheService.getScriptCache().get('ADMIN_SESSION_' + token);
  return username || null;
}

function handleGetDashboardData_(payload) {
  var adminUser = requireAdminSession_(payload);
  if (!adminUser) {
    return { ok: false, unauthorized: true, error: 'Phiên đăng nhập hết hạn hoặc không hợp lệ.' };
  }

  var sheet = getOrCreateFeedbackSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { ok: true, records: [] };
  }

  var rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
  var records = rows.map(function (r, idx) {
    return {
      rowNumber: idx + 2,
      id: r[0],
      timestamp: r[1],
      name: r[2],
      phone: r[3],
      table: r[4],
      generalNote: r[5],
      wantContact: r[6],
      status: r[7] || 'Chờ xử lý',
      emailStatus: r[8] || ''
    };
  }).reverse();

  return { ok: true, records: records };
}

function handleMarkProcessed_(payload) {
  var adminUser = requireAdminSession_(payload);
  if (!adminUser) {
    return { ok: false, unauthorized: true, error: 'Phiên đăng nhập hết hạn hoặc không hợp lệ.' };
  }

  var targetId = String(payload.id || '').trim();
  var nextStatus = payload.status === 'Chờ xử lý' ? 'Chờ xử lý' : 'Đã xử lý';
  if (!targetId) {
    return { ok: false, error: 'Thiếu ID đánh giá cần cập nhật.' };
  }

  var sheet = getOrCreateFeedbackSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { ok: false, error: 'Không tìm thấy dữ liệu.' };
  }

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === targetId) {
      sheet.getRange(i + 2, 8).setValue(nextStatus);
      SpreadsheetApp.flush();
      return { ok: true, id: targetId, status: nextStatus };
    }
  }

  return { ok: false, error: 'Không tìm thấy mã đánh giá ' + targetId };
}

// ============================================================================
// HÀM TIỆN ÍCH NỘI BỘ
// ============================================================================
function getOrCreateFeedbackSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function generateUniqueFeedbackId_(dateObj) {
  var datePart = Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'yyyyMMdd');
  var randomPart = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return 'TDTL-' + datePart + '-' + randomPart;
}

function formatDateVN_(dateObj) {
  return Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss');
}

function normalizeSpace_(val) {
  return String(val || '').replace(/\s+/g, ' ').trim();
}

function normalizeMultiline_(val) {
  return String(val || '').replace(/\r\n/g, '\n').trim();
}

function normalizePhone_(val) {
  var cleaned = String(val || '').replace(/[\s.\-()]/g, '');
  if (cleaned.indexOf('84') === 0 && cleaned.length === 11) {
    cleaned = '+' + cleaned;
  }
  return cleaned;
}

function safeSheetText_(val) {
  var s = String(val || '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sha256Hex_(text) {
  var rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return rawBytes.map(function (b) {
    var v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function constantTimeEquals_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

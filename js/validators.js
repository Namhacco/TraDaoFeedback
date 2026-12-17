/**
 * Bộ kiểm tra và chuẩn hóa dữ liệu dùng chung cho Frontend và Test Suite.
 * Không phụ thuộc DOM để có thể chạy trực tiếp trên Node.js khi kiểm thử.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TDTL_Validators = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;

  function normalizeText(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/\s+/g, ' ').trim();
  }

  function normalizeMultilineText(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/\r\n/g, '\n').trim();
  }

  function normalizePhone(value) {
    if (typeof value !== 'string') return '';
    var cleaned = value.replace(/[\s.\-()]/g, '');
    if (cleaned.indexOf('84') === 0 && cleaned.length === 11) {
      cleaned = '+' + cleaned;
    }
    return cleaned;
  }

  function isValidCustomerName(name) {
    var clean = normalizeText(name);
    if (clean.length < 2 || clean.length > 100) return false;
    return /^[\p{L}\s'.\-]+$/u.test(clean);
  }

  function isValidVietnamesePhone(phone) {
    var clean = normalizePhone(phone);
    return VN_PHONE_REGEX.test(clean);
  }

  function validateFeedbackPayload(raw) {
    var data = raw || {};
    var errors = {};

    var name = normalizeText(data.name);
    var phone = normalizePhone(data.phone);
    var generalNote = normalizeMultilineText(data.generalNote);
    var wantContact = data.wantContact === 'Có' ? 'Có' : 'Không';

    if (!name) {
      errors.name = 'Vui lòng nhập họ và tên.';
    } else if (!isValidCustomerName(name)) {
      errors.name = 'Họ và tên chỉ nên chứa chữ cái tiếng Việt hợp lệ (2–100 ký tự).';
    }

    if (!phone) {
      errors.phone = 'Vui lòng nhập số điện thoại.';
    } else if (!isValidVietnamesePhone(phone)) {
      errors.phone = 'Số điện thoại Việt Nam chưa hợp lệ (VD: 0901234567 hoặc +84901234567).';
    }

    if (!generalNote) {
      errors.generalNote = 'Vui lòng chia sẻ ý kiến hoặc trải nghiệm của bạn.';
    } else if (generalNote.length < 5) {
      errors.generalNote = 'Nội dung góp ý cần ít nhất 5 ký tự.';
    } else if (generalNote.length > 2000) {
      errors.generalNote = 'Nội dung góp ý tối đa 2000 ký tự.';
    }

    var isValid = Object.keys(errors).length === 0;

    return {
      isValid: isValid,
      errors: errors,
      sanitized: {
        name: name,
        phone: phone,
        generalNote: generalNote,
        wantContact: wantContact
      }
    };
  }

  return {
    normalizeText: normalizeText,
    normalizeMultilineText: normalizeMultilineText,
    normalizePhone: normalizePhone,
    isValidCustomerName: isValidCustomerName,
    isValidVietnamesePhone: isValidVietnamesePhone,
    validateFeedbackPayload: validateFeedbackPayload
  };
});

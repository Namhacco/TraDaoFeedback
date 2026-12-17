(function () {
  'use strict';

  var config = window.TDTL_CONFIG || {};
  var validators = window.TDTL_Validators;

  var form = document.getElementById('feedbackForm');
  var thankYouCard = document.getElementById('thankYouCard');
  var savedFeedbackIdEl = document.getElementById('savedFeedbackId');
  var resetFormBtn = document.getElementById('resetFormBtn');
  var liveTimestampEl = document.getElementById('liveTimestamp');

  var nameInput = document.getElementById('customerName');
  var phoneInput = document.getElementById('customerPhone');
  var generalNoteInput = document.getElementById('generalNote');
  var websiteHoneypot = document.getElementById('websiteField');

  var contactButtons = document.querySelectorAll('[data-contact-choice]');

  var errorName = document.getElementById('errorName');
  var errorPhone = document.getElementById('errorPhone');
  var errorGeneralNote = document.getElementById('errorGeneralNote');
  var formAlert = document.getElementById('formAlert');

  var submitBtn = document.getElementById('submitBtn');

  var state = {
    wantContact: 'Không',
    isSubmitting: false,
    clientRequestId: createRequestId()
  };

  function createRequestId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'req-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }

  function updateClock() {
    var now = new Date();
    liveTimestampEl.textContent = now.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function setContactChoice(choice) {
    state.wantContact = choice === 'Có' ? 'Có' : 'Không';
    contactButtons.forEach(function (btn) {
      var isSelected = btn.getAttribute('data-contact-choice') === state.wantContact;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
  }

  function setFieldError(inputEl, errorEl, message) {
    errorEl.textContent = message || '';
    if (message) {
      inputEl.classList.add('is-invalid');
      inputEl.setAttribute('aria-invalid', 'true');
    } else {
      inputEl.classList.remove('is-invalid');
      inputEl.removeAttribute('aria-invalid');
    }
  }

  function clearAllErrors() {
    setFieldError(nameInput, errorName, '');
    setFieldError(phoneInput, errorPhone, '');
    setFieldError(generalNoteInput, errorGeneralNote, '');
    formAlert.hidden = true;
    formAlert.textContent = '';
  }

  function showFormAlert(message) {
    formAlert.textContent = message;
    formAlert.hidden = false;
  }

  function setSubmitting(loading) {
    state.isSubmitting = loading;
    submitBtn.disabled = loading;
    if (loading) {
      submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>ĐANG GỬI GÓP Ý...</span>';
    } else {
      submitBtn.innerHTML = '<span id="submitBtnText">GỬI GÓP Ý</span>';
    }
  }

  function readFormValues() {
    return {
      name: nameInput.value,
      phone: phoneInput.value,
      generalNote: generalNoteInput.value,
      wantContact: state.wantContact
    };
  }

  function applyValidationErrors(errors) {
    setFieldError(nameInput, errorName, errors.name);
    setFieldError(phoneInput, errorPhone, errors.phone);
    setFieldError(generalNoteInput, errorGeneralNote, errors.generalNote);

    var firstInvalid = form.querySelector('.is-invalid');
    if (firstInvalid) {
      firstInvalid.focus();
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function checkClientCooldown() {
    var cooldownMs = typeof config.COOLDOWN_MS === 'number' ? config.COOLDOWN_MS : 30000;
    try {
      var lastSent = Number(localStorage.getItem('tdtl_last_submit_at') || '0');
      var diff = Date.now() - lastSent;
      if (lastSent > 0 && diff < cooldownMs) {
        return Math.ceil((cooldownMs - diff) / 1000);
      }
    } catch (_) {
      // Ignore storage error
    }
    return 0;
  }

  function markClientSubmitted() {
    try {
      localStorage.setItem('tdtl_last_submit_at', String(Date.now()));
    } catch (_) {
      // Ignore storage error
    }
  }

  async function postFeedback(payload) {
    var url = (config.APPS_SCRIPT_URL || '').trim();
    if (!url || url.indexOf('PASTE_YOUR_GOOGLE_APPS_SCRIPT') !== -1) {
      throw new Error('Hệ thống chưa được cấu hình URL Google Apps Script trong js/config.js.');
    }

    var response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error('Máy chủ phản hồi mã lỗi HTTP ' + response.status + '. Vui lòng thử lại.');
    }

    var result;
    try {
      result = await response.json();
    } catch (_) {
      throw new Error('Không thể đọc phản hồi từ máy chủ Google Apps Script.');
    }

    if (!result || !result.ok) {
      throw new Error((result && result.error) || 'Gửi dữ liệu chưa thành công. Vui lòng thử lại.');
    }

    return result;
  }

  function showThankYou(feedbackId) {
    form.hidden = true;
    thankYouCard.hidden = false;
    if (feedbackId) {
      savedFeedbackIdEl.textContent = 'Mã ghi nhận: ' + feedbackId;
      savedFeedbackIdEl.hidden = false;
    } else {
      savedFeedbackIdEl.hidden = true;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetToNewForm() {
    form.reset();
    clearAllErrors();
    setContactChoice('Không');
    state.clientRequestId = createRequestId();
    thankYouCard.hidden = true;
    form.hidden = false;
    updateClock();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  contactButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setContactChoice(btn.getAttribute('data-contact-choice'));
    });
  });

  [
    [nameInput, errorName],
    [phoneInput, errorPhone],
    [generalNoteInput, errorGeneralNote]
  ].forEach(function (pair) {
    pair[0].addEventListener('input', function () {
      setFieldError(pair[0], pair[1], '');
      formAlert.hidden = true;
    });
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (state.isSubmitting) return;

    clearAllErrors();

    if (websiteHoneypot && websiteHoneypot.value.trim() !== '') {
      showFormAlert('Yêu cầu không hợp lệ.');
      return;
    }

    var validation = validators.validateFeedbackPayload(readFormValues());
    if (!validation.isValid) {
      applyValidationErrors(validation.errors);
      return;
    }

    var waitSeconds = checkClientCooldown();
    if (waitSeconds > 0) {
      showFormAlert('Bạn vừa gửi góp ý xong. Vui lòng đợi ' + waitSeconds + ' giây trước khi gửi lượt mới.');
      return;
    }

    setSubmitting(true);

    try {
      var params = new URLSearchParams(window.location.search);
      var tableLabel = (params.get('table') || params.get('ban') || '').trim().slice(0, 30);

      var payload = Object.assign({}, validation.sanitized, {
        action: 'submitFeedback',
        requestId: state.clientRequestId,
        table: tableLabel,
        website: ''
      });

      var result = await postFeedback(payload);
      markClientSubmitted();
      state.clientRequestId = createRequestId();
      showThankYou(result.id);
    } catch (err) {
      showFormAlert(
        err && err.message
          ? err.message
          : 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử gửi lại.'
      );
    } finally {
      setSubmitting(false);
    }
  });

  resetFormBtn.addEventListener('click', resetToNewForm);

  setContactChoice('Không');
  updateClock();
  setInterval(updateClock, 30000);
})();

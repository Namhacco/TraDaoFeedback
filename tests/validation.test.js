'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const validators = require('../js/validators.js');

function test(name, fn) {
  try {
    fn();
    console.log('PASS:', name);
  } catch (err) {
    console.error('FAIL:', name);
    throw err;
  }
}

// 1. Gửi góp ý đầy đủ (có yêu cầu liên hệ lại = Có)
test('Valid full payload with contact=Có', () => {
  const res = validators.validateFeedbackPayload({
    name: '  Nguyễn   Thị Minh Thư ',
    phone: '0901 234 567',
    generalNote: 'Trà đào thơm, không gian quán mát mẻ và nhạc dễ chịu.',
    wantContact: 'Có'
  });

  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.sanitized.name, 'Nguyễn Thị Minh Thư');
  assert.strictEqual(res.sanitized.phone, '0901234567');
  assert.strictEqual(res.sanitized.wantContact, 'Có');
});

// 2. Mặc định wantContact = Không
test('Defaults wantContact to Không when omitted', () => {
  const res = validators.validateFeedbackPayload({
    name: 'Võ Lan',
    phone: '0901234567',
    generalNote: 'Trà đào vị thanh mát, rất ưng ý.'
  });
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.sanitized.wantContact, 'Không');
});

// 3. Bỏ trống họ tên
test('Rejects empty customer name', () => {
  const res = validators.validateFeedbackPayload({
    name: '   ',
    phone: '0901234567',
    generalNote: 'Nước uống ngon lắm.'
  });
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errors.name);
});

// 4. Họ tên chứa ký tự không hợp lệ
test('Rejects invalid customer name with digits/symbols', () => {
  const res = validators.validateFeedbackPayload({
    name: 'User123@',
    phone: '0901234567',
    generalNote: 'Nước uống ngon lắm.'
  });
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errors.name);
});

// 5. Số điện thoại Việt Nam sai định dạng
test('Rejects invalid Vietnamese phone numbers', () => {
  const invalidPhones = ['12345', '0123456789', '09012345', '02838221234', 'abc0901234567'];
  for (const phone of invalidPhones) {
    const res = validators.validateFeedbackPayload({
      name: 'Lê Hoàng',
      phone,
      generalNote: 'Đồ uống ổn, sẽ quay lại.'
    });
    assert.strictEqual(res.isValid, false, `Expected ${phone} to fail`);
    assert.ok(res.errors.phone, `Expected phone error for ${phone}`);
  }
});

// 6. Chuẩn hóa số điện thoại +84 / 84
test('Accepts and normalizes +84 and 84 Vietnamese phone formats', () => {
  const res1 = validators.validateFeedbackPayload({
    name: 'Trần Anh',
    phone: '+84 912 345 678',
    generalNote: 'Trà ngon, giá hợp lý.'
  });
  assert.strictEqual(res1.isValid, true);
  assert.strictEqual(res1.sanitized.phone, '+84912345678');

  const res2 = validators.validateFeedbackPayload({
    name: 'Trần Anh',
    phone: '84987654321',
    generalNote: 'Trà ngon, giá hợp lý.'
  });
  assert.strictEqual(res2.isValid, true);
  assert.strictEqual(res2.sanitized.phone, '+84987654321');
});

// 7. Bỏ trống hoặc quá ngắn nội dung góp ý chung
test('Rejects missing or too-short generalNote', () => {
  const resEmpty = validators.validateFeedbackPayload({
    name: 'Phạm Long',
    phone: '0901234567',
    generalNote: ''
  });
  assert.strictEqual(resEmpty.isValid, false);
  assert.ok(resEmpty.errors.generalNote);

  const resShort = validators.validateFeedbackPayload({
    name: 'Phạm Long',
    phone: '0901234567',
    generalNote: 'Ok'
  });
  assert.strictEqual(resShort.isValid, false);
  assert.ok(resShort.errors.generalNote);
});

// 8. Kiểm tra logic Google Apps Script Code.gs
test('Google Apps Script Code.gs parses cleanly and validates/sanitizes server inputs', () => {
  const gsCode = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
  const sandbox = {
    Utilities: {
      formatDate: () => '20261218',
      getUuid: () => '12345678-1234-1234-1234-1234567890ab',
      computeDigest: () => [1, 2, 3, 4],
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' }
    }
  };
  vm.runInNewContext(gsCode, sandbox);

  assert.strictEqual(sandbox.HEADERS.length, 9);
  assert.strictEqual(sandbox.safeSheetText_('=HYPERLINK("http://evil")'), '\'=HYPERLINK("http://evil")');
  assert.strictEqual(sandbox.safeSheetText_('+84901234567'), "'+84901234567");
  assert.strictEqual(sandbox.safeSheetText_('Trà đào rất ngon'), 'Trà đào rất ngon');

  const okServer = sandbox.validateServerPayload_({
    name: 'Đỗ Huy',
    phone: '0909 888 777',
    generalNote: 'Quán sạch sẽ, đồ uống lên nhanh.',
    wantContact: 'Không'
  });
  assert.strictEqual(okServer.isValid, true);
  assert.strictEqual(okServer.data.phone, '0909888777');

  const badServer = sandbox.validateServerPayload_({
    name: 'A',
    phone: '0909888777',
    generalNote: 'Tốt lắm nha'
  });
  assert.strictEqual(badServer.isValid, false);
});

console.log('\nAll validation & backend checks passed!');

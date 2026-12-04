const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('login and registration use the requested copy and richer visual palette', () => {
  const registration = html.slice(html.indexOf('function register('), html.indexOf('function login('));
  const login = html.slice(html.indexOf('function login('), html.indexOf('function newPw('));
  assert.doesNotMatch(registration, /غیرانتفاعی|غیر انتفاعی/);
  assert.doesNotMatch(login, /حساب قبلی شما پس از حذف و نصب برنامه حفظ می‌شود/);
  assert.match(html, /\.hxreg,\.hxlg\{background:linear-gradient\(145deg,#081423 0%,#10263b 56%,#103740 100%\)/);
  assert.match(html, /url\('card-wave-reference\.png'\) center\/cover no-repeat padding-box/);
  assert.match(html, /linear-gradient\(112deg,#53d0ff 0%,#19c4d1 34%,#14c7aa 67%,#7ce8bf 100%\) border-box/);
  assert.match(html, /linear-gradient\(105deg,#086da7 0%,#078fbb 32%,#08afa9 70%,#0e9d78 100%\)/);
});

test('registration uses Schoolyar school and manager fields instead of generic demo fields', () => {
  const registration = html.slice(html.indexOf('function register('), html.indexOf('function login('));
  for (const field of ['نام مدرسه', 'مقطع (یک یا چند مورد)', 'نام و نام خانوادگی', 'شماره همراه', 'ایمیل (اختیاری)', 'رمز عبور (۶ رقم)', 'تکرار رمز عبور']) {
    assert.ok(registration.includes(field), `missing registration field: ${field}`);
  }
  assert.doesNotMatch(registration, /تاریخ تولد|جنسیت/);
  assert.match(registration, /ثبت‌نام مدرسه/);
});

test('failed PIN attempts still trigger support recovery, temporary lock, and six-digit recovery code flow', () => {
  assert.match(html, /f\.n\+\+;if\(f\.n>=5\)f\.until=Date\.now\(\)\+30000/);
  assert.match(html, /fget\(\)\.n>=5\?showRec\(\):showPad\(\)/);
  assert.match(html, /maxlength="6" autocomplete="off" placeholder="کد ۶ رقمی ارسال‌شده توسط پشتیبان"/);
  assert.match(html, /idFor\(ACC\.rec\.d,ACC\.rec\.k\)/);
  assert.match(html, /recoverWith\(z\)/);
  assert.match(html, /کد اشتباه است/);
  assert.match(html, /pendNew=true/);
  assert.match(html, /fset\(\{n:0,until:0\}\)/);
});

test('release version is synchronized', () => {
  assert.equal(pkg.version, '1.9.5');
  assert.match(html, /APP_VER='1\.9\.5'/);
});

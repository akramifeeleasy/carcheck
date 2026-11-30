const fs = require('fs');
const { JSDOM } = require('/tmp/t/node_modules/jsdom');

const HTML = fs.readFileSync('/workspace/chats/3986140e990edc77c665bb25/files/index.html', 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let problems = [];
function ok(cond, label) {
  console.log((cond ? 'PASS  ' : 'FAIL  ') + label);
  if (!cond) problems.push(label);
}

function makeDom(withBridge, backupHolder) {
  const errs = [];
  const dom = new JSDOM(HTML, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://carcheck.test/',
    beforeParse(win) {
      win.confirm = () => true;
      win.scrollTo = () => {};
      win.addEventListener('error', (e) => errs.push(String(e.message || e.error)));
      if (withBridge) {
        win.AndroidSms = {
          isNative: () => true,
          hasStore: () => true,
          verifyActivation: () => true,
          send: () => 'ok',
          saveBackup: (json) => { backupHolder.json = json; return true; },
          loadBackup: () => backupHolder.json || '',
          autoRestore: () => (backupHolder.noPermit ? 'noperm' : (backupHolder.json || '')),
          requestMediaPermission: () => { backupHolder.requested = true; },
          saveDailyBackup: (json) => { backupHolder.daily = json; return true; },
          backupPath: () => 'Downloads/CarCheck/carcheck-backup.json',
          scheduleReminders: (p) => { backupHolder.scheduled = p; },
          cancelReminders: () => { backupHolder.scheduled = ''; }
        };
      }
    }
  });
  return { dom, errs };
}

async function register(w, d) {
  const regTab = d.querySelector('.auth-tab[data-auth="register"]');
  regTab.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  d.getElementById('aPhone').value = '09121234567';
  d.getElementById('aPass').value = '1234';
  d.getElementById('aPass2').value = '1234';
  d.getElementById('authSubmit').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await wait(200);
}

(async () => {
  /* ---------- ۱) نسخهٔ اندروید: پیامک خودکار + پشتیبان دستگاه ---------- */
  const holder = {};
  const { dom, errs } = makeDom(true, holder);
  const w = dom.window, d = w.document;
  await wait(80);
  ok(d.getElementById('authScreen').hidden === false, 'صفحهٔ ورود در اجرای اول نمایش داده می‌شود');

  await register(w, d);
  ok(d.getElementById('appRoot').hidden === false, 'ثبت‌نام و ورود انجام شد');
  ok(!!d.getElementById('autoSms'), 'گزینهٔ پیامک خودکار در تنظیمات وجود دارد');

  w.loadSample();
  w.openActivation();
  d.getElementById('actCode').value = 'CC-AAAA-BBBB-CCCC';
  d.getElementById('actSubmit').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await wait(80);
  ok(w.isGold() === true, 'نسخهٔ طلایی فعال شد');

  d.getElementById('autoSms').checked = true;
  d.getElementById('autoSms').dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(80);
  const payload = w.reminderPayload();
  const lines = payload.split('\n').filter((x) => x.trim());
  ok(lines.length > 0, 'فهرست یادآوری خودکار ساخته شد (' + lines.length + ' مورد)');
  const f = lines[0].split('\u001f');
  ok(f.length === 4, 'قالب هر یادآوری درست است');
  ok(/^09\d{9}$/.test(f[2]), 'شمارهٔ مشتری در یادآوری درست است: ' + f[2]);
  const at = Number(f[1]);
  ok(isFinite(at) && at > Date.now(), 'زمان ارسال در آینده است');
  ok(f[3].indexOf('\u001e') >= 0, 'متن پیامک چندخطی درست کدگذاری شد');
  ok(holder.scheduled === payload, 'یادآوری‌ها دقیقاً به موتور نیتیو تحویل شد');

  d.getElementById('autoSms').checked = false;
  d.getElementById('autoSms').dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(80);
  ok(holder.scheduled === '', 'با خاموش کردن گزینه، یادآوری‌ها لغو شد');

  await wait(1100);
  ok(!!holder.json, 'پشتیبان خودکار روی دستگاه نوشته شد');
  let bundle = null;
  try { bundle = JSON.parse(holder.json); } catch (e) {}
  ok(bundle && bundle.users && bundle.users['09121234567'], 'پشتیبان شامل حساب کاربری است');
  ok(bundle && bundle.session === '09121234567', 'پشتیبان شامل ورود فعلی است');
  ok(bundle && bundle.states && bundle.states['09121234567'] && bundle.states['09121234567'].vehicles.length === 2,
    'پشتیبان شامل دادهٔ خودروها است');
  ok(errs.length === 0, 'بدون خطای اجرایی در صفحه (' + errs.join(' | ') + ')');
  dom.window.close();

  /* ---------- ۲) شبیه‌سازی حذف و نصب دوباره ---------- */
  const holder2 = { json: holder.json };
  const second = makeDom(true, holder2);
  await wait(400);
  const w2 = second.dom.window, d2 = second.dom.window.document;
  ok(d2.getElementById('appRoot').hidden === false, 'بعد از نصب دوباره، بدون ثبت‌نام وارد شد');
  ok(w2.allDueItems().length > 0, 'خودروها و سرویس‌ها از پشتیبان بازگشتند');
  ok(w2.isGold() === true, 'وضعیت نسخهٔ طلایی هم بازگشت');
  ok(second.errs.length === 0, 'بدون خطا در اجرای دوم');
  second.dom.window.close();

  /* ---------- ۳) نسخهٔ وب: صدور و بازگردانی پشتیبان ---------- */
  const web1 = makeDom(false, {});
  await wait(80);
  const ww = web1.dom.window, dd = web1.dom.window.document;
  await register(ww, dd);
  ww.loadSample();
  const exported = JSON.stringify(ww.buildBundle());
  ok(exported.indexOf('"users"') > 0 && exported.indexOf('"states"') > 0, 'پشتیبان وب شامل حساب و داده است');
  web1.dom.window.close();

  const web2 = makeDom(false, {});
  await wait(80);
  const w3 = web2.dom.window, d3 = web2.dom.window.document;
  ok(d3.getElementById('appRoot').hidden === true, 'اجرای تازه وب: صفحهٔ ورود');
  const restored = w3.restoreBundle(exported, false);
  await wait(80);
  ok(restored === true, 'بازگردانی پشتیبان وب موفق بود');
  ok(d3.getElementById('appRoot').hidden === false, 'بعد از بازگردانی، خودکار وارد شد');
  ok(w3.allDueItems().length === 4, 'همهٔ سرویس‌ها بازگردانده شد (' + w3.allDueItems().length + ')');
  web2.dom.window.close();

  /* ---------- ۴) پشتیبان نسخهٔ قبلی (فقط خودروها) ---------- */
  const web3 = makeDom(false, {});
  await wait(80);
  const w4 = web3.dom.window, d4 = web3.dom.window.document;
  await register(w4, d4);
  const legacy = JSON.stringify({ vehicles: [{ id: 'a', model: 'تست', plate: '۱', services: [] }], smsLog: [] });
  ok(w4.restoreBundle(legacy, false) === true, 'پشتیبان قدیمی هم پذیرفته شد');
  ok(d4.getElementById('appRoot').hidden === false, 'بعد از پشتیبان قدیمی برنامه باز ماند');
  web3.dom.window.close();

  /* ---------- ۵) مسیر بومی انتخاب/ذخیرهٔ فایل پشتیبان ---------- */
  const holder3 = {};
  const { dom: domN } = makeDom(true, holder3);
  await wait(80);
  const w5 = domN.window, d5 = domN.window.document;
  let exportedJson = null;
  w5.AndroidSms.exportBackup = (json) => { exportedJson = json; return true; };
  let picked = false;
  w5.AndroidSms.pickBackup = () => { picked = true; return true; };
  await register(w5, d5);
  w5.loadSample();
  d5.getElementById('exportBtn').dispatchEvent(new w5.MouseEvent('click', { bubbles: true }));
  await wait(50);
  ok(!!exportedJson && exportedJson.indexOf('"users"') > 0, 'دریافت پشتیبان در APK فایل کامل را به موتور ذخیره می‌دهد');
  d5.getElementById('importBtn').dispatchEvent(new w5.MouseEvent('click', { bubbles: true }));
  await wait(50);
  ok(picked === true, 'بازگردانی در APK پنجرهٔ انتخاب فایل را باز می‌کند');

  // همان مسیری که کد نیتیو بعد از انتخاب فایل صدا می‌زند
  w5.__restoreFromNative(exportedJson);
  await wait(80);
  ok(w5.allDueItems().length === 4, 'بازگردانی از فایل انتخاب‌شده کار کرد (' + w5.allDueItems().length + ')');
  domN.window.close();

  /* ---------- ۶) بازیابی خودکار بعد از نصب دوباره با یک اجازه ---------- */
  const holder6 = { noPermit: true, json: exportedJson };
  const six = makeDom(true, holder6);
  await wait(150);
  const w6 = six.dom.window, d6 = six.dom.window.document;
  ok(d6.getElementById('appRoot').hidden === true, 'بدون اجازه: صفحهٔ ورود نمایش داده می‌شود');
  ok(d6.getElementById('restoreCard').hidden === false, 'دکمهٔ بازیابی خودکار روی صفحهٔ ورود دیده می‌شود');
  d6.getElementById('autoRestoreBtn').dispatchEvent(new w6.MouseEvent('click', { bubbles: true }));
  await wait(60);
  ok(holder6.requested === true, 'با زدن دکمه، اجازهٔ خواندن عکس‌ها از گوشی خواسته می‌شود');
  holder6.noPermit = false;
  if (w6.__mediaPerm) w6.__mediaPerm(true);
  await wait(150);
  ok(d6.getElementById('appRoot').hidden === false, 'بعد از اجازه، برنامه خودکار وارد شد');
  ok(w6.allDueItems().length === 4, 'همهٔ داده‌ها بازیابی شد (' + w6.allDueItems().length + ')');
  six.dom.window.close();

  console.log(problems.length ? '\nFAILED: ' + problems.length + ' مورد' : '\nALL CHECKS PASSED');
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error('TEST ERROR', e); process.exit(1); });

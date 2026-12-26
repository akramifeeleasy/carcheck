// بررسی تب اطلاع‌رسانی: انتخاب «ارسال گروهی» باید پیام‌رسان را با همهٔ شماره‌ها یک‌جا باز کند
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const file = path.join(__dirname, "..", "files", "index.html");
const html = fs.readFileSync(file, "utf8");

const calls = { group: [], each: [] };
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://carcheck.test/",
  pretendToBeVisual: true,
  beforeParse: function (w) {
    w.AndroidSms = {
      isNative: function () { return true; },
      hasStore: function () { return true; },
      send: function (phone, msg) { calls.each.push(phone + "|" + msg); return "ok"; },
      openGroup: function (phones, msg) { calls.group.push(phones + "|" + msg); return "ok"; },
      saveBackup: function () { return true; },
      loadBackup: function () { return ""; },
      saveDailyBackup: function () { return true; },
      autoRestore: function () { return ""; },
      scheduleReminders: function () {},
      cancelReminders: function () {},
      requestMediaPermission: function () {}
    };
  }
});
const w = dom.window;
const d = w.document;

let fails = 0;
function ok(name, cond, extra) {
  if (cond) console.log("PASS  " + name);
  else { fails++; console.log("FAIL  " + name + (extra ? "  → " + extra : "")); }
}

w.addEventListener("load", function () {
  try {
    w.eval(`
      localStorage.setItem("carcheck.users", JSON.stringify({ "09121234567": { phone: "09121234567", createdAt: new Date().toISOString() } }));
      startSession("09121234567");
      state.plan = "golden";
      state.license = { phone: currentUser, code: normalizeCode("CC-7986-894B-70C1") };
      state.shopName = "اتوسرویس مهر";
      state.cardNumber = "6037701234567890";
      state.shaba = "IR120170000000123456789012";
      state.senderLine = "09121234567";
      state.vehicles = [
        { id: "v1", model: "پژو ۲۰۶", plate: "۱۲ ب ۳۴۵", owner: "علی", phone: "09121112233", km: 90000, services: [], createdAt: new Date().toISOString() },
        { id: "v2", model: "سمند", plate: "۴۳ ج ۲۲۲", owner: "رضا", phone: "09354445566", km: 120000, services: [], createdAt: new Date().toISOString() },
        { id: "v3", model: "تیبا", plate: "۱۱ د ۹۹۹", owner: "حسن", phone: "09121112233", km: 5000, services: [], createdAt: new Date().toISOString() },
        { id: "v4", model: "پارس", plate: "۵۵ ه ۱۱۱", owner: "بی‌شماره", phone: "", km: 1000, services: [], createdAt: new Date().toISOString() }
      ];
      saveState();
      renderAll();
      switchTab("broadcast");
    `);

    ok("تب اطلاع‌رسانی فعال شد", d.getElementById("tab-broadcast").hidden === false);
    ok("۲ شمارهٔ یکتا شناسایی شد", w.eval("broadcastPhones().length") === 2,
      String(w.eval("broadcastPhones().join(',')")));

    d.getElementById("broadcastBody").value = "کارگاه از ۱۵ ماه تعطیل است.";
    d.getElementById("broadcastSend").dispatchEvent(new w.Event("click"));

    const groupBtn = d.getElementById("bcastGroup");
    const eachBtn = d.getElementById("bcastEach");
    ok("پنجرهٔ تأیید دو گزینهٔ ارسال دارد", !!groupBtn && !!eachBtn);
    ok("گزینهٔ گروهی متن درست دارد", groupBtn && groupBtn.textContent.indexOf("گروهی") !== -1,
      groupBtn && groupBtn.textContent);

    groupBtn.dispatchEvent(new w.Event("click"));
    ok("ارسال گروهی یک‌بار صدا زده شد", calls.group.length === 1, JSON.stringify(calls.group));
    const parts = String(calls.group[0] || "").split("|");
    ok("همهٔ شماره‌ها در یک درخواست رفتند", parts[0] === "09121112233;09354445566", parts[0]);
    ok("شماره‌ها با نقطه‌ویرگول جدا شده‌اند", String(parts[0]).split(";").length === 2, parts[0]);
    ok("ارقام دو شماره به هم نچسبیده", String(parts[0]).indexOf("091211122330935") === -1, parts[0]);
    const expected = w.eval("broadcastOutgoing('کارگاه از ۱۵ ماه تعطیل است.')");
    ok("مشخصات کارگاه به انتهای پیام اضافه شد", parts[1] === expected,
      JSON.stringify(parts[1]));
    ok("نام کارگاه در پیام هست", String(parts[1]).indexOf("اتوسرویس مهر") !== -1, parts[1]);
    ok("شمارهٔ تماس هم هست", String(parts[1]).indexOf("تماس: 09121234567") !== -1, parts[1]);
    ok("شمارهٔ کارت در پیام نیامده", String(parts[1]).indexOf("کارت") === -1, parts[1]);
    ok("شبا در پیام نیامده", String(parts[1]).indexOf("IR12017") === -1, parts[1]);
    ok("متن نوشته‌شده بالای مشخصات مانده", String(parts[1]).indexOf("کارگاه از ۱۵ ماه تعطیل است.") === 0, parts[1]);
    ok("هیچ پیامک تک‌به‌تکی فرستاده نشد", calls.each.length === 0, JSON.stringify(calls.each));
    ok("پنجره بسته شد", !d.getElementById("bcastGroup"));

    // مسیر دوم: ارسال تک‌تک همچنان کار می‌کند (ارسال‌ها با فاصله انجام می‌شوند)
    d.getElementById("broadcastSend").dispatchEvent(new w.Event("click"));
    d.getElementById("bcastEach").dispatchEvent(new w.Event("click"));
    setTimeout(function () {
      try {
        ok("گزینهٔ تک‌تک هر شماره را جدا می‌فرستد", calls.each.length === 2, JSON.stringify(calls.each));
        ok("در حالت تک‌تک ارسال گروهی تکرار نشد", calls.group.length === 1, JSON.stringify(calls.group));

        // هر دو نسخه امکانات تعمیرگاهی دارند؛ تفاوت فقط در تعداد خودرو است
        const tabBtn = d.querySelector('.tab[data-tab="broadcast"]');
        ok("در نسخهٔ طلایی تب دیده می‌شود", tabBtn.hidden === false);
        w.eval('state.plan = "standard"; saveState(); renderAll();');
        ok("در نسخهٔ استاندارد هم تب دیده می‌شود", tabBtn.hidden === false, String(tabBtn.hidden));
        w.eval('switchTab("broadcast")');
        ok("در نسخهٔ استاندارد تب اطلاع‌رسانی باز می‌شود",
          d.getElementById("tab-broadcast").hidden === false && w.eval("activeTab") === "broadcast",
          w.eval("activeTab"));
        w.eval('state.plan = "golden"; saveState(); renderAll();');
        ok("با برگشتن طلایی دوباره دیده می‌شود", tabBtn.hidden === false);
      } catch (e) {
        fails++;
        console.log("ERROR " + (e && e.stack || e));
      }
      done();
    }, 1600);
  } catch (e) {
    fails++;
    console.log("ERROR " + (e && e.stack || e));
    done();
  }
});

function done() {
  console.log(fails ? "\n" + fails + " تست ناموفق" : "\nهمهٔ تست‌ها موفق");
  process.exitCode = fails ? 1 : 0;
}

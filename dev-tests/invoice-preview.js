// بررسی جریان ثبت سرویس چندتایی → نمایش پیش‌نمایش فاکتور در همان لحظه
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const file = path.join(__dirname, "..", "files", "index.html");
const html = fs.readFileSync(file, "utf8");
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://carcheck.test/", pretendToBeVisual: true });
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
      state.shopName = "مکانیکی تست";
      state.cardNumber = "6037701234567890";
      state.senderLine = "09121234567";
      state.vehicles = [{ id: "v1", model: "پژو ۲۰۶", plate: "۱۲ ب ۳۴۵", owner: "علی رضایی", phone: "09121112233", km: 90000, services: [], createdAt: new Date().toISOString() }];
      saveState();
      renderAll();
    `);

    const gold = w.eval("isGold()");
    ok("نسخهٔ طلایی فعال است", gold === true, String(gold));

    // باز کردن فرم ثبت سرویس
    w.eval("openServiceForm('v1')");
    ok("فرم ثبت سرویس باز شد", !!d.getElementById("sType"));

    function pick(label) {
      const sel = d.getElementById("sType");
      const opt = Array.prototype.find.call(sel.options, function (o) { return o.textContent === label; });
      sel.value = opt.value;
      sel.dispatchEvent(new w.Event("change"));
      d.getElementById("sCost").value = "۴۵۰۰۰۰"; // ارقام فارسی، مثل تایپ با کیبورد فارسی
      d.getElementById("sNote").value = "یادداشت " + label;
    }

    pick("روغن موتور");
    d.getElementById("svcMore").dispatchEvent(new w.Event("click"));
    ok("سرویس اول به لیست مراجعه اضافه شد", d.getElementById("svcStaged").hidden === false);

    pick("فیلتر روغن");
    d.getElementById("saveService").dispatchEvent(new w.Event("click"));

    const svcs = w.eval("state.vehicles[0].services.length + '|' + state.vehicles[0].services.map(function(s){return s.batchId;}).join(',')");
    ok("دو سرویس جداگانه ذخیره شد", svcs.indexOf("2|") === 0, svcs);

    const bodyEl = d.getElementById("smsBody");
    ok("پیش‌نمایش فاکتور بلافاصله باز شد", !!bodyEl);
    const body = bodyEl ? bodyEl.value : "";

    const need = [
      "فاکتور سرویس — مکانیکی تست",
      "مشتری: علی رضایی",
      "خودرو: پژو ۲۰۶",
      "سرویس: روغن موتور",
      "سرویس: فیلتر روغن",
      "تاریخ:",
      "کیلومتر:",
      "مبلغ:",
      "توضیح: یادداشت روغن موتور",
      "توضیح: یادداشت فیلتر روغن",
      "شماره کارت:",
      "تماس: 09121234567"
    ];
    need.forEach(function (n) { ok("متن فاکتور شامل «" + n + "»", body.indexOf(n) !== -1); });

    const lines = body.split("\n").filter(function (l) { return l.trim(); });
    ok("جمع کل در انتهای پیامک است", lines[lines.length - 1].indexOf("جمع کل:") === 0, lines[lines.length - 1]);
    ok("جمع کل = مجموع مبلغ‌ها (۹۰۰٫۰۰۰ تومان)", lines[lines.length - 1].indexOf("۹۰۰") !== -1, lines[lines.length - 1]);
    ok("عنوان پنجره فاکتور ۲ سرویسی است", d.getElementById("modalTitle").textContent.indexOf("۲ سرویس") !== -1, d.getElementById("modalTitle").textContent);

    // سرویس تکی باید دقیقاً قالب قبلی را داشته باشد
    const single = w.eval(`buildInvoice(state.vehicles[0], [state.vehicles[0].services[0]])`);
    const sLines = single.split("\n").filter(function (l) { return l.trim(); });
    ok("فاکتور تک‌سرویس بدون سربرگ سرویس شماره‌دار", single.indexOf("— سرویس") === -1);
    ok("فاکتور تک‌سرویس بدون جمع کل", single.indexOf("جمع کل") === -1);
    ok("ترتیب تک‌سرویس مثل قبل", sLines[3].indexOf("سرویس:") === 0 && sLines[4].indexOf("تاریخ:") === 0, sLines.slice(3, 6).join(" / "));
    ok("ساختار چندسرویسی هم بدون سربرگ اضافه", body.indexOf("— سرویس") === -1);
    ok("مبلغ با ارقام فارسی درست خوانده شد", body.indexOf("مبلغ: ۴۵۰٫۰۰۰ تومان") !== -1, body.split("\n").filter(function (l) { return l.indexOf("مبلغ") === 0; }).join(" / "));
    ok("هزینه در داده هم درست ذخیره شد", w.eval("state.vehicles[0].services[0].cost") === 450000, String(w.eval("state.vehicles[0].services[0].cost")));

    // ثبت تازه بدون مبلغ: باید باز هم مرحلهٔ فاکتور و پیش‌نمایش باز شود
    w.eval("closeModal(); openServiceForm('v1')");
    const sel2 = d.getElementById("sType");
    const opt2 = Array.prototype.find.call(sel2.options, function (o) { return o.textContent === "فیلتر هوا"; });
    sel2.value = opt2.value;
    sel2.dispatchEvent(new w.Event("change"));
    d.getElementById("sCost").value = "";
    d.getElementById("saveService").dispatchEvent(new w.Event("click"));
    const body2El = d.getElementById("smsBody");
    ok("بدون مبلغ هم مرحلهٔ فاکتور باز می‌شود", !!body2El);
    const body2 = body2El ? body2El.value : "";
    ok("مبلغ توافقی درج می‌شود", body2.indexOf("مبلغ: توافقی") !== -1);

    console.log(fails ? "\n" + fails + " تست ناموفق" : "\nهمهٔ تست‌ها موفق");
    process.exit(fails ? 1 : 0);
  } catch (e) {
    console.log("ERROR", e && e.stack || e);
    process.exit(1);
  }
});

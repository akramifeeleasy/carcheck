const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(path.join(__dirname, "..", "files", "index.html"), "utf8");

const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://carcheck.test/" });
const w = dom.window, d = w.document;

w.addEventListener("load", function () {
  w.eval(`
    localStorage.setItem("carcheck.users", JSON.stringify({ "09121234567": { phone: "09121234567", createdAt: new Date().toISOString() } }));
    startSession("09121234567");
    state.plan = "golden";
    state.license = { phone: currentUser, code: normalizeCode("CC-7986-894B-70C1") };
    state.shopName = "مکانیکی تست";
    state.vehicles = [{ id: "v1", model: "پژو", plate: "12 ب 345", owner: "علی", phone: "09121112233", km: 1000, services: [], createdAt: new Date().toISOString() }];
    saveState(); renderAll();
  `);

  function add(type, cost, more) {
    w.eval("if(!document.getElementById('sType')) openServiceForm('v1')");
    const sel = d.getElementById("sType");
    const opt = Array.prototype.find.call(sel.options, function (o) { return o.textContent === type; });
    sel.value = opt.value;
    sel.dispatchEvent(new w.Event("change"));
    d.getElementById("sCost").value = cost;
    (more ? d.getElementById("svcMore") : d.getElementById("saveService")).dispatchEvent(new w.Event("click"));
  }

  const forms = ["۴۵۰۰۰۰", "450000", "۴۵۰,۰۰۰", "۴۵۰٬۰۰۰", "450,000", "۴۵۰ ۰۰۰ تومان"];
  forms.forEach(function (f) {
    w.eval("if(document.getElementById('sCost')) closeModal(); if(state.vehicles[0].services.length){state.vehicles[0].services=[];saveState();}");
    add("روغن موتور", f, true);
    add("تنظیم موتور", "۲۰۰۰۰۰", false);
    const body = d.getElementById("smsBody") ? d.getElementById("smsBody").value : "(no modal)";
    const malas = body.split("\n").filter(function (l) { return l.indexOf("مبلغ:") === 0; });
    const total = body.split("\n").filter(function (l) { return l.indexOf("جمع کل:") === 0; });
    console.log("FORM " + JSON.stringify(f) + "  =>  " + malas.join(" | ") + "   [" + total.join("") + "]");
  });

  // بررسی صریح توابع
  console.log("latinDigits('۴۵۰٬۰۰۰') =", w.eval("latinDigits('۴۵۰٬۰۰۰')"));
  console.log("collect path cost =", w.eval("Number(latinDigits('۴۵۰٬۰۰۰').replace(/[^0-9]/g,''))"));
  process.exit(0);
});

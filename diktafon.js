(() => {
const $ = (id) => document.getElementById(id);
const RATE = 16000, FRAME = 320, FPS = RATE / FRAME;

/* ---------- úložiště: zvuk zvlášť, ať seznamy nenačítají desítky MB ---------- */
const dbp = new Promise((ok, no) => {
  const r = indexedDB.open("nexivo-diktafon", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("recs", { keyPath: "id" });
    r.result.createObjectStore("segs", { keyPath: ["rec", "n"] });
    r.result.createObjectStore("pcm");
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(stores, mode, fn) {
  const db = await dbp;
  return new Promise((ok, no) => {
    const t = db.transaction(stores, mode);
    const q = fn((s) => t.objectStore(s));
    t.oncomplete = () => ok(q && q.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
const segRange = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);
const putRec = (r) => tx(["recs"], "readwrite", (s) => s("recs").put(r));
const putSeg = (g) => tx(["segs"], "readwrite", (s) => s("segs").put(g));
const segsOf = (id) => tx(["segs"], "readonly", (s) => s("segs").getAll(segRange(id)));

let recs = [], open = null, live = null, tab = "text";

/* ---------- dělení řeči na úseky, dlouhé ticho se zahazuje ---------- */
class Segmenter {
  constructor(rec, n) {
    Object.assign(this, { rec, n, pre: [], mins: [], bucket: 1, bn: 0, ema: 0, active: false, title: false, quiet: 0, writes: Promise.resolve(), error: null });
    this.fresh();
  }
  fresh() { this.frames = []; this.voiced = 0; this.saved = 0; }
  push(f) {
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    const rms = Math.sqrt(sum / f.length) / 32768;
    this.ema = this.ema * .7 + rms * .3;
    this.bucket = Math.min(this.bucket, this.ema);
    if (++this.bn >= FPS) { this.mins.push(this.bucket); if (this.mins.length > 10) this.mins.shift(); this.bucket = 1; this.bn = 0; }
    // Práh se odvíjí od nejtiššího místa posledních 10 s; strop zajišťuje, že v hluku raději uložíme vše.
    const floor = Math.min(this.bucket, ...this.mins);
    const voice = this.ema > Math.min(.03, Math.max(.0025, floor * 1.8));
    this.level = rms;
    if (voice) {
      this.quiet = 0;
      if (!this.active) { this.active = true; this.frames.push(...this.pre); this.pre = []; }
      this.voiced++;
    } else this.quiet++;
    if (this.active) {
      this.frames.push(f);
      if (this.quiet > 1.5 * FPS) {
        this.active = false;
        // Název kapitoly je to, co zazní mezi klepnutím a první pauzou.
        if (this.title) { this.close(); return; }
      }
    } else { this.pre.push(f); if (this.pre.length > .5 * FPS) this.pre.shift(); }

    const len = this.frames.length;
    if (len >= 90 * FPS || (!this.active && ((len >= 25 * FPS) || (len && this.quiet > 6 * FPS)))) this.close();
    else if (len - this.saved >= 5 * FPS) this.store(false);
  }
  chapter() { if (!this.title) this.close(); this.title = true; this.active = false; }
  store(closed) {
    this.saved = this.frames.length;
    const { rec, n, title } = this, key = [rec, n];
    if (closed && this.voiced < 10) {
      this.write((s) => { s("segs").delete(key); s("pcm").delete(key); });
      return false;
    }
    const pcm = new Int16Array(this.frames.length * FRAME);
    this.frames.forEach((f, i) => pcm.set(f, i * FRAME));
    this.write((s) => {
      s("segs").put({ rec, n, closed, title, dur: pcm.length / RATE, text: null });
      s("pcm").put(pcm.buffer, key);
    });
    return true;
  }
  write(fn) {
    this.writes = this.writes.then(() => tx(["segs", "pcm"], "readwrite", (s) => { fn(s); }))
      .then(() => { this.error = null; }, (e) => { this.error = e; });
  }
  close() {
    if (this.frames.length && this.store(true)) {
      this.n++; this.writes.then(work);
      if (this.title) { this.title = false; if (this.onTitle) this.onTitle(); }
    }
    this.fresh();
  }
  async end() { this.close(); await this.writes; if (this.error) throw this.error; }
}

/* ---------- mikrofon ---------- */
const WORKLET = `registerProcessor("cap",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.i=0}
process(a){const c=a[0][0];if(c)for(const v of c){this.b[this.i++]=v;if(this.i===2048){this.port.postMessage(this.b.slice());this.i=0}}return true}})`;

class Mic {
  constructor(onFrame) { this.onFrame = onFrame; this.last = 0; }
  async start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = this.ctx = new AC();
    ctx.resume().catch(() => {});
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    if (this.ctx !== ctx) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    if (this.ctx !== ctx) return;
    const node = new AudioWorkletNode(ctx, "cap"), mute = ctx.createGain();
    mute.gain.value = 0;
    this.src = ctx.createMediaStreamSource(stream);
    this.src.connect(node).connect(mute).connect(ctx.destination);
    const step = ctx.sampleRate / RATE;
    let acc = 0, cnt = 0, pos = 0, frame = new Int16Array(FRAME), fi = 0;
    node.port.onmessage = ({ data }) => {
      if (this.ctx !== ctx) return;
      this.last = Date.now();
      for (const v of data) {
        acc += v; cnt++; pos++;
        while (pos >= step) {
          pos -= step;
          const m = Math.max(-1, Math.min(1, cnt ? acc / cnt : v));
          acc = 0; cnt = 0;
          frame[fi++] = m * 32767;
          if (fi === FRAME) { this.onFrame(frame); frame = new Int16Array(FRAME); fi = 0; }
        }
      }
    };
    await ctx.resume();
    this.last = Date.now();
  }
  get muted() { const t = this.stream && this.stream.getAudioTracks()[0]; return !t || t.muted || t.readyState !== "live"; }
  stop() {
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = this.stream = null;
  }
}

/* ---------- nahrávání ---------- */
let wake = null;
async function keepAwake() {
  try {
    if (!live || document.hidden || (wake && !wake.released)) return;
    wake = await navigator.wakeLock.request("screen");
  } catch { wake = null; }
}
document.addEventListener("visibilitychange", keepAwake);

async function begin(rec, chapter) {
  if (live) return;
  const me = live = { rec, started: Date.now(), lost: 0, restarting: false };
  $("rec").hidden = false;
  $("state").textContent = "Zapínám mikrofon";
  $("sub").textContent = "Pokud se telefon zeptá, povolte přístup k mikrofonu.";
  const mic = me.mic = new Mic((f) => { if (me.seg && Date.now() > (me.deaf || 0)) me.seg.push(f); });
  try {
    if (!navigator.mediaDevices) throw new Error("nomic");
    const starting = mic.start();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (rec) {
      const old = await segsOf(rec.id);
      me.seg = new Segmenter(rec.id, old.length ? old[old.length - 1].n + 1 : 0);
    } else {
      me.rec = await newRec();
      me.isNew = true;
      me.seg = new Segmenter(me.rec.id, 0);
    }
    me.seg.onTitle = () => { if (live === me) { me.titled = Date.now(); beep(me); } };
    me.from = me.seg.n;
    if (chapter) me.seg.chapter();
    await starting;
  } catch (e) {
    mic.stop();
    if (live === me) { live = null; $("rec").hidden = true; }
    if (me.isNew) await removeRec(me.rec);
    const text = e.name === "NotAllowedError"
      ? "Mikrofon není povolený. V Safari klepněte vedle adresy na nastavení stránky a u mikrofonu zvolte Povolit."
      : "Mikrofon se nepodařilo spustit. Zkontrolujte, že ho nepoužívá jiná aplikace, a zkuste to znovu.";
    if (rec) fail(text); else homeMsg(text);
    return;
  }
  if (live !== me) return;
  me.started = Date.now();
  keepAwake();
  me.timer = setInterval(() => tick(me), 100);
}

function beep(me) {
  const ctx = me.mic.ctx;
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = 880; g.gain.value = .25;
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + .15);
  me.deaf = Date.now() + 250;
}

const hist = Array(21).fill(0);
$("bars").innerHTML = "<i></i>".repeat(hist.length);
const clock = (s) => {
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
const set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };

function tick(me) {
  if (live !== me) return;
  const now = Date.now(), gap = now - me.mic.last;
  const dead = gap > 3000 || me.mic.muted;
  if (dead) {
    if (!me.deadSince) me.deadSince = Math.min(now, me.mic.last + 1);
    if (gap > 3000 && !me.restarting && now - (me.tried || 0) > 3000) {
      me.restarting = true; me.tried = now;
      me.mic.stop();
      if (!me.said && window.speechSynthesis) {
        me.said = true;
        const u = new SpeechSynthesisUtterance("Nahrávání se přerušilo.");
        u.lang = "cs-CZ"; speechSynthesis.speak(u);
      }
      const mic = me.mic;
      mic.start().catch(() => mic.stop()).finally(() => { me.restarting = false; if (live !== me) mic.stop(); });
    }
  } else if (me.deadSince) {
    me.lost += now - me.deadSince; me.deadSince = 0; me.said = false;
  }
  const storageBad = me.seg.error;
  $("rec").className = dead || storageBad ? "bad" : me.seg.active ? "" : "pause";
  set("time", clock((now - me.started - me.lost - (me.deadSince ? now - me.deadSince : 0)) / 1000));
  set("state", storageBad ? "Zvuk se neukládá" : dead ? "Mikrofon neběží" : me.seg.title ? "Řekněte název kapitoly" : now - me.titled < 5000 ? "Název mám, pokračujte" : me.seg.active ? "Poslouchám" : "Čekám, až budete mluvit");
  set("sub", storageBad ? "V telefonu nejspíš došlo místo. Zastavte nahrávání a uvolněte ho."
    : dead ? "Zkouším ho znovu zapnout. Bezpečně zastavte a podívejte se na telefon."
    : me.seg.title ? "Po názvu chvíli počkejte. Až pípnu, mluvte dál."
    : me.lost > 3000 ? `Nahrávání mezitím ${clock(me.lost / 1000)} stálo. Teď zase běží.`
    : navigator.onLine ? "Nahrávání běží i při dlouhé pauze." : "Bez signálu. Nahrávám dál a text se dopíše později.");
  hist.push(dead ? 0 : me.seg.level || 0); hist.shift();
  [...$("bars").children].forEach((b, i) => { b.style.transform = `scaleY(${Math.min(1, .05 + Math.sqrt(hist[i]) * 1.8)})`; });
}

async function finish() {
  const me = live;
  if (!me) return;
  live = null;
  clearInterval(me.timer);
  me.mic.stop();
  if (wake) { wake.release().catch(() => {}); wake = null; }
  $("rec").hidden = true;
  let bad = null;
  if (me.seg) await me.seg.end().catch((e) => { bad = e; });
  if (!me.rec) return;
  if (me.seg && me.seg.n > me.from) await queueMail(me.rec);
  await show(me.rec);
  if (bad) fail("Poslední část zvuku se nepodařilo uložit. V zařízení nejspíš došlo místo.");
  work();
}

/* ---------- převod na text ---------- */
class Api extends Error { constructor(status, m) { super(m); this.status = status; } }
async function api(akce, body, type) {
  let r;
  try {
    r = await fetch("/api/diktafon?akce=" + akce, {
      method: "POST", body,
      headers: { "Content-Type": type || "application/json", "X-Kod": encodeURIComponent(localStorage.getItem("diktafon-kod") || "") }
    });
  } catch { throw new Api(0, "Nejste připojeni k internetu. Převod se dokončí, až se připojení vrátí."); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Api(r.status, out.error || "Služba teď neodpovídá.");
  return out;
}

function wav(buf) {
  const v = new DataView(new ArrayBuffer(44)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + buf.byteLength, true); w(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, buf.byteLength, true);
  return new Blob([v, buf], { type: "audio/wav" });
}

let working = false, again = false, retry = 0, retryTimer = 0, problem = "";
async function work() {
  if (working) { again = true; return; }
  working = true; clearTimeout(retryTimer);
  try {
    do {
      again = false;
      for (const rec of [...recs]) await convert(rec);
      for (const rec of [...recs]) await sendMail(rec);
    } while (again);
    problem = ""; retry = 0;
  } catch (e) {
    problem = e.message;
    if (e.status === 401) { localStorage.removeItem("diktafon-kod"); if (!live) gate(e.message); }
    else if (e.status !== 501) {
      retry = Math.min(retry + 1, 6);
      retryTimer = setTimeout(work, 5000 * 2 ** (retry - 1));
    }
  }
  working = false;
  paint();
  if (again && !problem) work();
}
window.addEventListener("online", () => { retry = 0; work(); });

const gone = (rec) => !recs.includes(rec);
async function convert(rec) {
  for (const g of await segsOf(rec.id)) {
    if (!g.closed || g.text !== null) continue;
    const pcm = await tx(["pcm"], "readonly", (s) => s("pcm").get([g.rec, g.n]));
    paint();
    const { text } = await api("prepis", wav(pcm), "application/octet-stream");
    if (gone(rec)) return;
    g.text = text;
    await putSeg(g);
    paint();
  }
  for (;;) {
    const todo = (await segsOf(rec.id)).filter((g) => g.n >= rec.edited);
    const ready = [];
    for (const g of todo) { if (g.text === null) break; ready.push(g); }
    if (!ready.length) return;
    let chars = 0, take = [];
    for (const g of ready) { if (take.length && chars + g.text.length > 6000) break; take.push(g); chars += g.text.length; }
    const recording = live && live.rec === rec || rec.importing;
    // Za jízdy upravujeme jen plné dávky, zbytek až po zastavení, aby AI měla celé myšlenky.
    if (recording && take.length === ready.length) return;
    const prepis = take.map((g) => g.title ? `[NOVÁ KAPITOLA: ${g.text}]` : g.text).join("\n").trim(), gen = rec.gen;
    let text = "";
    if (prepis) {
      rec.busy = true; paint();
      try { ({ text } = await api("uprava", JSON.stringify({ prepis, predchozi: rec.clean.slice(-1500) }))); }
      finally { rec.busy = false; }
    }
    if (gone(rec)) return;
    if (rec.gen !== gen) continue;
    if (text) rec.clean = (rec.clean.trimEnd() + "\n\n" + text).trimStart();
    rec.edited = take[take.length - 1].n + 1;
    await saveRec(rec);
    if (open === rec) fillText();
  }
}

/* ---------- dokument a mail ---------- */
const mailTo = () => localStorage.getItem("diktafon-mail") || "";
const makeDoc = (rec) => buildDocx(rec.name.trim() || "Bez názvu", parse(rec.clean).map((c, i) => ({ title: c.h ? label(c, i) : "", body: c.body })));
const toBase64 = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.split(",")[1]); r.onerror = () => no(r.error);
  r.readAsDataURL(blob);
});
async function queueMail(rec) {
  rec.mail = Date.now() + "-" + Math.random().toString(36).slice(2, 10);
  rec.mailErr = ""; rec.sent = null;
  await saveRec(rec);
}
async function sendMail(rec) {
  const to = mailTo(), key = rec.mail;
  if (!key || !to || gone(rec) || rec.importing || (live && live.rec === rec)) return;
  if ((await segsOf(rec.id)).some((g) => g.n >= rec.edited)) return;
  if (rec.clean.trim()) {
    rec.mailing = true; paint();
    try {
      await api("mail", JSON.stringify({ komu: to, nazev: rec.name, klic: key, dokument: await toBase64(makeDoc(rec)) }));
      rec.sent = to;
    } catch (e) {
      // Výpadek spojení a 5xx zkoušíme znovu; ostatní chyby čekají na člověka.
      if (!e.status || e.status === 502 || e.status === 401) throw e;
      rec.mailErr = e.message;
    } finally { rec.mailing = false; }
  }
  if (gone(rec)) return;
  if (rec.mail === key) rec.mail = null;
  await saveRec(rec);
  paint();
}

/* ---------- nahrávky ---------- */
const saveRec = (r) => putRec({ id: r.id, name: r.name, created: r.created, clean: r.clean, prev: r.prev, edited: r.edited, mail: r.mail || null, sent: r.sent || null });
const upgrade = (r) => Object.assign(r, { gen: 0, busy: false });
async function newRec(name) {
  const d = new Date();
  const r = upgrade({ id: d.getTime() + "-" + Math.random().toString(36).slice(2, 8), created: d.getTime(), clean: "", prev: null, edited: 0,
    name: name || "Nahrávka " + d.toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" }) });
  recs.unshift(r);
  await saveRec(r);
  return r;
}
async function removeRec(r) {
  recs = recs.filter((x) => x !== r);
  await tx(["recs", "segs", "pcm"], "readwrite", (s) => { s("recs").delete(r.id); s("segs").delete(segRange(r.id)); s("pcm").delete(segRange(r.id)); });
}

async function importFile(file) {
  homeMsg("Načítám nahrávku. U dlouhé to chvíli trvá.");
  let rec, seg;
  try {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const buf = await new OC(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
    rec = await newRec(file.name.replace(/\.[^.]+$/, "").slice(0, 120));
    rec.importing = true;
    seg = new Segmenter(rec.id, 0);
    const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
    for (let o = 0, k = 0; o < buf.length; o += FRAME) {
      const f = new Int16Array(FRAME);
      for (let i = 0; i < FRAME && o + i < buf.length; i++) {
        let v = 0;
        for (const c of chans) v += c[o + i];
        f[i] = Math.max(-1, Math.min(1, v / chans.length)) * 32767;
      }
      seg.push(f);
      if (++k % 1500 === 0) await seg.writes;
    }
    await seg.end();
    rec.importing = false;
    if (seg.n) await queueMail(rec);
    homeMsg("");
    await show(rec);
    work();
  } catch (e) {
    if (rec) await removeRec(rec);
    homeMsg(rec ? "Nahrávku se nepodařilo uložit. V zařízení nejspíš došlo místo." : "Tento soubor nejde přehrát. Zkuste MP3, M4A nebo WAV.");
  }
}

/* ---------- obrazovky ---------- */
function screen(id) { for (const s of ["gate", "home", "detail"]) $(s).hidden = s !== id; window.scrollTo(0, 0); }
function gate(msg) { open = null; screen("gate"); $("gateErr").textContent = msg || ""; }
function homeMsg(t) { $("homeMsg").textContent = t; $("homeMsg").hidden = !t; }
function fail(t) { $("err").textContent = t || ""; $("err").hidden = !t; }
const words = (t) => (t.match(/\S+/g) || []).length;
const wordy = (n) => `${n.toLocaleString("cs-CZ")} ${n === 1 ? "slovo" : n > 1 && n < 5 ? "slova" : "slov"}`;

function mailForm(where) {
  if (where === "home") $("homeMsg").before($("mail")); else $(where).append($("mail"));
  $("to").value = mailTo();
}
function home() {
  mailForm("home");
  open = null; stopAudio(); screen("home");
  $("list").replaceChildren(...recs.map((r) => {
    const li = document.createElement("li"), b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("small");
    n.textContent = r.name || "Bez názvu"; s.textContent = wordy(words(plain(r.clean)));
    b.append(n, s); b.onclick = () => show(r); li.append(b);
    return li;
  }));
}
async function show(rec) {
  open = rec; screen("detail"); fail(""); resetDel();
  $("name").value = rec.name;
  mailForm("home");
  pick("text"); fillText();
  await paint();
}
/* Kapitoly drží jeden text, název kapitoly je řádek začínající znakem #. */
function parse(t) {
  const out = [{ h: false, title: "", body: "" }];
  for (const line of t.split("\n")) {
    const m = /^#(?: (.*))?$/.exec(line);
    if (m) out.push({ h: true, title: (m[1] || "").trim(), body: "" });
    else out[out.length - 1].body += line + "\n";
  }
  for (const c of out) c.body = c.body.trim();
  if (out.length > 1 && !out[0].body) out.shift();
  return out;
}
const join = (cs) => cs.map((c) => (c.h ? `# ${c.title}\n\n` : "") + c.body).join("\n\n").trim();
const label = (c, i) => c.title || `Kapitola ${i + 1}`;
const plain = (t) => { const cs = parse(t); return cs.map((c, i) => (c.h ? label(c, i) + "\n\n" : "") + c.body).join("\n\n\n").trim(); };
function grow(t) { const y = window.scrollY; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; window.scrollTo(0, y); }
const growAll = () => $("text").querySelectorAll("textarea").forEach(grow);
function toc(cs) {
  $("toc").hidden = tab !== "text" || cs.length < 2;
  $("toc").replaceChildren(...cs.map((c, i) => {
    const b = document.createElement("button");
    b.textContent = label(c, i);
    b.onclick = () => $("text").children[i].scrollIntoView({ behavior: "smooth" });
    return b;
  }));
}
function fillText() {
  const rec = open, cs = parse(rec.clean), box = $("text"), was = document.activeElement;
  const at = box.contains(was) && was.dataset.i ? [was.tagName, was.dataset.i, was.selectionStart, was.selectionEnd] : null;
  const changed = () => { rec.clean = join(cs); later(rec); };
  box.replaceChildren(...cs.map((c, i) => {
    const el = document.createElement("section"), h = document.createElement("input"), t = document.createElement("textarea");
    h.value = c.title; h.dataset.i = t.dataset.i = i;
    h.placeholder = c.h ? `Kapitola ${i + 1}` : "Název kapitoly";
    h.setAttribute("aria-label", `Název kapitoly ${i + 1}`);
    h.oninput = () => { c.title = h.value; if (c.title) c.h = true; toc(cs); changed(); };
    t.value = c.body;
    t.placeholder = "Text se tu objeví, jakmile se nahrávka převede.";
    t.setAttribute("aria-label", `Text kapitoly ${i + 1}`);
    t.oninput = () => { c.body = t.value; grow(t); changed(); };
    el.append(h, t);
    if (i) {
      const b = document.createElement("button");
      b.textContent = "Spojit s předchozí kapitolou";
      b.onclick = () => {
        cs[i - 1].body = [cs[i - 1].body, c.title, c.body].filter(Boolean).join("\n\n");
        cs.splice(i, 1); changed(); fillText();
      };
      el.append(b);
    }
    return el;
  }));
  toc(cs); growAll();
  if (at) {
    const f = box.querySelector(`${at[0]}[data-i="${at[1]}"]`);
    if (f) { f.focus({ preventScroll: true }); f.setSelectionRange(at[2], at[3]); }
  }
}
function pick(which) {
  tab = which;
  $("text").hidden = which !== "text"; $("raw").hidden = which !== "raw";
  $("tabText").setAttribute("aria-selected", which === "text"); $("tabRaw").setAttribute("aria-selected", which === "raw");
  $("toc").hidden = which !== "text" || $("toc").children.length < 2;
  if (which === "text") growAll();
  paint();
}
const PLAY = '<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z"/></svg>', HALT = '<svg viewBox="0 0 16 16"><path d="M3 3h10v10H3z"/></svg>';
let audio = null;
function stopAudio() { if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio.btn.innerHTML = PLAY; audio = null; } }

let shown = "";
async function paint() {
  const rec = open;
  if (!rec) return;
  const segs = await segsOf(rec.id);
  if (open !== rec) return;
  const left = segs.filter((g) => g.closed && g.text === null).length;
  const pending = left || segs.some((g) => g.n >= rec.edited);
  const secs = segs.reduce((a, g) => a + g.dur, 0);
  set("status", (left ? `Přepisuji řeč, zbývá úseků: ${left}` : rec.busy || pending ? "Skládám knižní text" : segs.length ? "Hotovo" : "Nezachytil jsem žádnou řeč")
    + (segs.length ? `, ${clock(secs)} řeči, ${wordy(words(plain(rec.clean)))}` : ""));
  const to = mailTo();
  set("sent", rec.mailing ? "Posílám dokument do mailu" : rec.mail && to ? `Dokument odejde na ${to}, jakmile bude hotový.` : rec.sent ? `Dokument odeslán na ${rec.sent}` : "");
  if (rec.mail && !to && $("mail").parentNode !== $("mailSlot")) mailForm("mailSlot");
  const waiting = pending || (rec.mail && to);
  if (problem && waiting) fail(problem); else if (!waiting) fail(rec.mailErr);
  $("send").disabled = $("word").disabled = !!pending || !rec.clean.trim() || !!rec.mailing;
  $("redo").disabled = !segs.length || !!pending;
  $("undo").hidden = !rec.prev || !!pending;
  const key = rec.id + ":" + segs.map((g) => g.n + ":" + (g.text === null)).join();
  if (tab !== "raw") { shown = ""; return; }
  if (key === shown) return;
  shown = key; stopAudio();
  $("raw").replaceChildren(...segs.map((g) => {
    const p = document.createElement("p"), b = document.createElement("button"), s = document.createElement("span");
    b.innerHTML = PLAY; b.setAttribute("aria-label", "Přehrát úsek " + (g.n + 1));
    s.textContent = (g.title ? "Název kapitoly: " : "") + (g.text === null ? "čeká na přepis" : g.text || "bez řeči");
    b.onclick = async () => {
      const same = audio && audio.btn === b;
      stopAudio();
      if (same) return;
      const el = audio = new Audio();
      el.btn = b; b.innerHTML = HALT; el.onended = stopAudio;
      const pcm = await tx(["pcm"], "readonly", (st) => st("pcm").get([g.rec, g.n]));
      if (audio !== el) return;
      el.src = URL.createObjectURL(wav(pcm));
      el.play().catch(stopAudio);
    };
    p.append(b, s);
    return p;
  }));
  if (!segs.length) $("raw").textContent = "Zatím tu nic není.";
}

/* ---------- ovládání ---------- */
$("gate").onsubmit = async (e) => {
  e.preventDefault();
  localStorage.setItem("diktafon-kod", $("code").value.trim());
  try { await api("overeni", "{}"); $("code").value = ""; problem = ""; home(); work(); }
  catch (err) { localStorage.removeItem("diktafon-kod"); $("gateErr").textContent = err.status ? err.message : "Nejste připojeni k internetu."; }
};
$("new").onclick = () => { homeMsg(""); begin(null); };
$("more").onclick = () => { stopAudio(); fail(""); begin(open); };
$("moreChap").onclick = () => { stopAudio(); fail(""); begin(open, true); };
$("chap").onclick = () => { if (live && live.timer) live.seg.chapter(); };
$("stop").onclick = finish;
$("back").onclick = home;
$("file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) importFile(f); };
$("tabText").onclick = () => pick("text");
$("tabRaw").onclick = () => pick("raw");
let saveTimer;
const later = (rec) => { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveRec(rec).catch(() => fail("Změny se nepodařilo uložit. V zařízení nejspíš došlo místo.")), 300); };
$("name").oninput = () => { open.name = $("name").value; later(open); };
window.addEventListener("pagehide", () => { if (open) saveRec(open); });
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(plain(open.clean)); $("copy").textContent = "Zkopírováno"; }
  catch { $("copy").textContent = "Nešlo to, stáhněte .txt"; }
  setTimeout(() => { $("copy").textContent = "Kopírovat"; }, 1800);
};
$("mail").onsubmit = async (e) => {
  e.preventDefault();
  const v = $("to").value.trim();
  if (v && !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v)) { $("mailMsg").textContent = "Zkontrolujte adresu, takhle neodejde."; return; }
  localStorage.setItem("diktafon-mail", v);
  $("mailMsg").textContent = v ? "Uloženo. Každý dokument sem odejde sám." : "Dokumenty se posílat nebudou.";
  if (v && open) { if (!open.mail) await queueMail(open); mailForm("home"); }
  paint(); work();
};
$("send").onclick = async () => {
  if (!mailTo()) { mailForm("mailSlot"); $("to").focus(); return; }
  await queueMail(open); paint(); work();
};
$("word").onclick = () => download(makeDoc(open), ".docx");
$("save").onclick = () => download(new Blob(["\ufeff" + plain(open.clean)], { type: "text/plain;charset=utf-8" }), ".txt");
function download(blob, ext) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (open.name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "nahravka") + ext;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$("redo").onclick = async () => {
  const r = open;
  r.prev = r.clean; r.clean = ""; r.edited = 0; r.gen++;
  await saveRec(r); fillText(); paint(); work();
};
$("undo").onclick = async () => {
  const r = open;
  [r.clean, r.prev] = [r.prev, r.clean];
  await saveRec(r); fillText();
};
let sure = 0;
function resetDel() { clearTimeout(sure); sure = 0; $("del").textContent = "Smazat"; }
$("del").onclick = async () => {
  if (!sure) { $("del").textContent = "Opravdu smazat i se zvukem"; sure = setTimeout(resetDel, 4000); return; }
  resetDel(); clearTimeout(saveTimer);
  const r = open; open = null;
  await removeRec(r); home();
};
window.addEventListener("beforeunload", (e) => { if (live) e.preventDefault(); });

(async () => {
  try {
    recs = (await tx(["recs"], "readonly", (s) => s("recs").getAll())).map(upgrade).sort((a, b) => b.created - a.created);
    // Otevřený úsek po načtení znamená, že stránka spadla uprostřed nahrávání.
    for (const r of recs) for (const g of await segsOf(r.id)) if (!g.closed) await putSeg({ ...g, closed: true });
  } catch {
    screen("home"); $("new").disabled = true;
    homeMsg("Tento prohlížeč nedovolí ukládat nahrávky. Vypněte anonymní režim a načtěte stránku znovu.");
    return;
  }
  if (!localStorage.getItem("diktafon-kod")) return gate();
  home(); work();
})();
})();

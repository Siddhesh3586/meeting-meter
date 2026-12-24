"use strict";
/* MeetingMeter — live meeting cost ticker + agenda timer + decisions log.
   100% in-browser. Sample data is labelled; everything persists in localStorage. */

const $ = (id) => document.getElementById(id);
const KEY = "meetingmeter-v1";
const uid = () => Math.random().toString(36).slice(2, 9);
const AVATAR_COLORS = ["#176b4d", "#e4572e", "#b07d2b", "#315c7a", "#7a4a63", "#4d6b2f", "#8a5a2b", "#3d5a80"];

const PRESETS = {
  standup: {
    title: "Daily Standup",
    people: [["Aarav", "Developer", 800], ["Priya", "Developer", 850], ["Rohan", "QA", 600], ["Sneha", "Manager", 1200]],
    agenda: [["Kal kya hua?", 5], ["Aaj ka plan", 5], ["Blockers", 5]]
  },
  sprint: {
    title: "Sprint Planning — Sample",
    people: [["Sneha", "Manager", 1200], ["Aarav", "Developer", 800], ["Priya", "Developer", 850], ["Meera", "Designer", 700], ["Rohan", "QA", 600]],
    agenda: [["Pichhla sprint review", 10], ["Backlog grooming", 15], ["Estimates + capacity", 15], ["Sprint goal pakka karo", 5]]
  },
  client: {
    title: "Client Call",
    people: [["Siddhesh", "Founder", 2000], ["Meera", "Designer", 700], ["Aarav", "Developer", 800]],
    agenda: [["Progress demo", 15], ["Feedback + changes", 10], ["Next steps + date", 5]]
  },
  allhands: {
    title: "All-Hands",
    people: [["Founder", "Founder", 2000], ["Manager 1", "Manager", 1200], ["Manager 2", "Manager", 1200],
      ["Dev team (5)", "Developer", 4000], ["Design + QA (3)", "Team", 2100], ["Ops + Support (4)", "Team", 2400]],
    agenda: [["Company updates", 15], ["Wins + shoutouts", 10], ["Q&A", 20], ["Agla mahina ka focus", 15]]
  }
};

function sampleState() {
  const p = PRESETS.sprint;
  return {
    sample: true,
    title: p.title,
    people: p.people.map(([name, role, hourly]) => ({ id: uid(), name, role, hourly })),
    agenda: p.agenda.map(([title, mins], i) => ({ id: uid(), title, mins, done: i === 0 })),
    decisions: [
      { id: uid(), type: "decision", text: "Sample: Launch date 5 Jan pakki", owner: "Sneha" },
      { id: uid(), type: "action", text: "Sample: API docs update karne hain", owner: "Aarav" }
    ],
    history: [
      { id: uid(), sample: true, title: "Sample: Daily Standup", date: "Kal", mins: 14, cost: 805, people: 4, score: 88 },
      { id: uid(), sample: true, title: "Sample: Client Call", date: "2 din pehle", mins: 32, cost: 1867, people: 3, score: 76 },
      { id: uid(), sample: true, title: "Sample: All-Hands", date: "Pichhla hafta", mins: 58, cost: 12473, people: 15, score: 64 }
    ],
    elapsed: 0
  };
}

let state = load();
let running = false;
let startedAt = null;      // timestamp when current run segment began
let baseElapsed = state.elapsed || 0; // seconds banked before this segment
let tickTimer = null;
let toastTimer = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.people) && Array.isArray(s.agenda)) return s;
    }
  } catch (e) { /* fresh sample below */ }
  return sampleState();
}
function save() {
  state.elapsed = elapsedSec();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
}
function touch() { if (state.sample) { /* keep sample flag until fresh/preset */ } save(); render(); }

/* ---------- pure math (unit-tested) ---------- */
const burnPerMin = (people) => people.reduce((s, p) => s + (Number(p.hourly) || 0), 0) / 60;
const costFor = (people, seconds) => burnPerMin(people) * (seconds / 60);
const plannedMins = (agenda) => agenda.reduce((s, a) => s + (Number(a.mins) || 0), 0);
function efficiency(agenda, decisions, elapsed, planned) {
  if (!agenda.length && !decisions.length) return null;
  const agendaPct = agenda.length ? agenda.filter(a => a.done).length / agenda.length : 0;
  let timeScore = 1;
  if (planned > 0 && elapsed > 0) {
    const ratio = elapsed / 60 / planned;
    timeScore = ratio <= 1 ? 1 : Math.max(0, 1 - (ratio - 1) * 1.2);
  }
  const decisionScore = Math.min(1, decisions.length / 3);
  return Math.round(agendaPct * 60 + timeScore * 25 + decisionScore * 15);
}
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const clockFmt = (sec) => {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
  return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
};
if (typeof module !== "undefined" && module.exports) {
  module.exports = { burnPerMin, costFor, plannedMins, efficiency, clockFmt };
}

/* ---------- timer ---------- */
function elapsedSec() {
  return baseElapsed + (running && startedAt ? (Date.now() - startedAt) / 1000 : 0);
}
function setRunning(on) {
  if (on === running) return;
  if (on) {
    running = true; startedAt = Date.now();
    tickTimer = setInterval(renderMeter, 250);
  } else {
    baseElapsed = elapsedSec(); running = false; startedAt = null;
    clearInterval(tickTimer); tickTimer = null;
    save();
  }
  render();
}

/* ---------- rendering ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderMeter() {
  const elapsed = elapsedSec();
  const planned = plannedMins(state.agenda);
  const burn = burnPerMin(state.people);
  const cost = costFor(state.people, elapsed);
  const agendaDone = state.agenda.filter(a => a.done).length;
  const agendaPct = state.agenda.length ? Math.round(agendaDone / state.agenda.length * 100) : 0;
  const score = efficiency(state.agenda, state.decisions, elapsed, planned);

  $("costNow").textContent = inr(cost);
  $("burnRate").textContent = inr(burn) + "/min";
  $("chaiEq").textContent = Math.round(cost / 20).toLocaleString("en-IN") + " chai ke barabar ☕";
  $("clock").textContent = clockFmt(elapsed);
  $("clockSub").textContent = planned ? "planned " + planned + " min" : "agenda jodo, planned time banega";

  const pct = planned ? Math.min(100, elapsed / 60 / planned * 100) : 0;
  $("timeFill").style.width = pct + "%";
  $("timeTrack").setAttribute("aria-valuenow", String(Math.round(pct)));
  $("timeMeta").textContent = Math.floor(elapsed / 60) + " min / " + planned + " min planned";
  const over = planned && elapsed / 60 > planned ? elapsed / 60 - planned : 0;
  $("overtimeMeta").textContent = over > 0.5
    ? "⚠ " + Math.round(over) + " min overtime · extra " + inr(burn * over)
    : "";

  $("scoreNum").textContent = score === null ? "—" : score;
  const ring = $("scoreRing");
  ring.style.strokeDashoffset = String(226.2 * (1 - (score || 0) / 100));
  ring.style.stroke = score === null ? "#e8a33d" : score >= 75 ? "#4caf7d" : score >= 50 ? "#e8a33d" : "#e4572e";

  $("statPeople").textContent = state.people.length;
  $("statPerMin").textContent = inr(burn);
  $("statProjected").textContent = inr(burn * planned);
  $("statAgenda").textContent = agendaPct + "%";
  $("agendaSub").textContent = agendaDone + "/" + state.agenda.length + " done · " + planned + " min";
  $("decisionsSub").textContent = state.decisions.length + " likhe hue";

  const badge = $("liveBadge");
  badge.className = "live-badge" + (running ? " running" : elapsed > 0 ? " paused" : "");
  badge.innerHTML = "<i aria-hidden=\"true\"></i> " + (running ? "Meter chal raha hai" : elapsed > 0 ? "Ruka hua" : "Tayyaar");
  $("startBtn").textContent = running ? "⏸ Ruko" : elapsed > 0 ? "▶ Phir shuru karo" : "▶ Meeting shuru karo";

  $("verdict").textContent = verdict(cost, elapsed, planned, agendaPct, score);
}

function verdict(cost, elapsed, planned, agendaPct, score) {
  if (!state.people.length) return "👥 Pehle log jodo — bina logon ke meter kya ginnega?";
  if (elapsed < 5) return "▶ Start dabao — meter chal padega. Agenda tick karte jao, score badhta jayega.";
  if (planned && elapsed / 60 > planned * 1.5 && agendaPct < 60)
    return "🚨 Planned time se dedh guna ho gaya aur agenda aadha bhi nahi — ye meeting email ho sakti thi. " + inr(cost) + " lag chuke hain!";
  if (score !== null && score >= 85) return "🏆 Paisa-vasool meeting! Agenda clear, decisions likhe hue — " + inr(cost) + " sahi jagah lage.";
  if (agendaPct === 100) return "✅ Agenda poora! Ab decisions confirm karke meeting band karo — meter ab bhi chal raha hai.";
  if (state.decisions.length === 0 && elapsed > 600)
    return "✍️ 10 minute ho gaye, ek bhi decision nahi likha. Bina decision wali meeting sabse mehngi padti hai.";
  if (planned && elapsed / 60 > planned)
    return "⏰ Overtime chal raha hai — har extra minute " + inr(burnPerMin(state.people)) + " ka hai. Wrap up karo!";
  return "💸 Meter chal raha hai: " + inr(cost) + " ho gaye. Agenda pe focus rakho, score upar jayega.";
}

function renderPeople() {
  const list = $("peopleList");
  list.innerHTML = state.people.map((p, i) =>
    "<li class=\"row\">" +
      "<span class=\"avatar\" style=\"background:" + AVATAR_COLORS[i % AVATAR_COLORS.length] + "\" aria-hidden=\"true\">" +
        esc((p.name || "?").trim().charAt(0).toUpperCase()) + "</span>" +
      "<span class=\"row-main\"><b>" + esc(p.name) + "</b><span>" + esc(p.role || "Team") +
        " · " + inr((Number(p.hourly) || 0) / 60) + "/min</span></span>" +
      "<input class=\"rate-input\" type=\"number\" min=\"0\" max=\"100000\" step=\"50\" value=\"" + (Number(p.hourly) || 0) +
        "\" data-rate-for=\"" + p.id + "\" aria-label=\"" + esc(p.name) + " ka hourly rate rupees mein\">" +
      "<button type=\"button\" class=\"icon-btn\" data-del-person=\"" + p.id + "\" aria-label=\"" + esc(p.name) + " ko hatao\">✕</button>" +
    "</li>").join("");
  $("peopleEmpty").hidden = state.people.length > 0;
}

function renderAgenda() {
  $("agendaList").innerHTML = state.agenda.map((a) =>
    "<li class=\"row" + (a.done ? " is-done" : "") + "\">" +
      "<button type=\"button\" class=\"check" + (a.done ? " done" : "") + "\" data-toggle-agenda=\"" + a.id +
        "\" aria-pressed=\"" + a.done + "\" aria-label=\"" + esc(a.title) + (a.done ? " done hai, undo karo" : " ko done karo") + "\">" +
        (a.done ? "✓" : "") + "</button>" +
      "<span class=\"row-main\"><b>" + esc(a.title) + "</b><span>" + (a.done ? "Ho gaya ✓" : "Baaki hai") + "</span></span>" +
      "<span class=\"mins-pill\">" + (Number(a.mins) || 0) + " min</span>" +
      "<button type=\"button\" class=\"icon-btn\" data-del-agenda=\"" + a.id + "\" aria-label=\"" + esc(a.title) + " hatao\">✕</button>" +
    "</li>").join("");
  $("agendaEmpty").hidden = state.agenda.length > 0;
}

function renderDecisions() {
  $("decisionsList").innerHTML = state.decisions.map((d) =>
    "<li class=\"row\">" +
      "<span class=\"tag " + (d.type === "action" ? "action" : "decision") + "\">" +
        (d.type === "action" ? "📌 Action" : "✅ Decision") + "</span>" +
      "<span class=\"row-main\"><b>" + esc(d.text) + "</b>" +
        (d.owner ? "<span>Owner: " + esc(d.owner) + "</span>" : "") + "</span>" +
      "<button type=\"button\" class=\"icon-btn\" data-del-decision=\"" + d.id + "\" aria-label=\"Ye entry hatao\">✕</button>" +
    "</li>").join("");
  $("decisionsEmpty").hidden = state.decisions.length > 0;
}

function renderHistory() {
  const h = state.history;
  const total = h.reduce((s, x) => s + (Number(x.cost) || 0), 0);
  $("historySub").textContent = h.length
    ? h.length + " meetings · kul " + inr(total) + (h.some(x => x.sample) ? " · sample labelled" : "")
    : "";
  const last = h.slice(-7);
  const max = Math.max(1, ...last.map(x => Number(x.cost) || 0));
  $("historyChart").innerHTML = last.length
    ? last.map(x =>
        "<div class=\"bar-wrap\"><b>" + inr(x.cost) + "</b>" +
        "<div class=\"bar\" style=\"height:" + Math.max(8, Math.round((Number(x.cost) || 0) / max * 64)) + "px\"></div>" +
        "<span title=\"" + esc(x.title) + "\">" + esc(String(x.title).replace(/^Sample: /, "")) + "</span></div>").join("")
    : "<p class=\"chart-empty\">📊 Pehli meeting save karte hi yahan kharche ka chart banega.</p>";
  $("historyList").innerHTML = h.slice().reverse().map(x =>
    "<li class=\"row\">" +
      "<span class=\"row-main\"><b>" + esc(x.title) + "</b><span>" + esc(x.date) + " · " + x.mins +
        " min · " + x.people + " log" + (x.score != null ? " · score " + x.score : "") + "</span></span>" +
      "<span class=\"mins-pill\">" + inr(x.cost) + "</span>" +
      "<button type=\"button\" class=\"icon-btn\" data-del-history=\"" + x.id + "\" aria-label=\"" + esc(x.title) + " history se hatao\">✕</button>" +
    "</li>").join("");
  $("historyEmpty").hidden = h.length > 0;
}

function render() {
  if (document.activeElement !== $("meetingTitle")) $("meetingTitle").value = state.title || "";
  $("sampleNote").hidden = !state.sample;
  renderMeter(); renderPeople(); renderAgenda(); renderDecisions(); renderHistory();
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

/* ---------- actions ---------- */
function applyPreset(keyName) {
  const p = PRESETS[keyName];
  if (!p) return;
  setRunning(false);
  baseElapsed = 0;
  state.sample = keyName === "sprint";
  state.title = p.title;
  state.people = p.people.map(([name, role, hourly]) => ({ id: uid(), name, role, hourly }));
  state.agenda = p.agenda.map(([title, mins]) => ({ id: uid(), title, mins, done: false }));
  state.decisions = [];
  save(); render();
  toast("Preset load ho gaya: " + p.title + " — rates apne hisaab se badal lo.");
}

$("startBtn").addEventListener("click", () => {
  if (!state.people.length) { toast("Pehle kam se kam ek banda jodo 👥"); return; }
  setRunning(!running);
  toast(running ? "Meter chal pada — har minute " + inr(burnPerMin(state.people)) + " 💸" : "Meter ruka — ab tak " + inr(costFor(state.people, elapsedSec())));
});
$("resetBtn").addEventListener("click", () => {
  setRunning(false); baseElapsed = 0; save(); render();
  toast("Timer reset — meter zero pe hai.");
});
document.querySelectorAll("[data-add-min]").forEach(btn =>
  btn.addEventListener("click", () => {
    baseElapsed += Number(btn.dataset.addMin) * 60;
    if (running) startedAt = Date.now();
    save(); render();
    toast("+" + btn.dataset.addMin + " min — kharcha ab " + inr(costFor(state.people, elapsedSec())));
  }));
document.querySelectorAll("[data-preset]").forEach(btn =>
  btn.addEventListener("click", () => applyPreset(btn.dataset.preset)));
$("freshBtn").addEventListener("click", () => {
  setRunning(false); baseElapsed = 0;
  state = { sample: false, title: "Meri Meeting", people: [], agenda: [], decisions: [], history: [], elapsed: 0 };
  save(); render();
  toast("Fresh start — apne log aur agenda jodo.");
});
$("meetingTitle").addEventListener("input", (e) => { state.title = e.target.value; save(); });

document.querySelectorAll("[data-role]").forEach(btn =>
  btn.addEventListener("click", () => {
    state.people.push({ id: uid(), name: btn.dataset.role, role: btn.dataset.role, hourly: Number(btn.dataset.rate) });
    touch(); toast(btn.dataset.role + " jud gaya — burn rate ab " + inr(burnPerMin(state.people)) + "/min");
  }));

$("personForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("personName").value.trim();
  const rate = Number($("personRate").value);
  if (!name) { toast("Naam likho pehle 🙂"); $("personName").focus(); return; }
  if (!rate || rate <= 0) { toast("₹/hour rate daalo — bina rate meter nahi chalega."); $("personRate").focus(); return; }
  state.people.push({ id: uid(), name, role: "Team", hourly: rate });
  $("personName").value = ""; $("personRate").value = "";
  touch(); toast(name + " jud gaya/gayi 👥");
});
$("agendaForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("agendaTitle").value.trim();
  const mins = Number($("agendaMins").value) || 10;
  if (!title) { toast("Agenda topic likho 🙂"); $("agendaTitle").focus(); return; }
  state.agenda.push({ id: uid(), title, mins: Math.min(240, Math.max(1, mins)), done: false });
  $("agendaTitle").value = ""; $("agendaMins").value = "";
  touch(); toast("Agenda mein jud gaya: " + title);
});
$("decisionForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("decisionText").value.trim();
  if (!text) { toast("Decision likho pehle ✍️"); $("decisionText").focus(); return; }
  state.decisions.push({ id: uid(), type: $("decisionType").value, text, owner: $("decisionOwner").value.trim() });
  $("decisionText").value = ""; $("decisionOwner").value = "";
  touch(); toast("Likha gaya ✅ Score check karo upar.");
});

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-del-person],[data-del-agenda],[data-toggle-agenda],[data-del-decision],[data-del-history]");
  if (!t) return;
  if (t.dataset.delPerson) state.people = state.people.filter(p => p.id !== t.dataset.delPerson);
  if (t.dataset.delAgenda) state.agenda = state.agenda.filter(a => a.id !== t.dataset.delAgenda);
  if (t.dataset.toggleAgenda) {
    const a = state.agenda.find(x => x.id === t.dataset.toggleAgenda);
    if (a) { a.done = !a.done; if (a.done) toast("Agenda done: " + a.title + " ✓"); }
  }
  if (t.dataset.delDecision) state.decisions = state.decisions.filter(d => d.id !== t.dataset.delDecision);
  if (t.dataset.delHistory) state.history = state.history.filter(h => h.id !== t.dataset.delHistory);
  touch();
});
document.addEventListener("change", (e) => {
  const id = e.target.dataset && e.target.dataset.rateFor;
  if (!id) return;
  const p = state.people.find(x => x.id === id);
  if (p) { p.hourly = Math.max(0, Number(e.target.value) || 0); touch(); }
});

$("saveBtn").addEventListener("click", () => {
  const elapsed = elapsedSec();
  if (elapsed < 5) { toast("Pehle meeting chalao (ya +10 min try karo), phir save karo."); return; }
  const planned = plannedMins(state.agenda);
  const entry = {
    id: uid(), title: state.title || "Meeting",
    date: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    mins: Math.max(1, Math.round(elapsed / 60)),
    cost: Math.round(costFor(state.people, elapsed)),
    people: state.people.length,
    score: efficiency(state.agenda, state.decisions, elapsed, planned)
  };
  state.history = state.history.filter(h => !h.sample); // first real save replaces samples
  state.history.push(entry);
  state.sample = false;
  setRunning(false); baseElapsed = 0;
  save(); render();
  toast("Save ho gaya 📚 " + entry.title + " — " + inr(entry.cost) + ", score " + (entry.score == null ? "—" : entry.score));
});

function summaryText() {
  const elapsed = elapsedSec();
  const planned = plannedMins(state.agenda);
  const score = efficiency(state.agenda, state.decisions, elapsed, planned);
  const lines = [
    "◷ " + (state.title || "Meeting") + " — MeetingMeter summary",
    "Time: " + Math.round(elapsed / 60) + " min (planned " + planned + " min) · Log: " + state.people.length,
    "Kharcha: " + inr(costFor(state.people, elapsed)) + " (" + inr(burnPerMin(state.people)) + "/min)",
    "Agenda: " + state.agenda.filter(a => a.done).length + "/" + state.agenda.length + " done" +
      (score != null ? " · Efficiency score: " + score + "/100" : "")
  ];
  if (state.decisions.length) {
    lines.push("", "Decisions & actions:");
    state.decisions.forEach(d => lines.push((d.type === "action" ? "📌 " : "✅ ") + d.text + (d.owner ? " (" + d.owner + ")" : "")));
  }
  return lines.join("\n");
}
$("copyBtn").addEventListener("click", async () => {
  const text = summaryText();
  try { await navigator.clipboard.writeText(text); toast("Summary copy ho gaya 📋 Kahin bhi paste karo."); }
  catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("Summary copy ho gaya 📋"); }
    catch (e2) { toast("Copy nahi hua — browser ne roka."); }
    ta.remove();
  }
});
$("exportBtn").addEventListener("click", () => {
  if (!state.history.length) { toast("History khaali hai — export karne ko kuch nahi."); return; }
  const blob = new Blob([JSON.stringify(state.history, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "meetingmeter-history.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("JSON export ho gaya ⬇");
});
let clearArmed = false;
$("clearHistoryBtn").addEventListener("click", (e) => {
  if (!state.history.length) { toast("History pehle se khaali hai."); return; }
  if (!clearArmed) {
    clearArmed = true; e.target.textContent = "Pakka? Phir dabao";
    setTimeout(() => { clearArmed = false; e.target.textContent = "History saaf karo"; }, 3500);
    return;
  }
  state.history = []; clearArmed = false; e.target.textContent = "History saaf karo";
  touch(); toast("History saaf ho gayi.");
});

render();

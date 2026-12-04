const screens = ["home", "sign-in", "studio", "week", "athlete", "history"];
const inPage = ["preview", "features", "pilot"];
const titles = {
  home: "For CrossFit boxes",
  "sign-in": "Sign in",
  studio: "Coach studio",
  week: "Week",
  athlete: "Today",
  history: "History",
};
const SESSION_KEY = "ctosfit.prototype.session";

const people = {
  owner: { role: "owner", name: "Lucas Vieira", title: "Owner", initials: "LV" },
  coach: { role: "coach", name: "Maya Ribeiro", title: "Coach", initials: "MR" },
  athlete: { role: "athlete", name: "Joana Reis", title: "Athlete", initials: "JR" },
};

const icons = {
  bar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9h2v6H3V9zm3-1h1.5v8H6V8zm12 0H19.5v8H18V8zm2.5 1H23v6h-2.5V9zM8 11h8v2H8v-2z"/></svg>',
  run: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="15" cy="4.5" r="2" fill="currentColor"/><path fill="currentColor" d="M7 20.5l2.4-5.4-2.2-1.4 1.5-2.6 3.2 1.8 1.5-2.4h3.4l-1.6 3.6-2.6 1.2L11.2 20.5H7z"/></svg>',
  row: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 16h18v2H3v-2zM5 12h2v4H5v-4zm12 0h2v4h-2v-4zM8 13h8v2H8v-2zM9 7l3 3 3-3h2l-5 5-5-5h2z"/></svg>',
  squat: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.5" r="2" fill="currentColor"/><path fill="currentColor" d="M8 8h8v1.8h-2.4l1.8 4.2H18V16h-3.4L12 12.4 9.4 16H6v-2h2.6l1.8-4.2H8V8zM7 18h4v2H7v-2zm6 0h4v2h-4v-2z"/></svg>',
};

const athleteWeek = {
  mon: {
    id: "mon", label: "Mon", num: "30", title: "Engine room",
    full: "Mon 30 Nov", when: "06:30",
    kicker: "Published · Coach Maya Ribeiro",
    focus: "Build the squat, then keep moving.",
    note: "Leave one rep in the tank on the fives.",
    programmed: true, logged: true, intensity: 3, intensityLabel: "Steady",
    scoreKind: "rounds", format: "AMRAP 12", capLabel: "AMRAP 12",
    status: "Logged", statusLive: true,
    roster: ["JR", "TG", "IF", "+15"], rosterLabel: "18 in the 06:30",
    parts: [
      { kind: "warm", kicker: "Warm-up", name: "Easy prep", chip: "2 rounds · 8:00", moves: [
        { icon: "row", name: "Row", detail: "Easy", reps: "2:00" },
        { icon: "squat", name: "Air squat", detail: "Full depth", reps: "10" },
      ]},
      { kind: "strength", kicker: "Strength", name: "Back squat", chip: "5 × 5",
        scheme: { RX: "5 × 5", Scaled: "5 × 5", Beginner: "5 × 8" },
        last: "Last sets · 100 kg",
        suggest: { RX: "Hold 100 kg", Scaled: "Try 75 kg", Beginner: "Goblet, light" },
        moves: [
          { icon: "bar", name: "Back squat", detail: { RX: "100 kg", Scaled: "75 kg", Beginner: "Light dumbbell" }, reps: { RX: "5×5", Scaled: "5×5", Beginner: "5×8" }, standard: "Brace before you unrack. Hit depth on every rep." },
        ]},
      { kind: "wod", kicker: "Conditioning", name: "AMRAP 12", chip: "AMRAP",
        moves: [
          { icon: "row", name: "Cal row", detail: "Every round", reps: { RX: "10", Scaled: "8", Beginner: "6" }, standard: "Damper 5. Stay long through the hips." },
          { icon: "squat", name: "Burpee", detail: "Chest to floor", reps: "8" },
          { icon: "bar", name: "Hang power clean", detail: { RX: "50 / 35 kg", Scaled: "40 / 25 kg", Beginner: "Empty bar" }, reps: "6", standard: "Receive tall. Elbows through before the bar settles." },
        ]},
      { kind: "cool", kicker: "Cool-down", name: "Easy finish", chip: "5:00", moves: [
        { icon: "row", name: "Easy row", detail: "Nasal breath", reps: "3:00" },
      ]},
    ],
  },
  tue: {
    id: "tue", label: "Tue", num: "1", title: "Pull complex",
    full: "Tue 1 Dec", when: "06:30",
    kicker: "Published · Coach Maya Ribeiro",
    focus: "Smooth singles. The bar stays close.",
    note: "Rest the remainder of each minute. No rushing the first rep.",
    programmed: true, logged: true, intensity: 4, intensityLabel: "Hard",
    scoreKind: "done", format: "EMOM 15", capLabel: "EMOM 15",
    status: "Logged", statusLive: true,
    roster: ["JR", "TG", "IF", "+12"], rosterLabel: "15 in the 06:30",
    parts: [
      { kind: "warm", kicker: "Warm-up", name: "Shoulders and hips", chip: "8:00", moves: [
        { icon: "bar", name: "Empty-bar clean", detail: "Build to the working load", reps: "3×5" },
      ]},
      { kind: "wod", kicker: "Conditioning", name: "EMOM 15", chip: "EMOM",
        scheme: "1 power clean, 2 hang, 3 front squat",
        suggest: { RX: "70 kg · smooth", Scaled: "50 kg", Beginner: "35 / 25 kg" },
        last: "Last · full 15:00",
        moves: [
          { icon: "bar", name: "Power clean", detail: { RX: "70 kg", Scaled: "50 kg", Beginner: "35 / 25 kg" }, reps: "1", standard: "Meet the bar. Elbows high before you stand." },
          { icon: "bar", name: "Hang power clean", detail: "Same bar", reps: "2" },
          { icon: "squat", name: "Front squat", detail: "Same bar", reps: "3", standard: "Elbows up out of the hole. Unbroken if you can." },
        ]},
      { kind: "cool", kicker: "Cool-down", name: "Easy finish", chip: "4:00", moves: [
        { icon: "row", name: "Bike or row", detail: "Easy", reps: "4:00" },
      ]},
    ],
  },
  wed: {
    id: "wed", label: "Wed", num: "2", title: "Grace",
    full: "Wed 2 Dec", when: "06:30",
    kicker: "Published · Coach Maya Ribeiro",
    focus: "Thirty clean and jerks. Own the pace.",
    note: "Break before you have to. Touch-and-go only while the bar stays fast.",
    programmed: true, logged: true, intensity: 5, intensityLabel: "Peak",
    scoreKind: "time", format: "For time", capLabel: "For time",
    status: "Logged", statusLive: true,
    roster: ["JR", "TG", "IF", "+16"], rosterLabel: "19 in the 06:30",
    parts: [
      { kind: "warm", kicker: "Warm-up", name: "Build the bar", chip: "10:00", moves: [
        { icon: "bar", name: "Clean and jerk", detail: "3 sets, building", reps: "3" },
      ]},
      { kind: "wod", kicker: "Benchmark", name: "Grace", chip: "For time",
        scheme: "30 clean and jerks",
        last: "Last · 3:06 · 24 Nov",
        suggest: { RX: "Beat 3:06", Scaled: "Beat 3:06", Beginner: "Beat 3:06" },
        moves: [
          { icon: "bar", name: "Clean and jerk", detail: { RX: "60 / 43 kg", Scaled: "40 / 30 kg", Beginner: "25 / 15 kg" }, reps: "30", standard: "Full lockout on the jerk. Bar starts on the floor every rep." },
        ]},
      { kind: "cool", kicker: "Cool-down", name: "Easy finish", chip: "5:00", moves: [
        { icon: "row", name: "Walk and breathe", detail: "Then lat stretch", reps: "5:00" },
      ]},
    ],
  },
  thu: {
    id: "thu", label: "Thu", num: "3", title: "Squat cycle",
    full: "Thu 3 Dec", when: "No class",
    kicker: "Draft · not on the floor",
    focus: "Nothing published for athletes yet.",
    note: "Coaches still have Thursday as a draft. The last live session stays Wednesday.",
    programmed: false, logged: false, intensity: 0, intensityLabel: "Rest",
    status: "Draft", statusLive: false, format: "Not published",
    emptyTitle: "Nothing on the floor",
    emptyCopy: "Thursday’s squat cycle is still a draft. Athletes keep the last published session until a coach publishes this one.",
  },
  fri: {
    id: "fri", label: "Fri", num: "4", title: "White line",
    full: "Fri 4 Dec", when: "06:30",
    kicker: "Published v3 · Coach Maya Ribeiro",
    focus: "Front squat heavy, then stay smooth.",
    note: "First round is a pace check. Break the overhead squats before the bar slows you down.",
    programmed: true, logged: false, intensity: 4, intensityLabel: "Hard",
    scoreKind: "time", format: "For time", capLabel: "Cap 20:00",
    status: "Today", statusLive: true,
    roster: ["JR", "TG", "IF", "+15"], rosterLabel: "18 in the 06:30",
    parts: [
      { kind: "warm", kicker: "Warm-up", name: "Easy prep", chip: "2 rounds · 8:00", moves: [
        { icon: "row", name: "Row", detail: "Easy, nasal", reps: "2:00", standard: "No score. Use it to find a tall brace." },
        { icon: "squat", name: "Air squat", detail: "Then 10 PVC pass-throughs", reps: "10" },
      ]},
      { kind: "strength", kicker: "Strength", name: "Front squat", chip: "Sets × reps",
        scheme: { RX: "5 × 3 · rest 2:00", Scaled: "5 × 3 · rest 2:00", Beginner: "5 × 8 goblet" },
        last: "PR 102 kg · 18 Nov",
        suggest: { RX: "Try 82 kg · 80%", Scaled: "Try 66 kg · 65%", Beginner: "Light dumbbell" },
        moves: [
          { icon: "bar", name: "Front squat", detail: { RX: "82 kg · RPE 8", Scaled: "66 kg", Beginner: "Light dumbbell" }, reps: { RX: "5×3", Scaled: "5×3", Beginner: "5×8" }, standard: "Full depth, elbows high. The last set should feel like an 8, not a max." },
        ]},
      { kind: "wod", kicker: "Conditioning", name: "For time",
        chip: { RX: "5 rounds · 20:00", Scaled: "5 rounds · 20:00", Beginner: "4 rounds · 20:00" },
        scheme: { RX: "5 rounds", Scaled: "5 rounds", Beginner: "4 rounds" },
        moves: [
          { icon: "run", name: { RX: "Run", Scaled: "Run", Beginner: "Row" }, detail: "Every round", reps: { RX: "400 m", Scaled: "300 m", Beginner: "200 m" }, standard: "Run for RX and Scaled. Beginner rows. Step off if you need the breath." },
          { icon: "squat", name: "Overhead squat", detail: { RX: "43 / 29 kg", Scaled: "29 / 20 kg", Beginner: "Empty bar" }, reps: { RX: "15", Scaled: "15", Beginner: "12" }, standard: "Bar locked out over mid-foot. Squat below parallel and stand all the way up." },
        ]},
      { kind: "cool", kicker: "Cool-down", name: "Downshift", chip: "Easy · 5:00", moves: [
        { icon: "row", name: "Easy row", detail: "Then couch stretch, 1:00 each side", reps: "3:00" },
      ]},
    ],
  },
  sat: {
    id: "sat", label: "Sat", num: "5", title: "Team chipper",
    full: "Sat 5 Dec", when: "No class",
    kicker: "Draft · not on the floor",
    focus: "Nothing published for athletes yet.",
    note: "Saturday is a pairs draft. Athletes will not see it until it is published.",
    programmed: false, logged: false, intensity: 0, intensityLabel: "Rest",
    status: "Draft", statusLive: false, format: "Not published",
    emptyTitle: "Nothing on the floor",
    emptyCopy: "Team chipper is still a draft. Pairs and a shared score stay on the coach desk until publish.",
  },
  sun: {
    id: "sun", label: "Sun", num: "6", title: "Open gym",
    full: "Sun 6 Dec", when: "09:00–12:00",
    kicker: "No class",
    focus: "The floor is open. No workout is scheduled.",
    note: "Come in if you want the open hours. There is nothing to log.",
    programmed: false, logged: false, intensity: 0, intensityLabel: "Rest",
    status: "Rest", statusLive: false, format: "No class",
    emptyTitle: "Open gym",
    emptyCopy: "No class is programmed. The floor is open 09:00–12:00.",
  },
};

const athleteDays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((id) => athleteWeek[id]);
let activeDayId = "fri";
let boardMode = "day";
let renderedDay = null;
let clockTimer = null;
let clockStart = null;

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null) continue;
      if (key === "class") node.className = value;
      else if (key === "html") node.innerHTML = value;
      else node.setAttribute(key, value);
    }
  }
  for (const child of children) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function pick(value) {
  if (value && typeof value === "object") return value[selectedLevel()] || value.RX || "";
  return value || "";
}

function selectedLevel() {
  const picked = document.querySelector('input[name="level"]:checked');
  return picked ? picked.value : "RX";
}

function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!people[session.role]) return null;
    return session;
  } catch {
    return null;
  }
}

function roleHome(role) {
  return role === "athlete" ? "athlete" : "studio";
}

function writeSession(role) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(people[role]));
}

function paintSession() {
  const session = readSession();
  document.querySelectorAll(".js-sign-out").forEach((node) => {
    node.hidden = !session;
  });
  const person = session || people.coach;
  document.querySelectorAll(".rail-user").forEach((node) => {
    node.querySelector("strong").textContent = person.name;
    node.querySelector("small").textContent = person.title;
    node.querySelector(".avatar").textContent = person.initials;
  });
  document.querySelectorAll(".rail-box span").forEach((node) => {
    node.textContent = session && session.role === "owner" ? "Owner desk" : "Coach desk";
  });
}

function currentScreen() {
  const name = location.hash.replace("#", "");
  if (screens.includes(name)) return name;
  if (inPage.includes(name)) return "home";
  return "home";
}

function showScreen() {
  let name = currentScreen();
  const hash = location.hash.replace("#", "");
  const session = readSession();
  if (session && (hash === "" || hash === "home")) {
    name = roleHome(session.role);
    const nextUrl = `${location.pathname}${location.search}#${name}`;
    const here = `${location.pathname}${location.search}${location.hash}`;
    if (here !== nextUrl) history.replaceState(null, "", nextUrl);
  }
  document.body.dataset.view = name;
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.hidden = screen.dataset.screen !== name;
  });
  document.querySelectorAll(".nav-link").forEach((link) => {
    const id = (link.getAttribute("href") || "").replace("#", "");
    if (screens.includes(id)) link.setAttribute("aria-current", id === name ? "page" : "false");
  });
  document.title = `Ctosfit — ${titles[name]}`;
  paintSession();
  if (name === "athlete") renderAthlete();
  if (inPage.includes(hash)) document.getElementById(hash)?.scrollIntoView({ block: "start" });
}

function toast(id, message) {
  const node = document.getElementById(id);
  if (!node) return;
  node.hidden = false;
  node.textContent = message;
}

function selectDay(id) {
  document.querySelectorAll(".day").forEach((day) => {
    const on = day.dataset.day === id;
    day.classList.toggle("is-selected", on);
    day.setAttribute("aria-pressed", on ? "true" : "false");
  });
  document.querySelectorAll(".day-detail").forEach((detail) => {
    detail.hidden = detail.dataset.day !== id;
  });
}

function filterHistory() {
  const picked = document.querySelector('#history-filters input:checked');
  const kind = picked ? picked.value : "all";
  document.querySelectorAll(".history-row").forEach((row) => {
    if (row.id === "logged-result" && row.hidden && !row.dataset.saved) return;
    const show = kind === "all" || row.dataset.kind === kind;
    row.hidden = !show;
  });
}

function validTime(value) {
  return /^(?:[0-9]|[1-9][0-9]):[0-5][0-9]$/.test(value);
}

function validScore(value, day) {
  if (!day || !day.programmed) return false;
  if (day.scoreKind === "rounds") return /^\d+\s*\+\s*\d+$/.test(value);
  if (day.scoreKind === "done") return /^done$/i.test(value);
  return validTime(value);
}

function scoreError(day) {
  if (day && day.scoreKind === "rounds") return "Enter rounds + reps, for example 8 + 4.";
  if (day && day.scoreKind === "done") return "Type done when the EMOM is finished.";
  return "Enter a time as mm:ss, for example 14:08.";
}

function stopClock() {
  clearInterval(clockTimer);
  clockTimer = null;
  clockStart = null;
  const read = document.getElementById("clock-read");
  const button = document.getElementById("start-clock");
  if (read) read.textContent = "00:00";
  if (button) {
    button.textContent = "Start";
    button.setAttribute("aria-pressed", "false");
  }
}

function paintHero(day) {
  document.getElementById("today-when").textContent = `${day.full} · ${day.when}`;
  document.getElementById("today-kicker").textContent = day.kicker;
  document.getElementById("today-title").textContent = day.title;
  document.getElementById("today-focus").textContent = day.focus;
  document.getElementById("today-note").textContent = day.note;
  document.getElementById("intensity-label").textContent = day.intensityLabel;
  const bars = document.getElementById("intensity-bars");
  bars.replaceChildren();
  for (let index = 1; index <= 5; index += 1) {
    bars.append(el("i", { class: index <= day.intensity ? "on" : "" }));
  }
}

function renderStrip() {
  const strip = document.getElementById("day-strip");
  strip.replaceChildren();
  for (const day of athleteDays) {
    const marker = day.logged ? "is-logged" : day.programmed ? "is-programmed" : "";
    const state = day.logged ? "logged" : day.programmed ? "programmed" : "no workout";
    const button = el("button", {
      type: "button",
      role: "tab",
      class: day.id === "fri" ? "is-today" : "",
      "data-day": day.id,
      "aria-selected": day.id === activeDayId ? "true" : "false",
      "aria-label": `${day.label} ${day.num}, ${state}`,
    },
      el("span", { class: "day-name" }, day.label),
      el("span", { class: "day-num" }, day.num),
      el("span", { class: `mark-dot ${marker}`.trim() }),
    );
    strip.append(button);
  }
}

function moveRow(move) {
  const text = el("div", { class: "move-text" },
    el("strong", {}, pick(move.name)),
    el("span", {}, pick(move.detail)),
  );
  if (move.standard) {
    text.append(
      el("button", { type: "button", class: "std-btn", "aria-expanded": "false" }, "Standards"),
      el("p", { class: "std-note", hidden: "" }, move.standard),
    );
  }
  return el("div", { class: "move-row" },
    el("span", { class: "move-ico", html: icons[move.icon] || icons.bar }),
    text,
    el("b", {}, pick(move.reps)),
  );
}

function partCard(part) {
  const article = el("article", { class: `today-card kind-${part.kind}` });
  article.append(el("header", {},
    el("div", {}, el("p", { class: "part-kicker" }, part.kicker), el("h2", {}, part.name)),
    el("span", { class: "chip" }, pick(part.chip)),
  ));
  if (part.scheme) article.append(el("p", { class: "scheme" }, pick(part.scheme)));
  if (part.suggest) {
    article.append(el("p", { class: "suggest" },
      el("span", {}, part.last || ""),
      el("strong", {}, pick(part.suggest)),
    ));
  }
  for (const move of part.moves) article.append(moveRow(move));
  return article;
}

function renderCards(day) {
  const body = document.getElementById("day-body");
  body.replaceChildren();
  if (!day.programmed) {
    body.append(el("article", { class: "today-card today-empty" },
      el("p", { class: "part-kicker" }, day.kicker),
      el("h2", {}, day.emptyTitle),
      el("p", { class: "empty-copy" }, day.emptyCopy),
    ));
    return;
  }
  if (day.roster) {
    const row = el("div", { class: "roster" });
    for (const person of day.roster) row.append(el("span", { class: "avatar", "aria-hidden": "true" }, person));
    row.append(el("span", {}, day.rosterLabel));
    body.append(row);
  }
  for (const part of day.parts) body.append(partCard(part));
}

function renderWeek() {
  const body = document.getElementById("week-body");
  const list = el("div", { class: "week-list" });
  for (const day of athleteDays) {
    const button = el("button", {
      type: "button",
      class: `week-row${day.id === activeDayId ? " is-today" : ""}`,
      "data-day": day.id,
    },
      el("span", { class: "week-date" }, `${day.label} ${day.num}`),
      el("span", {}, el("strong", {}, day.title), el("small", {}, day.format || day.status)),
      el("em", { class: day.statusLive ? "is-live" : "" }, day.status),
    );
    list.append(button);
  }
  body.replaceChildren(list);
}

function paintLog(day) {
  const caption = document.getElementById("score-caption");
  const input = document.querySelector('#log-form [name="score"]');
  const submit = document.getElementById("save-score");
  const start = document.getElementById("start-clock");
  const cap = document.getElementById("clock-cap");
  const ready = !!(day && day.programmed);
  submit.disabled = !ready;
  start.disabled = !ready;
  input.disabled = !ready;
  cap.textContent = ready ? day.capLabel : "";
  if (!ready) {
    caption.textContent = "No score";
    input.placeholder = "—";
    submit.textContent = "No score";
    return;
  }
  if (day.scoreKind === "rounds") {
    caption.textContent = "Rounds + reps";
    input.placeholder = "8 + 4";
  } else if (day.scoreKind === "done") {
    caption.textContent = "Session";
    input.placeholder = "done";
  } else {
    caption.textContent = "Your time";
    input.placeholder = "mm:ss";
  }
  submit.textContent = "Log result";
}

function resetLogUi() {
  stopClock();
  const row = document.getElementById("score-row");
  if (row) row.hidden = false;
  const success = document.getElementById("log-success");
  if (success) success.hidden = true;
  const error = document.getElementById("log-error");
  if (error) error.hidden = true;
  const input = document.querySelector('#log-form [name="score"]');
  if (input) {
    input.value = "";
    input.setAttribute("aria-invalid", "false");
  }
}

function renderAthlete() {
  const day = athleteWeek[activeDayId];
  renderStrip();
  paintHero(day);
  const weekOn = boardMode === "week";
  document.getElementById("day-body").hidden = weekOn;
  document.getElementById("week-body").hidden = !weekOn;
  document.getElementById("level-switch").hidden = weekOn || !day.programmed;
  if (weekOn) renderWeek();
  else renderCards(day);
  if (renderedDay !== activeDayId) {
    resetLogUi();
    renderedDay = activeDayId;
  }
  paintLog(day);
  document.getElementById("show-day").setAttribute("aria-pressed", weekOn ? "false" : "true");
  document.getElementById("show-week").setAttribute("aria-pressed", weekOn ? "true" : "false");
}

if (new URLSearchParams(location.search).has("clean")) document.body.classList.add("clean");

document.getElementById("pilot-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  event.currentTarget.hidden = true;
  document.getElementById("pilot-thanks").hidden = false;
});

document.querySelectorAll('#signin-form input[name="role"]').forEach((input) => {
  input.addEventListener("change", () => {
    const email = document.querySelector('#signin-form input[name="email"]');
    if (email && input.dataset.email) email.value = input.dataset.email;
  });
});

document.getElementById("signin-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const role = new FormData(event.currentTarget).get("role");
  if (!people[role]) return;
  writeSession(role);
  const next = `#${roleHome(role)}`;
  if (location.hash === next) showScreen();
  else location.hash = next;
});

document.querySelectorAll(".js-sign-out").forEach((button) => {
  button.addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_KEY);
    if (location.hash === "#home" || location.hash === "") showScreen();
    else location.hash = "#home";
  });
});

document.querySelectorAll('input[name="level"]').forEach((input) => {
  input.addEventListener("change", () => renderAthlete());
});

document.getElementById("day-strip")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-day]");
  if (!button) return;
  activeDayId = button.dataset.day;
  boardMode = "day";
  renderAthlete();
});

document.getElementById("week-body")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-day]");
  if (!button) return;
  activeDayId = button.dataset.day;
  boardMode = "day";
  renderAthlete();
});

document.getElementById("day-body")?.addEventListener("click", (event) => {
  const button = event.target.closest(".std-btn");
  if (!button) return;
  const note = button.parentElement.querySelector(".std-note");
  if (!note) return;
  const willOpen = note.hasAttribute("hidden");
  note.hidden = !willOpen;
  button.setAttribute("aria-expanded", willOpen ? "true" : "false");
});

document.getElementById("show-day")?.addEventListener("click", () => {
  boardMode = "day";
  renderAthlete();
});

document.getElementById("show-week")?.addEventListener("click", () => {
  boardMode = "week";
  renderAthlete();
});

document.getElementById("start-clock")?.addEventListener("click", () => {
  const button = document.getElementById("start-clock");
  if (button.disabled) return;
  if (clockTimer) {
    stopClock();
    return;
  }
  clockStart = Date.now();
  button.textContent = "Stop";
  button.setAttribute("aria-pressed", "true");
  const read = document.getElementById("clock-read");
  const tick = () => {
    const seconds = Math.floor((Date.now() - clockStart) / 1000);
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    read.textContent = `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  };
  tick();
  clockTimer = setInterval(tick, 250);
});

document.getElementById("log-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.score;
  const error = document.getElementById("log-error");
  const day = athleteWeek[activeDayId];
  const value = input.value.trim();
  if (!validScore(value, day)) {
    input.setAttribute("aria-invalid", "true");
    error.hidden = false;
    error.textContent = scoreError(day);
    return;
  }
  input.setAttribute("aria-invalid", "false");
  error.hidden = true;
  const level = selectedLevel();
  document.getElementById("saved-time").textContent = value;
  document.getElementById("saved-caption").textContent = `${level} · ${day.format}`;
  document.getElementById("log-success").hidden = false;
  document.getElementById("score-row").hidden = true;
  day.logged = true;
  day.status = "Logged";
  day.statusLive = true;
  const row = document.getElementById("logged-result");
  row.dataset.saved = "true";
  row.hidden = false;
  document.getElementById("logged-title").textContent = `Today · ${day.title}`;
  document.getElementById("logged-format").textContent = day.format;
  document.getElementById("logged-score").textContent = value;
  document.getElementById("logged-meta").textContent = `${level} · ${day.title} · published v3`;
  renderAthlete();
});

document.getElementById("clear-score")?.addEventListener("click", () => {
  document.getElementById("score-row").hidden = false;
  document.getElementById("log-success").hidden = true;
  document.getElementById("log-form").elements.score.focus();
});

document.getElementById("save-draft")?.addEventListener("click", () => {
  toast("studio-toast", "Draft saved in this example. Athletes still see published v3 until you publish a new snapshot.");
});

document.getElementById("publish")?.addEventListener("click", () => {
  const state = document.getElementById("publish-state");
  state.className = "pill pill-live";
  state.innerHTML = "<i></i> Published v4";
  toast("studio-toast", "Example only. A real publish would store an immutable snapshot and leave the draft editable.");
});

document.getElementById("library-search")?.addEventListener("input", (event) => {
  const query = event.currentTarget.value.trim().toLowerCase();
  document.querySelectorAll(".lib-item").forEach((item) => {
    const name = item.dataset.move.toLowerCase();
    item.closest("li").hidden = query !== "" && !name.includes(query);
  });
});

document.querySelectorAll(".lib-item").forEach((item) => {
  item.addEventListener("click", () => {
    const row = document.createElement("div");
    row.className = "rx-row";
    const name = document.createElement("span");
    name.textContent = item.dataset.move;
    row.append(name, Object.assign(document.createElement("span"), { textContent: "Set RX" }), Object.assign(document.createElement("span"), { textContent: "Set scaled" }), Object.assign(document.createElement("span"), { textContent: "Set beginner" }));
    document.getElementById("metcon-moves").append(row);
    toast("studio-toast", `${item.dataset.move} added to conditioning. Set RX, Scaled and Beginner before publishing.`);
  });
});

document.querySelectorAll(".day").forEach((day) => {
  day.addEventListener("click", () => selectDay(day.dataset.day));
});

document.querySelectorAll("#history-filters input").forEach((input) => {
  input.addEventListener("change", filterHistory);
});

window.addEventListener("hashchange", showScreen);
selectDay("fri");
showScreen();

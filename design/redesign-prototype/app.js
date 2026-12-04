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

const levels = {
  RX: {
    byline: "Logging as RX",
    strength: "5 × 3",
    detail: "80% · last set RPE 8",
    rounds: "5 rounds",
    cap: "Cap 20:00",
    runAmount: "400",
    runLabel: "m run",
    ohsReps: "15",
    ohsLoad: "43 / 29 kg",
  },
  Scaled: {
    byline: "Logging as Scaled",
    strength: "5 × 3",
    detail: "65% of your front squat",
    rounds: "5 rounds",
    cap: "Cap 20:00",
    runAmount: "300",
    runLabel: "m run",
    ohsReps: "15",
    ohsLoad: "29 / 20 kg",
  },
  Beginner: {
    byline: "Logging as Beginner",
    strength: "5 × 8",
    detail: "Goblet squat, light dumbbell",
    rounds: "4 rounds",
    cap: "Cap 20:00",
    runAmount: "200",
    runLabel: "m row",
    ohsReps: "12",
    ohsLoad: "Empty bar",
  },
};

function currentScreen() {
  const name = location.hash.replace("#", "");
  if (screens.includes(name)) return name;
  if (inPage.includes(name)) return "home";
  return "home";
}

function showScreen() {
  const name = currentScreen();
  document.body.dataset.view = name;
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.hidden = screen.dataset.screen !== name;
  });
  document.querySelectorAll(".nav-link").forEach((link) => {
    const id = (link.getAttribute("href") || "").replace("#", "");
    if (screens.includes(id)) link.setAttribute("aria-current", id === name ? "page" : "false");
  });
  document.title = `Ctosfit — ${titles[name]}`;
  const hash = location.hash.replace("#", "");
  if (inPage.includes(hash)) document.getElementById(hash)?.scrollIntoView({ block: "start" });
}

function bindText(name, value) {
  document.querySelectorAll(`[data-bind="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function applyLevel(name) {
  const level = levels[name] || levels.RX;
  bindText("strength-summary", level.strength);
  bindText("strength-detail", level.detail);
  bindText("metcon-rounds", level.rounds);
  bindText("cap", level.cap);
  bindText("run-amount", level.runAmount);
  bindText("run-label", level.runLabel);
  bindText("ohs-reps", level.ohsReps);
  bindText("ohs-load", level.ohsLoad);
  const byline = document.getElementById("rx-byline");
  if (byline) byline.textContent = level.byline;
}

function selectedLevel() {
  const picked = document.querySelector('input[name="level"]:checked');
  return picked ? picked.value : "RX";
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

if (new URLSearchParams(location.search).has("clean")) document.body.classList.add("clean");

document.getElementById("pilot-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  event.currentTarget.hidden = true;
  document.getElementById("pilot-thanks").hidden = false;
});

document.getElementById("signin-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  event.currentTarget.hidden = true;
  document.getElementById("signin-next").hidden = false;
});

document.querySelectorAll('input[name="level"]').forEach((input) => {
  input.addEventListener("change", () => applyLevel(input.value));
});

document.getElementById("log-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.score;
  const error = document.getElementById("log-error");
  const value = input.value.trim();
  if (!validTime(value)) {
    input.setAttribute("aria-invalid", "true");
    error.hidden = false;
    error.textContent = "Enter a time as mm:ss, for example 14:08.";
    return;
  }
  input.setAttribute("aria-invalid", "false");
  error.hidden = true;
  const level = selectedLevel();
  document.getElementById("saved-time").textContent = value;
  document.getElementById("saved-caption").textContent = `${level} · published v3`;
  document.getElementById("log-success").hidden = false;
  event.currentTarget.querySelector("label").hidden = true;
  event.currentTarget.querySelector('button[type="submit"]').hidden = true;
  const row = document.getElementById("logged-result");
  row.dataset.saved = "true";
  row.hidden = false;
  document.getElementById("logged-score").textContent = value;
  document.getElementById("logged-meta").textContent = `${level} · White line · published v3`;
});

document.getElementById("clear-score")?.addEventListener("click", () => {
  const form = document.getElementById("log-form");
  form.querySelector("label").hidden = false;
  form.querySelector('button[type="submit"]').hidden = false;
  document.getElementById("log-success").hidden = true;
  form.elements.score.focus();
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

document.querySelectorAll('#history-filters input').forEach((input) => {
  input.addEventListener("change", filterHistory);
});

window.addEventListener("hashchange", showScreen);
selectDay("fri");
applyLevel("RX");
showScreen();

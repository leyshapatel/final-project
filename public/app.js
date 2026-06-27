let currentSession = null;
let timerInterval = null;
let timerSeconds = 25 * 60;
const flashcardDecks = new Map();
const savedTheme = localStorage.getItem("adaptiveTutorTheme") || "light";
document.documentElement.dataset.theme = savedTheme;

const studyForm = document.querySelector("#study-form");
const questionForm = document.querySelector("#question-form");
const questionsEl = document.querySelector("#questions");
const resultsEl = document.querySelector("#results");
const homeContent = document.querySelector("#home-content");
const dashboardContent = document.querySelector("#dashboard-content");
const notesForm = document.querySelector("#notes-form");
const notesOutput = document.querySelector("#notes-output");
const examForm = document.querySelector("#exam-form");
const examOutput = document.querySelector("#exam-output");
const worldContent = document.querySelector("#world-content");
const worldState = { x: 0, y: 2, dir: 0, step: 0, walking: false, visited: new Set() };
const worldDirections = ["north", "east", "south", "west"];
const worldVectors = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];
const worldSites = [
  { id: "palace", title: "Memory Palace", detail: "Enter recall rooms and repair weak memories.", x: 0, y: -1, kind: "palace", action: "palace", realm: "Citadel" },
  { id: "exam", title: "Exam Tower", detail: "Countdown, daily targets, and revision warnings.", x: -2, y: -2, kind: "exam", view: "calendar", realm: "Citadel" },
  { id: "boss", title: "Boss Arena", detail: "Fight misconception battles with hard questions.", x: 2, y: -2, kind: "boss", action: "boss", realm: "Citadel" },
  { id: "physics", title: "Physics Lab", detail: "Forces, motion, vectors, and falling worlds.", x: -3, y: 0, kind: "physics", action: "simulation", topic: "Newton's Laws", realm: "Cliffside" },
  { id: "math", title: "Math Lab", detail: "Patterns, slopes, graphs, and number puzzles.", x: 3, y: 0, kind: "math", action: "simulation", topic: "Derivatives", realm: "Glass Quarter" },
  { id: "biology", title: "Biology Lab", detail: "Cells, leaves, energy flows, and living systems.", x: -2, y: 2, kind: "biology", action: "simulation", topic: "Photosynthesis", realm: "Greenwild" },
  { id: "notes", title: "Notes Forge", detail: "Turn rough notes into flashcard steel.", x: 2, y: 2, kind: "notes", view: "notes", realm: "Forge Yard" },
  { id: "animation", title: "Simulation Theater", detail: "Watch topics move like 3Blue1Brown-style scenes.", x: 0, y: 3, kind: "animation", action: "simulation", topic: "Newton's Laws", realm: "Skyline" },
  { id: "whiteboard", title: "Sky Whiteboard", detail: "Draw formulas on a giant glowing slate.", x: -3, y: 3, kind: "whiteboard", view: "whiteboard", realm: "Skyline" },
];
const worldProps = [
  { type: "tree", x: -1, y: 3 },
  { type: "tree", x: 1, y: 3 },
  { type: "tree", x: -3, y: 2 },
  { type: "tree", x: 3, y: 2 },
  { type: "tree", x: -2, y: 0 },
  { type: "tree", x: 2, y: -1 },
  { type: "tree", x: -1, y: -2 },
  { type: "rock", x: -3, y: -1 },
  { type: "rock", x: 3, y: -3 },
  { type: "sign", x: 1, y: 1 },
];

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(error.detail || "Request failed");
  }
  return response.json();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setBusy(button, busy, text) {
  button.disabled = busy;
  button.textContent = busy ? text : button.dataset.defaultText;
}

document.querySelectorAll("button").forEach((button) => {
  button.dataset.defaultText = button.textContent;
});

function openView(viewName) {
  const targetView = document.querySelector(`#${viewName}`);
  if (!targetView) return;
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active-view"));
  targetView.classList.add("active-view");
  if (viewName === "home") loadHome();
  if (viewName === "dashboard") loadDashboard();
  if (viewName === "calendar") loadExamPlans();
  if (viewName === "simulation") drawSimulation();
  if (viewName === "world") loadWorld();
  if (viewName === "whiteboard") resizeWhiteboardView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openSimulationLab(topic) {
  if (topic) {
    const subjectInput = studyForm?.querySelector('input[name="subject"]');
    const topicInput = studyForm?.querySelector('input[name="topic"]');
    const subject = simulationKeyForTopic(topic) === "photosynthesis" ? "Biology" : simulationKeyForTopic(topic) === "derivatives" || simulationKeyForTopic(topic) === "fractions" ? "Math" : "Physics";
    if (subjectInput) subjectInput.value = subject;
    if (topicInput) topicInput.value = topic;
    applySimulationConfig(topic);
  }
  openView("simulation");
}

document.querySelector(".topbar")?.addEventListener("click", (event) => {
  const labButton = event.target.closest("[data-sim-topic]");
  if (labButton) {
    openSimulationLab(labButton.dataset.simTopic);
    return;
  }
  const viewButton = event.target.closest("[data-open-view]");
  if (viewButton) openView(viewButton.dataset.openView);
});

document.querySelectorAll(".view:not(#home)").forEach((view) => {
  const backButton = document.createElement("button");
  backButton.type = "button";
  backButton.className = "back-home";
  backButton.textContent = "Back to Home";
  backButton.addEventListener("click", () => openView("home"));
  view.prepend(backButton);
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    openView(tab.dataset.tab);
  });
});

document.querySelectorAll(".subject-card").forEach((card) => {
  card.addEventListener("click", () => {
    const subject = studyForm.querySelector('input[name="subject"]');
    const topic = studyForm.querySelector('input[name="topic"]');
    subject.value = card.dataset.subject;
    topic.value = card.dataset.topic;
    document.querySelectorAll(".subject-card").forEach((item) => item.classList.remove("selected"));
    card.classList.add("selected");
    applySimulationConfig(card.dataset.topic);
  });
});

function getDoneTargets() {
  return JSON.parse(localStorage.getItem("doneStudyTargets") || "[]");
}

function saveDoneTargets(items) {
  localStorage.setItem("doneStudyTargets", JSON.stringify([...new Set(items)]));
}

function getStudentProfile() {
  const saved = JSON.parse(localStorage.getItem("studentProfile") || "{}");
  return {
    name: saved.name || "Student",
    grade: saved.grade || "Class 10",
    energy: saved.energy || "Focused",
    studyTime: saved.studyTime || "Evening",
    avatar: saved.avatar || "nova",
    photo: saved.photo || "",
  };
}

function saveStudentProfile(profile) {
  localStorage.setItem("studentProfile", JSON.stringify(profile));
}

const avatarOptions = [
  { id: "nova", name: "Nova", tag: "NX" },
  { id: "circuit", name: "Circuit", tag: "CX" },
  { id: "flare", name: "Flare", tag: "FX" },
  { id: "orbit", name: "Orbit", tag: "OX" },
  { id: "sage", name: "Sage", tag: "SX" },
  { id: "void", name: "Void", tag: "VX" },
];

function renderProfileAvatar(profile) {
  const selected = avatarOptions.find((item) => item.id === profile.avatar) || avatarOptions[0];
  if (profile.photo) {
    return `
      <div class="avatar custom-photo ${escapeHtml(selected.id)}">
        <img src="${escapeHtml(profile.photo)}" alt="" />
      </div>
    `;
  }
  return `
    <div class="avatar ${escapeHtml(selected.id)}">
      <span>${escapeHtml(selected.tag)}</span>
    </div>
  `;
}

function renderProfileEditor(profile) {
  return `
    <div class="profile-card profile-editor hidden" data-profile-editor>
      <div class="profile-top">
        ${renderProfileAvatar(profile)}
        <div>
          <span class="profile-label">Edit profile</span>
          <strong>${escapeHtml(profile.name)}</strong>
        </div>
      </div>
      <div class="avatar-grid" aria-label="Choose avatar">
        ${avatarOptions
          .map(
            (avatar) => `
              <button type="button" class="avatar-choice ${avatar.id === profile.avatar ? "selected" : ""} ${escapeHtml(avatar.id)}" data-avatar-option="${escapeHtml(avatar.id)}" aria-label="Choose ${escapeHtml(avatar.name)} avatar">
                <span>${escapeHtml(avatar.tag)}</span>
                <small>${escapeHtml(avatar.name)}</small>
              </button>
            `
          )
          .join("")}
      </div>
      <label class="photo-upload">
        <span>Profile pic</span>
        <input id="profile-photo" type="file" accept="image/*" />
      </label>
      ${profile.photo ? `<button type="button" class="clear-photo" data-clear-photo>Remove photo</button>` : ""}
      <input id="profile-name" value="${escapeHtml(profile.name)}" placeholder="Student_name" aria-label="Student name" />
      <div class="profile-meta">
        <select id="profile-grade" aria-label="Class or grade">
          ${["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"].map((item) => `<option ${item === profile.grade ? "selected" : ""}>${item}</option>`).join("")}
        </select>
        <select id="profile-energy" aria-label="Study energy">
          ${["Focused", "Tired", "Confident", "Need help"].map((item) => `<option ${item === profile.energy ? "selected" : ""}>${item}</option>`).join("")}
        </select>
      </div>
      <button type="button" data-save-profile>Save Profile</button>
    </div>
  `;
}

function renderProfilePortal(profile, notifications = []) {
  document.querySelector("#profile-portal")?.remove();
  const inboxItems = notifications.length
    ? notifications.map((note) => `<li>${escapeHtml(note)}</li>`).join("")
    : `<li>All clear. Keep your streak alive.</li>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `
      <div id="profile-portal">
        <button type="button" class="theme-chip" data-theme-toggle aria-label="Toggle dark mode" title="Toggle dark mode">
          <span aria-hidden="true">${document.documentElement.dataset.theme === "dark" ? "☀" : "☾"}</span>
        </button>
        <button type="button" class="inbox-chip" data-toggle-inbox aria-label="Open inbox">
          <span aria-hidden="true">!</span>
          <strong>Inbox</strong>
          <small>${notifications.length}</small>
        </button>
        <button type="button" class="profile-chip" data-edit-profile aria-label="Edit profile">
          ${renderProfileAvatar(profile)}
          <span>${escapeHtml(profile.name)}</span>
        </button>
        <div class="inbox-popover hidden" data-inbox-panel>
          <div class="inbox-top">
            <strong>Inbox</strong>
            <button type="button" data-toggle-inbox aria-label="Close inbox">x</button>
          </div>
          <ul>${inboxItems}</ul>
        </div>
        ${renderProfileEditor(profile)}
      </div>
    `
  );
}

function sidebarMarkup() {
  return `
    <aside class="app-sidebar global-sidebar">
      <button type="button" class="command-button" data-smart-command>What should I do now?</button>
      <div class="sidebar-menu">
        <button type="button" data-open-view="study">Smart Study</button>
        <button type="button" data-open-view="calendar">Calendar</button>
        <button type="button" data-open-view="dashboard">Memory Palace</button>
        <button type="button" data-open-view="world">Study World</button>
        <button type="button" data-open-view="notes">Notes</button>
        <button type="button" data-open-view="simulation">Simulation Lab</button>
        <button type="button" data-open-view="whiteboard">Whiteboard</button>
      </div>
    </aside>
  `;
}

function renderGlobalSidebar() {
  document.querySelector(".global-sidebar")?.remove();
  document.body.insertAdjacentHTML("afterbegin", sidebarMarkup());
}

function getActivityFeed() {
  return JSON.parse(localStorage.getItem("studyActivityFeed") || "[]");
}

function addActivity(message) {
  const feed = getActivityFeed();
  feed.unshift({ message, at: new Date().toISOString() });
  localStorage.setItem("studyActivityFeed", JSON.stringify(feed.slice(0, 12)));
}

function renderFlashcard(card, index = 0, total = 1) {
  return `
    <article class="flashcard flip-card" data-flashcard tabindex="0" role="button" aria-pressed="false" aria-label="Flip flashcard ${index + 1}">
      <div class="flashcard-inner">
        <div class="flashcard-face flashcard-front">
          <span>Question ${index + 1} / ${total}</span>
          <strong>${escapeHtml(card.front)}</strong>
          <small>Click to reveal answer</small>
        </div>
        <div class="flashcard-face flashcard-back">
          <span>Answer</span>
          <p>${escapeHtml(card.back)}</p>
          <small>${escapeHtml(card.source || "Generated from notes")}</small>
        </div>
      </div>
    </article>
  `;
}

function renderFlashcardReview(cards, deckId, index = 0) {
  if (!cards.length) return `<p class="empty">No flashcards yet. Add notes to create some.</p>`;
  const safeIndex = Math.min(Math.max(index, 0), cards.length - 1);
  return `
    <div class="flashcard-review" data-flashcard-deck="${escapeHtml(deckId)}">
      ${renderFlashcard(cards[safeIndex], safeIndex, cards.length)}
      <div class="flashcard-actions">
        <button type="button" class="flashcard-wrong" data-flashcard-result="wrong">Wrong</button>
        <span>${safeIndex + 1} / ${cards.length}</span>
        <button type="button" class="flashcard-correct" data-flashcard-result="correct">Correct</button>
      </div>
    </div>
  `;
}

function mountFlashcardDeck(container, cards, deckId, index = 0) {
  flashcardDecks.set(deckId, { cards, index });
  container.innerHTML = renderFlashcardReview(cards, deckId, index);
}

function advanceFlashcardDeck(deckId) {
  const deck = flashcardDecks.get(deckId);
  const review = document.querySelector(`[data-flashcard-deck="${CSS.escape(deckId)}"]`);
  const container = review?.parentElement;
  if (!deck || !container) return;
  const nextIndex = deck.index + 1;
  if (nextIndex >= deck.cards.length) {
    container.innerHTML = `
      <div class="flashcard-complete">
        <strong>Deck complete</strong>
        <p>You reviewed ${deck.cards.length} flashcard${deck.cards.length === 1 ? "" : "s"}.</p>
        <button type="button" data-flashcard-restart="${escapeHtml(deckId)}">Restart deck</button>
      </div>
    `;
    flashcardDecks.set(deckId, { ...deck, index: 0 });
    return;
  }
  deck.index = nextIndex;
  flashcardDecks.set(deckId, deck);
  container.innerHTML = renderFlashcardReview(deck.cards, deckId, deck.index);
}

function toggleFlashcard(card) {
  const flipped = card.classList.toggle("flipped");
  card.setAttribute("aria-pressed", String(flipped));
}

function targetKey(plan, day) {
  return `${plan.id}:${day.date}:${day.day}`;
}

function daysUntil(dateValue) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = parsePlanDate(dateValue);
  return Math.max(0, Math.ceil((target - start) / 86400000));
}

function calculateStreak(doneKeys) {
  const dates = new Set(doneKeys.map((key) => key.split(":")[1]).filter(Boolean));
  let streak = 0;
  const cursor = new Date();
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function readinessLabel(score) {
  if (score >= 85) return "Exam ready";
  if (score >= 65) return "Getting strong";
  if (score >= 40) return "Needs steady practice";
  return "Start building momentum";
}

function buildBadgeChallenges(model, dashboard) {
  const strongCount = dashboard.mastery.filter((item) => item.mastery_level === "strong").length;
  const flashcardCount = dashboard.flashcards.length;
  const doneCount = getDoneTargets().length;
  const challengeData = [
    ["First Spark", "Complete your first daily target.", doneCount >= 1, `${Math.min(doneCount, 1)}/1`],
    ["Streak Starter", "Finish targets for 3 different days.", model.streak >= 3, `${Math.min(model.streak, 3)}/3`],
    ["Revision Ninja", "Clear 3 revision reminders.", dashboard.revision_due.length === 0 && dashboard.mastery.length >= 3, dashboard.revision_due.length ? "Keep revising" : "Ready"],
    ["Concept Collector", "Make 3 concepts strong.", strongCount >= 3, `${Math.min(strongCount, 3)}/3`],
    ["Flashcard Forge", "Create at least 5 flashcards from notes.", flashcardCount >= 5, `${Math.min(flashcardCount, 5)}/5`],
    ["Exam Climber", "Reach 70% readiness.", model.readiness >= 70, `${model.readiness}/70`],
    ["Boss Level Ready", "Reach 90% readiness.", model.readiness >= 90, `${model.readiness}/90`],
    ["Plan Finisher", "Complete every day in the exam plan.", model.totalPlanDays > 0 && model.completedPlanDays >= model.totalPlanDays, `${model.completedPlanDays}/${model.totalPlanDays}`],
  ];
  return challengeData.map(([name, description, unlocked, progress]) => ({ name, description, unlocked, progress }));
}

function buildNotifications(model, dashboard) {
  const notes = [];
  if (model.activePlan) notes.push(`${model.activePlan.exam_name} is in ${model.activePlan.days_left} day(s).`);
  if (model.targets.length) notes.push(`Today target: ${model.targets[0].target}`);
  if (dashboard.revision_due.length) notes.push(`${dashboard.revision_due.length} concept(s) need revision.`);
  if (model.readiness < 50) notes.push("Readiness is low. Do one diagnostic or target today.");
  if (!notes.length) notes.push("All clear. Keep your streak alive.");
  return notes.slice(0, 5);
}

function buildMiniCalendar(plan, doneSet) {
  if (!plan) return "";
  const today = new Date();
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index);
    const key = date.toISOString().slice(0, 10);
    const day = plan.days.find((item) => item.date === key);
    const done = day && doneSet.has(targetKey(plan, day));
    return `
      <button type="button" class="mini-day ${day ? "has-target" : ""} ${done ? "done" : ""}" ${day ? `data-open-view="calendar"` : ""}>
        <span>${date.toLocaleDateString(undefined, { weekday: "short" })}</span>
        <strong>${date.getDate()}</strong>
        <small>${done ? "Done" : day ? "Target" : "Free"}</small>
      </button>
    `;
  }).join("");
}

function buildStudyCity(model, dashboard) {
  const weakCount = dashboard.revision_due.length;
  const cityHealth = Math.max(12, Math.min(100, model.readiness));
  const buildings = [
    ["study", "Lesson Library", "Diagnostics and tutor lessons", "tower-study", "Start Study"],
    ["calendar", "Exam Tower", `${model.activePlan.days_left} day countdown`, "tower-exam", "Open Calendar"],
    ["dashboard", "Memory Palace", `${weakCount} weak memories to revisit`, "tower-memory", "Enter Palace"],
    ["notes", "Flashcard Forge", `${dashboard.flashcards.length} cards crafted`, "tower-notes", "Open Notes"],
    ["simulation", "Animation Lab", "Topic demos and moving ideas", "tower-sim", "Run Lab"],
    ["whiteboard", "Sketch Studio", "Draw diagrams and formulas", "tower-board", "Open Board"],
  ];
  return `
    <section class="study-city" aria-label="Study City simulation">
      <div class="city-sky">
        <div class="sun-core"></div>
        <div class="city-title">
          <p class="kicker">Study City</p>
          <h2>Walk into a building to study.</h2>
          <p>Your city repairs itself as readiness, memory, and targets improve.</p>
        </div>
        <div class="city-health">
          <span>City Power</span>
          <strong>${cityHealth}%</strong>
        </div>
      </div>
      <div class="city-world">
        <div class="city-road"></div>
        <div class="student-avatar" style="--walk: ${Math.min(85, 12 + model.planProgress)}%">
          <span></span>
        </div>
        ${buildings
          .map(
            ([view, title, detail, cls, action], index) => `
              <button type="button" class="city-building ${cls}" data-open-view="${view}" style="--slot: ${index}">
                <span class="building-roof"></span>
                <strong>${escapeHtml(title)}</strong>
                <small>${escapeHtml(detail)}</small>
                <em>${escapeHtml(action)}</em>
              </button>
            `
          )
          .join("")}
        <div class="city-river"></div>
      </div>
    </section>
  `;
}

function buildHomeModel(dashboard, examData) {
  const today = new Date().toISOString().slice(0, 10);
  const plans = [...examData.plans];
  const rawActivePlan = plans.find((plan) => plan.exam_date >= today) || plans[0];
  const activePlan = rawActivePlan ? { ...rawActivePlan, days_left: daysUntil(rawActivePlan.exam_date) } : null;
  const doneKeys = getDoneTargets();
  const doneSet = new Set(doneKeys);
  const masteryScores = dashboard.mastery.map((item) => item.last_score || 0);
  const masteryAverage = masteryScores.length
    ? Math.round(masteryScores.reduce((sum, score) => sum + score, 0) / masteryScores.length)
    : 20;
  const totalPlanDays = activePlan?.days.length || 0;
  const completedPlanDays = activePlan
    ? activePlan.days.filter((day) => doneSet.has(targetKey(activePlan, day))).length
    : 0;
  const planProgress = totalPlanDays ? Math.round((completedPlanDays / totalPlanDays) * 100) : 0;
  const weakPenalty = Math.min(dashboard.revision_due.length * 4, 20);
  const readiness = Math.max(0, Math.min(100, Math.round(masteryAverage * 0.62 + planProgress * 0.38 - weakPenalty)));
  const todaysPlanDays = activePlan?.days.filter((day) => day.date === today) || [];
  const nextPlanDay = activePlan?.days.find((day) => day.date >= today);
  const targets = todaysPlanDays.length ? todaysPlanDays : nextPlanDay ? [nextPlanDay] : [];
  const xp = doneKeys.length * 25 + dashboard.mastery.filter((item) => item.mastery_level === "strong").length * 40;
  const level = Math.max(1, Math.floor(xp / 120) + 1);
  const streak = calculateStreak(doneKeys);
  const badges = [
    doneKeys.length >= 1 ? "First target done" : "",
    streak >= 3 ? "3 day streak" : "",
    readiness >= 70 ? "Exam climber" : "",
    dashboard.mastery.filter((item) => item.mastery_level === "strong").length >= 3 ? "Concept collector" : "",
  ].filter(Boolean);

  return {
    activePlan,
    badges,
    completedPlanDays,
    doneSet,
    level,
    planProgress,
    readiness,
    streak,
    targets,
    today,
    totalPlanDays,
    xp,
  };
}

function renderHome(model, dashboard) {
  if (!model.activePlan) {
    homeContent.innerHTML = `
      <div class="home-hero no-plan">
        <div>
          <p class="kicker">Home</p>
          <h2>Create an exam plan to unlock countdown, targets, XP, and readiness.</h2>
          <p>Go to Calendar, enter your exam date and syllabus, then this page becomes your daily command center.</p>
        </div>
      </div>
    `;
    return;
  }

  const plan = model.activePlan;
  const countdownText = plan.days_left === 0 ? "Exam day" : `${plan.days_left} days left`;
  const targets = model.targets.length
    ? model.targets
        .map((day) => {
          const done = model.doneSet.has(targetKey(plan, day));
          return `
            <article class="today-task ${done ? "done" : ""}">
              <div>
                <span>${formatPlanDate(day.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                <h3>${escapeHtml(day.target)}</h3>
                <p>${escapeHtml(day.reminder)}</p>
              </div>
              <button type="button" data-complete-target="${escapeHtml(targetKey(plan, day))}">${done ? "Done" : "Mark done"}</button>
            </article>
          `;
        })
        .join("")
    : `<p class="empty">No target found. Create or refresh your exam plan.</p>`;
  const revisionList = dashboard.revision_due.length
    ? dashboard.revision_due.slice(0, 4).map((item) => `<li>${escapeHtml(item.concept)} - ${escapeHtml(item.topic)}</li>`).join("")
    : `<li>No urgent revision due today.</li>`;
  const badges = model.badges.length
    ? model.badges.map((badge) => `<span>${escapeHtml(badge)}</span>`).join("")
    : `<span>Complete a target to earn your first badge</span>`;
  const profile = getStudentProfile();
  const challenges = buildBadgeChallenges(model, dashboard)
    .map(
      (badge) => `
        <article class="challenge-badge ${badge.unlocked ? "unlocked" : "locked"}">
          <span>${badge.unlocked ? "Unlocked" : "Locked"}</span>
          <h3>${escapeHtml(badge.name)}</h3>
          <p>${escapeHtml(badge.description)}</p>
          <small>${escapeHtml(badge.progress)}</small>
        </article>
      `
    )
    .join("");
  const feed = getActivityFeed();
  const activity = feed.length
    ? feed.slice(0, 6).map((item) => `<li><span>${new Date(item.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>${escapeHtml(item.message)}</li>`).join("")
    : `<li><span>Now</span>Start studying to create your first activity.</li>`;
  const miniCalendar = buildMiniCalendar(plan, model.doneSet);
  const studyCity = buildStudyCity(model, dashboard);
  renderProfilePortal(profile, buildNotifications(model, dashboard));

  homeContent.innerHTML = `
    <div class="app-shell">
      <div class="home-main">
        <div class="home-hero">
          <div>
            <p class="kicker">Today</p>
            <h2>${escapeHtml(plan.exam_name)}</h2>
            <p>Exam date: ${formatPlanDate(plan.exam_date, { day: "numeric", month: "long", year: "numeric" })}. Your city changes as you study.</p>
          </div>
          <div class="countdown-card">
            <span>Countdown</span>
            <strong>${escapeHtml(countdownText)}</strong>
          </div>
        </div>

        ${studyCity}

        <div class="home-grid">
      <section class="readiness-card">
        <div class="score-ring" style="--score: ${model.readiness}">
          <strong>${model.readiness}%</strong>
          <span>Ready</span>
        </div>
        <div>
          <p class="kicker">Exam Readiness</p>
          <h3>${readinessLabel(model.readiness)}</h3>
          <p>Based on mastery, completed plan days, and revision due.</p>
        </div>
      </section>

      <section class="gamify-card">
        <p class="kicker">Gamification</p>
        <div class="game-stats">
          <span><strong>${model.xp}</strong> XP</span>
          <span><strong>${model.level}</strong> Level</span>
          <span><strong>${model.streak}</strong> day streak</span>
        </div>
        <div class="xp-track"><span style="width: ${model.xp % 120 / 120 * 100}%"></span></div>
        <div class="badge-row">${badges}</div>
      </section>

      <section class="focus-timer">
        <p class="kicker">Focus Timer</p>
        <h3>25:00</h3>
        <div>
          <button type="button" data-timer-start>Start</button>
          <button type="button" data-timer-reset>Reset</button>
        </div>
      </section>

      <section class="today-panel">
        <div class="section-heading">
          <p class="kicker">Targets</p>
          <h2>Today's study targets</h2>
        </div>
        <div class="today-task-list">${targets}</div>
      </section>

      <section class="mini-calendar-card">
        <div class="section-heading">
          <p class="kicker">Next 7 Days</p>
          <h2>Mini calendar</h2>
        </div>
        <div class="mini-calendar">${miniCalendar}</div>
      </section>

      <section class="revision-panel">
        <p class="kicker">Memory</p>
        <h3>Revision reminders</h3>
        <ul>${revisionList}</ul>
      </section>

      <section class="plan-progress-card">
        <p class="kicker">Plan Progress</p>
        <h3>${model.completedPlanDays}/${model.totalPlanDays} planned days completed</h3>
        <div class="progress-bar"><span style="width: ${model.planProgress}%"></span></div>
      </section>

      <section class="activity-card">
        <p class="kicker">Activity</p>
        <h3>Recent study feed</h3>
        <ul>${activity}</ul>
      </section>

      <section class="challenge-board">
        <div class="section-heading">
          <p class="kicker">Badges</p>
          <h2>Challenge badges</h2>
        </div>
        <div class="challenge-grid">${challenges}</div>
      </section>
        </div>
      </div>
    </div>
  `;
}

document.addEventListener("click", (event) => {
  const themeButton = event.target.closest("[data-theme-toggle]");
  if (themeButton) {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("adaptiveTutorTheme", nextTheme);
    themeButton.querySelector("span").textContent = nextTheme === "dark" ? "☀" : "☾";
    return;
  }

  const inboxButton = event.target.closest("[data-toggle-inbox]");
  if (inboxButton) {
    document.querySelector("[data-inbox-panel]")?.classList.toggle("hidden");
    document.querySelector("[data-profile-editor]")?.classList.add("hidden");
    return;
  }

  const globalViewButton = event.target.closest(".global-sidebar [data-open-view]");
  if (globalViewButton) {
    openView(globalViewButton.dataset.openView);
    return;
  }

  const globalCommand = event.target.closest(".global-sidebar [data-smart-command]");
  if (globalCommand) {
    const revisionDue = document.querySelector(".revision-panel li")?.textContent || "";
    openView(revisionDue && !revisionDue.includes("No urgent") ? "dashboard" : "study");
    return;
  }

  const editProfileButton = event.target.closest("[data-edit-profile]");
  if (editProfileButton) {
    document.querySelector("[data-profile-editor]")?.classList.toggle("hidden");
    document.querySelector("[data-inbox-panel]")?.classList.add("hidden");
    return;
  }

  const saveProfileButton = event.target.closest("[data-save-profile]");
  if (saveProfileButton) {
    const currentProfile = getStudentProfile();
    const profile = {
      name: document.querySelector("#profile-name")?.value.trim() || "Student",
      grade: document.querySelector("#profile-grade")?.value.trim() || "Class 10",
      energy: document.querySelector("#profile-energy")?.value || "Focused",
      studyTime: "Evening",
      avatar: document.querySelector(".avatar-choice.selected")?.dataset.avatarOption || currentProfile.avatar,
      photo: currentProfile.photo,
    };
    saveStudentProfile(profile);
    addActivity("Updated student profile.");
    renderProfilePortal(profile);
    loadHome();
    return;
  }

  const avatarButton = event.target.closest("[data-avatar-option]");
  if (avatarButton) {
    const profile = getStudentProfile();
    profile.avatar = avatarButton.dataset.avatarOption;
    saveStudentProfile(profile);
    document.querySelectorAll(".avatar-choice").forEach((button) => button.classList.toggle("selected", button === avatarButton));
    const avatarSlot = document.querySelector(".profile-editor .profile-top .avatar");
    if (avatarSlot && !profile.photo) {
      const option = avatarOptions.find((item) => item.id === profile.avatar) || avatarOptions[0];
      avatarSlot.className = `avatar ${option.id}`;
      avatarSlot.innerHTML = `<span>${escapeHtml(option.tag)}</span>`;
    }
    return;
  }

  if (event.target.closest("[data-clear-photo]")) {
    const profile = getStudentProfile();
    profile.photo = "";
    saveStudentProfile(profile);
    addActivity("Removed profile picture.");
    renderProfilePortal(profile);
    loadHome();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id !== "profile-photo") return;
  const file = event.target.files?.[0];
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    const profile = getStudentProfile();
    profile.photo = String(reader.result || "");
    saveStudentProfile(profile);
    addActivity("Updated profile picture.");
    renderProfilePortal(profile);
    loadHome();
  });
  reader.readAsDataURL(file);
});

async function loadHome() {
  if (!homeContent) return;
  const [dashboard, examData] = await Promise.all([api("/api/dashboard"), api("/api/exam-plans")]);
  renderHome(buildHomeModel(dashboard, examData), dashboard);
}

homeContent?.addEventListener("click", (event) => {
  const editProfileButton = event.target.closest("[data-edit-profile]");
  if (editProfileButton) {
    homeContent.querySelector("[data-profile-editor]")?.classList.toggle("hidden");
    return;
  }
  const option = event.target.closest("[data-open-view]");
  if (option) {
    openView(option.dataset.openView);
    return;
  }
  const labButton = event.target.closest("[data-sim-topic]");
  if (labButton) {
    openSimulationLab(labButton.dataset.simTopic);
    return;
  }
  const saveProfileButton = event.target.closest("[data-save-profile]");
  if (saveProfileButton) {
    const currentProfile = getStudentProfile();
    const profile = {
      name: document.querySelector("#profile-name")?.value.trim() || "Student",
      grade: document.querySelector("#profile-grade")?.value.trim() || "Class 10",
      energy: document.querySelector("#profile-energy")?.value || "Focused",
      studyTime: "Evening",
      avatar: homeContent.querySelector(".avatar-choice.selected")?.dataset.avatarOption || currentProfile.avatar,
      photo: currentProfile.photo,
    };
    saveStudentProfile(profile);
    addActivity("Updated student profile.");
    loadHome();
    return;
  }
  const avatarButton = event.target.closest("[data-avatar-option]");
  if (avatarButton) {
    const profile = getStudentProfile();
    profile.avatar = avatarButton.dataset.avatarOption;
    saveStudentProfile(profile);
    homeContent.querySelectorAll(".avatar-choice").forEach((button) => button.classList.toggle("selected", button === avatarButton));
    const avatarSlot = homeContent.querySelector(".profile-top .avatar");
    if (avatarSlot && !profile.photo) {
      const option = avatarOptions.find((item) => item.id === profile.avatar) || avatarOptions[0];
      avatarSlot.className = `avatar ${option.id}`;
      avatarSlot.innerHTML = `<span>${escapeHtml(option.tag)}</span>`;
    }
    return;
  }
  if (event.target.closest("[data-clear-photo]")) {
    const profile = getStudentProfile();
    profile.photo = "";
    saveStudentProfile(profile);
    addActivity("Removed profile picture.");
    loadHome();
    return;
  }
  const command = event.target.closest("[data-smart-command]");
  if (command) {
    const revisionDue = document.querySelector(".revision-panel li")?.textContent || "";
    if (revisionDue && !revisionDue.includes("No urgent")) {
      openView("dashboard");
    } else {
      openView("study");
    }
    return;
  }
  if (event.target.closest("[data-timer-start]")) {
    const title = homeContent.querySelector(".focus-timer h3");
    if (timerInterval) return;
    timerInterval = setInterval(() => {
      timerSeconds = Math.max(0, timerSeconds - 1);
      const minutes = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
      const seconds = String(timerSeconds % 60).padStart(2, "0");
      if (title) title.textContent = `${minutes}:${seconds}`;
      if (timerSeconds === 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        addActivity("Completed a 25 minute focus session.");
        loadHome();
      }
    }, 1000);
    return;
  }
  if (event.target.closest("[data-timer-reset]")) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerSeconds = 25 * 60;
    const title = homeContent.querySelector(".focus-timer h3");
    if (title) title.textContent = "25:00";
    return;
  }
  const button = event.target.closest("[data-complete-target]");
  if (!button) return;
  const items = getDoneTargets();
  if (!items.includes(button.dataset.completeTarget)) {
    items.push(button.dataset.completeTarget);
    saveDoneTargets(items);
    addActivity("Completed a daily study target and earned +25 XP.");
  }
  loadHome();
});

homeContent?.addEventListener("change", (event) => {
  if (event.target.id !== "profile-photo") return;
  const file = event.target.files?.[0];
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    const profile = getStudentProfile();
    profile.photo = String(reader.result || "");
    saveStudentProfile(profile);
    addActivity("Updated profile picture.");
    loadHome();
  });
  reader.readAsDataURL(file);
});

document.addEventListener("click", (event) => {
  const resultButton = event.target.closest("[data-flashcard-result]");
  if (resultButton) {
    const deckId = resultButton.closest("[data-flashcard-deck]")?.dataset.flashcardDeck;
    if (deckId) advanceFlashcardDeck(deckId);
    return;
  }
  const restartButton = event.target.closest("[data-flashcard-restart]");
  if (restartButton) {
    const deck = flashcardDecks.get(restartButton.dataset.flashcardRestart);
    const container = restartButton.closest(".flashcard-complete")?.parentElement;
    if (deck && container) mountFlashcardDeck(container, deck.cards, restartButton.dataset.flashcardRestart, 0);
    return;
  }
  const card = event.target.closest("[data-flashcard]");
  if (card) toggleFlashcard(card);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const card = event.target.closest("[data-flashcard]");
  if (!card) return;
  event.preventDefault();
  toggleFlashcard(card);
});

function worldMemoryItems(dashboard) {
  const savedItems = dashboard.mastery.map((item) => ({
    concept: item.concept,
    topic: item.topic,
    level: item.mastery_level,
    score: item.last_score || 0,
  }));
  const fallbackItems = [
    { concept: "Newton's First Law", topic: "Physics", level: "medium", score: 55 },
    { concept: "Derivatives", topic: "Math", level: "weak", score: 40 },
    { concept: "Photosynthesis", topic: "Biology", level: "medium", score: 60 },
    { concept: "Fractions", topic: "Math", level: "strong", score: 82 },
  ];
  return (savedItems.length ? savedItems : fallbackItems).slice(0, 6);
}

function projectWorldSite(site) {
  const vector = worldVectors[worldState.dir];
  const right = worldVectors[(worldState.dir + 1) % 4];
  const dx = site.x - worldState.x;
  const dy = site.y - worldState.y;
  return {
    forward: dx * vector.x + dy * vector.y,
    side: dx * right.x + dy * right.y,
  };
}

function worldDistance(site) {
  return Math.hypot(site.x - worldState.x, site.y - worldState.y);
}

function nearestWorldSite() {
  return worldSites
    .map((site) => ({ ...site, distance: worldDistance(site) }))
    .sort((a, b) => a.distance - b.distance)[0];
}

function currentWorldRegion() {
  const nearest = nearestWorldSite();
  if (!nearest || nearest.distance > 2.25) return "Old Road";
  return nearest.realm;
}

function renderWorldObjects() {
  const visibleSites = worldSites
    .map((site) => {
      const projected = projectWorldSite(site);
      return { site, projected };
    })
    .filter(({ projected }) => projected.forward >= 0.15 && projected.forward <= 5.8 && Math.abs(projected.side) <= 2.45)
    .sort((a, b) => b.projected.forward - a.projected.forward);
  const siteMarkup = visibleSites
    .map(({ site, projected }) => {
      const depth = Math.max(0, Math.min(5, projected.forward));
      const lane = Math.max(-2.35, Math.min(2.35, projected.side));
      const scale = Math.max(0.36, 1.12 - depth * 0.13);
      const bottom = 76 + depth * 46;
      const left = 50 + lane * 18;
      const z = Math.round(44 - depth * 5);
      const distance = Math.round(worldDistance(site));
      const actionAttrs = site.action === "palace"
        ? "data-open-palace aria-label=\"Open Memory Palace\""
        : site.action === "boss"
          ? "data-open-boss aria-label=\"Open Boss Arena\""
          : site.action === "simulation"
            ? `data-sim-topic="${escapeHtml(site.topic)}" aria-label="Open ${escapeHtml(site.title)}"`
            : `data-open-view="${site.view}"`;
      return `
        <button type="button" class="world-object ${escapeHtml(site.kind)}" ${actionAttrs} style="--object-left: ${left}%; --object-bottom: ${bottom}px; --object-scale: ${scale}; --object-z: ${z};">
          <span class="object-roof"></span>
          <strong>${escapeHtml(site.title)}</strong>
          <small>${escapeHtml(site.detail)}</small>
          <em>${distance <= 1 ? "You are close" : `${distance} steps away`}</em>
        </button>
      `;
    })
    .join("");
  const visibleProps = worldProps
    .map((prop) => {
      const projected = projectWorldSite(prop);
      return { prop, projected };
    })
    .filter(({ projected }) => projected.forward >= 0.1 && projected.forward <= 5.5 && Math.abs(projected.side) <= 2.75)
    .sort((a, b) => b.projected.forward - a.projected.forward);
  const propMarkup = visibleProps
    .map(({ prop, projected }) => {
      const depth = Math.max(0, Math.min(5, projected.forward));
      const lane = Math.max(-2.6, Math.min(2.6, projected.side));
      const scale = Math.max(0.34, 1.02 - depth * 0.13);
      const bottom = 58 + depth * 44;
      const left = 50 + lane * 18;
      const z = Math.round(38 - depth * 5);
      return `
        <span class="world-prop ${escapeHtml(prop.type)}" style="--object-left: ${left}%; --object-bottom: ${bottom}px; --object-scale: ${scale}; --object-z: ${z};" aria-hidden="true">
          <i></i>
        </span>
      `;
    })
    .join("");
  return propMarkup + siteMarkup;
}

function renderWorldMap() {
  const cells = [];
  for (let y = -3; y <= 3; y += 1) {
    for (let x = -3; x <= 3; x += 1) {
      const site = worldSites.find((item) => item.x === x && item.y === y);
      const here = worldState.x === x && worldState.y === y;
      cells.push(`
        <span class="map-cell ${site ? `site ${escapeHtml(site.kind)}` : ""} ${here ? "here" : ""}" title="${site ? escapeHtml(site.title) : "Open road"}">
          ${here ? "@" : site ? "" : ""}
        </span>
      `);
    }
  }
  return cells.join("");
}

function renderWorldPrompt() {
  const nearest = nearestWorldSite();
  if (!nearest || nearest.distance > 1.25) {
    return `
      <strong>Keep walking.</strong>
      <span>${escapeHtml(currentWorldRegion())}: mountains, grass, and locked study paths surround the road.</span>
    `;
  }
  const button = nearest.action === "palace"
    ? `<button type="button" data-open-palace>Enter palace</button>`
    : nearest.action === "boss"
      ? `<button type="button" data-open-boss>Start boss battle</button>`
      : nearest.action === "simulation"
        ? `<button type="button" data-sim-topic="${escapeHtml(nearest.topic)}">Enter lab</button>`
        : `<button type="button" data-open-view="${escapeHtml(nearest.view)}">Enter</button>`;
  return `
    <strong>${escapeHtml(nearest.title)}</strong>
    <span>${escapeHtml(nearest.detail)}</span>
    ${button}
  `;
}

function renderWorldQuestLog(dashboard) {
  const weak = dashboard.revision_due.length;
  const strong = dashboard.mastery.filter((item) => item.mastery_level === "strong").length;
  return `
    <div class="quest active">
      <span>Main quest</span>
      <strong>Repair the Memory Palace</strong>
      <small>${weak ? `${weak} weak memory room(s) need revisiting.` : "No urgent memory rooms are collapsing today."}</small>
    </div>
    <div class="quest">
      <span>Challenge</span>
      <strong>Defeat one boss</strong>
      <small>Use the Boss Arena to fight a misconception question.</small>
    </div>
    <div class="quest">
      <span>World power</span>
      <strong>${strong} strong concept(s)</strong>
      <small>Strong concepts light up more of the realm.</small>
    </div>
  `;
}

function renderWorldLandmarks() {
  return worldSites
    .map((site) => {
      const attrs = site.action === "palace"
        ? "data-open-palace"
        : site.action === "boss"
          ? "data-open-boss"
          : site.action === "simulation"
            ? `data-sim-topic="${escapeHtml(site.topic)}"`
            : `data-open-view="${escapeHtml(site.view)}"`;
      return `
        <button type="button" class="landmark-button ${escapeHtml(site.kind)}" ${attrs}>
          <span>${escapeHtml(site.realm)}</span>
          <strong>${escapeHtml(site.title)}</strong>
          <small>${escapeHtml(site.detail)}</small>
        </button>
      `;
    })
    .join("");
}

function updateWorldStage() {
  const stage = worldContent?.querySelector(".world-stage");
  if (!stage) return;
  const direction = worldDirections[worldState.dir];
  stage.dataset.facing = direction;
  stage.dataset.walking = worldState.walking ? "true" : "false";
  stage.style.setProperty("--walk-step", worldState.step);
  stage.style.setProperty("--road-scroll", `${worldState.step * 76}px`);
  stage.style.setProperty("--road-scroll-neg", `${worldState.step * -76}px`);
  stage.style.setProperty("--road-side-scroll", `${worldState.step * 12}px`);
  stage.querySelector("[data-world-facing]").textContent = direction;
  stage.querySelector("[data-world-position]").textContent = `${worldState.x}, ${worldState.y}`;
  stage.querySelector("[data-world-region]").textContent = currentWorldRegion();
  stage.querySelector(".world-depth-layers").innerHTML = renderWorldObjects();
  stage.querySelector(".world-enter-prompt").innerHTML = renderWorldPrompt();
  stage.querySelector(".world-mini-map").innerHTML = renderWorldMap();
}

function renderStudyWorld(dashboard) {
  const memoryItems = worldMemoryItems(dashboard);
  const worldPower = Math.min(100, 24 + dashboard.mastery.filter((item) => item.mastery_level === "strong").length * 14 + getDoneTargets().length * 4);
  const rooms = memoryItems
    .map(
      (item, index) => `
        <button type="button" class="world-room ${escapeHtml(item.level)}" data-memory-room="${escapeHtml(item.concept)}" data-room-topic="${escapeHtml(item.topic)}" data-room-score="${escapeHtml(item.score)}">
          <span>Room ${index + 1}</span>
          <strong>${escapeHtml(item.concept)}</strong>
          <small>${escapeHtml(item.topic)} - ${escapeHtml(item.level)}</small>
        </button>
      `
    )
    .join("");

  return `
    <div class="world-page">
      <section class="world-intro">
        <div>
          <p class="kicker">Enter Study World</p>
          <h2>The syllabus became a realm. Walk it.</h2>
          <p>Turn, walk, discover landmarks, enter buildings, repair memory rooms, and fight concept bosses. This is the student's learning RPG.</p>
        </div>
        <div class="world-power">
          <span>World power</span>
          <strong>${worldPower}%</strong>
          <small>Raised by targets and strong concepts</small>
        </div>
      </section>

      <section class="world-stage" data-facing="north" data-walking="false" style="--walk-step: 0; --road-scroll: 0px; --road-scroll-neg: 0px; --road-side-scroll: 0px;" aria-label="First person study world simulation">
        <div class="world-landmarks" aria-label="Enter world landmarks">
          ${renderWorldLandmarks()}
        </div>
        <div class="world-hud">
          <span>Facing <strong data-world-facing>north</strong></span>
          <span>Road marker <strong data-world-position>0, 2</strong></span>
          <span>Region <strong data-world-region>Skyline</strong></span>
        </div>
        <div class="world-skyline">
          <span class="world-sun"></span>
          <span class="cloud cloud-one"></span>
          <span class="cloud cloud-two"></span>
        </div>
        <div class="mountains mountain-back"></div>
        <div class="mountains mountain-front"></div>
        <div class="world-ground"></div>
        <div class="block-grid" aria-hidden="true"></div>
        <div class="world-road-perspective">
          <span></span>
        </div>
        <div class="world-depth-layers">${renderWorldObjects()}</div>
        <div class="world-compass" aria-hidden="true">
          <span>N</span><span>E</span><span>S</span><span>W</span>
        </div>
        <div class="world-enter-prompt">${renderWorldPrompt()}</div>
        <div class="world-mini-map" aria-label="Study world mini map">${renderWorldMap()}</div>
        <div class="world-quest-log">
          ${renderWorldQuestLog(dashboard)}
        </div>

        <div class="world-controls" aria-label="Move in the study world">
          <button type="button" data-world-move="forward">Walk forward</button>
          <div>
            <button type="button" data-world-turn="left">Turn left</button>
            <button type="button" data-world-move="back">Step back</button>
            <button type="button" data-world-turn="right">Turn right</button>
          </div>
        </div>
      </section>

      <section class="boss-panel hidden" aria-live="polite">
        <div class="palace-room-header">
          <div>
            <p class="kicker">Boss Arena</p>
            <h2>Misconception battle</h2>
          </div>
          <button type="button" data-close-boss>Close Arena</button>
        </div>
        <div class="boss-battle">
          <div class="boss-creature">
            <span></span>
            <strong>Confusion Core</strong>
          </div>
          <div class="boss-question">
            <h3>Boss attack</h3>
            <p>Explain one weak concept from memory. Then write the mistake students usually make with it.</p>
            <textarea data-boss-answer placeholder="Your counter-attack..."></textarea>
            <button type="button" data-check-boss>Attack with answer</button>
            <p class="boss-feedback empty">A strong answer damages the boss.</p>
          </div>
        </div>
      </section>

      <section class="palace-room-panel hidden" aria-live="polite">
        <div class="palace-room-header">
          <div>
            <p class="kicker">Memory Palace Rooms</p>
            <h2>Each room is a recall test.</h2>
          </div>
          <button type="button" data-close-palace>Close Palace</button>
        </div>
        <div class="world-room-grid">${rooms}</div>
        <div class="world-room-detail">
          <h3>Choose a room</h3>
          <p>Click a concept room to test whether you can explain it without notes.</p>
        </div>
      </section>
    </div>
  `;
}

async function loadWorld() {
  if (!worldContent) return;
  const dashboard = await api("/api/dashboard");
  worldState.x = 0;
  worldState.y = 2;
  worldState.dir = 0;
  worldState.step = 0;
  worldState.walking = false;
  worldContent.innerHTML = renderStudyWorld(dashboard);
  updateWorldStage();
}

worldContent?.addEventListener("click", (event) => {
  const turnButton = event.target.closest("[data-world-turn]");
  if (turnButton) {
    worldState.dir = (worldState.dir + (turnButton.dataset.worldTurn === "left" ? 3 : 1)) % 4;
    updateWorldStage();
    return;
  }

  const moveButton = event.target.closest("[data-world-move]");
  if (moveButton) {
    const vector = worldVectors[worldState.dir];
    const sign = moveButton.dataset.worldMove === "back" ? -1 : 1;
    worldState.x = Math.max(-3, Math.min(3, worldState.x + vector.x * sign));
    worldState.y = Math.max(-3, Math.min(3, worldState.y + vector.y * sign));
    worldState.step += sign;
    worldState.walking = true;
    updateWorldStage();
    window.setTimeout(() => {
      worldState.walking = false;
      updateWorldStage();
    }, 420);
    return;
  }

  if (event.target.closest("[data-open-boss]")) {
    worldContent.querySelector(".boss-panel")?.classList.remove("hidden");
    worldContent.querySelector(".boss-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (event.target.closest("[data-close-boss]")) {
    worldContent.querySelector(".boss-panel")?.classList.add("hidden");
    return;
  }

  if (event.target.closest("[data-check-boss]")) {
    const answer = worldContent.querySelector("[data-boss-answer]")?.value.trim() || "";
    const feedback = worldContent.querySelector(".boss-feedback");
    if (answer.length < 55) {
      feedback.textContent = "The boss blocked it. Add a definition, an example, and the common mistake.";
      feedback.className = "boss-feedback needs-work";
    } else {
      feedback.textContent = "Critical hit. You weakened a misconception and earned a battle mark.";
      feedback.className = "boss-feedback strong";
      addActivity("Won a Boss Arena misconception battle.");
    }
    return;
  }

  if (event.target.closest("[data-open-palace]")) {
    worldContent.querySelector(".palace-room-panel")?.classList.remove("hidden");
    worldContent.querySelector(".palace-room-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (event.target.closest("[data-close-palace]")) {
    worldContent.querySelector(".palace-room-panel")?.classList.add("hidden");
    return;
  }

  const labButton = event.target.closest("[data-sim-topic]");
  if (labButton) {
    openSimulationLab(labButton.dataset.simTopic);
    return;
  }

  const room = event.target.closest("[data-memory-room]");
  if (room) {
    const concept = room.dataset.memoryRoom;
    const topic = room.dataset.roomTopic;
    const score = Number(room.dataset.roomScore || 0);
    const prompt = score >= 75
      ? "Make it harder: explain it, then create your own example."
      : "Explain it simply first. If you get stuck, write the smallest clue you remember.";
    const detail = worldContent.querySelector(".world-room-detail");
    detail.innerHTML = `
      <h3>${escapeHtml(concept)}</h3>
      <p><strong>${escapeHtml(topic)}</strong> memory test. ${escapeHtml(prompt)}</p>
      <textarea data-room-answer placeholder="Explain ${escapeHtml(concept)} without looking at notes."></textarea>
      <button type="button" data-check-memory>Check memory</button>
      <p class="room-feedback empty">Your answer stays on this device.</p>
    `;
    detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }

  if (event.target.closest("[data-check-memory]")) {
    const detail = worldContent.querySelector(".world-room-detail");
    const answer = detail.querySelector("[data-room-answer]")?.value.trim() || "";
    const feedback = detail.querySelector(".room-feedback");
    if (answer.length < 35) {
      feedback.textContent = "Too short. Try one definition, one example, and one common mistake.";
      feedback.className = "room-feedback needs-work";
    } else {
      feedback.textContent = "Good recall attempt. Now close your eyes and say it once without reading.";
      feedback.className = "room-feedback strong";
      addActivity("Completed a Memory Palace room recall test.");
    }
  }
});

studyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = studyForm.querySelector("button");
  const formData = new FormData(studyForm);
  const payload = {
    subject: formData.get("subject").trim(),
    topic: formData.get("topic").trim(),
    level: formData.get("level"),
  };

  setBusy(button, true, "Generating...");
  resultsEl.classList.add("hidden");

  try {
    currentSession = await api("/api/study/start", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    applySimulationConfig(payload.topic);
    renderQuestions(currentSession.questions);
    questionForm.classList.remove("hidden");
    questionForm.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    resultsEl.classList.remove("hidden");
    resultsEl.innerHTML = `<div class="message error">${escapeHtml(error.message)}</div>`;
  } finally {
    setBusy(button, false);
  }
});

function renderQuestions(questions) {
  questionsEl.innerHTML = questions
    .map(
      (question, index) => `
        <article class="question-card">
          <div class="question-meta">Question ${index + 1} · ${escapeHtml(question.concept)}</div>
          <h3>${escapeHtml(question.question)}</h3>
          <textarea name="${escapeHtml(question.id)}" required minlength="1" placeholder="Type your answer here"></textarea>
        </article>
      `
    )
    .join("");
}

questionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentSession) return;
  const button = questionForm.querySelector("button");
  const formData = new FormData(questionForm);
  const answers = currentSession.questions.map((question) => ({
    question_id: question.id,
    answer: formData.get(question.id),
  }));

  setBusy(button, true, "Grading...");
  try {
    const graded = await api("/api/study/submit", {
      method: "POST",
      body: JSON.stringify({ session_id: currentSession.session_id, answers }),
    });
    renderResults(graded);
    resultsEl.classList.remove("hidden");
    resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    loadDashboard();
  } catch (error) {
    resultsEl.classList.remove("hidden");
    resultsEl.innerHTML = `<div class="message error">${escapeHtml(error.message)}</div>`;
  } finally {
    setBusy(button, false);
  }
});

function renderResults(data) {
  const conceptRows = data.concept_results
    .map(
      (result) => `
        <li class="concept-row ${result.mastery_level}">
          <span>
            <strong>${escapeHtml(result.concept)}</strong>
            <small>${escapeHtml(result.feedback)}</small>
          </span>
          <b>${result.score}%</b>
        </li>
      `
    )
    .join("");

  const lessonSections = data.lesson.sections
    .map(
      (section) => `
        <article class="lesson-section">
          <h3>${escapeHtml(section.concept)}</h3>
          <p>${escapeHtml(section.explanation)}</p>
          <p><strong>Example:</strong> ${escapeHtml(section.example)}</p>
        </article>
      `
    )
    .join("");

  resultsEl.innerHTML = `
    <div class="section-heading">
      <p class="kicker">Results</p>
      <h2>Score: ${data.overall_score}%</h2>
      <p>The tutor built a lesson from the weak concepts and saved revision dates.</p>
    </div>
    <ul class="concept-list">${conceptRows}</ul>
    <div class="lesson">
      <h2>${escapeHtml(data.lesson.lesson_title)}</h2>
      ${lessonSections}
      <div class="followups">
        <strong>Follow-up questions</strong>
        <ol>${data.lesson.follow_up_questions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
      </div>
    </div>
  `;
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  const masteryCards = data.mastery.length
    ? data.mastery
        .map(
          (item) => `
            <article class="memory-card ${item.mastery_level}">
              <div>
                <h3>${escapeHtml(item.concept)}</h3>
                <p>${escapeHtml(item.subject)} · ${escapeHtml(item.topic)}</p>
              </div>
              <span>${item.last_score}% · ${escapeHtml(item.mastery_level)}</span>
              <small>Next revision: ${new Date(item.next_revision_at).toLocaleString()}</small>
              <div class="review-actions">
                <button data-review="${escapeHtml(item.concept)}" data-remembered="true">Remembered</button>
                <button data-review="${escapeHtml(item.concept)}" data-remembered="false">Forgot</button>
              </div>
            </article>
          `
        )
        .join("")
    : `<p class="empty">No memory yet. Complete a diagnostic first.</p>`;

  const due = data.revision_due.length
    ? data.revision_due.map((item) => `<li>${escapeHtml(item.concept)} · ${escapeHtml(item.topic)}</li>`).join("")
    : `<li>Nothing due right now.</li>`;

  const flashcards = renderFlashcardReview(data.flashcards, "dashboard-flashcards");

  dashboardContent.innerHTML = `
    <section class="dashboard-block">
      <h3>Concept mastery</h3>
      <div class="card-list">${masteryCards}</div>
    </section>
    <section class="dashboard-block">
      <h3>Revision due</h3>
      <ul class="due-list">${due}</ul>
    </section>
    <section class="dashboard-block wide">
      <h3>Recent flashcards</h3>
      <div class="card-list" data-flashcard-mount="dashboard-flashcards">${flashcards}</div>
    </section>
  `;
  flashcardDecks.set("dashboard-flashcards", { cards: data.flashcards, index: 0 });

  dashboardContent.querySelectorAll("[data-review]").forEach((button) => {
    button.addEventListener("click", async () => {
      await api("/api/review", {
        method: "POST",
        body: JSON.stringify({
          concept: button.dataset.review,
          remembered: button.dataset.remembered === "true",
        }),
      });
      loadDashboard();
    });
  });
}

notesForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = notesForm.querySelector("button");
  const formData = new FormData(notesForm);
  setBusy(button, true, "Creating...");
  try {
    const data = await api("/api/notes", {
      method: "POST",
      body: JSON.stringify({
        title: formData.get("title").trim(),
        body: formData.get("body").trim(),
      }),
    });
    mountFlashcardDeck(notesOutput, data.flashcards, "notes-flashcards");
    loadDashboard();
  } catch (error) {
    notesOutput.innerHTML = `<div class="message error">${escapeHtml(error.message)}</div>`;
  } finally {
    setBusy(button, false);
  }
});

function setDefaultExamDate() {
  const dateInput = examForm?.querySelector('input[name="exam_date"]');
  if (!dateInput || dateInput.value) return;
  const date = new Date();
  date.setDate(date.getDate() + 21);
  dateInput.value = date.toISOString().slice(0, 10);
}

function parsePlanDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatPlanDate(value, options = {}) {
  return parsePlanDate(value).toLocaleDateString(undefined, options);
}

function buildCalendarMonths(plan) {
  const byDate = new Map(plan.days.map((day) => [day.date, day]));
  const start = parsePlanDate(plan.days[0]?.date || new Date().toISOString().slice(0, 10));
  const end = parsePlanDate(plan.exam_date);
  const months = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  const last = new Date(end.getFullYear(), end.getMonth(), 1);

  while (cursor <= last) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let index = 0; index < firstDay.getDay(); index += 1) {
      cells.push({ empty: true });
    }

    for (let dateNumber = 1; dateNumber <= daysInMonth; dateNumber += 1) {
      const date = new Date(year, month, dateNumber);
      const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(dateNumber).padStart(2, "0")}`;
      cells.push({
        key,
        dateNumber,
        planDay: byDate.get(key),
        isExam: key === plan.exam_date,
        isPast: date < start,
      });
    }

    months.push({
      title: firstDay.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
      cells,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
}

function getCalendarDayKind(day) {
  if (!day) return "rest";
  if (day.target.toLowerCase().includes("revise") || day.minutes.revise >= day.minutes.learn) return "revision";
  return "study";
}

function renderCalendarMonth(month, today, plan) {
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const cells = month.cells
    .map((cell) => {
      if (cell.empty) return `<div class="calendar-cell empty-cell" aria-hidden="true"></div>`;
      const day = cell.planDay;
      const kind = getCalendarDayKind(day);
      const detailId = day ? `${plan.id}-${day.date}` : "";
      const cellTag = day ? "button" : "div";
      const classes = [
        "calendar-cell",
        day ? "planned" : "",
        `kind-${kind}`,
        cell.key === today ? "today" : "",
        cell.isExam ? "exam-date" : "",
        cell.isPast ? "outside-plan" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `
        <${cellTag} class="${classes}" ${day ? `type="button" data-detail-id="${detailId}" aria-label="Open target for ${formatPlanDate(day.date, { day: "numeric", month: "short" })}"` : ""}>
          <div class="calendar-date-row">
            <strong>${cell.dateNumber}</strong>
            ${day ? `<span>Day ${day.day}</span>` : ""}
            ${cell.isExam ? `<span class="exam-badge">Exam</span>` : ""}
          </div>
          ${
            day
              ? `
                <h3>${escapeHtml(day.target)}</h3>
                <p>${escapeHtml(day.reminder)}</p>
                <div class="calendar-time">
                  <span>L ${day.minutes.learn}m</span>
                  <span>P ${day.minutes.practice}m</span>
                  <span>R ${day.minutes.revise}m</span>
                </div>
              `
              : `<p class="calendar-rest">No target</p>`
          }
        </${cellTag}>
      `;
    })
    .join("");

  return `
    <section class="calendar-month" data-month-start="${month.year}-${String(month.month + 1).padStart(2, "0")}-01">
      <h3>${escapeHtml(month.title)}</h3>
      <div class="calendar-weekdays">${weekdays.map((day) => `<span>${day}</span>`).join("")}</div>
      <div class="calendar-grid">${cells}</div>
    </section>
  `;
}

function renderExamPlan(plan) {
  const liveDaysLeft = daysUntil(plan.exam_date);
  const today = new Date().toISOString().slice(0, 10);
  const calendarMonths = buildCalendarMonths(plan).map((month) => renderCalendarMonth(month, today, plan)).join("");
  const nextDay = plan.days.find((day) => day.date >= today) || plan.days[plan.days.length - 1];
  const dayDetails = plan.days
    .map(
      (day) => `
        <article class="day-detail-card ${day.date === nextDay?.date ? "active" : "hidden"}" data-detail-card="${plan.id}-${day.date}">
          <div class="day-detail-top">
            <span>${formatPlanDate(day.date, { weekday: "long", day: "numeric", month: "long" })}</span>
            <strong>Day ${day.day}</strong>
          </div>
          <h3>${escapeHtml(day.target)}</h3>
          <ul>${day.tasks.map((task) => `<li>${escapeHtml(task)}</li>`).join("")}</ul>
          <div class="time-split">
            <span>Learn ${day.minutes.learn}m</span>
            <span>Practice ${day.minutes.practice}m</span>
            <span>Revise ${day.minutes.revise}m</span>
          </div>
          <p class="reminder">Reminder: ${escapeHtml(day.reminder)}</p>
        </article>
      `
    )
    .join("");

  return `
    <section class="exam-plan" data-exam-plan-id="${escapeHtml(plan.id)}">
      <div class="exam-summary">
        <div>
          <p class="kicker">Saved Plan</p>
          <h2>${escapeHtml(plan.exam_name)}</h2>
          <p>Exam date: ${new Date(plan.exam_date).toLocaleDateString()} · ${liveDaysLeft} day(s) left</p>
        </div>
        <div class="plan-metrics">
          <span><strong>${plan.summary.total_topics}</strong> topics</span>
          <span><strong>${plan.summary.study_days}</strong> study days</span>
          <span><strong>${plan.daily_minutes}</strong> min/day</span>
        </div>
      </div>
      <div class="strategy-card">
        <strong>AI tutor strategy</strong>
        <p>${escapeHtml(plan.summary.strategy)}</p>
        <p>${escapeHtml(plan.summary.pace)}</p>
      </div>
      ${
        nextDay
          ? `
            <div class="today-target">
              <span>Next target</span>
              <strong>${formatPlanDate(nextDay.date, { weekday: "short", day: "numeric", month: "short" })}</strong>
              <p>${escapeHtml(nextDay.target)}</p>
            </div>
          `
          : ""
      }
      <div class="topic-pills">${plan.topics.map((topic) => `<span>${escapeHtml(topic)}</span>`).join("")}</div>
      <div class="calendar-legend" aria-label="Calendar color key">
        <span><i class="legend-study"></i> Study day</span>
        <span><i class="legend-revision"></i> Revision day</span>
        <span><i class="legend-today"></i> Today</span>
        <span><i class="legend-exam"></i> Exam date</span>
      </div>
      <div class="calendar-detail-panel">
        <div>
          <p class="kicker">Click a Date</p>
          <h2>Daily target</h2>
        </div>
        <div class="day-detail-list">${dayDetails}</div>
      </div>
      <div class="exam-calendar">${calendarMonths}</div>
    </section>
  `;
}

function renderExamJumpButtons(plans) {
  return `
    <div class="exam-jump-strip" aria-label="Jump to exam calendar">
      ${plans
        .map((plan) => {
          const days = daysUntil(plan.exam_date);
          const label = days === 0 ? `${plan.exam_name} today` : `${plan.exam_name} in ${days} day${days === 1 ? "" : "s"}`;
          return `<button type="button" data-jump-exam="${escapeHtml(plan.id)}">${escapeHtml(label)}</button>`;
        })
        .join("")}
    </div>
  `;
}

async function loadExamPlans() {
  if (!examOutput) return;
  const data = await api("/api/exam-plans");
  if (!data.plans.length) {
    examOutput.innerHTML = `<p class="empty">No exam plan yet. Create one above.</p>`;
    return;
  }
  const uniquePlans = [];
  const seenExamNames = new Set();
  data.plans.forEach((plan) => {
    const key = plan.exam_name.trim().toLowerCase();
    if (seenExamNames.has(key)) return;
    seenExamNames.add(key);
    uniquePlans.push(plan);
  });
  examOutput.innerHTML = `${renderExamJumpButtons(uniquePlans)}${uniquePlans.map(renderExamPlan).join("")}`;
}

examOutput?.addEventListener("click", (event) => {
  const jumpButton = event.target.closest("[data-jump-exam]");
  if (jumpButton) {
    const plan = examOutput.querySelector(`[data-exam-plan-id="${CSS.escape(jumpButton.dataset.jumpExam)}"]`);
    const examCell = plan?.querySelector(".calendar-cell.exam-date");
    (examCell || plan)?.scrollIntoView({ behavior: "smooth", block: "center" });
    plan?.querySelectorAll(".calendar-cell.selected").forEach((cell) => cell.classList.remove("selected"));
    examCell?.classList.add("selected");
    return;
  }

  const dateButton = event.target.closest(".calendar-cell[data-detail-id]");
  if (!dateButton) return;
  const plan = dateButton.closest(".exam-plan");
  const detailId = dateButton.dataset.detailId;
  plan.querySelectorAll(".calendar-cell.selected").forEach((cell) => cell.classList.remove("selected"));
  dateButton.classList.add("selected");
  plan.querySelectorAll(".day-detail-card").forEach((card) => {
    card.classList.toggle("hidden", card.dataset.detailCard !== detailId);
    card.classList.toggle("active", card.dataset.detailCard === detailId);
  });
  plan.querySelector(".calendar-detail-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

examForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = examForm.querySelector("button");
  const formData = new FormData(examForm);
  setBusy(button, true, "Planning...");
  try {
    const data = await api("/api/exam-plans", {
      method: "POST",
      body: JSON.stringify({
        exam_name: formData.get("exam_name").trim(),
        exam_date: formData.get("exam_date"),
        syllabus: formData.get("syllabus").trim(),
        daily_minutes: Number(formData.get("daily_minutes")),
      }),
    });
    examOutput.innerHTML = renderExamPlan(data.plan);
  } catch (error) {
    examOutput.innerHTML = `<div class="message error">${escapeHtml(error.message)}</div>`;
  } finally {
    setBusy(button, false);
  }
});

const canvas = document.querySelector("#force-canvas");
const ctx = canvas.getContext("2d");
const forceInput = document.querySelector("#force");
const massInput = document.querySelector("#mass");
const forceValue = document.querySelector("#force-value");
const massValue = document.querySelector("#mass-value");
const accelValue = document.querySelector("#accel-value");
const forceLabel = document.querySelector("#force-label");
const massLabel = document.querySelector("#mass-label");
const metricLabel = document.querySelector("#metric-label");
const forceUnit = document.querySelector("#force-unit");
const massUnit = document.querySelector("#mass-unit");
const metricUnit = document.querySelector("#metric-unit");
const simTitle = document.querySelector("#sim-title");
const simDescription = document.querySelector("#sim-description");
const playSimulation = document.querySelector("#play-simulation");
const resetSimulation = document.querySelector("#reset-simulation");
const simStatus = document.querySelector("#sim-status");
const simulationGenerator = document.querySelector("#simulation-generator");
const simulationTopicInput = document.querySelector("#simulation-topic");
let simulationPlaying = false;
let simulationFrame = null;
let simulationStart = 0;
let currentSimulationKey = "newton";

const simulationConfigs = {
  newton: {
    title: "Newton's second law simulation",
    description: "Press play and watch force and mass change automatically.",
    labels: ["Force", "Mass", "Acceleration"],
    units: ["N", "kg", "m/s²"],
    ranges: [[1, 50, 20], [1, 20, 5]],
    metric: (a, b) => a / b,
    ready: "Ready: stronger force creates more acceleration.",
    complete: "Demo complete: acceleration depends on both force and mass.",
    scenes: [
      { duration: 2500, from: [8, 12], to: [20, 12], message: "Scene 1: same mass, stronger force, acceleration rises." },
      { duration: 2500, from: [20, 12], to: [20, 4], message: "Scene 2: same force, lower mass, acceleration rises again." },
      { duration: 2500, from: [20, 4], to: [12, 16], message: "Scene 3: weaker force and heavier mass make acceleration smaller." },
    ],
  },
  derivatives: {
    title: "Derivative tangent simulation",
    description: "Watch two points come together until a secant line becomes a tangent line.",
    labels: ["Point x", "Gap h", "Slope"],
    units: ["", "", ""],
    ranges: [[-5, 5, 1], [1, 10, 8]],
    metric: (x, h) => 2 * x + h / 5,
    ready: "Ready: the gap starts wide, then shrinks toward a tangent.",
    complete: "Demo complete: as h shrinks, the secant slope approaches the derivative.",
    scenes: [
      { duration: 2600, from: [-3, 9], to: [0, 6], message: "Scene 1: a secant line measures average change across a wide gap." },
      { duration: 2600, from: [0, 6], to: [2, 2], message: "Scene 2: the two points move closer together." },
      { duration: 2600, from: [2, 2], to: [2, 1], message: "Scene 3: the secant almost becomes the tangent at one point." },
    ],
  },
  photosynthesis: {
    title: "Photosynthesis flow simulation",
    description: "Watch light and water drive glucose production in a leaf.",
    labels: ["Light", "Water", "Glucose"],
    units: ["%", "%", "%"],
    ranges: [[0, 100, 55], [0, 100, 60]],
    metric: (light, water) => Math.sqrt(light * water),
    ready: "Ready: glucose rises when both light and water are available.",
    complete: "Demo complete: photosynthesis needs inputs working together.",
    scenes: [
      { duration: 2500, from: [25, 70], to: [80, 70], message: "Scene 1: more light gives the leaf more energy." },
      { duration: 2500, from: [80, 30], to: [80, 85], message: "Scene 2: water also matters; light alone is not enough." },
      { duration: 2500, from: [40, 40], to: [95, 95], message: "Scene 3: strong light plus enough water creates more glucose." },
    ],
  },
  fractions: {
    title: "Equivalent fractions simulation",
    description: "Watch the same amount split into different numbers of equal parts.",
    labels: ["Numerator", "Denominator", "Value"],
    units: ["", "parts", ""],
    ranges: [[1, 10, 1], [2, 12, 2]],
    metric: (num, den) => Math.min(num, den) / Math.max(den, 1),
    ready: "Ready: the same value can be represented with different pieces.",
    complete: "Demo complete: equivalent fractions keep the same shaded amount.",
    scenes: [
      { duration: 2500, from: [1, 2], to: [2, 4], message: "Scene 1: 1/2 and 2/4 shade the same amount." },
      { duration: 2500, from: [2, 4], to: [3, 6], message: "Scene 2: more pieces can still represent the same half." },
      { duration: 2500, from: [3, 6], to: [4, 8], message: "Scene 3: equivalent fractions look different but have equal value." },
    ],
  },
  generic: {
    title: "Concept map simulation",
    description: "Watch a topic move from basic ideas into connected understanding.",
    labels: ["Clarity", "Examples", "Mastery"],
    units: ["%", "%", "%"],
    ranges: [[0, 100, 30], [0, 100, 20]],
    metric: (clarity, examples) => clarity * 0.55 + examples * 0.45,
    ready: "Ready: stronger definitions plus examples create better mastery.",
    complete: "Demo complete: understanding grows when ideas connect to examples.",
    scenes: [
      { duration: 2400, from: [20, 15], to: [55, 25], message: "Scene 1: first build a clear definition." },
      { duration: 2400, from: [55, 25], to: [65, 75], message: "Scene 2: examples make the idea usable." },
      { duration: 2400, from: [65, 75], to: [92, 88], message: "Scene 3: connected ideas become mastery." },
    ],
  },
};

function titleCaseTopic(topic = "") {
  return topic
    .trim()
    .split(/\s+/)
    .map((part, index) => {
      const lowered = part.toLowerCase();
      if (index > 0 && ["and", "or", "of", "the", "a", "an", "to", "in"].includes(lowered)) return lowered;
      return part.slice(0, 1).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(" ");
}

function topicWords(topic = "") {
  const words = topic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2);
  return words.length ? words.slice(0, 4) : ["topic"];
}

function hashText(value = "") {
  return [...value].reduce((hash, char) => ((hash << 5) - hash + char.charCodeAt(0)) | 0, 0);
}

function pickFrom(items, seed, offset = 0) {
  return items[Math.abs(seed + offset) % items.length];
}

function generatedConcepts(topic = "") {
  const words = topicWords(topic).filter((word) => !["and", "the", "with", "from", "versus", "between", "into", "over", "under"].includes(word));
  const fallback = ["input", "process", "result", "feedback"];
  return [...words, ...fallback].slice(0, 5);
}

function topicHas(topic, words) {
  const lowered = ` ${topic.toLowerCase()} `;
  return words.some((word) => lowered.includes(word));
}

function classifyGeneratedTopic(topic = "") {
  if (topicHas(topic, ["orbit", "planet", "gravity", "moon", "solar", "space", "satellite"])) return "orbit";
  if (topicHas(topic, ["atom", "molecule", "reaction", "acid", "base", "bond", "chemical", "chemistry", "electron"])) return "chemistry";
  if (topicHas(topic, ["plant", "cell", "blood", "heart", "body", "ecosystem", "food chain", "photosynthesis", "biology", "respiration"])) return "biology";
  if (topicHas(topic, ["profit", "market", "money", "business", "demand", "supply", "economy", "price", "revenue", "cost", "trade"])) return "economics";
  if (topicHas(topic, ["democracy", "government", "society", "election", "rights", "community", "law", "trust", "citizen"])) return "society";
  if (topicHas(topic, ["equation", "algebra", "graph", "function", "derivative", "fraction", "ratio", "geometry", "math"])) return "math";
  if (topicHas(topic, ["force", "motion", "energy", "friction", "speed", "velocity", "electric", "current", "magnet", "wave", "sound", "light"])) return "physics";
  return "procedural";
}

function inferSimulationBlueprint(topic = "", concepts = []) {
  const lowered = topic.toLowerCase();
  const main = titleCaseTopic(concepts[0] || "Core idea");
  const support = titleCaseTopic(concepts[1] || "Evidence");
  const result = titleCaseTopic(concepts[2] || "Outcome");
  const has = (words) => words.some((word) => lowered.includes(word));
  if (has(["cycle", "circulation", "loop", "recycle", "seasons", "water cycle", "life cycle"])) {
    return {
      model: "cycle",
      flow: "cycle",
      visualMode: "ecosystem",
      connectorMode: "waves",
      backdrop: "terrain",
      equationMode: "bottleneck",
      labels: [`${main} input`, "Loop continuity", "Cycle health"],
      roles: ["source", "transform", "store", "return", "feedback"],
      description: `A cycle model for ${topic}: material or information moves through stages and returns as feedback.`,
      ready: `Ready: strengthen ${main.toLowerCase()} and keep the loop continuous.`,
      complete: "Demo complete: cycles work when every stage keeps the next stage supplied.",
      sceneText: ["A source feeds the first stage.", "Continuity keeps the loop from breaking.", "Feedback stabilizes the full cycle."],
    };
  }
  if (has(["history", "ancient", "empire", "war", "revolution", "evolution", "timeline", "civilization", "independence", "movement"])) {
    return {
      model: "timeline",
      flow: "chain",
      visualMode: "timeline",
      connectorMode: "rails",
      backdrop: "stage",
      equationMode: "weighted",
      labels: ["Pressure before", "Turning point", "Historical impact"],
      roles: ["context", "trigger", "turning point", "consequence", "legacy"],
      description: `A timeline model for ${topic}: context builds pressure, a turning point changes direction, and consequences spread.`,
      ready: "Ready: move pressure and turning-point strength to see the historical impact.",
      complete: "Demo complete: events make sense when context, triggers, and consequences are connected.",
      sceneText: ["Context builds pressure before the main change.", "A turning point redirects the story.", "Consequences spread into the legacy."],
    };
  }
  if (has(["compare", "difference", "versus", " vs ", "similar", "contrast", "better", "pros", "cons"])) {
    return {
      model: "comparison",
      flow: "split",
      visualMode: "market",
      connectorMode: "arrows",
      backdrop: "graphpaper",
      equationMode: "threshold",
      labels: [`${main} strength`, `${support} strength`, "Best fit"],
      roles: ["side A", "side B", "shared feature", "tradeoff", "decision"],
      description: `A comparison model for ${topic}: two sides are tested against shared criteria and tradeoffs.`,
      ready: "Ready: adjust both sides and watch the decision balance change.",
      complete: "Demo complete: comparisons need criteria, not just two separate descriptions.",
      sceneText: ["Side A becomes clearer.", "Side B answers with its own strengths.", "Criteria and tradeoffs decide the best fit."],
    };
  }
  if (has(["cause", "effect", "impact", "pollution", "climate", "inflation", "disease", "migration", "growth", "decline", "why"])) {
    return {
      model: "cause-effect",
      flow: "chain",
      visualMode: "machine",
      connectorMode: "pulses",
      backdrop: "blueprint",
      equationMode: "feedback",
      labels: ["Cause strength", "System resistance", "Final impact"],
      roles: ["cause", "amplifier", "barrier", "effect", "feedback"],
      description: `A cause-and-effect model for ${topic}: one driver pushes through barriers and creates visible impact.`,
      ready: "Ready: increase the cause or resistance to see how the impact changes.",
      complete: "Demo complete: effects depend on both the cause and the system it moves through.",
      sceneText: ["The cause starts pushing through the system.", "Resistance changes how much gets through.", "The final impact feeds back into the system."],
    };
  }
  if (has(["write", "essay", "grammar", "language", "speaking", "coding", "programming", "practice", "learn", "skill", "design"])) {
    return {
      model: "skill-builder",
      flow: "stack",
      visualMode: "lab",
      connectorMode: "rails",
      backdrop: "labbench",
      equationMode: "weighted",
      labels: ["Practice quality", "Feedback quality", "Skill level"],
      roles: ["attempt", "feedback", "correction", "repeat", "mastery"],
      description: `A skill-building model for ${topic}: practice, feedback, and correction stack into mastery.`,
      ready: "Ready: improve practice and feedback to raise skill level.",
      complete: "Demo complete: skill grows through repeated attempts plus useful correction.",
      sceneText: ["Practice creates the first attempt.", "Feedback reveals what to fix.", "Correction and repetition build mastery."],
    };
  }
  return {
    model: "system",
    flow: "network",
    visualMode: "signal",
    connectorMode: "pulses",
    backdrop: "matrix",
    equationMode: "feedback",
    labels: [`${main} driver`, `${support} support`, `${result} outcome`],
    roles: ["driver", "support", "process", "constraint", "outcome"],
    description: `A system model for ${topic}: drivers, supports, constraints, and outcomes are connected instead of treated as labels.`,
    ready: `Ready: change ${main.toLowerCase()} and ${support.toLowerCase()} to see the outcome respond.`,
    complete: "Demo complete: a topic becomes easier when you can see its driver, process, constraint, and outcome.",
    sceneText: ["The main driver starts the system.", "Support and constraints reshape the process.", "The outcome changes and sends feedback back through the system."],
  };
}

function buildDomainSimulation(cleanTopic, concepts, domain) {
  const first = titleCaseTopic(concepts[0] || cleanTopic);
  const second = titleCaseTopic(concepts[1] || "support");
  const third = titleCaseTopic(concepts[2] || "output");
  const common = {
    topic: cleanTopic,
    words: concepts,
    generated: true,
  };
  const domains = {
    orbit: {
      ...common,
      kind: "orbit",
      title: `${cleanTopic} orbit simulator`,
      description: "A space model with gravity, speed, orbital path, and stability changing together.",
      labels: ["Gravity pull", "Sideways speed", "Orbit stability"],
      units: ["%", "%", "%"],
      ranges: [[0, 100, 58], [0, 100, 46]],
      metric: (gravity, speed) => Math.max(0, Math.min(100, 100 - Math.abs(gravity - speed) * 1.15)),
      ready: "Ready: balance gravity and sideways speed to make a stable orbit.",
      complete: "Demo complete: stable orbits need enough sideways speed without escaping gravity.",
      scenes: [
        { duration: 2500, from: [85, 20], to: [85, 52], message: "Too little sideways speed falls inward; adding speed opens the orbit." },
        { duration: 2500, from: [40, 80], to: [62, 70], message: "Too much speed escapes; stronger pull bends the path back." },
        { duration: 2500, from: [62, 70], to: [70, 68], message: "Balanced pull and speed create a clean orbit." },
      ],
    },
    chemistry: {
      ...common,
      kind: "chemistry",
      title: `${cleanTopic} reaction simulator`,
      description: "A particle lab where heat and mixing control collisions and reaction rate.",
      labels: ["Heat", "Mixing", "Reaction rate"],
      units: ["%", "%", "%"],
      ranges: [[0, 100, 35], [0, 100, 45]],
      metric: (heat, mix) => Math.max(0, Math.min(100, heat * 0.58 + mix * 0.42)),
      ready: "Ready: hotter, better-mixed particles collide more often.",
      complete: "Demo complete: reaction rate rises when energy and collisions both rise.",
      scenes: [
        { duration: 2400, from: [20, 35], to: [72, 35], message: "Heating particles makes them move faster." },
        { duration: 2400, from: [72, 20], to: [72, 76], message: "Mixing increases the number of useful collisions." },
        { duration: 2400, from: [50, 50], to: [92, 88], message: "High heat plus strong mixing drives the reaction." },
      ],
    },
    biology: {
      ...common,
      kind: "biology",
      title: `${cleanTopic} living-system simulator`,
      description: "A living-system model where inputs and environment change growth or output.",
      labels: [`${first} input`, "Environment", "System output"],
      units: ["%", "%", "%"],
      ranges: [[0, 100, 54], [0, 100, 62]],
      metric: (input, environment) => Math.sqrt(input * environment),
      ready: "Ready: living systems respond when inputs and environment work together.",
      complete: "Demo complete: growth needs both useful inputs and a supportive environment.",
      scenes: [
        { duration: 2500, from: [25, 70], to: [80, 70], message: `${first} improves, but the environment still sets the ceiling.` },
        { duration: 2500, from: [80, 30], to: [80, 82], message: "A healthier environment lets the system use the input." },
        { duration: 2500, from: [45, 45], to: [94, 88], message: "Strong inputs plus strong environment create high output." },
      ],
    },
    economics: {
      ...common,
      kind: "economics",
      title: `${cleanTopic} market simulator`,
      description: "A market model where demand and cost control change the final profit/output.",
      labels: ["Demand", "Cost control", "Profit"],
      units: ["%", "%", "%"],
      ranges: [[0, 100, 48], [0, 100, 52]],
      metric: (demand, control) => Math.max(0, Math.min(100, demand * 0.7 + control * 0.45 - 20)),
      ready: "Ready: profit rises when demand is strong and costs are controlled.",
      complete: "Demo complete: market outcomes need both customers and healthy margins.",
      scenes: [
        { duration: 2500, from: [25, 70], to: [80, 70], message: "More demand raises revenue." },
        { duration: 2500, from: [80, 25], to: [80, 75], message: "Cost control turns revenue into profit." },
        { duration: 2500, from: [45, 45], to: [92, 82], message: "High demand plus cost control creates a strong market result." },
      ],
    },
    society: {
      ...common,
      kind: "society",
      title: `${cleanTopic} society network simulator`,
      description: "A people-network model where participation and trust change social stability.",
      labels: ["Participation", "Trust", "Stability"],
      units: ["%", "%", "%"],
      ranges: [[0, 100, 45], [0, 100, 42]],
      metric: (participation, trust) => Math.max(0, Math.min(100, participation * 0.5 + trust * 0.58 - Math.abs(participation - trust) * 0.18)),
      ready: "Ready: participation creates links, trust makes those links stable.",
      complete: "Demo complete: strong communities need both involvement and trust.",
      scenes: [
        { duration: 2500, from: [25, 45], to: [78, 45], message: "More people join the network, but trust is still thin." },
        { duration: 2500, from: [78, 28], to: [78, 76], message: "Trust turns loose connections into durable cooperation." },
        { duration: 2500, from: [45, 45], to: [88, 84], message: "High participation and high trust make the network stable." },
      ],
    },
    math: {
      ...common,
      kind: "math",
      title: `${cleanTopic} graph simulator`,
      description: "A graph model where changing the input and rule reshapes the output curve.",
      labels: ["Input x", "Rule strength", "Output"],
      units: ["", "%", "%"],
      ranges: [[0, 100, 35], [0, 100, 45]],
      metric: (xValue, rule) => Math.max(0, Math.min(100, xValue * 0.48 + rule * 0.52)),
      ready: "Ready: move the input and rule to reshape the graph.",
      complete: "Demo complete: math changes become visible as a curve, marker, and output.",
      scenes: [
        { duration: 2400, from: [20, 35], to: [65, 35], message: "Changing the input moves the active point." },
        { duration: 2400, from: [65, 25], to: [65, 78], message: "Changing the rule bends the curve." },
        { duration: 2400, from: [35, 40], to: [88, 86], message: "Input and rule together create the final output." },
      ],
    },
    physics: {
      ...common,
      kind: "physics",
      title: `${cleanTopic} physics simulator`,
      description: "A motion model where energy pushes forward while resistance pushes back.",
      labels: ["Energy", "Resistance", "Motion"],
      units: ["%", "%", "%"],
      ranges: [[0, 100, 55], [0, 100, 38]],
      metric: (energy, resistance) => Math.max(0, Math.min(100, energy - resistance * 0.55 + 25)),
      ready: "Ready: energy creates motion, resistance reduces it.",
      complete: "Demo complete: motion depends on the push that remains after resistance.",
      scenes: [
        { duration: 2400, from: [25, 45], to: [82, 45], message: "More energy makes the object move farther." },
        { duration: 2400, from: [82, 20], to: [82, 72], message: "Resistance fights the motion." },
        { duration: 2400, from: [45, 75], to: [92, 22], message: "High energy with low resistance gives strong motion." },
      ],
    },
  };
  return domains[domain];
}

function buildGeneratedSimulation(topic = "") {
  const cleanTopic = titleCaseTopic(topic || "Custom Topic");
  const seed = hashText(cleanTopic);
  const concepts = generatedConcepts(cleanTopic);
  const domain = classifyGeneratedTopic(cleanTopic);
  const domainConfig = buildDomainSimulation(cleanTopic, concepts, domain);
  if (domainConfig) return domainConfig;
  const blueprint = inferSimulationBlueprint(cleanTopic, concepts);
  const palettes = [
    ["#2457ff", "#ff3f6c", "#00b894", "#ffd23f", "#6d28d9", "#f97316"],
    ["#0f766e", "#e11d48", "#facc15", "#2563eb", "#7c2d12", "#16a34a"],
    ["#111827", "#ef4444", "#38bdf8", "#a3e635", "#f59e0b", "#ec4899"],
    ["#4338ca", "#14b8a6", "#f43f5e", "#fbbf24", "#0ea5e9", "#84cc16"],
  ];
  const colors = pickFrom(palettes, seed, 13);
  const shapesByModel = {
    cycle: ["ring", "wave", "circle", "diamond", "ring"],
    timeline: ["bar", "diamond", "circle", "square", "ring"],
    comparison: ["square", "square", "diamond", "bar", "ring"],
    "cause-effect": ["diamond", "wave", "bar", "circle", "ring"],
    "skill-builder": ["bar", "bar", "diamond", "wave", "ring"],
    system: ["circle", "diamond", "wave", "square", "ring"],
  };
  const shapes = shapesByModel[blueprint.model] || shapesByModel.system;
  const rules = ["amplifies", "blocks", "transforms", "balances", "feeds back into", "competes with"];
  const flow = blueprint.flow;
  const visualMode = blueprint.visualMode;
  const connectorMode = blueprint.connectorMode;
  const backdrop = blueprint.backdrop;
  const variables = [
    {
      name: blueprint.labels[0],
      short: titleCaseTopic(concepts[0]),
      effect: pickFrom(rules, seed, 1),
    },
    {
      name: blueprint.labels[1],
      short: titleCaseTopic(concepts[1]),
      effect: pickFrom(rules, seed, 2),
    },
  ];
  const outputName = blueprint.labels[2];
  const entities = concepts.map((concept, index) => ({
    label: titleCaseTopic(concept),
    shape: pickFrom(shapes, seed, index),
    color: pickFrom(colors, seed, index * 3),
    role: blueprint.roles[index] || (index === concepts.length - 1 ? "outcome" : "process"),
    weight: 0.7 + (Math.abs(hashText(concept)) % 9) / 10,
  }));
  const equationMode = blueprint.equationMode;
  const metric = (a, b) => {
    if (equationMode === "threshold") return Math.max(0, Math.min(100, (a + b - 55) * 1.15));
    if (equationMode === "bottleneck") return Math.max(0, Math.min(100, Math.min(a, b) * 0.92 + Math.max(a, b) * 0.08));
    if (equationMode === "feedback") return Math.max(0, Math.min(100, (a * 0.48 + b * 0.36 + Math.sin((a + b) / 24) * 16 + 14)));
    return Math.max(0, Math.min(100, a * entities[0].weight * 0.46 + b * entities[1].weight * 0.38 + 12));
  };
  const scenePairs = [
    [18 + Math.abs(seed % 18), 20 + Math.abs(seed % 14), 42 + Math.abs(seed % 20), 36 + Math.abs(seed % 24)],
    [42 + Math.abs(seed % 18), 32 + Math.abs(seed % 22), 68 + Math.abs(seed % 18), 58 + Math.abs(seed % 26)],
    [62 + Math.abs(seed % 20), 58 + Math.abs(seed % 24), 86 + Math.abs(seed % 12), 80 + Math.abs(seed % 16)],
  ];
  return {
    title: `${cleanTopic} ${blueprint.model} simulator`,
    description: blueprint.description,
    labels: [variables[0].name, variables[1].name, outputName],
    units: ["%", "%", "%"],
    ranges: [[0, 100, scenePairs[0][0]], [0, 100, scenePairs[0][1]]],
    metric,
    ready: blueprint.ready,
    complete: blueprint.complete,
    topic: cleanTopic,
    kind: "procedural",
    model: blueprint.model,
    flow,
    variables,
    entities,
    equationMode,
    visualMode,
    connectorMode,
    backdrop,
    words: concepts,
    generated: true,
    scenes: scenePairs.map(([fromA, fromB, toA, toB], index) => ({
      duration: 2500,
      from: [fromA, fromB],
      to: [toA, toB],
      message: blueprint.sceneText[index],
    })),
  };
}

window.previewGeneratedSimulation = (topic) => {
  const config = buildGeneratedSimulation(topic);
  return {
    kind: config.kind,
    title: config.title,
    labels: config.labels,
    flow: config.flow,
    entities: config.entities.map((entity) => `${entity.label}:${entity.shape}:${entity.role}`),
    equationMode: config.equationMode,
    visualMode: config.visualMode,
    connectorMode: config.connectorMode,
    backdrop: config.backdrop,
    ready: config.ready,
  };
};

function simulationKeyForTopic(topic = "") {
  const lowered = topic.toLowerCase();
  if (lowered.includes("derivative") || lowered.includes("calculus") || lowered.includes("tangent")) return "derivatives";
  if (lowered.includes("photo") || lowered.includes("plant") || lowered.includes("chlorophyll")) return "photosynthesis";
  if (lowered.includes("fraction") || lowered.includes("denominator") || lowered.includes("numerator")) return "fractions";
  if (lowered.includes("newton") || lowered.includes("force") || lowered.includes("motion")) return "newton";
  return "generic";
}

function activeSimulation() {
  return simulationConfigs[currentSimulationKey] || simulationConfigs.generic;
}

function applySimulationConfig(topic = "", forceGenerated = false) {
  stopSimulation();
  const key = simulationKeyForTopic(topic);
  if (forceGenerated || key === "generic") {
    simulationConfigs.generated = buildGeneratedSimulation(topic);
    currentSimulationKey = "generated";
  } else {
    currentSimulationKey = key;
  }
  const config = activeSimulation();
  if (simulationTopicInput && topic) simulationTopicInput.value = titleCaseTopic(topic);
  simTitle.textContent = config.title;
  simDescription.textContent = config.description;
  forceLabel.textContent = config.labels[0];
  massLabel.textContent = config.labels[1];
  metricLabel.textContent = config.labels[2];
  forceUnit.textContent = config.units[0];
  massUnit.textContent = config.units[1];
  metricUnit.textContent = config.units[2];
  forceInput.min = config.ranges[0][0];
  forceInput.max = config.ranges[0][1];
  forceInput.value = config.ranges[0][2];
  massInput.min = config.ranges[1][0];
  massInput.max = config.ranges[1][1];
  massInput.value = config.ranges[1][2];
  simStatus.textContent = config.ready;
  drawSimulation(0);
}

function drawCanvasBase() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, "#f7f8fc");
  bg.addColorStop(1, "#fff4df");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawSimulation(progress = 0) {
  const a = Number(forceInput.value);
  const b = Number(massInput.value);
  const config = activeSimulation();
  const metric = config.metric(a, b);
  forceValue.textContent = a;
  massValue.textContent = b;
  accelValue.textContent = metric.toFixed(currentSimulationKey === "fractions" ? 2 : 1);
  drawCanvasBase();
  if (currentSimulationKey === "derivatives") drawDerivativeSimulation(a, b, metric);
  else if (currentSimulationKey === "photosynthesis") drawPhotosynthesisSimulation(a, b, metric, progress);
  else if (currentSimulationKey === "fractions") drawFractionsSimulation(a, b);
  else if (currentSimulationKey === "generated") drawGeneratedSimulation(a, b, metric, progress);
  else if (currentSimulationKey === "generic") drawGenericSimulation(a, b, metric);
  else drawNewtonSimulation(a, b, metric, progress);
}

function drawNewtonSimulation(force, mass, acceleration, progress) {
  ctx.fillStyle = "#d7deef";
  ctx.fillRect(40, 235, 640, 16);
  const motionOffset = progress * Math.min(360, acceleration * 70);
  const boxX = Math.min(520, 80 + motionOffset);
  const boxWidth = 80 + mass * 4;
  const bodyGradient = ctx.createLinearGradient(boxX, 160, boxX + boxWidth, 235);
  bodyGradient.addColorStop(0, "#3657d6");
  bodyGradient.addColorStop(1, "#7c3aed");
  ctx.fillStyle = bodyGradient;
  ctx.fillRect(boxX, 160, boxWidth, 75);
  ctx.fillStyle = "#1b2340";
  ctx.beginPath();
  ctx.arc(boxX + 20, 242, 10, 0, Math.PI * 2);
  ctx.arc(boxX + boxWidth - 20, 242, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 16px Segoe UI";
  ctx.fillText(`${mass} kg`, boxX + 16, 204);
  ctx.strokeStyle = "#e84f5f";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(boxX - 70, 198);
  ctx.lineTo(boxX - 8, 198);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(boxX - 8, 198);
  ctx.lineTo(boxX - 24, 184);
  ctx.lineTo(boxX - 24, 212);
  ctx.closePath();
  ctx.fillStyle = "#e84f5f";
  ctx.fill();
  ctx.fillStyle = "#172033";
  ctx.font = "700 18px Segoe UI";
  ctx.fillText(`F = ${force} N`, boxX - 74, 172);
  ctx.fillText(`a = F / m = ${acceleration.toFixed(1)} m/s²`, 40, 50);
}

function drawDerivativeSimulation(x, h, slope) {
  const originX = 360;
  const originY = 190;
  const scale = 34;
  ctx.strokeStyle = "#c8d2e8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, originY);
  ctx.lineTo(680, originY);
  ctx.moveTo(originX, 40);
  ctx.lineTo(originX, 285);
  ctx.stroke();
  ctx.strokeStyle = "#3657d6";
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let px = -7; px <= 7; px += 0.15) {
    const py = 0.12 * px * px;
    const cx = originX + px * scale;
    const cy = originY - py * scale;
    if (px <= -6.99) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  const hScaled = h / 2;
  const y1 = 0.12 * x * x;
  const y2 = 0.12 * (x + hScaled) * (x + hScaled);
  const p1 = { x: originX + x * scale, y: originY - y1 * scale };
  const p2 = { x: originX + (x + hScaled) * scale, y: originY - y2 * scale };
  const lineSlope = (p2.y - p1.y) / Math.max(p2.x - p1.x, 1);
  ctx.strokeStyle = "#ff6b6b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(p1.x - 140, p1.y - lineSlope * 140);
  ctx.lineTo(p2.x + 140, p2.y + lineSlope * 140);
  ctx.stroke();
  [p1, p2].forEach((point, index) => {
    ctx.fillStyle = index === 0 ? "#7c3aed" : "#ffca3a";
    ctx.beginPath();
    ctx.arc(point.x, point.y, 9, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#172033";
  ctx.font = "700 18px Segoe UI";
  ctx.fillText(`secant slope ≈ ${slope.toFixed(1)}`, 42, 48);
  ctx.fillText(`h = ${h}`, 42, 78);
}

function drawPhotosynthesisSimulation(light, water, glucose, progress) {
  ctx.fillStyle = "#ffca3a";
  ctx.beginPath();
  ctx.arc(92, 78, 34 + light * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0f9f9a";
  ctx.beginPath();
  ctx.ellipse(365, 176, 150, 76, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#43aa8b";
  ctx.beginPath();
  ctx.ellipse(390, 176, 105, 45, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(245, 185);
  ctx.quadraticCurveTo(360, 145, 500, 175);
  ctx.stroke();
  ctx.strokeStyle = "#3657d6";
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const x = 210 + i * 46;
    ctx.beginPath();
    ctx.moveTo(x, 292);
    ctx.bezierCurveTo(x - 20, 260, x + 24, 245, x, 218);
    ctx.stroke();
  }
  ctx.fillStyle = "#7c3aed";
  const bubbles = Math.max(3, Math.round(glucose / 12));
  for (let i = 0; i < bubbles; i++) {
    const angle = i * 0.9 + progress * 3;
    ctx.beginPath();
    ctx.arc(530 + Math.cos(angle) * 55, 132 + Math.sin(angle) * 38, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#172033";
  ctx.font = "700 18px Segoe UI";
  ctx.fillText(`glucose output ≈ ${glucose.toFixed(1)}%`, 42, 48);
  ctx.fillText("light + water -> glucose + oxygen", 42, 78);
}

function drawFractionsSimulation(numerator, denominator) {
  const den = Math.max(1, denominator);
  const num = Math.min(numerator, den);
  ctx.fillStyle = "#172033";
  ctx.font = "700 20px Segoe UI";
  ctx.fillText(`${num}/${den}`, 42, 52);
  const x = 70;
  const y = 116;
  const width = 560;
  const height = 92;
  const partWidth = width / den;
  for (let i = 0; i < den; i++) {
    ctx.fillStyle = i < num ? "#ff6b6b" : "#ffffff";
    ctx.fillRect(x + i * partWidth, y, partWidth, height);
    ctx.strokeStyle = "#243049";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + i * partWidth, y, partWidth, height);
  }
  ctx.fillStyle = "#3657d6";
  ctx.fillRect(x, y + 130, width * (num / den), 24);
  ctx.strokeStyle = "#243049";
  ctx.strokeRect(x, y + 130, width, 24);
  ctx.fillStyle = "#172033";
  ctx.font = "700 17px Segoe UI";
  ctx.fillText("The shaded amount is the value. More pieces can still show the same amount.", 70, 285);
}

function drawGenericSimulation(clarity, examples, mastery) {
  const nodes = [
    { label: "Definition", value: clarity, x: 170, y: 112, color: "#3657d6" },
    { label: "Examples", value: examples, x: 360, y: 212, color: "#ff6b6b" },
    { label: "Mastery", value: mastery, x: 555, y: 112, color: "#0f9f9a" },
  ];
  ctx.strokeStyle = "#c8d2e8";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  ctx.lineTo(nodes[1].x, nodes[1].y);
  ctx.lineTo(nodes[2].x, nodes[2].y);
  ctx.stroke();
  nodes.forEach((node) => {
    ctx.fillStyle = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, 28 + node.value * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 16px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(node.value)}%`, node.x, node.y + 5);
    ctx.fillStyle = "#172033";
    ctx.fillText(node.label, node.x, node.y + 74);
  });
  ctx.textAlign = "left";
}

function drawGeneratedSimulation(input, support, outcome, progress) {
  const config = activeSimulation();
  if (config.kind === "procedural") return drawProceduralGeneratedSimulation(input, support, outcome, progress, config);
  if (config.kind === "orbit") return drawGeneratedOrbit(input, support, outcome, progress, config);
  if (config.kind === "chemistry") return drawGeneratedChemistry(input, support, outcome, progress, config);
  if (config.kind === "biology") return drawGeneratedBiology(input, support, outcome, progress, config);
  if (config.kind === "economics") return drawGeneratedEconomics(input, support, outcome, progress, config);
  if (config.kind === "society") return drawGeneratedSociety(input, support, outcome, progress, config);
  if (config.kind === "math") return drawGeneratedMath(input, support, outcome, progress, config);
  if (config.kind === "physics") return drawGeneratedPhysics(input, support, outcome, progress, config);
  const [core, supportWord, systemWord] = config.words || ["idea", "examples", "connections"];
  const pulse = 0.5 + Math.sin(progress * Math.PI * 2) * 0.5;
  const leftPower = input / 100;
  const rightPower = support / 100;
  const outPower = outcome / 100;

  ctx.fillStyle = "#111827";
  ctx.font = "900 22px Segoe UI";
  ctx.fillText(config.topic, 38, 46);
  ctx.font = "800 13px Segoe UI";
  ctx.fillStyle = "#526079";
  ctx.fillText("Generated simulation model", 40, 70);

  const nodes = [
    { label: core, value: input, x: 128, y: 170, color: "#2457ff", radius: 34 + leftPower * 34 },
    { label: supportWord, value: support, x: 352, y: 112, color: "#ff3f6c", radius: 32 + rightPower * 32 },
    { label: systemWord, value: outcome, x: 560, y: 180, color: "#00b894", radius: 36 + outPower * 42 },
  ];

  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(17,24,39,0.12)";
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  ctx.bezierCurveTo(230, 245, 280, 48, nodes[1].x, nodes[1].y);
  ctx.bezierCurveTo(430, 70, 455, 240, nodes[2].x, nodes[2].y);
  ctx.stroke();

  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = 5 + pulse * 5;
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  ctx.bezierCurveTo(230, 245, 280, 48, nodes[1].x, nodes[1].y);
  ctx.bezierCurveTo(430, 70, 455, 240, nodes[2].x, nodes[2].y);
  ctx.stroke();

  nodes.forEach((node, index) => {
    ctx.fillStyle = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 18px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(node.value)}%`, node.x, node.y + 4);
    ctx.fillStyle = "#111827";
    ctx.font = "900 14px Segoe UI";
    ctx.fillText(node.label.toUpperCase(), node.x, node.y + node.radius + 24);
    if (index < 2) {
      ctx.fillStyle = "rgba(17,24,39,0.72)";
      ctx.font = "800 12px Segoe UI";
      ctx.fillText(index === 0 ? "cause" : "support", node.x, node.y - node.radius - 12);
    }
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(17,24,39,0.08)";
  ctx.fillRect(40, 272, 640, 18);
  ctx.fillStyle = "#111827";
  ctx.fillRect(40, 272, Math.max(8, 640 * outPower), 18);
  ctx.fillStyle = "#111827";
  ctx.font = "900 13px Segoe UI";
  ctx.fillText(`Outcome strength: ${Math.round(outcome)}%`, 40, 310);
}

function drawGeneratedHeader(config, subtitle) {
  ctx.fillStyle = "#111827";
  ctx.font = "900 22px Segoe UI";
  ctx.fillText(config.topic, 38, 42);
  ctx.font = "800 13px Segoe UI";
  ctx.fillStyle = "#526079";
  ctx.fillText(subtitle, 40, 66);
}

function drawProceduralBackdrop(config, input, support, outcome, progress) {
  const palette = config.entities.map((entity) => entity.color);
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, `${palette[0]}1f`);
  bg.addColorStop(0.5, "#fffdf4");
  bg.addColorStop(1, `${palette[2] || palette[0]}24`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1;
  if (config.backdrop === "graphpaper" || config.backdrop === "blueprint" || config.backdrop === "matrix") {
    const gap = config.backdrop === "matrix" ? 32 : 24;
    for (let x = 0; x <= canvas.width; x += gap) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += gap) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  } else if (config.backdrop === "terrain") {
    for (let band = 0; band < 4; band += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 112 + band * 48);
      for (let x = 0; x <= canvas.width; x += 36) {
        ctx.lineTo(x, 112 + band * 48 + Math.sin(x / 44 + progress * 4 + band) * (12 + outcome / 18));
      }
      ctx.stroke();
    }
  } else if (config.backdrop === "stage") {
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(74 + i * 94, 88, 42, 170 + Math.sin(progress * 5 + i) * 20);
    }
  } else {
    for (let i = 0; i < 10; i += 1) {
      ctx.strokeRect(54 + i * 62, 94 + (i % 3) * 38, 44 + input / 5, 28 + support / 7);
    }
  }
  ctx.restore();
}

function proceduralPositions(flow, count, seed = 0, progress = 0) {
  const layouts = {
    chain: Array.from({ length: count }, (_, index) => ({ x: 92 + index * (536 / Math.max(1, count - 1)), y: 178 + Math.sin(index) * 34 })),
    cycle: Array.from({ length: count }, (_, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      return { x: 360 + Math.cos(angle) * 190, y: 178 + Math.sin(angle) * 92 };
    }),
    split: Array.from({ length: count }, (_, index) => ({ x: index === 0 ? 110 : 300 + (index - 1) * 108, y: index === 0 ? 178 : 104 + (index % 2) * 132 })),
    network: Array.from({ length: count }, (_, index) => ({ x: 130 + (index % 3) * 220, y: 104 + Math.floor(index / 3) * 100 })),
    stack: Array.from({ length: count }, (_, index) => ({ x: 170 + index * 92, y: 260 - index * 42 })),
    field: Array.from({ length: count }, (_, index) => ({ x: 100 + ((index * 157 + Math.abs(seed)) % 540), y: 96 + ((index * 91 + Math.abs(seed >> 3)) % 168) })),
    orbit: Array.from({ length: count }, (_, index) => {
      const angle = progress * 1.8 + (index / count) * Math.PI * 2 + (Math.abs(seed) % 8) / 10;
      return { x: 360 + Math.cos(angle) * (86 + index * 22), y: 178 + Math.sin(angle) * (44 + index * 12) };
    }),
    grid: Array.from({ length: count }, (_, index) => ({ x: 142 + (index % 3) * 198, y: 116 + Math.floor(index / 3) * 118 })),
  };
  return layouts[flow] || layouts.chain;
}

function drawProceduralConnector(config, from, to, index, progress) {
  const palette = config.entities.map((entity) => entity.color);
  ctx.strokeStyle = palette[index % palette.length];
  ctx.lineWidth = config.connectorMode === "rails" ? 8 : 4;
  ctx.setLineDash(config.connectorMode === "pulses" ? [16, 12] : config.connectorMode === "sparks" ? [3, 10] : []);
  ctx.lineDashOffset = -progress * 38;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  if (config.connectorMode === "waves") {
    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2 + Math.sin(progress * 8 + index) * 54;
    ctx.quadraticCurveTo(midX, midY, to.x, to.y);
  } else {
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  if (config.connectorMode === "arrows" || config.connectorMode === "pulses") {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    ctx.fillStyle = palette[index % palette.length];
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - Math.cos(angle - 0.45) * 15, to.y - Math.sin(angle - 0.45) * 15);
    ctx.lineTo(to.x - Math.cos(angle + 0.45) * 15, to.y - Math.sin(angle + 0.45) * 15);
    ctx.closePath();
    ctx.fill();
  }
}

function drawProceduralShape(entity, x, y, size, value, tick) {
  ctx.fillStyle = entity.color;
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4;
  if (entity.shape === "square") {
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
    ctx.strokeRect(x - size, y - size, size * 2, size * 2);
  } else if (entity.shape === "diamond") {
    ctx.beginPath();
    ctx.moveTo(x, y - size * 1.25);
    ctx.lineTo(x + size * 1.25, y);
    ctx.lineTo(x, y + size * 1.25);
    ctx.lineTo(x - size * 1.25, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (entity.shape === "bar") {
    ctx.fillRect(x - 18, y - size, 36, size * 2);
    ctx.strokeRect(x - 18, y - size, 36, size * 2);
  } else if (entity.shape === "wave") {
    ctx.beginPath();
    for (let i = -size; i <= size; i += 5) {
      const px = x + i;
      const py = y + Math.sin((i + tick * 40) / 14) * (8 + value / 18);
      if (i === -size) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineWidth = 7;
    ctx.strokeStyle = entity.color;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#111827";
  } else if (entity.shape === "ring") {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fffdf4";
    ctx.beginPath();
    ctx.arc(x, y, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawProceduralGeneratedSimulation(input, support, outcome, progress, config) {
  drawProceduralBackdrop(config, input, support, outcome, progress);
  drawGeneratedHeader(config, `${config.model || "system"} model: ${config.flow} layout, ${config.connectorMode} connectors, ${config.equationMode} rule`);
  const values = [input, support, outcome, (input + support) / 2, Math.abs(input - support)];
  const positions = proceduralPositions(config.flow, config.entities.length, hashText(config.topic), progress);

  positions.forEach((point, index) => {
    const next = positions[(index + 1) % positions.length];
    if (config.flow !== "stack" || index < positions.length - 1) {
      drawProceduralConnector(config, point, next, index, progress);
    }
  });

  config.entities.forEach((entity, index) => {
    const value = values[index % values.length];
    const point = positions[index];
    const orbit = config.visualMode === "signal" ? Math.sin(progress * 9 + index) * 11 : 0;
    const drift = config.visualMode === "ecosystem" ? Math.cos(progress * 5 + index) * 9 : 0;
    const size = 18 + value * (config.visualMode === "market" ? 0.32 : 0.22) + entity.weight * 5;
    drawProceduralShape(entity, point.x + orbit, point.y + drift, size, value, progress + index);
    ctx.fillStyle = "#111827";
    ctx.font = "900 12px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(entity.label.toUpperCase(), point.x + orbit, point.y + drift + size + 20);
    ctx.font = "800 11px Segoe UI";
    ctx.fillStyle = "#526079";
    ctx.fillText(entity.role, point.x + orbit, point.y + drift + size + 35);
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "#111827";
  ctx.font = "900 14px Segoe UI";
  ctx.fillText(`${config.variables[0].short} ${config.variables[0].effect} ${config.variables[1].short}`, 40, 292);
  if (config.visualMode === "timeline") {
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 310);
    ctx.lineTo(678, 310);
    ctx.stroke();
    config.entities.forEach((entity, index) => {
      const x = 54 + index * (600 / Math.max(1, config.entities.length - 1));
      ctx.fillStyle = entity.color;
      ctx.beginPath();
      ctx.arc(x, 310, 8 + values[index % values.length] / 18, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (config.visualMode === "lab") {
    config.entities.slice(0, 5).forEach((entity, index) => {
      const level = values[index % values.length] / 100;
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 3;
      ctx.strokeRect(62 + index * 118, 302, 34, -58);
      ctx.fillStyle = entity.color;
      ctx.fillRect(62 + index * 118, 302, 34, -58 * level);
    });
  } else {
    ctx.fillStyle = "rgba(17,24,39,0.1)";
    ctx.fillRect(40, 304, 640, 10);
    ctx.fillStyle = outcome > 66 ? config.entities[2]?.color || "#00b894" : outcome > 38 ? config.entities[3]?.color || "#ffd23f" : config.entities[1]?.color || "#ff3f6c";
    ctx.fillRect(40, 304, Math.max(10, 640 * (outcome / 100)), 10);
  }
}

function drawGeneratedOrbit(mass, speed, stability, progress, config) {
  drawGeneratedHeader(config, "Orbit model: gravity bends motion into a path");
  const cx = 360;
  const cy = 180;
  const orbitX = 105 + (100 - mass) * 0.8;
  const orbitY = 42 + speed * 0.45;
  ctx.strokeStyle = "rgba(17,24,39,0.18)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, orbitX, orbitY, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath();
  ctx.arc(cx, cy, 38 + mass * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4;
  ctx.stroke();
  const angle = progress * Math.PI * 2 + speed / 20;
  const px = cx + Math.cos(angle) * orbitX;
  const py = cy + Math.sin(angle) * orbitY;
  ctx.fillStyle = "#2457ff";
  ctx.beginPath();
  ctx.arc(px, py, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.font = "900 16px Segoe UI";
  ctx.fillText(`stability ${Math.round(stability)}%`, 44, 302);
  ctx.fillText(speed > mass ? "too fast: orbit stretches" : "pull dominates: orbit tightens", 370, 302);
}

function drawGeneratedChemistry(heat, mix, reaction, progress, config) {
  drawGeneratedHeader(config, "Particle model: heat and mixing change collision rate");
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 92, 576, 176);
  const count = 16;
  for (let i = 0; i < count; i += 1) {
    const phase = i * 0.9 + progress * (1 + heat / 22);
    const x = 110 + ((i * 37 + Math.sin(phase) * heat * 1.5) % 500);
    const y = 126 + ((i * 29 + Math.cos(phase * 1.2) * mix) % 110);
    ctx.fillStyle = i % 3 === 0 ? "#ff3f6c" : i % 3 === 1 ? "#2457ff" : "#00b894";
    ctx.beginPath();
    ctx.arc(x, y, 9 + reaction / 28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,210,63,0.38)";
  ctx.fillRect(72, 268 - reaction * 1.45, 576, reaction * 1.45);
  ctx.fillStyle = "#111827";
  ctx.font = "900 16px Segoe UI";
  ctx.fillText(`reaction rate ${Math.round(reaction)}%`, 74, 302);
}

function drawGeneratedBiology(input, environment, growth, progress, config) {
  drawGeneratedHeader(config, "Living system model: inputs flow through an environment");
  ctx.fillStyle = "#00b894";
  ctx.beginPath();
  ctx.ellipse(358, 172, 132 + growth * 0.5, 70 + environment * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8ef0bd";
  ctx.beginPath();
  ctx.ellipse(382, 172, 78 + input * 0.32, 36 + environment * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#2457ff";
  ctx.lineWidth = 6;
  for (let i = 0; i < 5; i += 1) {
    const x = 120 + i * 48;
    ctx.beginPath();
    ctx.moveTo(x, 294);
    ctx.bezierCurveTo(x - 28, 245, x + 32, 230 - progress * 20, x + 12, 190);
    ctx.stroke();
  }
  ctx.fillStyle = "#111827";
  ctx.font = "900 16px Segoe UI";
  ctx.fillText(`growth ${Math.round(growth)}%`, 44, 50);
  ctx.fillText("inputs -> process -> living output", 420, 302);
}

function drawGeneratedEconomics(demand, control, profit, progress, config) {
  drawGeneratedHeader(config, "Market model: money moves between demand, cost, and profit");
  const baseY = 260;
  const bars = [
    ["Demand", demand, "#2457ff", 90],
    ["Cost control", control, "#ffd23f", 260],
    ["Profit", profit, "#00b894", 470],
  ];
  bars.forEach(([label, value, color, x]) => {
    ctx.fillStyle = "rgba(17,24,39,0.08)";
    ctx.fillRect(x, 92, 108, 168);
    ctx.fillStyle = color;
    ctx.fillRect(x, baseY - value * 1.55, 108, value * 1.55);
    ctx.fillStyle = "#111827";
    ctx.font = "900 14px Segoe UI";
    ctx.fillText(label, x, 288);
  });
  ctx.strokeStyle = profit > 60 ? "#00b894" : "#ff3f6c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(198, 145);
  ctx.lineTo(260, 180);
  ctx.lineTo(470, baseY - profit * 1.55);
  ctx.stroke();
}

function drawGeneratedSociety(participation, trust, stability, progress, config) {
  drawGeneratedHeader(config, "Network model: people connect through trust and participation");
  const center = { x: 360, y: 176 };
  const nodes = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * Math.PI * 2 + progress * 0.35;
    const radius = 74 + participation * 0.55;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
  ctx.strokeStyle = `rgba(36,87,255,${0.16 + trust / 160})`;
  ctx.lineWidth = 2 + trust / 22;
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b, j) => {
    if ((i + j) % 3 === 0 || trust > 65) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }));
  nodes.forEach((node) => {
    ctx.fillStyle = "#ff3f6c";
    ctx.beginPath();
    ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#111827";
  ctx.font = "900 16px Segoe UI";
  ctx.fillText(`stability ${Math.round(stability)}%`, 44, 302);
}

function drawGeneratedMath(xValue, rule, output, progress, config) {
  drawGeneratedHeader(config, "Graph model: input and rule shape the output curve");
  const originX = 88;
  const originY = 260;
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(originX, 68);
  ctx.lineTo(originX, originY);
  ctx.lineTo(650, originY);
  ctx.stroke();
  ctx.strokeStyle = "#2457ff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let px = 0; px <= 520; px += 12) {
    const t = px / 520;
    const y = originY - (t * xValue * 1.2 + Math.pow(t, 2) * rule * 1.2);
    if (px === 0) ctx.moveTo(originX + px, y);
    else ctx.lineTo(originX + px, y);
  }
  ctx.stroke();
  const markerX = originX + xValue * 5.2;
  const markerY = originY - output * 1.45;
  ctx.fillStyle = "#ff3f6c";
  ctx.beginPath();
  ctx.arc(markerX, markerY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.font = "900 16px Segoe UI";
  ctx.fillText(`output ${Math.round(output)}%`, 430, 92);
}

function drawGeneratedPhysics(energy, resistance, motion, progress, config) {
  drawGeneratedHeader(config, "Motion model: energy pushes while resistance pushes back");
  ctx.fillStyle = "#d7deef";
  ctx.fillRect(50, 248, 620, 16);
  const net = Math.max(0, energy - resistance * 0.55);
  const x = 70 + progress * 280 + net * 2.2;
  ctx.fillStyle = "#2457ff";
  ctx.fillRect(Math.min(560, x), 178, 92, 68);
  ctx.fillStyle = "#111827";
  ctx.font = "900 15px Segoe UI";
  ctx.fillText("object", Math.min(580, x + 16), 216);
  ctx.strokeStyle = "#00b894";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(76, 154);
  ctx.lineTo(76 + energy * 2.2, 154);
  ctx.stroke();
  ctx.strokeStyle = "#ff3f6c";
  ctx.beginPath();
  ctx.moveTo(650, 154);
  ctx.lineTo(650 - resistance * 2.2, 154);
  ctx.stroke();
  ctx.fillStyle = "#111827";
  ctx.font = "900 16px Segoe UI";
  ctx.fillText(`motion ${Math.round(motion)}%`, 44, 52);
}

function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

function setSimulationValues(force, mass) {
  forceInput.value = String(Math.round(force));
  massInput.value = String(Math.round(mass));
}

function stopSimulation() {
  simulationPlaying = false;
  playSimulation.textContent = "Play demo";
  if (simulationFrame) {
    cancelAnimationFrame(simulationFrame);
    simulationFrame = null;
  }
}

function animateSimulation(timestamp) {
  if (!simulationStart) simulationStart = timestamp;
  const elapsed = timestamp - simulationStart;
  const scenes = activeSimulation().scenes;
  const totalDuration = scenes.reduce((sum, scene) => sum + scene.duration, 0);
  let cursor = 0;
  let activeScene = scenes[0];
  let sceneElapsed = elapsed;

  for (const scene of scenes) {
    if (elapsed <= cursor + scene.duration) {
      activeScene = scene;
      sceneElapsed = elapsed - cursor;
      break;
    }
    cursor += scene.duration;
  }

  if (elapsed >= totalDuration) {
    const last = scenes[scenes.length - 1];
    setSimulationValues(last.to[0], last.to[1]);
    simStatus.textContent = activeSimulation().complete;
    drawSimulation(1);
    stopSimulation();
    return;
  }

  const sceneProgress = Math.max(0, Math.min(1, sceneElapsed / activeScene.duration));
  const eased = 0.5 - Math.cos(sceneProgress * Math.PI) / 2;
  setSimulationValues(
    lerp(activeScene.from[0], activeScene.to[0], eased),
    lerp(activeScene.from[1], activeScene.to[1], eased)
  );
  simStatus.textContent = activeScene.message;
  drawSimulation(sceneProgress);
  simulationFrame = requestAnimationFrame(animateSimulation);
}

function startSimulation() {
  stopSimulation();
  simulationPlaying = true;
  simulationStart = 0;
  playSimulation.textContent = "Pause demo";
  simulationFrame = requestAnimationFrame(animateSimulation);
}

[forceInput, massInput].forEach((input) =>
  input.addEventListener("input", () => {
    stopSimulation();
    simStatus.textContent = "Manual mode: press play to let the tutor run the demo.";
    drawSimulation(0.45);
  })
);

simulationGenerator?.addEventListener("submit", (event) => {
  event.preventDefault();
  const topic = simulationTopicInput.value.trim();
  if (!topic) return;
  const subject = studyForm.querySelector('input[name="subject"]');
  const studyTopic = studyForm.querySelector('input[name="topic"]');
  if (subject) subject.value = "Custom";
  if (studyTopic) studyTopic.value = topic;
  applySimulationConfig(topic, true);
  addActivity(`Generated a simulation for ${titleCaseTopic(topic)}.`);
});

playSimulation.addEventListener("click", () => {
  if (simulationPlaying) {
    stopSimulation();
    simStatus.textContent = "Paused. Press play to restart the guided demo.";
    return;
  }
  startSimulation();
});

resetSimulation.addEventListener("click", () => {
  stopSimulation();
  const topic = simulationTopicInput?.value.trim() || studyForm.querySelector('input[name="topic"]').value;
  applySimulationConfig(topic, currentSimulationKey === "generated");
});

loadDashboard();
setDefaultExamDate();
loadExamPlans();
applySimulationConfig(studyForm.querySelector('input[name="topic"]').value);
renderGlobalSidebar();

const board = document.querySelector("#whiteboard-canvas");
const boardCtx = board.getContext("2d");
const inkColor = document.querySelector("#ink-color");
const penSize = document.querySelector("#pen-size");
const penMode = document.querySelector("#pen-mode");
const eraserMode = document.querySelector("#eraser-mode");
const saveBoard = document.querySelector("#save-board");
const clearBoard = document.querySelector("#clear-board");
const boardStatus = document.querySelector("#whiteboard-status");
let drawing = false;
let lastPoint = null;
let boardTool = "pen";

function boardPoint(event) {
  const rect = board.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * board.width,
    y: ((event.clientY - rect.top) / rect.height) * board.height,
  };
}

function restoreBoard() {
  boardCtx.fillStyle = "#ffffff";
  boardCtx.fillRect(0, 0, board.width, board.height);
  const saved = localStorage.getItem("adaptiveTutorWhiteboard");
  if (!saved) return;
  const image = new Image();
  image.onload = () => boardCtx.drawImage(image, 0, 0, board.width, board.height);
  image.src = saved;
}

function resizeWhiteboardView() {
  if (!localStorage.getItem("adaptiveTutorWhiteboard")) {
    restoreBoard();
  }
}

function setBoardTool(tool) {
  boardTool = tool;
  penMode?.classList.toggle("active", tool === "pen");
  eraserMode?.classList.toggle("active", tool === "eraser");
  board.classList.toggle("eraser-active", tool === "eraser");
  boardStatus.textContent = tool === "eraser" ? "Eraser mode active." : "Pen mode active.";
}

board.addEventListener("pointerdown", (event) => {
  drawing = true;
  lastPoint = boardPoint(event);
  board.setPointerCapture(event.pointerId);
});

board.addEventListener("pointermove", (event) => {
  if (!drawing || !lastPoint) return;
  const next = boardPoint(event);
  boardCtx.strokeStyle = boardTool === "eraser" ? "#ffffff" : inkColor.value;
  boardCtx.lineWidth = boardTool === "eraser" ? Number(penSize.value) * 2.4 : Number(penSize.value);
  boardCtx.lineCap = "round";
  boardCtx.lineJoin = "round";
  boardCtx.beginPath();
  boardCtx.moveTo(lastPoint.x, lastPoint.y);
  boardCtx.lineTo(next.x, next.y);
  boardCtx.stroke();
  lastPoint = next;
});

penMode?.addEventListener("click", () => setBoardTool("pen"));

eraserMode?.addEventListener("click", () => setBoardTool("eraser"));

board.addEventListener("pointerup", () => {
  drawing = false;
  lastPoint = null;
});

board.addEventListener("pointerleave", () => {
  drawing = false;
  lastPoint = null;
});

saveBoard.addEventListener("click", () => {
  localStorage.setItem("adaptiveTutorWhiteboard", board.toDataURL("image/png"));
  boardStatus.textContent = "Board saved in this browser.";
});

clearBoard.addEventListener("click", () => {
  localStorage.removeItem("adaptiveTutorWhiteboard");
  restoreBoard();
  boardStatus.textContent = "Board cleared.";
});

restoreBoard();
loadHome();

const STORAGE_KEY = "recall-garden-v1";
const UNREADABLE_KEY = `${STORAGE_KEY}-unreadable`;
const RATINGS = ["again", "hard", "good", "easy"];

const views = {
  review: document.querySelector("#reviewView"),
  library: document.querySelector("#libraryView"),
  progress: document.querySelector("#progressView"),
};
const pageTitle = document.querySelector("#pageTitle");
const pageSubtitle = document.querySelector("#pageSubtitle");
const headerEyebrow = document.querySelector("#headerEyebrow");
const dueStat = document.querySelector("#dueStat");
const dueNavCount = document.querySelector("#dueNavCount");
const totalStat = document.querySelector("#totalStat");
const todayStat = document.querySelector("#todayStat");
const reviewContent = document.querySelector("#reviewContent");
const sessionCount = document.querySelector("#sessionCount");
const cardList = document.querySelector("#cardList");
const libraryCount = document.querySelector("#libraryCount");
const searchInput = document.querySelector("#searchInput");
const deckFilter = document.querySelector("#deckFilter");
const toast = document.querySelector("#toast");
const reviewDeckSelect = document.querySelector("#reviewDeck");
const importInput = document.querySelector("#importInput");
const cardForm = document.querySelector("#cardForm");
const deckInput = document.querySelector("#deckInput");
const questionInput = document.querySelector("#questionInput");
const answerInput = document.querySelector("#answerInput");

let loadNotice = "";
let data = loadData();
let reviewDeck = "";
let editingId = null;
let deckBeforeEdit = "General";
let lastSignature = "";
let currentView = "review";
let activeCardId = null;
let isFlipped = false;

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeDueAt(value) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : new Date().toISOString();
}

// A function declaration, because loadData() runs before this line is reached.
function isCard(card) {
  return Boolean(card) && typeof card.question === "string" && typeof card.answer === "string";
}

function normalizeCard(card) {
  return {
    id: String(card.id || createId()),
    deck: typeof card.deck === "string" && card.deck.trim() ? card.deck.trim() : "General",
    question: card.question,
    answer: card.answer,
    dueAt: normalizeDueAt(card.dueAt),
    interval: Math.max(0, Number(card.interval) || 0),
    ease: Math.min(3, Math.max(1.3, Number(card.ease) || 2.5)),
    reviews: Math.max(0, Number(card.reviews) || 0),
    lapses: Math.max(0, Number(card.lapses) || 0),
    createdAt: card.createdAt || new Date().toISOString(),
    ...(typeof card.updatedAt === "string" ? { updatedAt: card.updatedAt } : {}),
  };
}

function loadData() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { cards: [], history: [] };
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.cards)) throw new Error("Unreadable study data");
    return {
      cards: saved.cards.filter(isCard).map(normalizeCard),
      history: Array.isArray(saved.history) ? saved.history.filter((entry) => entry && typeof entry.day === "string") : [],
    };
  } catch (error) {
    console.error(error);
    // Keep a copy before the next save writes over it.
    if (raw) {
      try {
        localStorage.setItem(UNREADABLE_KEY, raw);
        loadNotice = "Saved cards couldn’t be read. A copy was kept in this browser.";
      } catch {
        loadNotice = "Saved cards couldn’t be read.";
      }
    }
    return { cards: [], history: [] };
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error(error);
    // Deferred so it replaces the caller's success message.
    window.setTimeout(() => showToast("Couldn’t save in this browser. Export a backup now."), 0);
  }
}

// One source of truth for both the button labels and the saved schedule.
function schedule(card, rating, now = new Date()) {
  const { interval, ease } = card;
  if (rating === "again") {
    // A forgotten card starts its intervals over.
    return { interval: 0, ease: Math.max(1.3, ease - 0.2), dueAt: new Date(now.getTime() + 10 * 60 * 1000) };
  }
  let days;
  let nextEase = ease;
  if (rating === "hard") {
    days = Math.max(1, Math.round(Math.max(1, interval) * 1.2));
    nextEase = Math.max(1.3, ease - 0.15);
  } else if (rating === "good") {
    days = interval < 1 ? 1 : Math.max(interval + 1, Math.round(interval * ease));
  } else {
    days = interval < 1 ? 4 : Math.max(4, Math.round(interval * ease * 1.3));
    nextEase = Math.min(3, ease + 0.15);
  }
  // Due from the start of that day, not at the same clock time.
  const dueAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return { interval: days, ease: nextEase, dueAt };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getDueCards(deck = "") {
  const now = Date.now();
  return data.cards
    .filter((card) => !deck || card.deck === deck)
    .filter((card) => {
      const dueTime = Date.parse(card.dueAt);
      return Number.isFinite(dueTime) && dueTime <= now;
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

function showToast(message, action) {
  toast.textContent = message;
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      toast.classList.remove("show");
      action.run();
    });
    toast.append(button);
  }
  toast.classList.toggle("has-action", Boolean(action));
  toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("show"), action ? 6000 : 2300);
}

function renderStats() {
  const dueCount = getDueCards().length;
  const today = localDate();
  dueStat.textContent = dueCount;
  dueNavCount.textContent = dueCount;
  totalStat.textContent = data.cards.length;
  todayStat.textContent = data.history.filter((entry) => entry.day === today).length;
  document.querySelector("#headerDate").textContent = new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

function deckNames() {
  return [...new Set(data.cards.map((card) => card.deck))].sort((a, b) => a.localeCompare(b));
}

function fillDeckSelect(select, decks, selected) {
  select.innerHTML = `<option value="">All subjects</option>${decks.map((deck) => `<option value="${escapeHtml(deck)}">${escapeHtml(deck)}</option>`).join("")}`;
  select.value = decks.includes(selected) ? selected : "";
}

function ratingButton(card, rating, label, className = "") {
  const days = rating === "again" ? 0 : schedule(card, rating).interval;
  const wait = rating === "again" ? "10 min" : `${days} ${days === 1 ? "day" : "days"}`;
  return `<button class="rating-button ${className}" type="button" data-rating="${rating}" aria-label="${label}, review in ${wait}">${label}<span>${wait}</span></button>`;
}

function renderReview() {
  const hadFocus = reviewContent.contains(document.activeElement);
  const decks = deckNames();
  if (!decks.includes(reviewDeck)) reviewDeck = "";
  fillDeckSelect(reviewDeckSelect, decks, reviewDeck);
  reviewDeckSelect.classList.toggle("hidden", decks.length < 2);

  const dueCards = getDueCards(reviewDeck);
  sessionCount.textContent = dueCards.length ? `${dueCards.length} ${dueCards.length === 1 ? "card" : "cards"} left` : "All caught up";
  if (!dueCards.length) {
    activeCardId = null;
    isFlipped = false;
    const elsewhere = reviewDeck ? getDueCards().length : 0;
    const title = elsewhere ? `All done in ${escapeHtml(reviewDeck)}.` : "Your mind can rest.";
    const message = elsewhere
      ? `${elsewhere} ${elsewhere === 1 ? "card is" : "cards are"} waiting in other subjects.`
      : data.cards.length ? "You’ve reviewed everything due for now. Come back later and your next cards will be ready." : "Start with a few cards. They’ll come back just when you need to practice them.";
    const buttonLabel = elsewhere ? "Review all subjects" : data.cards.length ? "Browse your library" : "Create your first cards";
    reviewContent.innerHTML = `
      <div class="review-empty">
        <span class="empty-flower" aria-hidden="true">✳</span>
        <h3>${title}</h3>
        <p>${message}</p>
        <button class="primary-button" type="button" data-action="${elsewhere ? "all-decks" : "open-library"}">${buttonLabel} <span aria-hidden="true">↗</span></button>
      </div>`;
  } else {
    let card = dueCards.find((item) => item.id === activeCardId);
    if (!card) {
      card = dueCards[0];
      activeCardId = card.id;
      isFlipped = false;
    }
    const cardIndex = dueCards.findIndex((item) => item.id === card.id) + 1;
    reviewContent.innerHTML = `
      <div class="review-wrap">
        <button class="flashcard ${isFlipped ? "flipped" : ""}" type="button" data-action="flip" aria-pressed="${isFlipped}" aria-label="${isFlipped ? "Show question" : "Reveal answer"}">
          <span class="card-topline"><span class="deck-leaf" aria-hidden="true">✳</span>${escapeHtml(card.deck)} <span aria-hidden="true">·</span> ${cardIndex} of ${dueCards.length}</span>
          <span class="flashcard-text">${escapeHtml(isFlipped ? card.answer : card.question)}</span>
          <span class="flip-hint">${isFlipped ? "Answer · click to see question" : "Think of your answer, then tap to reveal"}</span>
        </button>
        ${isFlipped ? `
          <div class="rating-row" aria-label="How well did you remember?">
            ${ratingButton(card, "again", "Again", "again")}
            ${ratingButton(card, "hard", "Hard")}
            ${ratingButton(card, "good", "Good", "good")}
            ${ratingButton(card, "easy", "Easy", "easy")}
          </div>` : "" }
      </div>`;
  }
  // Re-rendering replaces the focused button, so hand focus back to keyboard users.
  if (hadFocus) reviewContent.querySelector(".flashcard, .primary-button")?.focus({ preventScroll: true });
}

function renderLibrary() {
  fillDeckSelect(deckFilter, deckNames(), deckFilter.value);
  const query = searchInput.value.trim().toLocaleLowerCase();
  const deck = deckFilter.value;
  const filtered = data.cards
    .filter((card) => !deck || card.deck === deck)
    .filter((card) => !query || `${card.question} ${card.answer} ${card.deck}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => a.deck.localeCompare(b.deck) || a.question.localeCompare(b.question));
  libraryCount.textContent = `${data.cards.length} ${data.cards.length === 1 ? "card" : "cards"}`;
  if (!filtered.length) {
    cardList.innerHTML = `<div class="empty-list">${data.cards.length ? "No cards match that search." : "Your library is waiting to grow. Add a card or paste notes to get started."}</div>`;
    return;
  }
  cardList.innerHTML = filtered.map((card) => `
    <article class="library-card" data-id="${escapeHtml(card.id)}">
      <div class="library-card-copy">
        <span class="library-deck">${escapeHtml(card.deck)}</span>
        <h3 class="library-question">${escapeHtml(card.question)}</h3>
        <p class="library-answer">${escapeHtml(card.answer)}</p>
        <p class="library-card-meta">${card.reviews} ${card.reviews === 1 ? "review" : "reviews"} · ${card.lapses} ${card.lapses === 1 ? "reset" : "resets"} · ${Date.parse(card.dueAt) <= Date.now() ? "Due now" : `Next review ${new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(card.dueAt))}`}</p>
      </div>
      <div class="library-card-actions">
        <button class="card-action" type="button" data-action="edit-card" aria-label="Edit card: ${escapeHtml(card.question)}" title="Edit card">✎</button>
        <button class="card-action delete-card" type="button" data-action="delete-card" aria-label="Delete card: ${escapeHtml(card.question)}" title="Delete card">×</button>
      </div>
    </article>`).join("");
}

function renderProgress() {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = localDate(date);
    return {
      key,
      label: new Intl.DateTimeFormat("en", { weekday: "short" }).format(date).slice(0, 1),
      count: data.history.filter((entry) => entry.day === key).length,
      isToday: key === localDate(),
    };
  });
  const peak = Math.max(1, ...days.map((day) => day.count));
  document.querySelector("#weekChart").innerHTML = days.map((day) => `
    <div class="chart-day ${day.isToday ? "today" : ""}" aria-label="${day.count} reviews on ${day.key}">
      <div class="chart-bar-wrap"><div class="chart-bar" style="height:${day.count ? Math.max(5, Math.round(day.count / peak * 100)) : 0}%"></div></div>
      <span class="chart-label">${day.label}</span>
    </div>`).join("");

  const statsByDeck = new Map();
  data.cards.forEach((card) => {
    const stat = statsByDeck.get(card.deck) || { lapses: 0, cards: 0 };
    stat.lapses += card.lapses;
    stat.cards += 1;
    statsByDeck.set(card.deck, stat);
  });
  const weakDecks = [...statsByDeck.entries()]
    .filter(([, stat]) => stat.lapses > 0)
    .sort((a, b) => b[1].lapses - a[1].lapses)
    .slice(0, 5);
  document.querySelector("#weakDecks").innerHTML = weakDecks.length
    ? weakDecks.map(([deck, stat]) => `
      <div class="weak-row"><span>${escapeHtml(deck)}</span><div class="weak-track"><div class="weak-bar" style="width:${Math.min(100, Math.max(8, stat.lapses * 14))}%"></div></div><span class="weak-count">${stat.lapses} ${stat.lapses === 1 ? "reset" : "resets"}</span></div>`).join("")
    : `<div class="weak-empty">No rough patches yet. Keep reviewing to spot patterns.</div>`;

  const totalReviews = data.history.length;
  const activeDays = new Set(data.history.map((entry) => entry.day)).size;
  document.querySelector("#progressSummary").innerHTML = `
    <span class="summary-pill">${totalReviews} reviews all time</span>
    <span class="summary-pill">${activeDays} ${activeDays === 1 ? "practice day" : "practice days"}</span>
    <span class="summary-pill">${data.cards.length} cards growing</span>`;
}

function render() {
  renderStats();
  renderReview();
  renderLibrary();
  renderProgress();
  lastSignature = dueSignature();
}

function dueSignature() {
  return `${localDate()}|${getDueCards().map((card) => card.id).join()}`;
}

// Cards become due, and days roll over, while the app sits open.
function refreshIfChanged() {
  if (dueSignature() !== lastSignature) render();
}

function switchView(view) {
  if (!views[view]) return;
  currentView = view;
  Object.entries(views).forEach(([name, panel]) => panel.classList.toggle("hidden", name !== view));
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  const titles = {
    review: ["YOUR STUDY SPACE", "Learn what sticks.", "Small steps grow into lasting knowledge."],
    library: ["YOUR COLLECTION", "Make room for ideas.", "Build a library that’s yours."],
    progress: ["YOUR MOMENTUM", "Look how far you’ve grown.", "Progress is made one small review at a time."],
  };
  [headerEyebrow.textContent, pageTitle.textContent, pageSubtitle.textContent] = titles[view];
  render();
}

function addCard(deck, question, answer) {
  data.cards.unshift({
    id: createId(),
    deck: deck.trim() || "General",
    question: question.trim(),
    answer: answer.trim(),
    dueAt: new Date().toISOString(),
    interval: 0,
    ease: 2.5,
    reviews: 0,
    lapses: 0,
    createdAt: new Date().toISOString(),
  });
}

function rateCard(rating) {
  if (!isFlipped || !activeCardId || !RATINGS.includes(rating)) return;
  const card = data.cards.find((item) => item.id === activeCardId);
  if (!card) return;
  const now = new Date();
  const next = schedule(card, rating, now);
  card.interval = next.interval;
  card.ease = next.ease;
  card.dueAt = next.dueAt.toISOString();
  card.reviews += 1;
  if (rating === "again") card.lapses += 1;
  card.updatedAt = now.toISOString();

  data.history.push({ day: localDate(now), cardId: card.id, deck: card.deck, rating, at: now.toISOString() });
  saveData();
  activeCardId = null;
  isFlipped = false;
  render();
  showToast(rating === "again" ? "We’ll bring this one back in 10 minutes." : "Review saved. Nice work.");
}

function setFormMode() {
  document.querySelector("#formEyebrow").textContent = editingId ? "EDIT A FLASHCARD" : "ADD A FLASHCARD";
  document.querySelector("#formTitle").textContent = editingId ? "Tend this idea" : "Plant a new idea";
  document.querySelector("#submitLabel").textContent = editingId ? "Save changes" : "Add to library";
  document.querySelector("#cancelEdit").classList.toggle("hidden", !editingId);
}

function startEdit(card) {
  if (!editingId) deckBeforeEdit = deckInput.value;
  editingId = card.id;
  deckInput.value = card.deck;
  questionInput.value = card.question;
  answerInput.value = card.answer;
  setFormMode();
  questionInput.focus({ preventScroll: true });
  cardForm.closest(".create-card").scrollIntoView({ block: "nearest" });
}

function endEdit() {
  editingId = null;
  cardForm.reset();
  deckInput.value = deckBeforeEdit;
  setFormMode();
}

function deleteCard(card) {
  const index = data.cards.indexOf(card);
  data.cards.splice(index, 1);
  if (activeCardId === card.id) activeCardId = null;
  if (editingId === card.id) endEdit();
  saveData();
  render();
  showToast("Card removed.", {
    label: "Undo",
    run: () => {
      if (data.cards.some((item) => item.id === card.id)) return;
      data.cards.splice(Math.min(index, data.cards.length), 0, card);
      saveData();
      render();
      showToast("Card restored.");
    },
  });
}

// Importing the same backup twice must not duplicate anything.
function mergeBackup(backup) {
  const byId = new Map(data.cards.map((card) => [card.id, card]));
  let added = 0;
  let updated = 0;
  backup.cards.filter(isCard).forEach((raw) => {
    const card = normalizeCard(raw);
    const current = raw.id
      ? byId.get(card.id)
      : data.cards.find((item) => item.deck === card.deck && item.question === card.question && item.answer === card.answer);
    if (!current) {
      data.cards.push(card);
      byId.set(card.id, card);
      added += 1;
      return;
    }
    const newer = card.updatedAt || current.updatedAt
      ? (card.updatedAt || "") > (current.updatedAt || "")
      : card.reviews > current.reviews;
    if (newer) {
      Object.assign(current, card, { id: current.id });
      updated += 1;
    }
  });

  const entryKey = (entry) => `${entry.cardId || ""}|${entry.at || entry.day}|${entry.rating || ""}`;
  const seen = new Set(data.history.map(entryKey));
  const cardIds = new Set(data.cards.map((card) => card.id));
  const history = Array.isArray(backup.history) ? backup.history : [];
  data.history.push(...history.filter((entry) => entry && typeof entry.day === "string"
    && (!entry.cardId || cardIds.has(String(entry.cardId))) && !seen.has(entryKey(entry))));
  return { added, updated };
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.view));
});

cardForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const deck = deckInput.value.trim() || "General";
  const question = questionInput.value.trim();
  const answer = answerInput.value.trim();
  if (!question || !answer) return;
  const edited = editingId && data.cards.find((item) => item.id === editingId);
  if (edited) {
    Object.assign(edited, { deck, question, answer, updatedAt: new Date().toISOString() });
    saveData();
    endEdit();
    render();
    showToast("Card updated.");
    return;
  }
  addCard(deck, question, answer);
  saveData();
  editingId = null;
  setFormMode();
  cardForm.reset();
  deckInput.value = deck;
  switchView("library");
  showToast("Card planted. It’s ready when you are.");
});

document.querySelector("#cancelEdit").addEventListener("click", endEdit);

document.querySelector("#bulkButton").addEventListener("click", () => {
  const lines = document.querySelector("#bulkInput").value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let added = 0;
  let skipped = 0;
  const deck = document.querySelector("#deckInput").value.trim() || "General";
  lines.forEach((line) => {
    const separator = line.indexOf("::");
    if (separator < 1 || !line.slice(separator + 2).trim()) {
      skipped += 1;
      return;
    }
    addCard(deck, line.slice(0, separator), line.slice(separator + 2));
    added += 1;
  });
  if (!added) {
    showToast("No cards added. Use “question :: answer” on each line.");
    return;
  }
  saveData();
  document.querySelector("#bulkInput").value = "";
  render();
  showToast(`${added} ${added === 1 ? "card" : "cards"} added${skipped ? ` · ${skipped} line${skipped === 1 ? "" : "s"} skipped` : ""}`);
});

reviewContent.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "flip") {
    isFlipped = !isFlipped;
    renderReview();
  } else if (action === "all-decks") {
    reviewDeck = "";
    renderReview();
  } else if (action === "open-library") {
    switchView("library");
    if (!data.cards.length) document.querySelector("#questionInput").focus();
  }
  const rating = event.target.closest("[data-rating]")?.dataset.rating;
  if (rating) rateCard(rating);
});

cardList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const id = button.closest(".library-card").dataset.id;
  const card = data.cards.find((item) => item.id === id);
  if (!card) return;
  if (button.dataset.action === "edit-card") startEdit(card);
  if (button.dataset.action === "delete-card") deleteCard(card);
});

reviewDeckSelect.addEventListener("change", () => {
  reviewDeck = reviewDeckSelect.value;
  activeCardId = null;
  isFlipped = false;
  renderReview();
});

searchInput.addEventListener("input", renderLibrary);
deckFilter.addEventListener("change", renderLibrary);

function exportBackup() {
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = "recall-garden-backup.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Backup downloaded.");
}

document.querySelectorAll("[data-backup]").forEach((button) => {
  button.addEventListener("click", () => (button.dataset.backup === "export" ? exportBackup() : importInput.click()));
});

importInput.addEventListener("change", async (event) => {
  const [file] = event.target.files || [];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || !Array.isArray(parsed.cards)) throw new Error("This file is not a Recall Garden backup.");
    const { added, updated } = mergeBackup(parsed);
    saveData();
    render();
    showToast(added || updated ? `${added} added · ${updated} updated` : "Already up to date.");
  } catch (error) {
    showToast(error instanceof SyntaxError ? "That file isn’t valid JSON." : error.message || "Couldn’t import that backup.");
  } finally {
    event.target.value = "";
  }
});

document.addEventListener("keydown", (event) => {
  if (currentView !== "review" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.matches("input, textarea, select")) return;
  const insideReview = event.target.closest(".review-wrap");
  const pageBody = event.target === document.body || event.target === document.documentElement;
  if (!insideReview && !pageBody) return;
  if (event.code === "Space" && (pageBody || event.target.closest('[data-action="flip"]'))) {
    event.preventDefault();
    if (getDueCards(reviewDeck).length) {
      isFlipped = !isFlipped;
      renderReview();
    }
  }
  if (isFlipped && /^(Digit|Numpad)[1-4]$/.test(event.code)) {
    rateCard(RATINGS[Number(event.code.slice(-1)) - 1]);
  }
});

window.addEventListener("storage", (event) => {
  // Another tab saved; reload so this one doesn't overwrite it.
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  data = loadData();
  render();
});
window.setInterval(refreshIfChanged, 30_000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshIfChanged();
});

render();
if (loadNotice) showToast(loadNotice);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Recall Garden could not enable offline mode.", error);
    });
  });
}

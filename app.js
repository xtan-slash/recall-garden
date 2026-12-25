const STORAGE_KEY = "recall-garden-v1";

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

const today = localDate();
let data = loadData();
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

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !Array.isArray(saved.cards)) return { cards: [], history: [] };
    return {
      cards: saved.cards.filter((card) => card && typeof card.question === "string" && typeof card.answer === "string").map((card) => ({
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
      })),
      history: Array.isArray(saved.history) ? saved.history.filter((entry) => entry && typeof entry.day === "string") : [],
    };
  } catch {
    return { cards: [], history: [] };
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getDueCards() {
  const now = Date.now();
  return data.cards
    .filter((card) => {
      const dueTime = Date.parse(card.dueAt);
      return Number.isFinite(dueTime) && dueTime <= now;
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("show"), 2300);
}

function renderStats() {
  const dueCount = getDueCards().length;
  dueStat.textContent = dueCount;
  dueNavCount.textContent = dueCount;
  totalStat.textContent = data.cards.length;
  todayStat.textContent = data.history.filter((entry) => entry.day === today).length;
}

function renderReview() {
  const dueCards = getDueCards();
  sessionCount.textContent = dueCards.length ? `${dueCards.length} ${dueCards.length === 1 ? "card" : "cards"} left` : "All caught up";
  if (!dueCards.length) {
    activeCardId = null;
    isFlipped = false;
    reviewContent.innerHTML = `
      <div class="review-empty">
        <span class="empty-flower" aria-hidden="true">✳</span>
        <h3>Your mind can rest.</h3>
        <p>${data.cards.length ? "You’ve reviewed everything due for now. Come back later and your next cards will be ready." : "Start with a few cards. They’ll come back just when you need to practice them."}</p>
        <button class="primary-button" type="button" data-action="open-library">${data.cards.length ? "Browse your library" : "Create your first cards"} <span aria-hidden="true">↗</span></button>
      </div>`;
    return;
  }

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
          <button class="rating-button again" type="button" data-rating="again" aria-label="Again, review in ten minutes">Again<span>10 min</span></button>
          <button class="rating-button" type="button" data-rating="hard" aria-label="Hard, review tomorrow">Hard<span>1 day</span></button>
          <button class="rating-button good" type="button" data-rating="good" aria-label="Good, schedule next review">Good<span>${card.interval > 0 ? `${Math.max(1, Math.round(card.interval * card.ease))} days` : "1 day"}</span></button>
          <button class="rating-button easy" type="button" data-rating="easy" aria-label="Easy, schedule farther out">Easy<span>${card.interval > 0 ? `${Math.max(4, Math.round(card.interval * card.ease * 1.3))} days` : "4 days"}</span></button>
        </div>` : "" }
    </div>`;
}

function renderDeckFilter() {
  const selected = deckFilter.value;
  const decks = [...new Set(data.cards.map((card) => card.deck))].sort((a, b) => a.localeCompare(b));
  deckFilter.innerHTML = `<option value="">All subjects</option>${decks.map((deck) => `<option value="${escapeHtml(deck)}">${escapeHtml(deck)}</option>`).join("")}`;
  if (decks.includes(selected)) deckFilter.value = selected;
}

function renderLibrary() {
  renderDeckFilter();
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
      <button class="delete-card" type="button" data-action="delete-card" aria-label="Delete card: ${escapeHtml(card.question)}" title="Delete card">×</button>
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
      isToday: key === today,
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
  if (!isFlipped || !activeCardId) return;
  const card = data.cards.find((item) => item.id === activeCardId);
  if (!card) return;
  const now = new Date();
  card.reviews += 1;

  if (rating === "again") {
    card.lapses += 1;
    card.ease = Math.max(1.3, card.ease - 0.2);
    card.dueAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
  } else if (rating === "hard") {
    card.interval = Math.max(1, Math.round(Math.max(1, card.interval) * 1.2));
    card.ease = Math.max(1.3, card.ease - 0.15);
    now.setDate(now.getDate() + card.interval);
    card.dueAt = now.toISOString();
  } else if (rating === "good") {
    card.interval = card.interval < 1 ? 1 : Math.max(1, Math.round(card.interval * card.ease));
    now.setDate(now.getDate() + card.interval);
    card.dueAt = now.toISOString();
  } else if (rating === "easy") {
    card.interval = card.interval < 1 ? 4 : Math.max(4, Math.round(card.interval * card.ease * 1.3));
    card.ease = Math.min(3, card.ease + 0.15);
    now.setDate(now.getDate() + card.interval);
    card.dueAt = now.toISOString();
  } else {
    return;
  }

  data.history.push({ day: today, cardId: card.id, deck: card.deck, rating, at: new Date().toISOString() });
  saveData();
  activeCardId = null;
  isFlipped = false;
  render();
  showToast(rating === "again" ? "We’ll bring this one back in 10 minutes." : "Review saved. Nice work.");
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.view));
});

document.querySelector("#cardForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const deck = document.querySelector("#deckInput").value.trim() || "General";
  const question = document.querySelector("#questionInput").value.trim();
  const answer = document.querySelector("#answerInput").value.trim();
  if (!question || !answer) return;
  addCard(deck, question, answer);
  saveData();
  event.currentTarget.reset();
  document.querySelector("#deckInput").value = deck;
  switchView("library");
  showToast("Card planted. It’s ready when you are.");
});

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
  } else if (action === "open-library") {
    switchView("library");
    if (!data.cards.length) document.querySelector("#questionInput").focus();
  }
  const rating = event.target.closest("[data-rating]")?.dataset.rating;
  if (rating) rateCard(rating);
});

cardList.addEventListener("click", (event) => {
  const button = event.target.closest('[data-action="delete-card"]');
  if (!button) return;
  const cardElement = button.closest(".library-card");
  const card = data.cards.find((item) => item.id === cardElement.dataset.id);
  if (!card) return;
  data.cards = data.cards.filter((item) => item.id !== card.id);
  if (activeCardId === card.id) activeCardId = null;
  saveData();
  render();
  showToast("Card removed from your library.");
});

searchInput.addEventListener("input", renderLibrary);
deckFilter.addEventListener("change", renderLibrary);

document.querySelector("#exportButton").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = "recall-garden-backup.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Backup downloaded.");
});

document.querySelector("#importInput").addEventListener("change", async (event) => {
  const [file] = event.target.files || [];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || !Array.isArray(parsed.cards)) throw new Error("This file is not a Recall Garden backup.");
    const existingIds = new Set(data.cards.map((card) => card.id));
    const imported = parsed.cards.filter((card) => card && typeof card.question === "string" && typeof card.answer === "string");
    const seenIds = new Set(existingIds);
    const newCards = imported.map((card) => {
      let id = String(card.id || createId());
      if (seenIds.has(id)) id = createId();
      seenIds.add(id);
      return {
        id,
        deck: typeof card.deck === "string" && card.deck.trim() ? card.deck.trim() : "General",
        question: card.question,
        answer: card.answer,
        dueAt: normalizeDueAt(card.dueAt),
        interval: Math.max(0, Number(card.interval) || 0),
        ease: Math.min(3, Math.max(1.3, Number(card.ease) || 2.5)),
        reviews: Math.max(0, Number(card.reviews) || 0),
        lapses: Math.max(0, Number(card.lapses) || 0),
        createdAt: card.createdAt || new Date().toISOString(),
      };
    });
    const importedIds = new Set(newCards.map((card) => card.id));
    const importedHistory = Array.isArray(parsed.history)
      ? parsed.history.filter((entry) => entry && typeof entry.day === "string" && (!entry.cardId || existingIds.has(String(entry.cardId)) || importedIds.has(String(entry.cardId))))
      : [];
    data.cards.push(...newCards);
    data.history.push(...importedHistory);
    saveData();
    render();
    showToast(`${newCards.length} ${newCards.length === 1 ? "card" : "cards"} imported.`);
  } catch (error) {
    showToast(error instanceof SyntaxError ? "That file isn’t valid JSON." : error.message || "Couldn’t import that backup.");
  } finally {
    event.target.value = "";
  }
});

document.addEventListener("keydown", (event) => {
  if (currentView !== "review" || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.matches("input, textarea, select")) return;
  const insideReview = event.target.closest(".review-wrap");
  const pageBody = event.target === document.body || event.target === document.documentElement;
  if (!insideReview && !pageBody) return;
  if (event.code === "Space" && (pageBody || event.target.closest('[data-action="flip"]'))) {
    event.preventDefault();
    if (getDueCards().length) {
      isFlipped = !isFlipped;
      renderReview();
    }
  }
  if (isFlipped && ["Digit1", "Digit2", "Digit3", "Digit4"].includes(event.code)) {
    rateCard(["again", "hard", "good", "easy"][Number(event.code.slice(-1)) - 1]);
  }
});

document.querySelector("#headerDate").textContent = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric",
}).format(new Date());
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Recall Garden could not enable offline mode.", error);
    });
  });
}

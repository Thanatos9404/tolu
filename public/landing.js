import { deviceLanguage } from './lib/language.js';
import { homeWords } from './landing-words.js';
import { sampleAction } from './lib/example-words.js';

const pageLanguage = document.querySelector('#page-lang');
const requested = new URLSearchParams(location.search).get('lang');
function storedLanguage() {
  try { return localStorage.getItem('tolu.language'); } catch { return null; }
}
const preference = [requested, storedLanguage(), deviceLanguage()].find(code => Object.hasOwn(homeWords, code));
let labels = homeWords[preference || 'en'];

// Change only direct text nodes. Keep icons, headings, child controls and
// keyboard focus in place. Strings never enter the page as HTML.
function replaceText(node, text) {
  const label = [...node.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
  if (label) label.textContent = text;
}

function updateMix(mix) {
  const [amount, detail] = labels[mix];
  document.querySelector("#amount").textContent = amount;
  document.querySelector("#breakdown").textContent = detail;
}

// Preserve demo, note and other route flags when handing a shopper to a tool.
// The separate voice sampler always follows its own selection.
const toolLinks = [...document.links].filter(a => a.id !== 'language-link' &&
  a.origin === location.origin && ['/packs/', '/list/', '/bill/', '/family/'].includes(a.pathname));

function renderLanguage(choice) {
  const code = choice || 'en';
  pageLanguage.value = code;
  labels = homeWords[code];
  document.documentElement.lang = code === 'od' ? 'or' : code;
  document.title = 'Tolu — ' + labels.title;
  for (const el of document.querySelectorAll('[data-copy]')) {
    const key = el.dataset.copy;
    replaceText(el, labels[key] + (key === 'tour' ? ' · 1:17' : ''));
  }
  for (const el of document.querySelectorAll('[data-label]')) {
    el.setAttribute('aria-label', labels[el.dataset.label]);
  }
  for (const line of document.querySelectorAll('[data-weight]')) {
    replaceText(line, labels.atta + ' ' + line.dataset.weight + ' ' + labels.kg + ' × 1');
  }
  updateMix(document.querySelector('[data-mix][aria-pressed="true"]').dataset.mix);
  for (const a of toolLinks) {
    const link = new URL(a.href);
    if (choice) link.searchParams.set('lang', choice);
    else link.searchParams.delete('lang');
    a.href = link.pathname + link.search;
  }
  document.querySelector('.nav-list').title = labels.myList;
  watch.title = labels.watch;
  language.value = choice || 'hi';
  changeLanguage();
  const dub = code === 'hi' ? 'hi' : 'en';
  chooseDub(dub, false);
  watch.href = dub === 'hi' ? '/assets/launch-hi.mp4' : '/assets/launch.mp4';
}

function selectOne(selector, action) {
  const choices = document.querySelectorAll(selector);
  for (const choice of choices) {
    choice.addEventListener("click", () => {
      for (const item of choices) item.setAttribute("aria-pressed", String(item === choice));
      action(choice);
    });
  }
}

selectOne("[data-show]", ({ dataset }) => {
  document.querySelector("#shelf").hidden = dataset.show !== "shelf";
  document.querySelector("#counter").hidden = dataset.show !== "counter";
});

selectOne("[data-mix]", ({ dataset }) => updateMix(dataset.mix));

// Language samples use pre-recorded clips so visitors can try them without an API call.
const language = document.querySelector("#lang");
const phrase = document.querySelector("#phrase");
const hear = document.querySelector("#hear");
const voice = document.querySelector("#voice");
const audioError = document.querySelector("#audio-error");
const packLink = document.querySelector("#language-link");
const captions = { hi: phrase.textContent };

function updateCaption() {
  const code = language.value;
  phrase.lang = captions[code] ? language.selectedOptions[0].lang : "en";
  phrase.textContent = captions[code] || "One 5 kg pack and one 2 kg pack cost ₹397. You have ₹3 left.";
}

function changeLanguage() {
  const code = language.value;
  voice.pause();
  audioError.textContent = "";
  voice.src = "/assets/voice/" + code + ".mp3";
  // A source change can cancel the pending pause event on some browsers.
  updateAudioButton();
  packLink.href = "/packs/?demo=atta&lang=" + code;
  const samples = document.querySelector('#notes-link');
  samples.textContent = sampleAction[pageLanguage.value];
  samples.href = '/packs/?note=' + code + '&lang=' + pageLanguage.value;
  updateCaption();
}

language.addEventListener("change", changeLanguage);
fetch("/assets/voice/atta.json")
  .then(response => response.ok ? response.json() : {})
  .then(data => {
    for (const option of language.options) {
      if (typeof data[option.value] === "string") captions[option.value] = data[option.value];
    }
    updateCaption();
  })
  .catch(() => { /* The English explanation and Hindi caption are available offline. */ });

function updateAudioButton() {
  hear.querySelector("use").setAttribute("href", voice.paused ? "#play" : "#pause");
  hear.querySelector("span").textContent = voice.paused ? labels.play : labels.pause;
}
voice.addEventListener("play", updateAudioButton);
voice.addEventListener("pause", updateAudioButton);
voice.addEventListener("ended", updateAudioButton);
hear.addEventListener("click", async () => {
  if (!voice.paused) {
    voice.pause();
    return;
  }
  audioError.textContent = "";
  const source = voice.src;
  try {
    await voice.play();
  } catch (error) {
    if (voice.src === source && error.name !== "AbortError") {
      audioError.textContent = labels.audioError;
      updateAudioButton();
    }
  }
});

const film = document.querySelector("#film");
const video = film.querySelector("video");
const watch = document.querySelector(".watch");
const filmError = document.querySelector("#film-error");
function playFilm() {
  filmError.textContent = "";
  return video.play().catch(error => {
    if (error.name === "NotAllowedError" || error.name === "AbortError") return;
    filmError.textContent = labels.filmError;
  });
}
const dubButtons = [...document.querySelectorAll("[data-dub]")];
function chooseDub(code, play = true) {
  const current = dubButtons.find(b => b.getAttribute("aria-pressed") === "true");
  if (current?.dataset.dub === code) return;
  const previousTime = video.currentTime || 0;
  const playing = !video.paused && !video.ended;
  for (const b of dubButtons) b.setAttribute("aria-pressed", String(b.dataset.dub === code));
  video.src = code === "hi" ? "/assets/launch-hi.mp4" : "/assets/launch.mp4";
  if (previousTime > 0 && previousTime < 35.7) video.currentTime = previousTime;
  if (playing && play && film.open) playFilm();
}
for (const b of dubButtons) b.addEventListener("click", () => chooseDub(b.dataset.dub));
// New visitors with a supported device language can read the first screen.
// English keeps Hindi as the first voice sample until a preference is set.
for (const option of language.options) pageLanguage.append(option.cloneNode(true));
pageLanguage.parentElement.hidden = false;
renderLanguage(preference);
pageLanguage.addEventListener('change', () => {
  const code = pageLanguage.value;
  const url = new URL(location.href);
  url.searchParams.set('lang', code);
  history.replaceState(history.state, '', url);
  try { localStorage.setItem('tolu.language', code); } catch { /* Tool URLs also carry the choice. */ }
  renderLanguage(code);
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  const explicit = new URLSearchParams(location.search).get('lang');
  const next = [explicit, storedLanguage(), deviceLanguage()].find(code => Object.hasOwn(homeWords, code));
  if ((next || 'en') !== pageLanguage.value) renderLanguage(next);
});
watch.addEventListener("click", event => {
  if (!film.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  voice.pause();
  filmError.textContent = "";
  if (!video.poster) video.poster = "/assets/poster.jpg";
  if (video.error) video.load();
  film.showModal();
  playFilm();
});
document.querySelector("#close-film").addEventListener("click", () => film.close());
film.addEventListener("click", event => {
  if (event.target === film) film.close();
});
film.addEventListener("close", () => {
  video.pause();
  video.currentTime = 0;
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => { /* The tools also work without caching. */ });
}

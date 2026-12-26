"use strict";

// These are fixed shelf examples. Pack Picker handles custom quantities and offers.
const examples = {
  big: ["10 kg for ₹501.50", "3 kg extra. That’s ₹101.50 over budget."],
  small: ["8 kg for ₹476", "4 × ₹119. That’s 1 kg extra and ₹76 over budget."],
  pair: ["7 kg for ₹397", "₹278 + ₹119. Just enough atta, with ₹3 left."],
};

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

selectOne("[data-mix]", ({ dataset }) => {
  const [amount, detail] = examples[dataset.mix];
  document.querySelector("#amount").textContent = amount;
  document.querySelector("#breakdown").textContent = detail;
});

// Language samples use pre-recorded clips so visitors can try them without an API call.
const language = document.querySelector("#lang");
const phrase = document.querySelector("#phrase");
const hear = document.querySelector("#hear");
const voice = document.querySelector("#voice");
const audioError = document.querySelector("#audio-error");
const packLink = document.querySelector("#language-link");
const captions = { hi: phrase.textContent };
const requested = new URLSearchParams(location.search).get("lang");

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
  packLink.href = "/packs/?lang=" + code;
  updateCaption();
}

if ([...language.options].some(option => option.value === requested)) {
  language.value = requested;
}
changeLanguage();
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
  hear.querySelector("span").textContent = voice.paused ? "Listen" : "Pause";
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
      audioError.textContent = "This audio couldn’t play. Check your connection and try again.";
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
    filmError.textContent = "This video couldn’t play. Check your connection or try the example below.";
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
if (requested === "hi") chooseDub("hi", false);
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

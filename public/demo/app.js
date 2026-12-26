const movie = document.querySelector('#walk');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const chapters = [...document.querySelectorAll('[data-time]')];
const error = document.querySelector('#error');
const fail = () => {
  error.textContent = 'The video needs a connection. You can read the walkthrough below or try a sample.';
};
function update() {
  const current = chapters.filter(el => Number(el.dataset.time) <= movie.currentTime).at(-1) || chapters[0];
  for (const button of chapters) {
    if (button === current) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
}
for (const button of chapters) {
  button.addEventListener('click', async () => {
    if (movie.error || movie.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) movie.load();
    movie.currentTime = Number(button.dataset.time);
    if (movie.getBoundingClientRect().top < 0) movie.scrollIntoView({ block: 'center' });
    try { await movie.play(); }
    catch (e) { if (e.name !== 'AbortError') fail(); }
  });
}
movie.addEventListener('timeupdate', update);
movie.addEventListener('seeked', update);
movie.addEventListener('loadedmetadata', () => { error.textContent = ''; });
movie.addEventListener('playing', () => { error.textContent = ''; });
movie.addEventListener('error', fail);
movie.querySelector('source').addEventListener('error', fail);
if (movie.error || !navigator.onLine && !movie.readyState) fail();

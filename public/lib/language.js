export const languages = {
  en:'English',hi:'हिन्दी',bn:'বাংলা',gu:'ગુજરાતી',kn:'ಕನ್ನಡ',ml:'മലയാളം',
  mr:'मराठी',od:'ଓଡ଼ିଆ',pa:'ਪੰਜਾਬੀ',ta:'தமிழ்',te:'తెలుగు'
};
export const allLanguages = {
  ...languages,as:'অসমীয়া · Assamese',brx:'बड़ो · Bodo',doi:'डोगरी · Dogri',
  ks:'کٲشُر · Kashmiri',kok:'कोंकणी · Konkani',mai:'मैथिली · Maithili',
  mni:'ꯃꯤꯇꯩꯂꯣꯟ · Manipuri',ne:'नेपाली · Nepali',sa:'संस्कृतम् · Sanskrit',
  sat:'ᱥᱟᱱᱛᱟᱲᱤ · Santali',sd:'سنڌي · Sindhi',ur:'اردو · Urdu'
};
export function langTag(code,text='') {
  // The synthetic Sindhi shelf note uses Arabic script. A translated
  // counter question can use Devanagari, so tag the actual output.
  if (code==='sd') return /\p{Script=Devanagari}/u.test(text)?'sd-Deva':'sd-Arab';
  return ({od:'or',mni:'mni-Mtei',sat:'sat-Olck',ks:'ks-Arab'})[code] || code;
}
// Use only a supported primary locale. An explicit choice always wins.
// A Punjabi preference must match the Gurmukhi interface script.
export function deviceLanguage(locale=globalThis.navigator?.language) {
  if (!locale) return;
  try {
    const {language, script} = new Intl.Locale(locale).maximize();
    const code = language==='or'?'od':language;
    if (code==='en'||!Object.hasOwn(languages,code)) return;
    const expected = new Intl.Locale(language+'-IN').maximize().script;
    if (expected && expected===script) return code;
  } catch { /* Invalid or unsupported locale. Use the default interface. */ }
}
export function getLang() {
  let stored;
  try {stored=localStorage.getItem('tolu.language')} catch {}
  const query=new URL(location.href).searchParams.get('lang');
  return [query,stored,deviceLanguage(),'en'].find(l=>Object.hasOwn(languages,l));
}
export function mountLanguages(select,onChange=()=>{}) {
  // Back/forward navigation may restore a frozen page with an old basket.
  // After "Clear this tab" never show its draft again, even from the bfcache.
  try {
    const stamp=sessionStorage.getItem('tolu.reset');
    window.addEventListener('pageshow',event=>{
      if(event.persisted && stamp!==sessionStorage.getItem('tolu.reset')){
        // Stop receipt redraw and other pageshow handlers from writing a
        // cleared draft back into sessionStorage during the replacement.
        event.stopImmediatePropagation();
        document.body.hidden=true;
        document.body.replaceChildren();
        location.replace(location.pathname);
      }
    },{capture:true});
  } catch { /* Site storage may be disabled. */ }
  select.replaceChildren(...Object.entries(languages).map(([value,name])=>new Option(name,value)));
  select.value=getLang();
  function update() {
    document.documentElement.lang=select.value==='od'?'or':select.value;
    try {localStorage.setItem('tolu.language',select.value)}catch {}
  }
  update();
  select.addEventListener('change',()=>{
    const url=new URL(location.href);
    url.searchParams.set('lang',select.value);
    history.replaceState(history.state,'',url);
    update();onChange(select.value);
    document.dispatchEvent(new Event('tolu:language'));
  });
}


import { weightRow } from '../lib/weigh-row.js';
import { looseWords } from '../lib/loose-words.js';
import { words as billWords } from '../bill/words.js';
import { words as packWords } from '../packs/words.js';

export const listLabels = {
  en: {
    checkPrice:'Check price', saveTick:'Save & tick',
    knownTotal:'Known subtotal', pricesToCheck:'Prices to check',
    allPriced:'Tick priced items',
    priceLater:'Leave the price blank and add it when you tick this item.',
    clearPrice:'Leaving the price blank will untick this item.',
    needPrices:'Add the missing prices to check the full list against your bill.',
    cap:'Up to {amount} for {item}',
    nav:'My list', savePick:'Add to my list', title:'Your shopping list.',
    tagline:'Tick off what you pick up. See what’s left in your budget.',
    skip:'Skip to list', items:'Shopping list', all:'Tick all', none:'Untick all',
    inBag:'In your basket', toPick:'Still to pick', trip:'Trip budget (₹)', total:'Full list total',
    itemEdit:'Edit item', cancel:'Cancel', pickedOnly:'Compare only the items I picked up',
    empty:'Add a grocery here or bring your picks over from Pack Picker.',
    itemError:'Enter the item name and pack size.', ready:'All picked up',
    fit:'One fewer would fit your budget',
    apply:'Reduce to {qty}', keepCurrent:'Keep {qty}',
    keepQty:'Keep this quantity', keepHint:'Don’t suggest buying fewer.', qtyKept:'Full quantity needed',
    storage:'This list could not be loaded. Check your tab or start a new list.',
    fallback:'Select and copy your list below.'
  },
  hi: {
    checkPrice:'दाम देखें', saveTick:'दाम सहेजें और टिक लगाएँ',
    knownTotal:'जिनके दाम पता हैं उनका जोड़', pricesToCheck:'दाम देखने बाकी हैं',
    allPriced:'जिनके दाम लिखे हैं उन पर टिक लगाएँ',
    priceLater:'दाम अभी खाली छोड़ सकते हैं। सामान पर टिक लगाते समय भरें।',
    clearPrice:'दाम खाली छोड़ने पर इस सामान का टिक हट जाएगा।',
    needPrices:'पूरी सूची को बिल से मिलाने के लिए बाकी दाम भरें।',
    cap:'{item} के लिए ज़्यादा से ज़्यादा {amount}',
    nav:'मेरी सूची', savePick:'मेरी सूची में जोड़ें', title:'खरीदारी की सूची।',
    tagline:'जो सामान ले लिया है उस पर टिक लगाएँ और देखें कि बजट में कितने पैसे बचे हैं।',
    skip:'सूची पर जाएँ', items:'सामान की सूची', all:'सब पर टिक लगाएँ', none:'सभी टिक हटाएँ',
    inBag:'टोकरी में', toPick:'अभी लेना है', trip:'पूरी खरीदारी का बजट (₹)', total:'पूरी सूची का कुल',
    itemEdit:'सामान बदलें', cancel:'रद्द करें', pickedOnly:'सिर्फ़ लिए हुए सामान का बिल मिलाएँ',
    empty:'यहाँ सामान जोड़ें या पैकेट चुनकर अपनी सूची में लाएँ।',
    itemError:'सामान का नाम और पैकेट का आकार लिखें।', ready:'सारा सामान ले लिया',
    fit:'एक कम लेंगे तो बजट में आ जाएगा',
    apply:'घटाकर {qty} करें', keepCurrent:'{qty} ही रखें',
    keepQty:'इतनी ही मात्रा रखें', keepHint:'कम लेने का सुझाव न दें।', qtyKept:'पूरी मात्रा चाहिए',
    storage:'सूची नहीं खुल पाई। अपना टैब देखें या नई सूची बनाएँ।',
    fallback:'नीचे दी गई सूची चुनकर कॉपी करें।'
  },
  bn: {
    checkPrice:'দাম দেখুন', saveTick:'দাম রেখে টিক দিন',
    knownTotal:'জানা দামগুলোর যোগফল', pricesToCheck:'দাম দেখা বাকি',
    allPriced:'দাম লেখা জিনিসগুলোতে টিক দিন',
    priceLater:'দাম এখন খালি রাখতে পারেন। জিনিসটিতে টিক দেওয়ার সময় দাম লিখুন।',
    clearPrice:'দাম খালি রাখলে জিনিসটির টিক উঠে যাবে।',
    needPrices:'পুরো তালিকা বিলের সঙ্গে মেলাতে বাকি দামগুলো লিখুন।',
    cap:'{item} কিনতে সর্বোচ্চ {amount}',
    nav:'আমার তালিকা', savePick:'আমার তালিকায় যোগ করুন', title:'আপনার বাজারের তালিকা।',
    tagline:'যা নিয়েছেন তাতে টিক দিন। বাজেটে কত টাকা বাকি দেখুন।',
    skip:'তালিকায় যান', items:'বাজারের তালিকা', all:'সবকটিতে টিক দিন', none:'সব টিক সরান',
    inBag:'ঝুড়িতে আছে', toPick:'এখনও নিতে হবে', trip:'বাজারের বাজেট (₹)', total:'পুরো তালিকার মোট দাম',
    itemEdit:'জিনিস বদলান', cancel:'বাতিল', pickedOnly:'শুধু নেওয়া জিনিসগুলো বিলের সঙ্গে মেলান',
    empty:'এখানে জিনিস যোগ করুন বা প্যাকেট বেছে তালিকায় আনুন।',
    itemError:'জিনিসের নাম ও প্যাকেটের মাপ লিখুন।', ready:'সব নেওয়া হয়েছে',
    fit:'একটি কম নিলে বাজেটের মধ্যে হবে',
    apply:'কমিয়ে {qty} করুন', keepCurrent:'{qty} রাখুন',
    keepQty:'এই পরিমাণই রাখুন', keepHint:'কম কেনার পরামর্শ দেবেন না।', qtyKept:'পুরো পরিমাণ দরকার',
    storage:'তালিকা খোলা গেল না। ট্যাব দেখুন বা নতুন তালিকা বানান।',
    fallback:'নিচের তালিকাটি বেছে কপি করুন।'
  },
  gu: {
    checkPrice:'ભાવ જુઓ', saveTick:'ભાવ સાચવીને ટિક કરો',
    knownTotal:'જેના ભાવ જાણીતા છે તેનો સરવાળો', pricesToCheck:'ભાવ જોવાના બાકી',
    allPriced:'જેના ભાવ લખ્યા છે તેના પર ટિક કરો',
    priceLater:'ભાવ અત્યારે ખાલી રાખી શકો છો. વસ્તુ પર ટિક કરો ત્યારે ભાવ લખો.',
    clearPrice:'ભાવ ખાલી રાખશો તો આ વસ્તુની ટિક નીકળી જશે.',
    needPrices:'આખી યાદી બિલ સાથે સરખાવવા બાકીના ભાવ લખો.',
    cap:'{item} માટે વધુમાં વધુ {amount}',
    nav:'મારી યાદી', savePick:'મારી યાદીમાં ઉમેરો', title:'ખરીદીની યાદી.',
    tagline:'જે વસ્તુ લીધી હોય તેની સામે ટિક કરો. બજેટમાં કેટલા રૂપિયા બાકી છે તે જુઓ.',
    skip:'યાદી પર જાઓ', items:'ખરીદીની યાદી', all:'બધા પર ટિક કરો', none:'બધી ટિક કાઢો',
    inBag:'ટોપલીમાં', toPick:'હજી લેવાનું છે', trip:'ખરીદીનું બજેટ (₹)', total:'આખી યાદીનો કુલ ખર્ચ',
    itemEdit:'વસ્તુ બદલો', cancel:'રદ કરો', pickedOnly:'ફક્ત લીધેલી વસ્તુઓ બિલ સાથે સરખાવો',
    empty:'અહીં વસ્તુ ઉમેરો અથવા પૅક પસંદ કરીને યાદીમાં ઉમેરો.',
    itemError:'વસ્તુનું નામ અને પૅકનું માપ લખો.', ready:'બધી વસ્તુઓ લઈ લીધી',
    fit:'એક ઓછું લેશો તો બજેટમાં આવી જશે',
    apply:'ઘટાડીને {qty} કરો', keepCurrent:'{qty} જ રાખો',
    keepQty:'આટલું જ રાખો', keepHint:'ઓછું લેવાનું સૂચન ન કરો.', qtyKept:'પૂરો જથ્થો જોઈએ',
    storage:'યાદી ખૂલી શકી નથી. ટૅબ તપાસો અથવા નવી યાદી બનાવો.',
    fallback:'નીચેની યાદી પસંદ કરીને કૉપિ કરો.'
  },
  kn: {
    checkPrice:'ಬೆಲೆ ನೋಡಿ', saveTick:'ಬೆಲೆ ಉಳಿಸಿ ಗುರುತು ಹಾಕಿ',
    knownTotal:'ಬೆಲೆ ತಿಳಿದ ವಸ್ತುಗಳ ಒಟ್ಟು ಮೊತ್ತ', pricesToCheck:'ಬೆಲೆ ನೋಡಬೇಕಾದವು',
    allPriced:'ಬೆಲೆ ಬರೆದ ವಸ್ತುಗಳಿಗೆ ಗುರುತು ಹಾಕಿ',
    priceLater:'ಈಗ ಬೆಲೆಯನ್ನು ಖಾಲಿ ಬಿಡಬಹುದು. ಈ ವಸ್ತುವಿಗೆ ಗುರುತು ಹಾಕುವಾಗ ಬೆಲೆ ಬರೆಯಿರಿ.',
    clearPrice:'ಬೆಲೆಯನ್ನು ಖಾಲಿ ಬಿಟ್ಟರೆ ಈ ವಸ್ತುವಿನ ಗುರುತು ಅಳಿಸಲಾಗುತ್ತದೆ.',
    needPrices:'ಇಡೀ ಪಟ್ಟಿಯನ್ನು ಬಿಲ್ ಜೊತೆ ಹೋಲಿಸಲು ಉಳಿದ ಬೆಲೆಗಳನ್ನು ಬರೆಯಿರಿ.',
    cap:'{item} ಖರೀದಿಗೆ ಗರಿಷ್ಠ {amount}',
    nav:'ನನ್ನ ಪಟ್ಟಿ', savePick:'ನನ್ನ ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ', title:'ನಿಮ್ಮ ಖರೀದಿ ಪಟ್ಟಿ.',
    tagline:'ತೆಗೆದುಕೊಂಡ ವಸ್ತುಗಳಿಗೆ ಗುರುತು ಹಾಕಿ. ಬಜೆಟ್‌ನಲ್ಲಿ ಎಷ್ಟು ಹಣ ಉಳಿದಿದೆ ನೋಡಿ.',
    skip:'ಪಟ್ಟಿಗೆ ಹೋಗಿ', items:'ಖರೀದಿ ಪಟ್ಟಿ', all:'ಎಲ್ಲವನ್ನೂ ಗುರುತಿಸಿ', none:'ಎಲ್ಲ ಗುರುತು ತೆಗೆಯಿರಿ',
    inBag:'ಬುಟ್ಟಿಯಲ್ಲಿ', toPick:'ಇನ್ನೂ ಬೇಕಾದವು', trip:'ಖರೀದಿಯ ಬಜೆಟ್ (₹)', total:'ಇಡೀ ಪಟ್ಟಿಯ ಮೊತ್ತ',
    itemEdit:'ವಸ್ತು ಬದಲಿಸಿ', cancel:'ರದ್ದುಮಾಡಿ', pickedOnly:'ತೆಗೆದುಕೊಂಡ ವಸ್ತುಗಳನ್ನು ಮಾತ್ರ ಬಿಲ್ ಜೊತೆ ಹೋಲಿಸಿ',
    empty:'ಇಲ್ಲಿ ವಸ್ತು ಸೇರಿಸಿ ಅಥವಾ ಪ್ಯಾಕ್‌ಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ.',
    itemError:'ವಸ್ತುವಿನ ಹೆಸರು ಮತ್ತು ಪ್ಯಾಕ್ ಗಾತ್ರ ಬರೆಯಿರಿ.', ready:'ಎಲ್ಲವನ್ನೂ ತೆಗೆದುಕೊಂಡಿದ್ದೀರಿ',
    fit:'ಒಂದು ಕಡಿಮೆ ತೆಗೆದುಕೊಂಡರೆ ಬಜೆಟ್‌ನಲ್ಲಿ ಬರುತ್ತದೆ',
    apply:'{qty}ಕ್ಕೆ ಇಳಿಸಿ', keepCurrent:'{qty} ಇರಲಿ',
    keepQty:'ಇಷ್ಟೇ ಪ್ರಮಾಣ ಇರಲಿ', keepHint:'ಕಡಿಮೆ ಕೊಳ್ಳಲು ಸೂಚಿಸಬೇಡಿ.', qtyKept:'ಪೂರ್ಣ ಪ್ರಮಾಣ ಬೇಕು',
    storage:'ಪಟ್ಟಿ ತೆರೆಯಲು ಆಗಲಿಲ್ಲ. ಟ್ಯಾಬ್ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಹೊಸ ಪಟ್ಟಿ ಮಾಡಿ.',
    fallback:'ಕೆಳಗಿನ ಪಟ್ಟಿ ಆಯ್ದು ನಕಲಿಸಿ.'
  },
  ml: {
    checkPrice:'വില നോക്കൂ', saveTick:'വില സേവ് ചെയ്ത് ടിക്ക് ഇടൂ',
    knownTotal:'വില അറിയുന്നവയുടെ ആകെ തുക', pricesToCheck:'വില നോക്കാനുള്ളവ',
    allPriced:'വില എഴുതിയവയ്ക്ക് ടിക്ക് ഇടൂ',
    priceLater:'ഇപ്പോൾ വില എഴുതേണ്ടതില്ല. ഈ സാധനത്തിന് ടിക്ക് ഇടുമ്പോൾ വില ചേർക്കാം.',
    clearPrice:'വില ഒഴിച്ചിട്ടാൽ ഈ സാധനത്തിന്റെ ടിക്ക് നീങ്ങും.',
    needPrices:'പട്ടിക മുഴുവൻ ബില്ലുമായി താരതമ്യം ചെയ്യാൻ ബാക്കി വിലകൾ കൂടി ചേർക്കൂ.',
    cap:'{item} വാങ്ങാൻ പരമാവധി {amount}',
    nav:'എന്റെ പട്ടിക', savePick:'എന്റെ പട്ടികയിൽ ചേർക്കൂ', title:'വാങ്ങാനുള്ള സാധനങ്ങൾ.',
    tagline:'എടുത്ത സാധനങ്ങൾക്ക് ടിക്ക് ഇടൂ. ബജറ്റിൽ എത്ര ബാക്കിയെന്ന് നോക്കൂ.',
    skip:'പട്ടികയിലേക്ക് പോകൂ', items:'സാധനങ്ങളുടെ പട്ടിക', all:'എല്ലാം ടിക്ക് ചെയ്യൂ', none:'എല്ലാ ടിക്കും നീക്കൂ',
    inBag:'കൊട്ടയിൽ', toPick:'ഇനി എടുക്കാനുള്ളത്', trip:'വാങ്ങാനുള്ള ബജറ്റ് (₹)', total:'പട്ടികയിലെ ആകെ തുക',
    itemEdit:'ഇനം തിരുത്തൂ', cancel:'റദ്ദാക്കൂ', pickedOnly:'എടുത്ത സാധനങ്ങൾ മാത്രം ബില്ലുമായി താരതമ്യം ചെയ്യൂ',
    empty:'സാധനം ഇവിടെ ചേർക്കൂ അല്ലെങ്കിൽ പാക്കുകൾ തിരഞ്ഞെടുത്ത് പട്ടികയിൽ ചേർക്കൂ.',
    itemError:'സാധനത്തിന്റെ പേരും പാക്കിന്റെ അളവും നൽകൂ.', ready:'എല്ലാം എടുത്തു',
    fit:'ഒന്ന് കുറച്ചാൽ ബജറ്റിൽ ഒതുങ്ങും',
    apply:'{qty} ആയി കുറയ്ക്കുക', keepCurrent:'{qty} നിലനിർത്തുക',
    keepQty:'ഈ അളവ് നിലനിർത്തുക', keepHint:'കുറച്ച് വാങ്ങാൻ നിർദേശിക്കരുത്.', qtyKept:'മുഴുവൻ അളവും വേണം',
    storage:'പട്ടിക തുറക്കാനായില്ല. ടാബ് പരിശോധിക്കൂ അല്ലെങ്കിൽ പുതിയ പട്ടിക തയ്യാറാക്കൂ.',
    fallback:'താഴെയുള്ള പട്ടിക തിരഞ്ഞെടുത്ത് പകർത്തൂ.'
  },
  mr: {
    checkPrice:'किंमत पाहा', saveTick:'किंमत नोंदवून खूण करा',
    knownTotal:'किंमत माहीत असलेल्या वस्तूंची बेरीज', pricesToCheck:'किंमत पाहायची बाकी',
    allPriced:'किंमत लिहिलेल्या वस्तूंवर खूण करा',
    priceLater:'आत्ता किंमत रिकामी सोडू शकता. वस्तूवर खूण करताना किंमत लिहा.',
    clearPrice:'किंमत रिकामी सोडल्यास या वस्तूची खूण निघेल.',
    needPrices:'पूर्ण यादी बिलाशी जुळवण्यासाठी उरलेल्या किमती लिहा.',
    cap:'{item} साठी जास्तीत जास्त {amount}',
    nav:'माझी यादी', savePick:'माझ्या यादीत जोडा', title:'तुमची खरेदी यादी.',
    tagline:'घेतलेल्या वस्तूंवर खूण करा. बजेटमध्ये किती पैसे उरले ते पाहा.',
    skip:'यादीवर जा', items:'खरेदी यादी', all:'सर्वांवर खूण करा', none:'सर्व खुणा काढा',
    inBag:'टोपलीत', toPick:'अजून घ्यायचे आहे', trip:'खरेदीचे बजेट (₹)', total:'पूर्ण यादीची रक्कम',
    itemEdit:'वस्तू बदला', cancel:'रद्द करा', pickedOnly:'फक्त घेतलेल्या वस्तू बिलाशी जुळवा',
    empty:'इथे वस्तू जोडा किंवा पॅक निवडून यादीत आणा.',
    itemError:'वस्तूचे नाव आणि पॅकचे माप लिहा.', ready:'सर्व वस्तू घेतल्या',
    fit:'एक कमी घेतल्यास खर्च बजेटमध्ये बसेल',
    apply:'कमी करून {qty} करा', keepCurrent:'{qty} ठेवा',
    keepQty:'एवढेच ठेवा', keepHint:'कमी घेण्याचा सल्ला देऊ नका.', qtyKept:'पूर्ण प्रमाण हवे',
    storage:'यादी उघडता आली नाही. टॅब तपासा किंवा नवी यादी तयार करा.',
    fallback:'खालील यादी निवडून कॉपी करा.'
  },
  od: {
    checkPrice:'ଦାମ ଦେଖନ୍ତୁ', saveTick:'ଦାମ ରଖି ଟିକ୍ ଦିଅନ୍ତୁ',
    knownTotal:'ଜଣାଥିବା ଦାମଗୁଡ଼ିକର ଯୋଗଫଳ', pricesToCheck:'ଦାମ ଦେଖିବା ବାକି',
    allPriced:'ଦାମ ଲେଖାଥିବା ଜିନିଷରେ ଟିକ୍ ଦିଅନ୍ତୁ',
    priceLater:'ଏବେ ଦାମ ଖାଲି ରଖିପାରିବେ। ଜିନିଷରେ ଟିକ୍ ଦେବା ବେଳେ ଦାମ ଲେଖନ୍ତୁ।',
    clearPrice:'ଦାମ ଖାଲି ରଖିଲେ ଏହି ଜିନିଷରୁ ଟିକ୍ ହଟିଯିବ।',
    needPrices:'ପୂରା ତାଲିକା ବିଲ୍ ସହ ମିଳାଇବା ପାଇଁ ବାକି ଦାମ ଲେଖନ୍ତୁ।',
    cap:'{item} ପାଇଁ ଅତି ବେଶିରେ {amount}',
    nav:'ମୋ ତାଲିକା', savePick:'ମୋ ତାଲିକାରେ ଯୋଡ଼ନ୍ତୁ', title:'ଆପଣଙ୍କ କିଣା ତାଲିକା।',
    tagline:'ନେଇଥିବା ଜିନିଷରେ ଟିକ୍ ଦିଅନ୍ତୁ। ବଜେଟ୍‌ରେ କେତେ ବାକି ଅଛି ଦେଖନ୍ତୁ।',
    skip:'ତାଲିକାକୁ ଯାଆନ୍ତୁ', items:'କିଣା ତାଲିକା', all:'ସବୁଥିରେ ଟିକ୍ ଦିଅନ୍ତୁ', none:'ସବୁ ଟିକ୍ ହଟାନ୍ତୁ',
    inBag:'ଟୋକେଇରେ', toPick:'ଆଉ ନେବାକୁ ଅଛି', trip:'କିଣା ବଜେଟ୍ (₹)', total:'ପୂରା ତାଲିକାର ମୋଟ ଦାମ',
    itemEdit:'ଜିନିଷ ବଦଳାନ୍ତୁ', cancel:'ବାତିଲ କରନ୍ତୁ', pickedOnly:'କେବଳ ନେଇଥିବା ଜିନିଷ ବିଲ୍ ସହ ମିଳାନ୍ତୁ',
    empty:'ଏଠାରେ ଜିନିଷ ଯୋଡ଼ନ୍ତୁ କିମ୍ବା ପ୍ୟାକେଟ୍ ବାଛି ତାଲିକାରେ ଆଣନ୍ତୁ।',
    itemError:'ଜିନିଷର ନାମ ଓ ପ୍ୟାକେଟ୍‌ର ମାପ ଲେଖନ୍ତୁ।', ready:'ସବୁ ଜିନିଷ ନିଆଗଲା',
    fit:'ଗୋଟିଏ କମ୍ ନେଲେ ବଜେଟ୍ ଭିତରେ ହେବ',
    apply:'କମାଇ {qty} କରନ୍ତୁ', keepCurrent:'{qty} ରଖନ୍ତୁ',
    keepQty:'ଏହି ପରିମାଣ ରଖନ୍ତୁ', keepHint:'କମ୍ କିଣିବାକୁ ପରାମର୍ଶ ଦିଅନ୍ତୁ ନାହିଁ।', qtyKept:'ପୂରା ପରିମାଣ ଦରକାର',
    storage:'ତାଲିକା ଖୋଲି ହେଲା ନାହିଁ। ଟ୍ୟାବ୍ ଦେଖନ୍ତୁ ବା ନୂଆ ତାଲିକା କରନ୍ତୁ।',
    fallback:'ତଳ ତାଲିକାଟି ବାଛି କପି କରନ୍ତୁ।'
  },
  pa: {
    checkPrice:'ਭਾਅ ਵੇਖੋ', saveTick:'ਭਾਅ ਦਰਜ ਕਰਕੇ ਟਿੱਕ ਕਰੋ',
    knownTotal:'ਪਤਾ ਲੱਗੇ ਭਾਵਾਂ ਦਾ ਜੋੜ', pricesToCheck:'ਭਾਅ ਵੇਖਣੇ ਬਾਕੀ',
    allPriced:'ਜਿਨ੍ਹਾਂ ਦੇ ਭਾਅ ਲਿਖੇ ਹਨ ਉਨ੍ਹਾਂ ’ਤੇ ਟਿੱਕ ਕਰੋ',
    priceLater:'ਭਾਅ ਹੁਣ ਖਾਲੀ ਛੱਡ ਸਕਦੇ ਹੋ। ਸਮਾਨ ’ਤੇ ਟਿੱਕ ਕਰਨ ਵੇਲੇ ਭਾਅ ਲਿਖੋ।',
    clearPrice:'ਭਾਅ ਖਾਲੀ ਛੱਡਣ ਨਾਲ ਇਸ ਸਮਾਨ ਦਾ ਟਿੱਕ ਹਟ ਜਾਵੇਗਾ।',
    needPrices:'ਪੂਰੀ ਸੂਚੀ ਬਿੱਲ ਨਾਲ ਮਿਲਾਉਣ ਲਈ ਬਾਕੀ ਭਾਅ ਲਿਖੋ।',
    cap:'{item} ਲਈ ਵੱਧ ਤੋਂ ਵੱਧ {amount}',
    nav:'ਮੇਰੀ ਸੂਚੀ', savePick:'ਮੇਰੀ ਸੂਚੀ ਵਿੱਚ ਜੋੜੋ', title:'ਖ਼ਰੀਦਦਾਰੀ ਦੀ ਸੂਚੀ।',
    tagline:'ਜੋ ਸਮਾਨ ਲੈ ਲਿਆ ਹੈ, ਉਸ ’ਤੇ ਟਿੱਕ ਕਰੋ। ਵੇਖੋ ਬਜਟ ਵਿੱਚ ਕਿੰਨੇ ਪੈਸੇ ਬਚੇ ਹਨ।',
    skip:'ਸੂਚੀ ’ਤੇ ਜਾਓ', items:'ਖ਼ਰੀਦਦਾਰੀ ਦੀ ਸੂਚੀ', all:'ਸਭ ’ਤੇ ਟਿੱਕ ਕਰੋ', none:'ਸਾਰੇ ਟਿੱਕ ਹਟਾਓ',
    inBag:'ਟੋਕਰੀ ਵਿੱਚ', toPick:'ਹਾਲੇ ਲੈਣਾ ਹੈ', trip:'ਖ਼ਰੀਦਦਾਰੀ ਦਾ ਬਜਟ (₹)', total:'ਪੂਰੀ ਸੂਚੀ ਦਾ ਜੋੜ',
    itemEdit:'ਸਮਾਨ ਬਦਲੋ', cancel:'ਰੱਦ ਕਰੋ', pickedOnly:'ਸਿਰਫ਼ ਲਏ ਸਮਾਨ ਨੂੰ ਬਿੱਲ ਨਾਲ ਮਿਲਾਓ',
    empty:'ਇੱਥੇ ਸਮਾਨ ਜੋੜੋ ਜਾਂ ਪੈਕ ਚੁਣ ਕੇ ਸੂਚੀ ਵਿੱਚ ਲਿਆਓ।',
    itemError:'ਸਮਾਨ ਦਾ ਨਾਂ ਅਤੇ ਪੈਕ ਦਾ ਮਾਪ ਲਿਖੋ।', ready:'ਸਾਰਾ ਸਮਾਨ ਲੈ ਲਿਆ',
    fit:'ਇੱਕ ਘੱਟ ਲਓ ਤਾਂ ਖ਼ਰਚਾ ਬਜਟ ਵਿੱਚ ਰਹੇਗਾ',
    apply:'ਘਟਾ ਕੇ {qty} ਕਰੋ', keepCurrent:'{qty} ਹੀ ਰੱਖੋ',
    keepQty:'ਇੰਨੀ ਹੀ ਮਾਤਰਾ ਰੱਖੋ', keepHint:'ਘੱਟ ਖ਼ਰੀਦਣ ਦਾ ਸੁਝਾਅ ਨਾ ਦਿਓ।', qtyKept:'ਪੂਰੀ ਮਾਤਰਾ ਚਾਹੀਦੀ ਹੈ',
    storage:'ਸੂਚੀ ਖੁੱਲ੍ਹ ਨਹੀਂ ਸਕੀ। ਟੈਬ ਵੇਖੋ ਜਾਂ ਨਵੀਂ ਸੂਚੀ ਬਣਾਓ।',
    fallback:'ਹੇਠਾਂ ਦਿੱਤੀ ਸੂਚੀ ਚੁਣ ਕੇ ਕਾਪੀ ਕਰੋ।'
  },
  ta: {
    checkPrice:'விலையைப் பாருங்கள்', saveTick:'விலையைச் சேமித்து குறிக்கவும்',
    knownTotal:'விலை தெரிந்த பொருட்களின் மொத்தம்', pricesToCheck:'விலை பார்க்க வேண்டியவை',
    allPriced:'விலை உள்ள பொருட்களைக் குறி',
    priceLater:'விலையை இப்போது காலியாக விடலாம். பொருளைக் குறிக்கும்போது விலையை உள்ளிடவும்.',
    clearPrice:'விலையை காலியாக விட்டால் இந்தப் பொருளின் குறி நீங்கும்.',
    needPrices:'முழுப் பட்டியலையும் ரசீதுடன் ஒப்பிட மீதமுள்ள விலைகளை உள்ளிடவும்.',
    cap:'{item} வாங்க அதிகபட்சம் {amount}',
    nav:'என் பட்டியல்', savePick:'என் பட்டியலில் சேர்', title:'உங்கள் கடைப் பட்டியல்.',
    tagline:'எடுத்த பொருட்களைக் குறிக்கவும். செலவுக்கு எவ்வளவு மீதம் என்று பார்க்கவும்.',
    skip:'பட்டியலுக்குச் செல்', items:'கடைப் பட்டியல்', all:'அனைத்தையும் குறி', none:'குறிகளை நீக்கு',
    inBag:'கூடையில்', toPick:'இன்னும் எடுக்க வேண்டியவை', trip:'மொத்த பட்ஜெட் (₹)', total:'பட்டியலின் மொத்தம்',
    itemEdit:'பொருளைத் திருத்து', cancel:'ரத்து செய்', pickedOnly:'எடுத்த பொருட்களை மட்டும் ரசீதுடன் ஒப்பிடு',
    empty:'இங்கே பொருளைச் சேர்க்கவும் அல்லது பொதிகளைத் தேர்ந்தெடுத்துப் பட்டியலில் சேர்க்கவும்.',
    itemError:'பொருளின் பெயரையும் பொதியின் அளவையும் உள்ளிடவும்.', ready:'எல்லாம் எடுத்தாகிவிட்டது',
    fit:'ஒன்று குறைத்தால் பட்ஜெட்டுக்குள் வரும்',
    apply:'{qty} ஆகக் குறை', keepCurrent:'{qty} வைத்திரு',
    keepQty:'இந்த அளவை வைத்திரு', keepHint:'குறைவாக வாங்கப் பரிந்துரைக்க வேண்டாம்.', qtyKept:'முழு அளவும் தேவை',
    storage:'பட்டியலைத் திறக்க இயலவில்லை. தாவலைப் பார்க்கவும் அல்லது புதிய பட்டியலைத் தொடங்கவும்.',
    fallback:'கீழே உள்ள பட்டியலைத் தேர்ந்தெடுத்து நகலெடுக்கவும்.'
  },
  te: {
    checkPrice:'ధర చూడండి', saveTick:'ధర నమోదు చేసి టిక్ పెట్టండి',
    knownTotal:'ధర తెలిసిన సరుకుల మొత్తం', pricesToCheck:'ధర చూడాల్సినవి',
    allPriced:'ధర రాసిన వాటికి టిక్ పెట్టండి',
    priceLater:'ఇప్పుడు ధర ఖాళీగా వదిలేయవచ్చు. ఈ సరుకుకు టిక్ పెట్టేటప్పుడు ధర రాయండి.',
    clearPrice:'ధర ఖాళీగా వదిలేస్తే ఈ సరుకుపై టిక్ తొలగిపోతుంది.',
    needPrices:'పూర్తి జాబితాను బిల్లుతో పోల్చడానికి మిగిలిన ధరలు రాయండి.',
    cap:'{item} కొనడానికి గరిష్ఠంగా {amount}',
    nav:'నా జాబితా', savePick:'నా జాబితాకు జోడించండి', title:'మీ సరుకుల జాబితా.',
    tagline:'తీసుకున్న వాటికి టిక్ పెట్టండి. బడ్జెట్‌లో ఎంత మిగిలిందో చూడండి.',
    skip:'జాబితాకు వెళ్లండి', items:'సరుకుల జాబితా', all:'అన్నింటికీ టిక్ పెట్టండి', none:'టిక్‌లన్నీ తీసేయండి',
    inBag:'బుట్టలో', toPick:'ఇంకా తీసుకోవాల్సినవి', trip:'మొత్తం బడ్జెట్ (₹)', total:'జాబితా మొత్తం',
    itemEdit:'సరుకును సవరించండి', cancel:'రద్దు చేయండి', pickedOnly:'తీసుకున్న సరుకులను మాత్రమే బిల్లుతో పోల్చండి',
    empty:'ఇక్కడ సరుకులు జోడించండి లేదా ప్యాక్‌లు ఎంచుకుని జాబితాలో చేర్చండి.',
    itemError:'సరుకు పేరు, ప్యాక్ పరిమాణం ఇవ్వండి.', ready:'అన్నీ తీసుకున్నారు',
    fit:'ఒకటి తగ్గిస్తే బడ్జెట్‌లో సరిపోతుంది',
    apply:'{qty}కి తగ్గించండి', keepCurrent:'{qty} ఉంచండి',
    keepQty:'ఈ పరిమాణం ఉంచండి', keepHint:'తక్కువ కొనమని సూచించవద్దు.', qtyKept:'పూర్తి పరిమాణం కావాలి',
    storage:'జాబితా తెరవలేకపోయాం. ట్యాబ్ చూడండి లేదా కొత్త జాబితా మొదలుపెట్టండి.',
    fallback:'కింది జాబితాను ఎంచుకుని కాపీ చేయండి.'
  }
};

// Keep numbers out of translation. The two totals come directly from the checked list.
const change = {
  en:['Change these packs?', 'Already on your list', 'New choice', 'Replace', 'Keep both', 'Some of these packs are ticked. Untick them before replacing.'],
  hi:['ये पैक बदलें?', 'सूची में पहले से', 'नया चुनाव', 'बदलें', 'दोनों रखें', 'कुछ पैक पर टिक लगा है। बदलने से पहले टिक हटाएँ।'],
  bn:['এই প্যাকগুলো বদলাবেন?', 'তালিকায় আছে', 'নতুন পছন্দ', 'বদলান', 'দুটোই রাখুন', 'কিছু প্যাকে টিক দেওয়া আছে। বদলানোর আগে টিক তুলে দিন।'],
  gu:['આ પૅક બદલવા છે?', 'યાદીમાં પહેલેથી છે', 'નવી પસંદગી', 'બદલો', 'બંને રાખો', 'કેટલાક પૅક પર ટિક છે. બદલતાં પહેલાં ટિક દૂર કરો.'],
  kn:['ಈ ಪ್ಯಾಕ್‌ಗಳನ್ನು ಬದಲಿಸಬೇಕೇ?', 'ಪಟ್ಟಿಯಲ್ಲಿ ಈಗಾಗಲೇ ಇವೆ', 'ಹೊಸ ಆಯ್ಕೆ', 'ಬದಲಿಸಿ', 'ಎರಡನ್ನೂ ಇಡಿ', 'ಕೆಲವು ಪ್ಯಾಕ್‌ಗಳಿಗೆ ಗುರುತು ಇದೆ. ಬದಲಿಸುವ ಮೊದಲು ಗುರುತು ತೆಗೆದುಹಾಕಿ.'],
  ml:['ഈ പാക്കുകൾ മാറ്റണോ?', 'പട്ടികയിലുള്ളത്', 'പുതിയ തിരഞ്ഞെടുപ്പ്', 'മാറ്റുക', 'രണ്ടും വയ്ക്കുക', 'ചില പാക്കുകൾ ടിക്ക് ചെയ്തിട്ടുണ്ട്. മാറ്റുന്നതിനു മുമ്പ് ടിക്ക് നീക്കുക.'],
  mr:['हे पॅक बदलावेत का?', 'यादीत आधीच आहेत', 'नवीन निवड', 'बदला', 'दोन्ही ठेवा', 'काही पॅकवर खूण आहे. बदलण्याआधी खूण काढा.'],
  od:['ଏହି ପ୍ୟାକେଟ୍‌ଗୁଡ଼ିକ ବଦଳାଇବେ?', 'ତାଲିକାରେ ଅଛି', 'ନୂଆ ପସନ୍ଦ', 'ବଦଳାନ୍ତୁ', 'ଦୁଇଟି ରଖନ୍ତୁ', 'କିଛି ପ୍ୟାକେଟ୍‌ରେ ଟିକ୍ ଅଛି। ବଦଳାଇବା ପୂର୍ବରୁ ଟିକ୍ ହଟାନ୍ତୁ।'],
  pa:['ਇਹ ਪੈਕ ਬਦਲੀਏ?', 'ਸੂਚੀ ਵਿੱਚ ਪਹਿਲਾਂ ਹੀ ਹਨ', 'ਨਵੀਂ ਚੋਣ', 'ਬਦਲੋ', 'ਦੋਵੇਂ ਰੱਖੋ', 'ਕੁਝ ਪੈਕਾਂ ਉੱਤੇ ਨਿਸ਼ਾਨ ਲੱਗਾ ਹੈ। ਬਦਲਣ ਤੋਂ ਪਹਿਲਾਂ ਨਿਸ਼ਾਨ ਹਟਾਓ।'],
  ta:['இந்தப் பொட்டலங்களை மாற்றவா?', 'பட்டியலில் உள்ளவை', 'புதிய தேர்வு', 'மாற்று', 'இரண்டையும் வை', 'சில பொட்டலங்களில் குறி உள்ளது. மாற்றுவதற்கு முன் குறியை நீக்கவும்.'],
  te:['ఈ ప్యాక్‌లు మార్చాలా?', 'ఇప్పటికే జాబితాలో ఉన్నాయి', 'కొత్త ఎంపిక', 'మార్చండి', 'రెండూ ఉంచండి', 'కొన్ని ప్యాక్‌లపై టిక్ ఉంది. మార్చే ముందు టిక్ తీసేయండి.']
};

// Only translate a preset identity created by Tolu. Never translate or
// rewrite a name the shopper typed, including a renamed sample.
export function localItem(row, code) {
  if (row.weigh?.preset) {
    const names=looseWords[code]||looseWords.en;
    const local=weightRow({...row.weigh,source:row.weigh.preset==='rice'?names.rice:packWords(code).flour,label:names.weighed});
    return {...row,name:local.name,weigh:local.weigh};
  }
  if (!row.presetKey) return row;
  const t = packWords(code), [kind,unit,size] = row.presetKey.split('/');
  const name = ['atta','flour'].includes(kind) ? t.flour : kind==='soap' ? t.soap : kind==='rice' ? (looseWords[code]||looseWords.en).rice : t.milk;
  const whole = unit!=='pcs' && Number(size)>=1000;
  const measure = whole ? (unit==='g'?'kg':'L') : unit;
  const label = Number(size)/(whole?1000:1) + ' ' + t[measure];
  return {...row, name:kind==='soap'&&size==='1' ? name : name+' '+label};
}

export function listWords(code) {
  const locale = Object.hasOwn(listLabels, code) ? code : 'en';
  const bill = billWords(locale), pack = packWords(locale);
  const { optional, left, over, share, copy, copied, compare, note, flour, milk, soap, kg, ml } = pack;
  const [revise,previous,latest,replace,both,locked]=change[locale];
  return { ...bill, ...listLabels[locale], revise,previous,latest,replace,both,locked, packs: pack.name, example: pack.try, optional, left, over, share,
    copy, copied, compare, note, flour, milk, soap, kg, ml, weighed:looseWords[locale].weighed, transferError: pack.noStorage };
}

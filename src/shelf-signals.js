// Input digits are already ASCII. This is a phrase list, not a language detector.
// It cannot infer the owner of remaining packs, resolve negation, or parse a promotion.
const any = (...patterns) => '(?:' + patterns.join('|') + ')'
// JS \b splits Indic words at the wrong places. Include combining marks in words.
const edge = '[^\\p{L}\\p{M}\\p{N}]'
const phrases = (...patterns) => new RegExp(
  '(?:^|' + edge + ')' + any(...patterns).normalize('NFC') + '(?=$|' + edge + ')', 'u'
)

const count = any(
  '[0-9]{1,6}(?:টি|টা|ଟି)?', 'one|two|three|four|five|a single|ek|do|teen',
  'एक|दो|दोन|तीन|একটি|দুটি|এক|দুই|એક|બે|ಒಂದು|ಎರಡು|ഒരു|രണ്ട്|ଗୋଟିଏ|ଦୁଇ|ਇੱਕ|ਦੋ|ஒரு|இரண்டு|ఒక|రెండు'
)
const pack = any(
  'packs?|packets?|pkts?|pouches|pouch|units?|bags?|boxes|box|bottles?|pieces?',
  'पैकेट|पैक|पॅकेट|पॅक|पाकिटे|पाकिटं|पुड्या|প্যাকেট|প্যাক|પેકેટ|પેક',
  'ಪ್ಯಾಕೆಟ್|ಪ್ಯಾಕೆಟ್ಗಳು|ಪ್ಯಾಕ್|പാക്കറ്റ്|പാക്കറ്റുകൾ|പാക്ക്|ପ୍ୟାକେଟ୍?|ପ୍ୟାକ୍?|ਪੈਕਟ|ਪੈਕੇਟ|ਪੈਕ',
  'பாக்கெட்|பாக்கெட்டுகள்|பேக்|பேக்குகள்|ప్యాకెట్|ప్యాకెట్లు|ప్యాక్|ప్యాకులు'
)
const qty = count + ' ?' + pack
const only = any(
  'only|just|sirf|bas|hi|सिर्फ़?|केवल|ही|फक्त|च|মাত্র|শুধু|માત્ર|ફક્ત|જ',
  'ಕೇವಲ|ಮಾತ್ರ|മാത്രം|മാത്രമേ|କେବଳ|ମାତ୍ର|ਸਿਰਫ਼?|ਹੀ|மட்டும்|மட்டுமே|தான்|மாத்திரம்|మాత్రమే'
)
const remaining = any(
  'left|remaining|in stock|bacha|bache|bachey|bachi|बचा|बची|बचे|शिल्लक|उरली|उरले|उरलेत',
  'বাকি|অবশিষ্ট|মজুত আছে|બાકી|બચ્યા|ಉಳಿದಿದೆ|ಉಳಿದಿವೆ|ಬಾಕಿ|ബാക്കി|ബാക്കിയുണ്ട്|ബാക്കിയുള്ളൂ',
  'ବାକି|ବଳିଛି|ਬਚੇ|ਬਚਿਆ|மீதம்|மீதி|மிச்சம்|மீதமுள்ளது|మిగిలాయి|మిగిలింది|మిగిలి'
)
const available = any(
  'available|milenge|milega|उपलब्ध|मिलेंगे|मिलेगा|मिळतील|পাওয়া যাবে|উপলব্ধ|ઉપલબ્ધ|મળશે',
  'ಲಭ್ಯ|ಲಭ್ಯವಿದೆ|ಲಭ್ಯವಿವೆ|ലഭ്യമാണ്|ലഭ്യം|ଉପଲବ୍ଧ|ਉਪਲਬਧ|ਮਿਲਣਗੇ|கிடைக்கும்|உள்ளன|இருக்கு|అందుబాటులో|ఉన్నాయి'
)
const perCustomer = any(
  'प्रति ग्राहक|प्रति व्यक्ति|প্রতি ক্রেতা|ગ્રાહક દીઠ|ಪ್ರತಿ ಗ್ರಾಹಕನಿಗೆ|ഒരാൾക്ക്|ପ୍ରତି ଗ୍ରାହକ|ਪ੍ਰਤੀ ਗਾਹਕ|ஒருவருக்கு|ఒక్కొక్కరికి'
)
const inventory = any(
  'stock(?: is| mein| me)?|स्टॉक(?: में)?|साठ्यात|স্টকে|સ્ટોકમાં|ಸ್ಟಾಕ್ನಲ್ಲಿ|സ്റ്റോക്കിൽ|ଷ୍ଟକରେ|ਸਟਾਕ ਵਿੱਚ|கையிருப்பில்|స్టాక్లో'
)
const stock = phrases(
  pack + ' (?:ஒண்ணேதான்|ஒன்றுதான்|ஒரே ஒண்ணு|(?:ஒன்று|ஒண்ணு|ரெண்டு|இரண்டு|[0-9]{1,5}) (?:மட்டும்|மட்டுமே|தான்)) (?:இருக்கு|இருக்கிறது|கிடைக்கும்|உள்ளது|மீதம்)',
  'out of stock|sold out|limited stock|stock (?:is limited|limited|limit|khatam|khatm)|purchase limit',
  'स्टॉक (?:खत्म|ख़त्म|संपला|मर्यादित)|सीमित स्टॉक|साठा संपला|স্টক শেষ|મર્યાદિત સ્ટોક|સ્ટોક (?:ખૂટી ગયો|પૂરો)',
  'ಸ್ಟಾಕ್ ಮುಗಿದಿದೆ|സ്റ്റോക്ക് തീർന്നു|ଷ୍ଟକ୍? ଶେଷ|ਸਟਾਕ ਖ਼?ਤਮ|ஸ்டாக் தீர்ந்தது|கையிருப்பு இல்லை|స్టాక్ అయిపోయింది',
  qty + ' (?:are |is |' + only + ' )?' + remaining,
  only + ' ' + qty + ' (?:are |is )?' + available, qty + ' ' + only + ' ' + available,
  inventory + ' (?:' + only + ' )?' + any(qty, count + '(?=$|[.,;!?।)\\n])'),
  count + ' (?:left )?in stock|(?:shop|store|seller) has (?:only )?' + count + ' left',
  qty + ' ' + any('per customer', perCustomer),
  '(?:max|maximum|limit|only) ' + qty + ' per (?:person|household)',
  any('limit of', perCustomer) + ' (?:अधिकतम )?' + qty
)

// A unit price alone does not imply the shop will weigh out a custom quantity.
const loose = phrases(
  '(?:sold|sell|sells|selling|buy|available|bought) (?:it )?(?:loose|by weight)|weighed out|by weight only',
  'loose (?:rice|sugar|flour|wheat|dal|atta|tea|oil|milk|salt|grains?|at|for|by (?:the kilo|weight))|loose(?= [₹0-9])',
  '(?:rice|sugar|flour|dal|atta|tea|oil|milk|salt) (?:is )?loose|kg loose',
  '(?:khula|khuli|khule) (?:chawal|atta|cheeni|chini|dal|milta|milti|bhi)|(?:wazan|vajan|weight) ke hisaab se|(?:tol|taul) (?:kar|ke)',
  '(?:खुला|खुली|खुले) (?:चावल|आटा|दाल|चीनी|तेल|मिलता|मिलती|भी मिलता|में मिलता)|वज़?न के हिसाब से|(?:तौल|तोल) (?:कर|के)|तौलकर',
  'सुटा तांदूळ|सुटी साखर|वजनानुसार विकतात|वजनाप्रमाणे विक्री|वजन करून देतात|तोलून विकतात',
  'খোলা (?:চাল|চিনি|আটা|ডাল|বিক্রি)|ওজন করে (?:বিক্রি|দেয়)|ওজন অনুযায়ী বিক্রি',
  '(?:છૂટક|ખુલ્લા) ચોખા|છૂટક ખાંડ|વજન પ્રમાણે વેચે|તોલીને (?:વેચે|વેચાય|આપે)',
  '(?:ಬಿಡಿ|ಲೂಸ್) ಅಕ್ಕಿ|ತೂಕಕ್ಕೆ ಮಾರುತ್ತಾರೆ|ತೂಕ ಮಾಡಿ ಕೊಡುತ್ತಾರೆ|ತೂಗಿ ಮಾರುತ್ತಾರೆ',
  'ലൂസ് അരി|തൂക്കി (?:വിൽക്കുന്നു|വിൽക്കും|തരുന്നു)|തൂക്കത്തിന് വിൽക്കുന്നു',
  'ଖୋଲା (?:ଚାଉଳ|ଚିନି|ଡାଲି|ବିକ୍ରି)|ଓଜନ କରି (?:ବିକ୍ରି|ଦିଅନ୍ତି)|ଓଜନ ଅନୁସାରେ ବିକ୍ରି',
  'ਖੁੱਲ੍ਹੇ ਚੌਲ|ਖੁੱਲ੍ਹੀ ਖੰਡ|ਤੋਲ ਕੇ (?:ਵੇਚਦੇ|ਮਿਲਦਾ|ਦਿੰਦੇ)|ਭਾਰ ਦੇ ਹਿਸਾਬ ਨਾਲ ਵੇਚਦੇ',
  'லூஸ் அரிசி|எடைக்கு விற்கிறார்கள்|எடை போட்டு (?:தருகிறார்கள்|விற்கிறார்கள்)|எடைப்படி விற்பனை',
  'లూజ్ బియ్యం|తూకం వేసి (?:అమ్ముతారు|ఇస్తారు)|తూకం ప్రకారం అమ్ముతారు|తూకానికి అమ్ముతారు'
)

// Require a benefit near a trigger in the same clause. Keep searches bounded.
const trigger = any(
  '(?:if|when) (?:you |i |we )?buy|when buying|buy ' + count + '|minimum (?:spend|purchase)|(?:orders?|purchases?) (?:over|above|of)|(?:with|using) (?:a |the )?(?:coupon|code|loyalty card)',
  'lene par|kharidne par|kharidoge to|coupon lagane par|लेने पर|खरीदने पर|खरीदें तो|लो तो|लोगे तो|कूपन (?:लगाने )?पर|घेतल्यास|घेतल्यावर|कूपन वापरल्यास',
  'কিনলে|কুপন দিলে|લો તો|ખરીદવા પર|ખરીદો તો|ખરીદતાં|ಖರೀದಿಸಿದರೆ|ತೆಗೆದುಕೊಂಡರೆ|ಕೂಪನ್ ಬಳಸಿದರೆ',
  'വാങ്ങിയാൽ|കൂപ്പൺ ഉപയോഗിച്ചാൽ|କିଣିଲେ|କୁପନ ଦେଲେ|ਲੈਣ ਤੇ|ਖਰੀਦਣ ਤੇ|ਖ਼ਰੀਦਣ ਤੇ|வாங்கினால்|வாங்கினா|కొంటే|కొనుగోలు చేస్తే'
)
const benefit = any(
  'discount|off|(?:for|get|another|one|[0-9]{1,3}) free|cashback|chhoot|muft|छूट|डिस्काउंट|मुफ्त|मुफ़्त|फ्री|सूट|सवलत|मोफत|ছাড়|ফ্রি|છૂટ|મફત',
  'ರಿಯಾಯಿತಿ|ಉಚಿತ|കിഴിവ്|സൗജന്യം|ଛାଡ଼?|ମାଗଣା|ਛੋਟ|ਮੁਫ਼ਤ|தள்ளுபடி|இலவசம்|తగ్గింపు|ఉచితం'
)
const near = '(?=' + edge + ')[^.!?।;\\n]{0,56}(?![.!?।;\\n])' + edge
const condition = phrases(
  '(?:members?|membership|loyalty|cardholders?|coupon) (?:only|price|discount|offer|rate)|only for (?:club )?members|only with (?:a )?(?:coupon|membership|loyalty card)|coupon required',
  'bogo|buy ' + count + ' (?:' + pack + ' )?get ' + count,
  '(?:sirf|bas|सिर्फ़?|केवल) (?:members?|सदस्यों) (?:ke liye|के लिए)|member hone par|सदस्यों के लिए (?:ही|छूट)|फक्त सदस्यांसाठी|सदस्यांसाठी सवलत',
  'শুধু সদস্যদের জন্য|সদস্যদের জন্য ছাড়|(?:ફક્ત|માત્ર) સભ્યો માટે|સભ્યો માટે છૂટ|ಸದಸ್ಯರಿಗೆ (?:ಮಾತ್ರ|ರಿಯಾಯಿತಿ)',
  'അംഗങ്ങൾക്ക് (?:മാത്രം|കിഴിവ്)|କେବଳ ସଦସ୍ୟ(?:ଙ୍କ|ମାନଙ୍କ) ପାଇଁ|ସଦସ୍ୟଙ୍କ ପାଇଁ ଛାଡ଼?|ਸਿਰਫ਼? ਮੈਂਬਰਾਂ ਲਈ|ਮੈਂਬਰਾਂ ਲਈ ਛੋਟ',
  'உறுப்பினர்களுக்கு (?:மட்டும்|மட்டுமே|தள்ளுபடி)|సభ్యులకు (?:మాత్రమే|తగ్గింపు)',
  trigger + near + benefit, benefit + near + trigger
)

export function shelfSignal(text) {
  const s = text.normalize('NFC').toLowerCase().replace(/[\u200b-\u200d\ufeff]/gu, '')
    .replace(/[^\S\n]+|[-‐‑:'’]+/gu, ' ').replace(/ +/g, ' ').trim()
  if (stock.test(s)) return 'stock'
  if (loose.test(s)) return 'loose'
  return condition.test(s) ? 'condition' : null
}

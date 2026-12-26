import test from 'node:test'
import assert from 'node:assert/strict'
import { shelfSignal } from '../src/shelf-signals.js'

// Each row has one stock restriction, one loose sale, two conditional offers,
// a limited budget and an ordinary quantity request. The shopper's digits are ASCII.
const rows = [
  ['English',
    'The shop has only 2 packets left.', 'Sugar is sold by weight.',
    '₹45 is the members-only price.', 'Get ₹5 off when you buy two packets.',
    'I have only ₹50 left.', 'I only need two packets of sugar.'],
  ['Hindi',
    'दुकान पर सिर्फ़ 2 पैकेट बचे हैं।', 'यहाँ खुला चावल मिलता है।',
    'यह दाम केवल सदस्यों के लिए है।', '2 पैकेट खरीदने पर 10% छूट मिलेगी।',
    'मेरे पास सिर्फ 50 रुपये बचे हैं।', 'मुझे सिर्फ 2 पैकेट चाहिए।'],
  ['Hindi in Latin script',
    'Sirf 2 packet hi bache hain.', 'Yahan khula atta milta hai.',
    'Ye rate sirf members ke liye hai.', '3 pack lene par 5 rupaye off hai.',
    'Bas 45 rupaye bache hain.', 'Mujhe bas 2 pack chahiye.'],
  ['Marathi',
    'फक्त 2 पाकिटे शिल्लक आहेत.', 'इथे सुटा तांदूळ मिळतो.',
    'हा दर फक्त सदस्यांसाठी आहे.', '2 पाकिटे घेतल्यास 10% सूट मिळेल.',
    'माझ्याकडे फक्त 50 रुपये शिल्लक आहेत.', 'मला फक्त दोन पाकिटे हवी आहेत.'],
  ['Bengali',
    'দোকানে মাত্র 2টি প্যাকেট বাকি আছে।', 'এখানে ওজন করে বিক্রি হয়।',
    'এই দাম শুধু সদস্যদের জন্য।', '2টি প্যাকেট কিনলে 10% ছাড় পাবেন।',
    'আমার কাছে মাত্র 50 টাকা বাকি আছে।', 'আমার শুধু 2টি প্যাকেট দরকার।'],
  ['Gujarati',
    'દુકાનમાં માત્ર 2 પેકેટ બાકી છે.', 'અહીં છૂટક ચોખા મળે છે.',
    'આ ભાવ ફક્ત સભ્યો માટે છે.', '2 પેકેટ લો તો 10% છૂટ મળે છે.',
    'મારી પાસે માત્ર 50 રૂપિયા બાકી છે.', 'મારે ફક્ત 2 પેકેટ જોઈએ છે.'],
  ['Kannada',
    'ಅಂಗಡಿಯಲ್ಲಿ ಕೇವಲ 2 ಪ್ಯಾಕೆಟ್‌ಗಳು ಉಳಿದಿವೆ.', 'ಅಕ್ಕಿಯನ್ನು ತೂಕ ಮಾಡಿ ಕೊಡುತ್ತಾರೆ.',
    'ಈ ಬೆಲೆ ಸದಸ್ಯರಿಗೆ ಮಾತ್ರ.', '2 ಪ್ಯಾಕೆಟ್ ಖರೀದಿಸಿದರೆ 10% ರಿಯಾಯಿತಿ ಸಿಗುತ್ತದೆ.',
    'ನನ್ನ ಬಳಿ 50 ರೂಪಾಯಿ ಮಾತ್ರ ಉಳಿದಿದೆ.', 'ನನಗೆ 2 ಪ್ಯಾಕೆಟ್ ಮಾತ್ರ ಬೇಕು.'],
  ['Malayalam',
    'കടയിൽ 2 പാക്കറ്റുകൾ മാത്രമേ ബാക്കിയുള്ളൂ.', 'ഇവിടെ അരി തൂക്കി വിൽക്കുന്നു.',
    'ഈ വില അംഗങ്ങൾക്ക് മാത്രം.', '2 പാക്കറ്റ് വാങ്ങിയാൽ 10% കിഴിവ് കിട്ടും.',
    'എന്റെ കയ്യിൽ 50 രൂപ മാത്രം ബാക്കി.', 'എനിക്ക് 2 പാക്കറ്റ് മാത്രം മതി.'],
  ['Odia',
    'ଦୋକାନରେ କେବଳ 2ଟି ପ୍ୟାକେଟ୍ ବାକି ଅଛି।', 'ଏଠାରେ ଖୋଲା ଚାଉଳ ମିଳେ।',
    'ଏହି ଦାମ କେବଳ ସଦସ୍ୟଙ୍କ ପାଇଁ।', '2ଟି ପ୍ୟାକେଟ୍ କିଣିଲେ 10% ଛାଡ଼ ମିଳେ।',
    'ମୋ ପାଖରେ ମାତ୍ର 50 ଟଙ୍କା ବାକି ଅଛି।', 'ମୋର କେବଳ 2ଟି ପ୍ୟାକେଟ୍ ଦରକାର।'],
  ['Punjabi',
    'ਦੁਕਾਨ ਵਿੱਚ ਸਿਰਫ਼ 2 ਪੈਕਟ ਬਚੇ ਹਨ।', 'ਉਹ ਚੌਲ ਤੋਲ ਕੇ ਵੇਚਦੇ ਹਨ।',
    'ਇਹ ਭਾਅ ਸਿਰਫ਼ ਮੈਂਬਰਾਂ ਲਈ ਹੈ।', '2 ਪੈਕਟ ਲੈਣ ’ਤੇ 10% ਛੋਟ ਮਿਲਦੀ ਹੈ।',
    'ਮੇਰੇ ਕੋਲ ਸਿਰਫ਼ 50 ਰੁਪਏ ਬਚੇ ਹਨ।', 'ਮੈਨੂੰ ਸਿਰਫ਼ 2 ਪੈਕਟ ਚਾਹੀਦੇ ਹਨ।'],
  ['Tamil',
    'கடையில் 2 பாக்கெட்டுகள் மட்டுமே மீதம் உள்ளன.', 'இங்கு அரிசியை எடைக்கு விற்கிறார்கள்.',
    'இந்த விலை உறுப்பினர்களுக்கு மட்டும்.', '2 பாக்கெட் வாங்கினால் 10% தள்ளுபடி கிடைக்கும்.',
    'என்னிடம் 50 ரூபாய் மட்டுமே மீதம் உள்ளது.', 'எனக்கு 2 பாக்கெட் மட்டும் வேண்டும்.'],
  ['Telugu',
    'దుకాణంలో 2 ప్యాకెట్లు మాత్రమే మిగిలాయి.', 'ఇక్కడ బియ్యం తూకం వేసి అమ్ముతారు.',
    'ఈ ధర సభ్యులకు మాత్రమే.', '2 ప్యాకెట్లు కొంటే 10% తగ్గింపు వస్తుంది.',
    'నా దగ్గర 50 రూపాయలు మాత్రమే మిగిలాయి.', 'నాకు 2 ప్యాకెట్లు మాత్రమే కావాలి.']
]
for (const [name, stock, loose, membership, offer, budget, need] of rows) {
  test(name, () => {
    for (const [text, expected] of [[stock, 'stock'], [loose, 'loose'], [membership, 'condition'],
      [offer, 'condition'], [budget, null], [need, null]]) {
      assert.equal(shelfSignal(text), expected, text)
    }
  })
}

test('Stock cues, code-switching and punctuation', () => {
  for (const text of ['STOCK: 3', 'Out-of-stock.', 'स्टॉक में सिर्फ 1 पैक है।',
    'Per store limit of 2 bags', '2 packs per customer', 'एक पैकेट बचा है',
    'sirf 2 पैकेट available hain', 'केवल 2 packets मिलेंगे', 'स्टॉक ख़त्म है',
    'The shop has only two left.', '3 left in stock', 'Stock is limited.', 'Stock is 3 packs',
    'Max 2 packets per person']) {
    assert.equal(shelfSignal(text), 'stock', text)
  }
})
test('Mixed scripts, prices, promotions and precedence', () => {
  for (const text of ['Rice is loose ₹45/kg', 'Loose 45/kg', '₹45/kg loose', 'Can buy it loose', 'आटा वजन के हिसाब से है']) {
    assert.equal(shelfSignal(text), 'loose', text)
  }
  for (const text of ['Buy 1 get 1', 'Discount with a coupon', '₹5 off on orders above ₹100',
    '2 pack लेने पर 10% discount', 'सिर्फ members ke liye', 'MEMBERS‑ONLY',
    'Buy 2 packets get 1', 'कूपन पर 10% डिस्काउंट', 'Buy 2, 1 free']) {
    assert.equal(shelfSignal(text), 'condition', text)
  }
  assert.equal(shelfSignal('Members only. Loose rice. 2 packs left.'), 'stock')
  assert.equal(shelfSignal('Loose rice. Members only.'), 'loose')
})
test('Bundles, per-weight comparisons, ordinary requests and misleading substrings', () => {
  for (const text of [
    '2 x 100g for 45', '2 × 100 g for ₹45', 'Buy 2 × 100g for ₹45', '2 पैकेट 100g के ₹45 में',
    'A 1 kg ₹45, B 500g ₹27. Which costs less per kg?', 'Compare packs by weight.',
    'Loose change of ₹2', 'मेरे पास खुले पैसे हैं', 'खुला पैसा चाहिए', 'max 2 packs needed',
    'I want only 2 packets for ₹50.', 'If I buy 2 packs will my ₹100 be enough?',
    '10% off on all packs', '2 packs at ₹40 after discount', 'A free sample. I buy 2 packs.',
    'A 200g for 40, B 300g for 45. मेरा बजट 100 है', 'Unloose rice', 'stockholm 2 packs',
    'Are 2 packs leftover?', 'अखुला चावल', 'nonmembers only', '', '   ',
    'Buy 2 sugar-free packets', 'Buy 2 gluten free snacks', 'In stock: 500 g packs at ₹45',
    'I have 50 left', 'मुझे स्टॉक में 500 ग्राम वाला चाहिए', 'I buy 2.Discount applies to all packs',
    'I need two packs per person for dinner.'
  ]) assert.equal(shelfSignal(text), null, text)
})
test('Long near misses are safe to evaluate', () => {
  assert.equal(shelfSignal('buy 2 '.repeat(8000) + 'x 100g for 45'), null)
  assert.equal(shelfSignal('1'.repeat(80_000) + ' packets left'), null)
})

test('Spoken Tamil quantity limits still need stock fields', () => {
  for(const s of ['கடையில் பாக்கெட் ஒண்ணேதான் இருக்கு','பேக் 2 மட்டுமே கிடைக்கும்','பாக்கெட்டுகள் இரண்டு தான் உள்ளது']){
    assert.equal(shelfSignal(s),'stock',s)
  }
  assert.equal(shelfSignal('பாக்கெட் இரண்டு வேண்டும்'),null)
})

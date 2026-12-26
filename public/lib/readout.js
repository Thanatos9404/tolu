// Fixed, short readouts for the online voice and the offline screen reader.
// The formatter accepts numbers and enumerated units only. It cannot echo a
// product name, pasted text, a receipt image, a phone number or a custom prompt.
const words = {
  en: {
    loose: '$1 loose',
    split: 'Check the two prices. You planned $1 each. The bill shows $2 and $3',
    units: ['gram|grams', 'millilitre|millilitres', 'piece|pieces', 'kilo|kilos', 'litre|litres', 'rupee|rupees'],
    one: '1 pack of $1', many: '$2 packs of $1', quantity: '$1 in all',
    short: '$1 short', extra: '$1 extra', cost: 'Total $1', left: '$1 left',
    over: '$1 over budget', gap: 'The full quantity costs $1, $2 over budget', paise: 'paisa|paise',
    printed: 'Bill $1', calculated: 'Calculated total $1', planned: 'Planned $1',
    equal: 'The bill adds up', higher: 'The bill is $1 above the calculation', lower: 'The bill is $1 below the calculation',
    more: '$1 more than planned', less: '$1 less than planned', same: 'The total matches your plan',
    line: 'Row $1. You planned $2, the bill lists $3',
    offline: 'Connect to hear this aloud. You can still read the result here.'
  },
  hi: {
    loose: 'खुला सामान $1',
    split: 'दोनों दाम जाँचें। आपने हर एक के लिए $1 सोचे थे। बिल में $2 और $3 लिखे हैं',
    units: ['ग्राम', 'मिलीलीटर', 'नग', 'किलो', 'लीटर', 'रुपया|रुपये'],
    one: '$1 का 1 पैकेट', many: '$1 के $2 पैकेट', quantity: 'कुल मात्रा $1',
    short: '$1 कम है', extra: '$1 ज़्यादा है', cost: 'कुल दाम $1', left: '$1 बचे',
    over: 'बजट से $1 ज़्यादा', gap: 'पूरी मात्रा के लिए $1 चाहिए, बजट से $2 ज़्यादा', paise: 'पैसा|पैसे',
    printed: 'बिल $1', calculated: 'हिसाब से $1', planned: 'तय खर्च $1',
    equal: 'बिल का जोड़ सही है', higher: 'बिल हिसाब से $1 ज़्यादा है', lower: 'बिल हिसाब से $1 कम है',
    more: 'तय खर्च से $1 ज़्यादा', less: 'तय खर्च से $1 कम', same: 'कुल रकम तय खर्च के बराबर है',
    line: 'पंक्ति $1 में $2 की जगह $3 दर्ज हैं',
    offline: 'सुनने के लिए इंटरनेट से जुड़ें। नतीजा यहाँ पढ़ सकते हैं।'
  },
  bn: {
    loose: 'খোলা $1',
    split: 'দুটো দাম দেখুন। প্রতিটির জন্য ধরেছিলেন $1। বিলে আছে $2 আর $3',
    units: ['গ্রাম', 'মিলিলিটার', 'টি', 'কিলো', 'লিটার', 'টাকা'],
    one: '$1 এর 1টি প্যাকেট', many: '$1 করে $2টি প্যাকেট', quantity: 'মোট পরিমাণ $1',
    short: '$1 কম', extra: '$1 বেশি', cost: 'মোট দাম $1', left: 'বাকি $1',
    over: 'বাজেটের চেয়ে $1 বেশি', gap: 'পুরো পরিমাণের দাম $1, বাজেটের চেয়ে $2 বেশি', paise: 'পয়সা',
    printed: 'বিল $1', calculated: 'হিসাব অনুযায়ী $1', planned: 'পরিকল্পিত খরচ $1',
    equal: 'বিলের যোগফল ঠিক আছে', higher: 'বিলে হিসাবের চেয়ে $1 বেশি', lower: 'বিলে হিসাবের চেয়ে $1 কম',
    more: 'পরিকল্পনার চেয়ে $1 বেশি', less: 'পরিকল্পনার চেয়ে $1 কম', same: 'মোট দাম পরিকল্পিত খরচের সমান',
    line: '$1 নম্বর লাইনে $2 এর বদলে $3 লেখা আছে',
    offline: 'শুনতে ইন্টারনেটে সংযোগ করুন। ফলাফল এখানে পড়তে পারবেন।'
  },
  gu: {
    loose: 'છૂટું $1',
    split: 'બંને ભાવ તપાસો. તમે એકનો ભાવ $1 ગણ્યો હતો. બિલમાં $2 અને $3 છે',
    units: ['ગ્રામ', 'મિલિલિટર', 'નંગ', 'કિલો', 'લિટર', 'રૂપિયો|રૂપિયા'],
    one: '$1નું 1 પેકેટ', many: '$1નાં $2 પેકેટ', quantity: 'કુલ જથ્થો $1',
    short: '$1 ઓછું છે', extra: '$1 વધારે છે', cost: 'કુલ કિંમત $1', left: 'બાકી $1',
    over: 'બજેટ કરતાં $1 વધારે', gap: 'પૂરા જથ્થાની કિંમત $1 છે, બજેટ કરતાં $2 વધારે', paise: 'પૈસો|પૈસા',
    printed: 'બિલ $1', calculated: 'ગણતરી પ્રમાણે $1', planned: 'નક્કી કરેલો ખર્ચ $1',
    equal: 'બિલનો સરવાળો સાચો છે', higher: 'બિલ ગણતરી કરતાં $1 વધારે છે', lower: 'બિલ ગણતરી કરતાં $1 ઓછું છે',
    more: 'નક્કી કરેલા ખર્ચ કરતાં $1 વધારે', less: 'નક્કી કરેલા ખર્ચ કરતાં $1 ઓછા', same: 'કુલ રકમ નક્કી કરેલા ખર્ચ જેટલી છે',
    line: 'લાઇન $1 પર $2 ને બદલે $3 લખ્યા છે',
    offline: 'સાંભળવા માટે ઇન્ટરનેટથી જોડાઓ. પરિણામ અહીં વાંચી શકો છો.'
  },
  kn: {
    loose: 'ಬಿಡಿಯಾಗಿ $1',
    split: 'ಎರಡೂ ಬೆಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ. ಒಂದಕ್ಕೆ $1 ಎಂದುಕೊಂಡಿದ್ದಿರಿ. ಬಿಲ್‌ನಲ್ಲಿ $2 ಮತ್ತು $3 ಇವೆ',
    units: ['ಗ್ರಾಂ', 'ಮಿಲಿಲೀಟರ್', 'ತುಂಡು', 'ಕಿಲೋ', 'ಲೀಟರ್', 'ರೂಪಾಯಿ'],
    one: '$1 ಇರುವ 1 ಪ್ಯಾಕೆಟ್', many: 'ತಲಾ $1 ಇರುವ $2 ಪ್ಯಾಕೆಟ್‌ಗಳು', quantity: 'ಒಟ್ಟು ಪ್ರಮಾಣ $1',
    short: '$1 ಕಡಿಮೆ ಇದೆ', extra: '$1 ಹೆಚ್ಚಿದೆ', cost: 'ಒಟ್ಟು ಬೆಲೆ $1', left: 'ಉಳಿಕೆ $1',
    over: 'ಬಜೆಟ್‌ಗಿಂತ $1 ಹೆಚ್ಚು', gap: 'ಪೂರ್ಣ ಪ್ರಮಾಣಕ್ಕೆ $1 ಬೇಕು, ಬಜೆಟ್‌ಗಿಂತ $2 ಹೆಚ್ಚು', paise: 'ಪೈಸೆ',
    printed: 'ಬಿಲ್ $1', calculated: 'ಲೆಕ್ಕದ ಪ್ರಕಾರ $1', planned: 'ಯೋಜಿಸಿದ ವೆಚ್ಚ $1',
    equal: 'ಬಿಲ್ ಲೆಕ್ಕ ಸರಿಯಾಗಿದೆ', higher: 'ಬಿಲ್ ಲೆಕ್ಕಕ್ಕಿಂತ $1 ಹೆಚ್ಚು', lower: 'ಬಿಲ್ ಲೆಕ್ಕಕ್ಕಿಂತ $1 ಕಡಿಮೆ',
    more: 'ಯೋಜಿಸಿದ್ದಕ್ಕಿಂತ $1 ಹೆಚ್ಚು', less: 'ಯೋಜಿಸಿದ್ದಕ್ಕಿಂತ $1 ಕಡಿಮೆ', same: 'ಒಟ್ಟು ಮೊತ್ತ ಯೋಜಿಸಿದಷ್ಟೇ ಇದೆ',
    line: 'ಸಾಲು $1 ರಲ್ಲಿ $2 ರ ಬದಲು $3 ಇದೆ',
    offline: 'ಕೇಳಲು ಇಂಟರ್ನೆಟ್‌ಗೆ ಸಂಪರ್ಕಿಸಿ. ಫಲಿತಾಂಶವನ್ನು ಇಲ್ಲಿ ಓದಬಹುದು.'
  },
  ml: {
    loose: 'തൂക്കി വാങ്ങുന്നത് $1',
    split: 'രണ്ട് വിലയും പരിശോധിക്കുക. ഒന്നിന് $1 എന്നാണ് കരുതിയത്. ബില്ലിൽ $2 എന്നും $3 എന്നും ഉണ്ട്',
    units: ['ഗ്രാം', 'മില്ലിലിറ്റർ', 'എണ്ണം', 'കിലോ', 'ലിറ്റർ', 'രൂപ'],
    one: '$1 ഉള്ള 1 പാക്കറ്റ്', many: '$1 വീതമുള്ള $2 പാക്കറ്റ്', quantity: 'ആകെ അളവ് $1',
    short: '$1 കുറവാണ്', extra: '$1 അധികമാണ്', cost: 'ആകെ വില $1', left: 'ബാക്കി $1',
    over: 'ബജറ്റിനേക്കാൾ $1 കൂടുതൽ', gap: 'മുഴുവൻ അളവിന് $1 വേണം, ബജറ്റിനേക്കാൾ $2 കൂടുതൽ', paise: 'പൈസ',
    printed: 'ബിൽ $1', calculated: 'കണക്കുപ്രകാരം $1', planned: 'കരുതിയ തുക $1',
    equal: 'ബില്ലിലെ കണക്ക് ശരിയാണ്', higher: 'ബിൽ കണക്കിനേക്കാൾ $1 കൂടുതൽ', lower: 'ബിൽ കണക്കിനേക്കാൾ $1 കുറവ്',
    more: 'കരുതിയതിലും $1 കൂടുതൽ', less: 'കരുതിയതിലും $1 കുറവ്', same: 'ആകെ തുക കരുതിയ അത്രതന്നെ',
    line: '$1 ആം വരിയിൽ $2 നു പകരം $3 ആണ്',
    offline: 'കേൾക്കാൻ ഇന്റർനെറ്റിൽ ബന്ധിപ്പിക്കുക. ഫലം ഇവിടെ വായിക്കാം.'
  },
  mr: {
    loose: 'सुटं $1',
    split: 'दोन्ही दर तपासा. तुम्ही प्रत्येकी $1 धरले होते. बिलात $2 आणि $3 आहेत',
    units: ['ग्रॅम', 'मिलिलिटर', 'नग', 'किलो', 'लिटर', 'रुपया|रुपये'],
    one: '$1 चे 1 पाकीट', many: 'प्रत्येकी $1 ची $2 पाकिटे', quantity: 'एकूण प्रमाण $1',
    short: '$1 कमी आहे', extra: '$1 जास्त आहे', cost: 'एकूण किंमत $1', left: '$1 शिल्लक',
    over: 'बजेटपेक्षा $1 जास्त', gap: 'पूर्ण प्रमाणासाठी $1 लागतील, बजेटपेक्षा $2 जास्त', paise: 'पैसा|पैसे',
    printed: 'बिल $1', calculated: 'हिशेबानुसार $1', planned: 'ठरवलेला खर्च $1',
    equal: 'बिलाची बेरीज बरोबर आहे', higher: 'बिल हिशेबापेक्षा $1 जास्त आहे', lower: 'बिल हिशेबापेक्षा $1 कमी आहे',
    more: 'ठरवलेल्या खर्चापेक्षा $1 जास्त', less: 'ठरवलेल्या खर्चापेक्षा $1 कमी', same: 'एकूण रक्कम ठरवलेल्या खर्चाइतकी आहे',
    line: 'ओळ $1 मध्ये $2 ऐवजी $3 लिहिले आहे',
    offline: 'ऐकण्यासाठी इंटरनेटशी जोडा. निकाल इथे वाचू शकता.'
  },
  od: {
    loose: 'ଖୋଲାରେ $1',
    split: 'ଦୁଇଟି ଦର ଦେଖନ୍ତୁ। ଗୋଟାକୁ $1 ଧରିଥିଲେ। ବିଲରେ $2 ଓ $3 ଅଛି',
    units: ['ଗ୍ରାମ', 'ମିଲିଲିଟର', 'ଟି', 'କିଲୋ', 'ଲିଟର', 'ଟଙ୍କା'],
    one: '$1 ର 1 ପ୍ୟାକେଟ୍', many: '$1 ଲେଖାଏଁ $2 ପ୍ୟାକେଟ୍', quantity: 'ମୋଟ ପରିମାଣ $1',
    short: '$1 କମ୍', extra: '$1 ଅଧିକ', cost: 'ମୋଟ ଦାମ୍ $1', left: 'ବାକି $1',
    over: 'ବଜେଟ୍‌ଠାରୁ $1 ଅଧିକ', gap: 'ପୂରା ପରିମାଣ ପାଇଁ $1 ଦରକାର, ବଜେଟ୍‌ଠାରୁ $2 ଅଧିକ', paise: 'ପଇସା',
    printed: 'ବିଲ୍ $1', calculated: 'ହିସାବ ଅନୁସାରେ $1', planned: 'ସ୍ଥିର ଖର୍ଚ୍ଚ $1',
    equal: 'ବିଲ୍‌ର ଯୋଗଫଳ ଠିକ୍ ଅଛି', higher: 'ବିଲ୍ ହିସାବଠାରୁ $1 ଅଧିକ', lower: 'ବିଲ୍ ହିସାବଠାରୁ $1 କମ୍',
    more: 'ଭାବିଥିବା ଖର୍ଚ୍ଚଠାରୁ $1 ଅଧିକ', less: 'ଭାବିଥିବା ଖର୍ଚ୍ଚଠାରୁ $1 କମ୍', same: 'ମୋଟ ଦାମ୍ ଯୋଜନା ସହ ମିଶୁଛି',
    line: '$1 ନମ୍ବର ଧାଡ଼ିରେ $2 ବଦଳରେ $3 ଲେଖା ଅଛି',
    offline: 'ଶୁଣିବା ପାଇଁ ଇଣ୍ଟରନେଟ୍ ସହ ଯୋଡ଼ନ୍ତୁ। ଫଳାଫଳ ଏଠାରେ ପଢ଼ି ପାରିବେ।'
  },
  pa: {
    loose: 'ਖੁੱਲ੍ਹਾ $1',
    split: 'ਦੋਵੇਂ ਭਾਅ ਵੇਖੋ। ਤੁਸੀਂ ਹਰ ਇੱਕ ਲਈ $1 ਸੋਚੇ ਸਨ। ਬਿੱਲ ਵਿੱਚ $2 ਤੇ $3 ਹਨ',
    units: ['ਗ੍ਰਾਮ', 'ਮਿਲੀਲੀਟਰ', 'ਨਗ', 'ਕਿਲੋ', 'ਲਿਟਰ', 'ਰੁਪਿਆ|ਰੁਪਏ'],
    one: '$1 ਦਾ 1 ਪੈਕੇਟ', many: '$1 ਦੇ $2 ਪੈਕੇਟ', quantity: 'ਕੁੱਲ ਮਾਤਰਾ $1',
    short: '$1 ਘੱਟ ਹੈ', extra: '$1 ਵੱਧ ਹੈ', cost: 'ਕੁੱਲ ਕੀਮਤ $1', left: '$1 ਬਾਕੀ',
    over: 'ਬਜਟ ਤੋਂ $1 ਵੱਧ', gap: 'ਪੂਰੀ ਮਾਤਰਾ ਦੀ ਕੀਮਤ $1 ਹੈ, ਬਜਟ ਤੋਂ $2 ਵੱਧ', paise: 'ਪੈਸਾ|ਪੈਸੇ',
    printed: 'ਬਿੱਲ $1', calculated: 'ਹਿਸਾਬ ਮੁਤਾਬਕ $1', planned: 'ਤੈਅ ਖ਼ਰਚਾ $1',
    equal: 'ਬਿੱਲ ਦਾ ਜੋੜ ਠੀਕ ਹੈ', higher: 'ਬਿੱਲ ਹਿਸਾਬ ਤੋਂ $1 ਵੱਧ ਹੈ', lower: 'ਬਿੱਲ ਹਿਸਾਬ ਤੋਂ $1 ਘੱਟ ਹੈ',
    more: 'ਤੈਅ ਖ਼ਰਚੇ ਤੋਂ $1 ਵੱਧ', less: 'ਤੈਅ ਖ਼ਰਚੇ ਤੋਂ $1 ਘੱਟ', same: 'ਕੁੱਲ ਰਕਮ ਤੈਅ ਖ਼ਰਚੇ ਦੇ ਬਰਾਬਰ ਹੈ',
    line: 'ਲਾਈਨ $1 ਉੱਤੇ $2 ਦੀ ਥਾਂ $3 ਲਿਖਿਆ ਹੈ',
    offline: 'ਸੁਣਨ ਲਈ ਇੰਟਰਨੈੱਟ ਨਾਲ ਜੁੜੋ। ਤੁਸੀਂ ਨਤੀਜਾ ਇੱਥੇ ਪੜ੍ਹ ਸਕਦੇ ਹੋ।'
  },
  ta: {
    loose: 'எடை போட்டு $1',
    split: 'இரண்டு விலைகளையும் பாருங்கள். ஒன்று $1 எனக் கணக்கிட்டீர்கள். பில்லில் $2 என்றும் $3 என்றும் உள்ளது',
    units: ['கிராம்', 'மில்லிலிட்டர்', 'எண்ணிக்கை', 'கிலோ', 'லிட்டர்', 'ரூபாய்'],
    one: '$1 கொண்ட 1 பாக்கெட்', many: 'தலா $1 கொண்ட $2 பாக்கெட்டுகள்', quantity: 'மொத்த அளவு $1',
    short: '$1 குறைவாக உள்ளது', extra: '$1 கூடுதலாக உள்ளது', cost: 'மொத்த விலை $1', left: 'மீதம் $1',
    over: 'பட்ஜெட்டை விட $1 அதிகம்', gap: 'முழு அளவின் விலை $1, பட்ஜெட்டை விட $2 அதிகம்', paise: 'பைசா',
    printed: 'பில் $1', calculated: 'கணக்கின்படி $1', planned: 'திட்டமிட்ட செலவு $1',
    equal: 'பில் கூட்டுத்தொகை சரியாக உள்ளது', higher: 'பில் கணக்கை விட $1 அதிகம்', lower: 'பில் கணக்கை விட $1 குறைவு',
    more: 'திட்டமிட்டதை விட $1 அதிகம்', less: 'திட்டமிட்டதை விட $1 குறைவு', same: 'மொத்தத் தொகை திட்டமிட்ட செலவுக்கு சமம்',
    line: 'வரி $1 இல் $2 க்கு பதில் $3 உள்ளது',
    offline: 'கேட்க இணையத்தில் இணையுங்கள். முடிவை இங்கே படிக்கலாம்.'
  },
  te: {
    loose: 'విడిగా తూచింది $1',
    split: 'రెండు ధరలూ చూడండి. ఒక్కొక్కటి $1 అనుకున్నారు. బిల్లులో $2, $3 ఉన్నాయి',
    units: ['గ్రాము|గ్రాములు', 'మిల్లీలీటర్|మిల్లీలీటర్లు', 'ముక్క|ముక్కలు', 'కిలో|కిలోలు', 'లీటర్|లీటర్లు', 'రూపాయి|రూపాయలు'],
    one: '$1 ఉన్న 1 ప్యాకెట్', many: 'ఒక్కొక్కటి $1 చొప్పున $2 ప్యాకెట్లు', quantity: 'మొత్తం పరిమాణం $1',
    short: '$1 తక్కువ', extra: '$1 ఎక్కువ', cost: 'మొత్తం ధర $1', left: 'మిగిలింది $1',
    over: 'బడ్జెట్ కంటే $1 ఎక్కువ', gap: 'పూర్తి పరిమాణానికి $1 కావాలి, బడ్జెట్ కంటే $2 ఎక్కువ', paise: 'పైసా|పైసలు',
    printed: 'బిల్లు $1', calculated: 'లెక్క ప్రకారం $1', planned: 'అనుకున్న ఖర్చు $1',
    equal: 'బిల్లు లెక్క సరైనదే', higher: 'బిల్లు లెక్క కంటే $1 ఎక్కువ', lower: 'బిల్లు లెక్క కంటే $1 తక్కువ',
    more: 'అనుకున్న దానికంటే $1 ఎక్కువ', less: 'అనుకున్న దానికంటే $1 తక్కువ', same: 'మొత్తం అనుకున్న ఖర్చుతో సమానం',
    line: '$1వ వరుసలో $2 బదులు $3 ఉంది',
    offline: 'వినడానికి ఇంటర్నెట్‌కు కనెక్ట్ చేయండి. ఫలితం ఇక్కడ చదవొచ్చు.'
  }
};

// The provider accepts at most 340 characters in this app. Use the same
// UTF-16 count as the Worker and never truncate a number or a sentence.
const maximum = 340;
function requireValue(test) {
  if (!test) throw new RangeError('invalid');
}
function number(value, low = 0, high = 999_999_999) {
  requireValue(Number.isSafeInteger(value) && value >= low && value <= high);
  return value;
}
function locale(lang) {
  requireValue(typeof lang === 'string' && Object.hasOwn(words, lang));
  const w = words[lang];
  const label = (n, forms) => {
    const [one, many] = forms.split('|');
    return n === 1 ? one : many || one;
  };
  const unit = (n, i) => n + ' ' + label(n, w.units[i]);
  const money = n => {
    const value = number(n) / 100;
    if (n > 0 && n < 100) return n + ' ' + label(n, w.paise);
    if (n % 100 === 0) return unit(value, 5);
    return value.toFixed(2) + ' ' + label(value, w.units[5]);
  };
  const end = ['hi','bn','od','pa'].includes(lang) ? '।' : '.';
  const say = (key, ...args) => w[key].replace(/\$([1-3])/g, (_, i) => args[i-1]) + end;
  return {say, money, unit, end, baseUnit: i => label(2, w.units[i]), offline: w.offline};
}

export const offlineNotice = lang => locale(lang).offline;

function bill(d, {say, money}) {
  const calculated = number(d.calculated);
  const total = d.total == null ? null : number(d.total);
  const expected = d.expected == null ? null : number(d.expected);
  const parts = [];
  if (total != null) parts.push(say('printed', money(total)));
  if (total === calculated) {
    parts.push(say('equal'));
  } else {
    parts.push(say('calculated', money(calculated)));
    if (total != null) {
      parts.push(say(total > calculated ? 'higher' : 'lower', money(Math.abs(total - calculated))));
    }
  }
  if (expected != null) {
    const delta = (total ?? calculated) - expected;
    parts.push(say('planned', money(expected)));
    parts.push(delta ? say(delta > 0 ? 'more' : 'less', money(Math.abs(delta))) : say('same'));
  }
  if (d.splitPrices != null) {
    requireValue(total === calculated && expected != null && d.quantityChange == null);
    const { planned, low, high } = d.splitPrices;
    number(planned);number(low);number(high);
    requireValue(low < high && low + high === 2 * planned && low + high <= expected);
    parts.push(say('split', money(planned), money(low), money(high)));
  }
  if (d.quantityChange != null) {
    requireValue(total === calculated && expected != null);
    const {line, planned, billed} = d.quantityChange;
    number(line, 1, 100);
    number(planned, 1, 100000);
    number(billed, 1, 100000);
    requireValue(planned !== billed);
    parts.push(say('line', line, planned, billed));
  }
  return parts.join(' ');
}

function packs(d, {say, money, unit, baseUnit, end}) {
  const u = ['g', 'ml', 'pcs'].indexOf(d.unit);
  // Loose is one weighed amount in grams, never a pack count or a weighing step.
  const loose = Object.hasOwn(d, 'loose') ? number(d.loose, 1, 100000) : 0;
  if (loose) requireValue(u === 0 && d.need !== undefined);
  requireValue(u !== -1 && Array.isArray(d.rows));
  const lines = d.rows.length + (loose ? 1 : 0);
  requireValue(lines >= 1 && lines <= 6);
  const measure = n => u !== 2 && n >= 1000 && n % 1000 === 0 ? unit(n / 1000, u + 3) : unit(n, u);
  const total = number(d.total);
  const budget = d.budget == null ? null : number(d.budget);
  // Clients from an older service worker did not send a target.
  const need = d.need === undefined ? null : number(d.need, 1, 100000);
  let quantity = loose;
  const rows = Array.from(d.rows, r => {
    const size = number(r?.size, 1, 100000), count = number(r?.count, 1, 100000);
    quantity += size * count;
    return say(count === 1 ? 'one' : 'many', measure(size), count);
  });
  // A cheapest mix never has a whole removable pack past the target.
  // A partial mix has even less. Keep derived amounts bounded too.
  requireValue(quantity < (need ?? 100000) + 100000);
  const diff = need == null ? 0 : quantity - need;
  const summary = [];
  if (diff) summary.push(say(diff < 0 ? 'short' : 'extra', measure(Math.abs(diff))));
  summary.push(say('cost', money(total)));
  if (budget != null) summary.push(say(total > budget ? 'over' : 'left', money(Math.abs(budget - total))));
  if (d.fullTotal != null) {
    const full = number(d.fullTotal, 1);
    requireValue(diff < 0 && budget != null && total <= budget && full > budget);
    summary.push(say('gap', money(full), money(full - budget)));
  }
  const weighed = loose ? [say('loose', measure(loose))] : [];
  // With no packs, the weighed line already gives the complete quantity.
  if (!rows.length) return [...weighed, ...summary].join(' ');
  const amount = say('quantity', measure(quantity));
  const regular = [...rows, ...weighed, amount, ...summary].join(' ');
  if (regular.length <= maximum) return regular;
  // Very long, six-offer baskets use a numerical notation. Retain every
  // count and size, the common base unit, both shortfalls and all prices.
  const compact = d.rows.map(r => r.count + ' × ' + r.size).join(' + ') + ' ' + baseUnit(u) + end;
  const shorter = [compact, ...weighed, amount, ...summary].join(' ');
  return shorter.length <= maximum ? shorter : [compact, ...weighed, ...summary].join(' ');
}

export function readout(d) {
  const language = locale(d?.lang);
  requireValue(d.kind === 'packs' || (d.kind === 'bill' && !Object.hasOwn(d, 'loose')));
  const value = d.kind === 'bill' ? bill(d, language) : packs(d, language);
  requireValue(value.length > 0 && value.length <= maximum);
  return value;
}

// Project the validated fields before a pack request leaves the browser.
// Names, notes, price labels and other UI state stay on the device.
export function packSpeechRequest(d) {
  requireValue(d?.kind === 'packs');
  readout(d);
  const {kind, lang, unit, need, budget, total, fullTotal} = d;
  const rows = d.rows.map(({size, count}) => ({size, count}));
  const request = {kind, lang, unit, rows, total};
  if (need !== undefined) request.need = need;
  if (budget !== undefined) request.budget = budget;
  if (fullTotal !== undefined) request.fullTotal = fullTotal;
  if (Object.hasOwn(d, 'loose')) request.loose = d.loose;
  return request;
}

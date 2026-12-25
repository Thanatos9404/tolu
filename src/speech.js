import {ServiceError,locales} from './sarvam.js';

// Read out exactly the values from the local arithmetic. Neither user prose
// nor AI-generated instructions can reach the speech synthesizer.
const spoken={
  en:['grams','millilitres','pieces','packs','Total','rupees','Budget','Bill','Line total','Planned'],
  hi:['ग्राम','मिलीलीटर','नग','पैकेट','कुल','रुपये','बजट','बिल','जोड़','तय खर्च'],
  bn:['গ্রাম','মিলিলিটার','টি','প্যাকেট','মোট','টাকা','বাজেট','বিল','যোগফল','পরিকল্পিত খরচ'],
  gu:['ગ્રામ','મિલિલિટર','નંગ','પેકેટ','કુલ','રૂપિયા','બજેટ','બિલ','સરવાળો','અંદાજિત ખર્ચ'],
  kn:['ಗ್ರಾಂ','ಮಿಲಿಲೀಟರ್','ತುಂಡು','ಪ್ಯಾಕೆಟ್','ಒಟ್ಟು','ರೂಪಾಯಿ','ಬಜೆಟ್','ಬಿಲ್','ಲೆಕ್ಕದ ಮೊತ್ತ','ಯೋಜಿಸಿದ ವೆಚ್ಚ'],
  ml:['ഗ്രാം','മില്ലിലിറ്റർ','എണ്ണം','പാക്കറ്റ്','ആകെ','രൂപ','ബജറ്റ്','ബിൽ','കണക്കിലെ തുക','കരുതിയ തുക'],
  mr:['ग्रॅम','मिलिलिटर','नग','पाकिटे','एकूण','रुपये','बजेट','बिल','बेरीज','ठरवलेला खर्च'],
  od:['ଗ୍ରାମ','ମିଲିଲିଟର','ଟି','ପ୍ୟାକେଟ୍','ମୋଟ','ଟଙ୍କା','ବଜେଟ୍','ବିଲ୍','ଯୋଗଫଳ','ଅନୁମାନିତ ଖର୍ଚ୍ଚ'],
  pa:['ਗ੍ਰਾਮ','ਮਿਲੀਲੀਟਰ','ਨਗ','ਪੈਕੇਟ','ਕੁੱਲ','ਰੁਪਏ','ਬਜਟ','ਬਿੱਲ','ਜੋੜ','ਤੈਅ ਖਰਚਾ'],
  ta:['கிராம்','மில்லிலிட்டர்','எண்ணிக்கை','பாக்கெட்','மொத்தம்','ரூபாய்','பட்ஜெட்','பில்','கூட்டுத்தொகை','திட்டமிட்ட செலவு'],
  te:['గ్రాములు','మిల్లీలీటర్లు','ముక్కలు','ప్యాకెట్లు','మొత్తం','రూపాయలు','బడ్జెట్','బిల్లు','లెక్క మొత్తం','అంచనా ఖర్చు']
};
function checked(n,min=0,max=999999999) {
  if(!Number.isSafeInteger(n)||n<min||n>max)throw new ServiceError('invalid',400);
  return n;
}
export function sentence(d) {
  if(!locales.includes(d?.lang))throw new ServiceError('invalid',400);
  const w=spoken[d.lang];
  const price=(label,n)=>n==null?'':w[label]+' '+(checked(n)/100)+' '+w[5]+'. ';
  if(d.kind==='bill'){
    checked(d.calculated);
    return (price(7,d.total)+price(8,d.calculated)+price(9,d.expected)).trim();
  }
  if(d.kind!=='packs'||!['g','ml','pcs'].includes(d.unit)||!Array.isArray(d.rows)||!d.rows.length||d.rows.length>6)throw new ServiceError('invalid',400);
  const u=w[['g','ml','pcs'].indexOf(d.unit)];
  const items=d.rows.map(r=>checked(r?.size,1,100000)+' '+u+', '+checked(r?.count,1,100000)+' '+w[3]+'.').join(' ');
  const sum=price(4,checked(d.total))+price(6,d.budget);
  return (items+' '+sum).trim();
}


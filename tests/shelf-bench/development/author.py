"""Original hand-labelled cases. Run only during authoring, before the set is sealed."""
from pathlib import Path
import json
import random

rows = []

def add(lang, text, unit, need, budget, packs, reason, result=None):
    offers = []
    for sz, p, *stock in packs:
        offer = dict(size=sz, price=p)
        if stock:
            (offer["limit"],) = stock
        offers.append(offer)
    expected = None
    if result is not None:
        minimum, checkout, quantity, status = result
        expected = dict(minimumCost=minimum, checkout=checkout, quantity=quantity, status=status)
    rows.append(dict(lang=lang, text=text, kind="answer" if result else "review", reason=reason,
                     unit=unit, need=need, budget=budget, offers=offers, expected=expected))

E, H, D, M, G = "en-IN", "hi-Latn-IN", "hi-IN", "mr-IN", "gu-IN"

add(E, "For the canteen I need at least 1 kg 250 g of poha. Same make, ₹37 for 500 g and ₹21.50 for 250 g. What's the cheapest mix?",
    "g", 1250, None, [(500,3700), (250,2150)],
    "Two large packets and one small packet cover the order exactly.", (9550,9550,1250,"full"))
add(E, "Get me 2.2 litres of toned milk, please. The litre pouch is 58 rupees, 500 ml is 30 and a 200 ml one costs 13. I can pay up to ₹129.",
    "ml", 2200, 12900, [(1000,5800), (500,3000), (200,1300)],
    "Two litre pouches and a 200 ml pouch use the exact budget.", (12900,12900,2200,"full"))
add(E, "Eggs only come by the tray here. Six for ₹43, ten for ₹68 or fifteen for ₹99. Need 22 eggs for tomorrow. I've got ₹143 on me.",
    "pcs", 22, 14300, [(6,4300), (10,6800), (15,9900)],
    "A tray of fifteen plus six is affordable. Ten plus two sixes would fill the order.", (15400,14200,21,"partial"))
add(E, "Please check the sago. Need 600 g at least. Small packet is 200 g for ₹27.50, big one is half a kilo for ₹61. I've only got ₹27.",
    "g", 600, 2700, [(200,2750), (500,6100)],
    "Three small packets meet the target. Even one exceeds the cash available.", (8250,0,0,"none"))
add(E, "For the hostel we need 17 bars of the same soap. Pack of 4 is ₹114 and the 6-pack is ₹158. Is ₹480 enough?",
    "pcs", 17, 48000, [(4,11400), (6,15800)],
    "Three packs of six give one spare bar within budget.", (47400,47400,18,"full"))
add(E, "The chalkboard is out of date. For groundnut oil take ₹168 for one litre. Sorry, ₹186 for one litre. The 250 ml bottle is ₹49.75. We need at least 1.75 L.",
    "ml", 1750, None, [(1000,18600), (250,4975)],
    "Use the corrected litre price and three small bottles.", (33525,33525,1750,"full"))
add(E, "Need 900 grams of atta, at least. ₹17.90 per 300 g packet. The 1 kg bag is ₹52. I've kept fifty rupees aside for this.",
    "g", 900, 5000, [(300,1790), (1000,5200)],
    "The kilo bag beats three small packets. Only two small packets fit the budget.", (5200,3580,600,"partial"))

add(H, "Didi, arhar dal sawa kilo chahiye. 1 kg ka packet 148 ka hai aur paav kilo wala 39 rupaye ka. 190 se zyada nahi dena.",
    "g", 1250, 19000, [(1000,14800), (250,3900)],
    "One kilo plus a quarter kilo fits the cap.", (18700,18700,1250,"full"))
add(H, "₹100 budget hai. Dahi 800 gram lena tha, 400 g ka dabba ₹54 ka aur 150 g wala ₹23 ka hai. Kitna aa jayega?",
    "g", 800, 10000, [(400,5400), (150,2300)],
    "One large tub and two small tubs spend the budget. Two large tubs would fill the order.", (10800,10000,700,"partial"))
add(H, "Mummy ne bola tha 2 litre... arre nahi, dedh litre chaach laani hai. 200 ml ki pouch ₹11, aadha litre ₹26. Sasta kaunsa combo padega?",
    "ml", 1500, None, [(200,1100), (500,2600)],
    "The speaker corrected the target to 1.5 litres. Three half-litre pouches suffice.", (7800,7800,1500,"full"))
add(H, "Rajma ke rate likho, 500 g ₹71.25, 200 g ₹30.50. Kam se kam 1 kg 100 g chahiye. UPI mein ₹165 hain.",
    "g", 1100, 16500, [(500,7125), (200,3050)],
    "One 500 g packet and three 200 g packets are cheaper than buying extra.", (16275,16275,1100,"full"))
add(H, "Yaar, 13 nimbu chahiye. Sirf packet hain, 4 nimbu 18 rupaye mein, 7 nimbu 30 mein. Bas 48 rupaye bache hain.",
    "pcs", 13, 4800, [(4,1800), (7,3000)],
    "One packet of each fits. Two packets of seven would cover the target.", (6000,4800,11,"partial"))
add(H, "Chini ka 750 gram pack 36 rupaye mein hai aur 1 kilo ka 46 mein. Do kilo se kam nahi lena hai. Kitne paise lagenge?",
    "g", 2000, None, [(750,3600), (1000,4600)],
    "Two kilo packets meet the minimum at the lowest cost.", (9200,9200,2000,"full"))
add(H, "Nariyal paani 1 litre chahiye, 330 ml ka carton 34 rupaye ka aur 200 ml ka 23 ka. Jeb mein sirf 20 rupaye hain.",
    "ml", 1000, 2000, [(330,3400), (200,2300)],
    "Two cartons of each size beat five small ones. Neither size is affordable.", (11400,0,0,"none"))

add(D, "चना दाल कम से कम १ किलो ५०० ग्राम चाहिए। १ किलो का पैकेट ९६ रुपये का है, २५० ग्राम का २६ रुपये का। मेरे पास १५० रुपये हैं।",
    "g", 1500, 15000, [(1000,9600), (250,2600)],
    "One kilo packet and two quarter-kilo packets stay under the cap.", (14800,14800,1500,"full"))
add(D, "तेल के लिए ₹२३० रखे हैं। सरसों का तेल दो लीटर चाहिए। एक लीटर की बोतल १५५ रुपये में और ७५० मिलीलीटर की १२० रुपये में है। कितनी बोतलें आ जाएँगी?",
    "ml", 2000, 23000, [(1000,15500), (750,12000)],
    "The budget buys one litre. A second litre is the cheapest way to finish.", (31000,15500,1000,"partial"))
add(D, "मुझे अठारह अंडे चाहिए। छह अंडों का पैक ₹४५ और दस का ₹७२ है। कम से कम कितने रुपये लगेंगे?",
    "pcs", 18, None, [(6,4500), (10,7200)],
    "Three packs of six beat two packs of ten for this order.", (13500,13500,18,"full"))
add(D, "अरे वो चायपत्ती का दाम गलत पढ़ा था। २५० ग्राम के १२० नहीं, १०२ रुपये हैं। सौ ग्राम का पैकेट ४३ रुपये का है। मुझे कम से कम ४५० ग्राम चाहिए।",
    "g", 450, None, [(250,10200), (100,4300)],
    "Use the corrected price for one 250 g packet plus two 100 g packets.", (18800,18800,450,"full"))
add(D, "भैया, आधा किलो सूजी चाहिए। २०० ग्राम का पैकेट सोलह रुपये पचास पैसे का और ५०० ग्राम का पैकेट अड़तीस रुपये का है। मेरे पास पैंतीस रुपये हैं।",
    "g", 500, 3500, [(200,1650), (500,3800)],
    "Two small packets fit. The cheapest full order is the half-kilo packet.", (3800,3300,400,"partial"))
add(D, "नींबू पानी की बोतलें लेनी हैं। कम से कम २ लीटर चाहिए। ६०० मिलीलीटर वाली ₹३२ की और १ लीटर वाली ₹५७ की है।",
    "ml", 2000, None, [(600,3200), (1000,5700)],
    "Two litre bottles cost less than a mix with smaller bottles.", (11400,11400,2000,"full"))

add(M, "मला कमीत कमी दीड किलो तांदूळ हवा आहे. अर्ध्या किलोची पिशवी ३८ रुपयांना आणि एका किलोची ७२ रुपयांना आहे. माझ्याकडे ११० रुपये आहेत.",
    "g", 1500, 11000, [(500,3800), (1000,7200)],
    "A bag of each size uses the exact budget.", (11000,11000,1500,"full"))
add(M, "दुधाच्या ५०० मिलीच्या पिशवीला २९ रुपये आणि २०० मिलीच्या पिशवीला १३ रुपये पडतात. मला सव्वा लिटर दूध हवंय. माझ्याकडे फक्त ७० रुपये आहेत.",
    "ml", 1250, 7000, [(500,2900), (200,1300)],
    "One large pouch and three small ones fit. A fourth small pouch would meet the target.", (8100,6800,1100,"partial"))
add(G, "ઓછામાં ઓછાં ૧૫ ઈંડાં જોઈએ છે. ૬ નંગનું પૅકેટ ૪૨ રૂપિયામાં અને ૧૦ નંગનું ૬૭ રૂપિયામાં મળે છે. ૧૧૦ રૂપિયામાં થઈ જશે?",
    "pcs", 15, 11000, [(6,4200), (10,6700)],
    "A packet of each size gives one extra egg within budget.", (10900,10900,16,"full"))
add(G, "મારે બે કિલો મગની દાળ જોઈએ છે. ૫૦૦ ગ્રામનું પેકેટ ૬૪ રૂપિયાનું છે અને ૧ કિલોનું ૧૨૩ રૂપિયાનું છે. મારી પાસે ૬૦ રૂપિયા જ છે.",
    "g", 2000, 6000, [(500,6400), (1000,12300)],
    "Two kilo bags are cheapest for the target. Cash falls short of one half-kilo bag.", (24600,0,0,"none"))

add(E, "Need a litre of ghee. There's a 500 g pouch at ₹315 and a 1 litre tin at ₹690. Which works out cheaper?",
    "ml", 1000, None, [(1000,69000)],
    "Ask for the pouch volume or the product's stated conversion. Keep mass and volume separate until confirmed.")
add(E, "Need 2 kg for dal. One-kilo bags of toor are ₹144 and one-kilo bags of chana ₹86. How should I split ₹200?",
    "g", 2000, 20000, [],
    "Ask which dal is needed and whether either can substitute for the other. Withhold a combined recommendation.")
add(E, "We need 4 litres of cooking oil. Only one ₹142 litre pouch is left, and there are plenty of 500 ml pouches at ₹78. Is ₹580 enough?",
    "ml", 4000, 58000, [(1000,14200,1), (500,7800)],
    "Enforce the one-pouch limit in both full and affordable plans, or pause for a stock-aware calculation.")
add(E, "Need 650 g of coffee. The 250 g bag says ₹135. The 100 g one says ₹55, but the shop gives the third 100 g bag free. Best buy?",
    "g", 650, None, [(250,13500)],
    "Check how often the free-bag offer applies and calculate by qualifying groups, or hold the comparison.")
add(H, "Bhai, 250 gram ka ₹28 aur aadha kilo ₹53. Chana kitna lena hai woh abhi poochna padega, ₹150 tak de sakta hoon.",
    "g", None, 15000, [(250,2800), (500,5300)],
    "Ask how much chana is required. A spending cap alone does not set a minimum quantity.")
add(H, "Mujhe 2 litre juice chahiye. Ek bottle 500 ml ki ₹58 mein hai aur jumbo wali ₹91 ki. Dono compare kar do.",
    "ml", 2000, None, [(500,5800)],
    "Ask for the jumbo bottle's volume before choosing between the two.")
add(H, "Poha kam se kam 1 kilo chahiye. 250 gram ka ₹19 hai, 500 gram wale ka rate photo mein kat gaya. Kaunsa loon?",
    "g", 1000, None, [(250,1900)],
    "Ask for the missing price on the 500 g packet before naming a cheapest option.")
add(D, "तेल डेढ़ लीटर चाहिए। आधा लीटर ७८ रुपये में है। एक लीटर के पैकेट पर १४५ और १६५ दोनों लिखे हैं, पता नहीं कौन सा सही है।",
    "ml", 1500, None, [(500,7800)],
    "Ask which litre price applies at checkout. The speaker has left the conflict unresolved.")
add(D, "मुझे ढाई किलो आटा चाहिए। दुकान पर खुला आटा ₹३७ किलो है और एक किलो का पैकेट ₹४१ का है। खुला जितना चाहो तौल देते हैं।",
    "g", 2500, None, [(1000,4100)],
    "Handle the loose flour as a divisible purchase or pause to confirm what can actually be weighed. A per-kilo rate is not a whole pack.")
add(D, "एक किलो बादाम चाहिए। २५० ग्राम का पैकेट ₹२२० का है। ५०० ग्राम वाले पर लिखा है ₹३९९, सिर्फ़ क्लब के सदस्यों के लिए।",
    "g", 1000, None, [(250,22000)],
    "Confirm membership or the regular half-kilo price before using the discount.")
add(M, "मला दोन लिटर दूध हवंय. ५०० मिलीची पिशवी ३० रुपयांना आहे. दुसऱ्या पिशवीवर फक्त २५० आणि १५ रुपये असं दिसतंय. २५० ग्राम की मिली ते कळत नाही.",
    "ml", 2000, None, [(500,3000)],
    "Ask whether the second label gives grams or millilitres. Compare only once volumes are known.")
add(G, "મારે દોઢ કિલો ખાંડ જોઈએ છે. અડધા કિલોનું પેકેટ ૨૬ રૂપિયામાં મળે છે. એક કિલોના પેકેટની કિંમત ૪૮ રૂપિયા છે, પણ એ ભાવ બે પેકેટ સાથે લો તો જ મળે છે.",
    "g", 1500, None, [(500,2600)],
    "Respect the two-packet price condition and ask for the single-packet price before declaring a best mix.")

random.Random(660327).shuffle(rows)
out = [dict(id=f"BS-{i:02d}", **row) for i, row in enumerate(rows, 1)]
path = Path(__file__).with_name("cases.json")
with path.open("x", encoding="utf-8", newline="\n") as stream:
    json.dump(out, stream, ensure_ascii=False, indent=2)
    stream.write("\n")

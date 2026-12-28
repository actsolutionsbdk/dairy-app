// UI text: English is the key; Hindi translations below. Add more languages the same way.
import { createContext, useContext, useEffect, useState } from 'react';
import or from './i18n-or.js';
import { odiaDigits, odiaText } from './odiaName.js';

const hi = {
  Dashboard: 'डैशबोर्ड', 'Dairy Centre': 'डेयरी केंद्र', 'Milk entry': 'दूध एंट्री', Farmers: 'किसान', 'Rate chart': 'रेट चार्ट', 'Cattle feed': 'पशु आहार',
  Payments: 'भुगतान', 'My cattle': 'मेरे पशु', Sales: 'दूध बिक्री', Expenses: 'खर्च', Reports: 'रिपोर्ट', Settings: 'सेटिंग्स',
  'Log out': 'लॉग आउट', 'Log in': 'लॉग इन', Username: 'यूज़रनेम', Password: 'पासवर्ड', 'Server address': 'सर्वर पता',
  Today: 'आज', Morning: 'सुबह', Evening: 'शाम', Date: 'तारीख', Shift: 'पारी', Code: 'कोड', Name: 'नाम', Village: 'गांव',
  Phone: 'फ़ोन', 'Father name': 'पिता का नाम', 'Milk type': 'दूध का प्रकार', Cow: 'गाय', Buffalo: 'भैंस', Both: 'दोनों',
  Litres: 'लीटर', Fat: 'फैट', SNF: 'एसएनएफ', Rate: 'रेट', Amount: 'रकम', Total: 'कुल', Save: 'सेव करें', Cancel: 'रद्द करें',
  Edit: 'बदलें', Delete: 'हटाएं', Add: 'जोड़ें', Search: 'खोजें', Print: 'प्रिंट', 'Print slip': 'पर्ची प्रिंट करें',
  'Farmer code': 'किसान कोड', 'Add farmer': 'किसान जोड़ें', Balance: 'बाकी', 'Bank account': 'बैंक खाता', IFSC: 'IFSC', UPI: 'UPI',
  'Opening balance': 'शुरुआती बाकी', Active: 'सक्रिय', Statement: 'खाता विवरण', From: 'से', To: 'तक',
  Advance: 'एडवांस', Payment: 'भुगतान', Feed: 'आहार', Milk: 'दूध', Credit: 'जमा', Debit: 'नाम', Details: 'विवरण',
  'Feed items': 'आहार सामान', Stock: 'स्टॉक', 'Give feed to farmer': 'किसान को आहार दें', 'Feed purchase': 'आहार खरीद',
  Quantity: 'मात्रा', Unit: 'इकाई', 'Sale price': 'बिक्री मूल्य', Cost: 'लागत', Supplier: 'सप्लायर', Note: 'नोट',
  'Make bills': 'बिल बनाएं', Bills: 'बिल', 'Pay all': 'सबको भुगतान करें', Paid: 'भुगतान हुआ', 'Net payable': 'देय रकम',
  'Payment cycle': 'भुगतान चक्र', days: 'दिन', Entries: 'एंट्री', 'Avg fat': 'औसत फैट', 'Avg SNF': 'औसत एसएनएफ',
  'Milk collected': 'दूध इकट्ठा', 'Farmers supplied': 'किसानों ने दिया', 'Last 30 days': 'पिछले 30 दिन', 'Feed stock': 'आहार स्टॉक',
  'Cattle reminders': 'पशु रिमाइंडर', Tag: 'टैग', Breed: 'नस्ल', Status: 'स्थिति', 'Add animal': 'पशु जोड़ें',
  'Add event': 'घटना जोड़ें', 'Next due': 'अगली तारीख', 'Daily yield': 'रोज़ का दूध', Buyer: 'खरीदार', Received: 'प्राप्त',
  Category: 'श्रेणी', Profit: 'मुनाफ़ा', Users: 'यूज़र', Role: 'भूमिका', Owner: 'मालिक', Staff: 'स्टाफ',
  'Centre name': 'केंद्र का नाम', Address: 'पता', Language: 'भाषा', 'Saved': 'सेव हो गया', Download: 'डाउनलोड',
  'Download Excel (CSV)': 'एक्सेल (CSV) डाउनलोड', 'Farmer-wise': 'किसान अनुसार', 'Daily sheet': 'रोज़ की शीट',
  'Profit & loss': 'लाभ-हानि', 'No data': 'कोई डेटा नहीं', 'Change password': 'पासवर्ड बदलें', Mode: 'तरीका',
  Reference: 'संदर्भ', Advances: 'एडवांस', 'Due soon': 'जल्द देय', Vaccination: 'टीकाकरण', Insemination: 'गर्भाधान',
  'Pregnancy check': 'गर्भ जांच', Calving: 'ब्यांत', Treatment: 'इलाज', Deworming: 'कृमिनाशक', 'Dry off': 'सुखाना', Other: 'अन्य',
  Yield: 'दूध उत्पादन', Method: 'तरीका', 'Effective from': 'लागू तारीख', 'Formula': 'फ़ॉर्मूला', 'Fat × SNF table': 'फैट × एसएनएफ टेबल',
  'Add rate chart': 'रेट चार्ट जोड़ें', 'Minimum fat': 'न्यूनतम फैट', 'Minimum SNF': 'न्यूनतम एसएनएफ',
  "Today's entries": 'आज की एंट्री', 'Milk slip': 'दूध पर्ची', 'Bill': 'बिल', 'Previous balance': 'पिछला बाकी',
  'Closing balance': 'अंतिम बाकी', 'Paid in period': 'इस अवधि में भुगतान', 'Milk sold': 'दूध बेचा',
  'Milk not sold': 'बिना बिका दूध', 'Feed sales': 'आहार बिक्री', 'Feed purchases': 'आहार खरीद', 'Paid to farmers (milk)': 'किसानों को दूध का भुगतान',
  'Cattle costs': 'पशु खर्च', Import: 'आयात', 'Farmer: code / name / mobile': 'किसान: कोड / नाम / मोबाइल', 'Choose a farmer from the list': 'सूची से किसान चुनें', 'No farmer found': 'कोई किसान नहीं मिला', Farmer: 'किसान', 'Bank name': 'बैंक का नाम', Aadhaar: 'आधार', Show: 'दिखाएं', More: 'और',
  'Milk cans': 'दूध के कैन', Cans: 'कैन', Can: 'कैन', 'Add can': 'कैन जोड़ें', 'Total size': 'कुल क्षमता', 'Milk in cans': 'कैन में दूध',
  'Space left': 'बची जगह', Size: 'क्षमता', 'Size (litres)': 'क्षमता (लीटर)', filled: 'भरा', left: 'बाकी', full: 'भरा हुआ', 'is full': 'भर गया',
  'Can name / number': 'कैन का नाम / नंबर', 'In use': 'चालू', 'Not in use': 'बंद', 'Over the size by': 'क्षमता से ज़्यादा',
  'No cans yet.': 'अभी कोई कैन नहीं।', 'Press "Add can" to add your first can.': '"कैन जोड़ें" दबाकर पहला कैन जोड़ें।',
  'Choose the can in Milk entry to see how full each can is.': 'हर कैन कितना भरा है देखने के लिए दूध एंट्री में कैन चुनें।',
  'Milk amount per day for each farmer': 'हर किसान का रोज़ का दूध भुगतान', 'Totals for each farmer in any period': 'किसी भी अवधि में हर किसान का कुल', 'All milk entries of one day': 'एक दिन की सभी दूध एंट्री', 'Income, costs and profit': 'आमदनी, खर्च और मुनाफ़ा', 'Search farmer: code / name': 'किसान खोजें: कोड / नाम', 'Excel': 'एक्सेल', 'This 10 days': 'ये 10 दिन', 'Last 10 days': 'पिछले 10 दिन', 'This month': 'इस महीने', 'Last month': 'पिछले महीने', 'Choose dates': 'तारीख चुनें', 'Back to current period': 'मौजूदा अवधि पर जाएं', 'Avg per day': 'रोज़ का औसत', 'Milk amount': 'दूध की रकम', 'Feed + advance': 'आहार + एडवांस', 'No milk entered in these days': 'इन दिनों कोई दूध एंट्री नहीं', 'No milk entered on this day': 'इस दिन कोई दूध एंट्री नहीं', 'Milk money still to receive from buyers': 'खरीदारों से अभी मिलने वाली रकम',
  'Edit entry': 'एंट्री बदलें', 'Type a code, name or mobile number': 'कोड, नाम या मोबाइल नंबर लिखें', 'No milk entered yet in this shift': 'इस पारी में अभी कोई दूध एंट्री नहीं', 'Not yet entered': 'अभी एंट्री नहीं हुई', 'tap a name to enter milk': 'दूध एंट्री के लिए नाम दबाएं',
  'Home': 'होम', 'Milk collection, farmer payments and cattle records in one place.': 'दूध संग्रह, किसान भुगतान और पशु रिकॉर्ड एक ही जगह।', 'Fast morning and evening milk entry': 'सुबह-शाम की तेज़ दूध एंट्री', '10-day bills and farmer payments': '10 दिन के बिल और किसान भुगतान', 'Reports you can print or download': 'प्रिंट या डाउनलोड होने वाली रिपोर्ट', 'Welcome back': 'फिर से स्वागत है', 'Log in to continue': 'आगे बढ़ने के लिए लॉग इन करें', 'Ask the owner if you forgot your password.': 'पासवर्ड भूल गए तो मालिक से पूछें।',
  'Syncing…': 'सिंक हो रहा है…', 'Offline': 'ऑफ़लाइन', 'Online': 'ऑनलाइन', 'to sync': 'सिंक बाकी', 'Sync status': 'सिंक स्थिति', 'Connected to the server': 'सर्वर से जुड़ा है', 'No internet': 'इंटरनेट नहीं है', 'milk entries are saved on this device and will be sent automatically.': 'दूध एंट्री इस डिवाइस पर सेव हैं और अपने आप भेज दी जाएंगी।', 'Everything is sent to the server.': 'सब कुछ सर्वर पर भेजा जा चुका है।', 'You can keep entering milk. Rates are worked out on the device.': 'आप दूध एंट्री जारी रख सकते हैं। रेट डिवाइस पर ही निकलता है।', 'Could not be saved on the server': 'सर्वर पर सेव नहीं हो सका', 'Sync now': 'अभी सिंक करें', 'Close': 'बंद करें', 'Saved on this device, will sync when online': 'डिवाइस पर सेव, इंटरनेट आने पर सिंक होगा', 'Waiting to sync': 'सिंक का इंतज़ार', 'not synced': 'सिंक नहीं हुआ',
  'Farms': 'फ़ार्म', 'Add farm': 'फ़ार्म जोड़ें', 'Farm code': 'फ़ार्म कोड', '(empty)': '(खाली)', 'Switched off': 'बंद', 'No entries yet': 'अभी कोई एंट्री नहीं', 'Manage': 'संभालें', 'Each farm has its own farmers, milk entries, bills and users. Users of one farm can never see another farm.': 'हर फ़ार्म के अपने किसान, दूध एंट्री, बिल और यूज़र हैं। एक फ़ार्म के यूज़र दूसरे फ़ार्म का कुछ नहीं देख सकते।', 'Farm name': 'फ़ार्म का नाम', 'Farm code (used to log in)': 'फ़ार्म कोड (लॉगिन में लगेगा)', 'Owner login for this farm': 'इस फ़ार्म के मालिक का लॉगिन', 'MySQL root password (needed only once)': 'MySQL root पासवर्ड (सिर्फ़ एक बार)', 'Create farm': 'फ़ार्म बनाएं', 'Reset a password': 'पासवर्ड बदलें', 'New password': 'नया पासवर्ड', 'Reset password': 'पासवर्ड बदलें', 'Password changed': 'पासवर्ड बदल गया', 'Switch off this farm': 'यह फ़ार्म बंद करें', 'Switch on this farm': 'यह फ़ार्म चालू करें', 'When switched off, nobody of this farm can log in. Its data is kept.': 'बंद करने पर इस फ़ार्म का कोई लॉगिन नहीं कर पाएगा। डेटा सुरक्षित रहेगा।', 'Switch off this farm?': 'यह फ़ार्म बंद करें?', 'Switch off': 'बंद करें', 'Switch on': 'चालू करें', 'Farm code (leave empty for main farm)': 'फ़ार्म कोड (मुख्य फ़ार्म के लिए खाली छोड़ें)',
  'Change the can. Put': 'कैन बदलें। अब', 'now. New entries go into it.': 'लगाएं। नई एंट्री उसी में जाएगी।', 'No empty can left. Add a can or empty one.': 'कोई खाली कैन नहीं बचा। नया कैन जोड़ें या एक खाली करें।', 'more than the can size: pour the extra into the next can.': 'कैन से ज़्यादा: बचा दूध अगले कैन में डालें।', 'OK, changed': 'ठीक है, बदल दिया',
  'Full screen': 'पूरी स्क्रीन', 'Exit full screen': 'पूरी स्क्रीन बंद करें', 'Milk preview': 'दूध प्रीव्यू', 'Waiting for the first milk entry of today': 'आज की पहली दूध एंट्री का इंतज़ार', 'No can chosen': 'कैन नहीं चुना',
  'Take photo': 'फ़ोटो खींचें', '10-day farmer report': '10 दिन की किसान रिपोर्ट', Month: 'महीना', Days: 'दिन', 'Show per day': 'रोज़ का दिखाएं', 'Net amount': 'शुद्ध रकम',
  'Net amount = milk − feed − advance in these days. Previous balance is not included; see Payments for the bill.': 'शुद्ध रकम = इन दिनों का दूध − आहार − एडवांस। पिछला बाकी शामिल नहीं है; बिल के लिए भुगतान देखें।', 'Bank details': 'बैंक विवरण', 'Account holder name': 'खाताधारक का नाम',
  Branch: 'शाखा', 'No bank details yet.': 'अभी बैंक विवरण नहीं है।', 'IFSC should be 11 characters, 5th is zero': 'IFSC 11 अक्षर का होता है, 5वां शून्य होता है', 'Choose photo': 'फ़ोटो चुनें', 'Remove photo': 'फ़ोटो हटाएं',
  'Name in Odia': 'ओड़िया में नाम', 'Names in Odia': 'ओड़िया में नाम', 'not saved yet': 'सेव नहीं हुआ',
  Menu: 'मेनू', OK: 'ठीक है', Previous: 'पिछला', Next: 'अगला', 'Previous day': 'पिछला दिन', 'Next day': 'अगला दिन', weekly: 'साप्ताहिक', monthly: 'मासिक',
  Sun: 'रवि', Mon: 'सोम', Tue: 'मंगल', Wed: 'बुध', Thu: 'गुरु', Fri: 'शुक्र', Sat: 'शनि', Jan: 'जनवरी', Feb: 'फ़रवरी', Mar: 'मार्च', Apr: 'अप्रैल', May: 'मई', Jun: 'जून', Jul: 'जुलाई', Aug: 'अगस्त', Sep: 'सितंबर', Oct: 'अक्टूबर', Nov: 'नवंबर', Dec: 'दिसंबर',
  Bank: 'बैंक', Cash: 'नकद', Cheque: 'चेक', 'Milk bill': 'दूध बिल', Signature: 'हस्ताक्षर', 'Earlier bills': 'पुराने बिल', 'Bank / UPI list': 'बैंक / UPI सूची', 'Allow pop-ups to print': 'प्रिंट के लिए पॉप-अप की अनुमति दें',
  Sex: 'लिंग', Female: 'मादा', Male: 'नर', 'Date of birth': 'जन्म तारीख', Born: 'जन्म', Mother: 'मां', 'Mother / calves': 'मां / बछड़े', 'Purchase date': 'खरीद तारीख', 'Purchase price': 'खरीद मूल्य', History: 'इतिहास', last: 'पिछली बार',
  milking: 'दूध दे रही', dry: 'सूखी', pregnant: 'गाभिन', heifer: 'बछिया', calf: 'बछड़ा', bull: 'सांड', sold: 'बिक गया', dead: 'मृत',
  Mixed: 'मिला हुआ', inactive: 'बंद', 'show inactive': 'बंद भी दिखाएं', 'Default SNF': 'डिफ़ॉल्ट एसएनएफ', 'Old password': 'पुराना पासवर्ड', 'New password for {name}': '{name} का नया पासवर्ड',
  '₹ per day': '₹ रोज़', 'litres per day': 'लीटर रोज़', 'Rate check': 'रेट जांच', 'No chart': 'चार्ट नहीं',
};

const DICTS = { en: {}, hi, or };
export const LANGS = [ ['en', 'English'], ['hi', 'हिन्दी'], ['or', 'ଓଡ଼ିଆ'] ];

// Text like "{n} farmers found" takes its values from vars.
const lookup = (lang, s, vars) => {
  const text = DICTS[lang]?.[s] || s;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m) : text;
};
const savedLang = () => localStorage.getItem('dairy.lang') || 'en';
// A farmer's name in the chosen language. Rows have name or farmer_name, and name_or when an Odia name is saved.
const nameIn = (lang, r) => (lang === 'or' && r?.name_or) || (r?.farmer_name ?? r?.name ?? '');
export const farmerName = (r) => nameIn(savedLang(), r);
// Both spellings, so a search works in either one.
export const nameMatches = (r, text) => [r.farmer_name ?? r.name, r.name_or].some((n) => String(n || '').toLowerCase().includes(text.trim().toLowerCase()));
// For code outside React components, such as printing.
export const translate = (s, vars) => lookup(savedLang(), s, vars);

const Ctx = createContext({ t: (s) => s, who: (r) => nameIn('en', r), digits: (n) => n, lang: 'en', setLang: () => {} });

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(savedLang);
  const setLang = (l) => { localStorage.setItem('dairy.lang', l); setLangState(l); };
  const t = (s, vars) => lookup(lang, s, vars);
  const who = (r) => nameIn(lang, r);
  const digits = (n) => (lang === 'or' ? odiaDigits(n) : n);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <Ctx.Provider value={{ t, who, digits, lang, setLang }}>{children}</Ctx.Provider>;
}

// Shows everything inside it in Odia, whatever language is chosen on the device. A farmer without a saved Odia name
// gets the automatic spelling.
const ODIA = { t: (s, vars) => lookup('or', s, vars), who: (r) => r?.name_or || odiaText(r?.farmer_name ?? r?.name), digits: odiaDigits, lang: 'or', setLang: () => {} };
export const OdiaOnly = ({ children }) => <Ctx.Provider value={ODIA}>{children}</Ctx.Provider>;

export const useT = () => useContext(Ctx);

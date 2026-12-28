// Suggests an Odia spelling for a name typed in English letters. Works on the device: names are not sent anywhere.
// Common names come from the list; other words are spelled by sound, so a person should always check the result.
const WORDS = {};
const add = (text) => text.trim().split(/\s*\n\s*/).forEach((line) => {
  const [odia, ...spellings] = line.split(/\s+/);
  for (const s of spellings) WORDS[s] = odia;
});
// Surnames and titles
add(`
ସାହୁ sahu sahoo shahu
ବେହେରା behera bahera behara
ଜେନା jena
ନାୟକ nayak naik nayek naek
ମହାନ୍ତି mohanty mahanty mohanti mahanti
ଦାସ das dass
ଦାଶ dash
ରାଉତ rout raut routh
ରାଉତରାୟ routray routaray rautray
ମଲ୍ଲିକ mallick mallik malik mullick malick
ସ୍ୱାଇଁ swain
ସେଠୀ sethi sethy
ବାରିକ barik
ପ୍ରଧାନ pradhan
ପରିଡ଼ା parida
ପଣ୍ଡା panda
ମିଶ୍ର mishra misra
ବିଶ୍ୱାଳ biswal bishwal
ମହାପାତ୍ର mohapatra mahapatra
ପାତ୍ର patra
ଖଟୁଆ khatua
ସାମଲ samal
ଦଳେଇ dalei dalai
ଦଳାଇ dalayi
ପାଲ pal
ଗିରି giri
ମୁଦୁଲି muduli
ଭୋଇ bhoi
ସେନାପତି senapati
ଲେଙ୍କା lenka
ତରାଇ tarai
ଧଳ dhal
ଓଝା ojha
ଘଡ଼େଇ ghadei ghadai
ମାଝୀ majhi
ମାଝି maji
ମହାଳିକ mahalik mohalik
ମହାରଣା maharana
ପରମାଣିକ paramanik pramanik
ପାଣି pani
ପାଣିଗ୍ରାହୀ panigrahi
ତ୍ରିପାଠୀ tripathy tripathi
ଶତପଥୀ satapathy satpathy satapathi
ରଥ rath
ଷଡ଼ଙ୍ଗୀ sarangi sadangi
ପଟ୍ଟନାୟକ patnaik pattanayak patnayak pattnaik pattanaik
ନନ୍ଦ nanda
କର kar
ଧର dhar
ଘୋଷ ghosh ghose
ବୋଷ bose
ସିଂହ singh sinha singha
ସୋରେନ soren
ମୁର୍ମୁ murmu
ହେମ୍ବ୍ରମ hembram
ମାଣ୍ଡି mandi
ମଣ୍ଡଳ mandal mondal
ବଳ bal
ବିସୋଇ bisoi bisoyi
ଗୌଡ଼ gouda gauda goud
ବଡ଼ଜେନା badajena
ମଙ୍ଗରାଜ mangaraj
ଦେହୁରୀ dehury dehuri
ହୋତା hota
ପାଢ଼ୀ padhi padhy
ବିନ୍ଧାଣୀ bindhani
ପତି pati
ହରିଚନ୍ଦନ harichandan
ବଳିଆରସିଂହ baliarsingh baliyarsingh
ଚାନ୍ଦ chand
ଖଣ୍ଡେଇ khandei
ଖଣ୍ଡାୟତ khandayat
ଆଚାର୍ଯ୍ୟ acharya
ଅଗସ୍ତି agasti
ସୁତାର sutar
ସ୍ୱର୍ଣ୍ଣକାର swarnakar
ତନ୍ତୀ tanti
ହାତୀ hati
ବାଗ bag
ଗୋଛାୟତ gochhayat gochhayet gochayat
ନାଥ nath
ଖାଁ khan
ସେଖ sk sekh sheikh shaikh sheik shaik
ବିବି bibi
ବେଗମ begum
ଅଲି ali
ମହମ୍ମଦ md mohammad mohammed mohamad muhammad mahammad
`);
// First and middle names
add(`
କୁମାର kumar kumara
କୁମାରୀ kumari
ଚନ୍ଦ୍ର chandra
ଚରଣ charan charana
ରଞ୍ଜନ ranjan
ମୋହନ mohan mohana
ନାରାୟଣ narayan narayana
ପ୍ରସାଦ prasad prasada
ପ୍ରସନ୍ନ prasanna
ଦେବୀ devi debi
ଦେଈ dei
ଲାଲ lal
ବନ୍ଧୁ bandhu
କାନ୍ତ kanta kant
ଲତା lata
ମଣି mani
ରାଣୀ rani
ବାଳା bala
ଆନନ୍ଦ ananda anand
ଅଜୟ ajay ajaya
ବିଜୟ bijay bijaya vijay vijaya
ସଞ୍ଜୟ sanjay sanjaya sanjoy
ଧନଞ୍ଜୟ dhananjay dhananjaya
ମୃତ୍ୟୁଞ୍ଜୟ mrutyunjay mrutyunjaya
ଅଶୋକ ashok ashoka asok
ଅନିଲ anil
ସୁନୀଲ sunil
ଅମର amar
ଅରୁଣ arun aruna
ଅଭିମନ୍ୟୁ abhimanyu
ଅର୍ଜୁନ arjun arjuna
ଅକ୍ଷୟ akshay akshaya akhaya
ଅନନ୍ତ ananta anant
ଆଦିତ୍ୟ aditya
ବାବୁ babu
ବାବୁଲି babuli
ବଳରାମ balaram balram
ବସନ୍ତ basanta basant
ବାସନ୍ତୀ basanti
ବାସୁଦେବ basudev basudeb basudeba
ବୈକୁଣ୍ଠ baikuntha baikunth
ବଂଶୀଧର bansidhar banshidhar
ବନମାଳୀ banamali
ବେଣୁଧର benudhar
ଭଗବାନ bhagaban bhagwan bhagban
ଭାଗୀରଥି bhagirathi
ଭରତ bharat bharata
ଭାସ୍କର bhaskar bhaskara
ଭୀମ bhima bhim
ଭ୍ରମର bhramar bhramara bhramarbar
ବିଭୂତି bibhuti
ବିଦ୍ୟାଧର bidyadhar
ବିଧୁ bidhu
ବିକାଶ bikash
ବିକ୍ରମ bikram
ବିମଳ bimal bimala
ବିନୋଦ binod vinod
ବିପିନ bipin
ବୀରେନ୍ଦ୍ର birendra
ବିରଞ୍ଚି biranchi
ବିଶ୍ୱନାଥ biswanath bishwanath
ବିଷ୍ଣୁ bishnu bisnu
ବିଷ୍ଣୁପ୍ରିୟା bishnupriya
ବ୍ରହ୍ମାନନ୍ଦ brahmananda
ବୃନ୍ଦାବନ brundaban brindaban
ଚକ୍ରଧର chakradhar chakradhara
ଚିନ୍ତାମଣି chintamani
ଚିତ୍ତରଞ୍ଜନ chittaranjan chitaranjan
ଦୟାନିଧି dayanidhi
ଦାମୋଦର damodar damodara
ଦେବେନ୍ଦ୍ର debendra devendra
ଦୀନବନ୍ଧୁ dinabandhu dinabandhu
ଦିଲ୍ଲୀପ dillip
ଦିଲୀପ dilip
ଦିନେଶ dinesh
ଦୁର୍ଗା durga
ଦୁଃଖୀଶ୍ୟାମ dukhishyam dukhisyam
ଧୀରେନ୍ଦ୍ର dhirendra
ଧ୍ରୁବ dhruba dhruva
ଗଦାଧର gadadhar gadadhara
ଗଗନ gagan
ଗଜେନ୍ଦ୍ର gajendra
ଗଣେଶ ganesh ganesha
ଗଙ୍ଗାଧର gangadhar gangadhara
ଗୀତା gita geeta
ଗୀତାଞ୍ଜଳି gitanjali geetanjali
ଗୋବିନ୍ଦ govinda gobinda govind gobind
ଗୋକୁଳ gokul gokula
ଗୋପାଳ gopal gopala
ଗୋପୀନାଥ gopinath
ଗୌରାଙ୍ଗ gouranga gauranga
ଗୌରୀ gouri gauri
ଗୌତମ goutam gautam
ଗୁଣନିଧି gunanidhi
ହରି hari
ହରେକୃଷ୍ଣ harekrushna harekrishna
ହରିହର harihar harihara
ହେମନ୍ତ hemanta hemant
ହେମଲତା hemalata
ହୃଷୀକେଶ hrushikesh hrusikesh hrishikesh rushikesh
ଇନ୍ଦ୍ରମଣି indramani
ଜଗଦୀଶ jagadish jagdish
ଜଗନ୍ନାଥ jagannath jagannatha
ଜଳନ୍ଧର jaladhar jalandhar
ଜନାର୍ଦ୍ଦନ janardan janardana
ଯତୀନ୍ଦ୍ର jatindra
ଜୟ jay jaya
ଜୟନ୍ତ jayanta
ଜୟନ୍ତୀ jayanti
ଜିତେନ୍ଦ୍ର jitendra
ଯୋଗେନ୍ଦ୍ର jogendra
ଯୁଧିଷ୍ଠିର judhistir judhisthir yudhisthir
ଜ୍ୟୋତି jyoti
କବିତା kabita kavita
କୈଳାସ kailash kailas
କାଳିନ୍ଦୀ kalindi
କାହ୍ନୁ kanhu
କାହ୍ନୁଚରଣ kanhucharan
କମଳ kamal
କମଳା kamala
କମଳାକାନ୍ତ kamalakanta kamalakant
କରୁଣାକର karunakar karunakara
କାର୍ତ୍ତିକ kartik kartika kartick
କାଶୀନାଥ kasinath kashinath
କେଦାର kedar
କେଶବ keshab kesab keshav
କିଶୋର kishor kishore
କୃଷ୍ଣ krushna krishna
କୁଞ୍ଜ kunja
କୁଞ୍ଜବିହାରୀ kunjabihari
କ୍ଷୀରୋଦ khirod kshirod
ଖଗେଶ୍ୱର khageswar khageshwar
ଲକ୍ଷ୍ମଣ laxman lakshman laxmana
ଲକ୍ଷ୍ମୀ laxmi lakshmi laxmee
ଲକ୍ଷ୍ମୀଧର laxmidhar lakshmidhar laxmidhara
ଲଳିତ lalit
ଲଳିତା lalita
ଲୋକନାଥ lokanath loknath
ମାଧବ madhab madhav madhaba
ମଧୁ madhu
ମଧୁସୂଦନ madhusudan madhusudana
ମହେନ୍ଦ୍ର mahendra
ମହେଶ mahesh
ମହେଶ୍ୱର maheswar maheshwar
ମମତା mamata mamta
ମାନସ manas
ମଙ୍ଗଳ mangal
ମଙ୍ଗୁଳି manguli
ମାଣିକ manik
ମଞ୍ଜୁ manju
ମଞ୍ଜୁଳତା manjulata
ମନୋଜ manoj manoja
ମନୋରଞ୍ଜନ manoranjan
ମୀନା mina meena
ମିନତି minati
ମିନୁ minu
ମିତା mita
ମୁକୁନ୍ଦ mukunda mukund
ମୁରଲୀ murali
ମୁରଲୀଧର muralidhar
ନବ naba
ନବୀନ nabin naveen navin
ନବକିଶୋର nabakishore nabakishor
ନଳିନୀ nalini
ନରେନ୍ଦ୍ର narendra
ନରେଶ naresh
ନରସିଂହ narasingha narasingh narsingh
ନଟବର natabar natabara
ନିମାଇଁ nimai
ନିରଞ୍ଜନ niranjan niranjana
ନିର୍ମଳ nirmal
ନିତ୍ୟାନନ୍ଦ nityananda
ନୃସିଂହ nrusingha nrusinha
ପବିତ୍ର pabitra
ପଦ୍ମ padma
ପଦ୍ମନାଭ padmanabha padmanav padmanabh
ପଞ୍ଚାନନ panchanan panchanana
ପାର୍ବତୀ parbati parvati
ପରମାନନ୍ଦ paramananda
ପରେଶ paresh
ପରଶୁରାମ parsuram parshuram parasuram
ପୀତାମ୍ବର pitambar pitambara
ପିତବାସ pitabas pitabash
ପ୍ରବୀର prabir
ପ୍ରଭାକର prabhakar prabhakara
ପ୍ରଭାତ prabhat prabhata
ପ୍ରଦୀପ pradeep pradip
ପ୍ରଦୀପ୍ତ pradipta
ପ୍ରଫୁଲ୍ଲ prafulla praful
ପ୍ରହଲ୍ଲାଦ prahallad prahlad prahalad
ପ୍ରକାଶ prakash
ପ୍ରମୋଦ pramod
ପ୍ରମିଳା pramila
ପ୍ରଣବ pranab
ପ୍ରାଣକୃଷ୍ଣ pranakrushna
ପ୍ରଶାନ୍ତ prasanta prashant prashanta prasant
ପ୍ରତାପ pratap
ପ୍ରତିମା pratima
ପ୍ରିୟ priya
ପ୍ରିୟଙ୍କା priyanka
ପୁରୁଷୋତ୍ତମ purusottam purushottam purusottama
ପୂର୍ଣ୍ଣ purna
ପୂର୍ଣ୍ଣଚନ୍ଦ୍ର purnachandra
ପୁଷ୍ପ puspa pushpa
ପୁଷ୍ପଲତା puspalata pushpalata
ରାଧା radha
ରାଧାକାନ୍ତ radhakanta
ରାଧେଶ୍ୟାମ radheshyam radhesyam
ରଘୁନାଥ raghunath
ରାହୁଲ rahul
ରାଜ raj
ରାଜା raja
ରାଜୀବ rajib rajeev rajiv
ରାଜେନ୍ଦ୍ର rajendra
ରାଜେଶ rajesh
ରଜନୀ rajani
ରାଜକିଶୋର rajkishore rajakishore rajkishor
ରାଜୁ raju
ରାମ ram rama
ରାମଚନ୍ଦ୍ର ramachandra ramchandra
ରମାକାନ୍ତ ramakanta ramakant
ରମେଶ ramesh
ରଞ୍ଜିତା ranjita
ରଞ୍ଜିତ ranjit ranjeet
ରଶ୍ମି rashmi rasmi
ରସାନନ୍ଦ rasananda
ରତ୍ନାକର ratnakar ratnakara
ରବି rabi ravi
ରବୀନ୍ଦ୍ର rabindra ravindra
ରୀନା rina reena
ରୀତା rita
ଋଷି rushi
ସବିତା sabita savita
ସାବିତ୍ରୀ sabitri savitri
ସଚ୍ଚିଦାନନ୍ଦ sachidananda sachchidananda
ସହଦେବ sahadev sahadeb
ଶଙ୍କର sankar shankar sankara
ସନାତନ sanatan sanatana
ସନ୍ଧ୍ୟା sandhya
ସନ୍ତୋଷ santosh santosha
ସଞ୍ଜୀବ sanjib sanjeev sanjiv
ସଞ୍ଜୁକ୍ତା sanjukta
ଶରତ sarat sharat
ସରସ୍ୱତୀ saraswati saraswoti
ସରୋଜ saroj
ସରୋଜିନୀ sarojini
ଶଶୀ sasi shashi
ସତ୍ୟ satya
ସତ୍ୟବାନ satyaban
ସୌମ୍ୟ soumya
ସୌଭାଗ୍ୟ soubhagya saubhagya
ଶାନ୍ତି santi shanti
ଶାନ୍ତିଲତା santilata shantilata
ଶିବ siba shiva shiba siva
ଶିବାନୀ sibani shibani
ସୀମା sima seema
ସୀତା sita
ସୀତାରାମ sitaram
ସ୍ମିତା smita
ସ୍ନେହଲତା snehalata
ସୋମନାଥ somanath somnath
ଶ୍ରୀଧର sridhar shridhar
ଶ୍ରୀକାନ୍ତ srikanta srikant shrikant shrikanta
ଶ୍ରୀନିବାସ srinibas srinivas
ଶ୍ୟାମ shyam syam shyama
ଶ୍ୟାମସୁନ୍ଦର shyamsundar shyamasundar syamsundar syamasundar
ସୁବାସ subas subash subhas subhash
ସୁବ୍ରତ subrat subrata
ସୁଦର୍ଶନ sudarsan sudarshan sudarsana
ସୁଧାକର sudhakar sudhakara
ସୁଧୀର sudhir
ସୁଜାତା sujata
ସୁଜିତ sujit
ସୁକାନ୍ତ sukanta sukant
ସୁକୁମାର sukumar
ସୁଲୋଚନା sulochana
ସୁମନ୍ତ sumanta sumant
ସୁମତି sumati
ସୁମିତ୍ରା sumitra
ସୁନୀତା sunita suneeta
ସୁନ୍ଦର sundar sundara
ସୁନାକର sunakar
ସୁରମା surama
ସୁରେନ୍ଦ୍ର surendra
ସୁରେଶ suresh
ସୂର୍ଯ୍ୟ surya
ସୂର୍ଯ୍ୟକାନ୍ତ suryakanta suryakant
ସୁଶାନ୍ତ susanta sushant sushanta susant
ସୁଶୀଲ susil sushil
ସୁଶୀଳା susila sushila
ସ୍ୱପ୍ନା swapna
ସ୍ୱର୍ଣ୍ଣ swarna
ସ୍ୱର୍ଣ୍ଣଲତା swarnalata
ତପନ tapan
ତପସ୍ୱିନୀ tapaswini
ତ୍ରିଲୋଚନ trilochan
ତୁଳସୀ tulasi tulsi
ଉଦୟ uday udaya
ଉଦୟନାଥ udayanath udaynath
ଉମା uma
ଉମାକାନ୍ତ umakanta umakant
ଉମେଶ umesh
ଉପେନ୍ଦ୍ର upendra
ଊଷା usha
ବିଦେଶୀ bideshi
ଯାଦବ yadav jadav jadab
ଯଶୋଦା jasoda jashoda yashoda
ଯମୁନା jamuna yamuna
ଝୁନୁ jhunu
ଭବାନୀ bhabani
ଭବାନୀଶଙ୍କର bhabanisankar bhabanishankar
କାଳିଆ kalia
ଅବଦୁଲ abdul
ଈଶ୍ୱର iswar ishwar
ଟୁକୁନା tukuna
କୁନି kuni
କୁନା kuna
`);
// Places, and words in the name of a milk centre
add(`
ପୁର pur
ଗାଁ gaon
ନଗର nagar
ଭଦ୍ରକ bhadrak
ବାସୁଦେବପୁର basudevpur basudebpur
ମିର୍ଜାପୁର mirjapur mirzapur
କମରଗାଁ kamargan kamargaon
ଓଡ଼ିଶା odisha orissa
ଡେରି dairy diary
ଫାର୍ମ farm farms
କ୍ଷୀର milk
ସଂଗ୍ରହ collection
କେନ୍ଦ୍ର centre center
ମୋର my
କ୍ୟାନ can
ଶ୍ରୀ shri shree sri
ଆଣ୍ଡ and
ମୁଖ୍ୟ main
`);
const INITIALS = { a: 'ଏ', b: 'ବି', c: 'ସି', d: 'ଡି', e: 'ଇ', f: 'ଏଫ୍', g: 'ଜି', h: 'ଏଚ୍', i: 'ଆଇ', j: 'ଜେ', k: 'କେ', l: 'ଏଲ୍', m: 'ଏମ୍', n: 'ଏନ୍', o: 'ଓ', p: 'ପି', q: 'କ୍ୟୁ', r: 'ଆର୍', s: 'ଏସ୍', t: 'ଟି', u: 'ୟୁ', v: 'ଭି', w: 'ଡବ୍ଲ୍ୟୁ', x: 'ଏକ୍ସ', y: 'ୱାଇ', z: 'ଜେଡ୍' };

// ---------- by sound ----------
const CONS = { ksh: 'କ୍ଷ', chh: 'ଛ', kh: 'ଖ', gh: 'ଘ', ch: 'ଚ', jh: 'ଝ', th: 'ଥ', dh: 'ଧ', ph: 'ଫ', bh: 'ଭ', sh: 'ଶ', ck: 'କ', gy: 'ଜ୍ଞ',
  k: 'କ', g: 'ଗ', c: 'କ', j: 'ଜ', t: 'ତ', d: 'ଦ', n: 'ନ', p: 'ପ', b: 'ବ', m: 'ମ', y: 'ୟ', r: 'ର', l: 'ଲ', v: 'ଭ', w: 'ୱ', s: 'ସ', h: 'ହ', f: 'ଫ', z: 'ଜ', q: 'କ', x: 'କ୍ସ' };
const VOWELS = { aa: ['ଆ', 'ା'], ai: ['ଐ', 'ୈ'], au: ['ଔ', 'ୌ'], ou: ['ଔ', 'ୌ'], ee: ['ଈ', 'ୀ'], ii: ['ଈ', 'ୀ'], oo: ['ଊ', 'ୂ'], uu: ['ଊ', 'ୂ'],
  a: ['ଅ', ''], i: ['ଇ', 'ି'], u: ['ଉ', 'ୁ'], e: ['ଏ', 'େ'], o: ['ଓ', 'ୋ'] };
const NASAL = { k: 'ଙ', g: 'ଙ', c: 'ଞ', j: 'ଞ' };

function bySound(name) {
  // Usual endings: Tikeswar, Gyanendra, Tripathy.
  const ending = [['eshwar', 'େଶ୍ୱର'], ['eswar', 'େଶ୍ୱର'], ['endra', 'େନ୍ଦ୍ର'], ['y', 'ୀ']].find(([e]) => new RegExp(`[^aeiou]${e}$`).test(name));
  const word = ending ? name.slice(0, -ending[0].length) : name;
  const parts = []; // [type, text, latin]
  for (let i = 0; i < word.length;) {
    const c = [3, 2, 1].map((n) => word.slice(i, i + n)).find((s) => CONS[s]);
    const v = [2, 1].map((n) => word.slice(i, i + n)).find((s) => VOWELS[s]);
    const s = c || v;
    if (!s) return null; // not an English letter
    parts.push([c ? 'c' : 'v', s]);
    i += s.length;
  }
  let out = '';
  parts.forEach(([type, s], i) => {
    const prev = parts[i - 1], next = parts[i + 1];
    const last = i === parts.length - 1;
    if (type === 'v') {
      const afterCons = prev?.[0] === 'c';
      if (s === 'a' && last && afterCons) out += 'ା'; // Behera, Jena
      else out += s === 'a' && prev?.[0] === 'v' ? 'ଆ' : VOWELS[s][afterCons ? 1 : 0];
      return;
    }
    let letter = CONS[s];
    // Two consonants join when they are said together: nd, st, pr, tt ... otherwise the "a" between them is only unwritten.
    const joins = next?.[0] === 'c' && (['r', 'y', 'w'].includes(next[1]) || s === next[1] || ['n', 'm', 's', 'sh'].includes(s) || i === 0);
    if (s === 'n' && joins && NASAL[next[1][0]]) letter = NASAL[next[1][0]];
    out += letter + (joins ? '୍' : '');
  });
  return out + (ending ? ending[1] : '');
}

function oneWord(w) {
  if (WORDS[w]) return WORDS[w];
  // Joined names such as Ramprasad or Laxmikanta.
  for (let i = w.length - 3; i >= 3; i--) {
    const a = WORDS[w.slice(0, i)], b = WORDS[w.slice(i)];
    if (a && b) return a + b;
  }
  return bySound(w);
}

export function odiaName(name) {
  return String(name || '').trim().split(/\s+/).map((part) => part.split(/([.\-/(),]+)/).map((w) => {
    const x = w.toLowerCase();
    if (/^[a-z]$/.test(x)) return INITIALS[x];
    return /^[a-z]+$/.test(x) ? oneWord(x) ?? w : w;
  }).join('')).join(' ');
}

// Any short text in Odia, such as a village, "C1" or "Sample Dairy 2": words by sound, and numbers in Odia digits.
export const odiaDigits = (v) => String(v ?? '').replace(/[0-9]/g, (d) => '୦୧୨୩୪୫୬୭୮୯'[d]);
// Back to 0-9, for what is searched and saved.
export const plainDigits = (v) => String(v ?? '').replace(/[୦-୯]/g, (d) => '୦୧୨୩୪୫୬୭୮୯'.indexOf(d));
export const odiaText = (v) => odiaDigits(String(v ?? '').replace(/[a-z]+/gi, (w) => odiaName(w)));

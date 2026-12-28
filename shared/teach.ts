/**
 * "Teach NEXUS": NEXUS explains a topic, then the student teaches it back and he plays the pupil. This file holds the lesson,
 * and the rules that decide what has really been explained. The AI may judge, but a point only counts when the student's own
 * words are there to show it (settle). Shared by the browser and the server. Pure; tested.
 */
import { z } from 'zod';

export interface Point {
  id: string; /** what he has understood, as it stands in his notebook */ text: string; /** what he asks when it is missing: English, and Hinglish */ ask: string; askHi: string;
  /** every group must be met for a point to count without an AI; at least one must be met before an AI's yes is believed */
  terms: RegExp[]; /** a well-known mistake, and what he says to it */ trap?: { re: RegExp; say: string; sayHi: string };
}
export interface Topic { id: string; title: string; short: string; board: string; points: Point[] }
export interface Chapter { id: string; title: string; className: string; source: { title: string; url: string }; topics: Topic[] }

/** whole words in Latin letters, or a piece of Devanagari */
const t = (latin: string, hindi = '') => new RegExp(`(?<![a-z])(?:${latin})${hindi ? `|${hindi}` : ''}`, 'i');
const p = (id: string, text: string, ask: string, askHi: string, terms: RegExp[], trap?: Point['trap']): Point => ({ id, text, ask, askHi, terms, ...(trap ? { trap } : {}) });
const O2 = t('oxygen|o2|ox[iy]gen', 'ऑक्सीजन|आक्सीजन'), CO2 = t('carbon ?di ?oxide|co2|carbondioxide', 'कार्बन'), BLOOD = t('blood|khoon|khun|rakt', 'खून|रक्त|ख़ून'), WATER = t('water|paani|pani|h2o|jal', 'पानी|जल'), ENERGY = t('energy|urja|oorja|taakat|taqat|atp', 'ऊर्जा|ताकत'), FOOD = t('food|khana|khaana|bhojan|glucose|sugar|starch|carbohydrate', 'खाना|भोजन|ग्लूकोज|शर्करा');

export const LIFE_PROCESSES: Chapter = {
  id: 'life-processes', title: 'Life Processes', className: 'Class 10 Science', source: { title: 'NCERT Science, Class 10, Chapter 5: Life Processes', url: 'https://ncert.nic.in/textbook.php?jesc1=5-13' },
  topics: [
    {
      id: 'photosynthesis', title: 'How plants make food', short: 'Photosynthesis',
      board: `# How Plants Make Food
A plant cooks its own food. This is called **photosynthesis**.
## What goes in
- **Carbon dioxide** from the air, through tiny leaf pores called **stomata**
- **Water**, brought up by the roots
- **Sunlight**, caught by the green **chlorophyll**
## What happens
1. Chlorophyll absorbs light energy
2. Light energy becomes chemical energy, and water splits into hydrogen and oxygen
3. Carbon dioxide is turned into glucose
= 6CO_2 + 12H_2O → C_6H_12O_6 + 6O_2 + 6H_2O
## What comes out
- **Glucose**, the plant's food. What is left over is stored as **starch**
- **Oxygen**, given out through the stomata
> The food is made in the leaf. It is not sucked up from the soil.`,
      points: [
        p('raw', 'Plants need carbon dioxide and water.', 'What does the plant cook with? What are the ingredients?', 'Plant khana kis cheez se banata hai? Ingredients kya hain?', [CO2, WATER], { re: /(?:food|khana|bhojan)[^.?!]{0,30}(?:from|se)[^.?!]{0,12}(?:soil|mitti)|(?:soil|mitti)[^.?!]{0,12}(?:se|gives?)[^.?!]{0,20}(?:food|khana|bhojan)/i, say: 'Wait, the food comes from the soil? I thought the leaf makes it. What does the leaf use?', sayHi: 'Ruko, khana mitti se aata hai? Mujhe laga patti banati hai. Patti kya use karti hai?' }),
        p('light', 'Chlorophyll catches the energy of sunlight.', 'But why are leaves green? Does the green part do anything?', 'Par patte hare kyun hote hain? Hara hissa kuch karta hai?', [t('chloroph?yl+|chloroplast|green|hara|hare', 'क्लोरोफिल|हरा|हरे|पर्णहरित'), t('sun ?light|light|sun|dhoop|dhup|roshni|suraj|prakash', 'धूप|रोशनी|सूरज|सूर्य|प्रकाश')]),
        p('stomata', 'Gases go in and out through stomata.', 'A leaf has no nose! How does the gas get inside?', 'Patti ki naak toh hoti nahi! Gas andar kaise jaati hai?', [t('stoma(?:ta)?|pores?|holes?|chhed|ched', 'रंध्र|स्टोमेटा|छेद')]),
        p('out', 'It makes glucose, and oxygen comes out.', 'So what comes out when the cooking is done?', 'Toh khana banne ke baad kya nikalta hai?', [t('glucose|sugar|carbohydrate|food|khana|bhojan', 'ग्लूकोज|शर्करा|भोजन|खाना'), O2], { re: /(?:gives?|releases?|nikal\w*|chhod\w*)[^.?!]{0,12}carbon ?di ?oxide[^.?!]{0,30}photosynthesis|photosynthesis[^.?!]{0,30}(?:gives?|releases?)[^.?!]{0,10}carbon ?di ?oxide/i, say: 'Hmm, carbon dioxide comes out? Didn’t the plant take that in to make food?', sayHi: 'Hmm, carbon dioxide bahar aati hai? Woh toh plant andar leta hai na?' }),
        p('store', 'Extra food is stored as starch.', 'What if the plant makes too much food? Does it throw it away?', 'Agar plant zyada khana bana le toh? Phenk deta hai?', [t('starch|store[sd]?|storage|jama', 'स्टार्च|मंड|मण्ड|जमा')]),
      ],
    },
    {
      id: 'digestion', title: 'How we digest food', short: 'Digestion',
      board: `# How We Digest Food
Food is too big to enter the blood. **Digestion** breaks it into small, soluble pieces.
## The journey
1. **Mouth**: teeth crush the food. Saliva has **salivary amylase**, which breaks starch into sugar
2. **Food pipe**: its muscles squeeze the food down. This is **peristalsis**
3. **Stomach**: **hydrochloric acid** makes it acidic, so that **pepsin** can digest protein. **Mucus** protects the stomach wall
4. **Small intestine**: **bile** from the liver breaks fat into tiny drops. Juices from the pancreas and the intestine finish the job
5. **Large intestine**: water is taken back
## How it gets into the blood
- The small intestine is lined with finger-like **villi**
- They give it a huge surface, full of blood vessels
> Digestion ends in the small intestine, not in the stomach.`,
      points: [
        p('mouth', 'Saliva starts to digest starch in the mouth.', 'Why does roti taste sweet if I chew it for long?', 'Roti ko der tak chabao toh meethi kyun lagti hai?', [t('saliva|salivary|amylase|laar|spit|thook', 'लार|एमाइलेज|एमिलेस'), t('starch|sugar|mouth|muh|munh|sweet|meeth\\w*', 'स्टार्च|मंड|मुँह|मुंह|शर्करा|मीठ')]),
        p('stomach', 'In the stomach, acid helps pepsin digest protein.', 'What is the acid in my stomach for?', 'Mere pet mein acid kis kaam ka hai?', [t('acid|hcl|hydrochloric|pepsin', 'अम्ल|एसिड|पेप्सिन'), t('protein|pepsin|germs?|bacteria', 'प्रोटीन|पेप्सिन')], { re: /(?:digestion|pachan|pachna)[^.?!]{0,30}(?:ends?|finish\w*|complete\w*|khatam|poora|pura)[^.?!]{0,16}(?:stomach|pet\b)|(?:stomach|pet)[^.?!]{0,16}(?:mein|me)[^.?!]{0,16}(?:poora|pura|complete)/i, say: 'So it is all finished in the stomach? Then why do we have such a long intestine?', sayHi: 'Toh sab pet mein hi khatam? Phir itni lambi aant kis liye hai?' }),
        p('bile', 'Bile from the liver breaks fat into small drops.', 'Oil and water don’t mix. So how does ghee get digested?', 'Tel aur paani milte nahi. Toh ghee kaise pachta hai?', [t('bile|liver|pitt?a?|jigar', 'पित्त|यकृत|जिगर'), t('fats?|oil|ghee|vasa|lipid|globules?|drops?', 'वसा|घी|तेल')]),
        p('villi', 'Villi in the small intestine pass food into the blood.', 'The food is tiny now. How does it get into my blood?', 'Khana ab chhota ho gaya. Khoon mein kaise jaata hai?', [t('vill?i|finger|surface|absor\\w+|small intestine|choti aant|chhoti aant', 'विली|दीर्घरोम|अवशोष|छोटी आंत|क्षुद्रांत्र'), BLOOD]),
        p('large', 'The large intestine takes back water.', 'And what does the large intestine do? Just storage?', 'Aur badi aant kya karti hai? Sirf store?', [t('large intestine|big intestine|badi aant|colon', 'बड़ी आंत|बृहद्रांत्र|बृहदांत्र'), WATER]),
      ],
    },
    {
      id: 'respiration', title: 'How cells get energy', short: 'Respiration',
      board: `# How Cells Get Energy
**Respiration** happens inside every living cell. Glucose is broken down and its energy is set free.
## The first step
- Glucose (6 carbons) becomes **pyruvate** (3 carbons), in the **cytoplasm**
## Then there are three ways
1. **With oxygen**, in the **mitochondria**: carbon dioxide + water + a lot of energy
2. **Without oxygen, in yeast**: ethanol + carbon dioxide + little energy
3. **Too little oxygen, in our muscles**: **lactic acid** + little energy. That is why hard running gives cramps
## Where the energy goes
- It is stored in small packets called **ATP**
- The cell spends ATP on all its work
> Breathing moves air. Respiration sets energy free inside the cells. They are not the same.`,
      points: [
        p('what', 'Respiration breaks down glucose to set energy free.', 'Isn’t respiration just breathing?', 'Respiration matlab saans lena hi hai na?', [FOOD, ENERGY], { re: /respiration\s+(?:is|means|matlab|ka matlab|yaani)\s+(?:just |only |sirf |the )?(?:breathing|saans|inhal\w+)|(?:breathing|saans lena)\s+(?:is|hi|ko)\s+(?:the same as )?respiration/i, say: 'But if respiration is only breathing, how does a cell deep in my foot get energy?', sayHi: 'Par agar respiration sirf saans lena hai, toh mere pair ke cell ko energy kaise milti hai?' }),
        p('pyruvate', 'First, glucose becomes pyruvate in the cytoplasm.', 'What is the very first thing that happens to glucose?', 'Glucose ke saath sabse pehle kya hota hai?', [t('pyruv\\w+|pyruvic', 'पायरुवेट|पाइरुवेट|पायरूवेट'), t('cytoplasm|glucose|first|pehle|sabse', 'कोशिकाद्रव्य|कोशिका द्रव्य|ग्लूकोज|पहले')]),
        p('aerobic', 'With oxygen, mitochondria make lots of energy.', 'Where in the cell is oxygen used? Is there a special place?', 'Cell mein oxygen kahan use hoti hai? Koi khaas jagah?', [t('mitochondri\\w+', 'माइटोकॉन्ड्रिया|माइटोकोंड्रिया|सूत्रकणिका'), t('oxygen|o2|energy|urja|atp', 'ऑक्सीजन|ऊर्जा')]),
        p('cramps', 'With too little oxygen, muscles make lactic acid.', 'Why do my legs hurt when I run very fast?', 'Bahut tez daudne par pair mein dard kyun hota hai?', [t('lactic|lactate', 'लैक्टिक|लेक्टिक')]),
        p('yeast', 'Yeast makes ethanol and carbon dioxide without oxygen.', 'Can anything live without oxygen? How?', 'Kya koi bina oxygen ke ji sakta hai? Kaise?', [t('yeast|khameer', 'यीस्ट|खमीर'), t('ethanol|alcohol|co2|carbon', 'इथेनॉल|एथेनॉल|अल्कोहल|कार्बन')]),
        p('atp', 'The energy is stored as ATP.', 'The cell doesn’t use all the energy at once, right? Where is it kept?', 'Cell saari energy ek saath toh use nahi karta? Rakhta kahan hai?', [t('atp|adenosine', 'एटीपी|ए\\.?टी\\.?पी')]),
      ],
    },
    {
      id: 'breathing', title: 'How we breathe', short: 'Breathing',
      board: `# How We Breathe
Our cells need oxygen and must get rid of carbon dioxide. The lungs do the exchange.
## The way in
1. **Nostrils**: hair and mucus catch the dust
2. **Windpipe**: rings of **cartilage** keep it open
3. **Bronchi**, then smaller and smaller tubes
4. **Alveoli**: tiny balloons at the end
## At the alveoli
- Their walls are very thin and covered with blood vessels
- Millions of them make a huge surface
- **Oxygen** goes into the blood, **carbon dioxide** comes out
## How the air moves
- We lift our **ribs** and flatten the **diaphragm**
- The chest gets bigger, so air is pulled in
## Who carries the oxygen
- **Haemoglobin** in the red blood cells
> The chest does not get bigger because air comes in. Air comes in because the chest gets bigger.`,
      points: [
        p('path', 'Air goes from the nose down the windpipe to the lungs.', 'Which way does the air travel after my nose?', 'Naak ke baad hawa kis raaste se jaati hai?', [t('wind ?pipe|trachea|bronch\\w+|saans ki nali|shwas nali', 'श्वासनली|श्वास नली|श्वसनी|साँस की नली'), t('lungs?|nose|nostrils?|naak|phe[fp]h?d\\w*|bronch\\w+|alveol\\w+', 'फेफड़|नाक|नासा|श्वसनी|कूपिका')]),
        p('alveoli', 'Alveoli are tiny balloons with thin walls and many blood vessels.', 'Why so many tiny balloons? Why not one big bag?', 'Itne saare chhote gubbare kyun? Ek bada thaila kyun nahi?', [t('alveol\\w+|balloons?|gubb?ar\\w*|air sacs?', 'कूपिका|एल्वियोलाई|वायुकोष|गुब्बार'), t('surface|area|thin|patl\\w+|blood|capillar\\w+|vessels?|khoon', 'सतह|क्षेत्र|पतल|रक्त|खून|केशिका')]),
        p('exchange', 'Oxygen goes into the blood and carbon dioxide comes out.', 'What is swapped there? Who gives what to whom?', 'Wahan kya badla jaata hai? Kaun kisko kya deta hai?', [O2, CO2]),
        p('ribs', 'The chest gets bigger, and that pulls the air in.', 'Do my lungs have muscles? What pulls the air in?', 'Kya phephdon mein muscles hoti hain? Hawa ko kaun kheenchta hai?', [t('ribs?|diaphragm|chest|pasli\\w*|seena|chhati', 'पसली|पसलि|डायाफ्राम|मध्यपट|सीना|छाती'), t('big\\w*|expand\\w*|lift\\w*|flat\\w*|larg\\w+|increas\\w+|up|bada|badi|phail\\w*|volume', 'बड़|फैल|ऊपर|चपट|आयतन')], { re: /(?:lungs?|phe[fp]h?d\w*)[^.?!]{0,16}(?:muscles?)[^.?!]{0,20}(?:pull|kheench|expand)/i, say: 'The lungs pull by themselves? But I read that they have no muscles. So who does the work?', sayHi: 'Phephde khud kheenchte hain? Par unme muscles nahi hoti. Toh kaam kaun karta hai?' }),
        p('haemoglobin', 'Haemoglobin in red blood cells carries oxygen.', 'Does oxygen just float in the blood?', 'Kya oxygen khoon mein bas tairti hai?', [t('ha?emoglobin|hemoglobin|hb|red blood|rbc|laal rakt', 'हीमोग्लोबिन|लाल रक्त|आरबीसी'), t('oxygen|o2|carr\\w+|le ja\\w*', 'ऑक्सीजन|ले जा')]),
      ],
    },
    {
      id: 'heart', title: 'How blood goes round', short: 'The heart',
      board: `# How Blood Goes Round
The heart is a pump of muscle, as big as your fist, with **four chambers**.
## The two sides
- **Right side**: gets blood with little oxygen from the body and pumps it to the **lungs**
- **Left side**: gets blood full of oxygen from the lungs and pumps it to the **whole body**
- A wall between them keeps the two from mixing
## Double circulation
1. Body → right side → lungs
2. Lungs → left side → body
- In one full round, blood passes through the heart **twice**
## The pipes
- **Arteries** carry blood away from the heart. The pressure is high, so the walls are thick
- **Veins** bring it back. They have **valves**, so that it cannot flow backwards
- **Capillaries** are one cell thick. The exchange happens here
> Upper chambers (atria) receive. Lower chambers (ventricles) pump, so their walls are thicker.`,
      points: [
        p('right', 'The right side sends blood to the lungs.', 'Where does the right side of the heart send the blood?', 'Dil ka right side khoon kahan bhejta hai?', [t('right|daaya\\w*|daayi\\w*|dahin\\w*', 'दाय|दाहिन|राइट'), t('lungs?|phe[fp]h?d\\w*', 'फेफड़|फुफ्फुस')], { re: /right (?:side|ventricle|part)?[^.?!]{0,20}(?:pumps?|sends?|bhej\w*)[^.?!]{0,20}(?:whole body|to the body|body ko|poor[ei] (?:body|sharir))/i, say: 'The right side feeds the whole body? Then when does the blood pick up oxygen?', sayHi: 'Right side poori body ko deta hai? Phir khoon oxygen kab leta hai?' }),
        p('left', 'The left side sends oxygen-rich blood to the body.', 'And who sends blood to my toes?', 'Aur mere pairon tak khoon kaun bhejta hai?', [t('left|baaya\\w*|baayi\\w*|bayi\\w*', 'बाय|बाई|लेफ्ट'), t('body|sharir|shareer|organs?|oxygen\\w*', 'शरीर|अंग|ऑक्सीजन')]),
        p('double', 'Blood passes through the heart twice in one round.', 'Why is it called DOUBLE circulation?', 'Isse DOUBLE circulation kyun kehte hain?', [t('twice|two times|2 times|do baar|dobara', 'दो बार')]),
        p('apart', 'The two kinds of blood are kept apart.', 'Why does the heart need a wall in the middle?', 'Dil ke beech mein deewar kyun chahiye?', [t('mix\\w*|separate\\w*|apart|wall|septum|alag|deewar|milt\\w*|mil', 'अलग|मिल|दीवार|पट'), t('blood|oxygen\\w*|deoxygen\\w*|khoon', 'रक्त|खून|ऑक्सीजन')]),
        p('pipes', 'Arteries carry blood away; veins bring it back and have valves.', 'Arteries and veins both carry blood. So what is the difference?', 'Artery aur vein dono khoon le jaate hain. Phir farak kya hai?', [t('arter\\w+|dhamni\\w*', 'धमनी|धमनि|आर्टरी'), t('veins?|shira\\w*', 'शिरा|वेन'), t('away|back|valves?|thick\\w*|thin\\w*|pressure|door|wapas|vapas|mot[iae]|from the heart|to the heart', 'दूर|वापस|वाल्व|मोटी|कपाट')]),
      ],
    },
    {
      id: 'plant-transport', title: 'How plants move water and food', short: 'Xylem and phloem',
      board: `# How Plants Move Water and Food
A plant has no heart, but it has two sets of pipes.
## Xylem: water going up
- Carries **water and minerals** from the roots to the leaves
- By day, water evaporates from the leaves. This is **transpiration**
- That pulls the water up, like drinking through a straw
- At night, **root pressure** helps to push it
## Phloem: food going everywhere
- Carries **sugar** from the leaves to every part. This is **translocation**
- It moves **both up and down**
- It needs **energy** (ATP)
## Side by side
- Xylem: one way, upwards
- Phloem: both ways, and it costs energy
> Transpiration also cools the plant.`,
      points: [
        p('xylem', 'Xylem carries water and minerals up from the roots.', 'Which pipe brings the water up?', 'Paani upar kaunsa pipe laata hai?', [t('xylem|zylem', 'जाइलम|ज़ाइलम|दारु'), WATER], { re: /xylem[^.?!]{0,25}(?:carr\w+|le ja\w*|transports?|brings?)[^.?!]{0,12}(?:food|sugar|glucose|khana)|phloem[^.?!]{0,25}(?:carr\w+|le ja\w*|transports?|brings?)[^.?!]{0,12}(?:water|paani|pani)/i, say: 'Hold on, I mixed those two up as well. Which one is for water, and which one for food?', sayHi: 'Ek minute, main bhi in dono mein confuse hota hoon. Paani kaun aur khana kaun le jaata hai?' }),
        p('pull', 'Transpiration pulls the water up.', 'There is no pump! How does water climb a 30-metre tree?', 'Pump toh hai nahi! Paani 30 metre ke ped par kaise chadhta hai?', [t('transpir\\w+|evaporat\\w+|vashp\\w*|bhaap', 'वाष्पोत्सर्जन|वाष्प|भाप'), t('pull\\w*|up|suck\\w*|suction|kheench\\w*|upar|leaves|leaf|patt\\w+', 'खींच|ऊपर|पत्त|चूषण')]),
        p('phloem', 'Phloem carries food from the leaves to every part.', 'The leaf makes the food. How does the root get to eat?', 'Khana patti banati hai. Jad ko kaise milta hai?', [t('phloem|floem', 'फ्लोएम|पोषवाह'), t('food|sugar|glucose|sucrose|khana|bhojan', 'भोजन|खाना|शर्करा|ग्लूकोज')]),
        p('ways', 'Phloem moves food both up and down.', 'Does the food only go down?', 'Kya khana sirf neeche jaata hai?', [t('both|two way|up and down|all direction\\w*|every direction|dono|upar neeche|har taraf|bidirectional', 'दोनों|ऊपर और नीचे|ऊपर-नीचे|हर दिशा')]),
        p('energy', 'Phloem needs energy to do it.', 'Does all this moving happen for free?', 'Yeh sab free mein hota hai kya?', [t('energy|atp|urja|oorja', 'ऊर्जा|एटीपी'), t('phloem|floem|food|sugar|khana|trans\\w+', 'फ्लोएम|भोजन|खाना|शर्करा')]),
      ],
    },
    {
      id: 'excretion', title: 'How the body removes waste', short: 'Excretion',
      board: `# How the Body Removes Waste
Cells make harmful waste, such as **urea**, which has nitrogen in it. Getting rid of it is **excretion**.
## Who does it
- Two **kidneys** filter the blood
- Each has about a million tiny filters called **nephrons**
## Inside a nephron
1. Blood is **filtered** into a cup, the Bowman's capsule
2. Useful things are taken back: **glucose, amino acids, salts and most of the water**
3. What is left is **urine**
## The way out
- Kidney → **ureter** → **bladder** → **urethra**
## Plants do it too
- They give out oxygen and extra water, and store some waste in leaves that fall off, or in gum and resin
> When kidneys fail, a machine can clean the blood. This is **dialysis**.`,
      points: [
        p('what', 'Excretion removes harmful waste such as urea.', 'What is this waste? Is it the same as undigested food?', 'Yeh waste kya hai? Kya yeh bina pacha khana hai?', [t('urea|uric|nitrogen\\w*|toxic|harmful|zehar\\w*', 'यूरिया|नाइट्रोजन|हानिकारक|ज़हर|जहर'), t('waste|remov\\w+|excret\\w+|bahar|nikal\\w*|utsarjan|kachra', 'अपशिष्ट|बाहर|निकाल|उत्सर्जन|कचरा')]),
        p('nephron', 'Nephrons in the kidneys filter the blood.', 'Blood goes into my kidney. What happens to it in there?', 'Khoon kidney mein jaata hai. Wahan uske saath kya hota hai?', [t('nephrons?|kidneys?|gurd\\w+', 'नेफ्रॉन|नेफ्रोन|वृक्क|गुर्दे|गुर्दा|किडनी'), t('filt\\w+|clean\\w*|strain\\w*|chh?an\\w*|saaf', 'छान|साफ|साफ़|निस्यंद|फिल्टर')]),
        p('back', 'Useful things like glucose and water are taken back.', 'The filter lets glucose through too! Do we lose all of it?', 'Filter se glucose bhi nikal jaata hai! Kya sab chala jaata hai?', [t('re-?absor\\w+|absor\\w+|taken? back|goes back|return\\w*|wapas|vapas', 'वापस|अवशोष|पुनः'), t('glucose|water|amino|salts?|useful|paani|pani|namak', 'ग्लूकोज|पानी|जल|अमीनो|लवण|उपयोगी')]),
        p('path', 'Urine goes from the kidney to the bladder and out.', 'Where does the urine go after the kidney?', 'Kidney ke baad urine kahan jaata hai?', [t('bladder|ureters?|mutrashay|mootrashay', 'मूत्राशय|मूत्रवाहिनी'), t('urine|urethra|out|bahar|ureters?|peshab|kidneys?', 'मूत्र|पेशाब|बाहर|गुर्दे|वृक्क')]),
        p('plants', 'Plants store some waste in leaves that fall off.', 'Plants have no toilet! What do they do?', 'Paudhon ke paas toilet nahi hai! Woh kya karte hain?', [t('plants?|paudh\\w*|ped|trees?', 'पौध|पेड़'), t('lea(?:f|ves)|gums?|resins?|patt\\w+|fall|gond|oxygen', 'पत्त|गोंद|रेजिन|राल|गिर|ऑक्सीजन')]),
      ],
    },
  ],
};
export const CHAPTERS: Chapter[] = [LIFE_PROCESSES];
export const topicById = (id: string): Topic | undefined => CHAPTERS.flatMap((c) => c.topics).find((x) => x.id === id);

/* ------------------------------------------------------------------ what counts as explained */
export type Verdict = 'clear' | 'partly' | 'wrong';
export interface Mark { id: string; verdict: Verdict; quote: string }
export const ListenRequestSchema = z.object({ topic: z.string().max(40), /** points still open */ open: z.array(z.string().max(30)).min(1).max(8), said: z.string().trim().min(1).max(1500), before: z.array(z.object({ who: z.enum(['student', 'nexus']), text: z.string().max(600) }).strict()).max(6).default([]) }).strict();
export type ListenRequest = z.infer<typeof ListenRequestSchema>;
export interface Heard { marks: Mark[]; reply: string; by: 'ai' | 'words' }

const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const wordsOf = (s: string) => flat(s).split(' ').filter(Boolean);
/** the student is reading the board back instead of explaining: most of the runs of four words come from it */
export function isCopied(said: string, topic: Topic): boolean {
  const w = wordsOf(said); if (w.length < 12) return false; const board = ` ${flat(topic.board.replace(/[*#>=]|^\d+\./gm, ' '))} `; let hit = 0; for (let i = 0; i + 4 <= w.length; i++) if (board.includes(` ${w.slice(i, i + 4).join(' ')} `)) hit++; return hit / (w.length - 3) > 0.6;
}
const DUNNO = /^\s*(?:i\s*(?:do ?n[o']?t|dont)\s*know|idk|no idea|pata nahi|nahi pata|mujhe nahi pata|kya|what|huh|ok(?:ay)?|yes|no|haan?|nahi|hmm+)\b[\s.?!]*$/i;
/** without an AI: by the words a right explanation needs. It can miss a good explanation in other words, and says so in the app. */
export function markByWords(topic: Topic, open: string[], said: string): Mark[] {
  if (DUNNO.test(said)) return []; const out: Mark[] = [];
  for (const pt of topic.points) {
    if (!open.includes(pt.id)) continue; const trap = pt.trap && pt.trap.re.exec(said); if (trap) { out.push({ id: pt.id, verdict: 'wrong', quote: trap[0] }); continue; }
    if (wordsOf(said).length < 3) continue; const hits = pt.terms.map((r) => r.exec(said)); const n = hits.filter(Boolean).length; if (n === pt.terms.length) out.push({ id: pt.id, verdict: 'clear', quote: hits[0]![0] }); else if (n) out.push({ id: pt.id, verdict: 'partly', quote: hits.find(Boolean)![0] });
  } return out;
}
/** What the AI says is checked: the quote must be the student's own words, and hold at least one word the point is about. */
export function settle(topic: Topic, open: string[], said: string, marks: Mark[]): Mark[] {
  const text = ` ${flat(said)} `, seen = new Set<string>(); const out: Mark[] = [];
  for (const m of marks) {
    const pt = topic.points.find((x) => x.id === m.id); if (!pt || !open.includes(m.id) || seen.has(m.id)) continue; const q = flat(m.quote); if (!q || !text.includes(` ${q} `)) continue; seen.add(m.id);
    if (m.verdict === 'clear' && (wordsOf(said).length < 2 || !pt.terms.some((r) => r.test(said)))) { out.push({ ...m, verdict: 'partly' }); continue; }
    out.push(m);
  } return out;
}
/** Hindi or Hinglish? then he answers in it too */
export const inHindi = (s: string) => /[\u0900-\u097F]/.test(s) || (s.match(/\b(?:hai|hain|hota|hoti|hote|kya|kyun|kaise|mein|nahi|aur|jaata|jata|jaati|karta|karti|karte|leta|leti|deta|deti|se|ko|ka|ki|ke|yeh|woh|toh)\b/gi)?.length ?? 0) >= 2;
/** what the pupil says when there is no AI to say it */
export function replyByWords(topic: Topic, open: string[], said: string, marks: Mark[]): string {
  const hi = inHindi(said), at = (id: string) => topic.points.find((x) => x.id === id)!; const wrong = marks.find((m) => m.verdict === 'wrong'); if (wrong) { const pt = at(wrong.id); return pt.trap ? (hi ? pt.trap.sayHi : pt.trap.say) : hi ? pt.askHi : pt.ask; }
  const clear = marks.filter((m) => m.verdict === 'clear').map((m) => at(m.id)), rest = topic.points.filter((x) => open.includes(x.id) && !clear.includes(x)); const part = marks.find((m) => m.verdict === 'partly'), next = part ? at(part.id) : rest[0];
  if (!next) return hi ? 'Ohh, ab sab samajh aa gaya! Tum toh achhe teacher ho.' : 'Ohh, now it all makes sense! You explained that really well.';
  const ask = hi ? next.askHi : next.ask; return clear.length ? (hi ? `Ohh, achha! Yeh samajh aa gaya. ${ask}` : `Ohh, I get that part now! ${ask}`) : part ? (hi ? `Thoda thoda samjha. ${ask}` : `I think I half get it. ${ask}`) : hi ? `Hmm, main confuse ho gaya. ${ask}` : `Hmm, you lost me. ${ask}`;
}

/* ------------------------------------------------------------------ what is kept, and when he asks again */
export interface PointState { /** explained by the student */ ok: boolean; /** how often it went wrong or needed help */ slips: number }
export interface TopicState { points: Record<string, PointState>; /** when all of it was understood (ms) */ doneAt?: number; /** how often it has been asked again */ round: number; /** the day on which he asks again, YYYY-MM-DD */ due?: string }
export type Progress = Record<string, TopicState>;
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const inDays = (d: Date, n: number) => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
/** the next day, then further and further apart */
export const GAPS = [1, 3, 7, 21];
export const freshTopic = (): TopicState => ({ points: {}, round: 0 });
export const meter = (tp: Topic, s?: TopicState) => tp.points.filter((x) => s?.points[x.id]?.ok).length / tp.points.length;
/** the topic to come back to today (the one that went worst first), and what he asks about it: the hardest point, or one that is still open */
export function dueToday(progress: Progress, now: Date): { topic: Topic; point: Point; why: 'slipped' | 'open' | 'again' } | null {
  const day = dayOf(now); const all = Object.entries(progress).flatMap(([id, s]) => {
    const tp = topicById(id); if (!tp || !s.due || s.due > day) return []; const slips = (x: Point) => s.points[x.id]?.slips ?? 0; const hard = [...tp.points].sort((x, y) => slips(y) - slips(x))[0]; const open = tp.points.find((x) => !s.points[x.id]?.ok);
    return [slips(hard) ? { topic: tp, point: hard, why: 'slipped' as const, n: slips(hard) } : open ? { topic: tp, point: open, why: 'open' as const, n: 0.5 } : { topic: tp, point: tp.points[s.round % tp.points.length], why: 'again' as const, n: 0 }];
  }); all.sort((x, y) => y.n - x.n); const first = all[0]; return first ? { topic: first.topic, point: first.point, why: first.why } : null;
}
const ProgressSchema = z.record(z.string().max(40), z.object({ points: z.record(z.string().max(30), z.object({ ok: z.boolean(), slips: z.number().int().min(0).max(999) })), doneAt: z.number().optional(), round: z.number().int().min(0).max(999), due: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional() }));
export const readProgress = (raw: unknown): Progress => { const r = ProgressSchema.safeParse(raw); return r.success ? r.data : {}; };

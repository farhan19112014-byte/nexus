/**
 * Requests in Hindi or Hinglish ("cricket par ek presentation banao", "iska rang neela karo"). Only the words that say
 * WHAT to do are turned into English, for the code that recognises requests; the user's own words still go to the AI.
 */
const S = '(?<![\\p{L}\\p{M}\\p{N}])', E = '(?![\\p{L}\\p{M}\\p{N}])';
const w = (words: string) => new RegExp(`${S}(?:${words})${E}`, 'giu');
const HOW = w('kaise|kese|kaisey|कैसे');
const ASK: [RegExp, string][] = [
  [w('bana(?:o|ao|do|de|dena|iye|iyega|na hai|ke do|kar do| do| de| dena| dijiye| dijiyega| sak(?:te|ti|ta) (?:ho|hai|hain))?|banaa? ?do|banwa ?do|bna ?do|bnao|tai?yy?ar (?:karo|kar ?do|kijiye)|chah?iye|बनाओ|बना दो|बना दे|बनाइए|बनाइये|बना दीजिए|बनाना है|बना सकते हो|तैयार करो|तैयार कर दो|चाहिए'), 'make'],
  [w('likho|likh ?do|likhiye|likh dijiye|लिखो|लिख दो|लिखिए|लिख दीजिए'), 'write'],
  [w('प्रेजेंटेशन|प्रेज़ेंटेशन|प्रस्तुति|पीपीटी'), 'presentation'], [w('स्लाइड|स्लाइड्स'), 'slides'], [w('पोस्टर'), 'poster'], [w('रिपोर्ट'), 'report'], [w('दस्तावेज़?|डॉक्यूमेंट'), 'document'], [w('पीडीएफ'), 'pdf'], [w('एक्सेल|स्प्रेडशीट'), 'spreadsheet'], [w('चिट्ठी|पत्र'), 'letter'],
];
/** the request with its asking words in English; unchanged when it holds none */
export function asEnglishAsk(text: string): string {
  if (HOW.test(text)) { HOW.lastIndex = 0; return text; }
  let t = text; for (const [r, to] of ASK) t = t.replace(r, to); return t;
}
const CHANGE: [RegExp, string][] = [
  [w('neela|neele|neeli|nila|नीला|नीले'), 'blue'], [w('laal|lal|लाल'), 'red'], [w('hara|hare|hari|हरा|हरे'), 'green'], [w('kaala|kala|kaale|kale|काला|काले'), 'black'], [w('safed|safaid|सफेद|सफ़ेद'), 'white'], [w('peela|peele|pila|पीला|पीले'), 'yellow'], [w('gulabi|गुलाबी'), 'pink'], [w('narangi|नारंगी'), 'orange'], [w('baingani|jamuni|बैंगनी'), 'purple'], [w('bhoora|bhura|भूरा'), 'brown'], [w('sunehra|sunehri|सुनहरा'), 'gold'],
  [w('rang|रंग'), 'colour'], [w('bada|bade|badi|बड़ा|बड़े'), 'bigger'], [w('chh?ota|chh?ote|chh?oti|छोटा|छोटे'), 'smaller'], [w('hatao|hata ?do|nikaa?lo|nikaal ?do|हटाओ|हटा दो'), 'remove'],
  [w('kar ?(?:do|de|dena|dijiye)|karo|kariye|kijiye|badlo|badal ?do|badaliye|कर दो|करो|बदलो|बदल दो|कीजिए'), 'change'], [w('jodo|jod ?do|daalo|daal ?do|dalo|जोड़ो|जोड़ दो|डालो'), 'add'],
  [w('aur|और'), 'and'], [w('iska|iski|iske|isko|ise|yeh|ye|इसका|इसकी|इसको|इसे'), 'it'], [w('ka|ki|ke|ko|mein|me|se|mai|का|की|के|को|में'), ' '],
];
/** a change in Hindi or Hinglish as an English instruction, or null when it is not one */
export function asEnglishChange(text: string): string | null {
  let t = text; const did = new Set<string>(); for (const [r, to] of CHANGE) t = t.replace(r, () => { did.add(to); return to; });
  if (!['change', 'remove', 'add'].some((x) => did.has(x))) return null;
  const verb = did.has('remove') ? 'remove' : did.has('add') ? 'add' : 'change';
  return `${verb} ${t.replace(new RegExp(`\\b${verb}\\b`, 'g'), ' ')}`.replace(/\s+/g, ' ').trim();
}

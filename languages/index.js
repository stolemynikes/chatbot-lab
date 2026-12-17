// The languages of the website besides Dutch and English (those are in safety/texts.js, chat/live.js and content/faq.js).
// One file per language. To add a language: copy a file, translate it, add it here, and add its labels,
// name and flag in public/widget.js. The test "every language is complete" tells what is missing.
//
// Parts of a file:
//   texts      - the fixed texts (same names as in safety/texts.js)
//   live       - the texts around the live chat with a colleague
//   faq        - the answers, per topic of content/faq.js; offerIntro, offerMore and more belong to the discount answer
//   words      - words the customer may use, per topic (only used when the chat is in that language)
//   safety     - words for the safety filter (always used, in every language)
// In words and safety: a word also matches longer words that start with it ("factur" = "facturen");
// a dot at the end means the word stops there. Accents do not matter. (a|b) and ? work as in a regex.
import bg from './bg.js';
import cs from './cs.js';
import da from './da.js';
import de from './de.js';
import el from './el.js';
import es from './es.js';
import et from './et.js';
import fi from './fi.js';
import fr from './fr.js';
import hr from './hr.js';
import hu from './hu.js';
import it from './it.js';
import pl from './pl.js';
import pt from './pt.js';
import ro from './ro.js';
import sk from './sk.js';
import sl from './sl.js';
import sv from './sv.js';

export const languages = { bg, cs, da, de, el, es, et, fi, fr, hr, hu, it, pl, pt, ro, sk, sl, sv };

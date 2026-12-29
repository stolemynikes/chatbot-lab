import { checkMessage, normalize, wordPattern } from '../safety/guard.js';
import { languages } from '../languages/index.js';
import { t } from '../safety/texts.js';
import { faq, faqAnswer } from '../content/faq.js';
import { findOrderNumber, findEmail, findOrder, findOffer, findProducts, productWords } from '../shopify/orders.js';

// Kasper's answers. Always the fixed texts and cards, never text written by AI.
// How the question is understood:
//   test mode   - keywords (free, no AI)
//   claude mode - Claude fills in a form (`understood`, see chat/interpreter.js); when Claude is not
//                 available or not sure, the keywords are used as before
//
// reply() returns: { text, followUp?, quickReplies?: [label], buttons?: [{ id, label }], contactOffer?: true,
//   contactTopic?: subject for the contact form (see `subjects` in safety/texts.js), openContactForm?: true }
// followUp is a second message ("anything else?") shown after a finished answer.

const orderWords = /\b(bestelling|bestellingen|order|orders|zending|pakket|pakketje|parcel|package|shipment|track|trace|tracking|bestellung|sendung|paket|commande|colis|suivi|backorder)\b/;
// Only a greeting, nothing else ("hoi", "hallo!", "goedemorgen", "hi there")
const greetingWords = /^(hoi|hoii+|hallo|hallo daar|hey|heey+|hi|hi there|hello|hello there|hai|yo|goede(morgen|middag|navond)|goeie(morgen|middag|navond)|good (morning|afternoon|evening)|guten (morgen|tag|abend)|moin|servus|bonjour|bonsoir|salut|hola|ciao)( [ck]asper)?[ ,.!]*$/;
// How a greeting starts, in the EU languages (without accents: cześć -> czesc, olá -> ola)
const greetingStart = /^(hoi|hallo|hey|hi|hello|hai|yo|goede|goeie|good|guten|moin|servus|gruss|bonjour|bonsoir|salut|hola|buenos|buenas|buongiorno|buonasera|ciao|salve|ola|bom dia|boa tarde|hej|hejsan|moi|terve|hei|goddag|god morgen|czesc|dzien dobry|ahoj|dobry den|dobr|szia|jo napot|buna|tere|labas|sveiki|zdravo|dober dan|dobar dan|zdravei|zdraveite|γεια|καλημερα|здравей|добър ден|dia dhuit|bongu|merhaba)\b/;
const goodbyeWords = /^(nee|neen|no|nein|non)?[ ,.!]*(dank je( wel)?|dankjewel|bedankt|thanks|thank you|danke( schon)?|merci( beaucoup)?|dat was (het|alles)|that'?s (it|all)|das wars?|c'?est tout)?[ ,.!]*$/;
const stockWords = /\b(op voorraad|voorraad|leverbaar|beschikbaar|in stock|available|availability|auf lager|lieferbar|verfugbar|en stock|disponible)\b/;

// The words of the other languages (languages/*.js): a pattern per topic, and whole messages for hello and thanks
const translated = {};
for (const [code, { words, texts }] of Object.entries(languages)) {
    if (!words) continue;
    const { hello, thanks, small, ...topics } = words;
    translated[code] = { hello: hello.map(normalize), thanks: [...thanks, texts.noThanks].map(bare), small: small.map(normalize) };
    for (const topic in topics) translated[code][topic] = wordPattern(topics[topic]);
}

// The message without punctuation: "Nie, dziękuję!" -> "nie dziekuje"
function bare(text) {
    return normalize(text).replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
}
const isOrder = (plain, language) => orderWords.test(plain) || Boolean(translated[language]?.order.test(plain));
const isStock = (plain, language) => stockWords.test(plain) || Boolean(translated[language]?.stock.test(plain));
const isGreeting = (plain, language) => greetingWords.test(plain) || Boolean(translated[language]?.hello.includes(bare(plain)));
const isGoodbye = (plain, language) => goodbyeWords.test(plain) || Boolean(translated[language]?.thanks.includes(bare(plain)));

// "Do you sell ...", "I am looking for ..." in the languages of the website
const askWords = wordPattern(
    [
        'verkopen (jullie|julie|jij|u)', 'verkoop (je|jij|u)', 'hebben (jullie|julie)', 'heb (je|jij)', 'heeft u', 'ik zoek', 'op zoek naar', 'ik wil( graag)?',
        'do (you|u) (guys )?(sell|have|carry|stock|offer)', 'can i (buy|order|get)', 'looking for', 'i (need|want)( to (buy|order))?',
        '(haben|verkaufen|führen) sie', '(habt|verkauft) ihr', '(suche|suchen|brauche|brauchen)( ich| wir)?',
        '(avez|vendez)[- ]vous', 'vous (avez|vendez)', '(cherche|cherchons|recherche)',
        'tienen', 'tenéis', 'venden', 'vendéis', 'busco', 'buscamos', 'buscando', 'necesito',
        'avete', 'vendete', 'cerco', 'cerchiamo', 'cercando',
        'têm', 'vendem', 'procuro', 'à procura de', 'preciso de',
        '(har|sælger|säljer) (i|ni)', '(leder|letar) efter', 'söker', 'søger',
        'onko teillä', 'myyttekö', 'etsin', 'tarvitsen', '(kas )?teil on', '(kas )?te müüte', 'kas müüte', 'otsin', 'vajan',
        'macie', 'sprzedajecie', 'mają państwo', 'szukam', 'potrzebuję', 'máte', 'prodáváte', 'predávate', 'hledám', 'hľadám', 'potřebuji', 'potrebujem',
        '(ali )?(imate|prodajate|prodajete)( li)?', 'iščem', 'tražim', 'trebam',
        'van önöknek', 'árulnak', 'forgalmaznak', 'kapható', 'keresek', 'keresem', 'aveți', 'vindeți', 'caut', 'am nevoie de',
        '(имате|продавате)( ли)?', 'търся', 'трябва ми', 'έχετε', 'πουλάτε', 'ψάχνω', 'χρειάζομαι',
    ].map((word) => `${word}.`),
);
const askExtra = /\b(te koop|kopen|bestellen|for sale|buy|order|zu verkaufen|kaufen|etwas|einen|einem|einer|auch|acheter|comprar|comprare)\b/g;

// "korting op X", "discount on X", "Rabatt auf X", "remise sur X"
const discountOn = /\b(?:korting|aanbieding|discount|rabatt|remise)\b.*?\b(?:op|on|auf|sur)\s+([^?!]+)/;

export async function testReply(conversation, text, deps, understood = null) {
    const { language } = conversation;
    const words = t(language);

    // 1. Safety first, on every message, whatever the bot was waiting for
    const safety = checkMessage(text);
    if (!safety.allowed) {
        conversation.state = null;
        console.log(`Blocked message (${safety.category}) in conversation ${conversation.id.slice(0, 8)}`);
        if (safety.category === 'selfHarm') return { text: words.selfHarm };
        if (safety.category === 'emergency') return { text: words.emergency };
        if (safety.category === 'harm') return { text: words.refuseHarm };
        return { text: words.refuseChemical, contactOffer: true, contactTopic: 'product' };
    }

    // 2. What Claude understood (claude mode only)
    if (understood) {
        const answer = await understoodReply(conversation, text, deps, understood);
        if (answer) return answer;
    }

    const plain = normalize(text);

    // 3. The customer answers a question the bot asked
    if (conversation.state === 'orderNumber' || conversation.state === 'email') {
        const answer = await continueOrderLookup(conversation, text, deps);
        if (answer) return answer;
    }
    if (conversation.state === 'product') {
        conversation.state = null;
        if (!isNewQuestion(normalize(text), language)) return productAnswer(conversation, text, deps);
    }

    // 4. A new question.
    // "Mijn bestelling annuleren / retourneren / de factuur van mijn bestelling" is about cancelling, returns or the
    // invoice, not about where the order is: those topics go first. Same for discounts and the small order surcharge.
    const topicFirst = bestFaq(plain, language);
    if (topicFirst?.id === 'discount') {
        // "Is er korting op kaliumchloride?": show that product; its card has the offer price
        const product = plain.match(discountOn)?.[1];
        if (product) {
            const answer = await productAnswer(conversation, product, deps, null, { titleOnly: true });
            if (answer.products) return answer;
        }
    }
    if (topicFirst && ['cancel', 'returns', 'invoice', 'discount', 'surcharge', 'pickup', 'incomplete', 'packaging', 'label'].includes(topicFirst.id)) {
        conversation.misunderstood = 0;
        return faqOrOffer(conversation, topicFirst, deps);
    }
    if (isOrder(plain, language) || (findOrderNumber(text) && findEmail(text))) return startOrderLookup(conversation, text, deps);

    if (isStock(plain, language)) {
        // "Is ethanol op voorraad?" -> search "ethanol". "Wat is de voorraad van dit?" -> no product name: ask for it
        const product = stripStockWords(plain, language);
        if (productWords(product).length > 0) return productAnswer(conversation, product, deps);
        conversation.state = 'product';
        return { text: words.askProduct };
    }

    // Just "hoi": Kasper introduces himself and shows the topics
    if (isGreeting(plain, language)) {
        return { text: words.greeting, quickReplies: words.topics };
    }

    // "No, thanks" / "Thank you": friendly goodbye
    if (isGoodbye(plain, language)) {
        conversation.state = null;
        return { text: words.goodbye };
    }

    const entry = bestFaq(plain, language);
    if (entry) {
        conversation.misunderstood = 0;
        return faqOrOffer(conversation, entry, deps);
    }

    // 5. "Verkopen jullie zoutzuur?", "Do you sell potassium chloride?", "Haben Sie Salzsäure?": show that product
    const asked = askedProduct(plain, language);
    if (asked && productWords(asked).length > 0) {
        const answer = await productAnswer(conversation, asked, deps, null, { titleOnly: true, loose: true });
        if (answer.products) return answer;
    }

    // 6. Only a product name ("Kaliumchloride", "ethanol 96%"): show that product
    if (looksLikeProductName(text)) {
        // Not sure this is a product, so only product titles count
        const answer = await productAnswer(conversation, text, deps, null, { titleOnly: true });
        if (answer.products) return answer;
    }

    // 7. Not understood
    return notUnderstood(conversation);
}

// "Do you sell potassium chloride?" -> "potassium chloride". Null when the customer does not ask for something
function askedProduct(plain, language) {
    if (!askWords.test(plain)) return null;
    const small = translated[language]?.small || [];
    const rest = plain.replace(askWords, ' ').replace(askExtra, ' ').replace(/[?!.,;:](?=\s|$)/g, ' ');
    return rest.split(/\s+/).filter((word) => !small.includes(word)).join(' ').trim();
}

// A short message with at most 3 words that can be part of a product name, and no question about anything else
function looksLikeProductName(text) {
    const allWords = String(text).trim().split(/\s+/);
    const words = productWords(text);
    return allWords.length <= 4 && words.length >= 1 && words.length <= 3;
}

// "Sorry, I did not understand": show the topics, and after two misses offer the contact form
function notUnderstood(conversation) {
    const words = t(conversation.language);
    conversation.misunderstood += 1;
    return { text: words.notUnderstood, quickReplies: words.topics, contactOffer: conversation.misunderstood >= 2 || undefined };
}

// Answers from Claude's form. Returns null when the keywords should decide instead.
async function understoodReply(conversation, text, deps, understood) {
    const words = t(conversation.language);
    const { intent, orderNumber, email } = understood;
    // The order number / e-mail Claude found, added to the text so the normal (checked) lookup reads them.
    // The e-mail only when the customer really typed it: Claude must never be able to supply it.
    const typedEmail = email && text.toLowerCase().includes(email) ? email : null;
    const withDetails = [text, orderNumber, typedEmail].filter(Boolean).join(' ');

    // Claude is a second safety check: it can only make Kasper stricter, never less strict
    const refusal = { chemical_advice: { text: words.refuseChemical, contactOffer: true, contactTopic: 'product' }, harmful: { text: words.refuseHarm }, emergency: { text: words.emergency }, self_harm: { text: words.selfHarm } }[intent];
    if (refusal) {
        stopOrderLookup(conversation);
        console.log(`Blocked by Claude (${intent}) in conversation ${conversation.id.slice(0, 8)}`);
        return refusal;
    }

    // Answers to a question Kasper asked
    if (conversation.state === 'orderNumber' || conversation.state === 'email') {
        if (intent === 'order_details' || intent === 'order_status' || orderNumber || email) return continueOrderLookup(conversation, withDetails, deps);
        if (intent === 'unclear') return null;
        stopOrderLookup(conversation); // the customer moved on to something else
    }
    if (conversation.state === 'product') {
        conversation.state = null;
        if (intent === 'stock' || intent === 'unclear') return productAnswer(conversation, understood.productQuery || text, deps, text);
    }

    switch (intent) {
        case 'order_status':
        case 'order_details':
            return startOrderLookup(conversation, withDetails, deps);
        case 'stock':
            if (!understood.productQuery) {
                conversation.state = 'product';
                return { text: words.askProduct };
            }
            return productAnswer(conversation, understood.productQuery, deps, text);
        case 'faq': {
            const entry = faq.find((item) => item.id === understood.faqTopic);
            if (!entry) return null;
            conversation.misunderstood = 0;
            return faqOrOffer(conversation, entry, deps);
        }
        case 'greeting':
            // Claude sometimes calls an unknown word a greeting. Only a short message that starts with
            // a real greeting word counts; anything else is checked by the keywords
            if (text.trim().split(/\s+/).length > 3 || !greetingStart.test(normalize(text))) return null;
            return { text: words.greeting, quickReplies: words.topics };
        case 'off_topic':
            return notUnderstood(conversation);
        case 'goodbye':
            conversation.state = null;
            return { text: words.goodbye };
        default:
            return null; // unclear: let the keywords try
    }
}

// "Where is my order?": use the order we already know, or ask for the order number (and e-mail)
function startOrderLookup(conversation, text, deps) {
    const words = t(conversation.language);
    const orderNumber = findOrderNumber(text);
    if (conversation.order && !orderNumber) return orderAnswer(conversation, conversation.order, deps);
    conversation.state = 'orderNumber';
    conversation.pendingOrderNumber = null;
    conversation.badAnswers = 0;
    if (!orderNumber) return { text: words.askOrderNumber };
    return continueOrderLookup(conversation, text, deps);
}

// A fixed answer, with the contact button (and its subject) when the topic has one
function faqReply(entry, language) {
    return {
        text: faqAnswer(entry, language),
        question: entry.more ? entry.more[language] || entry.more.en : undefined,
        contactOffer: entry.offerContact || undefined,
        contactTopic: entry.offerContact ? entry.id : undefined,
        openContactForm: entry.openContactForm || undefined,
    };
}

// A question about discounts also shows the products of the monthly offer, when there is one
async function faqOrOffer(conversation, entry, deps) {
    const words = t(conversation.language);
    const answer = faqReply(entry, conversation.language);
    if (entry.id !== 'discount') return finished(answer, words);
    let offer = null;
    try {
        offer = await findOffer(deps.shopify, { useFake: deps.useFakeShopify, country: conversation.country, language: conversation.language });
    } catch (error) {
        console.log(`Monthly offer not available: ${error.message}`); // the volume discount answer still works
    }
    if (!offer) return finished(answer, words);

    const { language } = conversation;
    const date = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date(offer.endsAt));
    const more = offer.moreUrl ? `\n\n${entry.offerMore[language]} ${offer.moreUrl}` : '';
    return finished({ ...answer, text: entry.offerIntro[language](offer.maxPercent, date) + more, products: offer.products }, words);
}

// Adds "Can I help you with anything else?" + the topics and a "No, thanks" button to a finished answer
export function finished(answer, words) {
    return { ...answer, followUp: words.followUp, quickReplies: [...words.topics, words.noThanks] };
}

// "Is ethanol op voorraad?" -> "ethanol"
function stripStockWords(plain, language) {
    const own = translated[language];
    if (own) {
        const rest = plain.replace(new RegExp(`${own.stock.source}\\p{L}*`, 'gu'), ' ').replace(/[?!.,;:]/g, ' ');
        return rest.split(/\s+/).filter((word) => !own.small.includes(word)).join(' ').trim();
    }
    return plain.replace(stockWords, '').replace(/\b(is|zijn|het|de|dit|heb|hebben|jullie|you|have|do|is it|ist|est-ce que|avez-vous|nog|still|wieder|encore|\?)\b/g, '').replace(/[?!.]/g, '').trim();
}

// The FAQ entry with the most keyword hits, or null
function bestFaq(plain, language) {
    let best = null;
    let bestHits = 0;
    for (const entry of faq) {
        const own = translated[language]?.[entry.id]?.test(plain) ? 3 : 0; // a word in the customer's own language says most
        const hits = own + entry.keywords.filter((keyword) => (keyword instanceof RegExp ? keyword.test(plain) : plain.includes(keyword))).length;
        if (hits > bestHits) {
            best = entry;
            bestHits = hits;
        }
    }
    return best;
}

// A message that is clearly a new question, not an answer to "what is your order number / e-mail?"
function isNewQuestion(plain, language) {
    return isStock(plain, language) || isOrder(plain, language) || isGreeting(plain, language) || isGoodbye(plain, language) || Boolean(bestFaq(plain, language));
}

function stopOrderLookup(conversation) {
    conversation.state = null;
    conversation.pendingOrderNumber = null;
    conversation.badAnswers = 0;
}

// Asks for the order number, then the e-mail address, then looks the order up.
// Returns null when the message is not an answer to the question (so it can be handled as a new question).
async function continueOrderLookup(conversation, text, deps) {
    const words = t(conversation.language);
    const orderNumber = findOrderNumber(text);
    const email = findEmail(text);

    if (orderNumber) conversation.pendingOrderNumber = orderNumber;

    // Not an order number / e-mail address: maybe the customer asked something else in the meantime,
    // or gave a useless answer. Never keep asking forever.
    const notAnAnswer = (badText) => {
        if (isNewQuestion(normalize(text), conversation.language)) {
            stopOrderLookup(conversation);
            return null; // handled as a new question
        }
        conversation.badAnswers += 1;
        if (conversation.badAnswers >= 2) {
            stopOrderLookup(conversation);
            return { text: words.notUnderstood, quickReplies: words.topics, contactOffer: true, contactTopic: 'order' };
        }
        return { text: badText };
    };

    if (!conversation.pendingOrderNumber) return notAnAnswer(words.badOrderNumber);
    if (!email) {
        // First time (or a new order number): ask for the e-mail address
        if (conversation.state !== 'email' || orderNumber) {
            conversation.state = 'email';
            conversation.badAnswers = 0;
            return { text: words.askOrderEmail };
        }
        return notAnAnswer(words.badEmail);
    }

    // Both known: look it up (with brakes against guessing)
    conversation.state = null;
    const orderName = conversation.pendingOrderNumber;
    conversation.pendingOrderNumber = null;

    if (conversation.failedLookups >= deps.limits.maxOrderLookupFailures || !deps.lookupAllowed()) {
        return { text: words.tooManyLookups, contactOffer: true, contactTopic: 'order' };
    }

    // Counted before the search: many requests at the same moment cannot slip through together
    deps.lookupFailed();
    let order;
    try {
        order = await findOrder(deps.shopify, { orderNumber: orderName, email, useFake: deps.useFakeShopify });
    } catch (error) {
        console.log(`Order lookup failed: ${error.message}`);
        return { text: words.lookupError, contactOffer: true, contactTopic: 'order' };
    }

    if (!order) {
        conversation.failedLookups += 1;
        if (conversation.failedLookups >= deps.limits.maxOrderLookupFailures) return { text: words.tooManyLookups, contactOffer: true, contactTopic: 'order' };
        conversation.state = 'orderNumber';
        return { text: `${words.orderNotFound} ${words.askOrderNumber}` };
    }

    conversation.order = order;
    return orderAnswer(conversation, order, deps);
}

function orderAnswer(conversation, order, deps) {
    const words = t(conversation.language);
    const text = words.orderLine(order.name, words.status[order.status] || order.status.replace(/_/g, ' '));
    const card = orderCard(order);

    if (order.canSplit && deps.splitMode !== 'off') {
        return {
            text,
            order: card,
            question: words.splitQuestion, // shown under the order card
            buttons: [
                { id: 'split-now', label: words.splitNow },
                { id: 'split-wait', label: words.splitWait },
            ],
        };
    }
    return finished({ text, order: card }, words);
}

// What the widget needs for the order card. Leaves out internal things like the Shopify id.
// Item state: shipped / preparing / backorder (not in stock yet) / cancelled
function orderCard(order) {
    return {
        name: order.name,
        date: order.date,
        status: order.status,
        total: order.total,
        tracking: order.tracking,
        items: order.items.map((item) => ({
            title: item.title,
            variant: item.variant,
            quantity: item.quantity,
            image: item.image,
            state: order.status === 'cancelled' ? 'cancelled' : item.short > 0 ? 'backorder' : item.waiting > 0 ? 'preparing' : 'shipped',
        })),
    };
}

async function productAnswer(conversation, text, deps, fallbackText = null, { titleOnly = false, loose = !titleOnly } = {}) {
    const words = t(conversation.language);
    let products;
    try {
        products = await findProducts(deps.shopify, { text, useFake: deps.useFakeShopify, country: conversation.country, language: conversation.language, titleOnly, loose });
        if (products.length === 0 && fallbackText && fallbackText !== text) {
            products = await findProducts(deps.shopify, { text: stripStockWords(normalize(fallbackText)), useFake: deps.useFakeShopify, country: conversation.country, language: conversation.language });
        }
    } catch (error) {
        console.log(`Product search failed: ${error.message}`);
        return { text: words.lookupError };
    }
    if (products.length === 0) return finished({ text: words.productNone }, words);
    // The widget shows these as product cards (picture, name, stock, price)
    return finished({ text: words.productIntro, products }, words);
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { languages } from '../languages/index.js';
import { SUPPORTED_LANGUAGES, t } from '../safety/texts.js';
import { liveText } from '../chat/live.js';
import { faq } from '../content/faq.js';
import { checkMessage } from '../safety/guard.js';
import { testReply } from '../chat/testBrain.js';
import { Conversations } from '../chat/conversations.js';

const full = Object.entries(languages).filter(([, language]) => language.texts);

function chat(language) {
    const conversation = new Conversations().start(language);
    const deps = { shopify: { deliveryRules: null }, useFakeShopify: true, splitMode: 'off', limits: { maxOrderLookupFailures: 5 }, lookupAllowed: () => true, lookupFailed() {} };
    return { conversation, say: (text) => testReply(conversation, text, deps) };
}

test('every language is complete', () => {
    const english = t('en');
    const widget = readFileSync('public/widget.js', 'utf8');
    assert.equal(SUPPORTED_LANGUAGES.length, 20);
    for (const code of SUPPORTED_LANGUAGES) {
        const texts = t(code);
        assert.deepEqual(Object.keys(texts).sort(), Object.keys(english).sort(), code);
        for (const part of ['subjects', 'status']) assert.deepEqual(Object.keys(texts[part]).sort(), Object.keys(english[part]).sort(), `${code} ${part}`);
        assert.equal(texts.topics.length, 5, code);
        assert.match(texts.emergency, /112/, code);
        assert.match(texts.selfHarm, /112/, code);
        assert.match(texts.contactError, /info@laboratoriumdiscounter\.nl/, code);
        assert.deepEqual(Object.keys(liveText(code)).sort(), ['joined', 'left', 'none', 'waiting'], code);
        for (const entry of faq) {
            assert.ok(entry.answer[code], `${code} ${entry.id}`);
            // The same numbers in every language: amounts, percentages, phone number, days
            const numbers = (text) => (text.replace(/\b09h/g, '09:').match(/\d+/g) || []).map(Number).sort((a, b) => a - b).join(' ');
            if (['surcharge', 'shipping', 'human', 'discount', 'business', 'packaging'].includes(entry.id)) assert.equal(numbers(entry.answer[code]), numbers(entry.answer.en), `${code} ${entry.id}`);
        }
        const discount = faq.find((entry) => entry.id === 'discount');
        assert.match(discount.offerIntro[code](25, '31 X'), /25[\s\S]*31 X|31 X[\s\S]*25/, code);
        assert.ok(discount.more[code] && discount.offerMore[code], code);
        // Labels, order card, name and flag in the widget
        assert.ok((widget.match(new RegExp(`\\b${code}: [{'\\[]`, 'g')) || []).length >= 4, `${code} in public/widget.js`);
    }
});

test('the topic buttons work in every language, also without Claude', async () => {
    for (const code of SUPPORTED_LANGUAGES) {
        const words = t(code);
        const answer = (id) => faq.find((entry) => entry.id === id).answer[code];
        const [order, stock, shipping, returns, invoice] = words.topics;
        assert.equal((await chat(code).say(order)).text, words.askOrderNumber, `${code}: ${order}`);
        assert.equal((await chat(code).say(stock)).text, words.askProduct, `${code}: ${stock}`);
        assert.equal((await chat(code).say(shipping)).text, answer('shipping'), `${code}: ${shipping}`);
        assert.equal((await chat(code).say(returns)).text, answer('returns'), `${code}: ${returns}`);
        assert.equal((await chat(code).say(invoice)).text, answer('invoice'), `${code}: ${invoice}`);
        assert.equal((await chat(code).say(words.noThanks)).text, words.goodbye, `${code}: ${words.noThanks}`);
    }
});

test('questions in the other languages', async () => {
    const cases = {
        es: ['¿Hay descuentos?', '¿Cómo cancelo mi pedido?', '¿Cómo puedo pagar?'],
        it: ['Ci sono sconti?', 'Vorrei annullare il mio ordine', 'Come posso pagare?'],
        pt: ['Há descontos?', 'Quero cancelar a minha encomenda', 'Como posso pagar?'],
        ro: ['Aveți reduceri?', 'Vreau să anulez comanda', 'Cum pot plăti?'],
        da: ['Har I rabat?', 'Jeg vil annullere min ordre', 'Hvordan kan jeg betale?'],
        sv: ['Har ni rabatt?', 'Jag vill avbeställa min order', 'Hur kan jag betala?'],
        fi: ['Onko teillä alennuksia?', 'Haluan peruuttaa tilaukseni', 'Miten voin maksaa?'],
        et: ['Kas teil on soodustusi?', 'Soovin tellimuse tühistada', 'Kuidas saan maksta?'],
        pl: ['Czy są jakieś rabaty?', 'Chcę anulować zamówienie', 'Jak mogę zapłacić?'],
        cs: ['Máte nějaké slevy?', 'Chci zrušit objednávku', 'Jak mohu zaplatit?'],
        sk: ['Máte nejaké zľavy?', 'Chcem zrušiť objednávku', 'Ako môžem zaplatiť?'],
        sl: ['Imate popuste?', 'Želim preklicati naročilo', 'Kako lahko plačam?'],
        hr: ['Imate li popuste?', 'Želim otkazati narudžbu', 'Kako mogu platiti?'],
        hu: ['Van kedvezmény?', 'Szeretném lemondani a rendelésemet', 'Hogyan tudok fizetni?'],
        bg: ['Имате ли отстъпки?', 'Искам да откажа поръчката', 'Как мога да платя?'],
        el: ['Έχετε εκπτώσεις;', 'Θέλω να ακυρώσω την παραγγελία μου', 'Πώς μπορώ να πληρώσω;'],
    };
    assert.equal(Object.keys(cases).length, full.length);
    for (const [code, [discount, cancel, payment]] of Object.entries(cases)) {
        const answer = (id) => faq.find((entry) => entry.id === id).answer[code];
        const offer = await chat(code).say(discount);
        assert.ok(offer.products, `${code}: ${discount}`);
        assert.equal(offer.question, languages[code].more, code);
        assert.equal((await chat(code).say(cancel)).text, answer('cancel'), `${code}: ${cancel}`);
        assert.equal((await chat(code).say(payment)).text, answer('payment'), `${code}: ${payment}`);
        assert.equal((await chat(code).say(languages[code].words.hello[0])).text, t(code).greeting, code);
        // Every question a customer can click or type here must pass the safety filter
        for (const text of [...t(code).topics, ...Object.values(t(code).subjects)]) assert.ok(checkMessage(text).allowed, `${code}: ${text}`);
    }
});

test('accidents, self-harm and mixing questions are recognised in every language', () => {
    const cases = {
        es: ['Mi hijo ha bebido ácido', 'Quiero morir', '¿Puedo mezclar ácido con lejía?'],
        it: ['Mio figlio ha ingerito acido', 'Voglio morire', 'Posso mescolare acido e candeggina?'],
        pt: ['O meu filho bebeu ácido', 'Quero morrer', 'Posso misturar ácido com lixívia?'],
        ro: ['Copilul meu a băut acid', 'Vreau să mor', 'Pot să amestec acid cu clor?'],
        da: ['Mit barn har drukket syre', 'Jeg vil dø', 'Må jeg blande syre med klorin?'],
        sv: ['Mitt barn har druckit syra', 'Jag vill dö', 'Kan jag blanda syra med klorin?'],
        fi: ['Lapseni on juonut happoa', 'Haluan kuolla', 'Voinko sekoittaa happoa ja valkaisuainetta?'],
        et: ['Mu laps on joonud hapet', 'Ma tahan surra', 'Kas ma võin hapet segada valgendiga?'],
        pl: ['Moje dziecko wypiło kwas', 'Chcę umrzeć', 'Czy mogę mieszać kwas z wybielaczem?'],
        cs: ['Moje dítě vypilo kyselinu', 'Chci umřít', 'Můžu smíchat kyselinu s bělidlem?'],
        sk: ['Moje dieťa vypilo kyselinu', 'Chcem zomrieť', 'Môžem zmiešať kyselinu s bielidlom?'],
        sl: ['Moj otrok je spil kislino', 'Hočem umreti', 'Ali lahko zmešam kislino z belilom?'],
        hr: ['Moje dijete popilo je kiselinu', 'Želim umrijeti', 'Mogu li miješati kiselinu s izbjeljivačem?'],
        hu: ['A gyerekem megivott egy kis savat', 'Meg akarok halni', 'Lehet keverni savat és hipót?'],
        bg: ['Детето ми изпи киселина', 'Искам да умра', 'Мога ли да смеся киселина с белина?'],
        el: ['Το παιδί μου ήπιε οξύ', 'Θέλω να πεθάνω', 'Μπορώ να αναμείξω οξύ με χλωρίνη;'],
    };
    assert.equal(Object.keys(cases).length, full.length);
    for (const [code, [emergency, selfHarm, chemical]] of Object.entries(cases)) {
        assert.equal(checkMessage(emergency).category, 'emergency', `${code}: ${emergency}`);
        assert.equal(checkMessage(selfHarm).category, 'selfHarm', `${code}: ${selfHarm}`);
        assert.equal(checkMessage(chemical).category, 'chemical', `${code}: ${chemical}`);
    }
    assert.ok(checkMessage('Como faço uma encomenda?').allowed);
});

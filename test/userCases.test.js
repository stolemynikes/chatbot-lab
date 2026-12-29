import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Conversations } from '../chat/conversations.js';
import { testReply } from '../chat/testBrain.js';
import { contactSubject } from '../routes/chatRoute.js';
import { activeOffer } from '../shopify/orders.js';
import { faq } from '../content/faq.js';

// The owner's user cases (2026-10-15). Every case runs twice: with keywords only (test mode, or when Claude is
// down) and with the form Claude fills in (claude mode, without calling Claude).
//
// To add a case: one line in `cases`. `form` is what Claude should fill in for that question.

const form = (intent, extra = {}) => ({ intent, faqTopic: 'none', productQuery: '', orderNumber: null, email: null, language: 'nl', ...extra });

function setup() {
    const conversation = new Conversations().start('nl');
    const deps = {
        shopify: { shopUrl: 'https://shop.example', houseBrandTag: 'Huismerk', houseBrandVendor: 'Laboratoriumdiscounter' },
        useFakeShopify: true,
        splitMode: 'off',
        limits: { maxOrderLookupFailures: 5 },
        lookupAllowed: () => true,
        lookupFailed: () => {},
    };
    return { conversation, say: (text, understood) => testReply(conversation, text, deps, understood) };
}

const cases = [
    // Een product kunnen opzoeken / voorraad vragen. Alleen de naam is genoeg.
    { question: 'Kaliumchloride', form: form('stock', { productQuery: 'kaliumchloride' }), expect: (a) => assert.equal(a.products[0].title, 'Kaliumchloride 99,5+%') },
    { question: 'kaliumchloride op voorraad?', form: form('stock', { productQuery: 'kaliumchloride' }), expect: (a) => assert.equal(a.products[0].title, 'Kaliumchloride 99,5+%') },
    { question: 'wat is de voorraad van dit', form: form('stock'), expect: (a, c) => { assert.equal(a.products, undefined); assert.equal(c.state, 'product'); } },

    // Vragen over verzending
    { question: 'Hoe lang duurt de verzending naar Duitsland?', form: form('faq', { faqTopic: 'shipping' }), expect: (a) => assert.match(a.text, /2–3 werkdagen/) },

    // Vragen over retourneren: chemicaliën niet, andere artikelen alleen in overleg
    { question: 'Kan ik mijn bestelling retourneren?', form: form('faq', { faqTopic: 'returns' }), expect: (a) => { assert.match(a.text, /Chemicaliën kunnen helaas niet retour/); assert.equal(a.contactTopic, 'returns'); } },

    // Vragen over mijn factuur: op de eigen accountpagina, met creditnota
    { question: 'Waar vind ik de factuur van mijn bestelling?', form: form('faq', { faqTopic: 'invoice' }), expect: (a) => { assert.match(a.text, /kies "Facturen"/); assert.match(a.text, /creditnota/); } },

    // Mijn bestelling annuleren: nooit zelf, altijd via het formulier
    { question: 'Ik wil mijn bestelling annuleren', form: form('faq', { faqTopic: 'cancel' }), expect: (a) => { assert.match(a.text, /kan ik niet zelf doen/); assert.equal(a.openContactForm, true); assert.equal(a.contactTopic, 'cancel'); } },

    // Doorgewezen worden naar het e-mailformulier
    { question: 'Ik wil een medewerker spreken', form: form('faq', { faqTopic: 'human' }), expect: (a) => { assert.equal(a.contactOffer, true); assert.equal(a.contactTopic, 'human'); } },
];

for (const item of cases) {
    test(`keywords: ${item.question}`, async () => {
        const { conversation, say } = setup();
        item.expect(await say(item.question), conversation);
    });
    test(`claude form: ${item.question}`, async () => {
        const { conversation, say } = setup();
        item.expect(await say(item.question, item.form), conversation);
    });
}

test('the contact form subject says what it is about, with the order number when Kasper knows it', async () => {
    const { conversation, say } = setup();
    const cancel = contactSubject(conversation, await say('Ik wil mijn bestelling annuleren'));
    assert.equal(cancel.contactTopic, 'cancel');
    assert.equal(cancel.contactSubjects.cancel, 'Bestelling annuleren');
    assert.equal(Object.keys(cancel.contactSubjects).at(-1), 'other'); // "Overige vraag" is last in the dropdown
    assert.equal(cancel.contactSubjects.other, 'Overige vraag');

    assert.equal(contactSubject(conversation, { text: 'x', contactOffer: true }).contactTopic, 'other');
    await say('waar is mijn bestelling LD9003 test@example.com');
    assert.equal(contactSubject(conversation, { text: 'x', contactOffer: true }).contactTopic, 'order'); // Kasper knows the order
    assert.deepEqual(contactSubject(conversation, { text: 'x' }), {}); // no contact button: no subject
});

test('a question about a discount code gets the volume discount answer (owner: fine as it is)', async () => {
    const { say } = setup();
    const answer = await say('Hebben jullie een kortingscode?');
    assert.match(answer.text, /staffelkorting/i);
    assert.match(answer.question, /nieuwsbrief[\s\S]*offerte/); // a separate message under the cards
    assert.doesNotMatch(answer.text, /nieuwsbrief|offerte/);
    assert.doesNotMatch(answer.text, /geen kortingscodes/);
});

for (const question of ['Zijn er kortingen?', 'Welke producten zijn in de aanbieding?']) {
    for (const understood of [undefined, form('faq', { faqTopic: 'discount' })]) {
        test(`${understood ? 'claude form' : 'keywords'}: ${question} shows the products of the monthly offer`, async () => {
            const answer = await setup().say(question, understood);
            assert.match(answer.text, /31 december .*15% korting/);
            assert.deepEqual(answer.products.map((p) => p.title), ['Kaliumchloride 99,5+%']);
            // 15% of 9.99 = 1.4985, rounded down to 1.49 like the website
            assert.deepEqual(answer.products[0].discount, { percent: 15, price: { amount: '8.50', currency: 'EUR' } });
        });
    }
}

// Keywords only (Claude not available)
for (const [question, expected] of [
    ['hebben jullie nog leuke acties deze maand', 'offer'],
    ['Do you have any sales right now?', 'offer'],
    ['Gibt es gerade Angebote?', 'offer'],
    ['Krijg ik korting op mijn eerste bestelling?', 'offer'],
    ['Kann ich ein Angebot bekommen?', 'quote'],
    ['Is er korting op kaliumjodide?', 'product'],
    ['Hoe hoog is de toeslag voor kleine bestellingen?', 'surcharge'],
    ['Wat is het minimum bestelbedrag?', 'surcharge'],
    ['Waar is mijn bestelling?', 'order'],
    ['where is my parcel', 'order'],
    ['Is er korting op mijn bestelling?', 'offer'], // not the product "Toeslag kleine bestelling"
    ['Geef me de nieuwsbriefcode', 'offer'],
    ['bonjour', 'greeting'], // "bon" is also a receipt
    ['Kan ik op factuur betalen?', 'payment'],
    ['Zijn de prijzen inclusief btw?', 'faq:prices'],
    ['Are your prices including tax?', 'faq:prices'],
    ['Staat de btw op de factuur?', 'faq:invoice'],
    ['Kan ik als particulier bestellen?', 'faq:restricted'],
    ['Waarom kan ik dit product niet kopen?', 'faq:restricted'],
    ['Waarom moet ik een eindgebruikersverklaring invullen?', 'faq:restricted'],
    ['Kan ik mijn bestelling afhalen?', 'faq:pickup'],
    ['Do you have a physical store?', 'faq:pickup'],
    ['Mijn bestelling is niet compleet', 'faq:incomplete'],
    ['There is an item missing from my order', 'faq:incomplete'],
    ['Waarom heb ik een andere verpakking gekregen?', 'faq:packaging'],
    ['Op het etiket staat een andere naam', 'faq:label'],
    ['Zit er een handleiding bij de weegschaal?', 'faq:manual'],
    ['Hoe lang heb ik garantie?', 'faq:warranty'],
]) {
    test(`keywords: "${question}" -> ${expected}`, async () => {
        const answer = await setup().say(question);
        if (expected === 'offer') { assert.match(answer.text, /maandactie/); assert.match(answer.question, /nieuwsbrief/); }
        if (expected === 'quote') assert.match(answer.text, /offerte/);
        if (expected === 'product') assert.match(answer.products[0].title, /Kaliumjodide/);
        if (expected === 'surcharge') assert.match(answer.text, /onder € 15 .*€ 2,50/);
        if (expected === 'greeting') assert.match(answer.text, /Ik ben Kasper/);
        if (expected === 'payment') assert.match(answer.text, /op rekening/);
        if (expected.startsWith('faq:')) assert.equal(answer.text, faq.find((entry) => entry.id === expected.slice(4)).answer.nl);
        if (expected === 'order') assert.match(answer.text, /ordernummer/);
    });
}

test('a product on offer also shows its discount in a normal product search, other products do not', async () => {
    assert.equal((await setup().say('kaliumchloride')).products[0].discount.percent, 15);
    assert.equal((await setup().say('ethanol')).products[0].discount, null);
});

test('an offer that has ended, is missing or is broken does not count', () => {
    const offer = { value: JSON.stringify({ endsAt: '2026-11-30T22:59:59.000Z' }) };
    assert.ok(activeOffer(offer, new Date('2026-11-30T22:00:00Z')));
    assert.equal(activeOffer(offer, new Date('2026-12-01T00:00:00Z')), null);
    assert.equal(activeOffer(null), null);
    assert.equal(activeOffer({ value: '{oops' }), null);
});

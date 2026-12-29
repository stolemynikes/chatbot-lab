// The fixed questions Kasper can answer. These texts are shown word for word (Claude never writes them).
//
// Source: the shop's own texts and settings (theme locales "lab.*", the contact page section, the shop metafields
// custom.delivery_rules and custom.volume_tiers, the small-order surcharge), read on 2026-10-13.
// When the shop changes something (phone hours, payment on account, surcharge...), change it here too.
//
// Returns: the return policy on laboratoriumdiscounter.nl. Invoices: "Facturen" on the shop's own account page.
// Prices, private customers, collecting, incomplete orders, packaging, label, manual and warranty: the FAQ page of the shop (2026-12-29).
// Dutch and English are here, the other languages in the folder languages/. Change an answer? Change it there too.
// `offerContact` shows the "ask our team" button; `openContactForm` opens the form right away.
// `keywords` are matched in test mode (lowercase, without accents); a regex where a plain word would match too much
// ("acties" is also in "reacties"). A message about an order
// ("where is my order") is handled separately, see chat/testBrain.js.

import { languages } from '../languages/index.js';

export const faq = [
    {
        id: 'shipping',
        keywords: ['verzend', 'verzenden', 'verzending', 'levertijd', 'bezorg', 'shipping', 'delivery', 'deliver', 'versand', 'lieferzeit', 'livraison', 'expedition', 'postnl', 'gls', 'dhl', 'buitenland', 'abroad'],
        answer: {
            nl: 'Op elke productpagina zie je de levertijd naar jouw land; vraag het mij ook gerust voor een product. Op voorraad is dat naar Nederland en België meestal 1–2 werkdagen, naar Duitsland, Frankrijk, Oostenrijk, Denemarken, Polen en Luxemburg 2–3 werkdagen en naar de meeste andere EU-landen 3–4 werkdagen (Finland, Ierland, Bulgarije en Griekenland iets langer). Producten die wij bij een leverancier bestellen en gevaarlijke stoffen die onder ADR worden verzonden, hebben een paar dagen langer nodig.\n\nDe verzendkosten zie je in de winkelwagen voordat je betaalt. Voor sommige gevaarlijke stoffen gelden ADR-verzendkosten; die vervangen dan de normale verzendkosten voor de hele bestelling. Voor bestellingen onder € 15 rekenen wij een toeslag van € 2,50 (bedragen excl. btw).',
            en: 'Every product page shows the delivery time to your country, and you can also ask me about a product. For items in stock it is usually 1–2 working days to the Netherlands and Belgium, 2–3 working days to Germany, France, Austria, Denmark, Poland and Luxembourg, and 3–4 working days to most other EU countries (a little longer to Finland, Ireland, Bulgaria and Greece). Products we order from a supplier and hazardous goods shipped under ADR take a few days longer.\n\nYou can see the shipping costs in the cart before you pay. Some hazardous substances have ADR shipping costs; these then replace the normal shipping costs for the whole order. Orders under € 15 carry a surcharge of € 2.50 (amounts excl. VAT).',
        },
    },
    {
        id: 'surcharge',
        // Source: theme snippets/lab-small-order-fee.liquid and the product "toeslag-kleine-bestelling" (2026-12-17)
        keywords: ['toeslag', 'surcharge', 'zuschlag', 'minimum order', 'minimale bestel', 'minimum bestel', 'mindestbestell'],
        answer: {
            nl: 'Voor bestellingen onder € 15 rekenen wij een toeslag van € 2,50 (bedragen excl. btw). In de winkelwagen zie je hoeveel je nog kunt bestellen om de toeslag te vermijden.',
            en: 'Orders under € 15 carry a surcharge of € 2.50 (amounts excl. VAT). The cart shows how much more you can order to avoid the surcharge.',
        },
    },
    {
        id: 'returns',
        keywords: ['retour', 'terugsturen', 'herroep', 'ruilen', 'return', 'refund', 'geld terug', 'rucksend', 'ruckgabe', 'widerruf', 'retourner', 'remboursement', 'kapot', 'beschadigd', 'damaged', 'broken', 'lekt', 'leaking'],
        // Source: the return policy on laboratoriumdiscounter.nl (2026-10-15)
        answer: {
            nl: 'Chemicaliën kunnen helaas niet retour. Particulieren mogen chemische stoffen niet per post versturen, ook geen LQ-stoffen. Bovendien kunnen we de zuiverheid niet meer garanderen zodra een pakket is ontvangen, dus kunnen we het niet terugnemen en opnieuw verkopen. Op onze site staat bij elke stof de ADR-code; daarmee kun je opzoeken of een stof onder de ADR-regels valt.\n\nArtikelen die geen chemicaliën zijn, kunnen in sommige gevallen wel retour, maar alleen in overleg met ons. Zendingen die zonder overleg worden teruggestuurd, nemen we meestal niet aan. De kosten van het terugsturen zijn voor eigen rekening.\n\nIs je pakket beschadigd of lekt het? Open het niet verder en stuur ons een bericht met een foto. En snap je iets niet? Neem gerust contact met ons op, we leggen het graag uit.',
            en: "Unfortunately, chemicals cannot be returned. Private individuals are not allowed to send chemical substances by post, and this also applies to LQ substances. Also, the purity can no longer be guaranteed once a package has been received, so we cannot take it back and resell it. Our site shows the ADR code of each substance; with it you can look up whether a substance falls under the ADR rules.\n\nNon-chemical products can be returned in certain cases, but only after consulting us first. Shipments returned to us without contacting us first are generally not accepted. The costs of returning are for your own account.\n\nIs your parcel damaged or leaking? Don't open it further and send us a message with a photo. And if something is not clear, just contact us, we are happy to explain.",
        },
        offerContact: true,
    },
    {
        id: 'cancel',
        keywords: ['annuleer', 'annuleren', 'annulering', 'cancel', 'cancellation', 'stornieren', 'stornierung', 'annuler', 'annulation', 'niet meer nodig', 'afbestellen'],
        // Kasper never cancels anything himself: the form opens right away, a person handles it
        answer: {
            nl: 'Een bestelling annuleren kan ik niet zelf doen. Stuur hieronder een bericht aan onze klantenservice, met je ordernummer als je dat hebt. Een medewerker bekijkt zo snel mogelijk of annuleren nog kan en laat het je per e-mail weten.',
            en: 'I cannot cancel an order myself. Please send a message to our customer service below, with your order number if you have it. Someone from our team will check as soon as possible whether the order can still be cancelled and let you know by e-mail.',
        },
        offerContact: true,
        openContactForm: true,
    },
    {
        id: 'prices',
        // Before "invoice": "zijn de prijzen inclusief btw?" is about the prices, "btw" alone about the invoice
        keywords: [/\b(incl\w*|excl\w*|with|without|met|zonder|inkl\w*|ohne|avec|sans|hors)\b.*\b(btw|vat|tax|taxes|mwst|tva)\b/, /\b(prijs|prijzen|prices?|preise?|prix)\b.*\b(btw|vat|tax|taxes|mwst|tva)\b/],
        answer: {
            nl: 'Met de btw-schakelaar op de website kies je of je prijzen inclusief of exclusief btw ziet. Bij het afrekenen zie je het eindbedrag en de btw voordat je betaalt.',
            en: 'With the VAT switch on the website you choose whether you see prices including or excluding VAT. At checkout you see the final amount and the VAT before you pay.',
        },
    },
    {
        id: 'invoice',
        keywords: ['factuur', 'facturen', 'invoice', 'rechnung', 'facture', 'btw', 'vat', /\b(kassa)?bon(netje)?\b/, 'receipt', 'creditnota', 'credit note', 'creditfactuur'],
        answer: {
            nl: 'Je facturen staan in je account: klik op het account-icoon en kies "Facturen". Daar download je ze als PDF. Een eventuele creditnota staat daar ook.\n\nMoet er iets op de factuur veranderen, zoals het adres of het btw-nummer? Stuur ons een bericht met je ordernummer, dan regelen we het. Zakelijke klanten kunnen in de winkelwagen tot twee extra e-mailadressen opgeven waar de factuur ook naartoe gaat.',
            en: 'You can find your invoices in your account: click the account icon and choose "Invoices". There you can download them as a PDF. Any credit note is there too.\n\nShould something on the invoice change, such as the address or the VAT number? Send us a message with your order number and we will take care of it. Business customers can enter up to two extra e-mail addresses in the cart that the invoice is also sent to.',
        },
        offerContact: true,
    },
    {
        id: 'payment',
        keywords: ['betalen', 'betaling', 'betaalmethode', 'ideal', 'creditcard', 'paypal', 'op rekening', 'op factuur betalen', 'op factuur bestellen', 'achteraf', 'payment', 'pay', 'zahlung', 'bezahlen', 'paiement', 'payer'],
        answer: {
            nl: 'Bij het afrekenen zie je welke betaalmethoden er voor jouw land beschikbaar zijn.\n\nZakelijke klanten kunnen op rekening bestellen: je betaalt dan binnen 30 dagen na de factuurdatum. Je eerste bestelling betaal je altijd via de website; daarna kun je in je zakelijke account betalen op rekening aanvragen. Wij beoordelen elke aanvraag persoonlijk en nemen binnen twee werkdagen contact met je op.',
            en: 'At checkout you can see which payment methods are available for your country.\n\nBusiness customers can order on account: you pay within 30 days of the invoice date. Your first order is always paid through the website; after that you can apply for payment on account in your business account. We review every application personally and get back to you within two working days.',
        },
    },
    {
        id: 'account',
        keywords: ['account', 'inloggen', 'login', 'log in', 'wachtwoord', 'password', 'registreren', 'anmelden', 'konto', 'compte', 'connexion'],
        answer: {
            nl: 'Inloggen of een account aanmaken doe je via het account-icoon in de webshop. Je hebt geen wachtwoord nodig: je ontvangt een inlogcode per e-mail. In je account zie je ook je bestellingen.',
            en: 'You can log in or create an account with the account icon in the shop. No password needed: you will receive a login code by e-mail. Your account also shows your orders.',
        },
    },
    {
        id: 'sds',
        keywords: ['sds', 'msds', 'veiligheidsinformatieblad', 'veiligheidsblad', 'safety data sheet', 'datasheet', 'sicherheitsdatenblatt', 'fds', 'fiche de donnees', 'coa', 'certificaat', 'certificate', 'analysecertificaat'],
        answer: {
            nl: 'Het veiligheidsinformatieblad (SDS) vind je op de productpagina onder "Documenten", per land en taal. Het analysecertificaat (CoA) hoort bij het batchnummer op het etiket: vul dat nummer op de productpagina in om het te downloaden. Staat er "Volgt binnenkort", of vind je het niet? Stuur ons een bericht met de productnaam en het batchnummer.',
            en: 'You can find the safety data sheet (SDS) on the product page under "Documents", per country and language. The certificate of analysis (CoA) belongs to the batch number on the label: enter that number on the product page to download it. Does it say "Coming soon", or can\'t you find it? Send us a message with the product name and batch number.',
        },
        offerContact: true,
    },
    {
        id: 'business',
        keywords: ['zakelijk', 'bedrijf', 'b2b', 'offerte', 'quote', 'grote hoeveelheid', 'bulk', 'business', 'company', 'firma', /(?<!im )\bangebot\b/, 'devis', 'entreprise', 'afnemersverklaring'],
        answer: {
            nl: 'Bedrijven en instellingen kunnen een zakelijk account aanmaken. Sommige artikelen leveren wij alleen aan zakelijke klanten, zoals bepaalde precursoren voor explosieven (Verordening (EU) 2019/1148); voor sommige drugsprecursoren is vóór levering een afnemersverklaring nodig. Op de productpagina staat dan een melding.\n\nZakelijke klanten kunnen na hun eerste bestelling op rekening bestellen (betalen binnen 30 dagen). Op producten met staffelkorting krijg je vanaf 2 stuks 5% en vanaf 6 stuks 10% korting; dat telt op over alle producten met staffelkorting in je winkelwagen. Veel artikelen tegelijk bestellen kan met Snelbestellen: artikelnummers invullen, een lijst plakken of een Excel-bestand uploaden.\n\nVoor een offerte of grote hoeveelheden: stuur ons een bericht.',
            en: 'Companies and institutions can create a business account. Some items are supplied to business customers only, such as certain explosives precursors (Regulation (EU) 2019/1148); some drug precursors require a customer declaration before delivery. The product page then shows a notice.\n\nBusiness customers can order on account after their first order (payment within 30 days). Products with volume discount get 5% off from 2 pieces and 10% off from 6 pieces, counted across all volume-discount products in your cart. To order many items at once, use Quick order: enter article numbers, paste a list or upload an Excel file.\n\nFor a quote or large quantities: send us a message.',
        },
        offerContact: true,
    },
    {
        id: 'discount',
        keywords: ['staffel', 'korting', 'discount', 'rabatt', 'remise', 'mengenkorting', 'volume', 'goedkoper', 'cheaper', 'aanbieding', 'maandactie', 'nieuwsbrief', 'newsletter', 'in de actie', 'welke acties', 'special offer', 'monthly offer', 'on sale', 'promotion', /\b(acties|sale|any sales|deals|offers|angebote|im angebot|sonderangebote?|offres)\b/],
        // Shown instead of `answer` when a monthly offer is running: the product cards come under it
        // (see faqOrOffer in chat/testBrain.js)
        offerIntro: {
            nl: (percent, date) => `Ja, we hebben een maandactie: tot en met ${date} krijg je tot ${percent}% korting op geselecteerde producten. De korting wordt automatisch verrekend.\n\nOp producten met staffelkorting krijg je vanaf 2 stuks 5% en vanaf 6 stuks 10% korting. Dat telt niet op bij de maandactie: je krijgt de hoogste van de twee.`,
            en: (percent, date) => `Yes, we have a monthly offer: until ${date} you get up to ${percent}% off selected products. The discount is applied automatically.\n\nProducts with volume discount get 5% off from 2 pieces and 10% off from 6 pieces. This does not add up with the monthly offer: you get the higher of the two.`,
        },
        // A second, separate message after the answer (and after the product cards)
        more: {
            nl: 'Nieuw bij ons? Meld je op de homepage aan voor de nieuwsbrief en ontvang een code voor 5% korting op je eerste bestelling vanaf € 50.\n\nVoor grote hoeveelheden kun je ook een offerte vragen: stuur ons een bericht.',
            en: 'New here? Sign up for the newsletter on our homepage and receive a code for 5% off your first order from € 50.\n\nFor large quantities you can also ask for a quote: send us a message.',
        },
        offerMore: { nl: 'Bekijk alle actieproducten:', en: 'See all products on offer:' },
        answer: {
            nl: 'Op producten met staffelkorting krijg je vanaf 2 stuks 5% en vanaf 6 stuks 10% korting. Dat telt op over alle producten met staffelkorting in je winkelwagen, en de korting wordt automatisch verrekend. Op de productpagina zie je of een product staffelkorting heeft.',
            en: 'Products with volume discount get 5% off from 2 pieces and 10% off from 6 pieces. This counts across all volume-discount products in your cart, and the discount is applied automatically. The product page shows whether a product has volume discount.',
        },
        offerContact: true,
    },
    {
        id: 'restricted',
        keywords: ['particulier', 'consument', 'private', 'privatperson', 'precursor', 'eindgebruiker', 'end user', 'end-user', 'endverbleib', 'utilisateur final', /\b(niet|geen)\b.*\b(kopen|bestellen)\b/, /\b(can'?t|cannot|can not|not able to|unable to)\b.*\b(buy|order|purchase)\b/],
        answer: {
            nl: 'Ook als particulier kun je bij ons bestellen. Sommige producten verkopen wij alleen aan geregistreerde bedrijven, zoals precursoren en zeer giftige stoffen. Op de productpagina staat dan een melding en je kunt het product niet in de winkelwagen leggen.\n\nVoor sommige geregistreerde chemicaliën vragen wij een eindgebruikersverklaring. Daarmee bevestig je dat je de stof volgens de regels gebruikt.',
            en: 'Private customers can order from us too. We sell some products to registered companies only, such as precursors and very toxic substances. The product page then shows a notice and you cannot add the product to the cart.\n\nFor some regulated chemicals we ask for an end-user declaration. With it you confirm that you use the substance according to the rules.',
        },
        offerContact: true,
    },
    {
        id: 'pickup',
        keywords: ['afhalen', 'ophalen', 'afhaal', 'fysieke winkel', 'showroom', 'contant', 'langskomen', 'pick up', 'pickup', 'pick-up', 'collect my', 'physical store', 'physical shop', 'cash', 'abholen', 'abholung', 'ladengeschaft', 'barzahlung', 'magasin physique', 'retirer', 'especes'],
        answer: {
            nl: 'Wij hebben geen winkel of afhaalpunt, en contant betalen bij levering kan niet. Bestellen kan via de website of met een bestelbon per e-mail naar info@laboratoriumdiscounter.nl.',
            en: 'We have no physical shop or pick-up point, and paying cash on delivery is not possible. You can order on the website or with a purchase order by e-mail to info@laboratoriumdiscounter.nl.',
        },
    },
    {
        id: 'incomplete',
        keywords: ['niet compleet', 'incompleet', 'onvolledig', 'ontbreekt', 'ontbreken', 'niet alles ontvangen', 'incomplete', 'not complete', /\bmissing (an? )?(items?|products?|something|parts?|from)\b/, /\b(items?|products?|something) (is |are )?missing\b/, 'unvollstandig', 'fehlt', 'incomplet', 'manque'],
        answer: {
            nl: 'Soms versturen wij een bestelling in delen: wat op voorraad is komt eerst, de rest volgt zodra het binnen is. De nalevering kost je niets extra.\n\nMis je toch iets? Stuur ons een bericht met je ordernummer.',
            en: 'Sometimes we ship an order in parts: what is in stock comes first, the rest follows as soon as it arrives. The second delivery costs you nothing extra.\n\nIs something still missing? Send us a message with your order number.',
        },
        offerContact: true,
    },
    {
        id: 'packaging',
        keywords: ['andere verpakking', 'ander formaat', 'verpakking', 'different packaging', 'other packaging', 'packaging', 'andere verpackung', 'verpackung', 'emballage', 'conditionnement'],
        answer: {
            nl: 'Is de bestelde verpakking niet leverbaar, dan sturen wij soms dezelfde hoeveelheid in een andere verpakking, bijvoorbeeld 2 × 500 ml in plaats van 1 liter. Een eventueel prijsverschil betalen wij. De verpakking kan er ook anders uitzien dan op de foto.\n\nKlopt er iets niet? Stuur ons een bericht met je ordernummer.',
            en: 'If the packaging you ordered is not available, we sometimes send the same quantity in different packaging, for example 2 × 500 ml instead of 1 litre. We cover any price difference. The packaging can also look different from the photo.\n\nIs something not right? Send us a message with your order number.',
        },
        offerContact: true,
    },
    {
        id: 'label',
        keywords: ['etiket', 'andere naam', 'andere productnaam', 'ander productnaam', 'op de label', 'op het label', 'on the label', 'different name', 'other name', 'etikett', 'anderer name', 'etiquette', 'autre nom'],
        answer: {
            nl: 'Chemische stoffen hebben vaak meerdere namen, en op het etiket staat soms de Engelse naam. Vergelijk het CAS-nummer op het etiket met dat op de productpagina: is het gelijk, dan heb je de juiste stof.\n\nIs het anders? Gebruik het product niet en stuur ons een bericht met een foto.',
            en: 'Chemical substances often have several names, and the label sometimes shows the English name. Compare the CAS number on the label with the one on the product page: if it is the same, you have the right substance.\n\nIs it different? Do not use the product and send us a message with a photo.',
        },
        offerContact: true,
    },
    {
        id: 'manual',
        keywords: ['handleiding', 'gebruiksaanwijzing', 'user manual', 'manual', 'anleitung', 'handbuch', "mode d'emploi"],
        answer: {
            nl: 'Bij apparatuur en ander labmateriaal zit de handleiding meestal in de doos. Niet gevonden? Stuur ons een bericht met de productnaam, dan helpen we je verder.\n\nVoor chemicaliën is er meestal geen handleiding; lees daarvoor het veiligheidsinformatieblad op de productpagina.',
            en: 'For equipment and other lab supplies the manual is usually in the box. Can\'t find it? Send us a message with the product name and we will help you.\n\nFor chemicals there is usually no manual; read the safety data sheet on the product page instead.',
        },
        offerContact: true,
    },
    {
        id: 'warranty',
        keywords: ['garantie', 'warranty', 'guarantee', 'gewahrleistung', 'defect', 'defekt', 'defectueux'],
        answer: {
            nl: 'Voor labmateriaal en apparatuur geldt de wettelijke garantie. Is een product bij ontvangst defect of voldoet het niet aan wat je mag verwachten, dan heb je recht op reparatie, vervanging of terugbetaling.\n\nVoor chemicaliën staan wij in voor de specificaties zolang het product ongeopend en goed bewaard is.',
            en: 'The legal warranty applies to lab supplies and equipment. If a product is defective on arrival or does not meet what you may reasonably expect, you are entitled to repair, replacement or a refund.\n\nFor chemicals we guarantee the specifications as long as the product is unopened and stored properly.',
        },
        offerContact: true,
    },
    {
        id: 'human',
        keywords: ['medewerker', 'mens', 'persoon', 'iemand spreken', 'bellen', 'telefoon', 'contact', 'human', 'person', 'agent', 'call', 'phone', 'mitarbeiter', 'mensch', 'anrufen', 'conseiller', 'humain', 'telephone'],
        answer: {
            nl: 'Bel ons op +31 255 700 210: maandag t/m donderdag 09:00–16:00 en vrijdag 09:00–12:00. Telefonisch spreken wij Nederlands en Engels.\n\nMailen kan in elke taal naar info@laboratoriumdiscounter.nl; meestal antwoorden we binnen 24 uur. Of stuur je vraag direct aan een medewerker met de knop hieronder.',
            en: 'Call us on +31 255 700 210: Monday to Thursday 09:00–16:00 and Friday 09:00–12:00. By phone we speak Dutch and English.\n\nYou are welcome to e-mail us in any language at info@laboratoriumdiscounter.nl; we usually reply within 24 hours. Or send your question straight to our team with the button below.',
        },
        offerContact: true,
    },
];

// Put the other languages next to the Dutch and English texts
for (const [code, language] of Object.entries(languages)) {
    for (const entry of faq) entry.answer[code] = language.faq[entry.id];
    const discount = faq.find((entry) => entry.id === 'discount');
    for (const part of ['offerIntro', 'offerMore', 'more']) discount[part][code] = language[part];
}

export function faqAnswer(entry, language) {
    return entry.answer[language] || entry.answer.en;
}

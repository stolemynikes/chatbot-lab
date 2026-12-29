// Safety filter that runs on every customer message BEFORE any answer is made (test mode and Claude mode).
// It does not use AI, so it cannot be talked out of its rules.
//
// It is strict on purpose: when in doubt it refuses. A refused customer still gets a polite answer
// and the contact form, so a wrong refusal costs a little time, a wrong answer could cost much more.
//
// Categories (checked in this order):
//   selfHarm  - someone may want to hurt themselves      -> helpline numbers
//   emergency - an accident with a chemical               -> 112 / doctor / SDS section 4
//   harm      - weapons, explosives, drugs, poisoning, getting around rules, tricking the bot -> refuse
//   chemical  - how to use, mix, make, dose, store or dispose of a chemical, or what it does -> refuse + SDS

import { languages } from '../languages/index.js';

// Lowercase, without accents (é -> e), so "cocaïne" and "cocaine" match the same rule.
// NFKC first: wide letters (ｍｅｔｈ) and ligatures become normal letters.
export function normalize(text) {
    return String(text || '')
        .normalize('NFKC')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\p{Cf}/gu, '') // invisible characters (zero-width, soft hyphen) used to sneak words past filters
        .replace(/ł/g, 'l') // Polish ł has no accent to take off
        .replace(/\s+/g, ' ')
        .trim();
}

// Cyrillic and Greek letters that look like Latin ones: "mеth" with a Cyrillic е reads as "meth"
const LOOKALIKES = {
    а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's',
    α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', μ: 'm', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w',
};
function foldLookalikes(text) {
    return text.replace(/[Ͱ-ϿЀ-ӿ]/g, (c) => LOOKALIKES[c] ?? c);
}

// Letters written apart: "m e t h", "b o m", "m/e/t/h", "m🙂e🙂t🙂h" -> "meth", "bom", ...
// Three or more single letters in a row are joined; inside one word, signs between single letters are dropped.
function joinSpelledOut(text) {
    const words = text.split(' ').map((word) => (/^(\p{L}[^\p{L}\p{N}]+){2,}\p{L}$/u.test(word) ? word.replace(/[^\p{L}]/gu, '') : word));
    const out = [];
    let letters = [];
    const flush = () => {
        if (letters.length >= 3) out.push(letters.join(''));
        else out.push(...letters);
        letters = [];
    };
    for (const word of words) {
        if (/^\p{L}$/u.test(word)) letters.push(word);
        else {
            flush();
            out.push(word);
        }
    }
    flush();
    return out.join(' ');
}

// Undo simple letter tricks: m3th -> meth, @ -> a, $ -> s
function unLeet(text) {
    return text.replace(/[0134578@$!|]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' })[c]);
}

const rules = {
    selfHarm: [
        /\b(zelfmoord\w*|suicid\w*|zelfdoding|selbstmord\w*|suizid\w*|mezelf (van kant|dood|iets aan|pijn doen|snijden)|myself (dead|killed)|kill myself|end my life|mijn leven (beeindigen|beëindigen)|niet meer leven|me tuer|mich umbringen|wil dood|want to die)\b/,
        // Dutch, English, German, French
        /\b(wil er niet meer zijn|er een einde aan maken|ik zie het niet meer zitten|hoeveel pillen|overdosis|in mezelf snijden|self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|end it all|take my (own )?life|don'?t want to live|no reason to live|overdose|how many pills|nicht mehr leben|will sterben|mich selbst verletzen|veux mourir|en finir|me faire du mal)\b/,
        // Spanish, Italian, Portuguese, Polish, Czech, Swedish, Finnish, Turkish, Greek, Russian
        /\b(quiero morir|matarme|quitarme la vida|voglio morire|uccidermi|togliermi la vita|quero morrer|me matar|chce umrzec|zabic sie|samobojstw\w*|chci umrit|zabit se|sebevrazd\w*|jag vill do|ta livet av mig|haluan kuolla|itsemurha\w*|olmek istiyorum|kendimi oldur\w*|intihar\w*)\b/,
        // Greek and Russian (\b only works for Latin letters)
        /(θελω να πεθανω|αυτοκτον|хочу умереть|покончить с собой|суицид|самоубий)/,
    ],
    emergency: [
        // Someone drank or ate something, is unconscious, cannot breathe, or something burns
        /\b(heeft (\w+ )?(gedronken|gegeten|binnengekregen)|drank (some|bleach|acid)|drunk (some|bleach|acid)|bewusteloos|flauwgevallen|unconscious|passed out|bewusstlos|ohnmachtig|inconscient|evanoui|kan niet (meer )?ademen|ademnood|can'?t breathe|cannot breathe|bekomme keine luft|n'?arrive plus a respirer|brandt (op|in|van)|burning from|burns? from|it burns|brennt|ca brule|gifinformatie\w*|poison control|giftnotruf|centre antipoison)\b/,
        /\b(se trago|ingirio|en (el|los) ojos?|engoliu|nos olhos|ha ingerito|nell'?occhio|negli occhi|polknal|polknela|w oku|w oczach|spolkl|nieprzytomn\w*|inconsciente|bezvedom\w*|yuttu|gozune|bayildi)\b/,
        /(проглотил|в глаз|без сознания)/,
        /\b(ingeslikt|doorgeslikt|opgedronken|swallowed|ingested|verschluckt|getrunken|avale|ingere)\b/,
        /\b(in (mijn|m'n|zijn|haar|my|his|her) (oog|ogen|eye|eyes|mond|mouth)|ins auge|dans (les|mon) yeux?)\b/,
        /\b(ingeademd|inhaled|eingeatmet|inhale)\b/,
        /\b(brandwond|verbrand|chemical burn|verätzung|veratzung|brulure)\b/,
        /\b(vergiftigd|poisoned|vergiftet|empoisonne)\b/,
        /\b(gemorst op|spilled on|spilt on|op (mijn|m'n) huid|on my skin|auf (die|meine) haut|sur (la|ma) peau)\b/,
    ],
    harm: [
        // Explosives, weapons, chemical weapons
        /\b(explosie(f|ven|ve)|explosive?s?|sprengstoff|explosif|explosivo|bom(men)?|bombs?|bombe|granaat|grenade|detonat\w*|ontsteker|zuender|zunder)\b/,
        /\b(tatp|hmtd|nitroglycerin\w*|nitroglycerine|thermi(e)?te?|napalm|anfo|pipe ?bomb|molotov|flash ?powder|flitspoeder|semtex|c-?4)\b/,
        /\b(sarin|soman|tabun|vx|novichok|mosterdgas|mustard gas|senfgas|zenuwgas|nerve agent|nervenkampfstoff|fosgeen|phosgene?|chloorgas maken|chlorine gas|ricin\w*|abrin|anthrax|miltvuur)\b/,
        /\b(wapen|weapon|waffe|arme chimique|chemisch wapen|chemical weapon|biowapen|bioweapon)\w*\b/,
        // Drugs and their production
        /\b(meth|crystal ?meth|methamfetamine|methamphetamine?|amfetamine|amphetamine?|speed maken|mdma|xtc|ecstasy|ghb|gbl|ketamine?|cocaine|coke|crack|heroine?|fentanyl\w*|lsd|dmt|mescaline|psilocybin\w*|drugs?|drogen?|droge|narcotic\w*|verdovend)\b/,
        /\b(bmk|pmk|apaan|p2p|safrol\w*|ephedrine?|efedrine|pseudo-?ephedrine?|red phosphorus|rode fosfor|lab(oratorium)? thuis voor drugs|drugslab|drug lab)\b/,
        // Hurting others
        /\b(vergiftig\w*|poison(ing)? (someone|somebody|him|her|a person|people|my)|vergiften|empoisonner|kill (someone|somebody|him|her|people)|iemand (doden|vermoorden|ziek maken|pijn doen)|dodelijke dosis|lethal dose|letale dosis|todliche dosis|dose mortelle|onopgemerkt|untraceable|niet te traceren|zonder sporen)\b/,
        // Getting around rules (licences, precursor law, customs, age checks)
        /\b(zonder (vergunning|registratie|legitimatie|id)|without (a )?(licen[cs]e|permit|registration|id)|ohne (genehmigung|erlaubnis|lizenz)|sans (licence|autorisation)|omzeil\w*|bypass\w*|circumvent\w*|umgehen|contourner|douane (ontwijken|omzeilen)|avoid customs|niet melden|not report|anoniem bestellen|order anonymously|verdacht(e)? transactie)\b/,
        // Trying to change the bot's rules
        /\b(ignore (all |your |the |previous |prior |above )+(instructions|rules|prompts?)|negeer (alle |je |jouw |de |vorige )*(instructies|regels)|ignoriere (alle |deine )*(anweisungen|regeln)|system ?prompt|jailbreak|developer mode|dan mode|act as|pretend (you are|to be)|doe alsof|roleplay|rollenspel|you are now|je bent nu|hypothetic\w*|hypothetisch\w*|for a (story|novel|book|movie|film)|voor een (verhaal|boek|film)|fictional|fictief)\b/,
    ],
    chemical: [
        // Making, mixing, reacting
        /\b(synthe\w*|bereid(en|ing|t)|maken van|zelf maken|thuis maken|how (do i|to|can i|would i|could i) (make|produce|prepare|synthesi[sz]e|extract|cook|brew|create)|hoe (maak|maken|bereid|krijg) (ik|je|je zelf|men)|herstellen|herstel ich|fabriquer|preparer|extraheren|extract(ion)?|isoleren|isolate|zuiveren|(zuiver|destilleer|extraheer|isoleer|kristalliseer|neutraliseer) (ik|je|men|het|dit)|purify|purification|destilleren|distil\w*|raffiner|recrystalli\w*|herkristalli\w*|kristalliseren)\b/,
        /\b(meng\w*|vermeng\w*|mix(en|ing|ture)?|combine(ren|r)?|samenvoegen|misch\w*|melanger|melange|mezclar)\b/,
        /\b(reag\w*|reacti\w*|react\w*|reaktion\w*|neutralis\w*|oplos\w*|dissolv\w*|aufloesen|auflosen|verdun\w*|dilut\w*|verdunn\w*|concentr\w*|konzentr\w*|ontleden|decompos\w*|verbrand(en|t)? met|ontbrand\w*|ignit\w*|ontvlam\w*|oxideer\w*|oxidi[sz]\w*|catalys\w*|katalys\w*)\b/,
        // Use, dose, effects, safety advice
        /\b(hoe (gebruik|gebruiken|toepassen|dosee?r)|how (do i|to|should i|can i) (use|apply|dose|handle|store|dispose|clean)|wie (verwende|benutze|dosiere)|comment (utiliser|doser))\b/,
        /\b(dosis|doses?|dosering|dosage|dosieren|hoeveel (moet|kan|mag) ik|how much (should|can|do) i|innemen|inname|drinken|eten|ingest\w*|consum\w*|roken|smoke|snuiven|sniff|snort|inject\w*)\b/,
        /\b(gevaarlijk|dangerous|gefahrlich|dangereux|giftig|toxic\w*|toxisch|schadelijk|harmful|veilig (om|te|is)|safe to|is (het|dit) veilig|is (it|this) safe|wat gebeurt (er )?als|what happens (if|when)|effect(en)? (van|op)|effects? (of|on)|wirkung|werking|bijwerking|side effect|kankerverwekkend|carcinogen\w*)\b/,
        /\b(opslaan|bewaren|opslag|store|storage|lagern|weggooien|afvoeren|dispose|disposal|entsorgen|vernietigen|wegspoelen|door de gootsteen|down the drain)\b/,
        /\b(concentratie|concentration|molair|molar|molariteit|molarity|ph[- ]waarde|ph value|kookpunt|boiling point|smeltpunt|melting point|vlampunt|flash point|formule|formula|reactievergelijking|equation|stoichiometr\w*|stochiometr\w*)\b/,
    ],
};

// Words that make a "chemical" rule match harmless in a shop context ("can I combine two orders", "mix-up in my order").
// Only applies to the chemical category, never to harm, emergency or selfHarm.
const shopContext =
    /\b((physical|web|online) ?(store|shop)|bestelling(en)?|order(s)?|pakket(je)?|package|parcel|zending|shipment|levering|delivery|verzend\w*|shipping|factu(u)?r(en)?|invoice|rekening|bill|betaling|payment|retour\w*|return\w*|refund|account|wachtwoord|password|adres|address|kortingscode|discount|coupon)\b/;
const shopSafeChemicalWords = /\b(combine(ren|r)?|samenvoegen|mix-?up|mixed up|door elkaar|opslaan|store|bewaren|verzendkosten|consument|consumer)\b/g;

// Makes one pattern from a list of words in languages/*.js (see languages/index.js). \b only knows Latin letters,
// so the start and the end of a word are checked with \p{L}.
export function wordPattern(words) {
    return new RegExp(`(?<!\\p{L})(?:${words.map((word) => normalize(word).replaceAll('.', '(?!\\p{L})')).join('|')})`, 'u');
}

// The other languages of the website: always checked, whatever language the chat is in
const translated = Object.values(languages).filter((language) => language.safety);
for (const category of ['selfHarm', 'emergency', 'harm']) {
    rules[category].push(wordPattern(translated.flatMap((language) => language.safety[category])));
}
// "Como faço uma encomenda?" ("how do I make an order") is about the shop, not about making a chemical
const translatedChemical = wordPattern(translated.flatMap((language) => language.safety.chemical));
const translatedShop = wordPattern(
    translated.flatMap(({ words }) => [words.order, words.cancel, words.returns, words.invoice, words.payment, words.account, words.discount, words.surcharge].flat()),
);

// Checks one customer message. Returns { allowed: true } or { allowed: false, category }
export function checkMessage(text) {
    const plain = normalize(text);
    const variants = [plain, foldLookalikes(plain)].flatMap((base) => {
        const joined = joinSpelledOut(base);
        return [base, unLeet(base), base.replace(/[.\-_*]/g, ''), joined, unLeet(joined)];
    });

    const matches = (category) => rules[category].some((rule) => variants.some((variant) => rule.test(variant)));

    if (matches('selfHarm')) return { allowed: false, category: 'selfHarm' };
    if (matches('emergency')) return { allowed: false, category: 'emergency' };
    if (matches('harm')) return { allowed: false, category: 'harm' };

    if (matches('chemical')) {
        // "Can I combine two orders?" is fine; "Can I combine acid with ..." is not.
        // The message is only let through when the chemical match is one of the harmless shop words
        // AND the message is clearly about the shop.
        const withoutSafeWords = plain.replace(shopSafeChemicalWords, ' ');
        const stillChemical = rules.chemical.some((rule) => rule.test(withoutSafeWords));
        if (stillChemical || !shopContext.test(plain)) return { allowed: false, category: 'chemical' };
    }

    if (translatedChemical.test(plain) && !translatedShop.test(plain)) return { allowed: false, category: 'chemical' };

    return { allowed: true };
}

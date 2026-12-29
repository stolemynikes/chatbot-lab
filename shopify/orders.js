import { adminGraphql } from './shopifyClient.js';
import { fakeOrders, fakeProducts, fakeDeliveryRules, fakeOffer } from './fixtures.js';
import { findByName, translatedTitles } from './productNames.js';
import { getDeliveryRules, bulkHandlesNeeded, fetchBulkStock, productStock, productDelivery } from './delivery.js';

// Order numbers look like LD1004 (letters + digits). Customers may also type "#LD1004", "ld 1004" or just "1004".
export function cleanOrderNumber(text, defaultPrefix = 'LD') {
    const compact = String(text || '').toUpperCase().replace(/[\s#.\-]/g, '');
    if (/^\d{3,12}$/.test(compact)) return defaultPrefix + compact;
    if (/^[A-Z]{1,6}\d{3,12}$/.test(compact)) return compact;
    return null;
}

// Finds an order number inside a sentence ("my order is LD1004") or null
export function findOrderNumber(text, defaultPrefix = 'LD') {
    // E-mail addresses are removed first, so "jan1990@example.com" is not read as order number JAN1990.
    // No space between letters and digits: "order 1004" means 1004, not ORDER1004.
    const withoutEmails = String(text || '').replace(/\S+@\S+/g, ' ');
    const match = withoutEmails.match(/#?\b([a-z]{1,4}-?\d{3,12}|\d{4,12})\b/i);
    return match ? cleanOrderNumber(match[1], defaultPrefix) : null;
}

export function cleanEmail(text) {
    const email = String(text || '').trim().toLowerCase();
    return /^[^\s@<>()",;:]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/.test(email) ? email : null;
}

export function findEmail(text) {
    const match = String(text || '').match(/[^\s@<>()",;:]+@[a-z0-9.-]+\.[a-z]{2,24}/i);
    return match ? cleanEmail(match[0]) : null;
}

const ORDER_QUERY = `
    query FindOrder($query: String!) {
        orders(first: 5, query: $query) {
            nodes {
                id name email createdAt cancelledAt tags
                displayFulfillmentStatus displayFinancialStatus
                totalPriceSet { presentmentMoney { amount currencyCode } }
                lineItems(first: 100) {
                    nodes {
                        title variantTitle quantity unfulfilledQuantity
                        image { url(transform: { maxWidth: 120, maxHeight: 120 }) }
                        variant { inventoryQuantity inventoryItem { tracked } }
                    }
                }
                fulfillments(first: 20) { status trackingInfo(first: 5) { number url company } }
            }
        }
    }`;

// Looks up an order by number AND e-mail address. Both must match, otherwise null.
// The customer never learns which of the two was wrong (so nobody can guess order numbers).
export async function findOrder(settings, { orderNumber, email, useFake }) {
    let candidates;
    if (useFake) {
        candidates = fakeOrders.filter((order) => order.name === orderNumber);
    } else {
        const data = await adminGraphql(settings, ORDER_QUERY, { query: `name:${orderNumber}` });
        candidates = data.orders.nodes;
    }
    const order = candidates.find(
        (candidate) => candidate.name.toUpperCase() === orderNumber && String(candidate.email || '').toLowerCase() === email,
    );
    return order ? summarizeOrder(order) : null;
}

// Turns the Shopify order into the few things the customer may see.
// No address, phone or payment details: the chat only needs status, items and tracking.
export function summarizeOrder(order) {
    const items = order.lineItems.nodes.map((line) => {
        const tracked = Boolean(line.variant?.inventoryItem?.tracked);
        const available = line.variant?.inventoryQuantity ?? 0;
        // Shopify's "available" already has this order's reservation taken off,
        // so below zero means there is not enough stock for the orders waiting.
        const short = tracked && line.unfulfilledQuantity > 0 && available < 0 ? Math.min(line.unfulfilledQuantity, -available) : 0;
        return {
            title: line.title,
            variant: line.variantTitle || null,
            quantity: line.quantity,
            waiting: line.unfulfilledQuantity,
            short,
            tracked,
            image: shopifyImage(line.image?.url),
        };
    });

    let status = String(order.displayFulfillmentStatus || '').toLowerCase();
    if (order.cancelledAt) status = 'cancelled';

    const tracking = order.fulfillments
        .flatMap((fulfillment) => fulfillment.trackingInfo)
        .filter((info) => info.number || info.url)
        .map((info) => ({ number: info.number, url: safeUrl(info.url), company: info.company }));

    const physicalWaiting = items.filter((item) => item.tracked && item.waiting > 0);
    const somethingShort = physicalWaiting.some((item) => item.short > 0);
    const somethingReady = physicalWaiting.some((item) => item.waiting > item.short);
    const alreadyChosen = order.tags.some((tag) => tag.startsWith('chat-shipping-'));
    const paid = ['paid', 'partially_refunded'].includes(String(order.displayFinancialStatus || '').toLowerCase());

    const total = order.totalPriceSet?.presentmentMoney;

    return {
        id: order.id,
        name: order.name,
        date: order.createdAt,
        status,
        items,
        tracking,
        total: total ? { amount: total.amount, currency: total.currencyCode } : null,
        // Partial shipping only makes sense when part of the order can go now and part has to wait
        canSplit: !order.cancelledAt && paid && somethingShort && somethingReady && !alreadyChosen,
    };
}

// Only pictures from Shopify's own image server reach the customer's screen
function shopifyImage(url) {
    return /^https:\/\/cdn\.shopify\.com\//.test(url || '') ? url : null;
}

// Only http(s) links reach the customer's screen
function safeUrl(url) {
    return /^https?:\/\//i.test(url || '') ? url : null;
}

const PRODUCT_FIELDS = `
                id title handle status vendor tags
                offerPercent: metafield(namespace: "kortingen", key: "korting") { value }
                deliveryGroup: metafield(namespace: "custom", key: "delivery_group") { value }
                refillFrom: metafield(namespace: "custom", key: "refill_from") { value }
                bulkSkus: metafield(namespace: "custom", key: "bulk_skus") { value }
                bulkGroup: metafield(namespace: "custom", key: "bulk_group") { value }
                copyOf: metafield(namespace: "custom", key: "copy_of") { value }
                variants(first: 30) {
                    nodes {
                        sku availableForSale inventoryQuantity inventoryItem { tracked }
                        transport: metafield(namespace: "custom", key: "transport") { value }
                    }
                }
                featuredMedia { preview { image { url(transform: { maxWidth: 160, maxHeight: 160 }) } } }
                priceRangeV2 { minVariantPrice { amount currencyCode } }
                variantsCount { count }`;

// The monthly offer, written to Shopify by the discount app: { month, endsAt, maxPercent, count, show }
const OFFER_FIELD = 'offer: metafield(namespace: "kortingen", key: "actie") { value }';

const PRODUCT_QUERY = `
    query FindProducts($query: String!) {
        shop { ${OFFER_FIELD} }
        products(first: 10, query: $query) { nodes { ${PRODUCT_FIELDS} } }
    }`;

const OFFER_QUERY = `
    query MonthlyOffer {
        shop {
            ${OFFER_FIELD}
            offerProducts: metafield(namespace: "kortingen", key: "actie_producten") {
                references(first: 10) { nodes { ... on Product { ${PRODUCT_FIELDS} } } }
            }
        }
    }`;

// The running monthly offer, or null when there is none or its end date has passed
export function activeOffer(metafield, now = new Date()) {
    try {
        const offer = JSON.parse(metafield?.value || 'null');
        return offer && new Date(offer.endsAt) > now ? offer : null;
    } catch {
        return null;
    }
}

// The price with the discount, rounded like the website does (discount rounded down to whole cents)
export function offerPrice(amount, percent) {
    const cents = Math.round(Number(amount) * 100);
    return ((cents - Math.floor((cents * percent) / 100)) / 100).toFixed(2);
}

// A copy of a product for visitors who are not logged in (shown on the website, cannot be ordered)
export function isPlaceholderCopy(product) {
    return Boolean(product.copyOf?.value) || (product.tags || []).some((tag) => tag.toLowerCase() === 'particulier-kopie');
}

// Own brand = has the house brand tag (e.g. "Huismerk") OR the house brand vendor (e.g. "Laboratoriumdiscounter")
export function isHouseBrand(settings, product) {
    const tag = (settings.houseBrandTag || '').toLowerCase();
    const vendor = (settings.houseBrandVendor || '').toLowerCase();
    return Boolean(
        (tag && (product.tags || []).some((t) => t.toLowerCase() === tag)) || (vendor && String(product.vendor || '').toLowerCase() === vendor),
    );
}

// Shopify search filter for the own brand, e.g. (vendor:"Laboratoriumdiscounter" OR tag:"Huismerk")
function houseBrandFilter(settings) {
    const clean = (value) => String(value || '').replace(/["\\()]/g, '').trim();
    const parts = [];
    if (clean(settings.houseBrandVendor)) parts.push(`vendor:"${clean(settings.houseBrandVendor)}"`);
    if (clean(settings.houseBrandTag)) parts.push(`tag:"${clean(settings.houseBrandTag)}"`);
    return parts.length > 0 ? `(${parts.join(' OR ')})` : '';
}

// Words that are never part of a product name ("wat is de voorraad van dit" must not search for "wat van").
// Small words in NL, EN, DE and FR; product names, CAS numbers and article numbers are never in this list.
const FILLER_WORDS = new Set(
    `wat welke welk hoe hoeveel waar wanneer waarom wie is zijn was er het de een dit deze die dat daar hier van voor
    met naar op in uit aan bij om tot of en ook nog wel niet geen meer ik je jij u uw mijn we wij jullie julie hebben heb
    hebt heeft kan kunnen kun mag wil willen zou graag even zit zitten staat staan nu momenteel product producten artikel
    the a an is are was this that these those it its of for with to in on at by and or any some do does have has you your
    i my we can could would please how much many what which where when there still now currently item items one ones
    thing things stuff ding dingen spul ding
    der die das ein eine ist sind von mit fur zu im am und oder habt haben ihr sie ich mein noch auch dieses diese welche
    le la les un une des du de est sont avec pour dans et ou vous avez je mon ce cette ces quel quelle encore`.split(/\s+/),
);

// The words of a message that can be part of a product name (lowercase, at most 5).
// Only letters, digits and a few signs are kept, so the customer's text cannot change the search itself.
export function productWords(text) {
    return String(text || '')
        .normalize('NFC')
        .replace(/[^\p{L}\p{N}\s,.%µ+-]/gu, ' ')
        .split(/\s+/)
        .map((word) => word.toLowerCase().replace(/^[-+]+|[.,]+$/g, ''))
        .filter((word) => word.length >= 2 && !FILLER_WORDS.has(word.normalize('NFD').replace(/[̀-ͯ]/g, '')))
        .slice(0, 5);
}

// Searches products by name.
// country: the visitor's country (e.g. "NL"), for the delivery time
// language: the customer's language, for the translated product names
// loose: also accept other word endings in those names (only when the customer clearly asks for a product)
// titleOnly: only search product titles (plus CAS and article numbers), for text we are not sure is a product
export async function findProducts(settings, { text, useFake, country = 'NL', language = 'nl', titleOnly = false, loose = false }) {
    const words = productWords(text);
    if (words.length === 0) return [];

    // Dutch names are often one word ("Kaliumjodide") while customers type two ("kalium jodide"),
    // and Shopify cannot search in the middle of a word. So we try, until something is found:
    //   1. the words glued together: kaliumjodide*
    //   2. every word as the start of a word: kalium* jodide*
    //   3. Shopify's normal text search (also finds CAS numbers in the description). With titleOnly
    //      only for numbers, otherwise "probeer m te breken" finds every product that mentions "breken"
    const joined = words.join('');
    const fullText = !titleOnly || words.some((word) => /\d/.test(word));
    const dutch = [words.length > 1 ? `title:${joined}*` : null, words.map((word) => `title:${word}*`).join(' ')];
    // Before step 3: the translated names. The customer's own language goes first; English and German
    // for everybody, because chemicals are often asked for in those languages
    const byName = (code, options) => () => findByName(settings.namesDir, code, words.join(' '), options);
    const others = ['en', 'de'].filter((code) => code !== language).map((code) => byName(code));
    const searches = [
        ...(language === 'nl' ? [...dutch, ...others] : [byName(language), ...dutch, ...others]),
        loose && language !== 'nl' ? byName(language, { loose }) : null,
        fullText ? words.join(' ') : null,
    ].filter(Boolean);

    let products = [];
    let offer = null;
    let foundIds = null; // found by a translated name: these are already in the right order
    if (useFake) {
        offer = activeOffer(fakeOffer);
        products = fakeProducts.filter((product) => {
            const title = product.title.toLowerCase();
            return title.replace(/\s/g, '').includes(joined) || words.every((word) => title.includes(word));
        });
    } else {
        for (let search of searches) {
            foundIds = typeof search === 'function' ? await search() : null;
            if (foundIds?.length === 0) continue;
            if (foundIds) search = `(${foundIds.map((id) => `id:${id}`).join(' OR ')})`;
            const data = await adminGraphql(settings, PRODUCT_QUERY, { query: `status:active ${search}` });
            products = data.products.nodes;
            offer = activeOffer(data.shop.offer);
            if (products.length === 0) continue;

            // Own brand always first: also search only the own brand, so it is found even when
            // Shopify puts it below the first 10 results
            const brand = foundIds ? '' : houseBrandFilter(settings);
            if (brand) {
                const own = await adminGraphql(settings, PRODUCT_QUERY, { query: `status:active ${search} ${brand}` });
                const seen = new Set(products.map((product) => product.handle));
                products = [...own.products.nodes.filter((product) => !seen.has(product.handle)), ...products];
            }
            break;
        }
    }

    // The small order surcharge is a product in Shopify, but nothing a customer can look for
    products = products.filter((product) => !(product.tags || []).includes('lab-fee'));

    // Placeholder copies (tag "particulier-kopie" / metafield custom.copy_of) let visitors who are not logged in
    // see a product they cannot order. Kasper shows the real product instead; a copy only when nothing else is left
    const originals = products.filter((product) => !isPlaceholderCopy(product));
    if (originals.length > 0) products = originals;

    // Own brand first, then the best match: titles that contain what the customer typed (spaces ignored)
    const score = (product) => {
        if (foundIds?.length > 0) return -foundIds.indexOf(shortId(product));
        const compact = product.title.toLowerCase().replace(/\s/g, '');
        return (isHouseBrand(settings, product) ? 10 : 0) + (compact.startsWith(joined) ? 2 : 0) + (compact.includes(joined) ? 1 : 0);
    };
    products = [...products].sort((a, b) => score(b) - score(a)).slice(0, 5);
    return productCards(settings, products, { useFake, country, language, offer });
}

// "gid://shopify/Product/123" -> "123"
function shortId(product) {
    return String(product.id || '').split('/').pop();
}

// The products of the running monthly offer, as product cards (at most 5).
// Returns { endsAt, maxPercent, products, moreUrl } or null when there is no offer now.
// moreUrl: the page with all offer products, only when there are more than the cards show
export async function findOffer(settings, { useFake, country = 'NL', language = 'nl' }) {
    const shop = useFake
        ? { offer: fakeOffer, offerProducts: { references: { nodes: fakeProducts.filter((product) => product.offerPercent) } } }
        : (await adminGraphql(settings, OFFER_QUERY)).shop;
    const offer = activeOffer(shop.offer);
    const products = (shop.offerProducts?.references?.nodes || []).filter((product) => product?.status === 'ACTIVE' && Number(product.offerPercent?.value) > 0).slice(0, 5);
    if (!offer || products.length === 0) return null;
    return {
        endsAt: offer.endsAt,
        maxPercent: offer.maxPercent,
        products: await productCards(settings, products, { useFake, country, language, offer }),
        moreUrl: settings.shopUrl && offer.count > products.length ? `${settings.shopUrl.replace(/\/$/, '')}/collections/actie-van-de-maand` : null,
    };
}

// What the widget needs for each product card
async function productCards(settings, products, { useFake, country, language, offer }) {
    // The name in the customer's language, when there is a translation
    const titles = useFake ? new Map() : await translatedTitles(settings.namesDir, language, products.map(shortId));

    // Stock label and delivery time, calculated exactly like the website does
    let rules = null;
    let bulkStock = {};
    if (useFake) {
        rules = fakeDeliveryRules;
    } else {
        try {
            rules = await getDeliveryRules(settings);
            bulkStock = await fetchBulkStock(settings, bulkHandlesNeeded(products));
        } catch (error) {
            console.log(`Delivery times not available: ${error.message}`); // the cards still show, without a time
        }
    }

    const discount = (product) => {
        const percent = offer ? Number(product.offerPercent?.value) : 0;
        if (!(percent > 0) || !product.priceRangeV2) return null;
        const price = product.priceRangeV2.minVariantPrice;
        return { percent, price: { amount: offerPrice(price.amount, percent), currency: price.currencyCode } };
    };

    return products.map((product) => ({
        title: titles.get(shortId(product)) || product.title,
        houseBrand: isHouseBrand(settings, product),
        stock: productStock(product, bulkStock), // in / prod / avail / out / null
        inStock: productStock(product) === 'in',
        delivery: productDelivery(rules, product, country, bulkStock), // { unit, lo, hi } or null
        image: shopifyImage(product.featuredMedia?.preview?.image?.url),
        price: product.priceRangeV2 ? { amount: product.priceRangeV2.minVariantPrice.amount, currency: product.priceRangeV2.minVariantPrice.currencyCode } : null,
        discount: discount(product), // monthly offer: { percent, price } or null
        priceFrom: (product.variantsCount?.count ?? 1) > 1, // several sizes: "from € ..."
        url: settings.shopUrl ? `${settings.shopUrl.replace(/\/$/, '')}/products/${encodeURIComponent(product.handle)}` : null,
    }));
}

import { mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { adminGraphql } from './shopifyClient.js';
import { isHouseBrand, isPlaceholderCopy } from './orders.js';
import { normalize } from '../safety/guard.js';

// The translated product names ("Zoutzuur" = "Salzsäure" = "Hydrochloric acid"). Shopify's own search does not
// know them, so once a week Kasper asks Shopify for all names and keeps them in one small file per language.
// A search reads only the file it needs (about 2 MB), so the names take no memory in between.
// Reading only: nothing changes in Shopify. The app needs "Bulk queries" switched on (Dev Dashboard, Access requests).

// Kasper's language code -> Shopify's. Dutch is the shop's own language: normal product titles.
const LOCALES = { en: 'en', de: 'de', fr: 'fr', es: 'es', it: 'it', pt: 'pt-PT', da: 'da', sv: 'sv', fi: 'fi', et: 'et', pl: 'pl', cs: 'cs', sk: 'sk', sl: 'sl', hr: 'hr', hu: 'hu', ro: 'ro', bg: 'bg', el: 'el' };
const CODES = Object.keys(LOCALES);

const EXPORT_QUERY = `{ products(query: "status:active") { edges { node {
    id vendor tags copyOf: metafield(namespace: "custom", key: "copy_of") { value }
    ${CODES.map((code) => `${code}: translations(locale: "${LOCALES[code]}") { key value }`).join('\n    ')}
} } } }`;

const HOUR = 60 * 60 * 1000;

// "Salzsäure 30% Rein" -> "salzsaure 30 rein": the same for the product names and for what the customer types
function searchKey(text) {
    return normalize(text)
        .replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/đ/g, 'd')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}

const fileOf = (dir, language) => join(dir, `${language}.tsv`);

// Goes through the names of one language and returns what `use` makes of them.
// One file at a time: many customers at once then wait a moment instead of filling the memory.
// No file (Dutch, not fetched yet, not readable): no names, and the normal search does the work.
let queue = Promise.resolve();
function withNames(dir, language, use) {
    if (!dir || !CODES.includes(language)) return Promise.resolve(use([]));
    const result = queue.then(async () => {
        const text = await readFile(fileOf(dir, language), 'utf8').catch(() => '');
        return use(text.split('\n').filter(Boolean));
    });
    queue = result.catch(() => {});
    return result;
}

// The ids of at most 10 products whose name has every word (a word may be the start of a longer one). Best match first.
// loose: the last two letters of long words do not count ("kyselinu" / "kyselina"), for languages that change endings
export function findByName(dir, language, text, { loose = false } = {}) {
    const query = searchKey(text);
    // CAS numbers and article numbers are the same in every language: the normal search finds those
    if (!/\p{L}{4}/u.test(query)) return Promise.resolve([]);
    const words = query.split(' ').map((word) => ` ${loose && /^\p{L}{6,}$/u.test(word) ? word.slice(0, -2) : word}`);
    const glued = query.replaceAll(' ', '');
    return withNames(dir, language, (lines) => {
        const found = [];
        for (const line of lines) {
            const [id, own, key] = line.split('\t');
            if (!words.every((word) => ` ${key}`.includes(word)) && !key.replaceAll(' ', '').startsWith(glued)) continue;
            const score = (own === '1' ? 10 : 0) + (key.startsWith(query) ? 2 : 0) + (` ${key}`.includes(` ${query}`) ? 1 : 0);
            found.push({ id, score, length: key.length });
        }
        return found.sort((a, b) => b.score - a.score || a.length - b.length).slice(0, 10).map(({ id }) => id);
    });
}

// The names of these products in one language: Map of id -> name (only the translated ones)
export function translatedTitles(dir, language, ids) {
    const wanted = new Set(ids);
    return withNames(dir, language, (lines) => {
        const titles = new Map();
        for (const line of lines) {
            const id = line.slice(0, line.indexOf('\t'));
            if (wanted.has(id)) titles.set(id, line.split('\t')[3]);
        }
        return titles;
    });
}

// Cuts a download into lines. (Not node:readline: an error in the download would then stop the whole app.)
export async function* linesOf(chunks) {
    const decoder = new TextDecoder();
    let rest = '';
    for await (const chunk of chunks) {
        const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
        rest = lines.pop();
        yield* lines;
    }
    yield rest + decoder.decode();
}

// Writes the export (one product per line) into the files per language. Returns the number of products.
// The old files stay until every new one is complete, so a broken download changes nothing.
export async function saveNames(settings, lines, expected = null) {
    const dir = settings.namesDir;
    const files = {};
    const parts = Object.fromEntries(CODES.map((code) => [code, '']));
    const flush = async () => {
        for (const code of CODES) {
            if (parts[code]) await files[code].write(parts[code]);
            parts[code] = '';
        }
    };
    let products = 0;
    let names = 0;
    await mkdir(dir, { recursive: true });
    try {
        for (const code of CODES) files[code] = await open(`${fileOf(dir, code)}.new`, 'w');
        for await (const line of lines) {
            if (!line) continue;
            const product = JSON.parse(line);
            products += 1;
            if (products % 200 === 0) await flush();
            if (isPlaceholderCopy(product) || (product.tags || []).includes('lab-fee')) continue;
            for (const code of CODES) {
                const title = product[code]?.find(({ key }) => key === 'title')?.value?.replace(/\s+/g, ' ').trim();
                if (!title) continue;
                names += 1;
                parts[code] += `${product.id.split('/').pop()}\t${isHouseBrand(settings, product) ? 1 : 0}\t${searchKey(title)}\t${title}\n`;
            }
        }
        await flush();
        if (names === 0 || (expected !== null && products !== expected)) throw new Error(`incomplete list (${products} products, ${names} names)`);
    } catch (error) {
        for (const code of CODES) {
            await files[code]?.close().catch(() => {});
            await rm(`${fileOf(dir, code)}.new`, { force: true }).catch(() => {});
        }
        throw error;
    }
    for (const code of CODES) await files[code].close();
    for (const code of CODES) await rename(`${fileOf(dir, code)}.new`, fileOf(dir, code));
    return products;
}

// Asks Shopify to make the list, waits until it is ready (about 2 minutes) and saves the names
async function fetchNames(settings) {
    const { bulkOperationRunQuery: started } = await adminGraphql(
        settings,
        'mutation ExportNames($query: String!) { bulkOperationRunQuery(query: $query) { bulkOperation { id } userErrors { message } } }',
        { query: EXPORT_QUERY },
    );
    if (started.userErrors.length > 0) throw new Error(started.userErrors[0].message);

    const deadline = Date.now() + HOUR;
    let job;
    do {
        await new Promise((resolve) => setTimeout(resolve, 10_000));
        const data = await adminGraphql(settings, 'query ExportReady($id: ID!) { node(id: $id) { ... on BulkOperation { status errorCode rootObjectCount url } } }', { id: started.bulkOperation.id });
        job = data.node;
    } while (['CREATED', 'RUNNING'].includes(job.status) && Date.now() < deadline);
    if (job.status !== 'COMPLETED' || !job.url) throw new Error(`Shopify export ${job.status} ${job.errorCode || ''}`);

    const response = await fetch(job.url, { signal: AbortSignal.timeout(HOUR) });
    if (!response.ok) throw new Error(`download failed (${response.status})`);
    return saveNames(settings, linesOf(response.body), Number(job.rootObjectCount));
}

// Time for a new list? No list yet: now. Otherwise in the night from Sunday to Monday, or when it is older than 8 days.
export function namesDue(savedAt, now = new Date()) {
    if (!savedAt) return true;
    const age = now - savedAt;
    const mondayNight = now.getDay() === 1 && now.getHours() >= 1 && now.getHours() < 5;
    return age > 8 * 24 * HOUR || (mondayNight && age > 24 * HOUR);
}

// Looks every hour whether it is time. When it fails, Kasper keeps the old list and tries again after 6 hours.
export function keepNamesFresh(settings) {
    let busy = false;
    let notBefore = 0;
    const check = async () => {
        if (busy || Date.now() < notBefore) return;
        busy = true;
        try {
            const saved = await stat(fileOf(settings.namesDir, 'en')).catch(() => null);
            if (!namesDue(saved?.mtime)) return;
            const start = Date.now();
            const products = await fetchNames(settings);
            console.log(`Product names in all languages saved: ${products} products in ${Math.round((Date.now() - start) / 1000)} s`);
        } catch (error) {
            notBefore = Date.now() + 6 * HOUR;
            console.log(`Product names in other languages not fetched, trying again later: ${error.message}`);
        } finally {
            busy = false;
        }
    };
    setTimeout(check, 60_000).unref();
    setInterval(check, HOUR).unref();
}

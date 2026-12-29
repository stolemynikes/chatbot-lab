import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findByName, linesOf, namesDue, saveNames, translatedTitles } from '../shopify/productNames.js';

const title = (value) => [{ key: 'body_html', value: '<p>x</p>' }, { key: 'title', value }];
const product = (id, names, more = {}) => JSON.stringify({ id: `gid://shopify/Product/${id}`, vendor: 'Carl Roth', tags: [], copyOf: null, ...Object.fromEntries(Object.entries(names).map(([code, name]) => [code, title(name)])), ...more });
const list = [
    product(1, { de: 'Salzsäure 37% ROTIPURAN®', en: 'Hydrochloric acid 37% ROTIPURAN®' }),
    product(2, { de: 'Salzsäure 30% Rein', en: 'Hydrochloric acid 30% Pure', cs: 'Kyselina chlorovodíková 30%' }, { tags: ['Huismerk'] }),
    product(3, { de: 'Kaliumchlorid ≥99 %', en: 'Potassium chloride ≥99 %' }),
    product(4, { en: 'Hydrochloric acid copy' }, { tags: ['particulier-kopie'] }),
    product(5, {}),
];
const withDir = async (run) => {
    const dir = await mkdtemp(join(tmpdir(), 'kasper-names-'));
    try {
        await run({ namesDir: dir, houseBrandTag: 'Huismerk' }, dir);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
};

test('products are found by their translated name, own brand first, no copies', () =>
    withDir(async (settings, dir) => {
        assert.equal(await saveNames(settings, list, 5), 5);
        assert.deepEqual(await findByName(dir, 'de', 'Salzsäure'), ['2', '1']);
        assert.deepEqual(await findByName(dir, 'de', 'salzsaure'), ['2', '1']);
        assert.deepEqual(await findByName(dir, 'en', 'hydrochloric acid'), ['2', '1']);
        assert.deepEqual(await findByName(dir, 'de', 'kalium chlorid'), ['3']);
        assert.deepEqual(await findByName(dir, 'cs', 'kyselinu chlorovodíkovou'), []);
        assert.deepEqual(await findByName(dir, 'cs', 'kyselinu chlorovodíkovou', { loose: true }), ['2']);
        assert.deepEqual([...(await translatedTitles(dir, 'de', ['3', '5']))], [['3', 'Kaliumchlorid ≥99 %']]);
    }));

test('no list yet, a strange language or a strange question: nothing found, no error', () =>
    withDir(async (settings, dir) => {
        assert.deepEqual(await findByName(dir, 'de', 'Salzsäure'), []);
        await saveNames(settings, list);
        for (const language of ['nl', '../../.env', 'constructor', undefined]) assert.deepEqual(await findByName(dir, language, 'Salzsäure'), []);
        for (const text of ['', '7647-01-0', '(((( [a-z', '\t\n', 'x'.repeat(5000)]) assert.deepEqual(await findByName(dir, 'de', text), []);
    }));

test('a broken or incomplete download keeps the old list and leaves nothing behind', () =>
    withDir(async (settings, dir) => {
        await saveNames(settings, list);
        const before = await readFile(join(dir, 'de.tsv'), 'utf8');
        async function* broken() {
            yield new TextEncoder().encode(`${list[2]}\n{"id":"gid:`);
            throw new Error('connection lost');
        }
        await assert.rejects(saveNames(settings, linesOf(broken())), /connection lost/);
        await assert.rejects(saveNames(settings, ['{"half a li']));
        await assert.rejects(saveNames(settings, list, 6), /incomplete/);
        await assert.rejects(saveNames(settings, []), /incomplete/);
        assert.equal(await readFile(join(dir, 'de.tsv'), 'utf8'), before);
        assert.ok((await readdir(dir)).every((name) => name.endsWith('.tsv')));
    }));

test('lines and letters that are cut in two by the download come out whole', async () => {
    const bytes = new TextEncoder().encode('Salzsäure\nχλωριούχο\n');
    const lines = [];
    for await (const line of linesOf([...bytes].map((byte) => Uint8Array.of(byte)))) lines.push(line);
    assert.deepEqual(lines, ['Salzsäure', 'χλωριούχο', '']);
});

test('a new list is fetched in the night to Monday, or when the list is missing or too old', () => {
    const monday = new Date(2026, 11, 14, 2, 0);
    assert.equal(namesDue(undefined), true);
    assert.equal(namesDue(new Date(2026, 11, 7, 2, 5), monday), true);
    assert.equal(namesDue(new Date(2026, 11, 14, 1, 5), monday), false);
    assert.equal(namesDue(new Date(2026, 11, 10), new Date(2026, 11, 14, 14, 0)), false);
    assert.equal(namesDue(new Date(2026, 11, 1), new Date(2026, 11, 10, 14, 0)), true);
});

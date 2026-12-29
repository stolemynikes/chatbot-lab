import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { visitorKey, setTrustCloudflare, visitorBrake } from '../routes/rateLimit.js';
import { deleteOldContactRequests } from '../email/contactRequest.js';
import { Conversations } from '../chat/conversations.js';
import { testReply } from '../chat/testBrain.js';
import { createClaudeReply } from '../chat/claudeBrain.js';

const request = (ip, cfHeader) => ({ ip, get: (name) => (name === 'cf-connecting-ip' ? cfHeader : undefined) });

test('the Cloudflare header is only trusted behind the tunnel', () => {
    setTrustCloudflare(false);
    assert.equal(visitorKey(request('10.0.0.5', '1.2.3.4')), '10.0.0.5'); // a fake header changes nothing
    setTrustCloudflare(true);
    assert.equal(visitorKey(request('172.18.0.3', '1.2.3.4')), '1.2.3.4');
    assert.equal(visitorKey(request('172.18.0.3', undefined)), '172.18.0.3');
    setTrustCloudflare(false);
});

test('all IPv6 addresses of one connection are one visitor', () => {
    const key = (ip) => visitorKey(request(ip));
    assert.equal(key('2001:db8:1:1::1'), key('2001:0DB8:0001:0001:aaaa:bbbb:cccc:dddd'));
    assert.notEqual(key('2001:db8:1:1::1'), key('2001:db8:1:2::1'));
    assert.equal(key('2001:db8::1'), '2001:db8:0:0');
    assert.equal(key('::ffff:1.2.3.4'), '::ffff:1.2.3.4');
    assert.notEqual(key('1.2.3.4'), key('1.2.3.5'));
});

test('order lookups at the same moment are all counted before the search', async () => {
    const brake = visitorBrake({ max: 3, minutes: 60, label: 'test' });
    const deps = { shopify: {}, useFakeShopify: true, splitMode: 'off', limits: { maxOrderLookupFailures: 5 }, lookupAllowed: () => brake.allowed('a'), lookupFailed: () => brake.count('a') };
    const chats = Array.from({ length: 6 }, () => new Conversations().start('nl'));
    const answers = await Promise.all(chats.map((chat) => testReply(chat, 'LD9099 x@example.com', deps)));
    assert.equal(answers.filter((answer) => answer.contactTopic === 'order').length, 3); // blocked
});

test('above the hourly maximum Claude is not asked', async () => {
    let asked = 0;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => { asked += 1; return new Response('{}', { status: 401 }); };
    try {
        const reply = createClaudeReply({ apiKey: 'sk-ant-test', model: 'test' });
        const deps = { shopify: {}, useFakeShopify: true, splitMode: 'off', limits: {}, claudeAllowed: () => false };
        const answer = await reply(new Conversations().start('nl'), 'Heb ik garantie?', deps);
        assert.match(answer.text, /wettelijke garantie/); // the keywords still answer
        assert.equal(asked, 0);
    } finally {
        globalThis.fetch = realFetch;
    }
});

test('the visitor brake stops after the maximum', () => {
    const brake = visitorBrake({ max: 2, minutes: 60, label: 'test' });
    assert.equal(brake.allowed('a'), true);
    brake.count('a');
    brake.count('a');
    assert.equal(brake.allowed('a'), false);
    assert.equal(brake.allowed('b'), true); // other visitors are not affected
});

test('contact requests older than the retention period are deleted', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'casper-contact-'));
    const old = path.join(dir, 'old.txt');
    const fresh = path.join(dir, 'fresh.txt');
    fs.writeFileSync(old, 'x');
    fs.writeFileSync(fresh, 'x');
    const hundredDaysAgo = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000);
    fs.utimesSync(old, hundredDaysAgo, hundredDaysAgo);

    deleteOldContactRequests({ saveDir: dir, keepDays: 90 });
    assert.equal(fs.existsSync(old), false);
    assert.equal(fs.existsSync(fresh), true);
    fs.rmSync(dir, { recursive: true, force: true });
});

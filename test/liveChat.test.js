import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

import { ChatStore, findDetails, chatIdFor } from '../chat/store.js';
import { LiveDesk, agentName } from '../chat/live.js';
import { Conversations } from '../chat/conversations.js';
import { createChatRoute } from '../routes/chatRoute.js';
import { chatAdminRoute } from '../routes/chatAdminRoute.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kasper-chats-'));
const conv = (id = 'abc', language = 'nl') => ({ id, language, country: 'NL', transcript: [], lastActive: Date.now() });

test('details are found in what the customer types', () => {
    const d = findDetails('Mijn order #1004 of LD 1005, mail: Jan@Test.nl, bel 06-12345678 of +31 255 700 210');
    assert.deepEqual(d.orders, ['LD1004', 'LD1005']);
    assert.deepEqual(d.emails, ['jan@test.nl']);
    assert.ok(d.phones.includes('0612345678') && d.phones.includes('+31255700210'));
    assert.notEqual(chatIdFor('a'), chatIdFor('b'));
    assert.equal(chatIdFor('a').length, 20);
    assert.equal(agentName('chris hinrichs'), 'Chris');
});

test('saved chats: search, files without the customer id, retention', async () => {
    const dir = tmp();
    const store = new ChatStore({ dir, keepDays: 90 });
    const c = conv('secret-conversation-id');
    store.add(c, 'customer', 'Waar blijft LD1004? jan@test.nl');
    store.addContact(c, { name: 'Jan Jansen', email: 'jan@test.nl' });
    store.flush();
    const file = fs.readFileSync(path.join(dir, `${c.chatId}.json`), 'utf8');
    assert.ok(!file.includes('secret-conversation-id'), 'the customer conversation id is never saved');
    // a running chat can be found too
    assert.equal((await store.search({ q: 'jan jansen', status: 'live' })).length, 1);
    store.add(c, 'bot', 'Uw zending is onderweg met PostNL');
    store.setStatus(c.chatId, 'closed');
    assert.equal(store.open.size, 0, 'an ended chat is not kept whole in memory');
    assert.equal((await store.search({ q: 'jan jansen' })).length, 1);
    assert.equal((await store.search({ q: '#1004' })).length, 1);
    assert.equal((await store.search({ q: 'postnl onderweg' })).length, 1, 'text that is only on disk is found too');
    assert.equal((await store.search({ q: 'piet' })).length, 0);
    assert.equal(store.get('../../etc/passwd'), null);
    // after a restart: only summaries in memory, closed
    const again = new ChatStore({ dir, keepDays: 90 });
    assert.equal(again.open.size, 0);
    assert.equal(again.index.get(c.chatId).messages, undefined);
    assert.equal((await again.search({ q: 'ld1004' }))[0].status, 'closed');
    assert.equal(again.get(c.chatId).messages.length, 2);
    // older than keepDays: deleted
    again.index.get(c.chatId).lastActive = new Date(Date.now() - 91 * 86400000).toISOString();
    again.prune();
    assert.equal(again.get(c.chatId), null);
    assert.ok(!fs.existsSync(path.join(dir, `${c.chatId}.json`)));
});

test('live desk: wait for a colleague, time out to the contact form, take over, send, hand back', () => {
    let now = 1_000_000;
    const live = new LiveDesk({ store: new ChatStore({ dir: tmp() }), waitSeconds: 120, now: () => now });
    const c = conv('c1');
    live.attach(c);
    assert.equal(live.requestAgent(c), null, 'nobody online: normal answer');
    live.heartbeat('Chris Hinrichs');
    const answer = live.requestAgent(c);
    assert.equal(answer.live.status, 'waiting');
    now += 121_000;
    let p = live.poll(c, 0);
    assert.equal(p.status, 'bot');
    assert.equal(p.messages.at(-1).from, 'system');
    assert.equal(p.messages.at(-1).contactOffer, true);
    // colleague offline after a minute
    assert.deepEqual(live.agentsOnline(), []);
    live.heartbeat('Chris Hinrichs');
    live.takeover(c.chatId, 'Chris Hinrichs');
    live.send(c.chatId, 'Chris Hinrichs', 'Hallo, ik help u verder.');
    p = live.poll(c, p.seq);
    assert.equal(p.status, 'agent');
    assert.deepEqual(p.messages.map((m) => m.from), ['system', 'agent']);
    assert.equal(p.messages[1].agent, 'Chris');
    assert.match(p.messages[0].text, /Chris van Laboratoriumdiscounter/);
    live.release(c.chatId);
    p = live.poll(c, p.seq);
    assert.equal(p.status, 'bot');
    // gone from memory: closed, no more sending
    live.expire(c);
    assert.equal(live.store.get(c.chatId).status, 'closed');
    assert.throws(() => live.send(c.chatId, 'Chris', 'x'), /niet meer in de chat/);
});

test('chat API and admin API together', async () => {
    const live = new LiveDesk({ store: new ChatStore({ dir: tmp() }), waitSeconds: 120 });
    const conversations = new Conversations({ onExpire: (c) => live.expire(c) });
    const app = express();
    app.use('/api/chat', createChatRoute({
        live, conversations,
        reply: async (conversation, text) => (/medewerker/.test(text) ? { text: 'Bel ons', contactOffer: true, contactTopic: 'human' } : { text: 'Antwoord van Kasper' }),
        settings: { limits: { maxMessageLength: 1000, maxMessagesPerConversation: 40 } },
        sendContactRequest: async () => {},
    }));
    const key = 'x'.repeat(40);
    app.use('/internal/admin/chats', chatAdminRoute({ adminKey: key, live }));
    const server = app.listen(0);
    await new Promise((r) => setTimeout(r, 50));
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then((r) => r.json());
    const admin = { Authorization: `Bearer ${key}` };
    try {
        const { conversationId } = await post('/api/chat/start', { language: 'nl' });
        assert.equal((await post('/api/chat/message', { conversationId, text: 'Ik wil een medewerker' })).text, 'Bel ons');
        await post('/internal/admin/chats/presence', { agent: 'Chris Hinrichs' }, admin);
        const waiting = await post('/api/chat/message', { conversationId, text: 'Toch graag een medewerker, order LD1004' });
        assert.equal(waiting.live.status, 'waiting');
        const list = await fetch(`${base}/internal/admin/chats?q=ld1004`, { headers: admin }).then((r) => r.json());
        assert.equal(list.chats.length, 1);
        assert.equal(list.chats[0].status, 'waiting');
        const chatId = list.chats[0].chatId;
        assert.equal((await post(`/internal/admin/chats/${chatId}/takeover`, { agent: 'Chris Hinrichs' }, admin)).ok, true);
        await post(`/internal/admin/chats/${chatId}/send`, { agent: 'Chris Hinrichs', text: 'Goedemiddag!' }, admin);
        const quiet = await post('/api/chat/message', { conversationId, text: 'Hoi Chris' });
        assert.equal(quiet.text, undefined, 'Kasper stays quiet while a colleague has the chat');
        const poll = await post('/api/chat/poll', { conversationId, after: 0 });
        assert.deepEqual(poll.messages.map((m) => m.text), ['Chris van Laboratoriumdiscounter neemt het gesprek over.', 'Goedemiddag!']);
        const full = await fetch(`${base}/internal/admin/chats/${chatId}`, { headers: admin }).then((r) => r.json());
        assert.ok(full.chat.messages.some((m) => m.from === 'customer' && m.text === 'Hoi Chris'));
        // not without the key, not through the tunnel
        assert.equal((await fetch(`${base}/internal/admin/chats`)).status, 404);
        assert.equal((await fetch(`${base}/internal/admin/chats`, { headers: { ...admin, 'cf-connecting-ip': '1.2.3.4' } })).status, 404);
        await post(`/internal/admin/chats/${chatId}/release`, {}, admin);
        assert.equal((await post('/api/chat/message', { conversationId, text: 'Nog een vraag' })).text, 'Antwoord van Kasper');
    } finally {
        server.close();
    }
});

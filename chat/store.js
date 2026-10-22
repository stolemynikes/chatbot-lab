import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Saved conversations, so the shop can look them up later (LD Portaal → Klantenservice → Chatbot) and a colleague can
// take over a live chat. One small JSON file per conversation in data/chats (a Docker volume), deleted after keepDays
// (AVG, same as the contact requests). The customer's own conversation id is never saved: the files and the portal use
// a separate chat id, so knowing a chat id does not let anyone write as the customer.
//
// Memory: only a short summary of every chat stays in memory (for the list and the search). The messages live on disk;
// only the chats whose customer is still in the chat are kept whole in memory. So 90 days of chats never fill the RAM.
//
// What can be searched: the order numbers, e-mail addresses, phone numbers and names the customer typed or filled in,
// the order Kasper verified, and the text of the conversation.

const ORDER_RE = /(?:\bLD\s?|#)\d{3,7}\b/gi;
const EMAIL_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+|00)\d[\d\s-]{7,15}\d|\b0\d[\d\s-]{7,11}\d\b/g;
// A chat id is always 20 hex characters (chatIdFor); anything else never becomes a file name
const CHAT_ID_RE = /^[a-f0-9]{20}$/;

export function chatIdFor(conversationId) {
    return crypto.createHash('sha256').update(`kasper-chat:${conversationId}`).digest('hex').slice(0, 20);
}

// Order numbers, e-mail addresses and phone numbers in a message
export function findDetails(text) {
    const s = String(text || '');
    return {
        orders: [...new Set((s.match(ORDER_RE) || []).map((x) => x.replace(/\s/g, '').toUpperCase().replace(/^#/, 'LD')))],
        emails: [...new Set((s.match(EMAIL_RE) || []).map((x) => x.toLowerCase()))],
        phones: [...new Set((s.match(PHONE_RE) || []).map((x) => x.replace(/[\s-]/g, '')))],
    };
}

const addAll = (list, items) => {
    for (const item of items) if (item && !list.includes(item) && list.length < 20) list.push(item);
};

export class ChatStore {
    constructor({ dir = './data/chats', keepDays = 90 } = {}) {
        this.dir = dir;
        this.keepDays = keepDays;
        this.index = new Map(); // chatId → summary (small), for every saved chat
        this.open = new Map(); // chatId → whole record, only while the customer is still in the chat
        this.timers = new Map();
        fs.mkdirSync(dir, { recursive: true });
        this.load();
    }

    file(chatId) {
        return path.join(this.dir, `${chatId}.json`);
    }

    // One chat from disk, or null (unknown id, missing or broken file)
    read(chatId) {
        if (!CHAT_ID_RE.test(String(chatId))) return null;
        try {
            return JSON.parse(fs.readFileSync(this.file(chatId), 'utf8'));
        } catch {
            return null;
        }
    }

    // At the start only the summaries are kept: one file at a time is read and let go again
    load() {
        for (const name of fs.readdirSync(this.dir)) {
            if (!name.endsWith('.json')) continue;
            const record = this.read(name.slice(0, -5));
            if (!record?.chatId) continue;
            // after a restart nobody is live any more
            record.status = 'closed';
            this.index.set(record.chatId, this.summary(record));
        }
        this.prune();
    }

    prune() {
        const tooOld = Date.now() - this.keepDays * 24 * 60 * 60 * 1000;
        let deleted = 0;
        for (const [id, summary] of this.index) {
            if (new Date(summary.lastActive).getTime() < tooOld) {
                this.index.delete(id);
                this.open.delete(id);
                fs.rmSync(this.file(id), { force: true });
                deleted += 1;
            }
        }
        if (deleted > 0) console.log(`Deleted ${deleted} saved chat(s) older than ${this.keepDays} days`);
    }

    // The record of a conversation that is still going (made on first use)
    record(conversation) {
        if (!conversation.chatId) conversation.chatId = chatIdFor(conversation.id);
        let record = this.open.get(conversation.chatId);
        if (!record) {
            const now = new Date().toISOString();
            record = {
                chatId: conversation.chatId,
                started: now,
                lastActive: now,
                language: conversation.language,
                country: conversation.country,
                status: 'bot', // bot | waiting | agent | closed
                agent: '',
                waitingSince: '',
                seq: 0,
                details: { names: [], emails: [], orders: [], phones: [] },
                verifiedOrder: '',
                messages: [],
            };
            this.open.set(record.chatId, record);
        }
        return record;
    }

    // Adds a message: from = customer | bot | agent | system
    add(conversation, from, text, extra = {}) {
        const record = this.record(conversation);
        const message = { seq: ++record.seq, at: new Date().toISOString(), from, text: String(text || '').slice(0, 4000), ...extra };
        record.messages.push(message);
        if (record.messages.length > 300) record.messages = record.messages.slice(-300);
        record.lastActive = message.at;
        record.language = conversation.language;
        if (from === 'customer') {
            const found = findDetails(text);
            addAll(record.details.orders, found.orders);
            addAll(record.details.emails, found.emails);
            addAll(record.details.phones, found.phones);
        }
        if (conversation.order?.name && !record.verifiedOrder) {
            record.verifiedOrder = String(conversation.order.name);
            addAll(record.details.orders, [record.verifiedOrder.replace('#', 'LD')]);
        }
        this.save(record);
        return message;
    }

    // Name / e-mail from the contact form
    addContact(conversation, { name, email }) {
        const record = this.record(conversation);
        addAll(record.details.names, [String(name || '').trim()].filter(Boolean));
        addAll(record.details.emails, [String(email || '').trim().toLowerCase()].filter(Boolean));
        this.save(record);
    }

    setStatus(chatId, status, extra = {}) {
        const record = this.get(chatId);
        if (!record) return null;
        Object.assign(record, { status }, extra);
        if (status === 'closed') {
            // the customer left: written now, and only the summary stays in memory
            clearTimeout(this.timers.get(chatId));
            this.write(record);
            this.open.delete(chatId);
        } else {
            this.save(record);
        }
        return record;
    }

    // A whole chat: from memory while it is going, otherwise from disk
    get(chatId) {
        const id = String(chatId || '');
        return this.open.get(id) || (this.index.has(id) ? this.read(id) : null);
    }

    // Written shortly after the last change (several messages in a row = one write)
    save(record) {
        this.index.set(record.chatId, this.summary(record));
        clearTimeout(this.timers.get(record.chatId));
        this.timers.set(
            record.chatId,
            setTimeout(() => this.write(record), 300).unref(),
        );
    }

    write(record) {
        this.timers.delete(record.chatId);
        this.index.set(record.chatId, this.summary(record));
        const file = this.file(record.chatId);
        try {
            fs.writeFileSync(`${file}.tmp`, JSON.stringify(record), { mode: 0o600 });
            fs.renameSync(`${file}.tmp`, file);
        } catch (error) {
            console.log(`Saving chat failed: ${error.message}`);
        }
    }

    flush() {
        for (const [chatId] of this.timers) {
            const record = this.open.get(chatId);
            if (record) this.write(record);
        }
    }

    summary(record) {
        const last = record.messages[record.messages.length - 1];
        const firstQuestion = record.messages.find((m) => m.from === 'customer');
        return {
            chatId: record.chatId,
            started: record.started,
            lastActive: record.lastActive,
            status: record.status,
            agent: record.agent,
            waitingSince: record.waitingSince,
            language: record.language,
            country: record.country,
            details: record.details,
            verifiedOrder: record.verifiedOrder,
            count: record.messages.length,
            question: firstQuestion ? firstQuestion.text.slice(0, 160) : '',
            last: last ? { from: last.from, text: last.text.slice(0, 160), at: last.at } : null,
        };
    }

    // Search: every word must appear in the details or the text (case insensitive). Newest first.
    // The text of a chat is read from disk only when the summary does not match.
    async search({ q = '', status = '', limit = 100 } = {}) {
        const words = String(q).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
        const matches = (hay) => words.every((w) => hay.includes(w) || hay.includes(w.replace(/^#/, 'ld')));
        const out = [];
        const all = [...this.index.values()].sort((a, b) => (a.lastActive < b.lastActive ? 1 : -1));
        for (const summary of all) {
            if (status === 'live' && !['waiting', 'agent', 'bot'].includes(summary.status)) continue;
            if (status && status !== 'live' && summary.status !== status) continue;
            if (words.length) {
                const short = [
                    ...summary.details.names, ...summary.details.emails, ...summary.details.orders, ...summary.details.phones,
                    summary.verifiedOrder, summary.agent, summary.question, summary.last?.text || '',
                ].join(' \n ').toLowerCase();
                if (!matches(short)) {
                    const record = this.open.get(summary.chatId) || (await fs.promises.readFile(this.file(summary.chatId), 'utf8').then(JSON.parse).catch(() => null));
                    if (!record || !matches(`${short} \n ${record.messages.map((m) => m.text).join(' \n ')}`.toLowerCase())) continue;
                }
            }
            out.push(summary);
            if (out.length >= Math.min(500, limit)) break;
        }
        return out;
    }
}

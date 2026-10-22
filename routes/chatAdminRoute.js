import express from 'express';
import { adminGuard } from '../admin/adminAuth.js';

// Saved chats and live chat for LD Portaal (Klantenservice → Chatbot). Same protection as the other internal admin
// routes (only inside the NAS, never through the tunnel, see admin/adminAuth.js), but with its own key CHAT_ADMIN_KEY:
// the portal can read and answer chats, not change Kasper's settings or switch it off.
//   GET  /internal/admin/chats?q=&status=&limit=   search (status: live | waiting | agent | bot | closed)
//   GET  /internal/admin/chats/:chatId             one conversation with all messages
//   POST /internal/admin/chats/presence {agent}    "I am online" (every ~20 s from the portal); answers what is waiting
//   POST /internal/admin/chats/:chatId/takeover {agent}
//   POST /internal/admin/chats/:chatId/send     {agent, text}
//   POST /internal/admin/chats/:chatId/release  {agent}
export function chatAdminRoute({ adminKey, live }) {
    const router = express.Router();
    router.use(adminGuard(adminKey));
    router.use(express.json({ limit: '20kb' }));
    const fail = (res, error) => res.status(error.status || 500).json({ message: error.message });
    const agentOf = (req) => String(req.body?.agent || '').trim().slice(0, 60);

    router.get('/', async (req, res) => {
        res.json({
            chats: await live.store.search({ q: String(req.query.q || '').slice(0, 200), status: String(req.query.status || ''), limit: Number(req.query.limit) || 100 }),
            online: live.agentsOnline(),
        });
    });

    router.post('/presence', async (req, res) => {
        live.heartbeat(agentOf(req));
        res.json({ online: live.agentsOnline(), waiting: await live.store.search({ status: 'waiting', limit: 20 }) });
    });

    router.get('/:chatId', (req, res) => {
        const record = live.store.get(req.params.chatId);
        if (!record) return res.status(404).json({ message: 'Gesprek niet gevonden' });
        res.json({ chat: { ...live.store.summary(record), messages: record.messages }, inMemory: live.live.has(record.chatId) });
    });

    router.post('/:chatId/takeover', (req, res) => {
        if (!agentOf(req)) return res.status(400).json({ message: 'Wie neemt het over?' });
        try {
            const record = live.takeover(req.params.chatId, agentOf(req));
            console.log(`Chat taken over by a colleague (${agentOf(req)})`);
            res.json({ ok: true, chat: live.store.summary(record) });
        } catch (error) {
            fail(res, error);
        }
    });

    router.post('/:chatId/send', (req, res) => {
        if (!agentOf(req)) return res.status(400).json({ message: 'Wie stuurt dit?' });
        try {
            const message = live.send(req.params.chatId, agentOf(req), req.body?.text);
            res.json({ ok: true, message });
        } catch (error) {
            fail(res, error);
        }
    });

    router.post('/:chatId/release', (req, res) => {
        try {
            const record = live.release(req.params.chatId);
            res.json({ ok: true, chat: record ? live.store.summary(record) : null });
        } catch (error) {
            fail(res, error);
        }
    });

    return router;
}

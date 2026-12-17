import { ChatStore } from './store.js';
import { languages } from '../languages/index.js';

// Live chat with a colleague (LD Portaal → Klantenservice → Chatbot):
//   - Every conversation is saved (chat/store.js) and can be searched in the portal.
//   - Asks the customer for a person and is someone online in the portal (heartbeat in the last minute)? Then Kasper
//     says a colleague is coming and waits (WAIT_SECONDS). Nobody takes over in time → the contact form, as before.
//   - A colleague can take over any open conversation; Kasper then stays quiet until the colleague hands it back.
//   - The widget asks for new messages with /api/chat/poll while a colleague is (being) asked.

const T = {
    nl: {
        waiting: 'Ik haal er een collega bij. Een ogenblik geduld alstublieft, u krijgt zo antwoord in deze chat.',
        joined: (name) => `${name} van Laboratoriumdiscounter neemt het gesprek over.`,
        left: 'Mijn collega heeft het gesprek aan mij teruggegeven. Kan ik u nog ergens mee helpen?',
        none: 'Er is op dit moment helaas geen collega beschikbaar. Laat uw vraag achter via het formulier, dan reageren we zo snel mogelijk per e-mail.',
    },
    en: {
        waiting: "I'm getting a colleague for you. Please wait a moment, you'll get an answer in this chat.",
        joined: (name) => `${name} from Laboratoriumdiscounter is taking over the conversation.`,
        left: 'My colleague has handed the conversation back to me. Is there anything else I can help you with?',
        none: "Unfortunately no colleague is available right now. Leave your question in the form and we'll reply by e-mail as soon as possible.",
    },
    de: {
        waiting: 'Ich hole einen Kollegen dazu. Bitte einen Moment Geduld, Sie erhalten gleich eine Antwort in diesem Chat.',
        joined: (name) => `${name} von Laboratoriumdiscounter übernimmt das Gespräch.`,
        left: 'Mein Kollege hat das Gespräch an mich zurückgegeben. Kann ich Ihnen noch weiterhelfen?',
        none: 'Leider ist im Moment kein Kollege verfügbar. Hinterlassen Sie Ihre Frage im Formular, wir antworten so schnell wie möglich per E-Mail.',
    },
    fr: {
        waiting: "Je fais appel à un collègue. Merci de patienter un instant, vous recevrez une réponse dans ce chat.",
        joined: (name) => `${name} de Laboratoriumdiscounter prend le relais.`,
        left: "Mon collègue m'a rendu la conversation. Puis-je vous aider pour autre chose ?",
        none: "Aucun collègue n'est disponible pour le moment. Laissez votre question dans le formulaire, nous vous répondrons par e-mail dès que possible.",
    },
};
export const liveText = (language) => T[language] || languages[language]?.live || T.en;

// Only a first name (or short name) of the colleague is shown to the customer
export function agentName(name) {
    const first = String(name || '').trim().split(/\s+/)[0] || 'Een collega';
    return first.charAt(0).toUpperCase() + first.slice(1, 30);
}

export class LiveDesk {
    constructor({ store, waitSeconds = 120, onlineSeconds = 60, now = () => Date.now() } = {}) {
        this.store = store || new ChatStore();
        this.waitMs = waitSeconds * 1000;
        this.onlineMs = onlineSeconds * 1000;
        this.now = now;
        this.agents = new Map(); // name → last heartbeat
        this.live = new Map(); // chatId → conversation (still in memory)
    }

    attach(conversation) {
        const record = this.store.record(conversation);
        this.live.set(record.chatId, conversation);
        conversation.live = conversation.live || { status: 'bot', agent: '' };
        return record;
    }

    // The conversation left memory (2 hours idle): closed
    expire(conversation) {
        if (!conversation.chatId) return;
        this.live.delete(conversation.chatId);
        this.store.setStatus(conversation.chatId, 'closed', { agent: '', waitingSince: '' });
    }

    heartbeat(agent) {
        const name = String(agent || '').trim().slice(0, 60);
        if (name) this.agents.set(name, this.now());
    }

    agentsOnline() {
        const since = this.now() - this.onlineMs;
        return [...this.agents.entries()].filter(([, at]) => at >= since).map(([name]) => name);
    }

    status(conversation) {
        return conversation.live?.status || 'bot';
    }

    // Customer asked for a person. Returns the answer when a colleague is asked, otherwise null (normal answer).
    requestAgent(conversation) {
        if (!this.agentsOnline().length) return null;
        this.attach(conversation);
        conversation.live.status = 'waiting';
        conversation.live.waitingSince = this.now();
        const text = liveText(conversation.language).waiting;
        this.store.setStatus(conversation.chatId, 'waiting', { waitingSince: new Date(this.now()).toISOString() });
        this.store.add(conversation, 'bot', text);
        console.log('Chat: customer asks for a colleague (waiting)');
        return { text, live: { status: 'waiting', seq: this.store.get(conversation.chatId).seq } };
    }

    // Nobody took over in time: back to Kasper with the contact form
    checkTimeout(conversation) {
        const l = conversation.live;
        if (l?.status === 'waiting' && this.now() - l.waitingSince > this.waitMs) {
            l.status = 'bot';
            this.store.setStatus(conversation.chatId, 'bot', { waitingSince: '' });
            this.store.add(conversation, 'system', liveText(conversation.language).none, { contactOffer: true });
            console.log('Chat: no colleague took over in time (contact form offered)');
        }
    }

    takeover(chatId, agent) {
        const conversation = this.live.get(chatId);
        if (!conversation) throw Object.assign(new Error('Deze klant is niet meer in de chat (het gesprek is afgelopen).'), { status: 400 });
        const name = agentName(agent);
        if (conversation.live.status === 'agent' && conversation.live.agent && conversation.live.agentFull !== agent) {
            // someone else already has it: hand over within the team is fine, but say who had it
            console.log(`Chat taken over from ${conversation.live.agentFull} by ${agent}`);
        }
        conversation.live = { status: 'agent', agent: name, agentFull: String(agent || '') };
        this.store.setStatus(chatId, 'agent', { agent: String(agent || ''), waitingSince: '' });
        this.store.add(conversation, 'system', liveText(conversation.language).joined(name));
        return this.store.get(chatId);
    }

    send(chatId, agent, text) {
        const conversation = this.live.get(chatId);
        if (!conversation) throw Object.assign(new Error('Deze klant is niet meer in de chat (het gesprek is afgelopen).'), { status: 400 });
        const clean = String(text || '').trim().slice(0, 2000);
        if (!clean) throw Object.assign(new Error('Leeg bericht'), { status: 400 });
        if (conversation.live.status !== 'agent') this.takeover(chatId, agent);
        conversation.lastActive = this.now();
        conversation.transcript.push({ from: 'bot', text: `[${conversation.live.agent}] ${clean}` });
        return this.store.add(conversation, 'agent', clean, { agent: conversation.live.agent });
    }

    release(chatId) {
        const conversation = this.live.get(chatId);
        if (!conversation) {
            this.store.setStatus(chatId, 'closed', { agent: '' });
            return this.store.get(chatId);
        }
        conversation.live = { status: 'bot', agent: '' };
        this.store.setStatus(chatId, 'bot', { agent: '', waitingSince: '' });
        this.store.add(conversation, 'system', liveText(conversation.language).left);
        return this.store.get(chatId);
    }

    // For the widget: messages from a colleague or the system after seq, and the current status
    poll(conversation, after) {
        this.checkTimeout(conversation);
        const record = this.store.get(conversation.chatId);
        const messages = (record?.messages || [])
            .filter((m) => m.seq > after && (m.from === 'agent' || m.from === 'system'))
            .map((m) => ({ seq: m.seq, from: m.from, text: m.text, agent: m.agent || '', contactOffer: m.contactOffer || undefined }));
        return { status: this.status(conversation), agent: conversation.live?.agent || '', seq: record?.seq || 0, messages };
    }
}

// Chat widget for the shop website. Add it to a page with:
//   <script src="https://<chatbot address>/widget.js" defer></script>
// Optional: data-language="nl" (otherwise the page language is used).
//
// Safety: all text is shown with textContent (never innerHTML), so nothing a customer types
// or Shopify sends can run as code on the website. Only http(s) links become clickable.
(function () {
    'use strict';
    if (window.__ldChatLoaded) return;
    window.__ldChatLoaded = true;

    var script = document.currentScript;
    var api = new URL('/api/chat', script ? script.src : location.href).href;
    // Language of the website (Shopify sets it on the page), otherwise the browser's language
    var language = (script && script.dataset.language) || (window.Shopify && window.Shopify.locale) || document.documentElement.lang || navigator.language || 'en';
    // The visitor's country: on the shop Shopify knows it (window.Shopify.country), otherwise the Netherlands
    var country = String((script && script.dataset.country) || (window.Shopify && window.Shopify.country) || 'NL').toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) country = 'NL';
    var conversationId = null;
    var busy = false;
    // Live chat with a colleague (see chat/live.js on the server): 'bot' | 'waiting' | 'agent'
    var liveStatus = 'bot';
    var liveSeq = 0;
    var liveTimer = null;

    var labels = {
        nl: { title: 'Kasper · Klantenservice', placeholder: 'Typ je vraag...', send: 'Verstuur', name: 'Naam', email: 'E-mailadres', message: 'Je vraag', subject: 'Onderwerp', formIntro: 'Een medewerker van onze klantenservice leest je vraag en antwoordt per e-mail, meestal binnen 24 uur.', open: 'Chat openen', close: 'Sluiten', houseBrand: 'Huismerk', from: 'vanaf', vatIncl: 'incl. btw', vatExcl: 'excl. btw', stockIn: 'Op voorraad', stockProd: 'In productie', stockAvail: 'Leverbaar', stockOut: 'Niet op voorraad', days: 'Levertijd naar {country}: {range} werkdagen', weeks: 'Levertijd naar {country}: {range} weken', offline: 'Kasper is even niet bereikbaar. Je kunt ons bellen op +31 255 700 210 (ma–do 09:00–16:00, vr 09:00–12:00) of mailen naar info@laboratoriumdiscounter.nl – meestal antwoorden we binnen 24 uur.', callUs: '📞 Bel ons', mailUs: '✉️ Mail ons', retry: '↻ Opnieuw proberen', offlinePlaceholder: 'Chat even niet bereikbaar' },
        en: { title: 'Kasper · Customer service', placeholder: 'Type your question...', send: 'Send', name: 'Name', email: 'E-mail address', message: 'Your question', subject: 'Subject', formIntro: 'Someone from our customer service team will read your question and reply by e-mail, usually within 24 hours.', open: 'Open chat', close: 'Close', houseBrand: 'House brand', from: 'from', vatIncl: 'incl. VAT', vatExcl: 'excl. VAT', stockIn: 'In stock', stockProd: 'In production', stockAvail: 'Available', stockOut: 'Out of stock', days: 'Delivery to {country}: {range} working days', weeks: 'Delivery to {country}: {range} weeks', offline: 'Kasper is not available right now. You can call us on +31 255 700 210 (Mon–Thu 09:00–16:00, Fri 09:00–12:00) or e-mail info@laboratoriumdiscounter.nl – we usually reply within 24 hours.', callUs: '📞 Call us', mailUs: '✉️ E-mail us', retry: '↻ Try again', offlinePlaceholder: 'Chat not available right now' },
        de: { title: 'Kasper · Kundenservice', placeholder: 'Ihre Frage...', send: 'Senden', name: 'Name', email: 'E-Mail-Adresse', message: 'Ihre Frage', subject: 'Betreff', formIntro: 'Ein Mitarbeiter unseres Kundenservice liest Ihre Frage und antwortet per E-Mail, meist innerhalb von 24 Stunden.', open: 'Chat öffnen', close: 'Schließen', houseBrand: 'Eigenmarke', from: 'ab', vatIncl: 'inkl. MwSt.', vatExcl: 'zzgl. MwSt.', stockIn: 'Auf Lager', stockProd: 'In Produktion', stockAvail: 'Lieferbar', stockOut: 'Nicht auf Lager', days: 'Lieferzeit nach {country}: {range} Werktage', weeks: 'Lieferzeit nach {country}: {range} Wochen', offline: 'Kasper ist gerade nicht erreichbar. Sie erreichen uns telefonisch unter +31 255 700 210 (Mo–Do 09:00–16:00, Fr 09:00–12:00, auf Niederländisch oder Englisch) oder per E-Mail an info@laboratoriumdiscounter.nl – meist antworten wir innerhalb von 24 Stunden.', callUs: '📞 Anrufen', mailUs: '✉️ E-Mail', retry: '↻ Erneut versuchen', offlinePlaceholder: 'Chat gerade nicht erreichbar' },
        fr: { title: 'Kasper · Service client', placeholder: 'Votre question...', send: 'Envoyer', name: 'Nom', email: 'Adresse e-mail', message: 'Votre question', subject: 'Objet', formIntro: 'Un conseiller de notre service client lira votre question et vous répondra par e-mail, généralement sous 24 heures.', open: 'Ouvrir le chat', close: 'Fermer', houseBrand: 'Marque maison', from: 'à partir de', vatIncl: 'TTC', vatExcl: 'HT', stockIn: 'En stock', stockProd: 'En production', stockAvail: 'Disponible', stockOut: 'Rupture de stock', days: 'Livraison vers {country} : {range} jours ouvrés', weeks: 'Livraison vers {country} : {range} semaines', offline: "Kasper n'est pas disponible pour le moment. Vous pouvez nous appeler au +31 255 700 210 (lun–jeu 09h00–16h00, ven 09h00–12h00, en néerlandais ou en anglais) ou écrire à info@laboratoriumdiscounter.nl – nous répondons généralement sous 24 heures.", callUs: '📞 Appeler', mailUs: '✉️ E-mail', retry: '↻ Réessayer', offlinePlaceholder: 'Chat indisponible pour le moment' },
        es: { title: 'Kasper · Atención al cliente', placeholder: 'Escriba su pregunta...', send: 'Enviar', name: 'Nombre', email: 'Correo electrónico', message: 'Su pregunta', subject: 'Asunto', formIntro: 'Un compañero de atención al cliente leerá su pregunta y le responderá por correo electrónico, normalmente en 24 horas.', open: 'Abrir chat', close: 'Cerrar', houseBrand: 'Marca propia', from: 'desde', vatIncl: 'IVA incl.', vatExcl: 'sin IVA', stockIn: 'En stock', stockProd: 'En producción', stockAvail: 'Disponible', stockOut: 'Sin stock', days: 'Entrega a {country}: {range} días laborables', weeks: 'Entrega a {country}: {range} semanas', offline: 'Kasper no está disponible en este momento. Puede llamarnos al +31 255 700 210 (lu–ju 09:00–16:00, vi 09:00–12:00, en neerlandés o inglés) o escribir a info@laboratoriumdiscounter.nl; normalmente respondemos en 24 horas.', callUs: '📞 Llamar', mailUs: '✉️ Correo', retry: '↻ Reintentar', offlinePlaceholder: 'Chat no disponible ahora' },
        it: { title: 'Kasper · Servizio clienti', placeholder: 'Scrivi la tua domanda...', send: 'Invia', name: 'Nome', email: 'Indirizzo e-mail', message: 'La tua domanda', subject: 'Oggetto', formIntro: 'Un collega del servizio clienti leggerà la tua domanda e risponderà via e-mail, di solito entro 24 ore.', open: 'Apri chat', close: 'Chiudi', houseBrand: 'Marchio proprio', from: 'da', vatIncl: 'IVA inclusa', vatExcl: 'IVA esclusa', stockIn: 'Disponibile', stockProd: 'In produzione', stockAvail: 'Disponibile', stockOut: 'Non disponibile', days: 'Consegna in {country}: {range} giorni lavorativi', weeks: 'Consegna in {country}: {range} settimane', offline: 'Kasper non è raggiungibile al momento. Puoi chiamarci al +31 255 700 210 (lun–gio 09:00–16:00, ven 09:00–12:00, in olandese o inglese) o scrivere a info@laboratoriumdiscounter.nl; di solito rispondiamo entro 24 ore.', callUs: '📞 Chiama', mailUs: '✉️ E-mail', retry: '↻ Riprova', offlinePlaceholder: 'Chat non disponibile al momento' },
        pt: { title: 'Kasper · Apoio ao cliente', placeholder: 'Escreva a sua pergunta...', send: 'Enviar', name: 'Nome', email: 'Endereço de e-mail', message: 'A sua pergunta', subject: 'Assunto', formIntro: 'Um colega do apoio ao cliente lê a sua pergunta e responde por e-mail, normalmente em 24 horas.', open: 'Abrir chat', close: 'Fechar', houseBrand: 'Marca própria', from: 'desde', vatIncl: 'c/ IVA', vatExcl: 's/ IVA', stockIn: 'Em stock', stockProd: 'Em produção', stockAvail: 'Disponível', stockOut: 'Sem stock', days: 'Entrega para {country}: {range} dias úteis', weeks: 'Entrega para {country}: {range} semanas', offline: 'O Kasper não está disponível de momento. Pode ligar para +31 255 700 210 (seg–qui 09:00–16:00, sex 09:00–12:00, em neerlandês ou inglês) ou escrever para info@laboratoriumdiscounter.nl; normalmente respondemos em 24 horas.', callUs: '📞 Ligar', mailUs: '✉️ E-mail', retry: '↻ Tentar novamente', offlinePlaceholder: 'Chat indisponível de momento' },
        da: { title: 'Kasper · Kundeservice', placeholder: 'Skriv dit spørgsmål...', send: 'Send', name: 'Navn', email: 'E-mailadresse', message: 'Dit spørgsmål', subject: 'Emne', formIntro: 'En kollega fra kundeservice læser dit spørgsmål og svarer via e-mail, normalt inden for 24 timer.', open: 'Åbn chat', close: 'Luk', houseBrand: 'Eget mærke', from: 'fra', vatIncl: 'inkl. moms', vatExcl: 'ekskl. moms', stockIn: 'På lager', stockProd: 'I produktion', stockAvail: 'Kan leveres', stockOut: 'Ikke på lager', days: 'Levering til {country}: {range} hverdage', weeks: 'Levering til {country}: {range} uger', offline: 'Kasper er ikke tilgængelig lige nu. Du kan ringe til os på +31 255 700 210 (man–tor 09:00–16:00, fre 09:00–12:00, på nederlandsk eller engelsk) eller skrive til info@laboratoriumdiscounter.nl – vi svarer normalt inden for 24 timer.', callUs: '📞 Ring til os', mailUs: '✉️ E-mail', retry: '↻ Prøv igen', offlinePlaceholder: 'Chatten er ikke tilgængelig' },
        sv: { title: 'Kasper · Kundtjänst', placeholder: 'Skriv din fråga...', send: 'Skicka', name: 'Namn', email: 'E-postadress', message: 'Din fråga', subject: 'Ämne', formIntro: 'En kollega på kundtjänst läser din fråga och svarar via e-post, oftast inom 24 timmar.', open: 'Öppna chatten', close: 'Stäng', houseBrand: 'Eget märke', from: 'från', vatIncl: 'inkl. moms', vatExcl: 'exkl. moms', stockIn: 'I lager', stockProd: 'I produktion', stockAvail: 'Leveransklar', stockOut: 'Ej i lager', days: 'Leverans till {country}: {range} arbetsdagar', weeks: 'Leverans till {country}: {range} veckor', offline: 'Kasper är inte tillgänglig just nu. Du kan ringa oss på +31 255 700 210 (mån–tor 09:00–16:00, fre 09:00–12:00, på nederländska eller engelska) eller mejla info@laboratoriumdiscounter.nl – vi svarar oftast inom 24 timmar.', callUs: '📞 Ring oss', mailUs: '✉️ E-post', retry: '↻ Försök igen', offlinePlaceholder: 'Chatten är inte tillgänglig just nu' },
        fi: { title: 'Kasper · Asiakaspalvelu', placeholder: 'Kirjoita kysymyksesi...', send: 'Lähetä', name: 'Nimi', email: 'Sähköpostiosoite', message: 'Kysymyksesi', subject: 'Aihe', formIntro: 'Asiakaspalvelumme lukee kysymyksesi ja vastaa sähköpostitse, yleensä 24 tunnin kuluessa.', open: 'Avaa chat', close: 'Sulje', houseBrand: 'Oma merkki', from: 'alkaen', vatIncl: 'sis. ALV', vatExcl: 'ALV 0 %', stockIn: 'Varastossa', stockProd: 'Tuotannossa', stockAvail: 'Toimitettavissa', stockOut: 'Ei varastossa', days: 'Toimitus ({country}): {range} arkipäivää', weeks: 'Toimitus ({country}): {range} viikkoa', offline: 'Kasper ei ole juuri nyt tavoitettavissa. Voit soittaa meille numeroon +31 255 700 210 (ma–to 09:00–16:00, pe 09:00–12:00, hollanniksi tai englanniksi) tai kirjoittaa osoitteeseen info@laboratoriumdiscounter.nl – vastaamme yleensä 24 tunnin kuluessa.', callUs: '📞 Soita', mailUs: '✉️ Sähköposti', retry: '↻ Yritä uudelleen', offlinePlaceholder: 'Chat ei ole nyt käytettävissä' },
        et: { title: 'Kasper · Klienditeenindus', placeholder: 'Kirjutage oma küsimus...', send: 'Saada', name: 'Nimi', email: 'E-posti aadress', message: 'Teie küsimus', subject: 'Teema', formIntro: 'Meie klienditeenindus loeb teie küsimust ja vastab e-posti teel, tavaliselt 24 tunni jooksul.', open: 'Ava vestlus', close: 'Sulge', houseBrand: 'Oma kaubamärk', from: 'alates', vatIncl: 'km-ga', vatExcl: 'km-ta', stockIn: 'Laos', stockProd: 'Tootmises', stockAvail: 'Tarnitav', stockOut: 'Laost otsas', days: 'Tarne ({country}): {range} tööpäeva', weeks: 'Tarne ({country}): {range} nädalat', offline: 'Kasper ei ole praegu kättesaadav. Võite helistada numbril +31 255 700 210 (E–N 09:00–16:00, R 09:00–12:00, hollandi või inglise keeles) või kirjutada aadressil info@laboratoriumdiscounter.nl – tavaliselt vastame 24 tunni jooksul.', callUs: '📞 Helistage', mailUs: '✉️ E-post', retry: '↻ Proovi uuesti', offlinePlaceholder: 'Vestlus pole praegu saadaval' },
        pl: { title: 'Kasper · Obsługa klienta', placeholder: 'Wpisz pytanie...', send: 'Wyślij', name: 'Imię i nazwisko', email: 'Adres e-mail', message: 'Twoje pytanie', subject: 'Temat', formIntro: 'Nasz dział obsługi klienta przeczyta pytanie i odpowie e-mailem, zwykle w ciągu 24 godzin.', open: 'Otwórz czat', close: 'Zamknij', houseBrand: 'Marka własna', from: 'od', vatIncl: 'brutto', vatExcl: 'netto', stockIn: 'Dostępne', stockProd: 'W produkcji', stockAvail: 'Dostępne', stockOut: 'Brak w magazynie', days: 'Dostawa ({country}): {range} dni robocze', weeks: 'Dostawa ({country}): {range} tygodnie', offline: 'Kasper jest chwilowo niedostępny. Zadzwoń do nas: +31 255 700 210 (pon.–czw. 09:00–16:00, pt. 09:00–12:00, po niderlandzku lub angielsku) lub napisz na info@laboratoriumdiscounter.nl – zwykle odpowiadamy w ciągu 24 godzin.', callUs: '📞 Zadzwoń', mailUs: '✉️ E-mail', retry: '↻ Spróbuj ponownie', offlinePlaceholder: 'Czat chwilowo niedostępny' },
        cs: { title: 'Kasper · Zákaznický servis', placeholder: 'Napište svůj dotaz...', send: 'Odeslat', name: 'Jméno', email: 'E-mailová adresa', message: 'Váš dotaz', subject: 'Předmět', formIntro: 'Náš zákaznický servis si dotaz přečte a odpoví e-mailem, obvykle do 24 hodin.', open: 'Otevřít chat', close: 'Zavřít', houseBrand: 'Vlastní značka', from: 'od', vatIncl: 's DPH', vatExcl: 'bez DPH', stockIn: 'Skladem', stockProd: 'Ve výrobě', stockAvail: 'Dodáváme', stockOut: 'Není skladem', days: 'Doručení ({country}): {range} pracovní dny', weeks: 'Doručení ({country}): {range} týdny', offline: 'Kasper teď není dostupný. Můžete nám zavolat na +31 255 700 210 (po–čt 09:00–16:00, pá 09:00–12:00, nizozemsky nebo anglicky) nebo napsat na info@laboratoriumdiscounter.nl – obvykle odpovídáme do 24 hodin.', callUs: '📞 Zavolat', mailUs: '✉️ E-mail', retry: '↻ Zkusit znovu', offlinePlaceholder: 'Chat teď není dostupný' },
        sk: { title: 'Kasper · Zákaznícky servis', placeholder: 'Napíšte svoju otázku...', send: 'Odoslať', name: 'Meno', email: 'E-mailová adresa', message: 'Vaša otázka', subject: 'Predmet', formIntro: 'Náš zákaznícky servis si otázku prečíta a odpovie e-mailom, zvyčajne do 24 hodín.', open: 'Otvoriť chat', close: 'Zavrieť', houseBrand: 'Vlastná značka', from: 'od', vatIncl: 's DPH', vatExcl: 'bez DPH', stockIn: 'Na sklade', stockProd: 'Vo výrobe', stockAvail: 'Dodávame', stockOut: 'Nie je na sklade', days: 'Doručenie ({country}): {range} pracovné dni', weeks: 'Doručenie ({country}): {range} týždne', offline: 'Kasper teraz nie je dostupný. Môžete nám zavolať na +31 255 700 210 (po–št 09:00–16:00, pi 09:00–12:00, po holandsky alebo anglicky) alebo napísať na info@laboratoriumdiscounter.nl – zvyčajne odpovedáme do 24 hodín.', callUs: '📞 Zavolať', mailUs: '✉️ E-mail', retry: '↻ Skúsiť znova', offlinePlaceholder: 'Chat teraz nie je dostupný' },
        sl: { title: 'Kasper · Pomoč strankam', placeholder: 'Vpišite vprašanje...', send: 'Pošlji', name: 'Ime', email: 'E-poštni naslov', message: 'Vaše vprašanje', subject: 'Zadeva', formIntro: 'Naša služba za pomoč strankam prebere vprašanje in odgovori po e-pošti, običajno v 24 urah.', open: 'Odpri klepet', close: 'Zapri', houseBrand: 'Lastna blagovna znamka', from: 'od', vatIncl: 'z DDV', vatExcl: 'brez DDV', stockIn: 'Na zalogi', stockProd: 'V proizvodnji', stockAvail: 'Dobavljivo', stockOut: 'Ni na zalogi', days: 'Dostava ({country}): {range} delovnih dni', weeks: 'Dostava ({country}): {range} tedne', offline: 'Kasper trenutno ni dosegljiv. Pokličete nas lahko na +31 255 700 210 (pon.–čet. 09:00–16:00, pet. 09:00–12:00, v nizozemščini ali angleščini) ali pišete na info@laboratoriumdiscounter.nl – običajno odgovorimo v 24 urah.', callUs: '📞 Pokličite', mailUs: '✉️ E-pošta', retry: '↻ Poskusi znova', offlinePlaceholder: 'Klepet trenutno ni na voljo' },
        hr: { title: 'Kasper · Korisnička služba', placeholder: 'Upišite pitanje...', send: 'Pošalji', name: 'Ime', email: 'Adresa e-pošte', message: 'Vaše pitanje', subject: 'Predmet', formIntro: 'Naša korisnička služba pročitat će pitanje i odgovoriti e-poštom, obično u roku od 24 sata.', open: 'Otvori chat', close: 'Zatvori', houseBrand: 'Vlastita marka', from: 'od', vatIncl: 's PDV-om', vatExcl: 'bez PDV-a', stockIn: 'Na zalihi', stockProd: 'U proizvodnji', stockAvail: 'Dostupno', stockOut: 'Nije na zalihi', days: 'Dostava ({country}): {range} radna dana', weeks: 'Dostava ({country}): {range} tjedna', offline: 'Kasper trenutačno nije dostupan. Možete nas nazvati na +31 255 700 210 (pon–čet 09:00–16:00, pet 09:00–12:00, na nizozemskom ili engleskom) ili pisati na info@laboratoriumdiscounter.nl – obično odgovaramo u roku od 24 sata.', callUs: '📞 Nazovite', mailUs: '✉️ E-pošta', retry: '↻ Pokušaj ponovno', offlinePlaceholder: 'Chat trenutačno nije dostupan' },
        hu: { title: 'Kasper · Ügyfélszolgálat', placeholder: 'Írja be a kérdését...', send: 'Küldés', name: 'Név', email: 'E-mail-cím', message: 'Az Ön kérdése', subject: 'Tárgy', formIntro: 'Ügyfélszolgálatunk elolvassa a kérdését, és e-mailben válaszol, általában 24 órán belül.', open: 'Csevegés megnyitása', close: 'Bezárás', houseBrand: 'Saját márka', from: 'már', vatIncl: 'bruttó', vatExcl: 'nettó', stockIn: 'Raktáron', stockProd: 'Gyártás alatt', stockAvail: 'Szállítható', stockOut: 'Nincs raktáron', days: 'Szállítás ide: {country}, {range} munkanap', weeks: 'Szállítás ide: {country}, {range} hét', offline: 'Kasper most nem érhető el. Hívjon minket a +31 255 700 210 számon (h–cs 09:00–16:00, p 09:00–12:00, hollandul vagy angolul), vagy írjon az info@laboratoriumdiscounter.nl címre – általában 24 órán belül válaszolunk.', callUs: '📞 Hívás', mailUs: '✉️ E-mail', retry: '↻ Újra', offlinePlaceholder: 'A csevegés most nem érhető el' },
        ro: { title: 'Kasper · Serviciu clienți', placeholder: 'Scrieți întrebarea...', send: 'Trimite', name: 'Nume', email: 'Adresă de e-mail', message: 'Întrebarea dvs.', subject: 'Subiect', formIntro: 'Serviciul nostru clienți citește întrebarea și răspunde prin e-mail, de obicei în 24 de ore.', open: 'Deschide chatul', close: 'Închide', houseBrand: 'Marcă proprie', from: 'de la', vatIncl: 'cu TVA', vatExcl: 'fără TVA', stockIn: 'În stoc', stockProd: 'În producție', stockAvail: 'Disponibil', stockOut: 'Stoc epuizat', days: 'Livrare în {country}: {range} zile lucrătoare', weeks: 'Livrare în {country}: {range} săptămâni', offline: 'Kasper nu este disponibil momentan. Ne puteți suna la +31 255 700 210 (lu–jo 09:00–16:00, vi 09:00–12:00, în neerlandeză sau engleză) sau ne puteți scrie la info@laboratoriumdiscounter.nl – de obicei răspundem în 24 de ore.', callUs: '📞 Sunați', mailUs: '✉️ E-mail', retry: '↻ Încearcă din nou', offlinePlaceholder: 'Chat indisponibil momentan' },
        bg: { title: 'Kasper · Обслужване на клиенти', placeholder: 'Напишете въпроса си...', send: 'Изпрати', name: 'Име', email: 'Имейл адрес', message: 'Вашият въпрос', subject: 'Тема', formIntro: 'Нашето обслужване на клиенти ще прочете въпроса Ви и ще отговори по имейл, обикновено до 24 часа.', open: 'Отвори чата', close: 'Затвори', houseBrand: 'Собствена марка', from: 'от', vatIncl: 'с ДДС', vatExcl: 'без ДДС', stockIn: 'В наличност', stockProd: 'В производство', stockAvail: 'Доставя се', stockOut: 'Няма в наличност', days: 'Доставка до {country}: {range} работни дни', weeks: 'Доставка до {country}: {range} седмици', offline: 'В момента Kasper не е достъпен. Можете да ни се обадите на +31 255 700 210 (пн–чт 09:00–16:00, пт 09:00–12:00, на нидерландски или английски) или да пишете на info@laboratoriumdiscounter.nl – обикновено отговаряме до 24 часа.', callUs: '📞 Обадете се', mailUs: '✉️ Имейл', retry: '↻ Опитай отново', offlinePlaceholder: 'Чатът не е достъпен в момента' },
        el: { title: 'Kasper · Εξυπηρέτηση πελατών', placeholder: 'Γράψτε την ερώτησή σας...', send: 'Αποστολή', name: 'Όνομα', email: 'Διεύθυνση e-mail', message: 'Η ερώτησή σας', subject: 'Θέμα', formIntro: 'Η εξυπηρέτηση πελατών μας θα διαβάσει την ερώτησή σας και θα απαντήσει μέσω e-mail, συνήθως εντός 24 ωρών.', open: 'Άνοιγμα συνομιλίας', close: 'Κλείσιμο', houseBrand: 'Ίδια μάρκα', from: 'από', vatIncl: 'με ΦΠΑ', vatExcl: 'χωρίς ΦΠΑ', stockIn: 'Διαθέσιμο', stockProd: 'Σε παραγωγή', stockAvail: 'Διαθέσιμο για παράδοση', stockOut: 'Μη διαθέσιμο', days: 'Παράδοση σε {country}: {range} εργάσιμες ημέρες', weeks: 'Παράδοση σε {country}: {range} εβδομάδες', offline: 'Ο Kasper δεν είναι διαθέσιμος αυτή τη στιγμή. Μπορείτε να μας καλέσετε στο +31 255 700 210 (Δευ–Πέμ 09:00–16:00, Παρ 09:00–12:00, στα ολλανδικά ή αγγλικά) ή να γράψετε στο info@laboratoriumdiscounter.nl – συνήθως απαντάμε εντός 24 ωρών.', callUs: '📞 Καλέστε μας', mailUs: '✉️ E-mail', retry: '↻ Δοκιμάστε ξανά', offlinePlaceholder: 'Η συνομιλία δεν είναι διαθέσιμη' },
    };
    // Texts on the order card
    var orderLabels = {
        nl: { orderedOn: 'Besteld op', total: 'Totaal', track: 'Volg je pakket', status: { fulfilled: 'Verzonden', partially_fulfilled: 'Deels verzonden', unfulfilled: 'In behandeling', cancelled: 'Geannuleerd', on_hold: 'In de wacht' }, item: { shipped: 'Verzonden', preparing: 'Wordt klaargemaakt', backorder: 'Nog niet op voorraad', cancelled: 'Geannuleerd' } },
        en: { orderedOn: 'Ordered on', total: 'Total', track: 'Track your parcel', status: { fulfilled: 'Shipped', partially_fulfilled: 'Partly shipped', unfulfilled: 'Processing', cancelled: 'Cancelled', on_hold: 'On hold' }, item: { shipped: 'Shipped', preparing: 'Being prepared', backorder: 'Not in stock yet', cancelled: 'Cancelled' } },
        de: { orderedOn: 'Bestellt am', total: 'Gesamt', track: 'Sendung verfolgen', status: { fulfilled: 'Versendet', partially_fulfilled: 'Teilweise versendet', unfulfilled: 'In Bearbeitung', cancelled: 'Storniert', on_hold: 'Angehalten' }, item: { shipped: 'Versendet', preparing: 'Wird vorbereitet', backorder: 'Noch nicht auf Lager', cancelled: 'Storniert' } },
        fr: { orderedOn: 'Commandé le', total: 'Total', track: 'Suivre mon colis', status: { fulfilled: 'Expédiée', partially_fulfilled: 'Partiellement expédiée', unfulfilled: 'En traitement', cancelled: 'Annulée', on_hold: 'En attente' }, item: { shipped: 'Expédié', preparing: 'En préparation', backorder: 'Pas encore en stock', cancelled: 'Annulé' } },
        es: { orderedOn: 'Pedido el', total: 'Total', track: 'Seguir mi paquete', status: { fulfilled: 'Enviado', partially_fulfilled: 'Enviado en parte', unfulfilled: 'En proceso', cancelled: 'Cancelado', on_hold: 'En espera' }, item: { shipped: 'Enviado', preparing: 'En preparación', backorder: 'Aún sin stock', cancelled: 'Cancelado' } },
        it: { orderedOn: 'Ordinato il', total: 'Totale', track: 'Traccia il pacco', status: { fulfilled: 'Spedito', partially_fulfilled: 'Spedito in parte', unfulfilled: 'In lavorazione', cancelled: 'Annullato', on_hold: 'In sospeso' }, item: { shipped: 'Spedito', preparing: 'In preparazione', backorder: 'Non ancora disponibile', cancelled: 'Annullato' } },
        pt: { orderedOn: 'Encomendado em', total: 'Total', track: 'Seguir a encomenda', status: { fulfilled: 'Enviada', partially_fulfilled: 'Enviada em parte', unfulfilled: 'Em processamento', cancelled: 'Cancelada', on_hold: 'Em espera' }, item: { shipped: 'Enviado', preparing: 'Em preparação', backorder: 'Ainda sem stock', cancelled: 'Cancelado' } },
        da: { orderedOn: 'Bestilt den', total: 'I alt', track: 'Følg din pakke', status: { fulfilled: 'Afsendt', partially_fulfilled: 'Delvist afsendt', unfulfilled: 'Behandles', cancelled: 'Annulleret', on_hold: 'På pause' }, item: { shipped: 'Afsendt', preparing: 'Klargøres', backorder: 'Endnu ikke på lager', cancelled: 'Annulleret' } },
        sv: { orderedOn: 'Beställd den', total: 'Totalt', track: 'Spåra ditt paket', status: { fulfilled: 'Skickad', partially_fulfilled: 'Delvis skickad', unfulfilled: 'Behandlas', cancelled: 'Annullerad', on_hold: 'Pausad' }, item: { shipped: 'Skickad', preparing: 'Förbereds', backorder: 'Ännu inte i lager', cancelled: 'Annullerad' } },
        fi: { orderedOn: 'Tilattu', total: 'Yhteensä', track: 'Seuraa pakettia', status: { fulfilled: 'Lähetetty', partially_fulfilled: 'Osittain lähetetty', unfulfilled: 'Käsittelyssä', cancelled: 'Peruutettu', on_hold: 'Pidossa' }, item: { shipped: 'Lähetetty', preparing: 'Valmistellaan', backorder: 'Ei vielä varastossa', cancelled: 'Peruutettu' } },
        et: { orderedOn: 'Tellitud', total: 'Kokku', track: 'Jälgi pakki', status: { fulfilled: 'Teele pandud', partially_fulfilled: 'Osaliselt teele pandud', unfulfilled: 'Töötlemisel', cancelled: 'Tühistatud', on_hold: 'Ootel' }, item: { shipped: 'Teele pandud', preparing: 'Ettevalmistamisel', backorder: 'Pole veel laos', cancelled: 'Tühistatud' } },
        pl: { orderedOn: 'Zamówiono', total: 'Razem', track: 'Śledź paczkę', status: { fulfilled: 'Wysłane', partially_fulfilled: 'Częściowo wysłane', unfulfilled: 'W realizacji', cancelled: 'Anulowane', on_hold: 'Wstrzymane' }, item: { shipped: 'Wysłano', preparing: 'W przygotowaniu', backorder: 'Jeszcze niedostępne', cancelled: 'Anulowano' } },
        cs: { orderedOn: 'Objednáno', total: 'Celkem', track: 'Sledovat zásilku', status: { fulfilled: 'Odesláno', partially_fulfilled: 'Částečně odesláno', unfulfilled: 'Zpracovává se', cancelled: 'Zrušeno', on_hold: 'Pozastaveno' }, item: { shipped: 'Odesláno', preparing: 'Připravuje se', backorder: 'Zatím není skladem', cancelled: 'Zrušeno' } },
        sk: { orderedOn: 'Objednané', total: 'Spolu', track: 'Sledovať zásielku', status: { fulfilled: 'Odoslané', partially_fulfilled: 'Čiastočne odoslané', unfulfilled: 'Spracúva sa', cancelled: 'Zrušené', on_hold: 'Pozastavené' }, item: { shipped: 'Odoslané', preparing: 'Pripravuje sa', backorder: 'Zatiaľ nie je na sklade', cancelled: 'Zrušené' } },
        sl: { orderedOn: 'Naročeno', total: 'Skupaj', track: 'Sledi paketu', status: { fulfilled: 'Poslano', partially_fulfilled: 'Delno poslano', unfulfilled: 'V obdelavi', cancelled: 'Preklicano', on_hold: 'Zadržano' }, item: { shipped: 'Poslano', preparing: 'V pripravi', backorder: 'Še ni na zalogi', cancelled: 'Preklicano' } },
        hr: { orderedOn: 'Naručeno', total: 'Ukupno', track: 'Prati paket', status: { fulfilled: 'Poslano', partially_fulfilled: 'Djelomično poslano', unfulfilled: 'U obradi', cancelled: 'Otkazano', on_hold: 'Na čekanju' }, item: { shipped: 'Poslano', preparing: 'U pripremi', backorder: 'Još nije na zalihi', cancelled: 'Otkazano' } },
        hu: { orderedOn: 'Megrendelve', total: 'Összesen', track: 'Csomag követése', status: { fulfilled: 'Feladva', partially_fulfilled: 'Részben feladva', unfulfilled: 'Feldolgozás alatt', cancelled: 'Törölve', on_hold: 'Várakozik' }, item: { shipped: 'Feladva', preparing: 'Előkészítés alatt', backorder: 'Még nincs raktáron', cancelled: 'Törölve' } },
        ro: { orderedOn: 'Comandat pe', total: 'Total', track: 'Urmărește coletul', status: { fulfilled: 'Expediată', partially_fulfilled: 'Expediată parțial', unfulfilled: 'În procesare', cancelled: 'Anulată', on_hold: 'În așteptare' }, item: { shipped: 'Expediat', preparing: 'În pregătire', backorder: 'Încă nu este în stoc', cancelled: 'Anulat' } },
        bg: { orderedOn: 'Поръчано на', total: 'Общо', track: 'Проследи пратката', status: { fulfilled: 'Изпратена', partially_fulfilled: 'Частично изпратена', unfulfilled: 'Обработва се', cancelled: 'Анулирана', on_hold: 'Задържана' }, item: { shipped: 'Изпратено', preparing: 'Подготвя се', backorder: 'Още не е в наличност', cancelled: 'Анулирано' } },
        el: { orderedOn: 'Ημερομηνία παραγγελίας:', total: 'Σύνολο', track: 'Παρακολούθηση δέματος', status: { fulfilled: 'Απεστάλη', partially_fulfilled: 'Απεστάλη εν μέρει', unfulfilled: 'Σε επεξεργασία', cancelled: 'Ακυρώθηκε', on_hold: 'Σε αναμονή' }, item: { shipped: 'Απεστάλη', preparing: 'Ετοιμάζεται', backorder: 'Δεν είναι ακόμη διαθέσιμο', cancelled: 'Ακυρώθηκε' } },
    };
    // In the order of the language menu
    var languageNames = {
        nl: 'Nederlands', en: 'English', de: 'Deutsch', fr: 'Français',
        bg: 'Български', cs: 'Čeština', da: 'Dansk', et: 'Eesti', el: 'Ελληνικά', es: 'Español', hr: 'Hrvatski', it: 'Italiano', hu: 'Magyar',
        pl: 'Polski', pt: 'Português', ro: 'Română', sk: 'Slovenčina', sl: 'Slovenščina', fi: 'Suomi', sv: 'Svenska',
    };
    language = language.slice(0, 2).toLowerCase();
    if (!labels[language]) language = 'en';
    var L = labels[language];
    var contactLabel = null; // the "send a message" button text, comes from the server
    var contactTopic = 'other'; // the subject the contact form starts with, comes from the server
    var contactSubjects = null; // the subjects in the dropdown, in the customer's language

    // The chosen language is remembered in this browser only (a convenience; the chat works without it)
    var savedLanguage = null;
    try {
        savedLanguage = localStorage.getItem('ldc-language');
    } catch (e) {}
    if (!labels[savedLanguage]) savedLanguage = null;

    // The conversation is kept while the customer browses the shop: saved in this browser tab only
    // (sessionStorage, gone when the tab closes) and shown again on every page
    var STORE_KEY = 'ldc-chat';
    var MAX_SAVED = 80; // messages; older ones are dropped
    var history = []; // { me: text } or { bot: answer }
    var replaying = false; // true while a saved conversation is shown again: no typing pauses
    var saved = null;
    try {
        saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null');
    } catch (e) {}
    // A tab can stay open (or be brought back by the browser) for months. The server forgets a conversation after
    // 2 hours without messages (limits.conversationIdleMinutes in config.js), so an older one is not shown either.
    var KEEP_MS = 2 * 60 * 60 * 1000;
    var lastMessageAt = (saved && Number(saved.at)) || 0;
    function tooOld() { return Date.now() - lastMessageAt > KEEP_MS; }
    if (!saved || typeof saved.id !== 'string' || !Array.isArray(saved.history) || tooOld()) {
        saved = null;
        try {
            sessionStorage.removeItem(STORE_KEY);
        } catch (e) {}
    }

    var css =
        '.ldc-btn-icon{width:32px;height:32px;display:block;margin:auto}' +
        '#ldc-btn{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;border:0;background:#1e4475;color:#fff;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25);z-index:2147483000;font-size:26px;line-height:56px}' +
        '#ldc-box{position:fixed;right:20px;bottom:88px;width:360px;max-width:calc(100vw - 32px);height:520px;max-height:calc(100vh - 110px);background:#fff;color:#1d1d1f;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;z-index:2147483000;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
        '#ldc-box.open{display:flex}' +
        '#ldc-head{background:#1e4475;color:#fff;padding:12px 14px;font-weight:600;display:flex;justify-content:space-between;align-items:center}' +
        '#ldc-head button{background:none;border:0;color:#fff;font-size:20px;cursor:pointer;min-width:36px;min-height:36px}' +
        '#ldc-log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:12px;background:#f5f6f8;position:relative}' +
        '.ldc-msg{max-width:85%;margin:6px 0;padding:8px 11px;border-radius:10px;white-space:pre-wrap;word-wrap:break-word}' +
        '.ldc-bot{background:#fff;border:1px solid #e3e5e8}' +
        '.ldc-agent{border-color:#0b3a6e;box-shadow:inset 3px 0 0 #0b3a6e}' +
        '.ldc-agent-name{display:block;font-size:12px;font-weight:600;color:#0b3a6e;margin-bottom:2px}' +
        '.ldc-sys{text-align:center;font-size:12px;color:#6b7280;margin:8px 12px}' +
        '.ldc-me{background:#1e4475;color:#fff;margin-left:auto}' +
        '.ldc-msg a{color:inherit;text-decoration:underline}' +
        '.ldc-row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}' +
        '.ldc-chip{border:1px solid #1e4475;background:#fff;color:#1e4475;border-radius:16px;padding:5px 11px;cursor:pointer;font:inherit}' +
        '.ldc-chip:disabled{opacity:.5;cursor:default}' +
        'a.ldc-chip{text-decoration:none;display:inline-block}' +
        '#ldc-input:disabled,#ldc-send:disabled{opacity:.6;cursor:not-allowed}' +
        '#ldc-form{display:flex;border-top:1px solid #e3e5e8}' +
        '#ldc-input{flex:1;min-width:0;border:0;padding:12px;font:inherit;font-size:16px;outline:none}' +
        '#ldc-send{border:0;background:#1e4475;color:#fff;padding:0 16px;cursor:pointer;font:inherit}' +
        '.ldc-contact{background:#fff;border:1px solid #e3e5e8;border-radius:10px;padding:10px;margin:6px 0;display:flex;flex-direction:column;gap:6px}' +
        '.ldc-contact-error{margin:0;color:#b42318;font-size:14px}.ldc-contact-error:empty{display:none}' +
        '.ldc-contact input,.ldc-contact textarea,.ldc-contact select{border:1px solid #c9ccd1;border-radius:6px;padding:7px;font:inherit;background:#fff;color:inherit}' +
        '.ldc-contact textarea{min-height:80px;resize:vertical}' +
        '.ldc-contact-intro{margin:0 0 2px;font-size:13px;color:#4b5563}' +
        '.ldc-cards{display:flex;flex-direction:column;gap:8px;margin:6px 0}' +
        '.ldc-card{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid #e3e5e8;border-radius:12px;padding:8px 10px;text-decoration:none;color:#1d1d1f;transition:border-color .15s,box-shadow .15s}' +
        '.ldc-card img,.ldc-noimg{width:56px;height:56px;object-fit:contain;flex:none;border-radius:6px;background:#f5f6f8}' +
        '.ldc-card-body{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}' +
        '.ldc-card-title{color:#1e4475;font-size:13px;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
        '.ldc-card-meta{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:2px 8px}' +
        '.ldc-badge{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:#1a7f37;white-space:nowrap}' +
        '.ldc-badge:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}' +
        '.ldc-badge.out{color:#b35900}' +
        '.ldc-badge.avail{color:#1e63b5}' +
        '.ldc-delivery{font-size:12px;color:#6b7280}' +
        '.ldc-price{margin-left:auto;font-size:13px;font-weight:700;color:#1e4475;white-space:nowrap}' +
        '.ldc-price small{font-weight:400;color:#6b7280;margin-right:3px}' +
        '.ldc-price s{font-weight:400;color:#6b7280;margin-right:4px}' +
        '.ldc-price .ldc-vat{display:block;margin:0;font-size:11px;text-align:right}' +
        '.ldc-price.offer{color:#dc2626}' + // same red as the website
        // Old and new price next to each other: no room for "vanaf" on a narrow card
        '.ldc-cards{container-type:inline-size}' +
        '@container (max-width:340px){.ldc-price.offer .ldc-from{display:none}}' +
        '.ldc-card-top{display:flex;align-items:center;gap:8px}' +
        '.ldc-off{margin-left:auto;background:#c2410c;color:#fff;font-size:12px;font-weight:700;border-radius:5px;padding:1px 6px}' +
        '.ldc-house{align-self:flex-start;display:inline-flex;align-items:center;gap:4px;background:#1e4475;color:#fff;font-size:11px;font-weight:700;padding:2px 8px 2px 6px;border-radius:10px}' +
        '.ldc-house-logo{width:11px;height:14px;flex:none}' +
        '.ldc-order{background:#fff;border:1px solid #e3e5e8;border-radius:12px;margin:6px 0;max-width:92%;overflow:hidden}' +
        '.ldc-order-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:10px 12px;border-bottom:1px solid #eef0f2}' +
        '.ldc-order-name{font-weight:700;color:#1e4475}' +
        '.ldc-order-date{font-size:12px;color:#6b7280}' +
        '.ldc-pill{font-size:12px;font-weight:600;padding:3px 9px;border-radius:12px;white-space:nowrap;background:#e8eef7;color:#1e4475}' +
        '.ldc-pill.fulfilled{background:#e6f4ea;color:#1a7f37}' +
        '.ldc-pill.partially_fulfilled,.ldc-pill.on_hold{background:#fff4e5;color:#b35900}' +
        '.ldc-pill.cancelled{background:#f1f1f1;color:#6b7280}' +
        '.ldc-item{display:flex;gap:10px;align-items:center;padding:8px 12px}' +
        '.ldc-item + .ldc-item{border-top:1px solid #f3f4f6}' +
        '.ldc-item img,.ldc-item .ldc-noimg{width:44px;height:44px}' +
        '.ldc-item-title{font-size:13px;line-height:1.3;color:#1d1d1f}' +
        '.ldc-item-sub{font-size:12px;color:#6b7280}' +
        '.ldc-badge.wait{color:#1e4475}' +
        '.ldc-badge.gray{color:#6b7280}' +
        '.ldc-order-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-top:1px solid #eef0f2;background:#fafbfc}' +
        '.ldc-track{display:inline-block;background:#1e4475;color:#fff;text-decoration:none;border-radius:8px;padding:7px 12px;font-size:13px;font-weight:600}' +
        // Micro animations (switched off for visitors who ask their system for less motion)
        '@keyframes ldc-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
        '@keyframes ldc-pop{from{opacity:0;transform:translateY(16px) scale(.96)}to{opacity:1;transform:none}}' +
        '@keyframes ldc-pop-out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(12px) scale(.97)}}' +
        '@keyframes ldc-up{from{transform:translateY(100%)}to{transform:none}}' +
        '@keyframes ldc-down{from{transform:none}to{transform:translateY(100%)}}' +
        '@keyframes ldc-dot{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-4px);opacity:1}}' +
        '.ldc-in{animation:ldc-in .28s ease-out backwards}' +
        '#ldc-box.open{animation:ldc-pop .32s cubic-bezier(.22,1,.36,1);transform-origin:bottom right}' +
        '#ldc-box.ldc-closing{animation:ldc-pop-out .18s ease-in forwards}' +
        '#ldc-head .ldc-lang{display:inline-flex;align-items:center;gap:6px;min-width:0;min-height:0;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);border-radius:16px;padding:4px 9px 4px 6px;color:#fff;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
        '.ldc-flag{display:inline-block;width:20px;height:14px;border-radius:2px;overflow:hidden;flex:none;box-shadow:0 0 0 1px rgba(0,0,0,.15)}' +
        '.ldc-flag svg{display:block;width:100%;height:100%}' +
        '.ldc-chev{width:10px;height:6px;transition:transform .2s}' +
        '.ldc-lang[aria-expanded=true] .ldc-chev{transform:rotate(180deg)}' +
        '.ldc-lang-menu{position:absolute;right:12px;background:#fff;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.2);padding:4px;display:none;z-index:2;min-width:180px;max-height:calc(100% - 90px);overflow-y:auto;overscroll-behavior:contain}' +
        '.ldc-lang-menu.open{display:block;animation:ldc-in .18s ease-out}' +
        '.ldc-lang-item{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:10px;border-radius:7px;font:inherit;color:#1d1d1f;cursor:pointer;text-align:left}' +
        '.ldc-lang-item[aria-current=true]{font-weight:700;color:#1e4475}' +
        '.ldc-check{margin-left:auto;color:#1e4475}' +
        '#ldc-head > span:last-child{display:flex;align-items:center;gap:6px}' +
        '.ldc-head-name{display:flex;align-items:center;gap:10px;min-width:0}' +
        '.ldc-avatar{width:36px;height:36px;flex:none;border-radius:50%;background:#e3ecf8;box-shadow:0 0 0 2px rgba(255,255,255,.35)}' +
        '.ldc-typing{display:inline-flex;gap:4px;align-items:center;padding:11px 13px}' +
        '.ldc-typing span{width:7px;height:7px;border-radius:50%;background:#9aa3ad;animation:ldc-dot 1.1s infinite ease-in-out}' +
        '.ldc-typing span:nth-child(2){animation-delay:.15s}' +
        '.ldc-typing span:nth-child(3){animation-delay:.3s}' +
        '#ldc-btn{transition:transform .15s ease,box-shadow .15s ease}' +
        '.ldc-chip{transition:background .15s,color .15s,transform .1s}' +
        '.ldc-chip:active:not(:disabled),#ldc-send:active,.ldc-track:active{transform:scale(.96)}' +
        '.ldc-card{transition:border-color .15s,box-shadow .15s,transform .15s}' +
        '@media (hover:hover){' +
        '.ldc-card:hover{border-color:#1e4475;box-shadow:0 2px 8px rgba(30,68,117,.15);transform:translateY(-1px)}' +
        '.ldc-track:hover{background:#163558}' +
        '#ldc-btn:hover{transform:scale(1.06);box-shadow:0 6px 18px rgba(0,0,0,.3)}' +
        '.ldc-chip:hover:not(:disabled){background:#1e4475;color:#fff}' +
        '.ldc-lang-item:hover{background:#f1f4f9}' +
        '#ldc-head .ldc-lang:hover{background:rgba(255,255,255,.22)}' +
        '}' +
        // Phones: the chat fills the whole screen, bigger buttons for thumbs, room for the iPhone notch and home bar
        '@media (max-width:520px){' +
        '#ldc-box{top:0;right:0;bottom:0;left:0;width:100%;max-width:none;height:100%;max-height:none;border-radius:0;box-shadow:none}' +
        '#ldc-box.open{animation:ldc-up .4s cubic-bezier(.22,1,.36,1)}' +
        '#ldc-box.ldc-closing{animation:ldc-down .28s cubic-bezier(.4,0,1,1) forwards}' +
        '#ldc-head .ldc-lang{padding:6px 10px 6px 8px;font-size:14px;min-height:36px}' +
        '#ldc-head{padding:calc(10px + env(safe-area-inset-top)) 10px 10px 16px;font-size:16px}' +
        '#ldc-head button{min-width:44px;min-height:44px;font-size:22px}' +
        '#ldc-form{padding-bottom:env(safe-area-inset-bottom)}' +
        '#ldc-send{padding:0 18px}' +
        '#ldc-btn{right:16px;bottom:calc(16px + env(safe-area-inset-bottom))}' +
        '#ldc-btn.ldc-hidden{display:none}' +
        '.ldc-msg{max-width:88%;font-size:15px}' +
        '.ldc-chip{padding:9px 14px;font-size:14px}' +
        '.ldc-cards,.ldc-order{max-width:100%}' +
        '.ldc-contact input,.ldc-contact textarea,.ldc-contact select{font-size:16px}' +
        '}' +
        '@media (prefers-reduced-motion:reduce){#ldc-btn,#ldc-box,#ldc-box *{animation:none!important;transition:none!important}}';

    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    // The round chat button: a drawn chat bubble (an emoji looks different on every device)
    var button = el('button', { id: 'ldc-btn', type: 'button', 'aria-label': L.open });
    button.appendChild(svg('0 0 48 48', [
        ['path', { d: 'M14 9h20a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H23.5l-8 7v-7H14a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }],
        ['circle', { cx: 17, cy: 21, r: 2.3, fill: 'currentColor' }],
        ['circle', { cx: 24, cy: 21, r: 2.3, fill: 'currentColor' }],
        ['circle', { cx: 31, cy: 21, r: 2.3, fill: 'currentColor' }],
    ], { class: 'ldc-btn-icon' }));
    var box = el('div', { id: 'ldc-box', role: 'dialog', 'aria-label': L.title });
    var closeButton = el('button', { type: 'button', 'aria-label': L.close }, '×');
    var languageButton = el('button', { type: 'button', class: 'ldc-lang', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'Taal · Language · Sprache · Langue' });
    var languageMenu = el('div', { class: 'ldc-lang-menu', role: 'menu' });
    var head = el('div', { id: 'ldc-head' });
    var headTitle = el('span', {}, L.title);
    var headButtons = el('span');
    headButtons.appendChild(languageButton);
    headButtons.appendChild(closeButton);
    // Kasper's profile picture (a lab ghost with goggles and a flask) left of the name
    var headName = el('span', { class: 'ldc-head-name' });
    headName.appendChild(kasperAvatar());
    headName.appendChild(headTitle);
    head.appendChild(headName);
    head.appendChild(headButtons);
    var log = el('div', { id: 'ldc-log', 'aria-live': 'polite' });
    var form = el('form', { id: 'ldc-form' });
    var input = el('input', { id: 'ldc-input', type: 'text', maxlength: '1000', placeholder: L.placeholder, autocomplete: 'off' });
    var send = el('button', { id: 'ldc-send', type: 'submit' }, L.send);
    form.appendChild(input);
    form.appendChild(send);
    box.appendChild(head);
    box.appendChild(log);
    box.appendChild(form);
    box.appendChild(languageMenu);
    updateLanguageButton();

    // Only show the chat button when Kasper can be reached (a quick check, at most 5 seconds)
    var health = new URL('/health', script ? script.src : location.href).href;
    var controller = window.AbortController ? new AbortController() : null;
    if (controller) setTimeout(function () { controller.abort(); }, 5000);
    fetch(health, { signal: controller ? controller.signal : undefined })
        .then(function (response) {
            if (response.ok) document.body.appendChild(button);
        })
        .catch(function () {});
    document.body.appendChild(box);

    var phone = window.matchMedia ? window.matchMedia('(max-width: 520px)') : { matches: false };
    var pageOverflow = '';

    function setOpen(open) {
        if (open) {
            box.classList.remove('ldc-closing');
            box.classList.add('open');
            button.classList.add('ldc-hidden');
            save();
            if (phone.matches) {
                pageOverflow = document.documentElement.style.overflow;
                document.documentElement.style.overflow = 'hidden';
            }
            return;
        }
        if (!box.classList.contains('open') || box.classList.contains('ldc-closing')) return;
        closeMenu();
        var done = false;
        var finish = function () {
            if (done) return;
            done = true;
            box.classList.remove('open', 'ldc-closing');
            button.classList.remove('ldc-hidden');
            document.documentElement.style.overflow = pageOverflow;
            save();
        };
        if (reduceMotion) return finish();
        box.classList.add('ldc-closing');
        box.addEventListener('animationend', function end(event) {
            if (event.target !== box) return;
            box.removeEventListener('animationend', end);
            finish();
        });
        setTimeout(finish, 450); // in case the animation does not run
    }

    // Escape closes the chat
    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape') return;
        if (languageMenu.classList.contains('open')) closeMenu();
        else if (box.classList.contains('open')) setOpen(false);
    });

    button.addEventListener('click', function () {
        setOpen(!box.classList.contains('open'));
        if (box.classList.contains('open')) {
            if (!phone.matches) input.focus();
            // Start in the language the customer chose before (language menu), otherwise the language of the website.
            // When the customer writes in another language, Kasper switches by himself.
            if (conversationId && !busy && liveStatus === 'bot' && tooOld()) {
                conversationId = null;
                log.textContent = '';
            }
            if (!conversationId && !log.firstChild) {
                applyLanguage(savedLanguage || language);
                start();
            }
        }
    });
    closeButton.addEventListener('click', function () {
        setOpen(false);
    });
    languageButton.addEventListener('click', function (event) {
        event.stopPropagation();
        if (languageMenu.classList.contains('open')) closeMenu();
        else openMenu();
    });
    // A click anywhere else closes the menu
    document.addEventListener('click', function (event) {
        if (languageMenu.classList.contains('open') && !languageMenu.contains(event.target)) closeMenu();
    });
    form.addEventListener('submit', function (event) {
        event.preventDefault();
        var text = input.value.trim();
        if (!text || busy) return;
        input.value = '';
        // The conversation could not start (offline): try again
        if (!conversationId) {
            start().then(function () { ask(text); });
            return;
        }
        ask(text);
    });

    // The language menu: flag + name, the current language marked
    function openMenu() {
        languageMenu.textContent = '';
        Object.keys(languageNames).forEach(function (code) {
            var item = el('button', { type: 'button', class: 'ldc-lang-item', role: 'menuitem', 'aria-current': code === language ? 'true' : 'false' });
            item.appendChild(flag(code));
            item.appendChild(el('span', {}, languageNames[code]));
            if (code === language) item.appendChild(el('span', { class: 'ldc-check' }, '✓'));
            item.addEventListener('click', function () {
                closeMenu();
                chooseLanguage(code);
            });
            languageMenu.appendChild(item);
        });
        languageMenu.style.top = head.offsetHeight + 6 + 'px';
        languageMenu.classList.add('open');
        languageButton.setAttribute('aria-expanded', 'true');
        languageMenu.firstChild.focus();
    }

    function closeMenu() {
        languageMenu.classList.remove('open');
        languageButton.setAttribute('aria-expanded', 'false');
    }

    // Chosen in the menu: remembered in this browser. The conversation goes on in the new language.
    function chooseLanguage(code) {
        if (code === language) return;
        applyLanguage(code);
        try {
            localStorage.setItem('ldc-language', code);
        } catch (e) {}
        savedLanguage = code;
        if (!conversationId) return start();
        if (busy) return;
        busy = true;
        anchor = log.lastChild;
        return request('/language', { conversationId: conversationId, language: code })
            .then(showAnswer)
            .catch(offline)
            .then(function () { busy = false; });
    }

    // Small pictures drawn in code (Windows shows flag emoji as letters, so the flags are drawn too)
    function svg(viewBox, parts, extra) {
        var ns = 'http://www.w3.org/2000/svg';
        var node = document.createElementNS(ns, 'svg');
        var attributes = Object.assign({ viewBox: viewBox, 'aria-hidden': 'true', focusable: 'false' }, extra || {});
        for (var name in attributes) node.setAttribute(name, attributes[name]);
        parts.forEach(function (part) {
            var child = document.createElementNS(ns, part[0]);
            for (var key in part[1]) child.setAttribute(key, part[1][key]);
            node.appendChild(child);
        });
        return node;
    }

    // Kasper the lab ghost, floating: a round ghost with a wavy hem, goggles pushed up, blush, little arms, a light
    // blue lab coat with a name badge and an Erlenmeyer flask. He is tilted a little, with motion lines and a shadow
    // below. The flask liquid is clipped to the inside of the flask, so it can never stick out.
    function kasperAvatar() {
        var ns = 'http://www.w3.org/2000/svg';
        var navy = '#1e4475';
        var line = { stroke: navy, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' };
        var draw = function (extra) { return Object.assign({}, line, extra); };
        var node = function (tag, attributes, children) {
            var item = document.createElementNS(ns, tag);
            for (var key in attributes) item.setAttribute(key, attributes[key]);
            (children || []).forEach(function (child) { item.appendChild(node(child[0], child[1], child[2])); });
            return item;
        };
        var bodyShape = 'M18 49V29c0-8.8 6.3-16 14-16s14 7.2 14 16v20q-2.33 4-4.67 0t-4.67 0-4.67 0-4.67 0-4.67 0-4.66 0z';
        var flaskShape = 'M48.4 36.3v4.2l-3.8 6.4c-.6 1.1 0 2.2 1.3 2.2h8c1.3 0 1.9-1.1 1.3-2.2l-3.8-6.4v-4.2z';

        var ghost = [
            ['path', draw({ d: 'M18.2 34.5c-2.6-.3-4.6 1-5.4 3.2' })],
            ['path', { d: bodyShape, fill: '#fff' }],
            // light blue lab coat: clipped to the body, open V-neck, buttons and a name badge with a K
            ['g', { 'clip-path': 'url(#ldc-body)' }, [
                ['rect', { x: 16, y: 37.6, width: 32, height: 18, fill: '#b9d7f2' }],
                ['path', { d: 'M26.4 37.6L32 43.4l5.6-5.8z', fill: '#fff' }],
                ['path', draw({ d: 'M16 37.6h10.4L32 43.4l5.6-5.8H48M32 43.4v9', 'stroke-width': 1.5 })],
                ['circle', { cx: 34, cy: 45.6, r: .8, fill: navy }],
                ['circle', { cx: 34, cy: 49, r: .8, fill: navy }],
                ['rect', draw({ x: 20.2, y: 40.6, width: 6, height: 4.4, rx: .8, fill: '#4fa3e0', 'stroke-width': 1.3 })],
                ['path', { d: 'M22.3 41.6v2.4M22.3 42.8l1.6-1.2M22.3 42.8l1.6 1.2', stroke: '#fff', 'stroke-width': .9, 'stroke-linecap': 'round' }],
            ]],
            ['path', draw({ d: bodyShape })],
            ['ellipse', { cx: 27.2, cy: 29.5, rx: 2.2, ry: 3, fill: navy }],
            ['ellipse', { cx: 36.8, cy: 29.5, rx: 2.2, ry: 3, fill: navy }],
            ['ellipse', { cx: 23.6, cy: 35, rx: 2.3, ry: 1.4, fill: '#f6b8c9' }],
            ['ellipse', { cx: 40.4, cy: 35, rx: 2.3, ry: 1.4, fill: '#f6b8c9' }],
            ['path', draw({ d: 'M29.6 35.4c1.4 1.4 3.4 1.4 4.8 0', 'stroke-width': 2.2 })],
            // goggles pushed up on the head
            ['path', draw({ d: 'M18.6 22.8c3.6-1.6 23.2-1.6 26.8 0' })],
            ['circle', draw({ cx: 27.2, cy: 21.2, r: 3.8, fill: '#cfe3f7', 'stroke-width': 2.2 })],
            ['circle', draw({ cx: 36.8, cy: 21.2, r: 3.8, fill: '#cfe3f7', 'stroke-width': 2.2 })],
            ['path', { d: 'M25.8 19.8l1.4-1M35.4 19.8l1.4-1', stroke: '#fff', 'stroke-width': 1.2, 'stroke-linecap': 'round' }],
            // the right arm holding the flask
            ['path', draw({ d: 'M45.8 35.2c1.3-.8 2.6-.6 3.4.5' })],
            ['path', { d: flaskShape, fill: '#fff' }],
            ['rect', { x: 43, y: 44.4, width: 14, height: 6, fill: '#4fa3e0', 'clip-path': 'url(#ldc-flask-inside)' }],
            ['path', draw({ d: 'M47.4 36h5.2' + flaskShape.replace('z', ''), 'stroke-width': 2.1 })],
        ];

        // The view box is centred on the ghost; he floats a little lower than the middle
        return node('svg', { viewBox: '2 3.6 60 60', class: 'ldc-avatar', 'aria-hidden': 'true', focusable: 'false' }, [
            ['defs', {}, [
                ['clipPath', { id: 'ldc-flask-inside' }, [['path', { d: flaskShape }]]],
                ['clipPath', { id: 'ldc-body' }, [['path', { d: bodyShape }]]],
            ]],
            ['ellipse', { cx: 32, cy: 58.4, rx: 10, ry: 1.8, fill: navy, opacity: '.18' }],
            ['g', { transform: 'translate(0 1.6) rotate(-8 32 32)' }, ghost],
            ['path', draw({ d: 'M9.5 31.6c-1.2 2-1.2 4 0 6M6 30.1c-2 3-2 6 0 9', 'stroke-width': 1.8, opacity: '.55' })],
        ]);
    }

    function flag(code) {
        var stripes = function (colors) {
            return colors.map(function (color, i) { return ['rect', { y: i * 2, width: 9, height: 2, fill: color }]; });
        };
        var columns = function (colors) {
            return colors.map(function (color, i) { return ['rect', { x: i * 3, width: 3, height: 6, fill: color }]; });
        };
        var cross = function (back, front) {
            return [['rect', { width: 9, height: 6, fill: back }], ['path', { d: 'M3.2 0V6M0 3H9', stroke: front, 'stroke-width': 1.3 }]];
        };
        var shield = function (x, y, color) { // simplified: the flag is only 20 pixels wide
            return ['path', { d: 'M' + x + ' ' + y + 'h2v1.6l-1 1l-1-1z', fill: color, stroke: '#FFFFFF', 'stroke-width': 0.3 }];
        };
        var drawings = {
            bg: ['0 0 9 6', stripes(['#FFFFFF', '#00966E', '#D62612'])],
            cs: ['0 0 9 6', [['rect', { width: 9, height: 3, fill: '#FFFFFF' }], ['rect', { y: 3, width: 9, height: 3, fill: '#D7141A' }], ['path', { d: 'M0 0L4.5 3L0 6z', fill: '#11457E' }]]],
            da: ['0 0 9 6', cross('#C8102E', '#FFFFFF')],
            et: ['0 0 9 6', stripes(['#0072CE', '#000000', '#FFFFFF'])],
            el: ['0 0 27 18', [['rect', { width: 27, height: 18, fill: '#0D5EAF' }], ['path', { d: 'M10 3H27M10 7H27M0 11H27M0 15H27M5 0V10M0 5H10', stroke: '#FFFFFF', 'stroke-width': 2 }]]],
            es: ['0 0 9 6', [['rect', { width: 9, height: 6, fill: '#AA151B' }], ['rect', { y: 1.5, width: 9, height: 3, fill: '#F1BF00' }]]],
            fi: ['0 0 9 6', cross('#FFFFFF', '#002F6C')],
            hr: ['0 0 9 6', stripes(['#FF0000', '#FFFFFF', '#171796']).concat([shield(3.5, 1.5, '#FF0000')])],
            hu: ['0 0 9 6', stripes(['#CE2939', '#FFFFFF', '#477050'])],
            it: ['0 0 9 6', columns(['#008C45', '#F4F5F0', '#CD212A'])],
            pl: ['0 0 9 6', [['rect', { width: 9, height: 3, fill: '#FFFFFF' }], ['rect', { y: 3, width: 9, height: 3, fill: '#DC143C' }]]],
            pt: ['0 0 9 6', [['rect', { width: 9, height: 6, fill: '#DA291C' }], ['rect', { width: 3.6, height: 6, fill: '#046A38' }], ['path', { d: 'M2.4 3a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0', fill: '#FFE900' }]]],
            ro: ['0 0 9 6', columns(['#002B7F', '#FCD116', '#CE1126'])],
            sk: ['0 0 9 6', stripes(['#FFFFFF', '#0B4EA2', '#EE1C25']).concat([shield(1.8, 1.6, '#EE1C25')])],
            sl: ['0 0 9 6', stripes(['#FFFFFF', '#005DA4', '#ED1C24']).concat([shield(1.5, 0.8, '#005DA4')])],
            sv: ['0 0 9 6', cross('#006AA7', '#FECC02')],
            nl: ['0 0 9 6', stripes(['#AE1C28', '#FFFFFF', '#21468B'])],
            de: ['0 0 9 6', stripes(['#000000', '#DD0000', '#FFCE00'])],
            fr: ['0 0 3 2', [['rect', { x: 0, width: 1, height: 2, fill: '#0055A4' }], ['rect', { x: 1, width: 1, height: 2, fill: '#FFFFFF' }], ['rect', { x: 2, width: 1, height: 2, fill: '#EF4135' }]]],
            en: ['0 0 60 30', [
                ['rect', { width: 60, height: 30, fill: '#012169' }],
                ['path', { d: 'M0,0 L60,30 M60,0 L0,30', stroke: '#FFFFFF', 'stroke-width': 6 }],
                ['path', { d: 'M0,0 L60,30 M60,0 L0,30', stroke: '#C8102E', 'stroke-width': 2 }],
                ['path', { d: 'M30,0 V30 M0,15 H60', stroke: '#FFFFFF', 'stroke-width': 10 }],
                ['path', { d: 'M30,0 V30 M0,15 H60', stroke: '#C8102E', 'stroke-width': 6 }],
            ]],
        };
        var drawing = drawings[code] || drawings.en;
        var frame = el('span', { class: 'ldc-flag' });
        frame.appendChild(svg(drawing[0], drawing[1], { preserveAspectRatio: 'xMidYMid slice' }));
        return frame;
    }

    // The button in the header: flag, language code and a "v"
    function updateLanguageButton() {
        languageButton.textContent = '';
        languageButton.appendChild(flag(language));
        languageButton.appendChild(el('span', {}, language.toUpperCase()));
        languageButton.appendChild(svg('0 0 10 6', [['path', { d: 'M1 1l4 4 4-4', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]], { class: 'ldc-chev' }));
        languageButton.setAttribute('aria-label', languageNames[language] + ' – Taal · Language · Sprache · Langue');
    }

    // Puts the widget's own texts (title, input, card labels) in another language
    function applyLanguage(code) {
        if (!labels[code]) return;
        language = code;
        L = labels[code];
        headTitle.textContent = L.title;
        input.placeholder = L.placeholder;
        send.textContent = L.send;
        closeButton.setAttribute('aria-label', L.close);
        updateLanguageButton();
    }

    function el(tag, attributes, text) {
        var node = document.createElement(tag);
        for (var name in attributes || {}) node.setAttribute(name, attributes[name]);
        if (text) node.textContent = text;
        return node;
    }

    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var anchor = null; // the customer's last message: the answer below it is read from the top
    var typingBubble = null;

    function pause(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, reduceMotion || replaying ? 0 : ms); });
    }

    // Adds something to the chat with a small fade-in, and scrolls so it can be seen
    function add(node) {
        node.className += ' ldc-in';
        if (typingBubble && typingBubble.parentNode === log) log.insertBefore(node, typingBubble);
        else log.appendChild(node);
        follow();
    }

    // Scroll down to the newest message, but never so far that the start of the current answer
    // (the customer's question) disappears: long answers are read from the top
    function follow() {
        var top = log.scrollHeight - log.clientHeight;
        if (anchor && anchor.parentNode === log) top = Math.min(top, anchor.offsetTop - 8);
        if (top <= log.scrollTop) return;
        if (log.scrollTo && !reduceMotion) log.scrollTo({ top: top, behavior: 'smooth' });
        else log.scrollTop = top;
    }

    // The three bouncing dots while Kasper "types"
    function typing(on) {
        if (on && !typingBubble) {
            var dots = el('div', { class: 'ldc-msg ldc-bot ldc-typing', 'aria-label': '…' });
            for (var i = 0; i < 3; i++) dots.appendChild(el('span'));
            add(dots);
            typingBubble = dots;
        } else if (!on && typingBubble) {
            typingBubble.remove();
            typingBubble = null;
        }
    }

    // Asks the server; the typing dots stay at least a moment, so a fast answer does not "jump" in
    function request(path, body) {
        if (liveStatus === 'agent' && path === '/message') return post(path, body);
        typing(true);
        return Promise.all([post(path, body), pause(650)])
            .then(function (results) { return results[0]; })
            .finally(function () { typing(false); });
    }

    function post(path, body) {
        return fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (response) {
            return response.json().then(function (data) {
                data.__status = response.status;
                return data;
            });
        });
    }

    // Shows a message; only http(s) links become clickable
    function show(text, from) {
        var bubble = el('div', { class: 'ldc-msg ' + (from === 'me' ? 'ldc-me' : 'ldc-bot') });
        String(text || '')
            .split(/(https?:\/\/[^\s]+)/g)
            .forEach(function (part) {
                if (/^https?:\/\//.test(part)) {
                    var link = el('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part);
                    bubble.appendChild(link);
                } else if (part) {
                    bubble.appendChild(document.createTextNode(part));
                }
            });
        add(bubble);
    }

    // Shows an answer one piece at a time, like someone typing:
    //   text -> cards -> (dots) question -> buttons -> contact button -> (dots) "anything else?" -> topic buttons
    // Returns a promise that ends when everything is on screen.
    function showAnswer(answer) {
        if (!replaying) remember({ bot: answer });
        var steps = [];
        // Kasper switched language (the customer writes in another language): follow along
        if (answer.language && answer.language !== language) applyLanguage(answer.language);
        if (answer.contactLabel) contactLabel = answer.contactLabel;
        if (answer.contactTopic) contactTopic = answer.contactTopic;
        if (answer.contactSubjects) contactSubjects = answer.contactSubjects;
        if (answer.live) {
            if (typeof answer.live.seq === 'number') liveSeq = Math.max(liveSeq, answer.live.seq);
            setLive(answer.live.status);
        }
        if (answer.agentMessage) steps.push(function () { showAgent(answer.agentName, answer.agentMessage); });
        if (answer.system) steps.push(function () { add(el('div', { class: 'ldc-sys' }, answer.system)); });
        if (answer.text) steps.push(function () { show(answer.text, 'bot'); });
        if (answer.products) steps.push(function () { productCards(answer.products); return pause(250 + answer.products.length * 90); });
        if (answer.order) steps.push(function () { orderCard(answer.order); return pause(350); });
        if (answer.question) steps.push(typeThen(answer.question));
        if (answer.buttons) {
            steps.push(function () {
                row(answer.buttons.map(function (b) {
                    return { label: b.label, onClick: function () { action(b.id, b.label); } };
                }));
            });
        }
        if (answer.contactOffer) {
            steps.push(function () {
                row([{ label: contactLabel || L.send, onClick: contactForm }]);
                // e.g. cancelling an order: Kasper cannot do it, so the form opens right away
                if (answer.openContactForm && !replaying) contactForm();
                return pause(150);
            });
        }
        // When the form opened by itself, the customer fills it in first: no "anything else?" under it
        if (answer.followUp && !answer.openContactForm) steps.push(typeThen(answer.followUp));
        if (answer.quickReplies && !answer.openContactForm) {
            steps.push(function () {
                row(answer.quickReplies.map(function (label) {
                    return { label: label, onClick: function () { ask(label); } };
                }));
            });
        }
        return steps.reduce(function (chain, step) {
            return chain.then(step);
        }, Promise.resolve());
    }

    // A message from a colleague: like Kasper's, with the colleague's name above it
    function showAgent(name, text) {
        var bubble = el('div', { class: 'ldc-msg ldc-bot ldc-agent' });
        bubble.appendChild(el('span', { class: 'ldc-agent-name' }, (name || '') + ' · Laboratoriumdiscounter'));
        String(text || '')
            .split(/(https?:\/\/[^\s]+)/g)
            .forEach(function (part) {
                if (/^https?:\/\//.test(part)) bubble.appendChild(el('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part));
                else if (part) bubble.appendChild(document.createTextNode(part));
            });
        add(bubble);
    }

    // While a colleague is asked or has the conversation, ask the server every 3 seconds for new messages;
    // otherwise every 15 seconds while the chat is open (a colleague can also join by himself)
    function setLive(status) {
        liveStatus = status === 'waiting' || status === 'agent' ? status : 'bot';
        clearTimeout(liveTimer);
        if (!replaying) liveTimer = setTimeout(livePoll, liveStatus === 'bot' ? 15000 : 3000);
        save();
    }

    function livePoll() {
        if (!conversationId) return;
        if (liveStatus === 'bot' && !box.classList.contains('open')) return setLive('bot');
        post('/poll', { conversationId: conversationId, after: liveSeq })
            .then(function (data) {
                if (data.__status === 404) { liveStatus = 'bot'; return; } // conversation gone: stop asking
                if (data.__status !== 200) return setLive(liveStatus); // try again later
                var chain = Promise.resolve();
                (data.messages || []).forEach(function (m) {
                    liveSeq = Math.max(liveSeq, m.seq);
                    var answer = m.from === 'agent' ? { agentName: m.agent, agentMessage: m.text } : { system: m.text, contactOffer: m.contactOffer };
                    chain = chain.then(function () { return showAnswer(answer); });
                });
                return chain.then(function () { setLive(data.status); });
            })
            .catch(function () { setLive(liveStatus); });
    }

    // A second message in one answer: first the typing dots, then the message
    function typeThen(text) {
        return function () {
            typing(true);
            return pause(Math.min(1100, 350 + text.length * 8)).then(function () {
                typing(false);
                show(text, 'bot');
            });
        };
    }

    // Product cards like on the website: picture, name, stock (green/orange dot) and price.
    // The whole card links to the product page. Only Shopify pictures and http(s) links are used.
    function productCards(products) {
        var list = el('div', { class: 'ldc-cards' });
        products.forEach(function (product, index) {
            var url = /^https?:\/\//.test(product.url || '') ? product.url : null;
            // A product in this shop opens in the same tab (the chat comes along); anything else in a new tab
            var sameShop = url && new URL(url).host === location.host;
            var card = el(url ? 'a' : 'div', url ? (sameShop ? { class: 'ldc-card', href: url } : { class: 'ldc-card', href: url, target: '_blank', rel: 'noopener' }) : { class: 'ldc-card' });
            if (/^https:\/\/cdn\.shopify\.com\//.test(product.image || '')) {
                card.appendChild(el('img', { src: product.image, alt: '', loading: 'lazy' }));
            } else {
                card.appendChild(el('span', { class: 'ldc-noimg' }));
            }
            var body = el('span', { class: 'ldc-card-body' });
            // First line: house brand on the left, the monthly offer percentage in the top right corner
            var top = el('span', { class: 'ldc-card-top' });
            if (product.houseBrand) {
                var house = el('span', { class: 'ldc-house' });
                house.appendChild(houseLogo());
                house.appendChild(document.createTextNode(L.houseBrand));
                top.appendChild(house);
            }
            if (product.discount) top.appendChild(el('span', { class: 'ldc-off' }, '−' + product.discount.percent + '%'));
            if (top.firstChild) body.appendChild(top);
            body.appendChild(el('span', { class: 'ldc-card-title' }, product.title.replace(/ (?=%)/g, '\u00a0')));
            var meta = el('span', { class: 'ldc-card-meta' });
            // Same pills as the website: green "Op voorraad" / "In productie", blue "Leverbaar", orange "Niet op voorraad"
            var stock = { in: ['', L.stockIn], prod: ['', L.stockProd], avail: [' avail', L.stockAvail], out: [' out', L.stockOut] }[product.stock];
            meta.appendChild(stock ? el('span', { class: 'ldc-badge' + stock[0] }, stock[1]) : el('span'));
            if (product.price) {
                var price = el('span', { class: product.discount ? 'ldc-price offer' : 'ldc-price' });
                var paint = function () { paintPrice(price, product); };
                paint();
                pricePainters.push(paint);
                meta.appendChild(price);
            }
            body.appendChild(meta);
            if (product.delivery) body.appendChild(el('span', { class: 'ldc-delivery' }, deliveryText(product.delivery)));
            card.appendChild(body);
            card.className += ' ldc-in';
            card.style.animationDelay = index * 90 + 'ms'; // one after the other
            list.appendChild(card);
        });
        add(list);
    }

    // Prices incl. or excl. VAT, like the visitor chose at the top of the website. Shopify's prices are excl. VAT;
    // the theme (snippets/lab-vat-engine.liquid) knows the choice and the VAT rate of the visitor's country.
    // Without the theme (test page) the price stays as it is, without a note.
    var pricePainters = [];

    function paintPrice(node, product) {
        var vat = window.labVat;
        var incl = vat && vat.mode() === 'incl';
        var show = function (price) {
            return formatPrice(incl ? { amount: Math.round(price.amount * vat.rate * 100) / 100, currency: price.currency } : price);
        };
        node.textContent = '';
        if (product.priceFrom) node.appendChild(el('small', { class: 'ldc-from' }, L.from));
        if (product.discount) node.appendChild(el('s', {}, show(product.price)));
        node.appendChild(document.createTextNode(show(product.discount ? product.discount.price : product.price)));
        if (vat) node.appendChild(el('small', { class: 'ldc-vat' }, incl ? L.vatIncl : L.vatExcl));
    }

    // The visitor uses the switch: the theme changes a class on <html>, the cards already on screen follow
    new MutationObserver(function () {
        pricePainters.forEach(function (paint) { paint(); });
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // The own-brand logo (same as on the website), drawn in the text colour
    function houseLogo() {
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        var attributes = { class: 'ldc-house-logo', viewBox: '4 0 296 383', fill: 'none', stroke: 'currentColor', 'stroke-width': '20', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' };
        for (var name in attributes) svg.setAttribute(name, attributes[name]);
        [
            ['path', { d: 'M108,102 C70,118 48,150 42,190 L14,250 L32,262 L30,320 L70,322 L74,380 M238,165 C254,190 256,215 244,240 L198,320 L210,380' }],
            ['path', { d: 'M131,86 L131,128 A60,60 0 1 0 163,128 L163,86 M120,86 L174,86' }],
            ['path', { d: 'M92,186 C112,176 132,176 147,186 S182,196 202,186' }],
            ['path', { d: 'M281.5,71.8 L293.8,71.4 L293.8,92.6 L281.5,92.2 L278.9,98.4 L287.9,106.9 L272.9,121.9 L264.4,112.9 L258.2,115.5 L258.6,127.8 L237.4,127.8 L237.8,115.5 L231.6,112.9 L223.1,121.9 L208.1,106.9 L217.1,98.4 L214.5,92.2 L202.2,92.6 L202.2,71.4 L214.5,71.8 L217.1,65.6 L208.1,57.1 L223.1,42.1 L231.6,51.1 L237.8,48.5 L237.4,36.2 L258.6,36.2 L258.2,48.5 L264.4,51.1 L272.9,42.1 L287.9,57.1 L278.9,65.6 Z' }],
            ['circle', { cx: '248', cy: '82', r: '14' }],
            ['circle', { cx: '130', cy: '45', r: '10' }],
            ['circle', { cx: '175', cy: '18', r: '13' }],
        ].forEach(function (part) {
            var node = document.createElementNS(ns, part[0]);
            for (var key in part[1]) node.setAttribute(key, part[1][key]);
            svg.appendChild(node);
        });
        return svg;
    }

    // Order card: number, date, status pill, items with picture and state, total and a track & trace button
    function orderCard(order) {
        var O = orderLabels[language] || orderLabels.en;
        var card = el('div', { class: 'ldc-order' });

        var head = el('div', { class: 'ldc-order-head' });
        var titleBox = el('div');
        titleBox.appendChild(el('div', { class: 'ldc-order-name' }, order.name));
        var date = formatDate(order.date);
        if (date) titleBox.appendChild(el('div', { class: 'ldc-order-date' }, O.orderedOn + ' ' + date));
        head.appendChild(titleBox);
        var statusKey = /^[a-z_]+$/.test(order.status || '') ? order.status : '';
        head.appendChild(el('span', { class: 'ldc-pill ' + statusKey }, O.status[statusKey] || order.status));
        card.appendChild(head);

        (order.items || []).forEach(function (item) {
            var row = el('div', { class: 'ldc-item' });
            if (/^https:\/\/cdn\.shopify\.com\//.test(item.image || '')) row.appendChild(el('img', { src: item.image, alt: '', loading: 'lazy' }));
            else row.appendChild(el('span', { class: 'ldc-noimg' }));
            var body = el('span', { class: 'ldc-card-body' });
            body.appendChild(el('span', { class: 'ldc-item-title' }, item.title));
            body.appendChild(el('span', { class: 'ldc-item-sub' }, item.quantity + '×' + (item.variant ? ' · ' + item.variant : '')));
            var stateClass = { shipped: '', preparing: ' wait', backorder: ' out', cancelled: ' gray' }[item.state] || ' gray';
            body.appendChild(el('span', { class: 'ldc-badge' + stateClass }, O.item[item.state] || ''));
            row.appendChild(body);
            card.appendChild(row);
        });

        var trackUrl = (order.tracking || []).map(function (t) { return t.url; }).filter(function (url) { return /^https?:\/\//.test(url || ''); })[0];
        if (order.total || trackUrl) {
            var foot = el('div', { class: 'ldc-order-foot' });
            var total = el('span', { class: 'ldc-price' });
            if (order.total) {
                total.appendChild(el('small', {}, O.total));
                total.appendChild(document.createTextNode(formatPrice(order.total)));
            }
            foot.appendChild(total);
            if (trackUrl) foot.appendChild(el('a', { class: 'ldc-track', href: trackUrl, target: '_blank', rel: 'noopener noreferrer' }, O.track));
            card.appendChild(foot);
        }

        add(card);
    }

    function formatDate(iso) {
        var date = new Date(iso);
        if (!iso || isNaN(date)) return '';
        var locale = language === 'en' ? 'en-GB' : language;
        return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
    }

    // "Levertijd naar Nederland: 1–2 werkdagen", like the product page
    function deliveryText(delivery) {
        var range = delivery.lo === delivery.hi ? String(delivery.lo) : delivery.lo + '–' + delivery.hi;
        var name = country;
        try {
            name = new Intl.DisplayNames([language], { type: 'region' }).of(country) || country;
        } catch (e) {}
        return (delivery.unit === 'weeks' ? L.weeks : L.days).replace('{range} ', '{range}\u00a0').replace('{country}', name).replace('{range}', String(range).replace('–', '\u2060–\u2060')); // "1–2 werkdagen" stays on one line
    }

    function formatPrice(price) {
        var locale = { nl: 'nl-NL', en: 'en-IE', pt: 'pt-PT' }[language] || language;
        try {
            return new Intl.NumberFormat(locale, { style: 'currency', currency: price.currency, currencyDisplay: 'narrowSymbol' }).format(Number(price.amount));
        } catch (e) {
            return price.amount + ' ' + price.currency;
        }
    }

    // A row of buttons; after one click all buttons in the row are switched off
    function row(items) {
        var wrap = el('div', { class: 'ldc-row' });
        items.forEach(function (item) {
            var chip = el('button', { class: 'ldc-chip', type: 'button' }, item.label);
            chip.addEventListener('click', function () {
                Array.prototype.forEach.call(wrap.children, function (c) { c.disabled = true; });
                item.onClick();
            });
            wrap.appendChild(chip);
        });
        add(wrap);
    }

    // Kasper cannot be reached (NAS or internet down). Shown once: the shop's standard contact details
    // (they are in this file, so they work without the server), buttons to call or e-mail, and "try again".
    // Typing is switched off until Kasper answers again.
    var isOffline = false;

    function offline() {
        typing(false);
        if (isOffline) return;
        isOffline = true;
        input.disabled = true;
        send.disabled = true;
        input.placeholder = L.offlinePlaceholder;
        show(L.offline, 'bot');
        var links = el('div', { class: 'ldc-row' });
        links.appendChild(el('a', { class: 'ldc-chip', href: 'tel:+31255700210' }, L.callUs));
        links.appendChild(el('a', { class: 'ldc-chip', href: 'mailto:info@laboratoriumdiscounter.nl' }, L.mailUs));
        var retry = el('button', { class: 'ldc-chip', type: 'button' }, L.retry);
        retry.addEventListener('click', function () {
            retry.disabled = true;
            backOnline();
            if (!conversationId) start();
            else request('/language', { conversationId: conversationId, language: language }).then(showAnswer).catch(offline);
        });
        links.appendChild(retry);
        add(links);
    }

    function backOnline() {
        isOffline = false;
        input.disabled = false;
        send.disabled = false;
        input.placeholder = L.placeholder;
    }

    function start() {
        busy = true;
        anchor = null;
        return request('/start', { language: language, country: country })
            .then(function (answer) {
                conversationId = answer.conversationId;
                contactLabel = answer.contactLabel || contactLabel;
                history = [];
                liveSeq = 0;
                setLive('bot');
                return showAnswer(answer);
            })
            .catch(offline)
            .then(function () { busy = false; });
    }

    function ask(text) {
        if (busy) return;
        show(text, 'me');
        remember({ me: text });
        anchor = log.lastChild;
        busy = true;
        request('/message', { conversationId: conversationId, text: text })
            .then(function (answer) {
                // The conversation is gone (server restarted, or 2 hours without activity): start a new one
                // quietly and answer the same message, so the customer does not notice
                if (answer.__status === 404) {
                    return request('/start', { language: language, country: country }).then(function (fresh) {
                        conversationId = fresh.conversationId;
                        liveSeq = 0;
                        setLive('bot');
                        save();
                        return request('/message', { conversationId: conversationId, text: text });
                    }).then(showAnswer);
                }
                return showAnswer(answer);
            })
            .catch(offline)
            .then(function () { busy = false; });
    }

    function action(id, label) {
        if (busy) return;
        show(label, 'me');
        remember({ me: label });
        anchor = log.lastChild;
        busy = true;
        request('/action', { conversationId: conversationId, action: id })
            .then(showAnswer)
            .catch(offline)
            .then(function () { busy = false; });
    }

    // Saves the conversation in this tab (see STORE_KEY)
    function remember(item) {
        history.push(item);
        lastMessageAt = Date.now();
        if (history.length > MAX_SAVED) history = history.slice(-MAX_SAVED);
        save();
    }

    function save() {
        if (!conversationId) return;
        try {
            sessionStorage.setItem(STORE_KEY, JSON.stringify({ id: conversationId, at: lastMessageAt, language: language, open: box.classList.contains('open'), history: history, live: liveStatus, liveSeq: liveSeq }));
        } catch (e) {}
    }

    // Shows the saved conversation again on a new page, at once (no typing dots). Only the buttons
    // under the last message still work, like before. An open contact form is not brought back.
    function restore() {
        conversationId = saved.id;
        history = saved.history.slice(-MAX_SAVED);
        if (labels[saved.language]) applyLanguage(saved.language);
        replaying = true;
        busy = true;
        return history
            .reduce(function (chain, item) {
                return chain.then(function () {
                    if (item && typeof item.me === 'string') return show(item.me, 'me');
                    if (item && item.bot && typeof item.bot === 'object') return showAnswer(item.bot);
                });
            }, Promise.resolve())
            .catch(function () {})
            .then(function () {
                replaying = false;
                busy = false;
                // A colleague was (being) asked on the previous page: carry on asking for new messages
                liveSeq = Number(saved.liveSeq) || 0;
                setLive(saved.live);
                // Buttons above the customer's last message were already used or passed by
                var mine = log.querySelectorAll('.ldc-me');
                var lastMine = mine[mine.length - 1];
                Array.prototype.forEach.call(log.querySelectorAll('.ldc-row'), function (r) {
                    if (lastMine && r.compareDocumentPosition(lastMine) & Node.DOCUMENT_POSITION_FOLLOWING) {
                        Array.prototype.forEach.call(r.children, function (c) { c.disabled = true; });
                    }
                });
                log.scrollTop = log.scrollHeight;
            });
    }

    function contactForm() {
        var formBox = el('form', { class: 'ldc-contact' });
        var name = el('input', { type: 'text', placeholder: L.name, maxlength: '100', required: 'required', autocomplete: 'name' });
        var email = el('input', { type: 'email', placeholder: L.email, maxlength: '254', required: 'required', autocomplete: 'email' });
        // Subject: a dropdown with the fitting subject already chosen, "Other question" last
        // data-native-select: the phone's or browser's own list. The website's list (theme snippet lab-select) covers the whole chat
        var subject = el('select', { 'aria-label': L.subject, 'data-native-select': '' });
        for (var key in contactSubjects || { other: L.subject }) {
            var option = el('option', { value: key }, (contactSubjects || { other: L.subject })[key]);
            if (key === contactTopic) option.selected = true;
            subject.appendChild(option);
        }
        var message = el('textarea', { placeholder: L.message, maxlength: '3000', required: 'required' });
        var buttons = el('div', { class: 'ldc-row' });
        var submit = el('button', { class: 'ldc-chip', type: 'submit' }, L.send);
        var cancel = el('button', { class: 'ldc-chip', type: 'button' }, L.close); // not 'cancel': confusing in a cancel-my-order form
        buttons.appendChild(submit);
        buttons.appendChild(cancel);
        var intro = el('p', { class: 'ldc-contact-intro' }, L.formIntro);
        var error = el('p', { class: 'ldc-contact-error', role: 'alert' });
        [intro, subject, name, email, message, error, buttons].forEach(function (node) { formBox.appendChild(node); });
        add(formBox);
        name.focus();

        cancel.addEventListener('click', function () { formBox.remove(); });
        formBox.addEventListener('submit', function (event) {
            event.preventDefault();
            submit.disabled = true;
            error.textContent = '';
            post('/contact', { conversationId: conversationId, topic: subject.value, name: name.value, email: email.value, message: message.value })
                .then(function (answer) {
                    // Not sent (wrong e-mail address, mail server down): the form stays open with everything the customer typed
                    if (answer.__status !== 200) {
                        error.textContent = answer.text || L.offline;
                        submit.disabled = false;
                        if (answer.__status === 400) email.focus();
                        return;
                    }
                    formBox.remove();
                    show(answer.text || L.offline, 'bot');
                    if (answer.text) remember({ bot: { text: answer.text } });
                })
                .catch(function () {
                    submit.disabled = false;
                    offline();
                });
        });
    }

    if (saved) {
        restore();
        // Open again when it was open, but not on a phone: there the chat covers the whole page
        if (saved.open && !phone.matches) setOpen(true);
    }
})();

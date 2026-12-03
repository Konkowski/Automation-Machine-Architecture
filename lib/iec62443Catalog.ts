// ============================================================
// AMA — IEC 62443-3-3 system requirements checklist
// Criteria from the company checklist (62443-3.3 1.xlsx, AC&E material):
// every SR and RE with the lowest security level that requires it,
// the requirement, how to read it and the notes collected so far.
// Plus the cybersecurity items of the Machinery Regulation (EU) 2023/1230.
// Generated once from the spreadsheet; edit here to change the criteria.
// ============================================================

export interface Requirement62443 {
    /** 'SR 1.1' or 'SR 1.1 RE(1)' */
    id: string;
    /** Foundational requirement 1..7 */
    fr: number;
    title: string;
    /** Lowest security level that requires it (1..4) */
    sl: number;
    requirement: string;
    guidance: string;
    notes: string;
}

export const FR_NAMES: Record<number, string> = {
    1: "Identification and authentication control",
    2: "Use control",
    3: "System integrity",
    4: "Data confidentiality",
    5: "Restricted data flow",
    6: "Timely response to events",
    7: "Resource availability"
};

export const FR_SHORT = ['IAC', 'UC', 'SI', 'DC', 'RDF', 'TRE', 'RA'];

export const REQUIREMENTS_62443_3_3: Requirement62443[] = [
    {
        "id": "SR 1.1",
        "fr": 1,
        "title": "Human user identification and authentication",
        "sl": 1,
        "requirement": "Il sistema di controllo dovrà fornire la capacità di identificare e autenticare tutti gli utenti umani.\nLa capacità di identificazione e autenticazione dovrà essere presente su tutte le interfacce che forniscono agli utenti umani l'accesso al sistema di controllo. \nDovrà essere garantita la separazione dei compiti e privilegi minimi in conformità con le politiche e le procedure di sicurezza applicabili.",
        "guidance": "passwords con identificazione funzione : OPERATORE SERVICE MANUTENTORE ecc..",
        "notes": "Verificare la protezione del BIOS con password specifica\nLivello USER (SL0): solo cambio ricetta - no modifica parametri\nLivello SERVICE: modifica parametri\nDevo inserire una password per poter avviare la macchina, oppure abilitarlo con un selettore a chiave --> SL1 solo per la funzione di avvio della macchina.\nEsterno all'organizzazione SECOMEA: hardware non complance quindi mi riduce il SL a 1\nInterno all'organizzazione è un SL0 perchè il protocollo utilizzato per la connessione verso il MES non ha autenticazione. Se utilizzassi il OPC-UA con autenticazione"
    },
    {
        "id": "SR 1.1 RE(1)",
        "fr": 1,
        "title": "Unique identification and authentication",
        "sl": 2,
        "requirement": "Il sistema di controllo deve fornire la capacità di identificare ed autenticare in maniera univoca tutti gli utenti umani.",
        "guidance": "Nome e cognome  es. MARIO ROSSI - Codice univoco \npasswords, tokens, biometrics, autenticazione multifattore, luogo geografico possono essere utilizzati. Il requisito è applicato sia su accessi ai sistemi di controllo sia locali che remoti.",
        "notes": "Non applicabile per SL1\nSe vengono utilizzati nomi e cognome, allora attenzione al trattamento dei dati sensibili. Bisogna dichiarazione l'uso che si fa del dato. Si consiglia di utilizzrare metodi alternativi di identificazione dell'operatore (es. caratteri alfanumerici) che solo il reparto HR può legare a un \"nome e cognome\"."
    },
    {
        "id": "SR 1.1 RE(2)",
        "fr": 1,
        "title": "Multifactor authentication for untrusted networks",
        "sl": 3,
        "requirement": "Il sistema di controllo dovrà garantire la capacità di utilizzare l'autenticazione a più fattori per utenti che accedono da reti non attendibili.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 1.1 RE(3)",
        "fr": 1,
        "title": "Multifactor authentication for all networks",
        "sl": 4,
        "requirement": "Il sistema di controllo dovrà fornire garantire l'autenticazione a più fattori degli utenti che accedono da qualsiasi rete.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 1.2",
        "fr": 1,
        "title": "Software process and device identification and Authentication",
        "sl": 2,
        "requirement": "Il sistema di controllo deve essere in grado di fornire la capacità di identificare ed autenticare  tutti i dispositivi e processi software.",
        "guidance": "La funzione di identificazione e autenticazione è quella di associare uno specifico ID ad ogni dispositivo o processo software. Tutte le entità devono essere identificate e autenticate utilizzando ad esempio passwords, token, locations.",
        "notes": "Se ricevo un comando di start da remoto, il segnale deve essere verificato?\nAi fini del nuovo regolamento macchine devo verificare il checksum, indistintamente dal SL sia del software macchina che del software safety. Il checksum deve essere facilmente visibile.\n\n\"La macchina o il prodotto correlato devono individuare il software installato sullo stesso, necessario per il suo funzionamento in condizioni di sicurezza, e devono essere in grado di fornire tali informazioni in qualsiasi momento in un formato facilmente accessibile\""
    },
    {
        "id": "SR 1.2 RE(1)",
        "fr": 1,
        "title": "Unique identification and authentication",
        "sl": 3,
        "requirement": "Il sistema di controllo deve fornire la capacità di identificare ed autenticare in maniera univoca tutti i dispositivi e processi sw",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 1.3",
        "fr": 1,
        "title": "Account management",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire la possibilità di gestione degli account in termini di aggiunta, disattivazione, rimozione e modifica degli stessi.\nAccount di default del sistema inutilizzati devono poter essere rimossi.",
        "guidance": "La gestione degli account può prevedere la suddivisione degli account in gruppi, la definizione di regole per l'appartenenza ai gruppi e l'assegnazione delle relative autorizzazioni. \nE' possibile l'utilizzo di account condivisi sulla base dell'analisi rischi. \nDevono essere prese adeguate controntromisure e devono essere documentate.",
        "notes": ""
    },
    {
        "id": "SR 1.3 RE(1)",
        "fr": 1,
        "title": "Unified account management",
        "sl": 3,
        "requirement": "Il sistema deve fornire una gestione  centralizzata degli account.",
        "guidance": "",
        "notes": "Fa riferimento a Active Directory, Umac di Siemens, etc."
    },
    {
        "id": "SR 1.4",
        "fr": 1,
        "title": "Identifier management",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire la capacità di supportare la gestione degli ID per utente, gruppo, ruolo o interfaccia del sistema di controllo.",
        "guidance": "L' ID può essere basata su regole, dispositivi o appartenenza a gruppi. Azioni di emergenza locali devono sempre essere disponibili e non soggette a identificazione. L'identificazione può essere richiesta solo per alcune porzioni del sistema e non necessariamente per l'intero sistema di controllo. \nES. per dispositivi wireless può essere richiesta l'identificazione mentre per dispositivi cablati no. \nLa gestione dell'identificazione è basata sulla policy e sulle procedure locali stabilite in accordo a IEC 62443-2-1.",
        "notes": ""
    },
    {
        "id": "SR 1.5",
        "fr": 1,
        "title": "Authenticator management",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire la capacità di:\n1. Inizializzare il contenuto dell'autenticatore.\n2. Modificare tutti gli autenticatori predefiniti al momento dell'installazione.\n3. Modificare/aggiornare tutti gli autenticatori\n4. Proteggere tutti gli autenticatori da divulgazioni o modifiche non autorizzate quando archiviati e trasmessi.",
        "guidance": "In aggiunta all'identificazione di cui al punto SR 1.4, un autenticatore è necessaria per verificare l'identità. I sistemi di autenticazione includono: tokens, chiavi simmetriche, chiavi priavate, biometriche, password, chiavi fisiche e carte. \nGli utenti devono prevedere misure ragionevoli per preservare i loro autenticatori.",
        "notes": "Attenzione qualora vengano utilizzati software ad-hoc di autenticazione (gestione password) ricadono sotto certificazione obbligatoria CRA."
    },
    {
        "id": "SR 1.5 RE(1)",
        "fr": 1,
        "title": "Hardware security for sw process identity credentials",
        "sl": 3,
        "requirement": "Per dispositivi e processi software il sistema di controllo deve fornire la capacità di autenticazione tramite meccanismi hardware.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 1.6",
        "fr": 1,
        "title": "Wireless access management",
        "sl": 1,
        "requirement": "Il sistema di controllo deve essere in grado di identificare e autenticare tutti gli utenti (umani, processi software o dispositivi) che sono collegati via wireless.",
        "guidance": "Da un punto di vista della sicurezza, in caso di connessioni wirelss, le misure fisiche di protezione perdono di efficacia (un'analisi dei rischi potrebbe quindi richiedere un SL-T maggiore rispetto ad un collegamento cablato).",
        "notes": ""
    },
    {
        "id": "SR 1.6 RE(1)",
        "fr": 1,
        "title": "Unique identification and authentication",
        "sl": 2,
        "requirement": "Il sistema di controllo deve essere in grado di identificare e autenticare UNIVOCAMENTE tutti gli utenti (umani, processi software o dispositivi) che sono collegati via wireless.",
        "guidance": "",
        "notes": "Occorre whitelist per identificare in modo univoco"
    },
    {
        "id": "SR 1.7",
        "fr": 1,
        "title": "Strength of password-based authentication",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire la possibilità di configurare la robustezza delle password in termini di lunghezza minima e varietà di caratteri.",
        "guidance": "AL fine di aumentare la difficoltà di un attacco è utile\n1. Aumentare il numero di caratteri ammessi,",
        "notes": "Strong password. Good practice: evitare password con n° caratteri < 8"
    },
    {
        "id": "SR 1.7 RE(1)",
        "fr": 1,
        "title": "Password generation and lifetime restrictions for human users",
        "sl": 3,
        "requirement": "Il sistema di controllo deve prevenire il riutilizzo delle password da parte degli utenti umani. In aggiunta, il sistema può prevedere l'utilizzo di vincoli temporali minimi e massi per le password.",
        "guidance": "2. Inserire scadenze temporali delle pwd,\n3. Prevedere una durata minima delle pwd (per evitare che l'utente ritorni alla sua vecchia pwd).",
        "notes": ""
    },
    {
        "id": "SR 1.7 RE(2)",
        "fr": 1,
        "title": "Password lifetime restrictions for all users (human, software, device)",
        "sl": 4,
        "requirement": "Il sistema di controllo deve prevedere l'utilizzo di vincoli temporali minimi e massimi per le password per tutti gli utenti.",
        "guidance": "4. Non consentire il riutilizzo delle password.",
        "notes": ""
    },
    {
        "id": "SR 1.8",
        "fr": 1,
        "title": "Public key infrastructure certificates",
        "sl": 2,
        "requirement": "Laddove fosse utilizzato un sistema PKI, il sistema di controllo deve fornire la capacità di operare nell'infrastruttura in accordo alle \"best practice\" o ottenere un certificato di PKI esistente.",
        "guidance": "La registrazione per ricevere un certificato a chiave pubblica deve includere l'autorizzazione da parte di un supervisore o di un funzionario responsabile e deve essere eseguita utilizzando un processo sicuro che verifichi l'identità del titolare del certificato e garantisca che il certificato venga rilasciato alla parte prevista.\nOgni latenza introdotta dall'utilizzo di certificati a chiave pubblica non deve degradare le performance del sistema di controllo.",
        "notes": "Valido per le connessioni"
    },
    {
        "id": "SR 1.9",
        "fr": 1,
        "title": "Strength of public key-based authentication",
        "sl": 2,
        "requirement": "Per sistemi di controllo che utilizzano chiavi pubbliche, il sistema deve fornire la capacità di:\n1. Validare i certificati verificandone la validità della firma,\n2. Validare i certificati costruendo un percorso di certificazione verso una CA o nel caso di certificati autofirmati distribuendo certificati a tutti gli host che comunicano con il soggetto da cui viene emesso il certificato.\n3. Validare certificati verificandone lo status di revoca,\n4. Stabilire il controllo dell'utente (umano, dispositivo o processo software) della chiave privata corrispondente.\n5. Associare l'identità autenticata ad un utente  (umano, dispositivo o processo software)",
        "guidance": "È essenziale risalire all'entità attendibile del certificato di chiave pubblica.\nUn errore di implementazione comune nella convalida del certificato consiste nel verificare solo la validità della firma di un certificato, ma non verificare l'attendibilità del firmatario. \nIn un'impostazione PKI, un firmatario è attendibile se è una CA attendibile o dispone di un certificato emesso da una CA attendibile. Se non è possibile stabilire una tale catena di CA attendibili, il certificato presentato non dovrebbe essere considerato attendibile. \nSe vengono utilizzati certificati autofirmati anziché PKI, non esiste mai una terza parte o una CA attendibile. \nCiò dovrebbe essere compensato distribuendo i certificati a chiave pubblica autofirmati a tutti i peer che necessitano di convalidarli tramite un meccanismo altrimenti sicuro.",
        "notes": ""
    },
    {
        "id": "SR 1.9 RE(1)",
        "fr": 1,
        "title": "Hardware security for public key-based authentication",
        "sl": 3,
        "requirement": "Il sistema di controllo deve fornire la capacità di proteggere le chiavi private attraverso meccanismi hardware in accordo alle comuni raccomandazioni e pratiche di sicurezza industriale.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 1.10",
        "fr": 1,
        "title": "Authenticator feedback",
        "sl": 1,
        "requirement": "Il sistema di controllo non deve mostrare alcun feedback durante il processo di autenticazione.",
        "guidance": "Obscuring feedback protects the information from possible exploitation by unauthorized individuals, for example, displaying asterisks or other random characters when a human user types in a password obscures feedback of authentication information. Other examples include the entry of wired equivalent privacy (WEP) keys, secure socket shell (SSH) token entry and RSA one-time passwords. The authenticating entity should not provide any hint as to the reason for the authentication failure, such as \"unknown user name\".",
        "notes": ""
    },
    {
        "id": "SR 1.11",
        "fr": 1,
        "title": "Unsuccessful login attempts",
        "sl": 1,
        "requirement": "Il sistema deve poter permettere di configurare un limite massimo di tentativi di accesso non riusciti consecutivi per qualsiasi utente (umano, dispositivo o processo software) in un periodo di tempo configurabile. Il sistema deve essere in grado di negare o bloccare l'accesso all'utente per un periodo di tempo configurabile o fino a sblocco da parte di un amministratore.\nIl reset a zero dei tentativi permetterà agli utenti di eseguire nuovamente l'autenticazione.",
        "guidance": "Data la minaccia di attacchi di tipo DoS, il numero di accessi consecutivi non riusciti deve essere limitato. Può essere resettato automaticamente a zero dopo un periodo di tempo configurabile. Il blocco degli utenti non deve interferire con il funzionamento sopratutto per quanto riguarda le funzioni di emergenza.",
        "notes": ""
    },
    {
        "id": "SR 1.12",
        "fr": 1,
        "title": "System use notification",
        "sl": 1,
        "requirement": "Il sistema deve fornire la possibilità di mostrare un messaggio di nofica all'utente prima del processo di autenticazione. Il messaggio di notifica deve poter essere impostato e modificato solo da personale autorizzato.",
        "guidance": "Esempi di messaggi di notifica sono:\n1. L'utente sta eseguendo l'accesso ad uno specifico sistema di controllo,\n2. L'utilizzo del sistema è monitorato, registrato e soggetto a verifiche.\n3. L'uso non autorizzato del sistema è vietato e soggetto a procedure civili e/o penali.\n4. L' utilizzo del sistema indica il consenso al monitoraggio e registrazione.",
        "notes": "Occorre implementarlo, consigliato utilizzare le frasi 2 e 4"
    },
    {
        "id": "SR 1.13",
        "fr": 1,
        "title": "Access via untrusted networks",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire la capacità di monitorare e controllare tutti i metodi di accesso al  provvenienti da rete non attendibili.",
        "guidance": "Esempi di accesso ai sistemi di controllo tramite reti non attendibili tipicamente includono accessi da remoto (dial-up, broadband and wireless).\nIl sistema di controllo deve limitare le connessioni dial-up e proteggere contro connessioni non autorizzate .\nConnessioni provvenienti da reti non attendibili e da altre zone geografiche dovrebbero essere instaurate solo quando necessario.\nPolicy e procedure interne di sicurezza potrebbero prevedere autenticazioni multifattore.",
        "notes": "Occorre avere selettore per abilitare la connessione remota.\nQuesto è un requisito della ISO DIS 12100 della EN50742 per rispondere al regolamento macchine"
    },
    {
        "id": "SR 1.13 RE(1)",
        "fr": 1,
        "title": "Explicit access request approval",
        "sl": 2,
        "requirement": "Il sistema di controllo deve fornire la possibilità di negare richieste di accesso provenienti da reti non attendibili previo consenso da parte di utenti autorizzati.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.1",
        "fr": 2,
        "title": "Authorization enforcement",
        "sl": 1,
        "requirement": "Su tutte le interfacce, il sistema di controllo deve essere in grado di verificare le autorizzazioni assegnate a tutti gli utenti umani.",
        "guidance": "L'utilizzo di policies di controllo (basate sull'identità, sui ruoli o su regole) e relativi permessi di lettura/scrittura sono utilizzate per monitorare l'interazione tra utenti e risorse.\nDopo che il sistema ha verificato l'identità di un utente deve verificare che le operzioni da lui richieste siano in accordo con quanto stabilito dalla policy.",
        "notes": ""
    },
    {
        "id": "SR 2.1 RE(1)",
        "fr": 2,
        "title": "Authorization enforcement for all users (humans, software processes and devices)",
        "sl": 2,
        "requirement": "Su tutte le interfacce, il sistema di controllo deve essere in grado di verificare le autorizzazioni assegnate a tutti gli utenti (umani, dispositivi o processi software).",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.1 RE(2)",
        "fr": 2,
        "title": "Permission mapping to roles",
        "sl": 2,
        "requirement": "Il sistema deve poter permettere a un utente o gruppo autorizzato di poter definire e modificare i privilegi di tutti gli utenti umani.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.1 RE(3)",
        "fr": 2,
        "title": "Supervisor override",
        "sl": 3,
        "requirement": "Il sistema deve permettere al supervisore di poter revocare i privilegi di un utente umano per un tempo configurabile o per una sequenza di eventi prestabilita.",
        "guidance": "Potrebbe essere necessario implementare un override di alcuni processi automatici in caso di emergenza o di eventi particolari. Il sistema deve essere in grado di permettere al supervisore di concedere momentaneamente all'utente umano privilegi più alti senza che sia necessario stabilire una nuova sessione.",
        "notes": ""
    },
    {
        "id": "SR 2.1 RE(4)",
        "fr": 2,
        "title": "Dual approval",
        "sl": 4,
        "requirement": "Il sistema deve supportare la doppia approvazione qual'ora un'azione possa provocare serie ripercussioni sul processo industriale.",
        "guidance": "E' buona pratica limitare la doppia approvazione a quelle azioni che effettivamente  necessitano di un alto livello di riservatezza e che devono essere eseguite in maniera affidabile e corretta.\nEs: modifica di setpoint in processi industriali critici.\nE' buona regola non utilizzare il sistema di doppia approvazione in quei meccanismi industriali in cui è richiesta prontezza di intervento.",
        "notes": ""
    },
    {
        "id": "SR 2.2",
        "fr": 2,
        "title": "Wireless use control",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di autorizzare, monitorare ed applicare restrizioni alle connessioni wireless in accordo con le comuni policy di sicurezza industriale.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.2 RE(1)",
        "fr": 2,
        "title": "Identify and report unauthorized wireless device",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di identificare e notificare dispositivi wireless non autorizzati che trasmettono all'interno dell'ambiente del sistema.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.3",
        "fr": 2,
        "title": "Use control for portable and mobile devices",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire la capacità di applicare automaticamente restrizioni configurabili che includono:\n1. impossibilità di utilizzo di dispositivi mobili e portatili,\n2. richiesta di specifiche autorizzazioni,\n3. restrizioni al trasferimento di dati e codici da e per dispositivi portatili e mobili.",
        "guidance": "Dispositivi portatili e mobili possono introdurre  all'interno della rete traffico indesiderato e malware oppure esporre informazioni sensibili.",
        "notes": "Occorre implementare la possibilità di abilitare/disabilitare l'utilizzo di dispositivi mobili (anche manualmente da un operatore).\n\nDevo poter abilitare/disabilitare la porta USB (trasferimento dei dati) - oppure proteggo la porta usb (es.: dentro a un cabinet da aprire)."
    },
    {
        "id": "SR 2.3 RE(1)",
        "fr": 2,
        "title": "Enforcement of security status of portable and mobile device",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di verificare se il dispositivo che tenta di connettersi dispone dei permessi previsti per quella zona.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.4",
        "fr": 2,
        "title": "Mobile code",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di applicare restrizioni sull'utilizzo di codice mobile quali: \n1. prevenire l'esecuzione di codici mobili,\n2. richiedere appropriata autenticazione e autorizzazione per l'origine del codice.\n3. limitare il trasferimento di codice mobile da e per il sistema di controllo.\n4. monitorare l'utilizzo di codice mobile.",
        "guidance": "Il codice mobile include Javascript, ActiveX, PDF, PS, Shockwave Movies, Flash, VBScripts. \nE' incluso il codice mobile che risiede sul server e codice mobile che viene scaricato ed eseguito sulle singole workstation.\nProcedure di controllo dovrebbero prevenire lo sviluppo o l'introduzione di codice mobile indesiderato all'interno del sistema di controllo.\nEs. disattivare lo scambio di codice mobile direttamente dal sistema di controllo.",
        "notes": ""
    },
    {
        "id": "SR 2.4 RE(1)",
        "fr": 2,
        "title": "Mobile code integrity check",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di verificare l'integrità del codice mobile prima della sua esecuzione.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.5",
        "fr": 2,
        "title": "Session lock",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di prevenire accessi indesiderati eseguendo un blocco della sesisone dopo un intervallo di tempo di inattività configurabile oppure da comando manuale.\nLa sessione dovrà rimanere bloccata fino a quando un utente umano ristabilisca la sessione utilizzano l'appropriata procedura di identificazione ed autenticazione.",
        "guidance": "L'entità resposnsabile del sistema di controllo dovrebbe prevedere un blocco della sessione per prevenire accessi non autorizzati.\nIl sistema di controllo dovrebbe automaticamente attivare il blocco di sessione dopo un tempo di inattività configurabile.\nIn situazioni in cui è richiesto responso immediato da parte dell'operatore il blocco della sessione non è consigliato.",
        "notes": "Questo si riferisce all'accesso di una persona in locale."
    },
    {
        "id": "SR 2.6",
        "fr": 2,
        "title": "Remote session termination",
        "sl": 2,
        "requirement": "Il sistema deve essere in grado di terminare automaticamente una sessione remota dopo un tempo di inattività configurabile oppure manualmente dall'utente che ha avviato la sessione.",
        "guidance": "Una sessione remota è avviata ogni volta che si accede al sistema dall'esterno del perimetro di rete ritenuto attendibile.\nIl requisito potrebbe essere applicato solo alle sessioni utilizzate per monitoraggio e manutenzione in accordo con la valutazione dei rischi.\nAlcuni componenti o sistemi di controllo potrebbero non consentire la chiusura della sessione.\nIl blocco della sessione NON è un sostituto della procedura di logout.",
        "notes": "Occorre verificare sul Secomea se c'è un time-out di connessione"
    },
    {
        "id": "SR 2.7",
        "fr": 2,
        "title": "Concurrent session control (limit per user and interfaces concurre used)",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di limitare il numero di sessioni simultane secondo un limite configurabile.\nLa limitazione deve essere valida su ogni interfaccia e per qualsiasi utente (umano, dispositivo o processo software).",
        "guidance": "Nel caso il limite non fosse impostato si potrebbe incorrere in una carenza di risorse. Esiste un compromesso tra il blocco potenziale di un utente specifico e il blocco totale degli utenti dovuto alla cerenza di risorse. E' possibile che vengano richieste ai fornitori o agli integratori informazioni su come assegnare il valore del numero di sessioni.",
        "notes": ""
    },
    {
        "id": "SR 2.8",
        "fr": 2,
        "title": "Auditable events",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di tener traccia relativi alla sicurezza delle seguenti categorie:\n1. Controllo accessi, 2. Errori, 3. Eventi funzionali di sistema, 4. Eventi del sistema di controllo 5. Eventi di backup e ripristino 6. Cambio di configurazioni 7. Potenziale attività di ricognizione e verifica dei log.\nLe registrazioni deve includere il timestamp, l'origine (device, processo software o utente umano), categoria, tipo, ID e risultato dell'evento.",
        "guidance": "Scopo di questo requisito è registrare il verificarsi di eventi riguardanti la sicurezza del sistema. \nLe policy e procedure di sicurezza dovrebbero definire quali eventi registrare al fine di aiutare nelle indagini per la ricostruzione di incidenti relativi alla sicurezza.",
        "notes": "I log che devo garantire per almeno 5 anni (per regolamento macchine):\n1) controllo accesso sul HMI, PLC eventuali switch managed, Secomea e routing esterno.\n2) cambio di configurazioni software macchina e PLC safety\nFacoltativi/Raccomandati:\n1) eventi funzionali di sistema\n2) cambio di ricette, parametri, etc. (mondo processo)\n3) eventi di backup\n4) factory reset\nPer questi devo garantire spazio a sufficienza per 5 anni\n\nQuesto anche per drive, inverter e periferiche.\n\nErrori, start, stop, etc. posso registrarli e riscriversi in modo ciclico."
    },
    {
        "id": "SR 2.8 RE(1)",
        "fr": 2,
        "title": "Centrally managed, system-wide audit trail",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di supportare la gestione centralizzata dei log provenienti da diversi componenti del sistema di controllo. \nIl sistema deve poi consentirne l'esportazione delle registrazioni in standard industriali al fine di essere analizzati con comuni tool di analisi.\nEs SIEM (Security Information Event Management)",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.9",
        "fr": 2,
        "title": "Audit storage capacity",
        "sl": 1,
        "requirement": "Il sistema deve allocare un sufficiente spazio di archiviazione in accordo con le comuni pratiche di gestione dei log e configurazioni di sistema. Il sistema deve implementare meccanismi di verifica per ridurre la probabilità che la capacità di archiviazione venga superata.",
        "guidance": "La capacità di archiviazione deve essere tale da garantire l'archiviazione dei log per il periodo di tempo  previsto dalle policy e requisiti aziendali.",
        "notes": "Occorre dare informazioni a pannello se si satura lo spazio minimo per i 5 anni. Esempio: Allarme da Inverter --> intercetto da PLC --> pubblico su HMI un allarme\n\nRequisiti di base per i 5 anni: Punto 7.3.4 prEN50742 e RES1.2.1"
    },
    {
        "id": "SR 2.9 RE(1)",
        "fr": 2,
        "title": "Warn when audit record storage capacity threshold reached",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di fornire un warning al raggiungimento di una configurabile percentuale di riempimento dello spazio di archiviazione.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.10",
        "fr": 2,
        "title": "Response to audit processing failures",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di avvisare il personale e prevenire la perdita di importanti servizi e funzioni in caso di fallimento del processo di registrazione dei log.\nIl sistema deve essere in grado di reagire efficacemente in caso di fallimento delle procedure di log in accordo con le comuni pratiche industriali",
        "guidance": "Errori dei processi di audit possono essere dovuti a:\n1. Errori software o hardware 2. Fallimento della cattura degli audit. 3. Raggiungimento della capacità massima di archiviazione.\nVa notato che la sovrascrittura dei record di audit più vecchi o l’interruzione della generazione del registro di audit sono possibili risposte al superamento della capacità di archiviazione degli audit, ma implicano la perdita di informazioni forensi potenzialmente essenziali.",
        "notes": ""
    },
    {
        "id": "SR 2.11",
        "fr": 2,
        "title": "Timestamps",
        "sl": 2,
        "requirement": "Il sistema deve fornire timestamp per la generazione dei record di audit.",
        "guidance": "Il timestamp per la registrazione degli audit deve essere generato tramite l'utilizzo del clock interno di sistema.",
        "notes": ""
    },
    {
        "id": "SR 2.11 RE(1)",
        "fr": 2,
        "title": "Internal Time synchronization",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di verificare il sincronismo del clock interno con una frequenza configurabile.",
        "guidance": "Utilizzo di server NTP (network time protocol)",
        "notes": ""
    },
    {
        "id": "SR 2.11 RE(2)",
        "fr": 2,
        "title": "Protection of time source integrity",
        "sl": 4,
        "requirement": "Deve essere garantita la protezione del clock da manipolazioni non autorizzate  ed eventuali modifiche devono essere registrate.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 2.12",
        "fr": 2,
        "title": "Non-repudiation",
        "sl": 3,
        "requirement": "Il sistema deve fornire la capacità di determinare se un dato utente umano ha intrapreso una determinata azione.",
        "guidance": "Esempi di azioni intraprese da un utente sono: cambio di configurazioni, invio e ricezione di messaggi.\nIl non ripudio protegge contro false affermazioni di un utente di non aver intrapreso determinate azioni, di un autore di non aver scritto un particolare documento o di un mittente di non aver trasmesso un determinato messaggio.\nServizi di non ripudio sono ottenuti per esempio tramite l'utilizzo di firme digitali.",
        "notes": ""
    },
    {
        "id": "SR 2.12 RE(1)",
        "fr": 2,
        "title": "Non-repudiation for all users",
        "sl": 4,
        "requirement": "Il sistema deve essere in grado di ricustruire se un particolare utente (umano, dispositivo o processo software) ha intrapreso una determinata azione.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 3.1",
        "fr": 3,
        "title": "Communication integrity",
        "sl": 1,
        "requirement": "Il sistema di controllo deve essere in grado di proteggere l'integrità delle informazioni trasmesse.",
        "guidance": "Nel contesto di un sistema di controllo la manipolazione potrebbe includere la modifica dei valori di misurazione comunicati da un sensore a un ricevitore o l'alterazione dei parametri di comando inviati da un'applicazione di controllo a un attuatore. \nLe apparecchiature industriali sono soggette a condizioni ambientali che possono portare a problemi di integrità e/o  falsi positivi. L'infrastruttura di rete dovrebbe essere progettata per ridurre al minimo questi effetti fisici/ambientali  (ad esempio, utilizzare un jack  sigillato 45 (RJ -45) o connettore M 12 invece di un RJ-45 di tipo commerciale, doppino intrecciato schermato in caso di EMI).",
        "notes": "Best practice: verso connessioni in campo non segregate fisicamente (non all'interno di un box) si consiglia di utilizzare connettori M12."
    },
    {
        "id": "SR 3.1 RE(1)",
        "fr": 3,
        "title": "Cryptographic integrity protection",
        "sl": 3,
        "requirement": "Il sistema di controllo deve fornire meccanismi di crittografia per riconoscere eventuali modifiche delle informazioni durante le comunicazioni.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 3.2",
        "fr": 3,
        "title": "Protection from malicious code",
        "sl": 1,
        "requirement": "Il sistema di controllo deve fornire meccanismi per prevenire, individuare e mitigare gli effetti di codici malevoli o software non autorizzato.\nIl sistema deve essere in grado di mantenere aggiornati i sistemi di protezione.",
        "guidance": "Il sistema dovrebbe utilizzare meccanismi di protezione atti a prevenire, identificare e mitigare gli effetti di codici malevoli quali virus, worms, Trojan horse and spyware provvenienti da posta elettronica, usb, file pdf e pc infetti.",
        "notes": ""
    },
    {
        "id": "SR 3.2 RE(1)",
        "fr": 3,
        "title": "Malicious code protection on entry and exit points",
        "sl": 2,
        "requirement": "Il sistema di controllo deve essere in grado di fornire protezione contro codice malevolo provveniente da tutti i punti di entrata e di uscita.",
        "guidance": "Tali meccanismi sono generalmente forniti su dispositivi mobili, firewall, gateway unidirezionali, web server, proxy servers.",
        "notes": ""
    },
    {
        "id": "SR 3.2 RE(2)",
        "fr": 3,
        "title": "Central management and reporting for malicious code protection",
        "sl": 3,
        "requirement": "Il sistema di controllo deve fornire la capacità di gestire in maniera centralizzata la protezione contro codice malevolo.",
        "guidance": "Tali meccanismi sono comunemente forniti dalla gestione centrelizzata dell'infrastruttura endpoint o dalle soluzione SIEM",
        "notes": ""
    },
    {
        "id": "SR 3.3",
        "fr": 3,
        "title": "Security functionality verification",
        "sl": 1,
        "requirement": "Il sistema di controllo deve essere in grado di verificare il funzionamento delle funzioni di sicurezza e di segnalarne eventuali anomalie che dovessero presentarsi durante la FAT, SAT e manutenzione programmata.",
        "guidance": "Il fornitore o il system integrator devono fornire una guida su come testare le funzioni di sicurezza.\nI proprietari degli asset devono essere informati sulle possibili conseguenze dell'esecuzione di questi test di verifica durante il normale funzionamento.\nI dettagli dell'esecuzione di tali verifiche devono essere specificati tenendo conto dei requisiti per il continuo funzionamento (esempio, schedulando le verifiche o tramite notifiche).",
        "notes": ""
    },
    {
        "id": "SR 3.3 RE(1)",
        "fr": 3,
        "title": "Automated mechanisms for security functionality verification",
        "sl": 3,
        "requirement": "Il sistema è in grado di fornire funzioni automatizzate per i test delle funzioni di sicurezza durante le fasi FAT, SAT e manutenzione programmata.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 3.3 RE(2)",
        "fr": 3,
        "title": "Security functionality verification during normal op",
        "sl": 4,
        "requirement": "Il sistema di controllo deve consentire la verifica del funzionamento previsto delle funzioni di sicurezza durante il normale funzionamento.",
        "guidance": "E' buona pratica implementare attentamente questo requisito in quanto può portare ad effetti dannosi. Spesso non viene considerato adatto per i sistemi di sicurezza.",
        "notes": ""
    },
    {
        "id": "SR 3.4",
        "fr": 3,
        "title": "Software and information integrity",
        "sl": 2,
        "requirement": "Il sistema deve essere in grado di rilevare, registrare, notificare e proteggere contro modifiche non aurtorizzate del software e delle informazioni.",
        "guidance": "Per modifiche non autorizzate si intendono quelle modifiche che l'entità tenta di eseguire senza averne i privilegi necessari.",
        "notes": ""
    },
    {
        "id": "SR 3.4 RE(1)",
        "fr": 3,
        "title": "Automated notification of integrity violations",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di notificare automaticamente ad una serie configurabile di destinatari eventuali discrepanze di integrità.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 3.5",
        "fr": 3,
        "title": "Input validation",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di validare la sintassi e il contenuto di ogni input che viene utilizzato nel processo industriale o che possa avere impatto diretto sul sistema.",
        "guidance": "Le regole per il controllo della validità degli input del sistema, come i set point, dovrebbero essere in vigore per verificare che tali informazioni non siano state manomesse e siano conformi alle specifiche.\nL'input trasmesso dovrebbe essere pre-valutato per evitare che il contenuto venga involontariamente interpretato come comando.\nLe pratiche generalmente accettate per la convalida dei dati di input includono valori fuori range per un tipo di campo definito, caratteri non validi nei campi di dati, dati mancanti o incompleti e overflow del buffer.",
        "notes": ""
    },
    {
        "id": "SR 3.6",
        "fr": 3,
        "title": "Deterministic output",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di bloccare gli output in uno stato predeterminato se, a seguito di un attacco, non fosse ingrado di mantenere il normale funzionamento.",
        "guidance": "Idealmente, il sistema dovrebbe funzionare normalmente anche durante un attacco ma, se così non fosse, le uscite del sistema devono ricadere in uno stato predeterminato. Lo stato appropriato delle uscite dipende dall'applicazione e potrebbe essere una delle seguenti opzioni configurabili dall'utente:\n- Non alimentato;\n- Mantenuto: si mantiene l'ultimo valore corretto;\n- Fisso: le uscite si portano ad un valore prededermitato dal proprietario del sistema.",
        "notes": ""
    },
    {
        "id": "SR 3.7",
        "fr": 3,
        "title": "Error handling",
        "sl": 2,
        "requirement": "Il sistema di controllo individua e gestisce le condizioni di errore in modo tale da consentire una correzione efficace. Ciò avviene in modo da non fornire informazioni che potrebbero essere sfruttate dagli avversari per attaccare il IACS, a meno che la divulgazione di tali informazioni non sia necessaria per la risoluzione tempestiva dei problemi.",
        "guidance": "La struttura e il contenuto dei messaggi di errore devono essere attentamente valutati dal fornitore o e/o dall'integratore.\nPoiché potrebbe non essere chiaro se una particolare condizione di errore sia dovuta ad un evento di sicurezza, tutti i messaggi di errore dovrebbero essere facilmente accessibili durante la risposta all'incidente. La divulgazione di tali informazioni dovrebbe essere giustificata dalla necessità di risolvere tempestivamente le condizioni di errore.",
        "notes": ""
    },
    {
        "id": "SR 3.8",
        "fr": 3,
        "title": "Session integrity",
        "sl": 2,
        "requirement": "Il sistema deve essere in grado di assicurare l'integrità di sessione respingendo le richieste da ID non validi.",
        "guidance": "Ad esempio, il controllo previene gli attacchi man-in-the-middle, incluso il dirottamento della sessione, l'inserimento di informazioni false in una sessione o gli attacchi di replay. L'uso di meccanismi di integrità della sessione può avere un impatto significativo e pertanto il loro uso dovrebbe essere consideratoin relazione ai requisiti di real-time.",
        "notes": ""
    },
    {
        "id": "SR 3.8 RE(1)",
        "fr": 3,
        "title": "Invalidation of session IDs after session termination",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di invalidare gli ID delle sessioni al momento del logout dell'utente o di un'altra cessazione della sessione (comprese le sessioni del browser)",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 3.8 RE(2)",
        "fr": 3,
        "title": "Unique session ID generation",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di generare un ID univoco per ogni sessione e di trattare tutti gli ID inattesi come non validi.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 3.8 RE(3)",
        "fr": 3,
        "title": "Randomness of session IDs",
        "sl": 4,
        "requirement": "Il sistema di controllo deve essere in grado di generare ID di sessione random.",
        "guidance": "Il dirottamento della sessione, attacchi man-in-the-middle o injection di false info, spesso sfruttano ID di sessione facili da indovinare o l'uso di ID di sessione che non sono stati correttamente invalidati dopo la cessazione della sessione. Pertanto, la validità di un autenticatore di sessione deve essere strettamente connessa alla durata di una sessione. La generazione randomica di ID di sessione univoci aiuta a proteggere dagli attacchi di forza bruta per determinare l'ID della sessione futura.",
        "notes": ""
    },
    {
        "id": "SR 3.9",
        "fr": 3,
        "title": "Protection of audit information",
        "sl": 2,
        "requirement": "Il sistema deve proteggere le informazioni di audit e dei relativi tool da accessi, modifiche e cancellazioni non autorizzate.",
        "guidance": "Le informazioni di audit includono (ad esempio, record, impostazioni e report di audit) necessari per eseguire correttamente l'audit dell'attività. \nTali informazioni sono importanti per la correzione degli errori, il recupero delle violazioni di sicurezza, e le indagini. I meccanismi per ulteriore protezione contro la modifica e la cancellazione includono l'archiviazione delle informazioni su supporti di scrittura una write-once.",
        "notes": ""
    },
    {
        "id": "SR 3.9 RE(1)",
        "fr": 3,
        "title": "Audit records on write-once media",
        "sl": 4,
        "requirement": "Il sistema deve essere in grado di produrre registrazioni di audit su supporti di tipo write-once.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 4.1",
        "fr": 4,
        "title": "Information confidentiality",
        "sl": 1,
        "requirement": "Il sistema di controllo deve consentire di proteggere la riservatezza delle informazioni per le quali è supportata un'autorizzazione di lettura esplicita, sia a riposo che in transito.",
        "guidance": "La protezione delle informazioni, a riposo o in transito, può essere ottenuta attraverso mezzi fisici come compartimentalizzazione o crittografia.\n È fondamentale che la tecnica scelta consideri le potenziali conseguenze sulle prestazioni del sistema di controllo e le possibilità di recovery dopo guasti o attacchi.",
        "notes": ""
    },
    {
        "id": "SR 4.1 RE(1)",
        "fr": 4,
        "title": "Protection of confidentiality at rest or in transit via untrusted networks",
        "sl": 2,
        "requirement": "Il sistema di deve essere in grado di proteggere la riservatezza delle informazioni a riposo e delle sessioni di accesso remoto che attraversano una rete non attendibile (la crittografia è un comune mezzo per garantire la riservatezza delle informazioni).",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 4.1 RE(2)",
        "fr": 4,
        "title": "Protection of confidentiality across zone boundaries",
        "sl": 4,
        "requirement": "Il sistema di controllo deve essere in grado di proteggere la riservatezza delle informazioni che attraversano qualsiasi confine di zona.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 4.2",
        "fr": 4,
        "title": "Information persistence",
        "sl": 2,
        "requirement": "Il sistema, al termine del servizio, deve essere in grado di eliminare tutte le informazioni per le quali è richiesto un esplicito permesso di lettura",
        "guidance": "Le info prodotte dalle azioni di un utente (o le azioni di un processo software che agiscono per conto di un utente) non dovrebbero essere divulgate a un altro utente in modo incontrollato. Il controllo delle informazioni del sistema o la persistenza dei dati impedisce che le informazioni archiviate su una risorsa condivisa vengano divulgate involontariamente dopo il rilascio di tale risorsa.",
        "notes": ""
    },
    {
        "id": "SR 4.2 RE(1)",
        "fr": 4,
        "title": "Purgin of of shared memory resources",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di impedire il trasferimento non autorizzato e non intenzionale di informazioni tramite risorse di memoria condivise volatili.",
        "guidance": "Le risorse di memoria volatili sono quelle che in genere non conservano le informazioni dopo essere state rilasciate alla gestione della memoria. Tuttavia, ci sono attacchi contro la RAM che hanno la capacità di estrarre chiavi o altri dati riservati prima che siano effettivamente sovrascritti.\nE' buona pratica  eliminare tutti i dati univoci e le connessioni a dati univoci dalla memoria RAM quando viene rilasciata per l'uso da parte di un nuovo utente  in modo che questi dati non siano visibili o accessibili al nuovo utente.",
        "notes": ""
    },
    {
        "id": "SR 4.3",
        "fr": 4,
        "title": "Use of cryptography",
        "sl": 1,
        "requirement": "Se è richiesta la crittografia, il sistema utilizza algoritmi crittografici, dimensioni delle chiavi e meccanismi per la definizione e la gestione delle stesse in accordo alle pratiche e raccomandazioni comunemente accettate nel settore della sicurezza.",
        "guidance": "La scelta della protezione crittografica dovrebbe corrispondere al valore delle informazioni protette, alle conseguenze della violazione della riservatezza delle informazioni, al periodo durante il quale le informazioni sono riservate e ai vincoli operativi del sistema di controllo. Questo può coinvolgere sia le informazioni a riposo, in transito (backup), o entrambi. (esempio di crittografia sono hash, AES, SHA).",
        "notes": ""
    },
    {
        "id": "SR 5.1",
        "fr": 5,
        "title": "Network segmentation",
        "sl": 1,
        "requirement": "Il sistema di controllo deve consentire di segmentare logicamente le reti di sistemi di controllo da reti di sistemi NON di controllo e di segmentare logicamente le reti di sistemi di controllo critici da altre reti di sistemi di controllo.",
        "guidance": "Questo migliora la risposta complessiva del sistema, l'affidabilità e fornisce una misura di cyber security.",
        "notes": ""
    },
    {
        "id": "SR 5.1 RE(1)",
        "fr": 5,
        "title": "Physical network segmentation",
        "sl": 2,
        "requirement": "Il sistema di controllo è in grado di segmentare fisicamente le reti di sistemi di controllo da reti di sistemi non di controllo e di segmentare fisicamente le reti di sistemi di controllo critici da reti di sistemi di controllo non critici.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 5.1 RE(2)",
        "fr": 5,
        "title": "Independence from non-control system networks",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di fornire servizi di rete alle reti di sistema di controllo, critiche o meno, senza connessione a reti di sistema non di controllo",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 5.1 RE(3)",
        "fr": 5,
        "title": "Logical and physical isolation of critical networks",
        "sl": 4,
        "requirement": "Il sistema di controllo deve consentire di isolare logicamente e fisicamente le reti di sistemi di controllo critici da reti di sistemi di controllo non critici",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 5.2",
        "fr": 5,
        "title": "Zone boundary protection",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di monitorare e controllare le comunicazioni tra le varie zone in cui è stato suddiviso il sistema.",
        "guidance": "Eventuali connessioni a reti esterne o altri sistemi di controllo dovrebbero avvenire attraverso interfacce gestite costituite da dispositivi di protezione appropriati (ad esempio, proxy, gateway, router, firewall, gateway unidirezionali, vpn crittografata) disposti efficacemente nell'architettura (ad esempio, firewall che proteggono gateway applicativi che risiedono in una DMZ).",
        "notes": ""
    },
    {
        "id": "SR 5.2 RE(1)",
        "fr": 5,
        "title": "Deny all, permit by exception",
        "sl": 2,
        "requirement": "Il sistema di default deve rifiutare tutto il traffico dati e gestire il traffico permesso come eccezioni (zero trust)",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 5.2 RE(2)",
        "fr": 5,
        "title": "Island mode",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di impedire qualsiasi comunicazione tra le varie zone.",
        "guidance": "In caso di violazione della sicurezza il sistema deve essere in grado di isolare le varie zone in cui è suddivisa la rete.",
        "notes": ""
    },
    {
        "id": "SR 5.2 RE(3)",
        "fr": 5,
        "title": "Fail close",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di impedire qualsiasi comunicazione attraverso il confine del sistema in caso di guasto operativo dei meccanismi di protezione dei confini. La funzionalità di chiusura deve essere progettata in modo da non interferire con il funzionamento di un SIS o di altre funzioni legate alla sicurezza.",
        "guidance": "Esempio di utilizzo di questa capacità può essere quando un guasto hardware o un' interruzione di corrente provoca un malfunzionamento dei dispositivi di protezione dei confini di zona.",
        "notes": ""
    },
    {
        "id": "SR 5.3",
        "fr": 5,
        "title": "General purpose, person-to-person communication",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di impedire le comunicazioni tra utenti per scopi generali provvenienti da utenti o sistemi esterni al sistema di controllo.",
        "guidance": "La comunicazioni tra utenti umani a scopo generale possono essere:\n- sistemi di posta elettronica, forme di social media (Twitter, Facebook, gallerie di immagini, ecc.)\n- qualsiasi sistema di messaggistica che consenta la trasmissione tipo di file eseguibili.\nQuesto genere di comunicazione solitamente non è funzionale al sistema di controllo ed espone il sistema ad inutili rischi.",
        "notes": ""
    },
    {
        "id": "SR 5.3 RE(1)",
        "fr": 5,
        "title": "Prohibit all general purpose p-t-p communication",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di bloccare le comunicazioni tra utenti umani sia in ricezione che in trasmissione",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 5.4",
        "fr": 5,
        "title": "Application partitioning",
        "sl": 1,
        "requirement": "Il sistema deve fornire la possibilità di partizionare i dati, i servizi delle applicazioni per facilitare la modellizzazione in zone",
        "guidance": "Il partizionamento può essere effettuato tramite mezzi fisici o logici tramite l'uso di diversi computer, diverse unità di elaborazione centrali, diverse istanze del sistema operativo, diversi indirizzi di rete e combinazioni di questi metodi.\nEsempi di applicazioni e servizi che potrebbero essere presi in considerazione per le partizioni includono: sistemi di emergenza e/o sicurezza, applicazioni di controllo a circuito chiuso, workingstations dell'operatore e engineering workingstations.",
        "notes": ""
    },
    {
        "id": "SR 6.1",
        "fr": 6,
        "title": "Audit log accessibility",
        "sl": 1,
        "requirement": "Il sistema deve consentire agli utenti e tools autorizzati l'accesso in sola lettura ai log.",
        "guidance": "L'accesso ai record non ne deve consentire la modifica.",
        "notes": "Occorre verificare dove risiedono i Log: in particolare Secomea, log PLC, log HMI, log relè sicurezza Reer, I/O remoti (se con WebServer), Inverter, azionamenti e eventuali altri dispositivi programmabili (es.: laser scanner Sick)."
    },
    {
        "id": "SR 6.1 RE(1)",
        "fr": 6,
        "title": "Programmatic access to audit logs",
        "sl": 3,
        "requirement": "Il sistema deve fornire accesso ai log tramite un'interfaccia applicativa (API).",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 6.2",
        "fr": 6,
        "title": "Continuous monitoring",
        "sl": 2,
        "requirement": "Il sistema deve essere in grado di monitorare in maniera continua i sistemi di sicurezza tramite le comuni pratiche e raccomandazioni di sicurezza industriale per rilevare, caratterizzare e notificare  violazioni tempestivamente.",
        "guidance": "Il monitoraggio può essere raggiunto tramite l'utilizzo di IDS e IPS.",
        "notes": "Non ho dispositivi che fanno continuos monitoring"
    },
    {
        "id": "SR 7.1",
        "fr": 7,
        "title": "Denial of service protection",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di funzionare, in maniera limitata, durante un attacco di tipo DoS",
        "guidance": "Un attacco DoS sul sistema non dovrebbe avere un impatto negativo sui sistemi di sicurezza. Ad esempio, i dispositivi di protezione dei confini di rete possono filtrare alcuni tipi di pacchetti e proteggere i dispositivi sul network interno.",
        "notes": "La parte safety durante un attacco di tipo DOS va in stop, mentre il sistema funziona in maniera degradata.\nPuò essere verificato con un penetration test."
    },
    {
        "id": "SR 7.1 RE(1)",
        "fr": 7,
        "title": "Manage communication load",
        "sl": 2,
        "requirement": "Il sistema deve essere in grado di gestire il carico di comunicazioni (es limitando il rate di comunicazione) per mitigare l'aumento esponenziale di traffico dovuto al DoS.",
        "guidance": "",
        "notes": "Non si hanno dispositivi di controllo come IDS o switch managed che possono controllare il traffico sui canali di comunicazione"
    },
    {
        "id": "SR 7.1 RE(2)",
        "fr": 7,
        "title": "Limit DoS effects to other systems or networks",
        "sl": 3,
        "requirement": "Il sistema deve essere in grado di limitare la possibilità di tutti gli utenti (umani, processi sw e dispositivi) di causare eventi DoS che vadano ad interessare altri sistemi o reti.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 7.2",
        "fr": 7,
        "title": "Resource management",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di limitare l'utilizzo delle risorse da parte delle funzioni di sicurezza per impedirne l'esaurimento.",
        "guidance": "La gestione delle risorse (ad esempio, la segmentazione della rete o gli schemi di priorità) impedisce ad un processo sw con priorità inferiore di ritardare o interferire con il sistema di controllo che andrà a servire processi sw con priorità più alta.\nI la limitazione della velocità di traffico dovrebbero essere considerata una tecnica di attenuazione.",
        "notes": "Si riferisce alle funzioni di sicurezza: i sistemi safety integrano questi controlli."
    },
    {
        "id": "SR 7.3",
        "fr": 7,
        "title": "Control system backup",
        "sl": 1,
        "requirement": "Il sistema deve essere in grado di eseguire backup delle informazioni di sistema e degli utenti (comprese le informazioni sullo stato del sistema) senza influire sulle normali prestazioni.",
        "guidance": "Il backup automatico garantisce che tutti i file richiesti per la recovery vengano acquisiti, riducendo il lavoro dell'operatore. Le informazioni richieste per l'attività forense post-incidente (ad esempio i registri di audit) possono essere specificamente incluse nel backup.\nSe i backup risultanti contengono informazioni riservate, la crittografia dovrebbe essere considerata",
        "notes": ""
    },
    {
        "id": "SR 7.3 RE(1)",
        "fr": 7,
        "title": "Backup verification",
        "sl": 2,
        "requirement": "Il sistema deve consentire  di verificare l'affidabilità dei backup.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 7.3 RE(2)",
        "fr": 7,
        "title": "Backup automation",
        "sl": 3,
        "requirement": "Il sistema deve fornire la possibilità di eseguire backup automatici a frequenza impostabile.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 7.4",
        "fr": 7,
        "title": "Control system recovery and reconstitution",
        "sl": 1,
        "requirement": "Il sistema deve fornire la possibilità di riportare il sistema in uno stato noto e sicuro a seguito di un'interruzione o guasto.",
        "guidance": "La recovery di un sistema implica:\n- Tutti i parametri di sistema (predefiniti o configurabili) sono impostati su valori sicuri, \n- Le patch critiche per la sicurezza vengono reinstallate,\n- Vengono ripristinate le configurazioni relative alla sicurezza.\nIl sw di sicurezza e di sistema viene reinstallato e configurato con impostazioni sicure.\n- Vengono caricati i backup sicuri più recenti.",
        "notes": "Occorre controllare le versioni dei backup dei firmware nel momento del recovery."
    },
    {
        "id": "SR 7.5",
        "fr": 7,
        "title": "Emergency power",
        "sl": 1,
        "requirement": "Il sistema di controllo è in grado di passare ad un'altra fonte di alimentazione (d'emergenza) senza alterare o degradare lo stato attuale di sicurezza.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 7.6",
        "fr": 7,
        "title": "Network and security configuration settings",
        "sl": 1,
        "requirement": "Il sistema deve poter essere configurato in base alle configurazioni di sicurezza di rete raccomandate, come descritto nelle linee guida fornite dal fornitore. \nIl sistema di controllo deve fornire un'interfaccia per visualizzare le impostazioni di configurazione e di sicurezza attualmente utilizzate.",
        "guidance": "Per rilevare e correggere eventuali deviazioni dalle  configurazione approvate e/o consigliate, i sistemi di controllo devono supportare il monitoraggi delle modifiche alle impostazioni di configurazione in conformità con le politiche e le procedure di sicurezza.",
        "notes": "Si applica nel momento in cui viene utilizzato uno switch managed. Le impostazioni degli altri device sono programmate manualmente."
    },
    {
        "id": "SR 7.6 RE(1)",
        "fr": 7,
        "title": "Machine-readable reporting of current security settings",
        "sl": 3,
        "requirement": "Il sistema di controllo deve essere in grado di generare una relazione che elenca le impostazioni di sicurezza attualmente implementate in un formato leggibile da macchina.",
        "guidance": "",
        "notes": ""
    },
    {
        "id": "SR 7.7",
        "fr": 7,
        "title": "Least functionality",
        "sl": 1,
        "requirement": "Il sistema deve consentire di disattivare e/o limitare l'uso di funzioni, porte, protocolli e/o servizi non necessari.",
        "guidance": "Molte funzioni e servizi comunemente forniti possono essere disattivati. Per esempio, e-mail, protocollo Internet Voice over (VoIP), messaggistica istantanea (IM), protocollo di trasferimento di file (FTP), protocollo di trasferimento ipertestuale (HTTP) e condivisione di file.",
        "notes": "Occorre verificare di disabilitare tutto ciò che non è necessario"
    },
    {
        "id": "SR 7.8",
        "fr": 7,
        "title": "Control system component inventory",
        "sl": 2,
        "requirement": "Il sistema deve essere in grado di fornire l'elenco dei componenti installati e relative proprietà.",
        "guidance": "Un inventario dei componenti del sistema di controllo può includere,ID del componente, livello di revisione.",
        "notes": "Indipendentemente dal SL occorre avere un inventario dei sistemi di comando e controllo con l'elenco degli assett che include firmware, versioni dei software installati, etc."
    }
];

export interface MachineryRequirement { id: string; title: string; requirement: string; notes: string }

/** Machinery Regulation (EU) 2023/1230, Annex III 1.1.9 / 1.2.1: protection against corruption (company checklist). */
export const MACHINERY_REGULATION_CYBER: MachineryRequirement[] = [
    {
        "id": "MR-1",
        "title": "Selettore a chiave per teleassistenza",
        "requirement": "E' presente un selettore a chiave per abilitare/disabilitare la teleassistenza?",
        "notes": ""
    },
    {
        "id": "MR-2",
        "title": "Visibilità limitata degli operatori",
        "requirement": "Gli operatori di Teleassistenza devono avere visibilità limitata sui dispositivi, e non possono collegarsi a tutti i dispositivi.",
        "notes": ""
    },
    {
        "id": "MR-3",
        "title": "Checksum del codice critico",
        "requirement": "Deve essere previsto un controllo del checksum per gli aggiornamenti critici.",
        "notes": ""
    },
    {
        "id": "MR-4",
        "title": "Conferma in loco delle modifiche",
        "requirement": "Deve essere presente la conferma in locale per eventuali modifiche di funzioni critiche eseguite da remoto.",
        "notes": "Esempio di non applicabilità: il relè di sicurezza (Reer) non è modificabile da remoto."
    },
    {
        "id": "MR-5",
        "title": "Non è possibile fare azioni senza login",
        "requirement": "Senza effettuare login non si può effettuare nessuna operazione di start/stop etc. della macchina.",
        "notes": ""
    }
];

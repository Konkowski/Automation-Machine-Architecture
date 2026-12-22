// ============================================================
// AMA — IEC 62443 checklist as yes / no questions
//
// The catalogue keeps the text of the requirement; here is what the person
// is asked. Rules for every question:
//   - it asks one thing only, and "Yes" always means "met";
//   - it is about how this machine is configured, not about the standard;
//   - {plc}, {hmi}, {remote}... become the names of the machine's own devices.
// A requirement with several questions is met when every one of them is
// answered Yes (or Not applicable).
// ============================================================
import type { AssemblyProject, ChecklistAnswer, ChecklistStatus, HardwareItem } from '../types/machine';
import { CAP_PRESETS, guessPreset } from './security';

export const QUESTIONS_62443_3_3: Record<string, string[]> = {
    // ── FR1 Who is connecting? ──
    'SR 1.1': [
        'On {hmi}, must a person log in before changing any parameter?',
        'On {plc}, is a password required to go online and change the program?',
        'On {remote}, must a person log in before connecting to the machine?',
        'Are there separate logins for each function (operator, maintenance, service)?',
    ],
    'SR 1.1 RE(1)': ['Does every person have their own personal login, with no login shared by several people?'],
    'SR 1.1 RE(2)': ['On {remote}, is a second factor (code on the phone, token) required in addition to the password?'],
    'SR 1.1 RE(3)': ['Is a second factor (code, token, badge) required for every login, including logins made at the machine?'],
    'SR 1.2': ['Does every device and program that connects to {plc} have to identify itself (password, certificate or key) before data is exchanged?'],
    'SR 1.2 RE(1)': ['Does every device and every program have its own unique identity (its own certificate, key or account)?'],
    'SR 1.3': [
        'Can an administrator add, change, disable and delete user accounts?',
        'Have all unused default accounts (for example "admin", "guest") been removed or disabled?',
    ],
    'SR 1.3 RE(1)': ['Are all user accounts managed in one central place (for example Active Directory or Siemens UMAC)?'],
    'SR 1.4': ['Can a separate ID be assigned to each user, group and role?'],
    'SR 1.5': [
        'Can the first password of a new account be set by an administrator?',
        'Have all factory default passwords been changed on every device?',
        'Can every password, key and certificate be changed after installation?',
        'Are passwords and keys stored and sent encrypted, never in readable text?',
    ],
    'SR 1.5 RE(1)': ['Are the keys used by devices and programs stored in a hardware security chip (TPM, secure element)?'],
    'SR 1.6': ['Must every person, program and device log in before using the wireless network?'],
    'SR 1.6 RE(1)': ['Does every wireless user and device have its own unique identity (for example a list of allowed devices)?'],
    'SR 1.7': [
        'Can a minimum password length be set in the system?',
        'Can the system require different types of characters (letters, numbers, symbols) in a password?',
    ],
    'SR 1.7 RE(1)': [
        'Does the system refuse a password that the same person has already used?',
        'Do passwords of people expire after a set time?',
    ],
    'SR 1.7 RE(2)': ['Do passwords of devices and programs also expire after a set time?'],
    'SR 1.8': ['Are the digital certificates used by the machine issued and managed by a recognised certificate authority or a documented company procedure?'],
    'SR 1.9': [
        'Does the system refuse a certificate with an invalid signature?',
        'Does the system refuse a certificate that does not come from a trusted authority or was not installed on purpose?',
        'Does the system refuse a certificate that has been revoked?',
        'Does the system check that the other side really holds the private key of its certificate?',
        'Is every certificate linked to one specific user, device or program?',
    ],
    'SR 1.9 RE(1)': ['Are the private keys of the certificates stored in a hardware security chip (TPM, secure element, smart card)?'],
    'SR 1.10': [
        'Is the password hidden (dots or asterisks) while it is typed?',
        'When a login fails, does the message avoid saying whether the user name or the password was wrong?',
    ],
    'SR 1.11': [
        'Is an account blocked after a set number of wrong passwords?',
        'Does the block last a set time, or until an administrator removes it?',
        'Do the emergency functions keep working while an account is blocked?',
    ],
    'SR 1.12': [
        'Is a warning message shown before the login (for example "Use of this system is monitored and recorded")?',
        'Can only authorised people change that message?',
    ],
    'SR 1.13': [
        'Does every connection from outside pass only through {remote}?',
        'Is every connection from outside recorded (who and when)?',
        'Can remote access be switched off at the machine (for example with a key switch)?',
    ],
    'SR 1.13 RE(1)': ['Must an authorised person at the plant approve each remote connection before it starts?'],

    // ── FR2 What are they allowed to do? ──
    'SR 2.1': ['On {hmi} and on every other access point, can each person do only what their role allows?'],
    'SR 2.1 RE(1)': ['Are devices and programs also limited to the actions they are allowed to do?'],
    'SR 2.1 RE(2)': ['Can an authorised person define and change what each role is allowed to do?'],
    'SR 2.1 RE(3)': ['Can a supervisor temporarily change the permissions of a user, for a limited time?'],
    'SR 2.1 RE(4)': ['Do actions with serious consequences need the approval of two people?'],
    'SR 2.2': [
        'Can only authorised devices use the wireless network?',
        'Is the use of the wireless network monitored?',
    ],
    'SR 2.2 RE(1)': ['Is an unauthorised wireless device detected and reported automatically?'],
    'SR 2.3': [
        'Are the USB ports disabled, or locked inside a cabinet?',
        'Is an authorisation required to connect a USB stick, a laptop or a phone?',
        'Is copying of data and programs to and from portable devices restricted?',
    ],
    'SR 2.3 RE(1)': ['Does the system check a portable device (allowed and safe) before letting it connect?'],
    'SR 2.4': [
        'Is code that arrives from outside (scripts, macros, JavaScript, ActiveX) blocked unless it is authorised?',
        'Is the origin of that code checked before it is allowed?',
        'Is the transfer of that code to and from the machine restricted?',
        'Is the use of that code monitored?',
    ],
    'SR 2.4 RE(1)': ['Is the integrity of that code (checksum or signature) checked before it runs?'],
    'SR 2.5': [
        'On {hmi}, is the session locked automatically after a set time without use?',
        'On {hmi}, can the user lock the session manually?',
        'Is a new login required to unlock the session?',
    ],
    'SR 2.6': [
        'On {remote}, is the session closed automatically after a set time without use?',
        'On {remote}, can the user who opened the session close it manually?',
    ],
    'SR 2.7': ['Is there a limit on how many sessions can be open at the same time?'],
    'SR 2.8': [
        'Is every login recorded, both successful and failed, on {hmi}, {plc} and {remote}?',
        'Is every change of configuration or program recorded, including the safety program?',
        'Are errors and system events recorded?',
        'Are backups and restores recorded?',
        'Does each record show date and time, who or what caused it, the type of event and the result?',
    ],
    'SR 2.8 RE(1)': [
        'Are the records of all devices collected in one central place?',
        'Can those records be exported in a standard format (for example for a SIEM)?',
    ],
    'SR 2.9': [
        'Is there enough memory to keep the security records for the whole required time (5 years for the Machinery Regulation)?',
        'Is there a check that prevents the memory of the records from filling up?',
    ],
    'SR 2.9 RE(1)': ['Is a warning shown when the memory of the records reaches a set percentage?'],
    'SR 2.10': [
        'Is someone warned when the recording of events stops working?',
        'Does the machine keep its essential functions when the recording of events stops working?',
    ],
    'SR 2.11': ['Does every record carry the date and time?'],
    'SR 2.11 RE(1)': ['Are the clocks of all devices synchronised automatically (for example with an NTP server)?'],
    'SR 2.11 RE(2)': [
        'Is the clock protected against unauthorised changes?',
        'Is every change of the clock recorded?',
    ],
    'SR 2.12': ['Can it be proved which person carried out a given action?'],
    'SR 2.12 RE(1)': ['Can it also be proved which device or program carried out a given action?'],

    // ── FR3 Has anything been tampered with? ──
    'SR 3.1': ['Is data protected against alteration while it travels on the network (checks in the protocol, protected cables and connectors)?'],
    'SR 3.1 RE(1)': ['Is data on the network protected with cryptography, so that any alteration is detected?'],
    'SR 3.2': [
        'Is there protection against viruses and unauthorised software (antivirus or list of allowed programs) on {pc}?',
        'Is that protection kept up to date?',
    ],
    'SR 3.2 RE(1)': ['Are all entry and exit points (USB, network, remote access) checked for viruses?'],
    'SR 3.2 RE(2)': ['Is the virus protection of all devices managed from one central place?'],
    'SR 3.3': [
        'Is there a written procedure to test the security functions during FAT, SAT and maintenance?',
        'Is an anomaly found in a security function reported?',
    ],
    'SR 3.3 RE(1)': ['Are the security functions tested automatically during FAT, SAT and maintenance?'],
    'SR 3.3 RE(2)': ['Can the security functions be tested while the machine is running?'],
    'SR 3.4': [
        'On {plc}, is an unauthorised change of the program detected (for example with a checksum)?',
        'Is an unauthorised change recorded and reported?',
        'Are programs and configurations protected against unauthorised changes?',
    ],
    'SR 3.4 RE(1)': ['Is a message sent automatically to chosen people when an unauthorised change is detected?'],
    'SR 3.5': [
        'On {hmi}, is a value outside its limits refused?',
        'Is a value refused when it is missing, of the wrong type or contains invalid characters?',
        'Are values received from other systems checked before they are used?',
    ],
    'SR 3.6': ['If an attack stops normal operation, do all outputs go to a defined safe state?'],
    'SR 3.7': [
        'Does every error message help to correct the problem?',
        'Do error messages avoid showing information useful to an attacker?',
    ],
    'SR 3.8': ['Does the system refuse requests with an invalid session ID?'],
    'SR 3.8 RE(1)': ['Does a session ID stop working as soon as the user logs out or the session ends?'],
    'SR 3.8 RE(2)': [
        'Does each session receive its own unique ID?',
        'Is every unexpected session ID refused?',
    ],
    'SR 3.8 RE(3)': ['Are session IDs generated at random, so that they cannot be guessed?'],
    'SR 3.9': [
        'Are the records protected so that unauthorised people cannot read them?',
        'Are the records protected so that unauthorised people cannot change or delete them?',
    ],
    'SR 3.9 RE(1)': ['Are the records written to a medium that can be written only once?'],

    // ── FR4 Can anyone read what is confidential? ──
    'SR 4.1': [
        'Is confidential data (recipes, passwords, know-how) protected where it is stored?',
        'Is confidential data protected while it travels on the network?',
    ],
    'SR 4.1 RE(1)': [
        'On {remote}, is the connection encrypted (for example with a VPN)?',
        'Is confidential data encrypted where it is stored?',
    ],
    'SR 4.1 RE(2)': ['Is data encrypted every time it passes from one zone to another?'],
    'SR 4.2': ['Can all confidential data be erased when a device is taken out of service?'],
    'SR 4.2 RE(1)': ['Is confidential data erased from shared memory before another user or program can use that memory?'],
    'SR 4.3': ['Are only recognised encryption methods and key lengths used (for example AES-256, TLS 1.2 or later)?'],

    // ── FR5 Is traffic kept where it belongs? ──
    'SR 5.1': [
        'Is the machine network separated from the office network (for example with a VLAN or a firewall)?',
        'Is the network of critical devices (for example {safety}) separated from the other machine networks?',
    ],
    'SR 5.1 RE(1)': [
        'Is the machine network separated from the office network with its own physical switches and cables?',
        'Is the network of critical devices separated from the other machine networks with its own physical switches and cables?',
    ],
    'SR 5.1 RE(2)': ['Does the machine network keep working when it is disconnected from the office network?'],
    'SR 5.1 RE(3)': ['Is the network of critical devices completely isolated, both physically and logically, from the non-critical ones?'],
    'SR 5.2': [
        'Does all traffic between zones pass through a firewall or an equivalent device?',
        'Is the traffic between zones monitored?',
    ],
    'SR 5.2 RE(1)': ['Does the firewall block all traffic by default and let through only what is on the allowed list?'],
    'SR 5.2 RE(2)': ['Can all communication between zones be cut in an emergency, so that each zone works on its own?'],
    'SR 5.2 RE(3)': [
        'If the firewall fails, is all communication between zones blocked?',
        'Do the safety functions keep working when that communication is blocked?',
    ],
    'SR 5.3': ['Are e-mail, chat and social media messages from outside blocked on the machine network?'],
    'SR 5.3 RE(1)': ['Are e-mail, chat and social media blocked in both directions, sending and receiving?'],
    'SR 5.4': ['Can data, programs and services be separated by zone (for example on different computers or different network addresses)?'],

    // ── FR6 Would an attack be noticed? ──
    'SR 6.1': [
        'Can authorised people read the security records of {plc}, {hmi} and {remote}?',
        'Is that access read-only, so that the records cannot be changed?',
    ],
    'SR 6.1 RE(1)': ['Can another program read the records automatically, through an API?'],
    'SR 6.2': ['Is the network monitored continuously to detect and report attacks (for example with an IDS)?'],

    // ── FR7 Does the machine keep working? ──
    'SR 7.1': [
        'Do the essential functions keep working, even at reduced performance, when the network is flooded with traffic (DoS attack)?',
        'Do the safety functions still bring the machine to a safe state during such an attack?',
    ],
    'SR 7.1 RE(1)': ['On {switch}, is the amount of network traffic limited (rate limiting)?'],
    'SR 7.1 RE(2)': ['Is every user, program and device prevented from flooding other systems or networks with traffic?'],
    'SR 7.2': ['Is the use of processor and memory by the security functions limited, so that the machine control is never slowed down?'],
    'SR 7.3': [
        'Can a backup of programs, configurations and user data be made?',
        'Can the backup be made without disturbing production?',
    ],
    'SR 7.3 RE(1)': ['Can it be checked that a backup is complete and can be restored?'],
    'SR 7.3 RE(2)': ['Are backups made automatically at set intervals?'],
    'SR 7.4': ['Can the machine be restored to a known and safe state after a failure, with its secure settings?'],
    'SR 7.5': ['When the power fails and the emergency supply takes over, do all security functions stay active?'],
    'SR 7.6': [
        'Are the network and security settings configured as the manufacturers of the devices recommend?',
        'Can the current security settings be displayed?',
    ],
    'SR 7.6 RE(1)': ['Can the current security settings be exported to a file that software can read (for example XML, JSON or CSV)?'],
    'SR 7.7': ['Are all unused functions, ports, protocols and services switched off on every device?'],
    'SR 7.8': ['Is there a list of all installed components with their model, firmware and software version?'],
};

export const QUESTIONS_MACHINERY: Record<string, string[]> = {
    'MR-1': ['Is there a key switch at the machine to enable and disable remote assistance?'],
    'MR-2': ['On {remote}, can the remote assistance operator see and reach only the devices they need?'],
    'MR-3': ['Is the checksum of the critical software checked at every update?'],
    'MR-4': ['When a critical function is changed remotely, must a person at the machine confirm the change?'],
    'MR-5': ['Without a login, are all commands of the machine (start, stop, mode change) blocked?'],
};

/** What each foundational requirement asks, in one line. */
export const FR_QUESTION: Record<number, string> = {
    1: 'Do we know who is connecting?',
    2: 'Can each person do only what they are allowed to do?',
    3: 'Would we notice if something was tampered with?',
    4: 'Is confidential data protected from being read?',
    5: 'Is network traffic kept where it belongs?',
    6: 'Would we notice an attack in time?',
    7: 'Does the machine keep working during and after an attack?',
};

/** The device capabilities (security.ts, CAPS) as questions about one device. */
export const CAP_QUESTION: Record<string, string> = {
    auth: 'is a password required for access?',
    uniqueUsers: 'does each person have their own account?',
    mfa: 'is a second factor (code, token) required in addition to the password?',
    roles: 'do users have different permissions according to their role (operator, service…)?',
    integrity: 'is the program or configuration checked with a checksum?',
    signedFw: 'is only firmware signed by the manufacturer accepted?',
    encryption: 'is communication configured with an encrypted protocol (TLS, OPC UA Sign & Encrypt, CIP Security)?',
    audit: 'are security events recorded?',
    syslog: 'are the events sent to a central collector (syslog)?',
    hardening: 'are unused ports and services off, and default passwords changed?',
    dos: 'does it keep working under heavy network traffic (tested)?',
    backup: 'can the configuration be backed up and restored?',
};

// ─── Names of the machine's own devices ─────────────────────
type Kind = 'plc' | 'hmi' | 'remote' | 'switch' | 'safety' | 'pc';
const KIND: Record<Kind, { presets: string[]; generic: string; plural: string }> = {
    plc: { presets: ['plc', 'plcOld'], generic: 'the PLC', plural: 'PLCs' },
    hmi: { presets: ['hmi'], generic: 'the operator panel (HMI)', plural: 'operator panels' },
    remote: { presets: ['remote'], generic: 'the remote access device', plural: 'remote access devices' },
    switch: { presets: ['switchManaged', 'switchUnmanaged'], generic: 'the network switch', plural: 'network switches' },
    safety: { presets: ['safety'], generic: 'the safety controller', plural: 'safety controllers' },
    pc: { presets: ['ipc'], generic: 'the PCs and panels with an operating system', plural: 'PCs' },
};

/** Networked devices of the machine by kind: the class chosen for the device, else the one its name suggests. */
export function devicesByKind(a: Pick<AssemblyProject, 'sbom' | 'networkNodes'>): Record<Kind, string[]> {
    const onMap = new Set((a.networkNodes || []).map((n: any) => n.sbomId));
    const out = { plc: [], hmi: [], remote: [], switch: [], safety: [], pc: [] } as Record<Kind, string[]>;
    for (const r of (a.sbom || []) as HardwareItem[]) {
        if (!r.hardware?.trim() || r.type === 'Software' || r.type === 'Service') continue;
        if (!(r.ipAddress || '').trim() && !onMap.has(r.id)) continue;
        const preset = r.sec?.preset && CAP_PRESETS[r.sec.preset] ? r.sec.preset : guessPreset(r);
        for (const k of Object.keys(KIND) as Kind[]) if (KIND[k].presets.includes(preset) && !out[k].includes(r.hardware)) out[k].push(r.hardware);
    }
    return out;
}

/** The question with {plc}, {hmi}... replaced by the devices of the machine (the generic word when there is none). */
export function askAbout(text: string, devices: Record<Kind, string[]>): string {
    return text.replace(/\{(\w+)\}/g, (whole, k: Kind) => {
        if (!KIND[k]) return whole;
        const names = devices[k] || [];
        if (!names.length) return KIND[k].generic;
        if (names.length === 1) return `"${names[0]}"`;
        if (names.length === 2) return `"${names[0]}" and "${names[1]}"`;
        return `all ${names.length} ${KIND[k].plural} ("${names[0]}", "${names[1]}"…)`;
    });
}

// ─── One answer per question ────────────────────────────────
/** Answers to the single questions of a requirement. An old "Yes" or "N/A" given to the whole requirement holds for each. */
export function partAnswers(a: ChecklistAnswer | undefined, count: number): (ChecklistStatus | undefined)[] {
    if (a?.parts) return Array.from({ length: count }, (_, i) => a.parts![i] || undefined);
    if (count === 1) return [a?.status];
    const whole = a?.status === 'yes' || a?.status === 'na' ? a.status : undefined;
    return Array.from({ length: count }, () => whole);
}

/** Status of the requirement from its questions: one No is enough for No; Yes only when nothing is open. */
export function statusOfParts(parts: (ChecklistStatus | undefined | null)[]): ChecklistStatus | undefined {
    if (parts.every(p => !p)) return undefined;
    if (parts.some(p => p === 'no')) return 'no';
    if (parts.some(p => !p || p === 'check')) return 'check';
    return parts.every(p => p === 'na') ? 'na' : 'yes';
}

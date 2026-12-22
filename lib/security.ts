// ============================================================
// AMA — IEC 62443 zones, conduits and checks (phase 1)
//
// Zones: named groups of devices (SBOM rows join a zone through their
// securityZone text). Conduits: every pair of zones that the topology
// links. Each zone and conduit carries a target security level (SL-T)
// as a vector, one value per foundational requirement FR1..FR7, decided
// by a person and recorded with name, date and reason.
//
// Purdue: the topology canvas is divided in horizontal bands, one per
// Purdue level; a device's level is the band it sits in.
//
// The checks flag what the standard and common practice would question.
// Nothing here decides a security level on its own.
// Pure functions: no store, no UI.
// ============================================================
import type { AssemblyProject, ChecklistAnswer, FRVector, HardwareItem, PurdueLevel, SecurityZone, ZoneRisk } from '../types/machine';
import { REQUIREMENTS_62443_3_3 } from './iec62443Catalog';

// ─── Purdue bands ───────────────────────────────────────────
export const PURDUE_LEVELS: { level: PurdueLevel; name: string; examples: string }[] = [
    { level: '5', name: 'Enterprise network', examples: 'Corporate IT, internet, cloud' },
    { level: '4', name: 'Business planning and logistics', examples: 'ERP, e-mail, plant IT' },
    { level: '3.5', name: 'Industrial DMZ', examples: 'Remote access gateway, firewalls, jump host' },
    { level: '3', name: 'Site operations', examples: 'MES, historian, SCADA server, IoT box' },
    { level: '2', name: 'Supervisory control', examples: 'HMI, SCADA client, engineering station' },
    { level: '1', name: 'Basic control', examples: 'PLC, safety controller, motion controller' },
    { level: '0', name: 'Process', examples: 'Drives, remote I/O, sensors, actuators' },
];
export const BAND_H = 320;
export const BAND_TOP = 0;
/** Node height in the topology (to place a node by its centre). */
const NODE_H = 90;

export const bandIndex = (level: PurdueLevel) => PURDUE_LEVELS.findIndex(l => l.level === level);
export const bandY = (level: PurdueLevel) => BAND_TOP + bandIndex(level) * BAND_H;
export function levelOfY(y: number): PurdueLevel {
    const i = Math.max(0, Math.min(PURDUE_LEVELS.length - 1, Math.floor((y + NODE_H / 2 - BAND_TOP) / BAND_H)));
    return PURDUE_LEVELS[i].level;
}
/** Numeric rank for comparisons: 0, 1, 2, 3, 3.5, 4, 5. */
export const rank = (l: PurdueLevel) => Number(l);

/** A direct link between the office network (L4, L5) and the machine network (L0 to L3): it skips the industrial DMZ. */
export const bypassesDmz = (a: PurdueLevel, b: PurdueLevel) => Math.max(rank(a), rank(b)) >= 4 && Math.min(rank(a), rank(b)) <= 3;

export type PurdueSide = 'IT' | 'DMZ' | 'OT';
/** Office network, border, or machine network. */
export const sideOf = (l: PurdueLevel): PurdueSide => (rank(l) >= 4 ? 'IT' : l === '3.5' ? 'DMZ' : 'OT');
export const PURDUE_SIDES: Record<PurdueSide, { name: string; hint: string; color: string }> = {
    IT: { name: 'Office network (IT)', hint: 'Never linked straight to the machine', color: '#a78bfa' },
    DMZ: { name: 'Border (DMZ)', hint: 'All traffic between office and machine passes here', color: '#f5933d' },
    OT: { name: 'Machine network (OT)', hint: 'Everything that runs the machine', color: '#4aa3f0' },
};

interface MapNode { id: string; x: number; y: number; levelConfirmed?: PurdueLevel }
const NODE_STEP = 210;
/** Moves a node to the band of a level, beside the nodes already there; `confirmed` records that a person chose it. */
export function placeInLevel<T extends MapNode>(nodes: T[], id: string, level: PurdueLevel, confirmed: boolean): T[] {
    const y = bandY(level) + 60;
    return nodes.map(n => {
        if (n.id !== id) return n;
        const mark = confirmed ? { levelConfirmed: level } : {};
        if (levelOfY(n.y) === level) return { ...n, ...mark };
        let x = n.x;
        while (nodes.some(o => o.id !== id && Math.abs(o.y - y) < NODE_H + 10 && Math.abs(o.x - x) < NODE_STEP - 10)) x += NODE_STEP;
        return { ...n, x, y, ...mark };
    });
}
/** The level was confirmed by a person and the node is still in that band. */
export const levelIsConfirmed = (n: Pick<MapNode, 'y' | 'levelConfirmed'>) => n.levelConfirmed !== undefined && n.levelConfirmed === levelOfY(n.y);

/** First guess of a device's Purdue level from its name and type (used by "Arrange by Purdue level"). */
export function guessPurdue(h: Pick<HardwareItem, 'hardware' | 'type' | 'supplierCode' | 'notes'>): PurdueLevel {
    const t = `${h.hardware || ''} ${h.supplierCode || ''} ${h.notes || ''}`.toLowerCase();
    if (/\b(erp|sap|cloud|internet|office|corporate)\b/.test(t)) return '5';
    if (/\b(it network|customer network|plant network|domain|active directory)\b/.test(t)) return '4';
    if (/(secomea|ewon|tosibox|vpn|router|firewall|teleserv|remote access|gateway|dmz|jump)/.test(t)) return '3.5';
    if (/(mes|historian|iot|edge|scada server|opc ua server|server|database|mat\b|40factory)/.test(t)) return '3';
    if (/(hmi|panel|scada|operator|engineering|workstation|\bpc\b|ipc|touch|tp\d|kp\d|comfort)/.test(t)) return '2';
    if (/(plc|cpu|controller|s7-|1500|1200|controllogix|compactlogix|nx\d|nj\d|safety|g9sp|reer|pilz|mosaic|relay|switch)/.test(t)) return '1';
    if (/(drive|inverter|g120|sinamics|servo|motor|i\/o|remote io|cubest|io-link|sensor|valve|camera|scanner|encoder|scale|weigh)/.test(t)) return '0';
    return h.type === 'Software' ? '2' : '1';
}

/** Places every node in the band of its level, grouped by `group` (zone) and name, two rows when a band is crowded. */
export function arrangeByLevel<T extends MapNode & { label?: string }>(nodes: T[], levelOf: (n: T) => PurdueLevel, group: (n: T) => string = () => ''): T[] {
    const placed = new Map<string, T>();
    for (const { level } of PURDUE_LEVELS) {
        const list = nodes.filter(n => levelOf(n) === level)
            .sort((a, b) => group(a).localeCompare(group(b)) || String(a.label || '').localeCompare(String(b.label || '')));
        const perRow = list.length <= 8 ? list.length : Math.ceil(list.length / 2);
        list.forEach((n, i) => placed.set(n.id, { ...n, x: 260 + (i % perRow) * NODE_STEP, y: bandY(level) + 60 + Math.floor(i / perRow) * (NODE_H + 40) }));
    }
    return nodes.map(n => placed.get(n.id) || n);
}

/**
 * A map drawn without levels (an import, an older file) starts from the level each name suggests, to be
 * confirmed by a person. It counts as "without levels" only when nobody confirmed one, no device sits at
 * level 0 or 1, and a machine device sits at level 5, where such maps start. Any other map stays as saved.
 */
export function startLevels(nodes: any[], sbom: HardwareItem[], zones: SecurityZone[] = []): any[] {
    const rows = new Map(sbom.map(r => [r.id, r]));
    const known = nodes.filter(n => typeof n.y === 'number' && rows.has(n.sbomId));
    const guess = (n: any) => guessPurdue(rows.get(n.sbomId)!);
    const without = known.some(n => levelOfY(n.y) === '5' && rank(guess(n)) <= 2)
        && !known.some(n => n.levelConfirmed !== undefined || rank(levelOfY(n.y)) <= 1);
    if (!without) return nodes;
    const placed = new Map(arrangeByLevel(known, guess, n => zoneOfRow(zones, rows.get(n.sbomId))?.name || rows.get(n.sbomId)!.securityZone || '~').map(n => [n.id, n]));
    return nodes.map(n => placed.get(n.id) || n);
}

// ─── Zone colours ───────────────────────────────────────────
export const ZONE_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ef4444', '#14b8a6', '#ec4899', '#eab308', '#6366f1', '#f97316'];
export const nextZoneColor = (zones: SecurityZone[]) => ZONE_COLORS.find(c => !zones.some(z => z.color === c)) || ZONE_COLORS[zones.length % ZONE_COLORS.length];

const norm = (s: string | undefined) => String(s || '').trim().toLowerCase();
export const zoneOfRow = (zones: SecurityZone[], row: HardwareItem | undefined) =>
    row && row.securityZone ? zones.find(z => norm(z.name) === norm(row.securityZone)) : undefined;

/** Zones of the project, with a zone created for every securityZone text the SBOM uses but no zone defines yet. */
export function effectiveZones(a: Pick<AssemblyProject, 'securityZones' | 'sbom'>): SecurityZone[] {
    const zones = [...(a.securityZones || [])];
    for (const r of a.sbom || []) {
        const n = (r.securityZone || '').trim();
        if (n && !zones.some(z => norm(z.name) === norm(n))) zones.push({ id: `auto:${norm(n)}`, name: n, color: nextZoneColor(zones) });
    }
    return zones;
}

export const conduitKey = (a: string, b: string) => [a, b].sort().join('|');

export interface Conduit {
    key: string;
    a: SecurityZone;
    b: SecurityZone;
    edges: any[];
    protocols: string[];
    allEncrypted: boolean;
    allFirewalled: boolean;
    slt?: FRVector;
    sltReason?: string;
    sltBy?: string;
    sltDate?: string;
}

export interface NetDevice { nodeId: string; levelConfirmed: boolean; row: HardwareItem; zone?: SecurityZone; level: PurdueLevel; x: number; y: number }

/** Devices on the map with their zone and Purdue level. */
export function networkDevices(a: AssemblyProject, zones = effectiveZones(a)): NetDevice[] {
    const rows = new Map((a.sbom || []).map(r => [r.id, r]));
    const out: NetDevice[] = [];
    for (const n of a.networkNodes || []) {
        const row = rows.get(n.sbomId);
        if (!row) continue;
        out.push({ nodeId: n.id, levelConfirmed: levelIsConfirmed(n), row, zone: zoneOfRow(zones, row), level: levelOfY(n.y), x: n.x, y: n.y });
    }
    return out;
}

/** Conduits: one per pair of zones that the topology links (links inside a zone are not conduits). */
export function deriveConduits(a: AssemblyProject, zones = effectiveZones(a), devices = networkDevices(a, zones)): Conduit[] {
    const byNode = new Map(devices.map(d => [d.nodeId, d]));
    const map = new Map<string, Conduit>();
    for (const e of a.networkEdges || []) {
        const s = byNode.get(e.source), t = byNode.get(e.target);
        if (!s?.zone || !t?.zone || s.zone.id === t.zone.id) continue;
        const key = conduitKey(s.zone.id, t.zone.id);
        const c = map.get(key) || { key, a: s.zone, b: t.zone, edges: [], protocols: [], allEncrypted: true, allFirewalled: true };
        c.edges.push(e);
        const p = e.protocol === 'Other' ? (e.customProtocol || 'Other') : (e.protocol || 'not set');
        if (!c.protocols.includes(p)) c.protocols.push(p);
        c.allEncrypted = c.allEncrypted && !!e.isEncrypted;
        c.allFirewalled = c.allFirewalled && !!e.isFirewalled;
        map.set(key, c);
    }
    for (const c of map.values()) {
        const info = (a.conduits || []).find(x => x.key === c.key);
        if (info) Object.assign(c, { slt: info.slt, sltReason: info.sltReason, sltBy: info.sltBy, sltDate: info.sltDate });
    }
    return [...map.values()];
}

// ─── SL vectors ─────────────────────────────────────────────
export const emptyVector = (): FRVector => [0, 0, 0, 0, 0, 0, 0];
export const hasVector = (v?: FRVector) => !!v && v.length === 7 && v.some(x => x > 0);
export const maxVector = (vs: (FRVector | undefined)[]): FRVector =>
    emptyVector().map((_, i) => Math.max(0, ...vs.map(v => (v && v[i]) || 0)));
export const vectorText = (v?: FRVector) => (hasVector(v) ? `SL-T (${v!.join(', ')})` : 'not set');
/** The single figure people quote: the highest FR value. */
export const vectorMax = (v?: FRVector) => (v ? Math.max(0, ...v) : 0);

// ─── Checks ─────────────────────────────────────────────────
/** Where a finding is solved: a step of the Security page, the topology or the SBOM. */
export type FindingPlace = 'zones' | 'levels' | 'conduits' | 'devices' | 'gaps' | 'topology' | 'sbom';
export interface SecurityFinding { level: 'error' | 'warning' | 'info'; text: string; todo: string; step: FindingPlace; ref?: string; zoneId?: string; nodeIds?: string[]; conduitKey?: string }

const REMOTE = /(secomea|ewon|tosibox|vpn|teleserv|remote access|router|4g|lte|modem)/i;
const SAFETY = /(safety|sicherheit|reer|mosaic|pilz|pnoz|g9sp|flexi|f-cpu|failsafe|fail-safe|sil\b|ple\b)/i;
const HMI_IT = /(hmi|panel|scada|\bpc\b|ipc|workstation|server|iot|mes|historian|edge)/i;
const NO_AUTH: Record<string, string> = {
    'Modbus TCP': 'Modbus TCP has no authentication or encryption',
    'PROFINET': 'PROFINET RT/IRT frames have no authentication',
    'EtherCAT': 'EtherCAT has no authentication',
    'EtherNet/IP': 'EtherNet/IP without CIP Security has no authentication',
};

export function securityChecks(a: AssemblyProject): SecurityFinding[] {
    const out: SecurityFinding[] = [];
    const zones = effectiveZones(a);
    const devices = networkDevices(a, zones);
    const byNode = new Map(devices.map(d => [d.nodeId, d]));
    const conduits = deriveConduits(a, zones, devices);
    const linked = new Set<string>();
    for (const e of a.networkEdges || []) { linked.add(e.source); linked.add(e.target); }

    // devices without a zone
    const noZone = devices.filter(d => !d.zone && ((d.row.ipAddress || '').trim() || linked.has(d.nodeId)));
    if (noZone.length) out.push({ level: 'warning', step: 'topology', todo: 'Open the topology, select each of these devices and choose its zone.', ref: 'ZCR 3 / SR 5.1', text: `${noZone.length} networked device(s) without a zone: ${noZone.slice(0, 6).map(d => d.row.hardware).join(', ')}${noZone.length > 6 ? '…' : ''}`, nodeIds: noZone.map(d => d.nodeId) });

    // zones
    for (const z of zones) {
        const members = devices.filter(d => d.zone?.id === z.id);
        if (!members.length && !(a.sbom || []).some(r => zoneOfRow(zones, r)?.id === z.id)) out.push({ level: 'info', step: 'topology', todo: 'Give the zone at least one device in the topology, or delete the zone.', text: `Zone "${z.name}" has no devices.`, zoneId: z.id });
        if (!hasVector(z.slt)) out.push({ level: 'warning', step: 'zones', todo: 'Do the risk assessment of the zone, then choose its target level.', ref: 'ZCR 5', text: `Zone "${z.name}": target security level (SL-T) not set.`, zoneId: z.id });
        else if (!z.sltReason?.trim()) out.push({ level: 'info', step: 'zones', todo: 'Write why this level was chosen, in the field "Why this level?" of the zone.', ref: 'ZCR 5', text: `Zone "${z.name}": SL-T has no reason recorded (risk assessment, customer URS…).`, zoneId: z.id });

        const remote = members.filter(d => REMOTE.test(d.row.hardware || ''));
        const control = members.filter(d => !REMOTE.test(d.row.hardware || ''));
        if (remote.length && control.length) out.push({ level: 'warning', step: 'topology', todo: 'Create a zone for remote access in the topology and move the remote access device into it.', ref: 'SR 5.1 / SR 1.13', text: `Zone "${z.name}": remote access (${remote.map(d => d.row.hardware).join(', ')}) shares the zone with control devices. Put remote access in its own zone, with a conduit to the machine.`, zoneId: z.id, nodeIds: remote.map(d => d.nodeId) });
        const safety = members.filter(d => SAFETY.test(d.row.hardware || ''));
        const exposed = members.filter(d => HMI_IT.test(d.row.hardware || '') || REMOTE.test(d.row.hardware || ''));
        if (safety.length && exposed.length) out.push({ level: 'warning', step: 'topology', todo: 'Create a safety zone in the topology and move the safety device into it.', ref: 'SR 5.1 RE(3)', text: `Zone "${z.name}": safety device (${safety.map(d => d.row.hardware).join(', ')}) in the same zone as ${exposed.map(d => d.row.hardware).join(', ')}. Safety functions usually get their own zone.`, zoneId: z.id, nodeIds: safety.map(d => d.nodeId) });
        const levels = [...new Set(members.map(d => d.level))].sort((x, y) => rank(y) - rank(x));
        if (levels.some(x => levels.some(y => bypassesDmz(x, y)))) out.push({ level: 'error', step: 'topology', todo: 'Split the zone in two: one for the office devices, one for the machine devices.', ref: 'Purdue', text: `Zone "${z.name}" spans enterprise and control levels (L${levels.join(', L')}). IT and OT need separate zones.`, zoneId: z.id });
    }

    // conduits
    for (const c of conduits) {
        const name = `${c.a.name} ↔ ${c.b.name}`;
        if (!hasVector(c.slt)) out.push({ level: 'warning', step: 'conduits', todo: 'Choose the target level of the conduit.', ref: 'ZCR 5', text: `Conduit ${name}: SL-T not set.`, conduitKey: c.key });
        if (!c.allFirewalled) out.push({ level: 'warning', step: 'conduits', todo: 'Put a firewall on the links listed under this conduit, then answer Yes to the firewall question.', ref: 'SR 5.2', text: `Conduit ${name}: ${c.edges.filter(e => !e.isFirewalled).length} link(s) cross the zone boundary with no firewall (zone boundary protection).`, conduitKey: c.key });
        const zoneMax = maxVector([c.a.slt, c.b.slt]);
        if (hasVector(c.slt) && hasVector(zoneMax) && c.slt!.some((v, i) => v < zoneMax[i])) out.push({ level: 'info', step: 'conduits', todo: 'Raise the target of the conduit, or write in the reason why a lower level is enough.', ref: 'ZCR 5', text: `Conduit ${name}: SL-T lower than one of its zones in FR ${c.slt!.map((v, i) => (v < zoneMax[i] ? i + 1 : 0)).filter(Boolean).join(', ')}. Check that this is intended.`, conduitKey: c.key });
        for (const p of c.protocols) if (NO_AUTH[p]) out.push({ level: 'warning', step: 'conduits', todo: 'Use a secure protocol on the link, or protect it with firewall rules and describe them in the reason.', ref: 'SR 1.2 / SR 3.1', text: `Conduit ${name}: ${NO_AUTH[p]}. Crossing a zone boundary it needs a compensating measure (firewall rules, a secure protocol).`, conduitKey: c.key });
        const fr4 = maxVector([c.slt])[3];
        if (fr4 >= 2 && !c.allEncrypted) out.push({ level: 'warning', step: 'conduits', todo: 'Encrypt every link of the conduit, then answer Yes to the encryption question.', ref: 'SR 4.1', text: `Conduit ${name}: FR4 target ${fr4} but not every link is encrypted.`, conduitKey: c.key });
    }

    // links
    for (const e of a.networkEdges || []) {
        const s = byNode.get(e.source), t = byNode.get(e.target);
        if (!s || !t) continue;
        const hi = rank(s.level) > rank(t.level) ? s : t, lo = hi === s ? t : s;
        if (bypassesDmz(hi.level, lo.level)) out.push({ level: 'error', step: 'levels', todo: 'Remove the direct link and pass through a device at level 3.5 (firewall, gateway). If the level of a device is wrong, correct it.', ref: 'Purdue / SR 5.1', text: `${hi.row.hardware} (L${hi.level}) is linked straight to ${lo.row.hardware} (L${lo.level}): traffic between IT and the control network must pass the industrial DMZ (L3.5).`, nodeIds: [s.nodeId, t.nodeId] });
        else if (rank(hi.level) - rank(lo.level) >= 2 && !(hi.level === '3.5' && rank(lo.level) >= 1)) out.push({ level: 'info', step: 'levels', todo: 'Check that the two levels are right and that this link is really needed.', ref: 'Purdue', text: `${hi.row.hardware} (L${hi.level}) → ${lo.row.hardware} (L${lo.level}) skips a level. Fine if intended (e.g. HMI to drive), check it.`, nodeIds: [s.nodeId, t.nodeId] });
        if (!e.protocol) out.push({ level: 'info', step: 'topology', todo: 'Click the link in the topology and choose its protocol.', text: `Link ${s.row.hardware} ↔ ${t.row.hardware}: no protocol set.`, nodeIds: [s.nodeId, t.nodeId] });
    }

    // phase 2: capabilities against targets
    for (const g of securityGaps(a)) if (g.frs.length) out.push({ level: 'warning', step: 'gaps', todo: 'See what is missing for each area and add the countermeasure.', ref: 'ZCR 6 / SL-C < SL-T', text: `${g.kind === 'zone' ? 'Zone' : 'Conduit'} ${g.name}: capability below target in FR ${g.frs.join(', ')} (SL-T ${g.slt.join(',')} vs SL-C ${g.slc.join(',')}). Countermeasures are needed.` });
    for (const z of zones) {
        const { unassessed } = zoneSlc(a, z, devices, conduits);
        if (hasVector(z.slt) && unassessed.length) out.push({ level: 'info', step: 'devices', todo: 'Answer the questions of these devices.', ref: 'SL-C', text: `Zone "${z.name}": capabilities not entered for ${unassessed.slice(0, 5).join(', ')}${unassessed.length > 5 ? '…' : ''}, so its SL-C counts as 0.`, zoneId: z.id });
    }

    // duplicate IPs
    const ips = new Map<string, string[]>();
    for (const r of a.sbom || []) { const ip = (r.ipAddress || '').trim(); if (ip && /\d+\.\d+\.\d+\.\d+/.test(ip)) ips.set(ip, [...(ips.get(ip) || []), r.hardware]); }
    for (const [ip, names] of ips) if (names.length > 1) out.push({ level: 'error', step: 'sbom', todo: 'Give each device its own IP address in the SBOM.', text: `IP ${ip} used twice: ${names.join(', ')}.` });

    const order = { error: 0, warning: 1, info: 2 };
    return out.sort((x, y) => order[x.level] - order[y.level]);
}

// ─── IEC 62443-3-3 checklist ────────────────────────────────
/** Target level of the whole machine per FR: the explicit one, else the highest zone / conduit target. */
export function systemTarget(a: AssemblyProject): FRVector {
    if (hasVector(a.security?.systemSlt)) return a.security!.systemSlt!;
    const zones = effectiveZones(a);
    return maxVector([...zones.map(z => z.slt), ...(a.conduits || []).map(c => c.slt)]);
}

export interface Verdict { answer: 'yes' | 'no' | 'unknown'; reasons: { text: string; step: 'zones' | 'conduits' | 'gaps' | 'checks' | 'checklist' }[] }
/**
 * Does the machine meet its target? "No" as soon as something is known to be wrong, "unknown" while
 * something is still missing, "yes" only when nothing is open.
 */
export function securityVerdict(a: AssemblyProject): Verdict {
    const wrong: Verdict['reasons'] = [], missing: Verdict['reasons'] = [];
    const zones = effectiveZones(a), conduits = deriveConduits(a, zones);
    const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
    const errors = securityChecks(a).filter(f => f.level === 'error').length;
    const gaps = securityGaps(a).filter(g => g.frs.length).length;
    const ans = a.security?.answers || {};
    const open = checklistResult(a).flatMap(r => r.open);
    const no = open.filter(id => ans[id]?.status === 'no').length;
    if (errors) wrong.push({ step: 'checks', text: `${n(errors, 'error', 'errors')} found by the automatic checks` });
    if (gaps) wrong.push({ step: 'gaps', text: `${n(gaps, 'zone or conduit is', 'zones or conduits are')} below the target level` });
    if (no) wrong.push({ step: 'checklist', text: `${n(no, 'requirement', 'requirements')} answered No` });
    if (!zones.length) missing.push({ step: 'zones', text: 'no zones defined' });
    const noTarget = zones.filter(z => !hasVector(z.slt)).length, cNoTarget = conduits.filter(c => !hasVector(c.slt)).length;
    if (noTarget) missing.push({ step: 'zones', text: `${n(noTarget, 'zone', 'zones')} without a target level` });
    if (cNoTarget) missing.push({ step: 'conduits', text: `${n(cNoTarget, 'conduit', 'conduits')} without a target level` });
    if (!hasVector(systemTarget(a))) missing.push({ step: 'checklist', text: 'no target level for the machine' });
    if (open.length - no) missing.push({ step: 'checklist', text: `${n(open.length - no, 'requirement', 'requirements')} still to answer` });
    return { answer: wrong.length ? 'no' : missing.length ? 'unknown' : 'yes', reasons: [...wrong, ...missing] };
}

export const isDone = (x?: ChecklistAnswer) => x?.status === 'yes' || x?.status === 'na';

export interface FrResult { fr: number; slt: number; sla: number; required: number; done: number; open: string[] }

/**
 * Per FR: how many requirements the target needs, how many are met, and the level achieved:
 * the highest n where every requirement of level ≤ n is met (yes) or not applicable.
 * (Same logic as the Summary sheet of the company checklist, with N/A counted as met.)
 */
export function checklistResult(a: AssemblyProject): FrResult[] {
    const slt = systemTarget(a);
    const ans = a.security?.answers || {};
    return [1, 2, 3, 4, 5, 6, 7].map(fr => {
        const reqs = REQUIREMENTS_62443_3_3.filter(r => r.fr === fr);
        let sla = 0;
        for (let n = 1; n <= 4; n++) {
            const lvl = reqs.filter(r => r.sl <= n);
            if (lvl.length && lvl.every(r => isDone(ans[r.id]))) sla = n; else break;
        }
        const needed = reqs.filter(r => r.sl <= slt[fr - 1]);
        return { fr, slt: slt[fr - 1], sla, required: needed.length, done: needed.filter(r => isDone(ans[r.id])).length, open: needed.filter(r => !isDone(ans[r.id])).map(r => r.id) };
    });
}

// ═══ Phase 2: capability levels (SL-C), proposed targets, gaps ═══════════

// ─── Device capabilities (IEC 62443-4-2 component requirements, simplified) ──
export const CAPS: { id: string; label: string; hint: string }[] = [
    { id: 'auth', label: 'Login', hint: 'Access needs a password (CR 1.1)' },
    { id: 'uniqueUsers', label: 'Personal accounts', hint: 'Each person has an own account (CR 1.1 RE1, CR 1.3)' },
    { id: 'mfa', label: 'MFA', hint: 'Multi-factor authentication (CR 1.1 RE2)' },
    { id: 'roles', label: 'Roles', hint: 'Role-based authorisation: operator, service… (CR 2.1)' },
    { id: 'integrity', label: 'Checksum', hint: 'Program / configuration integrity check (CR 3.4)' },
    { id: 'signedFw', label: 'Signed FW', hint: 'Only signed firmware and software can be loaded (CR 3.4 RE1, CR 3.10)' },
    { id: 'encryption', label: 'Encryption', hint: 'Secure protocol available: TLS, OPC UA Sign&Encrypt, CIP Security (CR 4.1, CR 3.1)' },
    { id: 'audit', label: 'Event log', hint: 'Keeps a security event log (CR 2.8)' },
    { id: 'syslog', label: 'Central log', hint: 'Sends events to a central collector, syslog (CR 6.1, 6.2)' },
    { id: 'hardening', label: 'Hardened', hint: 'Unused ports and services off, default passwords changed (CR 7.7)' },
    { id: 'dos', label: 'DoS robust', hint: 'Keeps working under network load, robustness-tested (CR 7.1)' },
    { id: 'backup', label: 'Backup', hint: 'Configuration backup and restore (CR 7.3, 7.4)' },
];

/** Starting points by device class. They are typical, not a guarantee: check the datasheet. */
export const CAP_PRESETS: Record<string, { label: string; caps: string[] }> = {
    plc: { label: 'PLC (current generation)', caps: ['auth', 'roles', 'uniqueUsers', 'integrity', 'encryption', 'audit', 'backup', 'hardening'] },
    plcOld: { label: 'PLC (older, no security)', caps: ['backup'] },
    hmi: { label: 'HMI panel', caps: ['auth', 'roles', 'uniqueUsers', 'backup'] },
    ipc: { label: 'Industrial PC / SCADA (Windows)', caps: ['auth', 'uniqueUsers', 'roles', 'encryption', 'audit', 'syslog', 'backup', 'hardening'] },
    switchManaged: { label: 'Managed switch', caps: ['auth', 'uniqueUsers', 'roles', 'encryption', 'audit', 'syslog', 'hardening', 'backup'] },
    switchUnmanaged: { label: 'Unmanaged switch', caps: [] },
    remote: { label: 'Remote access gateway', caps: ['auth', 'uniqueUsers', 'roles', 'mfa', 'encryption', 'audit', 'syslog', 'hardening', 'signedFw', 'backup'] },
    drive: { label: 'Drive / inverter', caps: ['backup'] },
    io: { label: 'Remote I/O / IO-Link master', caps: [] },
    safety: { label: 'Safety controller', caps: ['auth', 'integrity', 'backup'] },
    iot: { label: 'IoT / edge box', caps: ['auth', 'encryption', 'backup'] },
};

/** A first guess of the preset from the device name. */
export function guessPreset(h: Pick<HardwareItem, 'hardware' | 'supplierCode'>): string {
    const t = `${h.hardware || ''} ${h.supplierCode || ''}`.toLowerCase();
    if (/(secomea|ewon|tosibox|vpn|router|remote)/.test(t)) return 'remote';
    if (/(safety|reer|mosaic|pilz|g9sp|flexi)/.test(t)) return 'safety';
    if (/unmanaged/.test(t)) return 'switchUnmanaged';
    if (/(switch|scalance|stratix)/.test(t)) return 'switchManaged';
    if (/(hmi|panel|tp\d|kp\d|comfort|panelview)/.test(t)) return 'hmi';
    if (/(ipc|\bpc\b|server|scada|workstation|historian)/.test(t)) return 'ipc';
    if (/(iot|edge|mat\b)/.test(t)) return 'iot';
    if (/(drive|inverter|g120|sinamics|servo|accurax|powerflex)/.test(t)) return 'drive';
    if (/(i\/o|remote io|cubest|et ?200|io-link)/.test(t)) return 'io';
    if (/(plc|cpu|s7-|1500|1200|controllogix|compactlogix|nx\d|nj\d|controller)/.test(t)) return 'plc';
    return '';
}

/** SL-C of a device per FR: the certificate if there is one, else what its capabilities allow. */
export function deviceSlc(h: HardwareItem): FRVector {
    if (hasVector(h.sec?.cert)) return h.sec!.cert!;
    const c = h.sec?.caps || {};
    return [
        c.mfa && c.uniqueUsers ? 3 : c.uniqueUsers ? 2 : c.auth ? 1 : 0,
        c.roles && c.uniqueUsers ? 2 : c.roles || c.auth ? 1 : 0,
        c.signedFw ? 2 : c.integrity ? 1 : 0,
        c.encryption ? 2 : 0,
        c.hardening ? 1 : 0,
        c.syslog ? 2 : c.audit ? 1 : 0,
        c.dos ? 2 : c.hardening || c.backup ? 1 : 0,
    ];
}
export const deviceAssessed = (h: HardwareItem) => hasVector(h.sec?.cert) || Object.values(h.sec?.caps || {}).some(v => typeof v === 'boolean') || !!h.sec?.preset;

/** What a link's protocol and settings allow, per FR (used for conduits). */
export function linkSlc(e: any): FRVector {
    const enc = !!e.isEncrypted, fw = !!e.isFirewalled;
    let v: FRVector;
    switch (e.protocol) {
        case 'OPC UA': v = enc ? [2, 1, 2, 2, 0, 0, 0] : [1, 1, 0, 0, 0, 0, 0]; break;
        case 'EtherNet/IP': v = enc ? [2, 0, 2, 2, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0]; break;
        case 'PROFINET': case 'EtherCAT': case 'Modbus TCP': case 'IO-Link': v = [0, 0, 0, 0, 0, 0, 0]; break;
        case 'HTTPS': v = [1, 0, 2, 2, 0, 0, 0]; break;
        default: v = enc ? [1, 0, 2, 2, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0];
    }
    if (fw) { v[4] = 2; v[5] = Math.max(v[5], 1); v[6] = Math.max(v[6], 1); }
    return v;
}
const minVector = (vs: FRVector[]): FRVector => (vs.length ? emptyVector().map((_, i) => Math.min(...vs.map(v => v[i] || 0))) : emptyVector());

export interface ZoneSlc { slc: FRVector; devices: number; unassessed: string[] }

/** SL-C of a zone: the weakest device per FR; FR5 also from its boundary (all conduits behind a firewall, or no conduit at all). */
export function zoneSlc(a: AssemblyProject, zone: SecurityZone, devices = networkDevices(a), conduits = deriveConduits(a)): ZoneSlc {
    const rows = (a.sbom || []).filter(r => zoneOfRow([zone], r) && ((r.ipAddress || '').trim() || devices.some(d => d.row.id === r.id)));
    const slc = minVector(rows.map(deviceSlc));
    const mine = conduits.filter(c => c.a.id === zone.id || c.b.id === zone.id);
    const boundary = mine.length === 0 || mine.every(c => c.allFirewalled) ? 2 : 0;
    if (rows.length) slc[4] = Math.max(slc[4], boundary);
    return { slc, devices: rows.length, unassessed: rows.filter(r => !deviceAssessed(r)).map(r => r.hardware) };
}
export const conduitSlc = (c: Conduit): FRVector => minVector(c.edges.map(linkSlc));

// ─── Risk questionnaire → proposed SL-T ─────────────────────
export const CONSEQUENCES: { id: keyof ZoneRiskNum; label: string; hint: string }[] = [
    { id: 'safety', label: 'People', hint: 'Injury of operators or others if the zone is misused' },
    { id: 'environment', label: 'Environment', hint: 'Release, spill, emission' },
    { id: 'production', label: 'Production', hint: 'Stop, lost batches, delivery' },
    { id: 'quality', label: 'Product / patient', hint: 'Wrong product released, patient risk (GMP)' },
    { id: 'data', label: 'Data', hint: 'GxP records, recipes, know-how: integrity and confidentiality' },
];
type ZoneRiskNum = { safety?: number; environment?: number; production?: number; quality?: number; data?: number };
export const CONSEQUENCE_SCALE = ['not assessed', '1 negligible', '2 minor', '3 moderate', '4 major', '5 severe'];
export const EXPOSURES: { id: 'plant' | 'remote' | 'internet' | 'usb' | 'wireless' | 'vendor'; label: string; weight: number }[] = [
    { id: 'plant', label: 'Connected to the plant / MES network', weight: 1 },
    { id: 'remote', label: 'Remote access (teleservice)', weight: 1 },
    { id: 'internet', label: 'Reachable from the internet', weight: 2 },
    { id: 'usb', label: 'USB / removable media used', weight: 1 },
    { id: 'wireless', label: 'Wireless (Wi-Fi, 4G)', weight: 1 },
    { id: 'vendor', label: 'Third parties connect (service laptops)', weight: 1 },
];
export const ACTORS = ['', '1 – casual, by mistake', '2 – intentional, simple means (insider, low skill)', '3 – sophisticated: IACS skills, moderate resources (criminal, hacktivist)', '4 – extended resources, high motivation (state-level)'];

export interface SltProposal { slt: FRVector; likelihood: number; why: string[]; complete: boolean; /** exposure questions with no answer yet: they count as No */ unanswered: number }

/**
 * Proposed SL-T per FR = risk (consequence × likelihood) mapped to 1–4, raised to the attacker's
 * level when the zone is exposed. A proposal to discuss and decide, not a decision.
 */
export function proposeSlt(r: ZoneRisk | undefined): SltProposal {
    const x = r || {};
    const c = (k: keyof ZoneRiskNum) => Number(x[k]) || 0;
    const score = EXPOSURES.reduce((n, e) => n + (x[e.id] ? e.weight : 0), 0);
    const L = x.internet || score >= 5 ? 5 : score >= 3 ? 4 : score === 2 ? 3 : score === 1 ? 2 : 1;
    const actor = Number(x.actor) || 0;
    const exposed = score > 0;
    const per: [number, string][] = [
        [Math.max(c('safety'), c('quality'), c('production'), c('data')), 'access to the zone'],
        [Math.max(c('safety'), c('quality'), c('data')), 'misuse by an authenticated user'],
        [Math.max(c('safety'), c('quality'), c('environment')), 'tampered program or data'],
        [c('data'), 'disclosure of data'],
        [Math.max(c('safety'), c('environment'), c('production'), c('quality'), c('data')), 'traffic that should not reach the zone'],
        [Math.max(c('data'), c('production')), 'an attack not noticed in time'],
        [Math.max(c('production'), c('safety')), 'loss of availability'],
    ];
    const toSl = (risk: number) => (risk === 0 ? 0 : risk <= 4 ? 1 : risk <= 9 ? 2 : risk <= 16 ? 3 : 4);
    const why: string[] = [];
    const slt = per.map(([cons, what], i) => {
        const fromRisk = toSl(cons * L);
        let sl = fromRisk;
        if (exposed && cons > 0 && actor > sl) sl = actor;
        if (i === 3 && c('data') <= 1) sl = Math.min(sl, 1);
        why.push(`FR${i + 1}: ${what} — consequence ${cons || '?'} × likelihood ${L} = ${cons * L} → SL ${fromRisk}${sl !== fromRisk ? `, raised to ${sl} by the attacker profile (zone exposed)` : ''}`);
        return Math.min(4, sl);
    });
    const complete = CONSEQUENCES.every(k => c(k.id) > 0) && actor > 0;
    const unanswered = EXPOSURES.filter(e => typeof x[e.id] !== 'boolean').length;
    return { slt, likelihood: L, why, complete, unanswered };
}

// ─── Gaps between target and capability ─────────────────────
export const COUNTERMEASURE = [
    'Personal accounts and central user management; MFA for access from outside the zone (SR 1.1, 1.3, 1.1 RE2)',
    'Role-based authorisation; key switch or local confirmation for remote actions (SR 2.1, Machinery Regulation)',
    'Signed firmware, program checksums, secure protocol on the conduit (SR 3.1, 3.4)',
    'Encrypted protocols: OPC UA Sign&Encrypt, CIP Security, TLS, VPN (SR 4.1)',
    'Firewall at the zone boundary, deny by default, only the needed ports (SR 5.1, 5.2)',
    'Security event logs sent to a central collector and reviewed (SR 6.1, 6.2)',
    'Backup and restore, hardening, DoS-robust devices, redundancy where needed (SR 7.1–7.7)',
];
export interface Gap { kind: 'zone' | 'conduit'; name: string; slt: FRVector; slc: FRVector; frs: number[] }

export function securityGaps(a: AssemblyProject): Gap[] {
    const zones = effectiveZones(a);
    const devices = networkDevices(a, zones);
    const conduits = deriveConduits(a, zones, devices);
    const out: Gap[] = [];
    for (const z of zones) {
        if (!hasVector(z.slt)) continue;
        const { slc } = zoneSlc(a, z, devices, conduits);
        const frs = z.slt!.map((t, i) => (slc[i] < t ? i + 1 : 0)).filter(Boolean);
        out.push({ kind: 'zone', name: z.name, slt: z.slt!, slc, frs });
    }
    for (const c of conduits) {
        if (!hasVector(c.slt)) continue;
        const slc = conduitSlc(c);
        const frs = c.slt!.map((t, i) => (slc[i] < t ? i + 1 : 0)).filter(Boolean);
        out.push({ kind: 'conduit', name: `${c.a.name} ↔ ${c.b.name}`, slt: c.slt!, slc, frs });
    }
    return out;
}

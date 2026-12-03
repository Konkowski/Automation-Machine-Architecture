// ============================================================
// AMA — Machine vs code base
//
// A machine takes a copy of the code base, then it is adjusted: almost
// every real machine needs changes the code base does not have. Nothing
// is ever thrown away. Each block of a machine is one of:
//
//   from the code base, unchanged   (origin 'codebase', content = baseline)
//   from the code base, adjusted    (origin 'codebase', content != baseline)  -> "deviation"
//   only on this machine            (origin 'machine')
//
// `baseline` is a fingerprint of the block as it came from the code base.
// Pure functions: no store, no UI.
// ============================================================
import type { BlockBase, HardwareItem, DeviationApproval } from '../types/machine';
import type { EntityLists } from './codebase';
import { hardwareKey } from './hardware';

/** Bookkeeping that never counts as an adjustment. */
const IGNORED = new Set(['status', 'revisions', 'lastModifiedBy', 'origin', 'baseline', 'baseSnapshot', 'waivers', 'gamp']);

function canonical(v: any): any {
    if (Array.isArray(v)) return v.map(canonical);
    if (v && typeof v === 'object') {
        const o: Record<string, any> = {};
        for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = canonical(v[k]);
        return o;
    }
    return v;
}

/** Fingerprint of a block's content (djb2 over its canonical JSON). */
export function contentHash(e: BlockBase): string {
    const body: Record<string, any> = {};
    for (const k of Object.keys(e)) if (!IGNORED.has(k)) body[k] = (e as any)[k];
    const s = JSON.stringify(canonical(body));
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16) + ':' + s.length;
}

export const isMachineOnly = (e: BlockBase): boolean => e.origin === 'machine';

/** Came from the code base but was changed on this machine. */
export const isAdjusted = (e: BlockBase): boolean => e.origin === 'codebase' && !!e.baseline && contentHash(e) !== e.baseline;

/**
 * Can it be put in the machine tree? A block taken from the code base must be Released
 * (unless this machine already adjusted it); the machine's own blocks are always allowed.
 */
export const isAssemblable = (e: BlockBase): boolean =>
    e.origin !== 'codebase' || e.status === 'Released' || isAdjusted(e);

export interface MergeSummary {
    added: number;          // new from the code base
    updated: number;        // untouched here, newer in the code base: replaced
    keptAdjusted: number;   // adjusted here: kept as is
    adjustedNewer: number;  // ... and the code base changed it too (review by hand)
    machineOnly: number;    // not in the code base: kept
}

/**
 * Brings the code base into a machine WITHOUT deleting anything the machine has.
 * Adjusted and machine-only blocks are kept; untouched copies are updated.
 */
export function mergeFromCodebase(current: EntityLists, incoming: EntityLists): { lists: EntityLists; summary: MergeSummary } {
    const summary: MergeSummary = { added: 0, updated: 0, keptAdjusted: 0, adjustedNewer: 0, machineOnly: 0 };

    const mergeList = <T extends BlockBase>(cur: T[], inc: T[]): T[] => {
        const incById = new Map(inc.map(e => [e.id, e]));
        const out: T[] = [];
        for (const e of cur) {
            const fresh = incById.get(e.id);
            if (!fresh) {
                // not in the code base (never was, or removed there): the machine keeps it as its own
                out.push({ ...e, origin: 'machine', baseline: undefined });
                summary.machineOnly++;
                continue;
            }
            incById.delete(e.id);
            const freshHash = contentHash(fresh);
            const untouched = e.origin === 'codebase' && e.baseline === contentHash(e);
            if (untouched || contentHash(e) === freshHash) {
                if (e.baseline !== freshHash) summary.updated++;
                out.push({ ...fresh, origin: 'codebase', baseline: freshHash, baseSnapshot: undefined });
            } else {
                // adjusted here (or an unlabelled copy that differs): keep it, compare to the new baseline
                out.push({ ...e, origin: 'codebase', baseline: freshHash, baseSnapshot: snapshotOf(fresh) } as T);
                summary.keptAdjusted++;
                if (e.baseline && e.baseline !== freshHash) summary.adjustedNewer++;
            }
        }
        for (const fresh of incById.values()) {
            out.push({ ...fresh, origin: 'codebase', baseline: contentHash(fresh) });
            summary.added++;
        }
        return out;
    };

    return {
        lists: {
            library: mergeList(current.library, incoming.library),
            units: mergeList(current.units, incoming.units),
            equipmentModules: mergeList(current.equipmentModules, incoming.equipmentModules),
            controlModules: mergeList(current.controlModules, incoming.controlModules),
        },
        summary,
    };
}


// ─── What differs: readable changes against the code base copy ───────────

/** The content of a block as the code base has it (bookkeeping removed): kept on the block when the machine first changes it. */
export function snapshotOf(e: BlockBase): Record<string, any> {
    const o: Record<string, any> = {};
    for (const k of Object.keys(e)) if (!IGNORED.has(k) && k !== 'tia') o[k] = (e as any)[k];
    return JSON.parse(JSON.stringify(o));
}

const FIELD_LABEL: Record<string, string> = {
    name: 'Name', description: 'Description', category: 'Category', code: 'Code', currentVersion: 'Version',
    hardware: 'Hardware', checklist: 'Checklist', devTimes: 'Development times',
    assignedFBs: 'Assigned function blocks', assignedEMs: 'Assigned equipment modules', assignedCMs: 'Assigned control modules',
};
/** Sub-lists compared row by row: [label, key that names a row]. */
const LISTS: Record<string, [string, string]> = {
    variables: ['Variable', 'name'], alarms: ['Alarm', 'alarmId'], io: ['I/O', 'signalId'],
    dfmea: ['DFMEA', 'failureMode'], bom: ['Component', 'code'],
};
const same = (a: any, b: any) => JSON.stringify(canonical(a ?? null)) === JSON.stringify(canonical(b ?? null));
const short = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 57) + '…' : t || '(empty)'; };

/** Old → new text, showing the part that changed when the texts are long. */
function around(a: string, b: string): string {
    if (a.length <= 60 && b.length <= 60) return `"${short(a)}" → "${short(b)}"`;
    let p = 0;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    let ea = a.length, eb = b.length;
    while (ea > p && eb > p && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const from = Math.max(0, p - 15);
    const cut = (t: string, end: number) => `${from > 0 ? '…' : ''}${t.slice(from, Math.min(end + 15, from + 70))}${Math.min(end + 15, from + 70) < t.length ? '…' : ''}`;
    if (ea === p) return `text added: "${cut(b, eb)}"`;
    if (eb === p) return `text removed: "${cut(a, ea)}"`;
    return `"${cut(a, ea)}" → "${cut(b, eb)}"`;
}

export interface Change { area: string; kind: 'added' | 'removed' | 'changed'; text: string }

/** Field-by-field and row-by-row differences between the code base copy and the machine's block. */
export function describeChanges(base: Record<string, any> | undefined, cur: BlockBase): Change[] {
    if (!base) return [];
    const out: Change[] = [];
    const curObj = cur as any;
    const keys = new Set([...Object.keys(base), ...Object.keys(curObj)].filter(k => !IGNORED.has(k) && k !== 'tia' && k !== 'id' && k !== 'level'));
    for (const k of keys) {
        const a = base[k], b = curObj[k];
        if (same(a, b)) continue;
        if (LISTS[k]) {
            const [label, nameKey] = LISTS[k];
            const A: any[] = Array.isArray(a) ? a : [], B: any[] = Array.isArray(b) ? b : [];
            const byId = new Map(A.map(x => [x.id, x]));
            for (const x of B) {
                const old = byId.get(x.id);
                if (!old) out.push({ area: label, kind: 'added', text: `${label} added: ${short(x[nameKey] || x.description || x.message)}` });
                else {
                    byId.delete(x.id);
                    if (!same(old, x)) {
                        const fields = Object.keys({ ...old, ...x }).filter(f => f !== 'id' && !same(old[f], x[f]));
                        out.push({ area: label, kind: 'changed', text: `${label} ${short(x[nameKey] || old[nameKey])} changed (${fields.join(', ')})` });
                    }
                }
            }
            for (const x of byId.values()) out.push({ area: label, kind: 'removed', text: `${label} removed: ${short(x[nameKey] || x.description || x.message)}` });
            continue;
        }
        const label = FIELD_LABEL[k] || k;
        if (k === 'code') {
            const la = String(a || '').split('\n').length, lb = String(b || '').split('\n').length;
            out.push({ area: label, kind: 'changed', text: `Code changed (${la} → ${lb} lines)` });
        } else if (Array.isArray(a) || Array.isArray(b) || (a && typeof a === 'object') || (b && typeof b === 'object')) {
            out.push({ area: label, kind: 'changed', text: `${label} changed` });
        } else {
            out.push({ area: label, kind: 'changed', text: `${label}: ${around(String(a ?? ''), String(b ?? ''))}` });
        }
    }
    return out;
}

/** Changes of an adjusted block; when the code base copy was not kept (older projects) a single generic line. */
export function blockDeviations(e: BlockBase): Change[] {
    if (!isAdjusted(e)) return [];
    const list = describeChanges((e as any).baseSnapshot, e);
    return list.length ? list : [{ area: 'Block', kind: 'changed', text: 'Differs from the code base (details not recorded: the change was made with an older version of AMA)' }];
}

export interface SbomDeviation { kind: 'added' | 'removed' | 'changed'; text: string; key: string; hash: string }

/** Machine SBOM against the code base: rows changed on purpose, rows added by hand, parts taken off. */
export function sbomDeviations(sbom: HardwareItem[], removed: { partId: string; label: string }[] = []): SbomDeviation[] {
    const out: SbomDeviation[] = [];
    for (const r of sbom) {
        if (r.sourcePartId) {
            const ov = r.overrides || {};
            const keys = Object.keys(ov) as (keyof typeof ov)[];
            if (keys.length) out.push({ kind: 'changed', key: `sbom:${r.id}`, hash: JSON.stringify(canonical(ov)), text: `${r.hardware || r.supplierCode || 'Part'}: ${keys.map(k => `${k} = ${String(ov[k])}`).join(', ')}` });
        } else if (r.fromCodebase) {
            if (r.codebaseKey && r.codebaseKey !== hardwareKey(r)) out.push({ kind: 'changed', key: `sbom:${r.id}`, hash: hardwareKey(r), text: `${r.hardware || r.supplierCode || 'Item'}: changed from the code base reference hardware` });
        } else {
            out.push({ kind: 'added', key: `sbom:${r.id}`, hash: `${hardwareKey(r)}|${r.quantity}`, text: `${r.hardware || r.supplierCode || 'Item'}${r.quantity ? ` × ${r.quantity}` : ''} (added on this machine)` });
        }
    }
    for (const r of removed) out.push({ kind: 'removed', key: `removed:${r.partId}`, hash: 'removed', text: `${r.label} (taken off this machine)` });
    return out;
}


// ─── Approval of machine deviations ─────────────────────────
// A deviation stays "not approved" until someone approves it with a reason.
// The approval keeps the content hash: change the block again and it is
// not approved any more.
export const blockKey = (e: BlockBase) => `block:${e.id}`;
export const blockHash = (e: BlockBase) => contentHash(e);
type WithApprovals = { approvals?: Record<string, DeviationApproval> };

/** The approval of a block's deviation, if it still matches the block. */
export function blockApproval(a: WithApprovals | undefined, e: BlockBase): DeviationApproval | undefined {
    const ap = a?.approvals?.[blockKey(e)];
    return ap && ap.hash === blockHash(e) ? ap : undefined;
}
/** The approval of an SBOM deviation, if it still matches. */
export function sbomApproval(a: WithApprovals | undefined, d: { key: string; hash: string }): DeviationApproval | undefined {
    const ap = a?.approvals?.[d.key];
    return ap && ap.hash === d.hash ? ap : undefined;
}
/** Blocks that differ (or exist only here) and nobody approved yet. */
export const needsApproval = (a: WithApprovals | undefined, e: BlockBase) => (isAdjusted(e) || isMachineOnly(e)) && !blockApproval(a, e);

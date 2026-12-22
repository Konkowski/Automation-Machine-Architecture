// ============================================================
// AMA — SBOM in CycloneDX 1.6 (JSON) for the Cyber Resilience Act
// One machine-readable file that vulnerability scanners read on every
// version of the machine: devices, their firmware, the software and the
// PLC blocks of the machine, with what depends on what.
//
// The file is written with what is known. What is missing is left out
// (never invented, never "TBC") and reported by craChecks().
// IP and MAC addresses stay out on purpose: this file leaves the company.
// ============================================================
import { v5 as uuidv5 } from 'uuid';
import type { AssemblyNode, AssemblyProject, HardwareItem } from '../types/machine';
import { findEntityById, type EntityDB } from './helpers';

const SERIAL_NAMESPACE = 'b0a4c5c2-6a1e-4c1c-9a53-2f0e7d6c1a16';

/** A placeholder is not a value: "TBC", "TBD", "n/a", "-", "25B-xxxx". */
export const known = (x: unknown): string => {
    const s = String(x ?? '').trim();
    return /\b(tbc|tbd|n\/a)\b|x{3,}|^[-?.]+$/i.test(s) ? '' : s;
};

// ─── Identifier for scanners: CPE 2.3 or package URL ────────
const splitCpe = (s: string): string[] => s.split(/(?<!\\):/);
const isCpe = (s: string): boolean => {
    const p = splitCpe(s);
    return p.length === 13 && p[0] === 'cpe' && p[1] === '2.3' && /^[aho]$/.test(p[2]) && p.slice(3).every(x => /^[^\s]+$/.test(x)) && !/^[*-]$/.test(p[3]) && !/^[*-]$/.test(p[4]);
};
const isPurl = (s: string): boolean => /^pkg:[a-z][a-z0-9.+-]*\/[^\s]+$/i.test(s);

export type IdKind = 'none' | 'invalid' | 'cpe' | 'purl';
export const idKind = (id: string | undefined): IdKind => {
    const s = (id || '').trim();
    return !s ? 'none' : isCpe(s) ? 'cpe' : isPurl(s) ? 'purl' : 'invalid';
};

const bareVersion = (v: string): string => v.trim().toLowerCase().replace(/^v\.?\s*(?=\d)/, '');
const cpeVersion = (v: string): string => bareVersion(v).replace(/\s+/g, '_').replace(/[^a-z0-9._-]/g, c => `\\${c}`);

/** A CPE without a version matches every version ever made: put the installed one in. */
function cpeFor(id: string, version: string): string {
    const p = splitCpe(id.trim());
    if (p[2] !== 'h' && version && /^[*-]$/.test(p[5])) p[5] = cpeVersion(version);
    return p.join(':');
}

/** The version written inside the identifier, when it differs from the installed one. */
function idVersionConflict(r: HardwareItem): string {
    const version = known(r.firmware), id = (r.softwareId || '').trim();
    if (!version) return '';
    let inside = '';
    if (idKind(id) === 'cpe') { const p = splitCpe(id); if (p[2] !== 'h' && !/^[*-]$/.test(p[5])) inside = p[5].replace(/\\/g, ''); }
    else if (idKind(id) === 'purl') { const m = id.split(/[?#]/)[0].match(/@([^@/]+)$/); if (m) { try { inside = decodeURIComponent(m[1]); } catch { inside = m[1]; } } }
    return inside && bareVersion(inside) !== bareVersion(version) ? inside : '';
}

// ─── What goes in ───────────────────────────────────────────
/** Rows with firmware or software that are part of the product (not motors and sensors, a service laptop, the customer's network). */
export const craRows = (a: AssemblyProject): HardwareItem[] =>
    (a.sbom || []).filter(r => !r.notInSbom && (r.quantity ?? 1) > 0);

const isSoftware = (r: HardwareItem) => r.type === 'Software';
const isService = (r: HardwareItem) => r.type === 'Service';
const nameOf = (r: HardwareItem) => (r.hardware || '').trim() || known(r.supplierCode) || 'Unnamed component';

/** Assembled blocks, how many times each is used, and which blocks each one contains. */
function assembledBlocks(a: AssemblyProject, db: EntityDB) {
    const blocks = new Map<string, { e: any; qty: number; uses: Set<string> }>();
    const roots = new Set<string>();
    const touch = (id: string, count: boolean) => {
        const e = findEntityById(db, id);
        if (!e) return undefined;
        const b = blocks.get(id) || { e, qty: 0, uses: new Set<string>() };
        if (count) b.qty++;
        blocks.set(id, b);
        return b;
    };
    const walk = (nodes: AssemblyNode[], parent?: string) => {
        for (const n of nodes) {
            const b = touch(n.refId, true);
            if (b) {
                if (parent) { if (parent !== n.refId) blocks.get(parent)!.uses.add(n.refId); } else roots.add(n.refId);
                // function blocks a block calls are assigned to it, not placed in the tree
                for (const id of (b.e.assignedFBs || []) as string[]) if (id !== n.refId && touch(id, false)) b.uses.add(id);
            }
            walk(n.children || [], b ? n.refId : parent);
        }
    };
    walk(a.tree || []);
    return { blocks, roots };
}

const prop = (name: string, value: string | number | undefined) => (value === undefined || value === '' ? [] : [{ name, value: String(value) }]);
const compact = <T extends Record<string, any>>(o: T): T => {
    const out: any = {};
    for (const k of Object.keys(o)) { const v = o[k]; if (v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)) out[k] = v; }
    return out;
};

/** ISO date-time in UTC, without milliseconds. */
const stamp = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** The machine's SBOM as a CycloneDX 1.6 object. Same content and time give the same file. */
export function buildCraSbom(a: AssemblyProject, db: EntityDB, now: Date): any {
    const machineRef = `machine:${a.id}`, plcRef = `plc-software:${a.id}`;
    const components: any[] = [], services: any[] = [];
    const deps = new Map<string, string[]>([[machineRef, []]]);
    const thirdParty: string[] = [];
    const onMachine = deps.get(machineRef)!;

    for (const r of craRows(a)) {
        const version = known(r.firmware), maker = known(r.manufacturer), id = (r.softwareId || '').trim();
        const kind = idKind(id), hwCpe = kind === 'cpe' && splitCpe(id)[2] === 'h';
        const ref = `item:${r.id}`;
        const org = maker ? { name: maker } : undefined;
        onMachine.push(ref);
        if (isService(r)) {
            services.push(compact({ 'bom-ref': ref, provider: org, name: nameOf(r), version }));
            deps.set(ref, []); thirdParty.push(ref);
            continue;
        }
        const identity = kind === 'cpe' ? { cpe: cpeFor(id, version) } : kind === 'purl' ? { purl: id } : {};
        const properties = [
            ...prop('cdx:device:quantity', r.quantity ?? 1),
            ...prop('cdx:device:sku', known(r.internalCode)),
            ...prop('ama:partNumber', known(r.supplierCode)),
            ...prop('ama:usedIn', r.sourceEntity),
        ];
        if (isSoftware(r)) {
            components.push(compact({ type: 'application', 'bom-ref': ref, manufacturer: org, name: nameOf(r), version, ...identity, properties }));
            deps.set(ref, []); thirdParty.push(ref);
            continue;
        }
        components.push(compact({ type: 'device', 'bom-ref': ref, manufacturer: org, name: nameOf(r), ...(hwCpe ? identity : {}), properties }));
        const hasFirmware = !!version || (kind !== 'none' && kind !== 'invalid' && !hwCpe);
        if (hasFirmware) {
            // vulnerabilities are published against the firmware, so it is a component of its own
            const fw = `firmware:${r.id}`;
            components.push(compact({ type: 'firmware', 'bom-ref': fw, manufacturer: org, name: `${nameOf(r)} firmware`, version, ...(hwCpe ? {} : identity) }));
            deps.set(ref, [fw]); deps.set(fw, []); thirdParty.push(fw);
        } else { deps.set(ref, []); thirdParty.push(ref); }
    }

    const { blocks, roots } = assembledBlocks(a, db);
    if (blocks.size) {
        components.push({ type: 'application', 'bom-ref': plcRef, name: `${a.name} PLC software`, version: a.version });
        onMachine.push(plcRef);
        deps.set(plcRef, [...roots].map(id => `block:${id}`));
        for (const [id, b] of blocks) {
            components.push(compact({
                type: 'library', 'bom-ref': `block:${id}`, name: b.e.name, version: known(b.e.currentVersion),
                properties: [...prop('ama:blockLevel', b.e.level), ...prop('ama:instances', b.qty || undefined)],
            }));
            deps.set(`block:${id}`, [...b.uses].map(x => `block:${x}`));
        }
    }

    const m = a.maker || {};
    const contact = known(m.email) ? [{ email: known(m.email) }] : [];
    const maker = compact({ name: known(m.name), url: known(m.url) ? [known(m.url)] : [], contact });
    const org = Object.keys(maker).length ? maker : undefined;
    const body = compact({
        metadata: compact({
            timestamp: stamp(now),
            tools: { components: [{ type: 'application', name: 'AMA - Automation Machine Architecture' }] },
            component: compact({ type: 'device', 'bom-ref': machineRef, manufacturer: org, name: a.name, version: a.version, description: a.description }),
            manufacturer: org,
        }),
        components,
        services,
        dependencies: [...deps].map(([ref, on]) => compact({ ref, dependsOn: on })),
        // nobody outside the supplier knows what is inside a third-party firmware: say so
        compositions: thirdParty.length ? [{ aggregate: 'unknown', dependencies: thirdParty }] : [],
    });
    return {
        $schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
        bomFormat: 'CycloneDX', specVersion: '1.6',
        serialNumber: `urn:uuid:${uuidv5(JSON.stringify(body), SERIAL_NAMESPACE)}`,
        version: 1,
        ...body,
    };
}

export const craSbomText = (a: AssemblyProject, db: EntityDB, now: Date): string => JSON.stringify(buildCraSbom(a, db, now), null, 2) + '\n';

// ─── Yes / no checks ────────────────────────────────────────
export interface CraCheck { id: string; question: string; yes: boolean; /** What makes the answer "no". */ missing: string[]; fix: string }

export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const validUrl = (s: string) => /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(s);

/** Is the SBOM complete enough to hand over and to watch? Every question has one answer. */
export function craChecks(a: AssemblyProject, db: EntityDB): CraCheck[] {
    const rows = craRows(a), parts = rows.filter(r => !isService(r)), m = a.maker || {};
    const lacking = (list: HardwareItem[], ok: (r: HardwareItem) => boolean, why?: (r: HardwareItem) => string) =>
        list.filter(r => !ok(r)).map(r => { const w = why?.(r); return w ? `${nameOf(r)}: ${w}` : nameOf(r); });
    const check = (id: string, question: string, missing: string[], fix: string): CraCheck => ({ id, question, yes: missing.length === 0, missing, fix });
    const watchable = (r: HardwareItem) => { const k = idKind(r.softwareId); return k === 'purl' || (k === 'cpe' && splitCpe(r.softwareId!.trim())[2] !== 'h'); };

    return [
        check('maker', 'Is the name of the machine manufacturer filled in?', known(m.name) ? [] : ['Manufacturer name'], 'Fill in "Manufacturer" above.'),
        check('contact', 'Is there a valid e-mail or website of the manufacturer?', validEmail(known(m.email)) || validUrl(known(m.url)) ? [] : ['E-mail or website'], 'Fill in "E-mail" or "Website" above. The website starts with https://.'),
        check('plc', 'Is the PLC software of the machine in the SBOM?', assembledBlocks(a, db).blocks.size ? [] : ['No block is assembled'], 'Assemble the machine from its blocks (Tree view).'),
        check('items', 'Is there at least one device or software item in the SBOM?', rows.length ? [] : ['The list is empty'], 'Add the devices and the software in the table below.'),
        check('supplier', 'Does every component have its manufacturer?', lacking(rows, r => !!known(r.manufacturer)), 'Edit the row and fill in the manufacturer. "TBC" does not count.'),
        check('code', 'Does every device have its complete part number?', lacking(parts.filter(r => !isSoftware(r)), r => !!known(r.supplierCode)), 'Edit the row and fill in the code printed on the device label. "TBC" and "xxxx" do not count.'),
        check('version', 'Does every component have the version installed on this machine?', lacking(parts, r => !!known(r.firmware)), 'Read the firmware or software version on the device and write it in "Version / FW". If the part has no firmware (motor, sensor, valve), edit the row and untick "Goes in the CRA SBOM".'),
        check('id', 'Does every component have a CPE or a purl?', lacking(parts, watchable, r => {
            const k = idKind(r.softwareId);
            return k === 'invalid' ? 'not a valid CPE 2.3 or purl' : k === 'cpe' ? 'this CPE is of the hardware, use the one of the firmware (cpe:2.3:o:…)' : '';
        }), 'Search the product on nvd.nist.gov/products/cpe/search and paste the CPE of its firmware. Without it, a scanner cannot find the vulnerabilities of this component.'),
        check('match', 'Is the version inside the CPE or purl the installed one?', lacking(parts, r => !idVersionConflict(r), r => `installed ${known(r.firmware)}, identifier says ${idVersionConflict(r)}`), 'Correct the version, or put * as the version in the CPE: AMA writes the installed one.'),
    ];
}

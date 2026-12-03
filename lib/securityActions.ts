// ============================================================
// AMA — Edits of zones, conduits and the 62443 checklist
// Everything is stored on the assembly (machine) or on the code base
// hardware; a change of a target level records who and when.
// ============================================================
import { useStore } from './store';
import { generateId } from './helpers';
import { effectiveZones, nextZoneColor } from './security';
import type { ChecklistAnswer, ConduitInfo, FRVector, HardwareItem, SecurityZone } from '../types/machine';

const today = () => new Date().toISOString().slice(0, 10);
const asm = () => useStore.getState().assembly;
const save = (u: Record<string, any>) => useStore.getState().updateAssemblyMeta(u as any);
const user = () => useStore.getState().activeUser || '';
const norm = (s?: string) => String(s || '').trim().toLowerCase();

/** A zone the SBOM only names ("auto:") becomes a real one the first time it is edited. */
function materialize(id: string): { zones: SecurityZone[]; zone: SecurityZone } {
    const a = asm();
    const all = effectiveZones(a);
    const z = all.find(x => x.id === id);
    if (!z) throw new Error('zone not found');
    const stored = [...(a.securityZones || [])];
    if (!id.startsWith('auto:')) return { zones: stored, zone: z };
    const real = { ...z, id: generateId() };
    // conduits recorded against the auto id move to the new one
    const conduits = (a.conduits || []).map(c => ({ ...c, key: c.key.split('|').map(k => (k === id ? real.id : k)).sort().join('|') }));
    save({ conduits });
    return { zones: [...stored, real], zone: real };
}

export function addZone(name: string): SecurityZone | null {
    const n = name.trim();
    if (!n) return null;
    const a = asm();
    const all = effectiveZones(a);
    if (all.some(z => norm(z.name) === norm(n))) return all.find(z => norm(z.name) === norm(n))!;
    const zone: SecurityZone = { id: generateId(), name: n, color: nextZoneColor(all) };
    save({ securityZones: [...(a.securityZones || []), zone] });
    return zone;
}

export function updateZone(id: string, patch: Partial<SecurityZone>) {
    const { zones, zone } = materialize(id);
    const a = asm();
    const next: SecurityZone = { ...zone, ...patch };
    if (patch.slt) { next.sltBy = user(); next.sltDate = today(); }
    const u: Record<string, any> = { securityZones: zones.map(z => (z.id === zone.id ? next : z)) };
    // renaming a zone renames it on every SBOM row that belongs to it
    if (patch.name !== undefined && norm(patch.name) !== norm(zone.name)) {
        u.sbom = (a.sbom || []).map(r => (norm(r.securityZone) === norm(zone.name) ? { ...r, securityZone: patch.name } : r));
    }
    save(u);
}

export function deleteZone(id: string) {
    const a = asm();
    const z = effectiveZones(a).find(x => x.id === id);
    if (!z) return;
    save({
        securityZones: (a.securityZones || []).filter(x => x.id !== id),
        sbom: (a.sbom || []).map(r => (norm(r.securityZone) === norm(z.name) ? { ...r, securityZone: '' } : r)),
        conduits: (a.conduits || []).filter(c => !c.key.split('|').includes(id)),
    });
}

export function setRowZone(rowId: string, zoneName: string) {
    const a = asm();
    save({ sbom: (a.sbom || []).map(r => (r.id === rowId ? { ...r, securityZone: zoneName } : r)) });
}

export function updateConduit(key: string, patch: Partial<ConduitInfo>) {
    const a = asm();
    const list = [...(a.conduits || [])];
    const i = list.findIndex(c => c.key === key);
    const prev = i >= 0 ? list[i] : { key };
    const next: ConduitInfo = { ...prev, ...patch, key };
    if (patch.slt) { next.sltBy = user(); next.sltDate = today(); }
    if (i >= 0) list[i] = next; else list.push(next);
    save({ conduits: list });
}

export function setAnswer(kind: 'answers' | 'machinery', id: string, patch: Partial<ChecklistAnswer>) {
    const a = asm();
    const sec = a.security || {};
    const map = { ...(sec[kind] || {}) };
    map[id] = { status: 'no', ...(map[id] || {}), ...patch, by: user(), date: today() };
    save({ security: { ...sec, [kind]: map } });
}

export function setSystemTarget(slt: FRVector | undefined, reason?: string) {
    const a = asm();
    save({ security: { ...(a.security || {}), systemSlt: slt, systemSltReason: reason ?? a.security?.systemSltReason } });
}

/** Capabilities (or certificate) of a networked device. */
export function setDeviceSec(rowId: string, patch: Partial<NonNullable<HardwareItem['sec']>>) {
    const a = asm();
    save({ sbom: (a.sbom || []).map(r => (r.id === rowId ? { ...r, sec: { ...(r.sec || {}), ...patch } } : r)) });
}

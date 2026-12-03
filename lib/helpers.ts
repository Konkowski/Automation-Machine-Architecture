// ============================================================
// AMA — Helper Utilities
// ============================================================
import { v4 as uuidv4 } from 'uuid';
import type {
    Unit, EquipmentModule, ControlModule, FunctionBlock,
    Variable, Alarm, IOSignal, DFMEAEntry, BlockBase,
    AssemblyProject, AssemblyNode
} from '../types/machine';
import { buildFds, fdsToMarkdown, type FdsOptions } from './fds';

/** Generate a unique ID */
export function generateId(): string {
    return uuidv4();
}

/** Project names go into filenames: strip characters Windows/macOS reject. */
export function safeFileName(name: string): string {
    return (name || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'project';
}

/** Calculate Risk Priority Number */
export function calculateRPN(s: number, o: number, d: number): number {
    return s * o * d;
}

// ─── Entity Lookup (flat DB) ────────────────────────────
export interface EntityDB {
    library: FunctionBlock[];
    units: Unit[];
    equipmentModules: EquipmentModule[];
    controlModules: ControlModule[];
}

export function findEntityById(db: EntityDB, id: string): BlockBase | null {
    return db.library.find(e => e.id === id)
        || db.units.find(e => e.id === id)
        || db.equipmentModules.find(e => e.id === id)
        || db.controlModules.find(e => e.id === id)
        || null;
}

// ─── Referential Integrity ──────────────────────────────

export interface EntityUsage {
    /** Entities whose assignedFBs/assignedEMs/assignedCMs reference the id */
    referencedBy: { id: string; name: string; level: BlockBase['level'] }[];
    /** Number of assembly tree nodes instantiating the id */
    assemblyCount: number;
}

/** Find every place an architecture entity is referenced before deleting it. */
export function findEntityUsages(id: string, db: EntityDB, assembly: AssemblyProject): EntityUsage {
    const referencedBy: EntityUsage['referencedBy'] = [];
    const all: BlockBase[] = [...db.units, ...db.equipmentModules, ...db.controlModules];
    for (const e of all) {
        const refs: string[] = [
            ...((e as any).assignedFBs || []),
            ...((e as any).assignedEMs || []),
            ...((e as any).assignedCMs || []),
        ];
        if (refs.includes(id)) referencedBy.push({ id: e.id, name: e.name, level: e.level });
    }

    let assemblyCount = 0;
    const walk = (nodes: AssemblyNode[]) => {
        for (const n of nodes) {
            if (n.refId === id) assemblyCount++;
            walk(n.children);
        }
    };
    walk(assembly.tree);

    return { referencedBy, assemblyCount };
}

// ─── Assembly Tree Helpers ──────────────────────────────

/** Resolve all entity refs in assembly tree */
function collectAssemblyEntities(tree: AssemblyNode[], db: EntityDB): BlockBase[] {
    const result: BlockBase[] = [];
    for (const node of tree) {
        const entity = findEntityById(db, node.refId);
        if (entity) result.push(entity);
        result.push(...collectAssemblyEntities(node.children, db));
    }
    return result;
}

/** Get breadcrumb for an assembly node */
export function getAssemblyBreadcrumb(tree: AssemblyNode[], asmNodeId: string, db: EntityDB): string[] {
    const path: string[] = [];
    const find = (nodes: AssemblyNode[], trail: string[]): boolean => {
        for (const n of nodes) {
            const entity = findEntityById(db, n.refId);
            const name = entity ? entity.name : n.refId;
            const current = [...trail, name];
            if (n.id === asmNodeId) {
                path.push(...current);
                return true;
            }
            if (find(n.children, current)) return true;
        }
        return false;
    };
    find(tree, []);
    return path;
}

/** Find assembly node by ID */
export function findAssemblyNode(tree: AssemblyNode[], asmNodeId: string): AssemblyNode | null {
    for (const n of tree) {
        if (n.id === asmNodeId) return n;
        const found = findAssemblyNode(n.children, asmNodeId);
        if (found) return found;
    }
    return null;
}

// ─── Flatten Functions (Assembly-based) ─────────────────

export function flattenVariablesFromAssembly(assembly: AssemblyProject, db: EntityDB): (Variable & { owner: string })[] {
    const entities = collectAssemblyEntities(assembly.tree, db);
    const result: (Variable & { owner: string })[] = [];
    for (const e of entities) {
        for (const v of e.variables) {
            result.push({ ...v, owner: e.name });
        }
    }
    return result;
}

export function flattenAlarmsFromAssembly(assembly: AssemblyProject, db: EntityDB): (Alarm & { owner: string })[] {
    const entities = collectAssemblyEntities(assembly.tree, db);
    const result: (Alarm & { owner: string })[] = [];
    for (const e of entities) {
        for (const a of e.alarms) {
            result.push({ ...a, owner: e.name });
        }
    }
    return result;
}

export function flattenIOFromAssembly(assembly: AssemblyProject, db: EntityDB): (IOSignal & { owner: string })[] {
    const entities = collectAssemblyEntities(assembly.tree, db);
    const result: (IOSignal & { owner: string })[] = [];
    for (const e of entities) {
        for (const io of e.io) {
            result.push({ ...io, owner: e.name });
        }
    }
    return result;
}

export function flattenDFMEAFromAssembly(assembly: AssemblyProject, db: EntityDB): (DFMEAEntry & { owner: string })[] {
    const entities = collectAssemblyEntities(assembly.tree, db);
    const result: (DFMEAEntry & { owner: string })[] = [];
    for (const e of entities) {
        for (const d of e.dfmea) {
            result.push({ ...d, owner: e.name });
        }
    }
    return result;
}

// ─── Architecture DB Flatten Functions ──────────────────

export function flattenVariables(db: EntityDB): (Variable & { owner: string })[] {
    const all: BlockBase[] = [...db.library, ...db.units, ...db.equipmentModules, ...db.controlModules];
    return all.flatMap(e => e.variables.map(v => ({ ...v, owner: e.name })));
}

export function flattenAlarms(db: EntityDB): (Alarm & { owner: string })[] {
    const all: BlockBase[] = [...db.library, ...db.units, ...db.equipmentModules, ...db.controlModules];
    return all.flatMap(e => e.alarms.map(a => ({ ...a, owner: e.name })));
}

export function flattenIO(db: EntityDB): (IOSignal & { owner: string })[] {
    const all: BlockBase[] = [...db.library, ...db.units, ...db.equipmentModules, ...db.controlModules];
    return all.flatMap(e => e.io.map(io => ({ ...io, owner: e.name })));
}

export function flattenDFMEA(db: EntityDB): (DFMEAEntry & { owner: string })[] {
    const all: BlockBase[] = [...db.library, ...db.units, ...db.equipmentModules, ...db.controlModules];
    return all.flatMap(e => e.dfmea.map(d => ({ ...d, owner: e.name })));
}

// ─── Entity Counting ───────────────────────────────────

export function countEntities(db: EntityDB) {
    const all: BlockBase[] = [...db.units, ...db.equipmentModules, ...db.controlModules];
    return {
        units: db.units.length,
        ems: db.equipmentModules.length,
        cms: db.controlModules.length,
        fbs: db.library.length,
        totalVariables: all.reduce((n, e) => n + e.variables.length, 0) + db.library.reduce((n, e) => n + e.variables.length, 0),
        totalAlarms: all.reduce((n, e) => n + e.alarms.length, 0) + db.library.reduce((n, e) => n + e.alarms.length, 0),
        totalIO: all.reduce((n, e) => n + e.io.length, 0) + db.library.reduce((n, e) => n + e.io.length, 0),
        totalDFMEA: all.reduce((n, e) => n + e.dfmea.length, 0) + db.library.reduce((n, e) => n + e.dfmea.length, 0),
    };
}

// ─── Code Generation: FB Calling ────────────────────────

/** Generate FB-calling Structured Text code for a CM/EM/UN based on assigned FBs */
export function generateFBCallingCode(entity: BlockBase, library: FunctionBlock[]): string {
    const assignedFBs = 'assignedFBs' in entity ? (entity as any).assignedFBs as string[] : [];
    if (assignedFBs.length === 0) return `// No Function Blocks assigned to ${entity.name}\n`;

    const lines: string[] = [
        `// ============================================`,
        `// Auto-generated FB Calling Code`,
        `// Entity: ${entity.name} (${entity.level})`,
        `// Generated: ${new Date().toISOString().split('T')[0]}`,
        `// ============================================`,
        ``,
        `// --- FB Instance Declarations ---`,
    ];

    // Collect all FB instances
    const instances: { instanceName: string; fbName: string; fb: FunctionBlock }[] = [];
    for (const fbId of assignedFBs) {
        const fb = library.find(f => f.id === fbId);
        if (!fb) continue;
        const instanceName = `fb${fb.name.replace(/^FB_/, '')}_${entity.name.replace(/^(UN_|EM_|CM_)/, '')}`;
        instances.push({ instanceName, fbName: fb.name, fb });
    }

    // Generate VAR declarations
    lines.push(`VAR`);
    for (const inst of instances) {
        lines.push(`    ${inst.instanceName} : ${inst.fbName};`);
    }
    lines.push(`END_VAR`);
    lines.push(``);
    lines.push(`// --- FB Calls ---`);

    // Generate FB calls
    for (const inst of instances) {
        const { instanceName, fb } = inst;
        const inputs = fb.variables.filter(v => v.scope === 'Input');
        const outputs = fb.variables.filter(v => v.scope === 'Output');

        const params: string[] = [];

        // Wire inputs: try matching entity variables by name
        for (const inp of inputs) {
            const matched = entity.variables.find(v =>
                v.name === inp.name ||
                v.name.toLowerCase().includes(inp.name.toLowerCase().replace('b', '').replace('r', ''))
            );
            const wiredValue = matched ? matched.name : `/* ${inp.name} */`;
            params.push(`${inp.name} := ${wiredValue}`);
        }

        // Wire outputs
        for (const out of outputs) {
            const matched = entity.variables.find(v =>
                v.name === out.name ||
                v.name.toLowerCase().includes(out.name.toLowerCase().replace('b', '').replace('r', ''))
            );
            const wiredValue = matched ? matched.name : `/* ${out.name} */`;
            params.push(`${out.name} => ${wiredValue}`);
        }

        if (params.length === 0) {
            // No parameters — simple call
            lines.push(`${instanceName}();`);
        } else if (params.length <= 3) {
            // Compact single-line call
            lines.push(`${instanceName}(${params.join(', ')});`);
        } else {
            // Multi-line for readability
            lines.push(`${instanceName}(`);
            for (let i = 0; i < params.length; i++) {
                const comma = i < params.length - 1 ? ',' : '';
                lines.push(`    ${params[i]}${comma}`);
            }
            lines.push(`);`);
        }
        lines.push(``);
    }

    return lines.join('\n');
}

// ─── FDS Generation (Assembly-based) ────────────────────

export function generateFDS(assembly: AssemblyProject, db: EntityDB, opt: FdsOptions = {}): string {
    // Markdown rendering of the FDS (see lib/fds.ts); kept with the project in Git
    return fdsToMarkdown(buildFds(assembly, db, opt));
}

// ─── Recent Activity Helper ─────────────────────────────

export interface RecentActivity {
    id: string;
    entityId: string;
    entityName: string;
    entityLevel: string;
    version: string;
    date: string;
    author: string;
    notes: string;
}

export function getRecentActivity(db: EntityDB, limit: number = 5): RecentActivity[] {
    const allEntities = [...db.library, ...db.units, ...db.equipmentModules, ...db.controlModules];
    const activities: RecentActivity[] = [];

    for (const e of allEntities) {
        if (e.revisions && e.revisions.length > 0) {
            for (const r of e.revisions) {
                activities.push({
                    id: `${e.id}-${r.version}`,
                    entityId: e.id,
                    entityName: e.name,
                    entityLevel: e.level,
                    version: r.version,
                    date: r.date,
                    author: r.author || 'Unknown',
                    notes: r.notes
                });
            }
        }
    }

    // Sort by date desc, then by version desc
    return activities
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, limit);
}

// ─── Assembly Helpers ────────────────────────────────────────

export interface AssemblyDFMEAEntry extends DFMEAEntry {
    context: string; // e.g. "Filler > Valve"
    entityId: string;
}

export function getAssemblyDFMEA(store: any): AssemblyDFMEAEntry[] {
    // Every failure of every block used on the machine: the blocks of the tree at
    // any level (UN, EM, CM and FB nodes) and the function blocks they are assigned.
    // A node whose block is missing does not hide the blocks under it.
    const entries: AssemblyDFMEAEntry[] = [];
    const lists: BlockBase[] = [...(store.units || []), ...(store.equipmentModules || []), ...(store.controlModules || []), ...(store.library || [])];
    const byId = new Map<string, BlockBase>(lists.map(e => [e.id, e]));
    const push = (e: BlockBase, context: string) => {
        for (const d of e.dfmea || []) {
            const s = Number(d.severity) || 0, o = Number(d.occurrence) || 0, det = Number(d.detection) || 0;
            const rpn = Number.isFinite(d.rpn) && d.rpn > 0 ? d.rpn : s * o * det;
            entries.push({ ...d, rpn, context, entityId: e.id });
        }
    };
    const traverse = (nodes: AssemblyNode[], path: string[]) => {
        for (const node of nodes || []) {
            const entity = byId.get(node.refId);
            const here = entity ? [...path, node.label || entity.name] : path;
            if (entity) {
                push(entity, here.join(' > '));
                for (const fbId of (entity as any).assignedFBs || []) {
                    const fb = byId.get(fbId);
                    if (fb && !(node.children || []).some(c => c.refId === fbId)) push(fb, [...here, fb.name].join(' > '));
                }
            }
            traverse(node.children || [], here);
        }
    };
    traverse(store.assembly?.tree || [], []);
    return entries.sort((a, b) => b.rpn - a.rpn);
}



// ─── Dashboard Analytics Helpers ────────────────────────

export function getMachineStructure(db: EntityDB) {
    return db.units.map(u => {
        // Find children (EMs/CMs) that belong to this unit (if we had a hierarchy field, but currently it's flat/assignedFBs).
        // Wait, the current model doesn't explicitly link UN -> EM -> CM in a tree structure in the DB types, 
        // EXCEPT via the Assembly Tree or if we infer it from naming conventions or if we just list them.
        // However, the prompt implies "description of the UN and the derivations". 
        // Let's return the Unit details and maybe a count of assigned FBs as a proxy for complexity.
        return {
            id: u.id,
            name: u.name,
            description: u.description || 'No description',
            assignedFBs: (u as any).assignedFBs?.length || 0,
            ioCount: u.io.length
        };
    });
}

export function getComponentUsage(db: EntityDB) {
    const usage: Record<string, number> = {};
    const allEntities = [...db.units, ...db.equipmentModules, ...db.controlModules]; // FBs don't use FBs in this starter model usually, but UN/EM/CM do.

    for (const e of allEntities) {
        const assigned: string[] = (e as any).assignedFBs || [];
        for (const fbId of assigned) {
            const fb = db.library.find(f => f.id === fbId);
            if (fb) {
                usage[fb.name] = (usage[fb.name] || 0) + 1;
            }
        }
    }

    // Convert to sorted array
    return Object.entries(usage)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
}

export function getIOSummary(db: EntityDB) {
    const summary = { DI: 0, DO: 0, AI: 0, AO: 0 };
    const allEntities = [...db.library, ...db.units, ...db.equipmentModules, ...db.controlModules];

    for (const e of allEntities) {
        for (const io of e.io) {
            if (io.signalType in summary) {
                summary[io.signalType as keyof typeof summary]++;
            }
        }
    }
    return summary;
}

// ─── Empty Block Creator ────────────────────────────────

export function createEmptyBlock(level: 'UN' | 'EM' | 'CM' | 'FB', name: string, author: string = ''): any {
    const base = {
        id: generateId(),
        name,
        description: '',
        category: 'Other' as const,
        level,
        variables: [],
        alarms: [],
        io: [],
        dfmea: [],
        revisions: [{ version: '1.0', date: new Date().toISOString().split('T')[0], author, notes: 'Created' }],
        code: '',
        currentVersion: '1.0',
        lastModifiedBy: author,
        status: 'Draft' as const,
    };

    if (level === 'UN') {
        return { ...base, assignedFBs: [], assignedEMs: [], checklist: [], devTimes: { plcHours: 0, hmiHours: 0, commissioningHours: 0 } };
    }
    if (level === 'EM') {
        return { ...base, assignedFBs: [], assignedCMs: [], checklist: [], devTimes: { plcHours: 0, hmiHours: 0, commissioningHours: 0 } };
    }
    if (level === 'CM') {
        return { ...base, assignedFBs: [], checklist: [], devTimes: { plcHours: 0, hmiHours: 0, commissioningHours: 0 } };
    }
    return base;
}


// ============================================================
// AMA — GAMP 5 / GxP switch
//
// GAMP is only for machines that work under GxP rules (pharma, medical,
// part of cosmetics and food). Each machine and each code base says yes
// or no. With "no" the GAMP fields and the GAMP chapters of the FDS are
// hidden; what was already filled in stays in the file.
// Pure functions: no store, no UI.
// ============================================================
import type { AssemblyProject, BlockBase, CodebaseInfo } from '../types/machine';

const filled = (...v: unknown[]) => v.some(x => (typeof x === 'string' ? x.trim() !== '' : x !== undefined && x !== null));

/** GAMP data of the machine itself. Document number, customer, URS, approvals and revisions belong to every FDS, so they do not count. */
export const hasMachineGampData = (a?: Pick<AssemblyProject, 'gamp'> | null): boolean =>
    filled(a?.gamp?.gxpAssessment, a?.gamp?.systemCategory, a?.gamp?.riskApproach);

/** GAMP data of the blocks. The URS reference does not count: it is used without GAMP too. */
export const hasBlockGampData = (blocks: Pick<BlockBase, 'gamp'>[]): boolean =>
    blocks.some(b => filled(b.gamp?.category, b.gamp?.gxp, b.gamp?.dataIntegrity));

/** Is GAMP used on this machine? A file from before the switch counts as "yes" when GAMP data was filled in. */
export const machineUsesGamp = (a?: Pick<AssemblyProject, 'gamp'> | null): boolean =>
    a?.gamp?.enabled ?? hasMachineGampData(a);

/** Is GAMP shown in the workspace that is open? */
export const workspaceUsesGamp = (s: { workspaceKind: 'codebase' | 'machine'; codebase: CodebaseInfo | null; assembly: AssemblyProject }): boolean =>
    s.workspaceKind === 'codebase' ? !!s.codebase?.gamp : machineUsesGamp(s.assembly);

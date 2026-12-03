// ============================================================
// AMA — Approve (or withdraw) a machine-specific change
// Asks who and why; the approval is kept on the machine project.
// ============================================================
import { useStore } from './store';

/** Asks for the reason (and the name if no user is set). Returns false when cancelled. */
export function approveDeviation(key: string, hash: string, what: string): boolean {
    const st = useStore.getState();
    let by = st.activeUser || '';
    if (!by) {
        by = (prompt('Your name (it is recorded with the approval):') || '').trim();
        if (!by) return false;
    }
    const reason = (prompt(`Approve the change "${what}"?\nReason / reference (customer request, change order, risk assessment…):`) || '').trim();
    if (!reason) return false;
    const approvals = { ...(st.assembly.approvals || {}), [key]: { hash, by, date: new Date().toISOString().slice(0, 10), reason } };
    st.updateAssemblyMeta({ approvals } as any);
    return true;
}

export function withdrawApproval(key: string) {
    const st = useStore.getState();
    const approvals = { ...(st.assembly.approvals || {}) };
    delete approvals[key];
    st.updateAssemblyMeta({ approvals } as any);
}

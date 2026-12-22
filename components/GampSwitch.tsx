// ============================================================
// AMA — "Does this ... need GAMP 5?" Yes / No, with what each answer does
// ============================================================
import React from 'react';

interface Props {
    question: string;
    value: boolean;
    onChange: (on: boolean) => void;
    whenOn: string;
    whenOff: string;
    /** GAMP data already filled in: said when the answer is No, so nobody thinks it is lost. */
    hasData?: boolean;
}

export const GampSwitch: React.FC<Props> = ({ question, value, onChange, whenOn, whenOff, hasData }) => (
    <div className="gamp-switch">
        <div className="gamp-switch-row">
            <strong id="gamp-question">{question}</strong>
            <div className="mode-switch" role="radiogroup" aria-labelledby="gamp-question">
                <button type="button" role="radio" aria-checked={value} className={value ? 'active' : ''} onClick={() => onChange(true)}>Yes</button>
                <button type="button" role="radio" aria-checked={!value} className={!value ? 'active' : ''} onClick={() => onChange(false)}>No</button>
            </div>
        </div>
        <p className="gamp-switch-hint">Answer Yes only if the customer works under GxP rules (pharmaceutical, medical devices) or asks for GAMP in writing.</p>
        <p className="gamp-switch-state">{value ? whenOn : whenOff}{!value && hasData ? ' The GAMP data already filled in is kept and comes back if you answer Yes.' : ''}</p>
    </div>
);

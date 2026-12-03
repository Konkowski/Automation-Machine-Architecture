// ============================================================
// AMA — Text field that keeps what you type
// Shows the stored value, lets you type freely and saves on blur or Enter.
// It also saves when the field disappears before it lost focus (the
// panel closed, the selection changed, Enter closed the row), which is
// what made edits vanish with the old defaultValue + onBlur fields.
// When the stored value changes elsewhere, the field follows it.
// ============================================================
import React, { useEffect, useRef, useState } from 'react';

type Base = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'onBlur'>;

export interface CommitInputProps extends Base {
    value: string | number | undefined | null;
    /** Called with the typed text, only when it differs from the stored value. */
    onCommit: (text: string) => void;
    /** Escape puts the stored value back. Default true. */
    revertOnEscape?: boolean;
}

export const CommitInput: React.FC<CommitInputProps> = ({ value, onCommit, revertOnEscape = true, onKeyDown, ...rest }) => {
    const stored = value === undefined || value === null ? '' : String(value);
    const [text, setText] = useState(stored);
    const [sync, setSync] = useState(0);
    const dirty = useRef(false);
    const textRef = useRef(text);
    const storedRef = useRef(stored);
    const commitRef = useRef(onCommit);
    textRef.current = text;
    storedRef.current = stored;
    commitRef.current = onCommit;

    // follow the stored value (also after a commit the store refused, e.g. a locked block)
    useEffect(() => {
        if (!dirty.current) setText(stored);
    }, [stored, sync]);

    const commit = () => {
        if (!dirty.current) return;
        dirty.current = false;
        if (textRef.current !== storedRef.current) commitRef.current(textRef.current);
        setSync(n => n + 1);
    };

    // the field is going away while still holding unsaved text: save it
    useEffect(() => () => { commit(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <input
            {...rest}
            value={text}
            onChange={e => { dirty.current = true; setText(e.target.value); }}
            onBlur={commit}
            onKeyDown={e => {
                if (e.key === 'Enter') commit();
                else if (e.key === 'Escape' && revertOnEscape) { dirty.current = false; setText(storedRef.current); }
                onKeyDown?.(e);
            }}
        />
    );
};

// crewmap — EscalationBadge.
//
// Visual marker on PM nodes whose project has a non-empty escalation.txt or
// breach-handoff.json. Rendered absolutely in the corner of the BaseNode.

import { AlertTriangle } from 'lucide-react';

interface Props {
  kind?: 'escalation' | 'breach';
}

export function EscalationBadge({ kind = 'escalation' }: Props) {
  return (
    <span
      title={kind === 'breach' ? 'breach-handoff present' : 'escalation pending'}
      style={{
        position: 'absolute',
        top: -6,
        right: -6,
        background: kind === 'breach' ? '#a86e6e' : '#d9a560',
        color: '#1d1c1a',
        width: 18,
        height: 18,
        borderRadius: 9,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1.5px solid var(--cc-bg, #1d1c1a)',
        zIndex: 5,
      }}
    >
      <AlertTriangle size={11} strokeWidth={2.5} />
    </span>
  );
}

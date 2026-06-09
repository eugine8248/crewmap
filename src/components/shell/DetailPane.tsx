// crewmap — DetailPane (right).
//
// v0.4: between the header and the tabs, render the DispatchActions row for
// PM nodes. Non-PM nodes don't get the action row (dispatch / pause / kill
// are PM-level concepts).

import { useNode } from '../../hooks/useNodes';
import { useSelection } from '../../hooks/useSelection';
import { DetailHeader } from './DetailHeader';
import { DetailTabs } from './DetailTabs';
import { DetailFooter } from './DetailFooter';
import { DispatchActions } from './DispatchActions';
import { ActivityTimeline } from './ActivityTimeline';
import { useCanvasStore } from '../../store/canvas';

export function DetailPane() {
  const selectedId = useSelection((s) => s.selectedId);
  const clear = useSelection((s) => s.clear);
  const detailOpen = useCanvasStore((s) => s.detailPaneOpen);

  const node = useNode(selectedId);

  if (!detailOpen) return null;

  return (
    <div
      className="flex flex-col border-l border-border-soft"
      style={{ width: 340, background: 'var(--cc-panel, #252420)' }}
    >
      {!node ? (
        <div className="flex-1 flex items-center justify-center p-6 text-text-muted text-xs italic text-center">
          Select a node to view its details.
        </div>
      ) : (
        <>
          <DetailHeader node={node} onClose={clear} />
          {node.type === 'pm' && <DispatchActions node={node} />}
          <DetailTabs node={node} />
          {(node.type === 'pm' || node.type === 'specialist') && (
            <ActivityTimeline node={node} />
          )}
          <DetailFooter node={node} />
        </>
      )}
    </div>
  );
}

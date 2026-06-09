// crewmap — DetailFooter: Open in editor · Reveal in explorer.

import { ExternalLink, FolderOpen } from 'lucide-react';
import type { Node } from '../../lib/schemas';
import { shell } from '../../lib/shell';

interface Props {
  node: Node;
}

export function DetailFooter({ node }: Props) {
  if (!node.filePath) return null;
  return (
    <div className="flex gap-1 px-2 py-1.5 border-t border-border-soft">
      <button
        type="button"
        onClick={() => shell.os.openInEditor(node.id).catch((e) => console.error(e))}
        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1 text-xs text-text hover:bg-border-soft rounded"
        title="Open in default editor"
      >
        <ExternalLink size={12} />
        Open in editor
      </button>
      <button
        type="button"
        onClick={() => shell.os.revealInExplorer(node.id).catch((e) => console.error(e))}
        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1 text-xs text-text hover:bg-border-soft rounded"
        title="Reveal in file explorer"
      >
        <FolderOpen size={12} />
        Reveal
      </button>
    </div>
  );
}

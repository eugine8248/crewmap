// crewmap — DetailTabs: Info / Preview / Relations.

import { useEffect, useState } from 'react';
import type { Node, Edge } from '../../lib/schemas';
import { shell } from '../../lib/shell';
import { useEdgesStore } from '../../store/edges';
import { useNodesStore } from '../../store/nodes';
import clsx from 'clsx';

interface Props {
  node: Node;
}

type Tab = 'info' | 'preview' | 'relations';

export function DetailTabs({ node }: Props) {
  const [tab, setTab] = useState<Tab>('info');

  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      <div className="flex border-b border-border-soft text-xs">
        <TabBtn active={tab === 'info'} onClick={() => setTab('info')}>Info</TabBtn>
        <TabBtn active={tab === 'preview'} onClick={() => setTab('preview')}>Preview</TabBtn>
        <TabBtn active={tab === 'relations'} onClick={() => setTab('relations')}>Relations</TabBtn>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2 text-xs">
        {tab === 'info' && <InfoTab node={node} />}
        {tab === 'preview' && <PreviewTab node={node} />}
        {tab === 'relations' && <RelationsTab node={node} />}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex-1 py-1.5 hover:bg-border-soft',
        active && 'border-b-2 border-accent text-text',
        !active && 'text-text-muted',
      )}
    >
      {children}
    </button>
  );
}

function InfoTab({ node }: { node: Node }) {
  const fm = node.frontmatter as Record<string, unknown> | null;
  const entries = fm && typeof fm === 'object' && !Array.isArray(fm)
    ? Object.entries(fm).filter(([k]) => !k.startsWith('_'))
    : [];

  return (
    <dl className="space-y-1.5">
      <Row k="id" v={node.id} mono />
      {node.filePath && <Row k="path" v={node.filePath} mono />}
      {node.category && <Row k="category" v={node.category} />}
      {node.type !== 'category' && node.type !== 'spec' && <Row k="status" v={node.status} />}
      {node.lastRunAt && <Row k="last run" v={node.lastRunAt} />}
      {entries.length > 0 && (
        <>
          <div className="pt-2 text-[10px] uppercase tracking-wider text-text-muted">Frontmatter</div>
          {entries.map(([k, v]) => (
            <Row key={k} k={k} v={typeof v === 'string' ? v : JSON.stringify(v)} />
          ))}
        </>
      )}
    </dl>
  );
}

function Row({ k, v, mono = false }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex gap-2 items-start">
      <dt className="text-text-muted text-[10px] uppercase tracking-wider min-w-[80px]">{k}</dt>
      <dd className={clsx('text-text break-all flex-1', mono && 'font-mono text-[10px]')}>{v}</dd>
    </div>
  );
}

function PreviewTab({ node }: { node: Node }) {
  const [body, setBody] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!node.filePath || node.type === 'category') {
      setBody(null);
      setErr('no body available');
      return;
    }
    setBody(null);
    setErr(null);
    shell.nodes.getBody(node.id).then(setBody).catch((e) => setErr(String(e)));
  }, [node.id, node.filePath, node.type]);

  if (err) return <div className="text-text-muted italic">{err}</div>;
  if (body === null) return <div className="text-text-muted italic">Loading…</div>;

  return (
    <pre className="whitespace-pre-wrap text-[11px] text-text font-mono">{body}</pre>
  );
}

function RelationsTab({ node }: { node: Node }) {
  const edgeById = useEdgesStore((s) => s.byId);
  const edgeIds = useEdgesStore((s) => s.ids);
  const nodeById = useNodesStore((s) => s.byId);

  const incoming: Edge[] = [];
  const outgoing: Edge[] = [];
  for (const id of edgeIds) {
    const e = edgeById[id];
    if (!e) continue;
    if (e.sourceId === node.id) outgoing.push(e);
    if (e.targetId === node.id) incoming.push(e);
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1">
          Incoming ({incoming.length})
        </div>
        {incoming.length === 0 ? (
          <div className="text-text-muted italic">none</div>
        ) : (
          incoming.map((e) => (
            <div key={e.id} className="text-text">
              <span className="text-text-muted text-[10px] mr-1">[{e.type}]</span>
              {nodeById[e.sourceId]?.name ?? e.sourceId}
            </div>
          ))
        )}
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1">
          Outgoing ({outgoing.length})
        </div>
        {outgoing.length === 0 ? (
          <div className="text-text-muted italic">none</div>
        ) : (
          outgoing.map((e) => (
            <div key={e.id} className="text-text">
              <span className="text-text-muted text-[10px] mr-1">[{e.type}]</span>
              {nodeById[e.targetId]?.name ?? e.targetId}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// crewmap — Sidebar (left).

import { useState } from 'react';
import { SidebarFilter } from './SidebarFilter';
import { SidebarTree } from './SidebarTree';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCanvasStore } from '../../store/canvas';

export function Sidebar() {
  const collapsed = useCanvasStore((s) => s.sidebarCollapsed);
  const setCollapsed = useCanvasStore((s) => s.setSidebarCollapsed);
  const [filter, setFilter] = useState('');

  if (collapsed) {
    return (
      <div
        className="flex items-start pt-2 px-1 border-r border-border-soft"
        style={{ width: 24, background: 'var(--cc-panel, #252420)' }}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="text-text-muted hover:text-text p-1"
          title="Expand sidebar"
        >
          <ChevronRight size={12} />
        </button>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col border-r border-border-soft"
      style={{ width: 280, background: 'var(--cc-panel, #252420)' }}
    >
      <div className="flex items-center justify-between px-2 pt-2">
        <span className="text-[10px] uppercase tracking-wider text-text-muted">Outline</span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="text-text-muted hover:text-text p-0.5"
          title="Collapse sidebar"
        >
          <ChevronLeft size={12} />
        </button>
      </div>
      <SidebarFilter value={filter} onChange={setFilter} />
      <SidebarTree filter={filter} />
    </div>
  );
}

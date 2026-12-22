import type { ReactNode } from 'react';

interface WindowProps {
  title: string;
  label: string;
  className?: string;
  active?: boolean;
  children: ReactNode;
}

/** 90년대 데스크톱 창 프레임. 제목 표시줄의 버튼은 장식이다. */
export function Window({ title, label, className = '', active = true, children }: WindowProps) {
  return (
    <section
      className={`window ${active ? '' : 'window--idle'} ${className}`.trim()}
      aria-label={label}
    >
      <div className="titlebar">
        <span className="titlebar-icon" aria-hidden="true" />
        <span className="titlebar-text">{title}</span>
        <span className="titlebar-ctl" aria-hidden="true">
          <i className="ctl ctl--min" />
          <i className="ctl ctl--max" />
          <i className="ctl ctl--close" />
        </span>
      </div>
      <div className="window-body">{children}</div>
    </section>
  );
}

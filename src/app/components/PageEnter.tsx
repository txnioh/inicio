import type { ReactNode } from 'react';

// The page arrives behind the liquid-glass wave (see usePageNavigation), so its content has no
// entrance of its own.
export default function PageEnter({ children, className }: { children: ReactNode; className: string; skipAnimation?: boolean }) {
  return <div className={className}>{children}</div>;
}

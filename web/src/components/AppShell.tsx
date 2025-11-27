import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AppShellProps {
  children: ReactNode;
}

export const AppShell = ({ children }: AppShellProps) => (
  <div className="app-shell">
    <header className="app-shell__header">
      <Link to="/" className="brand">
        Real-Time Collaborative Editor
      </Link>
      <nav>
        <Link to="/">Documents</Link>
      </nav>
    </header>
    <main className="app-shell__content">{children}</main>
  </div>
);


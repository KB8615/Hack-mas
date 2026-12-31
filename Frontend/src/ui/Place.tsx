import type { ReactNode } from 'react';
import { Say, Wick, type Mood } from './bits';

/** Every room: dusk and hills behind, a tablecloth in front, and Wick standing on its edge with something to say. */
export function Place({ title, says, mood = 'idle', cloth = 'coral', children, live }: { title: ReactNode; says?: ReactNode; mood?: Mood; cloth?: 'coral' | 'lilac'; children: ReactNode; live?: boolean }) {
  return (
    <main id="main" tabIndex={-1} className="place">
      <div className="horizon">
        <div className="wrap horizon-in">
          <h1>{title}</h1>
          <div className="host">{says && <Say live={live}>{says}</Say>}<Wick mood={mood} size={150} /></div>
        </div>
      </div>
      <div className={`table table-${cloth}`}><div className="wrap">{children}</div></div>
    </main>
  );
}

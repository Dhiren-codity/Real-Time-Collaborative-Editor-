import { useMemo } from 'react';
import type { OperationEntry } from '../types/operations';

type ConflictDebuggerProps = {
  history: OperationEntry[];
  replayIndex: number | null;
  replayPreview: string | null;
  isPlaying: boolean;
  onSelectIndex: (index: number) => void;
  onTogglePlay: () => void;
  onApplyState: (entryId: string) => void;
};

const formatTime = (timestamp: number): string => {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(timestamp);
};

export const ConflictDebugger = ({
  history,
  replayIndex,
  replayPreview,
  isPlaying,
  onSelectIndex,
  onTogglePlay,
  onApplyState,
}: ConflictDebuggerProps) => {
  const hasConflicts = useMemo(
    () => history.some((entry) => entry.conflictsWith.length > 0),
    [history],
  );

  const activeIndex = replayIndex ?? (history.length ? history.length - 1 : 0);

  return (
    <aside className="conflict-panel">
      <header className="conflict-panel__header">
        <div>
          <h3>Operation History</h3>
          <p>
            {history.length} {history.length === 1 ? 'event' : 'events'} tracked
          </p>
        </div>
        <button
          type="button"
          className="conflict-panel__play"
          onClick={onTogglePlay}
          disabled={history.length === 0}
        >
          {isPlaying ? 'Pause replay' : 'Replay edits'}
        </button>
      </header>

      {history.length === 0 ? (
        <p className="conflict-panel__empty">Waiting for collaborative edits…</p>
      ) : (
        <>
          <div className="replay-controls">
            <label htmlFor="timeline-range">Time travel</label>
            <input
              id="timeline-range"
              type="range"
              min={0}
              max={Math.max(history.length - 1, 0)}
              value={activeIndex}
              onChange={(event) => onSelectIndex(Number(event.target.value))}
            />
            <span className="replay-controls__timestamp">
              {formatTime(history[activeIndex]?.timestamp ?? Date.now())}
            </span>
          </div>

          <div className="replay-preview">
            <strong>Preview snapshot</strong>
            <p>{replayPreview ?? 'Select a point on the timeline to preview content.'}</p>
          </div>

          {hasConflicts && (
            <div className="conflict-panel__notice">
              Conflicts detected. Select an operation and apply its state to resolve divergence.
            </div>
          )}

          <ul className="operation-list">
            {history.map((entry, index) => {
              const isActive = index === activeIndex;
              const isConflict = entry.conflictsWith.length > 0;
              return (
                <li
                  key={entry.id}
                  className={[
                    'operation-item',
                    isActive ? 'operation-item--active' : '',
                    isConflict ? 'operation-item--conflict' : '',
                  ].join(' ')}
                >
                  <div className="operation-item__meta">
                    <span className="operation-item__actor">{entry.actor}</span>
                    <span className="operation-item__kind">{entry.kind}</span>
                    <span>{formatTime(entry.timestamp)}</span>
                  </div>
                  <p className="operation-item__summary">{entry.summary}</p>
                  {entry.diff && (
                    <p className="operation-item__diff">
                      <span className="diff-removed">{entry.diff.removedText || '∅'}</span> →{' '}
                      <span className="diff-added">{entry.diff.addedText || '∅'}</span>
                    </p>
                  )}
                  {entry.resolutionOf && (
                    <p className="operation-item__resolution">
                      Resolution of {entry.resolutionOf.slice(0, 6)}…
                    </p>
                  )}
                  <div className="operation-item__actions">
                    <button type="button" onClick={() => onSelectIndex(index)}>
                      Inspect
                    </button>
                    {isConflict && (
                      <button type="button" onClick={() => onApplyState(entry.id)}>
                        Apply state
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </aside>
  );
};



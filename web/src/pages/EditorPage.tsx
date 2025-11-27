import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { DocumentsApi } from '../api/documents';
import type { DocumentRecord } from '../api/documents';
import { env } from '../config/env';
import { AppShell } from '../components/AppShell';
import { ConflictDebugger } from '../components/ConflictDebugger';
import type { OperationDiff, OperationEntry, OperationKind } from '../types/operations';

interface Collaborator {
  name: string;
  color: string;
}

const adjectives = ['brave', 'calm', 'eager', 'bright', 'mighty', 'noble'];
const nouns = ['otter', 'lynx', 'falcon', 'panda', 'orca', 'tiger'];

const randomIdentity = (): Collaborator => {
  const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const color = `hsl(${Math.floor(Math.random() * 360)}, 80%, 60%)`;
  return { name: `${adjective}-${noun}`, color };
};

const getIdentity = (): Collaborator => {
  if (typeof window === 'undefined') {
    return randomIdentity();
  }
  const stored = window.localStorage.getItem('collab-user');
  if (stored) {
    try {
      return JSON.parse(stored) as Collaborator;
    } catch {
      // ignore
    }
  }
  const identity = randomIdentity();
  window.localStorage.setItem('collab-user', JSON.stringify(identity));
  return identity;
};

export const EditorPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const identity = useMemo(getIdentity, []);
  const [provider, setProvider] = useState<WebsocketProvider | null>(null);
  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [collabDoc, setCollabDoc] = useState<Y.Doc | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'disconnected'
  >('connecting');
  const [peers, setPeers] = useState<Collaborator[]>([]);
  const [title, setTitle] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operationHistory, setOperationHistory] = useState<OperationEntry[]>([]);
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState(false);
  const textSnapshotRef = useRef('');
  const resolvingEntryRef = useRef<string | null>(null);

  useEffect(() => {
    if (!id) {
      setError('Document id missing');
      return;
    }
    const load = async () => {
      try {
        setLoadingDoc(true);
        const document = await DocumentsApi.get(id);
        setDoc(document);
        setTitle(document.title);
      } catch {
        setError('Document not found');
      } finally {
        setLoadingDoc(false);
      }
    };
    load();
  }, [id]);

  useEffect(() => {
    if (!id) {
      return;
    }
    const ydoc = new Y.Doc();
    setCollabDoc(ydoc);
    setConnectionStatus('connecting');
    const wsProvider = new WebsocketProvider(env.wsUrl, id, ydoc);
    wsProvider.awareness.setLocalStateField('user', identity);
    wsProvider.on('status', ({ status }) => {
      setConnectionStatus(status === 'connected' ? 'connected' : 'disconnected');
    });
    const awareness = wsProvider.awareness;
    const handlePeers = () => {
      const states: Collaborator[] = [];
      awareness.getStates().forEach((state) => {
        if (state.user) {
          states.push(state.user as Collaborator);
        }
      });
      setPeers(states);
    };
    awareness.on('change', handlePeers);
    handlePeers();
    setProvider(wsProvider);

    return () => {
      awareness.off('change', handlePeers);
      setCollabDoc(null);
      wsProvider.destroy();
      ydoc.destroy();
    };
  }, [id, identity]);

  useEffect(() => {
    setOperationHistory([]);
    setReplayIndex(null);
    setIsPlayingTimeline(false);
    textSnapshotRef.current = '';
  }, [id]);

  const editorOptions = useMemo(() => {
    if (!provider || !collabDoc) {
      return {
        extensions: [StarterKit.configure()],
        editable: false,
      };
    }
    return {
      extensions: [
        StarterKit.configure(),
        Collaboration.configure({ document: collabDoc }),
        CollaborationCursor.configure({
          provider,
          user: identity,
        }),
      ],
      autofocus: 'end' as const,
    };
  }, [provider, collabDoc, identity]);

  const editor = useEditor(editorOptions, [editorOptions]);

  useEffect(() => {
    if (editor) {
      textSnapshotRef.current = editor.getText();
    }
  }, [editor]);

  useEffect(() => {
    if (!collabDoc || !editor) {
      return;
    }

    const handleUpdate = (_update: Uint8Array, _origin: unknown, _doc: Y.Doc, transaction: Y.Transaction) => {
      const snapshotText = editor.getText();
      const snapshotJson = editor.getJSON();
      const previousText = textSnapshotRef.current ?? '';
      const diff = computeDiff(previousText, snapshotText);
      const isResolution = resolvingEntryRef.current !== null;
      const entry: OperationEntry = {
        id: uniqueId(),
        timestamp: Date.now(),
        actor: transaction.local ? 'local' : 'remote',
        kind: isResolution ? 'resolution' : determineKind(diff),
        summary: summarizeOperation(diff, transaction.local ? 'Local' : 'Remote', isResolution),
        snapshotText,
        snapshotJson,
        diff,
        conflictsWith: [],
        resolutionOf: resolvingEntryRef.current ?? undefined,
      };
      resolvingEntryRef.current = null;
      textSnapshotRef.current = snapshotText;
      setOperationHistory((prev) => {
        const appended = [...prev, entry];
        const trimmed =
          appended.length > MAX_HISTORY ? appended.slice(appended.length - MAX_HISTORY) : appended;
        return flagConflicts(trimmed);
      });
    };

    collabDoc.on('updateV2', handleUpdate);
    return () => {
      collabDoc.off('updateV2', handleUpdate);
    };
  }, [collabDoc, editor]);

  useEffect(() => {
    if (!operationHistory.length) {
      setReplayIndex(null);
      setIsPlayingTimeline(false);
      return;
    }
    setReplayIndex((current) => {
      if (current === null) {
        return operationHistory.length - 1;
      }
      return Math.min(current, operationHistory.length - 1);
    });
  }, [operationHistory.length]);

  useEffect(() => {
    if (!isPlayingTimeline || operationHistory.length === 0) {
      return;
    }
    const interval = setInterval(() => {
      setReplayIndex((current) => {
        if (current === null) {
          return 0;
        }
        if (current >= operationHistory.length - 1) {
          setIsPlayingTimeline(false);
          return operationHistory.length - 1;
        }
        return current + 1;
      });
    }, 1200);
    return () => clearInterval(interval);
  }, [isPlayingTimeline, operationHistory.length]);

  const replayPreview = useMemo(() => {
    if (replayIndex === null) {
      return null;
    }
    return operationHistory[replayIndex]?.snapshotText ?? null;
  }, [operationHistory, replayIndex]);

  const handleTitleBlur = useCallback(async () => {
    if (!doc || title.trim() === doc.title.trim()) {
      return;
    }
    try {
      setSavingTitle(true);
      const updated = await DocumentsApi.rename(doc.id, title.trim());
      setDoc(updated);
    } catch {
      setError('Unable to rename document');
    } finally {
      setSavingTitle(false);
    }
  }, [doc, title]);

  const handleTimelineIndex = useCallback((index: number) => {
    setIsPlayingTimeline(false);
    setReplayIndex(index);
  }, []);

  const handleToggleReplay = useCallback(() => {
    if (!operationHistory.length) {
      return;
    }
    setIsPlayingTimeline((current) => {
      if (!current && replayIndex === null) {
        setReplayIndex(0);
      }
      return !current;
    });
  }, [operationHistory.length, replayIndex]);

  const handleApplyState = useCallback(
    (entryId: string) => {
      if (!editor) {
        return;
      }
      const target = operationHistory.find((entry) => entry.id === entryId);
      if (!target) {
        return;
      }
      resolvingEntryRef.current = entryId;
      editor.commands.setContent(target.snapshotJson);
    },
    [editor, operationHistory],
  );

  if (error) {
    return (
      <AppShell>
        <section className="panel">
          <p className="error">{error}</p>
          <button type="button" onClick={() => navigate('/')}>
            Back to documents
          </button>
        </section>
      </AppShell>
    );
  }

  if (loadingDoc || !doc) {
    return (
      <AppShell>
        <section className="panel">
          <p>Loading document…</p>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <section className="editor-shell">
        <div className="editor-toolbar">
          <input
            className="title-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={handleTitleBlur}
            placeholder="Untitled"
          />
          <div className={`status-badge status-badge--${connectionStatus}`}>
            {savingTitle ? 'Saving title…' : connectionStatus}
          </div>
          <div className="peer-list">
            {peers.map((peer) => (
              <span
                key={`${peer.name}-${peer.color}`}
                className="peer-pill"
                style={{ backgroundColor: peer.color }}
              >
                {peer.name}
              </span>
            ))}
          </div>
        </div>
        <div className="editor-layout">
          <div className="editor-main">
            <div className="editor-surface">
              {editor ? (
                <EditorContent editor={editor} />
              ) : (
                <p>Connecting to collaboration server…</p>
              )}
            </div>
          </div>
          <ConflictDebugger
            history={operationHistory}
            replayIndex={replayIndex}
            replayPreview={replayPreview}
            isPlaying={isPlayingTimeline}
            onSelectIndex={handleTimelineIndex}
            onTogglePlay={handleToggleReplay}
            onApplyState={handleApplyState}
          />
        </div>
      </section>
    </AppShell>
  );
};

const MAX_HISTORY = 200;

const uniqueId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
};

const computeDiff = (previousText: string, currentText: string): OperationDiff | undefined => {
  if (previousText === currentText) {
    return undefined;
  }
  let start = 0;
  while (
    start < previousText.length &&
    start < currentText.length &&
    previousText[start] === currentText[start]
  ) {
    start += 1;
  }

  let prevEnd = previousText.length - 1;
  let currEnd = currentText.length - 1;
  while (prevEnd >= start && currEnd >= start && previousText[prevEnd] === currentText[currEnd]) {
    prevEnd -= 1;
    currEnd -= 1;
  }

  return {
    start,
    end: Math.max(currEnd + 1, start),
    removedText: previousText.slice(start, prevEnd + 1),
    addedText: currentText.slice(start, currEnd + 1),
  };
};

const determineKind = (diff?: OperationDiff): OperationKind => {
  if (!diff) {
    return 'unknown';
  }
  const hasAdded = Boolean(diff.addedText);
  const hasRemoved = Boolean(diff.removedText);
  if (hasAdded && hasRemoved) {
    return 'format';
  }
  if (hasAdded) {
    return 'insert';
  }
  if (hasRemoved) {
    return 'delete';
  }
  return 'unknown';
};

const summarizeOperation = (
  diff: OperationDiff | undefined,
  actorLabel: string,
  isResolution: boolean,
): string => {
  if (isResolution) {
    return `${actorLabel} applied manual resolution`;
  }
  if (!diff) {
    return `${actorLabel} performed a structural change`;
  }
  const snippet =
    diff.addedText || diff.removedText
      ? (diff.addedText || diff.removedText).slice(0, 30)
      : '∅';
  switch (determineKind(diff)) {
    case 'insert':
      return `${actorLabel} inserted “${snippet}”`;
    case 'delete':
      return `${actorLabel} removed “${snippet}”`;
    case 'format':
      return `${actorLabel} rewrote text near character ${diff.start}`;
    default:
      return `${actorLabel} changed the document`;
  }
};

const flagConflicts = (entries: OperationEntry[]): OperationEntry[] => {
  if (entries.length < 2) {
    return entries;
  }
  const nextEntries = entries.map((entry) => ({
    ...entry,
    conflictsWith: [...entry.conflictsWith],
  }));
  const latestIndex = nextEntries.length - 1;
  const latest = nextEntries[latestIndex];
  if (!latest.diff) {
    return nextEntries;
  }
  for (let index = latestIndex - 1; index >= 0; index -= 1) {
    const candidate = nextEntries[index];
    if (!candidate.diff) {
      continue;
    }
    if (latest.timestamp - candidate.timestamp > 5000) {
      break;
    }
    if (candidate.actor === latest.actor) {
      continue;
    }
    if (overlaps(latest.diff, candidate.diff)) {
      latest.conflictsWith = addUnique(latest.conflictsWith, candidate.id);
      candidate.conflictsWith = addUnique(candidate.conflictsWith, latest.id);
    }
  }
  return nextEntries;
};

const overlaps = (first: OperationDiff, second: OperationDiff): boolean => {
  const firstEnd = first.start + Math.max(first.addedText.length, first.removedText.length);
  const secondEnd = second.start + Math.max(second.addedText.length, second.removedText.length);
  return first.start < secondEnd && second.start < firstEnd;
};

const addUnique = (list: string[], value: string): string[] => {
  if (list.includes(value)) {
    return list;
  }
  return [...list, value];
};



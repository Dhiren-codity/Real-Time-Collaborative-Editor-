import { useCallback, useEffect, useMemo, useState } from 'react';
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
        <div className="editor-surface">
          {editor ? <EditorContent editor={editor} /> : <p>Connecting to collaboration server…</p>}
        </div>
      </section>
    </AppShell>
  );
};


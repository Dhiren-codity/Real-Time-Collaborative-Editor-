import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DocumentsApi } from '../api/documents';
import type { DocumentRecord } from '../api/documents';
import { AppShell } from '../components/AppShell';

export const DocumentListPage = () => {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await DocumentsApi.list();
        setDocuments(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load documents');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Please provide a title');
      return;
    }
    try {
      setCreating(true);
      const doc = await DocumentsApi.create(title.trim());
      setDocuments((prev) => [doc, ...prev]);
      setTitle('');
      setError(null);
      navigate(`/docs/${doc.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create document');
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppShell>
      <section className="panel">
        <header className="panel__header">
          <div>
            <h1>Documents</h1>
            <p>Create and collaborate in real time.</p>
          </div>
        </header>
        <form className="create-form" onSubmit={handleCreate}>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Project plan, meeting notes..."
            disabled={creating}
            required
          />
          <button type="submit" disabled={creating}>
            {creating ? 'Creating...' : 'New document'}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
        {loading ? (
          <p>Loading documents...</p>
        ) : (
          <ul className="document-list">
            {documents.map((doc) => (
              <li key={doc.id}>
                <button
                  type="button"
                  className="document-card"
                  onClick={() => navigate(`/docs/${doc.id}`)}
                >
                  <h2>{doc.title}</h2>
                  <p>
                    Updated {new Date(doc.updatedAt).toLocaleString()} · Created{' '}
                    {new Date(doc.createdAt).toLocaleDateString()}
                  </p>
                </button>
              </li>
            ))}
            {documents.length === 0 && !error && (
              <li className="empty">No documents yet. Create your first one!</li>
            )}
          </ul>
        )}
      </section>
    </AppShell>
  );
};


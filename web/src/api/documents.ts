import { http } from './http';

export interface DocumentRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export const DocumentsApi = {
  async list(): Promise<DocumentRecord[]> {
    const { data } = await http.get<DocumentRecord[]>('/api/docs');
    return data;
  },
  async create(title: string): Promise<DocumentRecord> {
    const { data } = await http.post<DocumentRecord>('/api/docs', { title });
    return data;
  },
  async get(id: string): Promise<DocumentRecord> {
    const { data } = await http.get<DocumentRecord>(`/api/docs/${id}`);
    return data;
  },
  async rename(id: string, title: string): Promise<DocumentRecord> {
    const { data } = await http.patch<DocumentRecord>(`/api/docs/${id}`, { title });
    return data;
  },
};


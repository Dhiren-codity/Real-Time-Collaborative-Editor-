import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './App.css';
import { DocumentListPage } from './pages/DocumentListPage';
import { EditorPage } from './pages/EditorPage';

const router = createBrowserRouter([
  {
    path: '/',
    element: <DocumentListPage />,
  },
  {
    path: '/docs/:id',
    element: <EditorPage />,
  },
]);

export const App = () => <RouterProvider router={router} />;

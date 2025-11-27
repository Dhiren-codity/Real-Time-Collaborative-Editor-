import axios from 'axios';
import { env } from '../config/env';

export const http = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      console.error('API error', error.response.status, error.response.data);
    }
    return Promise.reject(error);
  },
);


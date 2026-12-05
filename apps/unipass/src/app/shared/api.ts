import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  mfaEnabled: boolean;
}

export interface OAuthClient {
  id: string;
  clientId: string;
  name: string;
  description?: string | null;
  homepageUrl?: string | null;
  redirectUris: string[];
  allowedScopes: string[];
  isConfidential: boolean;
  createdAt: string;
}

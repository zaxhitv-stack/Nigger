export interface AuthUser {
  id: string;
  username: string;
  email: string | null;
  isAdmin?: boolean;
  createdAt: string;
  authSource: 'supabase';
  session: {
    rememberMe: boolean;
    expiresAt: string;
  };
}

export interface AuthUser {
  id: string;
  username: string;
  email: string | null;
  createdAt: string;
  authSource: 'firebase';
  session: {
    rememberMe: boolean;
    expiresAt: string;
  };
}

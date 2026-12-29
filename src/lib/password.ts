/**
 * Supabase Auth enforces a minimum 6-character password by default.
 * For shorter valid passwords (e.g., 4-5 chars like "dn@12"), deterministically
 * extend on the server before passing to Supabase Auth's bcrypt hasher.
 */
export function toSupabaseAuthPassword(password: string): string {
  return password.length < 6 ? `${password}#jostel_pad` : password;
}

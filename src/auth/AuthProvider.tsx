import 'react-native-url-polyfill/auto';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
export const AUTH_REDIRECT_URL = 'nexus://login-callback';
export const supabase = createClient(SUPABASE_URL || 'https://placeholder.supabase.co', SUPABASE_PUBLISHABLE_KEY || 'placeholder-publishable-key', {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' },
});
type AuthContextValue = { session: Session | null; user: User | null; isLoading: boolean; signInWithGoogle: () => Promise<void>; signOut: () => Promise<void> };
const AuthContext = createContext<AuthContextValue | undefined>(undefined);
export function AuthProvider({ children }: React.PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const handledCodes = useRef<Set<string>>(new Set());
  const handleAuthCallback = useCallback(async (url: string) => {
    try { const code = new URL(url).searchParams.get('code'); if (!code || handledCodes.current.has(code)) return; handledCodes.current.add(code); const { error } = await supabase.auth.exchangeCodeForSession(code); if (error) throw error; }
    catch (error) { console.warn('Não foi possível concluir o retorno do login Google:', error); }
  }, []);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => { if (error) console.warn('Erro ao recuperar sessão do Nexus:', error); if (mounted) { setSession(data.session); setIsLoading(false); } });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => { setSession(nextSession); setIsLoading(false); });
    const linkingSubscription = Linking.addEventListener('url', ({ url }) => { WebBrowser.dismissBrowser(); void handleAuthCallback(url); });
    Linking.getInitialURL().then((url) => { if (url) void handleAuthCallback(url); });
    return () => { mounted = false; authListener.subscription.unsubscribe(); linkingSubscription.remove(); };
  }, [handleAuthCallback]);
  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured) throw new Error('Faltam EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY nas variáveis do GitHub Actions.');
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: AUTH_REDIRECT_URL, skipBrowserRedirect: true } });
    if (error) throw error; if (!data.url) throw new Error('O Supabase não retornou o endereço de autenticação.');
    const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT_URL);
    if (result.type === 'success' && result.url) { const code = new URL(result.url).searchParams.get('code'); if (code && !handledCodes.current.has(code)) { handledCodes.current.add(code); const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code); if (exchangeError) throw exchangeError; } }
  }, []);
  const signOut = useCallback(async () => { const { error } = await supabase.auth.signOut(); if (error) throw error; }, []);
  const value = useMemo(() => ({ session, user: session?.user ?? null, isLoading, signInWithGoogle, signOut }), [session, isLoading, signInWithGoogle, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth deve ser usado dentro de AuthProvider.'); return value; }

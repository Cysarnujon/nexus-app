import React, { useState } from 'react';
import { ActivityIndicator, Alert, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { isSupabaseConfigured, useAuth } from '../auth/AuthProvider';
export default function GoogleLoginScreen() {
  const { signInWithGoogle } = useAuth(); const [isSigningIn, setIsSigningIn] = useState(false);
  const handleSignIn = async () => { setIsSigningIn(true); try { await signInWithGoogle(); } catch (error) { Alert.alert('Não foi possível entrar', error instanceof Error ? error.message : 'Tente novamente.'); } finally { setIsSigningIn(false); } };
  return <SafeAreaView style={styles.safe}><View style={styles.content}>
    <View style={styles.logo}><Text style={styles.logoText}>N</Text></View>
    <Text style={styles.title}>Nexus</Text><Text style={styles.subtitle}>Seu espaço pessoal, protegido pela sua conta Google.</Text>
    <TouchableOpacity accessibilityRole="button" disabled={isSigningIn || !isSupabaseConfigured} onPress={handleSignIn} style={[styles.button, (isSigningIn || !isSupabaseConfigured) && styles.disabled]}>
      {isSigningIn ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Continuar com Google</Text>}</TouchableOpacity>
    {!isSupabaseConfigured && <Text style={styles.notice}>O login ainda não está configurado neste build. Adicione EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY no GitHub Actions.</Text>}
    <Text style={styles.footer}>A autenticação é feita pelo Supabase e Google. Seus dados do Nexus continuam armazenados localmente neste aparelho.</Text>
  </View></SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#F8FAFC' }, content: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 }, logo: { width: 76, height: 76, borderRadius: 22, backgroundColor: '#111827', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }, logoText: { color: '#FFFFFF', fontSize: 42, fontWeight: '800' }, title: { color: '#111827', fontSize: 30, fontWeight: '800', letterSpacing: 1 }, subtitle: { color: '#64748B', fontSize: 14, textAlign: 'center', lineHeight: 21, marginTop: 9, marginBottom: 30 }, button: { width: '100%', maxWidth: 340, backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 15, alignItems: 'center' }, buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' }, disabled: { opacity: 0.55 }, notice: { color: '#B45309', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 18, maxWidth: 340 }, footer: { color: '#94A3B8', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 28, maxWidth: 340 } });

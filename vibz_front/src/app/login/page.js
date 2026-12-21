'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useGoogleLogin } from '@react-oauth/google';
import '../Auth.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

// Ajuste aqui caso algum path no routes/authRoutes.js seja diferente
const AUTH_ENDPOINTS = {
  me: '/auth/me',
  login: '/auth/login',
  googleLogin: '/auth/google-login',
  verifyEmail: '/auth/verify-email',
  resendVerification: '/auth/resend-verification',
};

const safeParseJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const getApiMessage = (data, fallback) => data?.msg || data?.message || fallback;

const isEmailNotVerifiedError = (status, data) => {
  if (status !== 403) return false;
  if (
    data?.requiresEmailVerification ||
    data?.requiresVerification ||
    data?.needsVerification ||
    data?.code === 'EMAIL_NOT_VERIFIED'
  ) {
    return true;
  }
  const text = `${data?.msg || ''} ${data?.message || ''}`;
  return /e-?mail.*verif|verif.*e-?mail|confirm.*e-?mail|c[oó]digo.*e-?mail/i.test(text);
};

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' | 'verify'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info'); // 'info' | 'success'
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const googleCallbackRanRef = useRef(false);
  const router = useRouter();

  const isCooldownActive = resendCooldown > 0;
  useEffect(() => {
    if (!isCooldownActive) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isCooldownActive]);

  const clearLocalUser = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('userId');
      localStorage.removeItem('userName');
    }
  };

  const realizarLoginNoNavegador = useCallback((data) => {
    if (typeof window !== 'undefined') {
      if (data?.user) {
        const userId = data.user.id || data.user._id;
        if (userId) localStorage.setItem('userId', userId);
        if (data.user.name) localStorage.setItem('userName', data.user.name);
      }
      setMessageType('success');
      setMessage('Login realizado! Redirecionando...');
      setTimeout(() => {
        window.location.replace('/');
      }, 100);
    }
  }, []);

  const handleGoogleCallback = useCallback(async (code) => {
    setIsLoading(true);
    setIsCheckingAuth(true);
    setMessageType('info');
    setMessage('Autenticando com Google...');

    try {
      const response = await fetch(`${API_BASE_URL}${AUTH_ENDPOINTS.googleLogin}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code }),
      });
      const data = await safeParseJson(response);

      if (response.ok) {
        realizarLoginNoNavegador(data);
      } else {
        setMessageType('info');
        setMessage(getApiMessage(data, 'Falha na autenticação com Google.'));
        setIsLoading(false);
        setIsCheckingAuth(false);
      }
    } catch {
      setMessageType('info');
      setMessage('Erro ao comunicar com o servidor.');
      setIsLoading(false);
      setIsCheckingAuth(false);
    }
  }, [realizarLoginNoNavegador]);

  useEffect(() => {
    const checkAuthAndParams = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get('code');
      const oauthError = urlParams.get('error');
      const prefillEmail = urlParams.get('email');
      const verified = urlParams.get('verified');

      if (code) {
        if (googleCallbackRanRef.current) return;
        googleCallbackRanRef.current = true;
        // Limpa o code da URL imediatamente para evitar reenvio em refresh
        window.history.replaceState({}, document.title, window.location.pathname);
        handleGoogleCallback(code);
        return;
      }

      if (oauthError) {
        window.history.replaceState({}, document.title, window.location.pathname);
        setMessageType('info');
        setMessage('Autenticação com Google cancelada.');
        setIsCheckingAuth(false);
        return;
      }

      if (prefillEmail) setEmail(prefillEmail);
      if (verified === '1') {
        setMessageType('success');
        setMessage('E-mail confirmado com sucesso! Faça login para continuar.');
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      try {
        const res = await fetch(`${API_BASE_URL}${AUTH_ENDPOINTS.me}`, {
          method: 'GET',
          credentials: 'include',
        });

        if (res.ok) {
          const data = await safeParseJson(res);
          if (data && data.user) {
            window.location.replace('/');
            return;
          }
          clearLocalUser();
        } else if (res.status === 401) {
          clearLocalUser();
        }
      } catch {
        // Em erro de rede, apenas exibe o formulário sem apagar o estado local
      } finally {
        setIsCheckingAuth(false);
      }
    };

    checkAuthAndParams();
  }, [handleGoogleCallback]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setMessageType('info');
      setMessage('Preencha e-mail e senha.');
      return;
    }

    setIsLoading(true);
    setMessage('');
    setMessageType('info');

    try {
      const response = await fetch(`${API_BASE_URL}${AUTH_ENDPOINTS.login}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        realizarLoginNoNavegador(data);
        return;
      }

      if (isEmailNotVerifiedError(response.status, data)) {
        setEmail(cleanEmail);
        setOtpCode('');
        setMode('verify');
        setResendCooldown(data.verificationSent ? 60 : 0);
        setMessageType('info');
        setMessage(
          getApiMessage(
            data,
            'Seu e-mail ainda não foi verificado. Digite o código de 6 dígitos enviado para sua caixa de entrada ou peça um novo.'
          )
        );
        setIsLoading(false);
        return;
      }

      setMessage(getApiMessage(data, 'Erro ao fazer login.'));
      setIsLoading(false);
    } catch {
      setMessage('Erro de conexão com o servidor.');
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otpCode.replace(/\D/g, '').slice(0, 6);

    if (!cleanEmail || cleanCode.length !== 6) {
      setMessageType('info');
      setMessage('Informe o e-mail e o código de 6 dígitos.');
      return;
    }

    setIsLoading(true);
    setMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}${AUTH_ENDPOINTS.verifyEmail}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, code: cleanCode }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        if (data.user) {
          realizarLoginNoNavegador(data);
          return;
        }
        setMode('login');
        setOtpCode('');
        setMessageType('success');
        setMessage(getApiMessage(data, 'E-mail confirmado com sucesso! Agora clique em Entrar.'));
      } else {
        setMessageType('info');
        setMessage(getApiMessage(data, 'Código inválido ou expirado.'));
      }
    } catch {
      setMessageType('info');
      setMessage('Erro de conexão com o servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || resendCooldown > 0 || isResending) return;

    setIsResending(true);
    setMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}${AUTH_ENDPOINTS.resendVerification}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        setMessageType('success');
        setMessage(getApiMessage(data, 'Novo código enviado para o seu e-mail!'));
        setResendCooldown(60);
      } else {
        setMessageType('info');
        setMessage(getApiMessage(data, 'Não foi possível reenviar o código agora.'));
        if (response.status === 429 && typeof data.retryAfter === 'number') {
          setResendCooldown(data.retryAfter);
        }
      }
    } catch {
      setMessageType('info');
      setMessage('Erro de conexão com o servidor.');
    } finally {
      setIsResending(false);
    }
  };

  const googleLogin = useGoogleLogin({
    flow: 'auth-code',
    ux_mode: 'redirect',
    redirect_uri: typeof window !== 'undefined' ? `${window.location.origin}/login` : '',
  });

  if (isCheckingAuth) {
    return (
      <div
        className="auth-container"
        style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}
      >
        <div
          className="skeleton-pulse"
          style={{ width: '50px', height: '50px', borderRadius: '50%', background: '#4C01B5', opacity: 0.6 }}
        />
      </div>
    );
  }

  return (
    <div className="auth-container">
      <img src="/img/vibe_site.png" alt="Logo da Vibz" className="logo" />

      {mode === 'login' ? (
        <form className="auth-form" onSubmit={handleSubmit}>
          <h2 className="auth-title">Bem-vindo de volta!</h2>
          <p className="auth-description">Acesse sua conta para continuar.</p>

          <div className="input-spacer">
            <input
              type="email"
              placeholder="Email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="input-spacer">
            <input
              type="password"
              placeholder="Senha"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div>
            <button
              type="button"
              className="forgot-password-link"
              onClick={() => router.push('/esqueci-senha')}
            >
              Esqueceu sua senha?
            </button>
          </div>

          <button type="submit" className="auth-button" disabled={isLoading}>
            {isLoading ? 'Entrando...' : 'Entrar'}
          </button>

          <button
            type="button"
            className="google-button"
            onClick={() => googleLogin()}
            disabled={isLoading}
          >
            <img src="/img/icon_google.svg" alt="Google Logo" className="google-logo" />
            {isLoading ? 'Aguarde...' : 'Continue com Google'}
          </button>

          <p>Ainda não tem uma conta?</p>

          <button
            type="button"
            className="small-button"
            onClick={() => router.push('/cadastro')}
          >
            Cadastre-se
          </button>

          {message && (
            <div className="message-container">
              <p
                className="auth-message"
                style={messageType === 'success' ? { color: '#10b981' } : undefined}
              >
                {message}
              </p>
            </div>
          )}
        </form>
      ) : (
        <form className="auth-form" onSubmit={handleVerifyOtp}>
          <h2 className="auth-title">Confirme seu e-mail</h2>
          <p className="auth-description">
            Digite o código de 6 dígitos enviado para <strong>{email}</strong>.
          </p>

          <div className="input-spacer">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{
                textAlign: 'center',
                letterSpacing: '0.45em',
                fontSize: '1.25rem',
                fontWeight: '700',
              }}
            />
          </div>

          <button
            type="submit"
            className="auth-button"
            disabled={isLoading || otpCode.length !== 6}
          >
            {isLoading ? 'Verificando...' : 'Confirmar código'}
          </button>

          <button
            type="button"
            className="small-button"
            onClick={handleResendOtp}
            disabled={isResending || resendCooldown > 0}
            style={{ marginTop: '10px' }}
          >
            {isResending
              ? 'Reenviando...'
              : resendCooldown > 0
                ? `Reenviar código (${resendCooldown}s)`
                : 'Reenviar código'}
          </button>

          <button
            type="button"
            className="forgot-password-link"
            onClick={() => {
              setMode('login');
              setOtpCode('');
              setMessage('');
            }}
            style={{ marginTop: '12px' }}
          >
            Voltar para o login
          </button>

          {message && (
            <div className="message-container">
              <p
                className="auth-message"
                style={messageType === 'success' ? { color: '#10b981' } : undefined}
              >
                {message}
              </p>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
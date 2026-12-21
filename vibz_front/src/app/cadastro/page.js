'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import '../Auth.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const AUTH_ENDPOINTS = {
  register: '/auth/register',
  verifyEmail: '/auth/verify-email',
  resendVerification: '/auth/resend-verification',
};

const PENDING_EMAIL_KEY = 'vibz_pending_verify_email';

const safeParseJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const getApiMessage = (data, fallback) => data?.msg || data?.message || fallback;

export default function Cadastro() {
  const [step, setStep] = useState('form'); // 'form' | 'verify'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info'); // 'info' | 'success'
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const router = useRouter();

  const isCooldownActive = resendCooldown > 0;
  useEffect(() => {
    if (!isCooldownActive) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isCooldownActive]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setMessageType('info');
      setMessage('Informe seu nome completo.');
      return;
    }

    if (password.length < 6) {
      setMessageType('info');
      setMessage('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setMessageType('info');
      setMessage('As senhas não coincidem.');
      return;
    }

    setIsLoading(true);
    setMessage('');
    setMessageType('info');

    try {
      const response = await fetch(`${API_BASE_URL}${AUTH_ENDPOINTS.register}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: cleanName, email: cleanEmail, password }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        // Caso excepcional em que a conta já retorne verificada e logada
        if (data.requiresVerification === false && data.user) {
          localStorage.setItem('userId', data.user.id || data.user._id);
          localStorage.setItem('userName', data.user.name);
          setMessageType('success');
          setMessage('Cadastro realizado! Redirecionando...');
          setTimeout(() => {
            window.location.replace('/');
          }, 800);
          return;
        }

        // Fluxo OTP padrão: não grava localStorage nem entra na Home antes de confirmar o e-mail
        const pendingEmail = data.email || cleanEmail;
        setEmail(pendingEmail);
        setPassword('');
        setConfirmPassword('');
        setOtpCode('');
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(PENDING_EMAIL_KEY, pendingEmail);
        }
        setStep('verify');
        setResendCooldown(60);
        setMessageType('success');
        setMessage(
          getApiMessage(
            data,
            `Enviamos um código de 6 dígitos para ${pendingEmail}. Confira sua caixa de entrada e o spam.`
          )
        );
      } else if (response.status === 429 && data.requiresEmailVerification) {
        const pendingEmail = data.email || cleanEmail;
        setEmail(pendingEmail);
        setPassword('');
        setConfirmPassword('');
        setOtpCode('');
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(PENDING_EMAIL_KEY, pendingEmail);
        }
        setStep('verify');
        if (typeof data.retryAfter === 'number' && data.retryAfter > 0) {
          setResendCooldown(data.retryAfter);
        }
        setMessageType('info');
        setMessage(getApiMessage(data, 'Já enviamos um código. Confira seu e-mail.'));
      } else {
        setMessageType('info');
        setMessage(getApiMessage(data, 'Erro ao cadastrar.'));
      }
    } catch {
      setMessageType('info');
      setMessage('Erro de conexão com o servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otpCode.replace(/\D/g, '').slice(0, 6);

    if (!cleanEmail) {
      setMessageType('info');
      setMessage('Informe o e-mail cadastrado.');
      return;
    }

    if (cleanCode.length !== 6) {
      setMessageType('info');
      setMessage('Digite os 6 dígitos do código enviado por e-mail.');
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
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(PENDING_EMAIL_KEY);
        }

        if (data.user) {
          const userId = data.user.id || data.user._id;
          if (userId) localStorage.setItem('userId', userId);
          if (data.user.name) localStorage.setItem('userName', data.user.name);
          setMessageType('success');
          setMessage('E-mail confirmado com sucesso! Entrando...');
          setTimeout(() => {
            window.location.replace('/');
          }, 800);
          return;
        }

        setMessageType('success');
        setMessage('E-mail confirmado com sucesso! Redirecionando para o login...');
        setTimeout(() => {
          router.push(`/login?verified=1&email=${encodeURIComponent(cleanEmail)}`);
        }, 1000);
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
    if (!cleanEmail) {
      setMessageType('info');
      setMessage('Informe o e-mail para reenviar o código.');
      return;
    }
    if (resendCooldown > 0 || isResending) return;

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
        if (response.status === 429 && typeof data.retryAfter === 'number' && data.retryAfter > 0) {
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

  const handleOpenExistingCode = () => {
    if (typeof window !== 'undefined' && !email.trim()) {
      const saved = sessionStorage.getItem(PENDING_EMAIL_KEY);
      if (saved) setEmail(saved);
    }
    setMessage('');
    setOtpCode('');
    setStep('verify');
  };

  return (
    <div className="auth-container">
      <img src="/img/vibe_site.png" alt="Logo da Vibz" className="logo" />

      {step === 'form' ? (
        <form className="auth-form" onSubmit={handleRegisterSubmit}>
          <h2 className="auth-title">Crie sua conta</h2>
          <p className="auth-description">Comece a gerenciar e explorar eventos.</p>

          <div className="input-spacer">
            <input
              type="text"
              placeholder="Nome Completo"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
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
              placeholder="Senha (mín. 6 caracteres)"
              autoComplete="new-password"
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="input-spacer">
            <input
              type="password"
              placeholder="Confirmar Senha"
              autoComplete="new-password"
              minLength={6}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="auth-button"
            disabled={isLoading}
            style={{ marginTop: '15px' }}
          >
            {isLoading ? 'Cadastrando...' : 'Cadastrar'}
          </button>

          <button
            type="button"
            className="forgot-password-link"
            onClick={handleOpenExistingCode}
            style={{ marginTop: '10px' }}
          >
            Já recebi um código de verificação
          </button>

          <p>Já tem uma conta?</p>
          <button
            type="button"
            className="small-button"
            onClick={() => router.push('/login')}
          >
            Fazer Login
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
            Informe o código de 6 dígitos enviado para ativar sua conta.
          </p>

          <div className="input-spacer">
            <input
              type="email"
              placeholder="Email cadastrado"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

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
            {isLoading ? 'Verificando...' : 'Confirmar e-mail'}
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
              setStep('form');
              setOtpCode('');
              setMessage('');
            }}
            style={{ marginTop: '12px' }}
          >
            Voltar / usar outro e-mail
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
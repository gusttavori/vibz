'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import '../../Auth.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const RESEND_COOLDOWN_SECONDS = 60;

const safeParseJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const getApiMessage = (data, fallback) => data?.msg || data?.message || fallback;

export default function ForgotPasswordStep2() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('error'); // 'error' | 'success'
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    const storedEmail = sessionStorage.getItem('resetEmail');
    if (!storedEmail) {
      router.replace('/esqueci-senha');
      return;
    }

    setEmail(storedEmail);

    const sentAt = Number(sessionStorage.getItem('resetCodeSentAt'));
    if (Number.isFinite(sentAt) && sentAt > 0) {
      const elapsedSec = Math.floor((Date.now() - sentAt) / 1000);
      const remaining = RESEND_COOLDOWN_SECONDS - elapsedSec;
      if (remaining > 0) setResendCooldown(remaining);
    }
  }, [router]);

  const isCooldownActive = resendCooldown > 0;
  useEffect(() => {
    if (!isCooldownActive) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isCooldownActive]);

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);

    setMessage('');

    if (!cleanEmail) {
      router.replace('/esqueci-senha');
      return;
    }

    if (cleanCode.length !== 6) {
      setMessageType('error');
      setMessage('O código deve ter 6 dígitos.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/validate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, code: cleanCode }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        sessionStorage.setItem('resetCode', cleanCode);
        router.push('/esqueci-senha/nova-senha');
      } else {
        const errMsg = getApiMessage(data, 'Código inválido ou expirado.');
        if (response.status === 429 && /limite de tentativas/i.test(errMsg)) {
          sessionStorage.removeItem('resetCode');
        }
        setMessageType('error');
        setMessage(errMsg);
      }
    } catch (error) {
      console.error('Erro:', error);
      setMessageType('error');
      setMessage('Erro de conexão com o servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || resendCooldown > 0 || isResending) return;

    setIsResending(true);
    setMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        sessionStorage.removeItem('resetCode');
        sessionStorage.setItem('resetCodeSentAt', String(Date.now()));
        setCode('');
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setMessageType('success');
        setMessage(
          getApiMessage(
            data,
            'Se este e-mail estiver cadastrado, enviaremos um novo código.'
          )
        );
      } else {
        setMessageType('error');
        setMessage(getApiMessage(data, 'Não foi possível reenviar o código agora.'));
      }
    } catch (error) {
      console.error('Erro:', error);
      setMessageType('error');
      setMessage('Erro de conexão com o servidor.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="auth-container">
      <img src="/img/vibe_site.png" alt="Logo da Vibz" className="logo" />

      <form className="auth-form" onSubmit={handleVerifyCode}>
        <h2 className="auth-title">Código de Verificação</h2>
        <p className="auth-description">
          Se o e-mail <strong>{email}</strong> estiver cadastrado, você receberá um código de 6 dígitos.
        </p>

        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="000000"
          required
          value={code}
          maxLength={6}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          style={{
            textAlign: 'center',
            letterSpacing: '0.45em',
            fontSize: '1.25rem',
            fontWeight: '700',
          }}
        />

        <button
          type="submit"
          className="auth-button"
          disabled={isLoading || code.length !== 6}
        >
          {isLoading ? 'Verificando...' : 'Validar Código'}
        </button>

        <div className="back-button" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            className="small-button"
            onClick={handleResendCode}
            disabled={isResending || resendCooldown > 0}
          >
            {isResending
              ? 'Reenviando...'
              : resendCooldown > 0
                ? `Reenviar Código (${resendCooldown}s)`
                : 'Reenviar Código'}
          </button>

          <button
            type="button"
            className="forgot-password-link"
            onClick={() => router.push('/esqueci-senha')}
          >
            Usar outro e-mail
          </button>
        </div>
      </form>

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
    </div>
  );
}
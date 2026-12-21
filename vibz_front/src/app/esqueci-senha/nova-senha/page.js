'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import '../../Auth.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const safeParseJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const getApiMessage = (data, fallback) => data?.msg || data?.message || fallback;

export default function ForgotPasswordStep3() {
  const router = useRouter();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isCodeExpired, setIsCodeExpired] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('error'); // 'error' | 'success'

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    const storedEmail = sessionStorage.getItem('resetEmail');
    const storedCode = sessionStorage.getItem('resetCode');

    if (!storedEmail || !storedCode) {
      router.replace('/esqueci-senha');
    } else {
      setEmail(storedEmail);
      setCode(storedCode);
    }

    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, [router]);

  const handleResetPassword = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();

    if (newPassword.length < 6) {
      setMessageType('error');
      setMessage('A senha deve ter no mínimo 6 caracteres.');
      return;
    }

    if (newPassword.length > 128) {
      setMessageType('error');
      setMessage('A senha deve ter no máximo 128 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessageType('error');
      setMessage('As senhas não coincidem.');
      return;
    }

    setIsLoading(true);
    setMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, code: cleanCode, newPassword }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        sessionStorage.removeItem('resetEmail');
        sessionStorage.removeItem('resetCode');
        sessionStorage.removeItem('resetCodeSentAt');

        setNewPassword('');
        setConfirmPassword('');
        setIsCodeExpired(false);
        setIsRedirecting(true);
        setMessageType('success');
        setMessage('Senha alterada com sucesso! Redirecionando...');

        redirectTimerRef.current = setTimeout(() => {
          router.push(`/login?email=${encodeURIComponent(cleanEmail)}`);
        }, 1500);
      } else {
        const errMsg = getApiMessage(
          data,
          'Erro ao alterar senha. O código pode estar expirado.'
        );
        const codeDead =
          (response.status === 400 && /expirado|inv[aá]lido/i.test(errMsg)) ||
          (response.status === 429 && /limite de tentativas/i.test(errMsg));

        if (codeDead) {
          sessionStorage.removeItem('resetCode');
          setIsCodeExpired(true);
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

  return (
    <div className="auth-container">
      <img src="/img/vibe_site.png" alt="Logo da Vibz" className="logo" />

      <form className="auth-form" onSubmit={handleResetPassword}>
        <h2 className="auth-title">Nova Senha</h2>
        <p className="auth-description">Crie uma nova senha para sua conta.</p>

        <input
          type="password"
          placeholder="Nova Senha (mín. 6 caracteres)"
          autoComplete="new-password"
          minLength={6}
          maxLength={128}
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          disabled={isLoading || isRedirecting || isCodeExpired}
          className="input-spacer"
        />

        <input
          type="password"
          placeholder="Confirme a Nova Senha"
          autoComplete="new-password"
          minLength={6}
          maxLength={128}
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={isLoading || isRedirecting || isCodeExpired}
        />

        {isCodeExpired ? (
          <button
            type="button"
            className="auth-button"
            onClick={() => router.push('/esqueci-senha')}
          >
            Solicitar Novo Código
          </button>
        ) : (
          <button
            type="submit"
            className="auth-button"
            disabled={isLoading || isRedirecting}
          >
            {isLoading
              ? 'Alterando...'
              : isRedirecting
                ? 'Redirecionando...'
                : 'Alterar Senha'}
          </button>
        )}

        <div className="back-button">
          <button
            type="button"
            className="small-button"
            onClick={() => router.push(isCodeExpired ? '/esqueci-senha' : '/esqueci-senha/codigo')}
          >
            Voltar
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
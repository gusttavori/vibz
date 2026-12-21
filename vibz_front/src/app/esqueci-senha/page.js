'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import '../Auth.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const safeParseJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const getApiMessage = (data, fallback) => data?.msg || data?.message || fallback;

export default function ForgotPasswordStep1() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const redirectTimerRef = useRef(null);

  useEffect(() => {
    const savedEmail = sessionStorage.getItem('resetEmail');
    if (savedEmail) setEmail(savedEmail);

    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const handleSendCode = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError('Informe um e-mail válido.');
      return;
    }

    setIsLoading(true);
    setMessage('');
    setError('');

    try {
      const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await safeParseJson(response);

      if (response.ok) {
        sessionStorage.setItem('resetEmail', cleanEmail);
        sessionStorage.removeItem('resetCode');
        sessionStorage.setItem('resetCodeSentAt', String(Date.now()));

        setMessage(
          getApiMessage(
            data,
            'Se este e-mail estiver cadastrado, enviaremos um código de recuperação.'
          )
        );
        setIsRedirecting(true);

        redirectTimerRef.current = setTimeout(() => {
          router.push('/esqueci-senha/codigo');
        }, 1200);
      } else {
        setError(getApiMessage(data, 'Erro ao enviar código. Verifique o e-mail.'));
      }
    } catch (err) {
      console.error('Erro:', err);
      setError('Erro de conexão com o servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <img
          src="/img/vibe_site.png"
          alt="Logo da Vibz"
          className="logo"
          style={{ width: '120px', margin: '0 auto 20px', display: 'block' }}
        />

        <form className="auth-form" onSubmit={handleSendCode}>
          <h2 className="auth-title">Recuperar Senha</h2>
          <p className="auth-description">
            Digite seu e-mail para receber o código de verificação.
          </p>

          {message && (
            <div
              className="success-message"
              style={{ color: 'green', textAlign: 'center', marginBottom: '15px' }}
            >
              {message}
            </div>
          )}
          {error && (
            <div
              className="error-message"
              style={{ color: 'red', textAlign: 'center', marginBottom: '15px' }}
            >
              {error}
            </div>
          )}

          <div className="input-group">
            <input
              type="email"
              placeholder="Seu e-mail cadastrado"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading || isRedirecting}
              className="auth-input"
            />
          </div>

          <button
            type="submit"
            className="auth-button"
            disabled={isLoading || isRedirecting}
          >
            {isLoading ? 'Enviando...' : isRedirecting ? 'Redirecionando...' : 'Enviar Código'}
          </button>

          <div className="back-button">
            <button
              type="button"
              className="small-button"
              onClick={() => router.push('/login')}
            >
              Voltar para Login
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
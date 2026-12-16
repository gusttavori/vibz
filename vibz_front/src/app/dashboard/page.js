'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import toast, { Toaster } from 'react-hot-toast';
import confetti from 'canvas-confetti';
import {
  FaCalendarAlt,
  FaEdit,
  FaList,
  FaStar,
  FaBolt,
  FaArrowUp,
  FaPlus,
  FaUserFriends,
  FaQrcode,
  FaExclamationTriangle,
  FaCheckCircle,
  FaWallet
} from 'react-icons/fa';
import './Dashboard.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const DashboardSkeleton = () => (
  <div className="vibz-dashboard-page" aria-busy="true" aria-label="Carregando painel">
    <Header />
    <main className="vibz-dash-content">
      <div className="dash-skeleton-header skeleton-pulse" />
      <div className="dash-stats-grid">
        {[1, 2].map((i) => (
          <div key={i} className="dash-skeleton-stat skeleton-pulse" />
        ))}
      </div>
      <div className="dash-skeleton-list">
        {[1, 2, 3].map((i) => (
          <div key={i} className="dash-skeleton-row skeleton-pulse" />
        ))}
      </div>
    </main>
    <Footer />
  </div>
);

const DashboardContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [userData, setUserData] = useState(null);
  const [myEvents, setMyEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAllData = useCallback(async () => {
    setLoading(true);

    try {
      const [userRes, eventsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/users/me`, { credentials: 'include' }),
        fetch(`${API_BASE_URL}/events/organizer/my-events`, { credentials: 'include' })
      ]);

      if (eventsRes.status === 401) {
        localStorage.removeItem('userId');
        localStorage.removeItem('userName');
        toast.error('Sua sessão expirou. Faça login novamente.');
        router.push('/login');
        return;
      }

      if (userRes.ok) {
        const data = await userRes.json();

        if (!data.user) {
          localStorage.removeItem('userId');
          localStorage.removeItem('userName');
          toast.error('Sua sessão expirou. Faça login novamente.');
          router.push('/login');
          return;
        }

        setUserData(data.user || data);
      }

      if (eventsRes.ok) {
        const data = await eventsRes.json();
        setMyEvents(data.myEvents || []);
      }
    } catch (e) {
      console.error('Erro ao buscar dados:', e);
      toast.error('Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchAllData();

    if (searchParams.get('success') === 'highlight') {
      toast.success('Destaque Ativado!');
      confetti({ particleCount: 150, spread: 70 });
      router.replace('/dashboard');
    }

    if (searchParams.get('success_stripe') === 'true') {
      toast.success('Conta bancária conectada com sucesso!');
      confetti({ particleCount: 150, spread: 70 });
      router.replace('/dashboard');
    }

    if (searchParams.get('refresh_stripe') === 'true') {
      toast.error('Processo de conexão interrompido. Tente novamente.');
      router.replace('/dashboard');
    }
  }, [fetchAllData, searchParams, router]);

  const handleConnectStripe = async () => {
    try {
      toast.loading('Gerando ambiente seguro da Stripe...', { id: 'stripe-loading' });

      const response = await fetch(`${API_BASE_URL}/payments/connect-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });

      const data = await response.json();

      if (response.ok && data.url) {
        window.location.href = data.url;
      } else {
        toast.dismiss('stripe-loading');
        toast.error(data.message || 'Erro ao comunicar com o financeiro.');
      }
    } catch (error) {
      toast.dismiss('stripe-loading');
      toast.error('Erro de conexão. Tente novamente.');
    }
  };

  if (loading) return <DashboardSkeleton />;

  const firstName = userData?.name ? userData.name.split(' ')[0] : 'Curador';
  const activeEvents = myEvents.filter((ev) => ev.status === 'approved').length;
  const needsStripeOnboarding = userData && !userData.stripeOnboardingComplete;

  return (
    <div className="vibz-dashboard-page">
      <Toaster position="top-center" />
      <Header />

      <main id="conteudo-principal" className="vibz-dash-content" tabIndex="-1">
        {/* CABEÇALHO EDITORIAL */}
        <header className="dash-header">
          <div className="dash-header-left">
            <span className="dash-eyebrow">Área do Produtor</span>
            <h1>Painel da Agenda Cultural</h1>
            <div className="dash-greeting-row">
              <p className="dash-sub-greeting">Olá, {firstName}</p>
              {!needsStripeOnboarding && (
                <span className="dash-finance-pill">
                  <FaCheckCircle size={12} aria-hidden="true" />
                  <span>Financeiro Liberado</span>
                </span>
              )}
            </div>
          </div>

          <div className="dash-header-right">
            <div className="dash-online-pill" role="status">
              <span className="dash-pulse-dot" aria-hidden="true">
                <span className="dot-core" />
                <span className="dot-ring" />
              </span>
              <span>SISTEMA ONLINE</span>
            </div>
          </div>
        </header>

        {/* MÉTRICAS MINIMALISTAS */}
        <section className="dash-stats-grid" aria-label="Resumo da agenda">
          <div className="dash-stat-card">
            <div className="dash-stat-icon primary">
              <FaCalendarAlt size={18} aria-hidden="true" />
            </div>
            <div className="dash-stat-info">
              <span>Eventos Publicados</span>
              <strong>{activeEvents}</strong>
            </div>
          </div>

          <div className="dash-stat-card">
            <div className="dash-stat-icon neutral">
              <FaList size={18} aria-hidden="true" />
            </div>
            <div className="dash-stat-info">
              <span>Total de Eventos (Histórico)</span>
              <strong>{myEvents.length}</strong>
            </div>
          </div>
        </section>

        {/* ALERTA FINANCEIRO STRIPE */}
        {needsStripeOnboarding && (
          <section className="dash-stripe-banner" role="region" aria-label="Configuração financeira">
            <div className="stripe-banner-body">
              <div className="stripe-alert-icon" aria-hidden="true">
                <FaExclamationTriangle size={18} />
              </div>
              <div className="stripe-banner-copy">
                <h3>Recebimento de vendas pendente</h3>
                <p>
                  Para organizar eventos com venda de ingressos e receber seus repasses, conecte sua conta bancária na processadora segura (Stripe).
                </p>
              </div>
            </div>

            <button
              type="button"
              className="dash-btn-stripe"
              onClick={handleConnectStripe}
            >
              <FaWallet size={14} aria-hidden="true" />
              <span>Conectar Conta Bancária</span>
            </button>
          </section>
        )}

        {/* CABEÇALHO DA LISTA DE EVENTOS */}
        <div className="dash-section-bar">
          <div className="dash-section-title">
            <h2>Gerenciar Agenda</h2>
            <span className="dash-count-badge">{myEvents.length}</span>
          </div>

          <button
            type="button"
            className="dash-btn-primary"
            onClick={() => router.push('/admin/new')}
          >
            <FaPlus size={12} aria-hidden="true" />
            <span>Novo Evento</span>
          </button>
        </div>

        {/* LISTA DE EVENTOS */}
        <section className="dash-events-list" aria-label="Meus eventos">
          {myEvents.length === 0 ? (
            <div className="dash-empty-card">
              <div className="empty-icon-circle" aria-hidden="true">
                <FaCalendarAlt size={20} />
              </div>
              <h3>Nenhum evento na agenda ainda</h3>
              <p>Crie seu primeiro evento para começar a divulgar e gerenciar ingressos.</p>
              <button
                type="button"
                className="dash-btn-primary"
                onClick={() => router.push('/admin/new')}
              >
                <FaPlus size={12} aria-hidden="true" />
                <span>Criar Primeiro Evento</span>
              </button>
            </div>
          ) : (
            myEvents.map((event) => {
              const eventId = event.id || event._id;
              const eventDate = new Date(event.eventDate || event.date);

              return (
                <article key={eventId} className="dash-event-row">
                  <div className="dash-event-main">
                    <div className="dash-event-thumb">
                      <img
                        src={
                          event.imageUrl ||
                          'https://placehold.co/320x200/f2effb/6D00FF?text=Vibz'
                        }
                        alt={event.title || 'Capa do evento'}
                        onError={(e) => {
                          e.currentTarget.src =
                            'https://placehold.co/320x200/f2effb/6D00FF?text=Vibz';
                        }}
                      />
                    </div>

                    <div className="dash-event-details">
                      <div className="dash-event-title-row">
                        <h3>{event.title}</h3>
                        {event.highlightStatus === 'paid' && (
                          <FaStar
                            className="dash-star-icon"
                            title="Evento em destaque"
                            aria-label="Evento em destaque"
                          />
                        )}
                      </div>

                      <p className="dash-event-meta">
                        {eventDate.toLocaleDateString('pt-BR')} •{' '}
                        {event.city || event.location}
                      </p>

                      <div className="dash-badges-row">
                        <span
                          className={`dash-pill ${
                            event.status === 'approved'
                              ? 'pill-published'
                              : 'pill-hidden'
                          }`}
                        >
                          {event.status === 'approved' ? 'Publicado' : 'Oculto'}
                        </span>

                        {event.highlightStatus === 'approved_waiting_payment' ? (
                          <a
                            href={event.highlightPaymentLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dash-pill pill-pay-highlight"
                          >
                            <FaBolt size={10} aria-hidden="true" />
                            <span>Pagar Destaque</span>
                          </a>
                        ) : event.highlightStatus === 'paid' || event.isFeatured ? (
                          <span className="dash-pill pill-featured">
                            <FaStar size={10} aria-hidden="true" />
                            <span>Patrocinado</span>
                          </span>
                        ) : (
                          event.status === 'approved' && (
                            <button
                              type="button"
                              className="dash-pill pill-request-highlight"
                              onClick={() =>
                                router.push(`/eventos/editar/${eventId}`)
                              }
                            >
                              <FaArrowUp size={10} aria-hidden="true" />
                              <span>Destacar</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* AÇÕES DO EVENTO */}
                  <div className="dash-event-actions">
                    <button
                      type="button"
                      className="dash-action-btn"
                      onClick={() => router.push(`/admin/checkin/${eventId}`)}
                      title="Validar Ingressos na Portaria"
                    >
                      <FaQrcode size={13} aria-hidden="true" />
                      <span>Validador</span>
                    </button>

                    <button
                      type="button"
                      className="dash-action-btn"
                      onClick={() =>
                        router.push(`/eventos/${eventId}/participantes`)
                      }
                      title="Controle de Participantes e Portaria"
                    >
                      <FaUserFriends size={14} aria-hidden="true" />
                      <span>Participantes</span>
                    </button>

                    <button
                      type="button"
                      className="dash-action-btn action-edit"
                      onClick={() => router.push(`/eventos/editar/${eventId}`)}
                    >
                      <FaEdit size={13} aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default function Dashboard() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
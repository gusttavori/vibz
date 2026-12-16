'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import EventCard from '@/components/EventCard';
import toast, { Toaster } from 'react-hot-toast';
import {
  FaEdit,
  FaTicketAlt,
  FaHeart,
  FaSearch,
  FaCalendarDay,
  FaMapMarkerAlt,
  FaQrcode,
  FaTimes,
  FaDownload,
  FaCheckCircle
} from 'react-icons/fa';
import './UserProfile.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

// --- SKELETON UNIFICADO ---
const ProfileSkeleton = () => (
  <div
    className="user-profile-container"
    aria-busy="true"
    aria-label="Carregando perfil do usuário"
  >
    <Header />
    <div className="profile-header-wrapper">
      <div className="skeleton-cover skeleton-pulse" />
      <div className="profile-details-container">
        <div className="skeleton-avatar skeleton-pulse" />
        <div className="profile-texts" style={{ width: '100%', maxWidth: '320px' }}>
          <div
            className="skeleton-text skeleton-pulse"
            style={{ height: '28px', width: '72%' }}
          />
          <div
            className="skeleton-text skeleton-pulse"
            style={{ height: '18px', width: '52%' }}
          />
        </div>
      </div>
    </div>

    <div className="profile-body">
      <div
        className="skeleton-box skeleton-pulse"
        style={{
          width: '340px',
          maxWidth: '100%',
          height: '48px',
          margin: '0 auto 32px',
          borderRadius: '9999px'
        }}
      />
      <div className="tickets-grid">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="skeleton-box skeleton-pulse"
            style={{ height: '116px', borderRadius: '20px' }}
          />
        ))}
      </div>
    </div>
    <Footer />
  </div>
);

export default function UserProfile() {
  const router = useRouter();

  // Estados Globais
  const [loading, setLoading] = useState(true);
  const [userData, setUserData] = useState(null);
  const [profileImage, setProfileImage] = useState('');

  // Estados de Ingressos e Favoritos
  const [favoritedEvents, setFavoritedEvents] = useState([]);
  const [tickets, setTickets] = useState([]);

  // Controle de Abas e Modais
  const [mainTab, setMainTab] = useState('ingressos');
  const [ticketTab, setTicketTab] = useState('valid'); // 'valid' = Próximos, 'history' = Histórico
  const [selectedTicket, setSelectedTicket] = useState(null);

  useEffect(() => {
    const fetchAllData = async () => {
      try {
        // 1. Busca Usuário e Favoritos via Cookie
        const profileRes = await fetch(`${API_BASE_URL}/users/me`, {
          credentials: 'include',
          cache: 'no-store'
        });

        if (!profileRes.ok) {
          if (profileRes.status === 401 || profileRes.status === 403) {
            localStorage.clear();
            toast.error('Sua sessão expirou. Faça login novamente.');
            return router.push('/login');
          }
          throw new Error('Erro ao carregar perfil do usuário.');
        }

        const profileData = await profileRes.json();
        const userObj = profileData.user || profileData;
        setUserData(userObj);
        setProfileImage(
          userObj.profilePicture ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(
              userObj.name || 'User'
            )}&background=6D00FF&color=fff`
        );
        setFavoritedEvents(profileData.favoritedEvents || userObj.favoritedEvents || []);

        // 2. Busca Ingressos via Cookie
        try {
          const ticketsRes = await fetch(`${API_BASE_URL}/tickets/my-tickets`, {
            credentials: 'include',
            cache: 'no-store'
          });

          if (ticketsRes.ok) {
            const ticketsData = await ticketsRes.json();
            setTickets(ticketsData);
          } else {
            console.warn('Aviso: Rota de ingressos retornou erro do servidor.');
          }
        } catch (ticketErr) {
          console.warn('Aviso: Falha ao buscar ingressos.', ticketErr);
        }
      } catch (err) {
        console.error('Erro geral no perfil:', err);
        toast.error('Erro ao carregar dados do perfil.');
      } finally {
        setLoading(false);
      }
    };
    fetchAllData();
  }, [router]);

  // Fechar modal com ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && selectedTicket) {
        closeTicket();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedTicket]);

  // Favoritos
  const handleToggleFavorite = async (eventId, isFavoriting) => {
    if (!isFavoriting) {
      setFavoritedEvents((prev) => prev.filter((e) => (e.id || e._id) !== eventId));
      toast.success('Removido dos favoritos.');
    }

    try {
      let res = await fetch(`${API_BASE_URL}/users/toggle-favorite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ eventId })
      });

      if (!res.ok && res.status === 404) {
        const userId = localStorage.getItem('userId');
        res = await fetch(`${API_BASE_URL}/events/${eventId}/favorite`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ userId, isFavoriting })
        });
      }

      if (!res.ok) {
        if (res.status === 401) router.push('/login');
        throw new Error('Falha na API');
      }
      if (isFavoriting) toast.success('Evento favoritado!');
    } catch (e) {
      toast.error('Erro ao sincronizar.');
      if (!isFavoriting) setTimeout(() => window.location.reload(), 1000);
    }
  };

  // Download PDF do ingresso
  const handleDownloadPDF = async (ticketId, eventTitle) => {
    const toastId = toast.loading('Gerando PDF...');

    try {
      const res = await fetch(`${API_BASE_URL}/tickets/${ticketId}/download`, {
        credentials: 'include'
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Ingresso_${eventTitle || 'Vibz'}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        toast.success('Download concluído!', { id: toastId });
      } else {
        if (res.status === 401) router.push('/login');
        toast.error('Erro ao baixar.', { id: toastId });
      }
    } catch (e) {
      toast.error('Erro de conexão.', { id: toastId });
    }
  };

  const formatText = (text) => {
    if (!text) return '';
    return text
      .toString()
      .replace(/(\d+)\s*[oO°]/g, '$1º')
      .replace(/(\d+)\s*[aAª]/g, '$1ª');
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Data não definida';
    try {
      const cleanDate = dateString.toString().includes('T')
        ? dateString.split('T')[0]
        : dateString;
      const [year, month, day] = cleanDate.split('-');
      const date = new Date(year, month - 1, day);
      return date
        .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
        .replace('.', '');
    } catch (e) {
      return 'Erro na data';
    }
  };

  const getTicketTypeName = (ticketType) => {
    if (!ticketType) return 'Ingresso';
    return typeof ticketType === 'object' ? ticketType.name || 'Ingresso' : ticketType;
  };

  // Filtragem de datas dos ingressos
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const getTicketDate = (ticket) => {
    const dateStr =
      ticket.ticketType?.activityDate ||
      ticket.event?.eventDate ||
      ticket.event?.date ||
      ticket.event?.createdAt;
    if (!dateStr) return new Date();
    try {
      const cleanDate = dateStr.toString().includes('T')
        ? dateStr.split('T')[0]
        : dateStr;
      const [year, month, day] = cleanDate.split('-');
      return new Date(year, month - 1, day);
    } catch (e) {
      return new Date();
    }
  };

  const activeTickets = tickets.filter((t) => t.event !== null);
  const upcomingTickets = activeTickets.filter((t) => getTicketDate(t) >= today);
  const historyTickets = activeTickets.filter((t) => getTicketDate(t) < today);
  const currentTicketsList = ticketTab === 'valid' ? upcomingTickets : historyTickets;

  const openTicket = (ticket) => setSelectedTicket(ticket);
  const closeTicket = () => setSelectedTicket(null);

  const handleTicketKeyDown = (e, ticket) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openTicket(ticket);
    }
  };

  if (loading) return <ProfileSkeleton />;

  return (
    <div className="user-profile-container">
      <Toaster position="top-center" />
      <Header />

      {/* CABEÇALHO DO PERFIL */}
      {userData && (
        <section className="profile-header-wrapper" aria-label="Informações do perfil">
          <div className="profile-cover" aria-hidden="true">
            {userData.coverPicture ? (
              <img src={userData.coverPicture} alt="" />
            ) : (
              <div className="default-cover-gradient">
                <div className="cover-orb orb-left" />
                <div className="cover-orb orb-right" />
              </div>
            )}
          </div>

          <div className="profile-details-container">
            <div className="profile-avatar">
              <img
                src={profileImage}
                alt={`Foto de perfil de ${userData.name}`}
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    userData.name || 'User'
                  )}&background=6D00FF&color=fff`;
                }}
              />
            </div>

            <div className="profile-texts">
              <h1>{userData.name}</h1>
              <p>{userData.email}</p>

              <div className="profile-quick-stats">
                <span className="profile-stat-pill">
                  <FaTicketAlt size={11} aria-hidden="true" />
                  {upcomingTickets.length}{' '}
                  {upcomingTickets.length === 1 ? 'ingresso ativo' : 'ingressos ativos'}
                </span>
                <span className="profile-stat-pill">
                  <FaHeart size={11} aria-hidden="true" />
                  {favoritedEvents.length}{' '}
                  {favoritedEvents.length === 1 ? 'evento salvo' : 'eventos salvos'}
                </span>
              </div>
            </div>

            <div className="profile-buttons">
              <button
                type="button"
                className="btn-outline-minimal"
                onClick={() => router.push('/perfil/editar')}
                aria-label="Editar seu perfil"
              >
                <FaEdit aria-hidden="true" /> Editar Perfil
              </button>
            </div>
          </div>
        </section>
      )}

      <main id="conteudo-principal" className="profile-body" tabIndex="-1">
        {/* SUPER TABS (SEGMENTED PILL CONTROL) */}
        <div className="super-tabs-container">
          <div className="super-tabs" role="tablist" aria-label="Navegação do Perfil">
            <button
              type="button"
              className={`super-tab-btn ${mainTab === 'ingressos' ? 'active' : ''}`}
              onClick={() => setMainTab('ingressos')}
              role="tab"
              aria-selected={mainTab === 'ingressos'}
              aria-controls="panel-ingressos"
              id="tab-ingressos"
            >
              <FaTicketAlt aria-hidden="true" />
              <span>Meus Ingressos</span>
              {activeTickets.length > 0 && (
                <span className="tab-count-badge">{activeTickets.length}</span>
              )}
            </button>

            <button
              type="button"
              className={`super-tab-btn ${mainTab === 'favoritos' ? 'active' : ''}`}
              onClick={() => setMainTab('favoritos')}
              role="tab"
              aria-selected={mainTab === 'favoritos'}
              aria-controls="panel-favoritos"
              id="tab-favoritos"
            >
              <FaHeart aria-hidden="true" />
              <span>Eventos Salvos</span>
              {favoritedEvents.length > 0 && (
                <span className="tab-count-badge">{favoritedEvents.length}</span>
              )}
            </button>
          </div>
        </div>

        {/* ABA 1: INGRESSOS */}
        {mainTab === 'ingressos' && (
          <div
            className="tab-content animate-fade-in"
            role="tabpanel"
            id="panel-ingressos"
            aria-labelledby="tab-ingressos"
          >
            <div className="sub-tabs-wrapper" role="tablist" aria-label="Filtro de Ingressos">
              <button
                type="button"
                className={`sub-tab-btn ${ticketTab === 'valid' ? 'active' : ''}`}
                onClick={() => setTicketTab('valid')}
                role="tab"
                aria-selected={ticketTab === 'valid'}
              >
                Próximos Eventos
                <span className="sub-tab-count">{upcomingTickets.length}</span>
              </button>

              <button
                type="button"
                className={`sub-tab-btn ${ticketTab === 'history' ? 'active' : ''}`}
                onClick={() => setTicketTab('history')}
                role="tab"
                aria-selected={ticketTab === 'history'}
              >
                Histórico
                <span className="sub-tab-count">{historyTickets.length}</span>
              </button>
            </div>

            <div className="tickets-grid">
              {currentTicketsList.length === 0 ? (
                <div className="empty-wallet" role="status">
                  <div className="empty-icon-circle" aria-hidden="true">
                    <FaTicketAlt />
                  </div>
                  <h3>
                    {ticketTab === 'valid'
                      ? 'Nenhum ingresso próximo'
                      : 'Nenhum ingresso no histórico'}
                  </h3>
                  <p>
                    {ticketTab === 'valid'
                      ? 'Seus ingressos garantidos para os próximos eventos aparecerão aqui.'
                      : 'Eventos anteriores que você participou ficarão salvos neste histórico.'}
                  </p>
                  <Link href="/" className="btn-explore-purple">
                    <FaSearch size={13} aria-hidden="true" /> Explorar Eventos
                  </Link>
                </div>
              ) : (
                currentTicketsList.map((ticket) => {
                  const dateToShow =
                    ticket.ticketType?.activityDate ||
                    ticket.event?.date ||
                    ticket.event?.eventDate;
                  const ticketTypeName = getTicketTypeName(ticket.ticketType);
                  const isUsed = ticket.status !== 'valid';

                  return (
                    <article
                      key={ticket.id || ticket._id}
                      className={`wallet-ticket-card ${isUsed ? 'is-past-or-used' : ''}`}
                      onClick={() => openTicket(ticket)}
                      onKeyDown={(e) => handleTicketKeyDown(e, ticket)}
                      role="button"
                      tabIndex="0"
                      aria-label={`Abrir ingresso de ${formatText(ticket.event?.title)}`}
                    >
                      <div className="wallet-ticket-image" aria-hidden="true">
                        <img
                          src={ticket.event?.imageUrl || '/img/default-event.jpg'}
                          alt=""
                        />
                      </div>

                      <div className="wallet-ticket-info">
                        <div className="wallet-badges-row">
                          <span className="wallet-ticket-badge">
                            {formatText(ticketTypeName)}
                          </span>
                          <span
                            className={`wallet-mini-status ${
                              isUsed ? 'used' : 'valid'
                            }`}
                          >
                            {isUsed ? 'Utilizado' : 'Válido'}
                          </span>
                        </div>

                        <h3>{formatText(ticket.event?.title)}</h3>

                        <div className="wallet-ticket-meta">
                          <span>
                            <FaCalendarDay aria-hidden="true" /> {formatDate(dateToShow)}
                          </span>
                          <span className="dot-separator" aria-hidden="true">
                            •
                          </span>
                          <span>
                            <FaMapMarkerAlt aria-hidden="true" />{' '}
                            {ticket.event?.location ||
                              ticket.event?.city ||
                              'Local não informado'}
                          </span>
                        </div>
                      </div>

                      <div className="wallet-ticket-stub" aria-hidden="true">
                        <span className="stub-notch notch-top" />
                        <span className="stub-notch notch-bottom" />
                        <div className="qr-hint-btn">
                          <FaQrcode />
                        </div>
                        <span className="qr-hint-label">Ver QR</span>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ABA 2: FAVORITOS */}
        {mainTab === 'favoritos' && (
          <div
            className="tab-content animate-fade-in"
            role="tabpanel"
            id="panel-favoritos"
            aria-labelledby="tab-favoritos"
          >
            {favoritedEvents.length > 0 ? (
              <div className="favorites-grid">
                {favoritedEvents.map((event) => (
                  <EventCard
                    key={event.id || event._id}
                    event={{ ...event, id: event.id || event._id }}
                    isUserLoggedIn={true}
                    onToggleFavorite={handleToggleFavorite}
                    isFavorited={true}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-wallet" role="status">
                <div className="empty-icon-circle" aria-hidden="true">
                  <FaHeart />
                </div>
                <h3>Nenhum evento salvo</h3>
                <p>
                  Toque no coração nos cards da página inicial para guardar seus eventos
                  favoritos aqui.
                </p>
                <Link href="/" className="btn-explore-purple">
                  <FaSearch size={13} aria-hidden="true" /> Explorar Eventos
                </Link>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL DO QR CODE */}
      {selectedTicket && (
        <div
          className="modal-overlay"
          onClick={closeTicket}
          role="dialog"
          aria-modal="true"
          aria-label={`Ingresso para ${formatText(selectedTicket.event?.title)}`}
        >
          <div className="ticket-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-modal"
              onClick={closeTicket}
              aria-label="Fechar ingresso"
              autoFocus
            >
              <FaTimes aria-hidden="true" />
            </button>

            <div
              className="modal-event-image"
              style={{
                backgroundImage: `url(${
                  selectedTicket.event?.imageUrl || '/img/default-event.jpg'
                })`
              }}
              aria-hidden="true"
            >
              <div className="modal-overlay-gradient" />
              <div className="modal-header-text">
                <span className="modal-ticket-tag">
                  {formatText(getTicketTypeName(selectedTicket.ticketType))}
                </span>
                <h2>{formatText(selectedTicket.event?.title)}</h2>
              </div>
            </div>

            <div className="modal-body">
              <div className="qr-container">
                {selectedTicket.qrCodeData ? (
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                      selectedTicket.qrCodeData
                    )}&color=6D00FF`}
                    alt="QR Code do seu ingresso. Apresente na entrada."
                    className="qr-image"
                  />
                ) : (
                  <div className="qr-loading" role="status">
                    Código não encontrado
                  </div>
                )}
                <p className="qr-code-text">Apresente este código na entrada</p>
              </div>

              <div className="modal-ticket-divider" aria-hidden="true">
                <span className="modal-notch left" />
                <span className="modal-notch right" />
              </div>

              <div className="ticket-info-block">
                <div className="info-row">
                  <span>Titular</span>
                  <strong>{selectedTicket.user?.name || userData?.name || 'Você'}</strong>
                </div>
                <div className="info-row">
                  <span>Categoria</span>
                  <strong>{formatText(getTicketTypeName(selectedTicket.ticketType))}</strong>
                </div>
                <div className="info-row">
                  <span>Data</span>
                  <strong>
                    {formatDate(
                      selectedTicket.ticketType?.activityDate ||
                        selectedTicket.event?.date ||
                        selectedTicket.event?.eventDate
                    )}
                  </strong>
                </div>
                {(selectedTicket.event?.location || selectedTicket.event?.city) && (
                  <div className="info-row">
                    <span>Local</span>
                    <strong>
                      {selectedTicket.event?.location || selectedTicket.event?.city}
                    </strong>
                  </div>
                )}

                <div className="status-row">
                  <span
                    className={`status-pill ${selectedTicket.status}`}
                    role="status"
                    aria-label={`Status do ingresso: ${
                      selectedTicket.status === 'valid'
                        ? 'Pronto para uso'
                        : 'Já utilizado'
                    }`}
                  >
                    {selectedTicket.status === 'valid' && (
                      <FaCheckCircle size={14} aria-hidden="true" />
                    )}
                    {selectedTicket.status === 'valid'
                      ? 'PRONTO PARA USO'
                      : 'JÁ UTILIZADO'}
                  </span>
                </div>

                <button
                  type="button"
                  className="btn-download-pdf"
                  onClick={() =>
                    handleDownloadPDF(selectedTicket.id, selectedTicket.event?.title)
                  }
                  aria-label="Fazer download do ingresso original em PDF"
                >
                  <FaDownload aria-hidden="true" /> Baixar PDF Original
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
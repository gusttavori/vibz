'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  FaMapMarkerAlt,
  FaInstagram,
  FaCalendarDay,
  FaExternalLinkAlt,
  FaUber,
  FaHamburger,
  FaGlassMartiniAlt,
  FaHotel,
  FaTicketAlt,
  FaPlus,
  FaMinus,
  FaClock,
  FaTimes,
  FaShareAlt,
  FaArrowLeft,
  FaChevronDown,
  FaChevronRight,
  FaHeart,
  FaRegHeart
} from 'react-icons/fa';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import toast, { Toaster } from 'react-hot-toast';
import './EventoDetalhes.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const createEventSlug = (title) => {
  if (!title) return '';
  return title
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};

const EventDetailsSkeleton = () => (
  <div className="vibz-details-page" aria-busy="true" aria-label="Carregando detalhes do evento">
    <Header />
    <main className="vibz-content">
      <div className="skeleton-topbar skeleton-pulse" />
      <div className="vibz-grid">
        <div className="vibz-main">
          <div className="skeleton-banner skeleton-pulse" />
          <div className="skeleton-title skeleton-pulse" />
          <div className="skeleton-meta skeleton-pulse" />
          <div className="skeleton-text-block skeleton-pulse" />
        </div>
        <aside className="vibz-sidebar">
          <div className="skeleton-sidebar-card skeleton-pulse" />
        </aside>
      </div>
    </main>
    <Footer />
  </div>
);

export default function EventoClient() {
  const params = useParams();
  const router = useRouter();
  const idOrSlug = params?.id;
  const ticketsSectionRef = useRef(null);

  const [evento, setEvento] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ticketQuantities, setTicketQuantities] = useState({});
  const [ownedTickets, setOwnedTickets] = useState([]);
  const [selectedDayTab, setSelectedDayTab] = useState(0);

  // Estados de usuário e favorito
  const [currentUserId, setCurrentUserId] = useState(null);
  const [isFavorited, setIsFavorited] = useState(false);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);

  // Estado da descrição minimizada/expandida
  const [isDescExpanded, setIsDescExpanded] = useState(false);

  // Estados do modal de formulário personalizado
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [customFormData, setCustomFormData] = useState({});
  const [formSchema, setFormSchema] = useState([]);

  useEffect(() => {
    if (!idOrSlug) return;
    let isMounted = true;

    fetch(`${API_BASE_URL}/events/${encodeURIComponent(idOrSlug)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Evento não encontrado');
        return res.json();
      })
      .then((data) => {
        if (!isMounted) return;

        setEvento(data);
        const realEventId = data.id || data._id;

        if (data.formSchema) {
          try {
            const parsedSchema =
              typeof data.formSchema === 'string'
                ? JSON.parse(data.formSchema)
                : data.formSchema;
            setFormSchema(Array.isArray(parsedSchema) ? parsedSchema : []);
          } catch (e) {
            console.error('Erro ao parsear formSchema', e);
          }
        }

        setLoading(false);

        // Verifica sessão real via cookie para carregar ingressos e status de favorito
        fetch(`${API_BASE_URL}/auth/me`, {
          method: 'GET',
          credentials: 'include'
        })
          .then((res) => {
            if (!res.ok) {
              if (res.status === 401 && typeof window !== 'undefined') {
                localStorage.removeItem('userId');
              }
              return null;
            }
            return res.json();
          })
          .then((authData) => {
            if (!isMounted) return;
            const userId = authData?.user?.id || authData?.user?._id || null;
            setCurrentUserId(userId);

            if (!userId || !realEventId) {
              setIsFavorited(false);
              return;
            }

            // Busca favoritos do usuário
            fetch(`${API_BASE_URL}/users/${userId}/favorites`, {
              credentials: 'include'
            })
              .then((res) => (res.ok ? res.json() : []))
              .then((favList) => {
                if (!isMounted || !Array.isArray(favList)) return;
                const found = favList.some(
                  (item) => String(item.id || item._id) === String(realEventId)
                );
                setIsFavorited(found);
              })
              .catch((err) => console.error('Erro ao buscar favoritos:', err));

            // Busca histórico de ingressos do usuário neste evento
            fetch(`${API_BASE_URL}/tickets/my-tickets`, {
              credentials: 'include'
            })
              .then((res) => {
                if (res.status === 401) {
                  localStorage.removeItem('userId');
                  return [];
                }
                return res.ok ? res.json() : [];
              })
              .then((ticketData) => {
                if (!isMounted || !Array.isArray(ticketData)) return;
                const userTks = ticketData.filter(
                  (t) =>
                    (String(t.event?.id || t.event?._id) === String(realEventId) ||
                      String(t.eventId) === String(realEventId)) &&
                    t.status !== 'cancelled'
                );
                setOwnedTickets(userTks);
              })
              .catch((err) =>
                console.error('Erro ao buscar histórico de ingressos:', err)
              );
          })
          .catch(() => {
            if (isMounted) setCurrentUserId(null);
          });
      })
      .catch(() => {
        if (!isMounted) return;
        toast.error('Erro ao carregar evento.');
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [idOrSlug]);

  if (loading) return <EventDetailsSkeleton />;

  if (!evento) {
    return (
      <div className="vibz-details-page">
        <Header />
        <main className="vibz-not-found" role="alert">
          <div className="not-found-card">
            <h2>Evento não encontrado</h2>
            <p>Este evento pode ter sido removido ou o link está incorreto.</p>
            <Link href="/eventos" className="vibz-btn-primary">
              Explorar outros eventos
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const displayDate = new Date(evento.date || evento.createdAt);
  const hasInternalTickets =
    Array.isArray(evento.tickets) && evento.tickets.length > 0;

  // ==============================================================
  // FAVORITAR / DESFAVORITAR EVENTO
  // ==============================================================
  const handleToggleFavorite = async () => {
    if (isFavoriteLoading) return;

    const eventId = evento.id || evento._id;
    if (!currentUserId) {
      toast.error('Faça login para favoritar.');
      router.push('/login');
      return;
    }

    const nextFavorited = !isFavorited;
    setIsFavorited(nextFavorited);
    setIsFavoriteLoading(true);

    try {
      let response = await fetch(`${API_BASE_URL}/users/toggle-favorite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ eventId })
      });

      if (response.status === 404) {
        response = await fetch(`${API_BASE_URL}/events/${eventId}/favorite`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            userId: currentUserId,
            isFavoriting: nextFavorited
          })
        });
      }

      if (response.status === 401) {
        setIsFavorited(!nextFavorited);
        setCurrentUserId(null);
        localStorage.removeItem('userId');
        toast.error('Sua sessão expirou. Faça login para favoritar.');
        router.push('/login');
        return;
      }

      if (!response.ok) {
        setIsFavorited(!nextFavorited);
        toast.error('Erro ao atualizar favoritos.');
        return;
      }

      const data = await response.json();
      toast.success(
        data.message ||
          (nextFavorited ? 'Adicionado aos favoritos!' : 'Removido dos favoritos.')
      );
    } catch (error) {
      setIsFavorited(!nextFavorited);
      toast.error('Erro de conexão.');
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  // ==============================================================
  // LEITURA DOS ORGANIZADORES
  // ==============================================================
  let organizersList = [];

  if (evento.organizerInfo) {
    try {
      let parsedOrg =
        typeof evento.organizerInfo === 'string'
          ? JSON.parse(evento.organizerInfo)
          : evento.organizerInfo;

      if (typeof parsedOrg === 'string') {
        parsedOrg = JSON.parse(parsedOrg);
      }

      organizersList = Array.isArray(parsedOrg) ? parsedOrg : [parsedOrg];
    } catch (e) {
      organizersList = [{ name: evento.organizerInfo }];
    }
  }

  organizersList = organizersList.filter(
    (org) => org && org.name && org.name.trim() !== ''
  );

  if (organizersList.length === 0) {
    organizersList = [{ name: 'Organização do Evento' }];
  }

  // ==============================================================
  // ABAS DE DIAS E FILTRO DE INGRESSOS
  // ==============================================================
  const uniqueDatesSet = new Set();

  if (evento.tickets && evento.tickets.length > 0) {
    evento.tickets.forEach((ticket) => {
      if (ticket.activityDate) {
        const tDate = String(ticket.activityDate).split('T')[0];
        uniqueDatesSet.add(tDate);
      }
    });
  }

  const uniqueDatesArray = Array.from(uniqueDatesSet).sort();

  if (uniqueDatesArray.length === 0) {
    const fallbackDate = String(evento.date || evento.createdAt).split('T')[0];
    uniqueDatesArray.push(fallbackDate);
  }

  const dayTabs = uniqueDatesArray.map((dateStr, index) => {
    const sessionDate = new Date(`${dateStr}T12:00:00`);
    const formattedDate = sessionDate.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit'
    });

    return {
      index,
      label: `Dia ${index + 1} (${formattedDate})`,
      dateString: dateStr
    };
  });

  const currentDayTab = dayTabs[selectedDayTab] || dayTabs[0];

  const filteredTickets = (evento.tickets || []).filter((ticket) => {
    if (ticket.activityDate && currentDayTab.dateString) {
      const tDate = String(ticket.activityDate).split('T')[0];
      return tDate === currentDayTab.dateString;
    }
    return selectedDayTab === 0;
  });

  const assignedTicketsCount = (evento.tickets || []).filter(
    (t) => !!t.activityDate
  ).length;

  const ticketsToDisplay =
    assignedTicketsCount === 0 && selectedDayTab === 0
      ? evento.tickets || []
      : filteredTickets;

  const toMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  };

  const isTicketExpired = (ticket) => {
    if (!ticket.activityDate || !ticket.startTime) return false;

    const datePart = String(ticket.activityDate).split('T')[0];
    const timePart = ticket.startTime.substring(0, 5);
    const ticketDateTime = new Date(`${datePart}T${timePart}:00`);
    const now = new Date();
    const limitTime = new Date(ticketDateTime.getTime() - 5 * 60000);

    return now >= limitTime;
  };

  const handleQuantityChange = (ticketData, delta) => {
    const isAuthenticated =
      typeof window !== 'undefined' &&
      Boolean(
        currentUserId ||
          localStorage.getItem('userId') ||
          localStorage.getItem('userName')
      );

    if (!isAuthenticated && delta > 0) {
      toast.error('Faça login para selecionar ingressos.');
      router.push('/login');
      return;
    }

    const ticket =
      typeof ticketData === 'string'
        ? evento.tickets.find((t) => (t.id || t._id) === ticketData)
        : ticketData;
    if (!ticket) return;

    const getBaseName = (name) => {
      if (!name) return '';
      return name.split(/[-|:]/)[0].trim();
    };

    const baseName = getBaseName(ticket.name);
    const tId = ticket.id || ticket._id;

    const maxPerUser = ticket.maxPerUser || 1;
    const available = (ticket.quantity || 0) - (ticket.sold || 0);
    const currentQty = ticketQuantities[tId] || 0;

    if (delta > 0) {
      if (currentQty >= available) {
        toast.error('Estes ingressos esgotaram!');
        return;
      }

      const ownedCount = ownedTickets.filter(
        (t) => t.ticketType?.id === tId || t.ticketTypeId === tId
      ).length;

      if (currentQty + ownedCount >= maxPerUser) {
        toast.error(
          `Você atingiu o limite de ${maxPerUser} vaga(s) para "${baseName}".`
        );
        return;
      }

      let conflictDetected = false;

      const checkConflict = (existingTicket) => {
        if (conflictDetected || !existingTicket) return;
        if ((existingTicket.id || existingTicket._id) === tId) return;

        const existingBaseName = getBaseName(existingTicket.name);

        if (existingBaseName.toLowerCase() === baseName.toLowerCase()) {
          toast.error(
            `Você já selecionou ou garantiu uma vaga para "${baseName}".`
          );
          conflictDetected = true;
          return;
        }

        if (
          ticket.activityDate &&
          existingTicket.activityDate &&
          ticket.startTime &&
          existingTicket.startTime &&
          ticket.endTime &&
          existingTicket.endTime
        ) {
          const d1 = String(ticket.activityDate).split('T')[0];
          const d2 = String(existingTicket.activityDate).split('T')[0];

          if (d1 === d2) {
            const start1 = toMinutes(ticket.startTime);
            const end1 = toMinutes(ticket.endTime);
            const start2 = toMinutes(existingTicket.startTime);
            const end2 = toMinutes(existingTicket.endTime);

            if (Math.max(start1, start2) < Math.min(end1, end2)) {
              toast.error(
                `Conflito de horário! "${baseName}" acontece na mesma hora que "${existingBaseName}".`
              );
              conflictDetected = true;
            }
          }
        }
      };

      Object.keys(ticketQuantities).forEach((key) => {
        if (ticketQuantities[key] <= 0) return;
        const existingInCart = evento.tickets.find(
          (t) => (t.id || t._id) === key
        );
        checkConflict(existingInCart);
      });

      ownedTickets.forEach((owned) => {
        const existingOwned = evento.tickets.find(
          (t) =>
            (t.id || t._id) === (owned.ticketType?.id || owned.ticketTypeId)
        );
        checkConflict(existingOwned);
      });

      if (conflictDetected) return;
    }

    const newQty = Math.max(0, currentQty + delta);
    setTicketQuantities((prev) => ({ ...prev, [tId]: newQty }));
  };

  const totalSelectedTickets = Object.values(ticketQuantities).reduce(
    (acc, curr) => acc + curr,
    0
  );

  const totalSelectedCents = Object.entries(ticketQuantities).reduce(
    (acc, [tId, qty]) => {
      if (qty <= 0) return acc;
      const t = (evento.tickets || []).find(
        (item) => (item.id || item._id) === tId
      );
      const unitPrice = t && t.price ? Number(t.price) : 0;
      return acc + unitPrice * qty;
    },
    0
  );

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    const canonicalSlug =
      evento.slug || createEventSlug(evento.title) || evento.id || evento._id;
    const shareUrl = `${window.location.origin}/evento/${canonicalSlug}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: evento.title,
          text: `Confira ${evento.title} na Vibz!`,
          url: shareUrl
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link do evento copiado!');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  const handleContinueClick = () => {
    const isAuthenticated =
      typeof window !== 'undefined' &&
      Boolean(
        currentUserId ||
          localStorage.getItem('userId') ||
          localStorage.getItem('userName')
      );

    if (!isAuthenticated) {
      toast.error('Você precisa estar logado para garantir seu ingresso.');
      router.push('/login');
      return;
    }

    if (formSchema.length > 0) {
      const initialFormData = {};
      Object.keys(ticketQuantities).forEach((tId) => {
        if (ticketQuantities[tId] > 0) {
          initialFormData[tId] = {};
        }
      });
      setCustomFormData(initialFormData);
      setShowCheckoutModal(true);
    } else {
      submitFinalCheckout(null);
    }
  };

  const handleFormInputChange = (ticketId, fieldId, value) => {
    setCustomFormData((prev) => ({
      ...prev,
      [ticketId]: {
        ...prev[ticketId],
        [fieldId]: value
      }
    }));
  };

  const validateAndSubmitForm = (e) => {
    e.preventDefault();

    const formattedParticipantData = [];

    for (const [tId, answers] of Object.entries(customFormData)) {
      const mappedAnswers = {};
      formSchema.forEach((field) => {
        mappedAnswers[field.label] = answers[field.id] || '';
      });

      formattedParticipantData.push({
        ticketTypeId: tId,
        data: mappedAnswers
      });
    }

    submitFinalCheckout(formattedParticipantData);
  };

  const submitFinalCheckout = async (participantDataArray) => {
    const ticketsPayload = {};
    Object.entries(ticketQuantities).forEach(([tId, qty]) => {
      if (qty > 0) ticketsPayload[tId] = qty;
    });

    setIsProcessing(true);

    try {
      const bodyPayload = {
        eventId: evento.id || evento._id,
        tickets: ticketsPayload
      };

      if (participantDataArray) {
        bodyPayload.participantData = participantDataArray;
      }

      const response = await fetch(
        `${API_BASE_URL}/payments/create-checkout-session`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(bodyPayload)
        }
      );

      if (response.status === 401) {
        toast.error('Sua sessão expirou. Faça login para continuar.');
        router.push('/login');
        setIsProcessing(false);
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Erro ao processar ingresso.');
      }

      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.success(
          'Inscrição confirmada com sucesso! Verifique seu e-mail.'
        );
        setShowCheckoutModal(false);
        setTicketQuantities({});

        setTimeout(() => window.location.reload(), 1500);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const addressQuery = encodeURIComponent(`${evento.location}, ${evento.city}`);
  const locationNameUrl = encodeURIComponent(evento.location);

  const uberLink = `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[nickname]=${locationNameUrl}&dropoff[formatted_address]=${addressQuery}`;
  const hoteisLink = `https://www.google.com/maps/search/hoteis+perto+de+${addressQuery}`;
  const baresLink = `https://www.google.com/maps/search/bares+perto+de+${addressQuery}`;
  const restaurantesLink = `https://www.google.com/maps/search/restaurantes+perto+de+${addressQuery}`;
  const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${addressQuery}`;

  const renderTicketsCard = () => {
    if (!hasInternalTickets) {
      return (
        <div
          className="vibz-sidebar-card tickets-slot-card"
          ref={ticketsSectionRef}
        >
          <div className="sidebar-card-header">
            <div className="sidebar-icon-badge">
              <FaTicketAlt aria-hidden="true" />
            </div>
            <div>
              <h3>Ingressos</h3>
              <span className="sidebar-card-subtitle">
                {evento.externalUrl
                  ? 'Venda oficial externa'
                  : 'Evento informativo'}
              </span>
            </div>
          </div>

          <p className="external-text">
            {evento.externalUrl
              ? 'As vendas ou inscrições oficiais acontecem diretamente no canal do organizador.'
              : 'Consulte os canais da organização para detalhes sobre entrada e programação.'}
          </p>

          {evento.externalUrl && (
            <a
              href={evento.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="vibz-btn-primary"
            >
              <span>Acessar Site Oficial</span>
              <FaExternalLinkAlt size={12} aria-hidden="true" />
            </a>
          )}
        </div>
      );
    }

    return (
      <div
        className="vibz-sidebar-card tickets-card tickets-slot-card"
        id="ingressos-box"
        ref={ticketsSectionRef}
      >
        <div className="sidebar-card-header">
          <div className="sidebar-icon-badge">
            <FaTicketAlt aria-hidden="true" />
          </div>
          <div>
            <h3>Ingressos</h3>
            <span className="sidebar-card-subtitle">
              Selecione para continuar
            </span>
          </div>
        </div>

        {dayTabs.length > 1 && (
          <div
            className="vibz-day-tabs"
            role="tablist"
            aria-label="Dias do evento"
          >
            {dayTabs.map((tab) => (
              <button
                key={tab.index}
                type="button"
                role="tab"
                aria-selected={selectedDayTab === tab.index}
                className={`vibz-day-tab ${
                  selectedDayTab === tab.index ? 'active' : ''
                }`}
                onClick={() => setSelectedDayTab(tab.index)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <div className="vibz-ticket-selector">
          {ticketsToDisplay.length > 0 ? (
            ticketsToDisplay.map((ticket) => {
              const tId = ticket.id || ticket._id;
              const qty = ticketQuantities[tId] || 0;

              const isFree = !ticket.price || parseInt(ticket.price, 10) === 0;
              const available = (ticket.quantity || 0) - (ticket.sold || 0);
              const isSoldOut = available <= 0;
              const isExpired = isTicketExpired(ticket);
              const maxPerUser = ticket.maxPerUser || 1;
              const ownedCount = ownedTickets.filter(
                (t) => t.ticketType?.id === tId || t.ticketTypeId === tId
              ).length;
              const canAddMore =
                !isSoldOut &&
                !isExpired &&
                qty + ownedCount < maxPerUser &&
                qty < available;

              return (
                <div
                  key={tId}
                  className={`vibz-ticket-row ${qty > 0 ? 'selected' : ''} ${
                    isSoldOut || isExpired ? 'sold-out' : ''
                  }`}
                >
                  <div className="ticket-details">
                    <div className="ticket-title-row">
                      <strong>{ticket.name}</strong>
                      {!isSoldOut &&
                        !isExpired &&
                        available <= 10 &&
                        available > 0 && (
                          <span className="ticket-scarcity-badge">
                            Restam {available}
                          </span>
                        )}
                    </div>

                    {ticket.startTime && (
                      <span className="ticket-time-badge">
                        <FaClock size={10} aria-hidden="true" />
                        {ticket.startTime.substring(0, 5)}
                        {ticket.endTime
                          ? ` às ${ticket.endTime.substring(0, 5)}`
                          : ''}
                      </span>
                    )}

                    <span className="ticket-price">
                      {isFree
                        ? 'Gratuito'
                        : (Number(ticket.price) / 100).toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL'
                          })}
                    </span>
                  </div>

                  <div className="ticket-actions">
                    {isExpired ? (
                      <span className="ticket-status-pill muted">Encerrado</span>
                    ) : isSoldOut ? (
                      <span className="ticket-status-pill danger">Esgotado</span>
                    ) : ownedCount >= maxPerUser && qty === 0 ? (
                      <span className="ticket-status-pill success">
                        Garantido
                      </span>
                    ) : (
                      <div className="qty-stepper">
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(ticket, -1)}
                          disabled={qty === 0}
                          aria-label={`Remover um ingresso de ${ticket.name}`}
                        >
                          <FaMinus size={10} aria-hidden="true" />
                        </button>
                        <span className="ticket-qty-display" aria-live="polite">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(ticket, 1)}
                          aria-label={`Adicionar um ingresso de ${ticket.name}`}
                          disabled={!canAddMore}
                        >
                          <FaPlus size={10} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="vibz-empty-day-msg">
              Nenhuma atividade cadastrada para este dia.
            </p>
          )}
        </div>

        {totalSelectedTickets > 0 && (
          <div className="ticket-summary-bar">
            <span>
              {totalSelectedTickets}{' '}
              {totalSelectedTickets === 1 ? 'ingresso' : 'ingressos'}
            </span>
            <strong>
              {totalSelectedCents === 0
                ? 'Grátis'
                : (totalSelectedCents / 100).toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL'
                  })}
            </strong>
          </div>
        )}

        <button
          type="button"
          className="vibz-btn-primary"
          onClick={handleContinueClick}
          disabled={totalSelectedTickets === 0 || isProcessing}
        >
          {isProcessing
            ? 'Garantindo ingressos...'
            : totalSelectedTickets > 0
            ? `Continuar (${totalSelectedTickets})`
            : 'Selecione um ingresso'}
        </button>
      </div>
    );
  };

  return (
    <div
      className={`vibz-details-page ${hasInternalTickets ? 'has-mobile-ticket-bar' : ''}`}
    >
      <Toaster position="top-center" />
      <Header />

      <main id="conteudo-principal" className="vibz-content" tabIndex="-1">
        {/* BARRA SUPERIOR MINIMALISTA */}
        <div className="vibz-top-nav-row">
          <Link href="/" className="vibz-minimal-back">
            <FaArrowLeft size={12} aria-hidden="true" />
            <span>Voltar</span>
          </Link>

          <div className="vibz-top-actions">
            <button
              type="button"
              className={`vibz-minimal-favorite ${isFavorited ? 'favorited' : ''}`}
              onClick={handleToggleFavorite}
              disabled={isFavoriteLoading}
              aria-pressed={isFavorited}
              aria-label={
                isFavorited
                  ? 'Remover evento dos favoritos'
                  : 'Adicionar evento aos favoritos'
              }
            >
              {isFavorited ? (
                <FaHeart size={13} aria-hidden="true" />
              ) : (
                <FaRegHeart size={13} aria-hidden="true" />
              )}
              <span>{isFavorited ? 'Favoritado' : 'Favoritar'}</span>
            </button>

            <button
              type="button"
              className="vibz-minimal-share"
              onClick={handleShare}
              aria-label="Compartilhar evento"
            >
              <FaShareAlt size={13} aria-hidden="true" />
              <span>Compartilhar</span>
            </button>
          </div>
        </div>

        {/* GRADE ASSIMÉTRICA NO DESKTOP / ORDEM REORGANIZADA NO MOBILE */}
        <div className="vibz-grid">
          <section className="vibz-main">
            {/* 1. BANNER */}
            <div className="vibz-cover-frame">
              <img
                src={
                  evento.imageUrl ||
                  'https://placehold.co/960x540/f2effb/6D00FF?text=Vibz+Eventos'
                }
                alt={evento.title || 'Capa do Evento'}
                className="eventBannerImage"
                onError={(e) => {
                  e.currentTarget.src =
                    'https://placehold.co/960x540/f2effb/6D00FF?text=Vibz+Eventos';
                }}
              />
            </div>

            {/* 2. CABEÇALHO DO EVENTO */}
            <header className="vibz-event-header">
              {evento.category && (
                <span className="vibz-category-tag">{evento.category}</span>
              )}

              <h1 className="vibz-title">{evento.title}</h1>

              <div className="vibz-meta-list">
                <div className="meta-row">
                  <span className="meta-icon-box">
                    <FaCalendarDay size={14} aria-hidden="true" />
                  </span>
                  <span>
                    {displayDate.toLocaleDateString('pt-BR', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric'
                    })}
                  </span>
                </div>

                <div className="meta-row">
                  <span className="meta-icon-box">
                    <FaMapMarkerAlt size={14} aria-hidden="true" />
                  </span>
                  <span>
                    {evento.location} — {evento.city}
                  </span>
                </div>
              </div>
            </header>

            <hr className="vibz-hairline hairline-after-header" />

            {/* 3. SOBRE O EVENTO (MINIMIZADO COM SETA) */}
            <section
              className="vibz-editorial-section section-sobre"
              aria-labelledby="sec-sobre"
            >
              <div className="section-header-row">
                <h2 id="sec-sobre">Sobre o evento</h2>
              </div>

              <div
                className={`vibz-desc-container ${
                  isDescExpanded ? 'expanded' : 'collapsed'
                }`}
              >
                <p className="vibz-desc">{evento.description}</p>
              </div>

              {evento.description && (
                <button
                  type="button"
                  className="vibz-desc-toggle-btn"
                  onClick={() => setIsDescExpanded((prev) => !prev)}
                  aria-expanded={isDescExpanded}
                >
                  <span>
                    {isDescExpanded
                      ? 'Mostrar menos'
                      : 'Ler descrição completa'}
                  </span>
                  <FaChevronDown
                    size={12}
                    className={`desc-arrow ${isDescExpanded ? 'rotated' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            </section>

            <hr className="vibz-hairline hairline-after-sobre" />

            {/* Divisor exibido apenas no mobile após Ingressos + Planeje seu rolê */}
            <hr className="vibz-hairline vibz-mobile-only-hairline" />

            {/* 4. LOCALIZAÇÃO */}
            <section
              className="vibz-editorial-section section-local"
              aria-labelledby="sec-local"
            >
              <h2 id="sec-local">Localização</h2>

              <div className="vibz-venue-row">
                <div className="venue-left">
                  <div className="venue-pin-badge" aria-hidden="true">
                    <FaMapMarkerAlt size={16} />
                  </div>
                  <div className="venue-info">
                    <strong>{evento.location}</strong>
                    <span>
                      {evento.city} - {evento.address?.state || 'BA'}
                    </span>
                  </div>
                </div>

                <a
                  href={googleMapsLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vibz-link-pill"
                >
                  <span>Ver no mapa</span>
                  <FaExternalLinkAlt size={11} aria-hidden="true" />
                </a>
              </div>
            </section>

            <hr className="vibz-hairline hairline-after-local" />

            {/* 5. ORGANIZAÇÃO */}
            <section
              className="vibz-editorial-section section-org"
              aria-labelledby="sec-org"
            >
              <h2 id="sec-org">Organização</h2>

              <div className="vibz-organizers-list">
                {organizersList.map((org, idx) => (
                  <div key={idx} className="vibz-org">
                    <div className="vibz-avatar" aria-hidden="true">
                      {org.name ? org.name.charAt(0).toUpperCase() : 'O'}
                    </div>
                    <div className="vibz-org-info">
                      <strong>{org.name || 'Organização do Evento'}</strong>
                      {org.instagram && (
                        <a
                          href={`https://instagram.com/${org.instagram.replace(
                            '@',
                            ''
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vibz-insta"
                          aria-label={`Instagram de ${
                            org.name || 'Organização'
                          }`}
                        >
                          <FaInstagram size={13} aria-hidden="true" />{' '}
                          {org.instagram}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </section>

          {/* SIDEBAR (DIREITA NO DESKTOP / ABAIXO DA DESCRIÇÃO NO MOBILE) */}
          <aside className="vibz-sidebar">
            {renderTicketsCard()}

            <div className="vibz-sidebar-card utility-card">
              <h3>Planeje seu rolê</h3>

              <a
                href={uberLink}
                target="_blank"
                rel="noopener noreferrer"
                className="vibz-btn-uber"
              >
                <FaUber size={17} aria-hidden="true" />
                <span>Ir de Uber</span>
              </a>

              <div className="vibz-clean-links">
                <a
                  href={hoteisLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="clean-utility-row"
                >
                  <span className="utility-row-left">
                    <FaHotel size={14} aria-hidden="true" />
                    <span>Hotéis próximos</span>
                  </span>
                  <FaChevronRight
                    size={11}
                    className="row-chevron"
                    aria-hidden="true"
                  />
                </a>

                <a
                  href={baresLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="clean-utility-row"
                >
                  <span className="utility-row-left">
                    <FaGlassMartiniAlt size={14} aria-hidden="true" />
                    <span>Bares próximos</span>
                  </span>
                  <FaChevronRight
                    size={11}
                    className="row-chevron"
                    aria-hidden="true"
                  />
                </a>

                <a
                  href={restaurantesLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="clean-utility-row"
                >
                  <span className="utility-row-left">
                    <FaHamburger size={14} aria-hidden="true" />
                    <span>Restaurantes próximos</span>
                  </span>
                  <FaChevronRight
                    size={11}
                    className="row-chevron"
                    aria-hidden="true"
                  />
                </a>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* BARRA RÁPIDA MOBILE PARA IR AOS INGRESSOS */}
      {hasInternalTickets && (
        <div className="vibz-mobile-ticket-bar">
          <div className="mobile-bar-info">
            <span>
              {totalSelectedTickets > 0
                ? `${totalSelectedTickets} ${
                    totalSelectedTickets === 1 ? 'selecionado' : 'selecionados'
                  }`
                : 'Ingressos disponíveis'}
            </span>
            <strong>
              {totalSelectedTickets > 0
                ? totalSelectedCents === 0
                  ? 'Grátis'
                  : (totalSelectedCents / 100).toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL'
                    })
                : 'Garanta sua vaga'}
            </strong>
          </div>

          <button
            type="button"
            className="vibz-btn-primary mobile-bar-cta"
            onClick={() => {
              if (totalSelectedTickets > 0) {
                handleContinueClick();
              } else {
                ticketsSectionRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center'
                });
              }
            }}
          >
            {totalSelectedTickets > 0 ? 'Continuar' : 'Ver Ingressos'}
          </button>
        </div>
      )}

      <Footer />

      {/* MODAL DE CHECKOUT PERSONALIZADO */}
      {showCheckoutModal && (
        <div
          className="vibz-checkout-overlay"
          onClick={() => setShowCheckoutModal(false)}
        >
          <div
            className="vibz-checkout-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-modal-title"
          >
            <div className="checkout-modal-header">
              <div>
                <h3 id="checkout-modal-title">Finalizar Inscrição</h3>
                <p>Preencha os dados solicitados pela organização.</p>
              </div>
              <button
                type="button"
                className="checkout-close-btn"
                onClick={() => setShowCheckoutModal(false)}
                aria-label="Fechar modal"
              >
                <FaTimes size={15} />
              </button>
            </div>

            <form
              onSubmit={validateAndSubmitForm}
              className="checkout-modal-form"
            >
              <div className="checkout-modal-body">
                {Object.keys(ticketQuantities).map((tId) => {
                  if (ticketQuantities[tId] === 0) return null;
                  const ticketInfo = evento.tickets.find(
                    (t) => (t.id || t._id) === tId
                  );

                  return (
                    <div key={tId} className="checkout-ticket-group">
                      <h4 className="checkout-ticket-title">
                        <FaTicketAlt size={13} aria-hidden="true" />
                        <span>{ticketInfo?.name}</span>
                      </h4>

                      <div className="checkout-fields-stack">
                        {formSchema.map((field) => (
                          <div key={field.id} className="checkout-input-group">
                            <label htmlFor={`field-${tId}-${field.id}`}>
                              {field.label}{' '}
                              {field.required && (
                                <span className="required-star">*</span>
                              )}
                            </label>
                            <input
                              id={`field-${tId}-${field.id}`}
                              type={field.type || 'text'}
                              required={field.required}
                              value={customFormData[tId]?.[field.id] || ''}
                              onChange={(e) =>
                                handleFormInputChange(
                                  tId,
                                  field.id,
                                  e.target.value
                                )
                              }
                              placeholder="Digite sua resposta..."
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="checkout-modal-footer">
                <button
                  type="button"
                  className="checkout-cancel-btn"
                  onClick={() => setShowCheckoutModal(false)}
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="vibz-btn-primary checkout-submit-btn"
                  disabled={isProcessing}
                >
                  {isProcessing
                    ? 'Processando...'
                    : 'Confirmar e Gerar Ingresso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
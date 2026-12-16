'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  FaHeart,
  FaRegHeart,
  FaMapMarkerAlt,
  FaShareAlt,
  FaArrowRight
} from 'react-icons/fa';
import toast from 'react-hot-toast';
import './EventCard.css';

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

export default function EventCard({
  event,
  isUserLoggedIn,
  onToggleFavorite,
  isFavorited
}) {
  const router = useRouter();
  const eventId = event.id || event._id;
  const eventSlug = event.slug || createEventSlug(event.title) || eventId;

  const handleCardClick = () => {
    if (eventSlug) {
      router.push(`/evento/${eventSlug}`);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCardClick();
    }
  };

  const handleFavoriteClick = (e) => {
    e.stopPropagation();

    if (isUserLoggedIn) {
      if (eventId) {
        onToggleFavorite(eventId, !isFavorited);
      } else {
        console.error('ID inválido', event);
      }
    } else {
      toast.error('Entre em sua conta para favoritar.');
      router.push('/login');
    }
  };

  const handleShareClick = async (e) => {
    e.stopPropagation();
    if (!eventSlug) return;

    const shareUrl = `${window.location.origin}/evento/${eventSlug}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: event.title,
          text: `Confira ${event.title} na Vibz!`,
          url: shareUrl
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Link do evento copiado!');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        toast.error('Não foi possível compartilhar o link.');
      }
    }
  };

  const getDisplayDate = () => {
    if (event.date || event.eventDate) {
      return new Date(event.date || event.eventDate);
    }
    if (event.sessions?.length > 0) {
      const sorted = [...event.sessions].sort(
        (a, b) => new Date(a.date) - new Date(b.date)
      );
      return new Date(sorted[0].date);
    }
    return null;
  };

  const getFormattedPrice = () => {
    if (!event.tickets || event.tickets.length === 0) return null;

    const prices = event.tickets
      .map((t) => Number(t.price))
      .filter((p) => !isNaN(p));

    if (prices.length === 0) return null;

    const minPrice = Math.min(...prices);
    if (minPrice === 0) return 'Gratuito';

    return (minPrice / 100).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  };

  const displayDate = getDisplayDate();
  const isValidDate = displayDate && !isNaN(displayDate.getTime());

  const day = isValidDate
    ? displayDate.getDate().toString().padStart(2, '0')
    : null;

  const month = isValidDate
    ? displayDate
        .toLocaleDateString('pt-BR', { month: 'short' })
        .toUpperCase()
        .replace('.', '')
    : null;

  const displayPrice = getFormattedPrice();

  return (
    <article
      className="event-card"
      onClick={handleCardClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex="0"
      aria-label={`Ver detalhes do evento: ${event.title}`}
    >
      {/* Topo: Imagem Limpa + Badge de Data + Favorito */}
      <div className="event-card-media">
        {event.imageUrl ? (
          <Image
            src={event.imageUrl}
            alt={event.title || 'Capa do evento'}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="event-card-img"
          />
        ) : (
          <div className="event-card-placeholder" aria-hidden="true">
            <span>Vibz</span>
          </div>
        )}

        {day && month && (
          <div
            className="event-card-date-badge"
            aria-label={`Data: ${day} de ${month}`}
          >
            <span className="day" aria-hidden="true">
              {day}
            </span>
            <span className="month" aria-hidden="true">
              {month}
            </span>
          </div>
        )}

        <button
          className={`event-card-favorite ${isFavorited ? 'active' : ''}`}
          onClick={handleFavoriteClick}
          type="button"
          title={isFavorited ? 'Remover dos favoritos' : 'Favoritar evento'}
          aria-label={
            isFavorited
              ? `Remover ${event.title} dos favoritos`
              : `Adicionar ${event.title} aos favoritos`
          }
          aria-pressed={isFavorited}
        >
          {isFavorited ? (
            <FaHeart className="heart-icon" aria-hidden="true" />
          ) : (
            <FaRegHeart className="heart-icon" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Corpo Branco Estruturado */}
      <div className="event-card-body">
        {(event.category || displayPrice) && (
          <div className="event-card-meta-top">
            {event.category ? (
              <span className="event-card-category">{event.category}</span>
            ) : (
              <span />
            )}

            {displayPrice && (
              <span
                className={`event-card-price-tag ${
                  displayPrice === 'Gratuito' ? 'is-free' : ''
                }`}
              >
                {displayPrice === 'Gratuito'
                  ? 'Gratuito'
                  : `A partir de ${displayPrice}`}
              </span>
            )}
          </div>
        )}

        <h3 className="event-card-title">{event.title}</h3>

        {(event.location || event.city) && (
          <div
            className="event-card-location"
            aria-label={`Local: ${event.location || event.city}`}
          >
            <FaMapMarkerAlt className="location-icon" aria-hidden="true" />
            <span>
              {event.location && event.city && event.location !== event.city
                ? `${event.city}`
                : event.city || event.location}
            </span>
          </div>
        )}

        <div className="event-card-bottom-bar">
          <span className="event-card-cta-text">
            Ver ingressos <FaArrowRight size={10} aria-hidden="true" />
          </span>

          <button
            type="button"
            className="event-card-share-btn"
            onClick={handleShareClick}
            title="Compartilhar evento"
            aria-label={`Compartilhar ${event.title}`}
          >
            <FaShareAlt size={12} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
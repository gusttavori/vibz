'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  FaChevronLeft,
  FaChevronRight,
  FaArrowRight,
  FaMapMarkerAlt,
  FaCalendarAlt
} from 'react-icons/fa';
import './Carousel.css';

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

const Carousel = ({ events = [] }) => {
  const router = useRouter();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slides = [
    ...events.map((ev) => ({
      id: ev._id || ev.id,
      isBrandHero: false,
      event: ev
    })),
    {
      id: 'hero-brand-slide',
      isBrandHero: true,
      titlePrefix: 'Descubra os melhores ',
      titleHighlight: 'eventos',
      titleSuffix: ' da sua região.',
      subtitle: 'Shows, festas, esportes e muito mais, tudo em um só lugar.',
      ctaLabel: 'Explorar eventos'
    }
  ];

  const totalSlides = slides.length;

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev === 0 ? totalSlides - 1 : prev - 1));
  };

  useEffect(() => {
    if (totalSlides <= 1 || isPaused) return;
    const interval = setInterval(nextSlide, 5500);
    return () => clearInterval(interval);
  }, [totalSlides, isPaused, nextSlide]);

  const handleExploreClick = (e) => {
    e.stopPropagation();
    const mainSection = document.getElementById('conteudo-principal');
    if (mainSection) {
      mainSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      router.push('/eventos');
    }
  };

  const handleEventClick = (ev) => {
    if (!ev) return;
    const eventSlug = ev.slug || createEventSlug(ev.title) || ev._id || ev.id;
    if (eventSlug) {
      router.push(`/evento/${eventSlug}`);
    }
  };

  const formatEventDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    const day = date.getDate().toString().padStart(2, '0');
    const month = date
      .toLocaleDateString('pt-BR', { month: 'short' })
      .replace('.', '')
      .toUpperCase();
    return `${day} ${month}`;
  };

  return (
    <section
      className="hero-carousel-wrapper"
      aria-label="Destaques principais"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="hero-carousel-card">
        <div className="carousel-track">
          {slides.map((slide, index) => {
            const isActive = index === currentSlide;

            if (slide.isBrandHero) {
              return (
                <div
                  key={slide.id}
                  className={`hero-slide ${isActive ? 'active' : ''}`}
                  aria-hidden={!isActive}
                >
                  {/* Coluna Esquerda: Texto */}
                  <div className="hero-info-col">
                    <div className="hero-info-content">
                      <span className="hero-brand-tag">Agenda Cultural Vibz</span>

                      <h1 className="hero-main-heading">
                        {slide.titlePrefix}
                        <span className="hero-highlight-word">{slide.titleHighlight}</span>
                        {slide.titleSuffix}
                      </h1>

                      <p className="hero-subtitle">{slide.subtitle}</p>

                      <div className="hero-actions-row">
                        <button
                          type="button"
                          className="hero-cta-pill"
                          onClick={handleExploreClick}
                        >
                          <span>{slide.ctaLabel}</span>
                          <FaArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Coluna Direita: Arte Gráfica da Marca */}
                  <div className="hero-media-col">
                    <div className="hero-brand-artwork">
                      <div className="brand-orb orb-1" />
                      <div className="brand-orb orb-2" />
                      <div className="brand-artwork-content">
                        <img
                          src="/img/vibe_site.png"
                          alt="Vibz"
                          className="brand-artwork-logo"
                        />
                        <p>Cultura. Movimento. Experiências.</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const ev = slide.event;
            const formattedDate = formatEventDate(ev.date);

            return (
              <div
                key={slide.id || index}
                className={`hero-slide is-clickable ${isActive ? 'active' : ''}`}
                onClick={() => handleEventClick(ev)}
                role="button"
                tabIndex={isActive ? 0 : -1}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleEventClick(ev);
                  }
                }}
                aria-hidden={!isActive}
              >
                {/* Coluna Esquerda: Informações do Evento */}
                <div className="hero-info-col">
                  <div className="hero-info-content">
                    <div className="hero-event-badges">
                      {ev.category && (
                        <span className="hero-category-pill">{ev.category}</span>
                      )}
                      {formattedDate && (
                        <span className="hero-date-pill">
                          <FaCalendarAlt size={11} aria-hidden="true" /> {formattedDate}
                        </span>
                      )}
                    </div>

                    <h2 className="hero-event-heading">{ev.title}</h2>

                    <p className="hero-event-location">
                      <FaMapMarkerAlt size={14} aria-hidden="true" />
                      <span>
                        {ev.location
                          ? `${ev.location}${ev.city ? ` • ${ev.city}` : ''}`
                          : ev.city || 'Local a confirmar'}
                      </span>
                    </p>

                    <div className="hero-actions-row">
                      <button
                        type="button"
                        className="hero-cta-pill"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEventClick(ev);
                        }}
                      >
                        <span>Garantir ingressos</span>
                        <FaArrowRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Coluna Direita: Imagem 100% Limpa e Sem Sobreposição */}
                <div className="hero-media-col">
                  <div className="hero-clean-image-frame">
                    {ev.imageUrl && (
                      <Image
                        src={ev.imageUrl}
                        alt={ev.title}
                        fill
                        priority={index === 0}
                        sizes="(max-width: 768px) 100vw, 760px"
                        className="hero-event-img"
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Controles posicionados na base da coluna esquerda (nunca cobrem a imagem) */}
        {totalSlides > 1 && (
          <div className="hero-controls-bar">
            <div className="hero-indicators" role="tablist" aria-label="Slides do destaque">
              {slides.map((s, index) => (
                <button
                  key={s.id || index}
                  type="button"
                  role="tab"
                  aria-selected={index === currentSlide}
                  aria-label={`Ir para slide ${index + 1}`}
                  className={`hero-dot-indicator ${index === currentSlide ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentSlide(index);
                  }}
                />
              ))}
            </div>

            <div className="hero-arrows-group">
              <button
                type="button"
                className="hero-nav-circle"
                onClick={(e) => {
                  e.stopPropagation();
                  prevSlide();
                }}
                aria-label="Slide anterior"
              >
                <FaChevronLeft size={12} />
              </button>
              <button
                type="button"
                className="hero-nav-circle"
                onClick={(e) => {
                  e.stopPropagation();
                  nextSlide();
                }}
                aria-label="Próximo slide"
              >
                <FaChevronRight size={12} />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default Carousel;
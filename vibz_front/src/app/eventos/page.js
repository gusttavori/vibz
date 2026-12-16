'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import styles from './Eventos.module.css';
import {
    FaSearch, FaMapMarkerAlt,
    FaTimes, FaFire, FaRegSadTear
} from 'react-icons/fa';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const CATEGORIES = [
    'Todas',
    'Festas e Shows',
    'Bares e Entretenimento',
    'Acadêmico',
    'Congressos e Convenções',
    'Cursos e Workshops',
    'Teatro e Cultura',
    'Esportes',
    'Gastronomia',
    'Religioso'
];

const DATE_FILTERS = [
    { id: 'all', label: 'Qualquer data' },
    { id: 'today', label: 'Hoje' },
    { id: 'week', label: 'Esta semana' },
    { id: 'month', label: 'Este mês' }
];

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

function EventosCatalogContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);

    const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
    const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'Todas');
    const [selectedDateFilter, setSelectedDateFilter] = useState(searchParams.get('when') || 'all');
    const [onlyFree, setOnlyFree] = useState(searchParams.get('free') === 'true');
    const [selectedCity, setSelectedCity] = useState(searchParams.get('city') || '');
    const [sortBy, setSortBy] = useState('date_asc');

    useEffect(() => {
        const fetchEvents = async () => {
            setLoading(true);
            try {
                const res = await fetch(`${API_BASE_URL}/events`, {
                    credentials: 'include'
                });
                if (res.ok) {
                    const data = await res.json();
                    const list = Array.isArray(data) ? data : data.events || [];
                    setEvents(list);
                }
            } catch (error) {
                console.error('Erro ao carregar eventos:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchEvents();
    }, []);

    // Apenas eventos visíveis e ainda não encerrados
    const visibleEvents = useMemo(() => {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        return events.filter((ev) => {
            if (ev.status && ev.status !== 'approved') return false;
            if (ev.isHidden === true || ev.hidden === true || ev.isVisible === false) return false;

            if (Array.isArray(ev.sessions) && ev.sessions.length > 0) {
                const hasActiveSession = ev.sessions.some((s) => {
                    const raw = s.endDate || s.date;
                    if (!raw) return true;
                    const d = new Date(raw);
                    if (isNaN(d.getTime())) return true;
                    d.setHours(23, 59, 59, 999);
                    return d >= startOfToday;
                });
                return hasActiveSession;
            }

            if (ev.date) {
                const d = new Date(ev.date);
                if (!isNaN(d.getTime())) {
                    d.setHours(23, 59, 59, 999);
                    return d >= startOfToday;
                }
            }

            return true;
        });
    }, [events]);

    const availableCities = useMemo(() => {
        const cities = visibleEvents
            .map((ev) => ev.city?.trim())
            .filter(Boolean);
        return [...new Set(cities)].sort();
    }, [visibleEvents]);

    const getEventMinPrice = (event) => {
        if (event.isInformational || !event.tickets || event.tickets.length === 0) {
            return null;
        }
        const prices = event.tickets.map((t) => (t.isFree ? 0 : Number(t.price || 0)));
        return Math.min(...prices);
    };

    const isEventFree = (event) => {
        const minPrice = getEventMinPrice(event);
        return minPrice === 0;
    };

    const formatBadgeDate = (dateString) => {
        if (!dateString) return { day: '--', month: '---', weekday: '', time: '' };
        const date = new Date(dateString);
        const day = date.toLocaleDateString('pt-BR', { day: '2-digit' });
        const month = date
            .toLocaleDateString('pt-BR', { month: 'short' })
            .replace('.', '')
            .toUpperCase();
        const weekday = date
            .toLocaleDateString('pt-BR', { weekday: 'short' })
            .replace('.', '')
            .toUpperCase();
        const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        return { day, month, weekday, time };
    };

    const filteredEvents = useMemo(() => {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

        const endOfWeek = new Date(startOfToday);
        endOfWeek.setDate(startOfToday.getDate() + 7);

        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

        return visibleEvents
            .filter((ev) => {
                if (searchQuery.trim()) {
                    const q = searchQuery.toLowerCase();
                    const matchTitle = ev.title?.toLowerCase().includes(q);
                    const matchLoc = ev.location?.toLowerCase().includes(q);
                    const matchCity = ev.city?.toLowerCase().includes(q);
                    const matchDesc = ev.description?.toLowerCase().includes(q);
                    if (!matchTitle && !matchLoc && !matchCity && !matchDesc) return false;
                }

                if (selectedCategory !== 'Todas' && ev.category !== selectedCategory) {
                    return false;
                }

                if (selectedCity && ev.city?.toLowerCase() !== selectedCity.toLowerCase()) {
                    return false;
                }

                if (onlyFree && !isEventFree(ev)) {
                    return false;
                }

                if (selectedDateFilter !== 'all' && ev.date) {
                    const evDate = new Date(ev.date);
                    if (selectedDateFilter === 'today') {
                        if (evDate < startOfToday || evDate > endOfToday) return false;
                    } else if (selectedDateFilter === 'week') {
                        if (evDate < startOfToday || evDate > endOfWeek) return false;
                    } else if (selectedDateFilter === 'month') {
                        if (evDate < startOfToday || evDate > endOfMonth) return false;
                    }
                }

                return true;
            })
            .sort((a, b) => {
                if (sortBy === 'date_asc') {
                    return new Date(a.date || 0) - new Date(b.date || 0);
                }
                if (sortBy === 'recent') {
                    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
                }
                return 0;
            });
    }, [visibleEvents, searchQuery, selectedCategory, selectedCity, onlyFree, selectedDateFilter, sortBy]);

    const hasActiveFilters =
        searchQuery.trim() !== '' ||
        selectedCategory !== 'Todas' ||
        selectedDateFilter !== 'all' ||
        onlyFree ||
        selectedCity !== '';

    const handleClearFilters = () => {
        setSearchQuery('');
        setSelectedCategory('Todas');
        setSelectedDateFilter('all');
        setOnlyFree(false);
        setSelectedCity('');
        router.replace('/eventos', { scroll: false });
    };

    return (
        <div className={styles.pageWrapper}>
            <Header />

            <section className={styles.heroHeader}>
                <div className={styles.heroInner}>
                    <span className={styles.heroEyebrow}>Agenda Cultural</span>
                    <h1>Explore todos os eventos</h1>
                    <p>Shows, festas, bares, workshops e experiências culturais acontecendo perto de você.</p>

                    <div className={styles.searchBarBox}>
                        <div className={styles.searchField}>
                            <FaSearch className={styles.searchIcon} />
                            <input
                                type="text"
                                placeholder="Buscar por evento, artista ou local..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    className={styles.clearInputBtn}
                                    onClick={() => setSearchQuery('')}
                                    aria-label="Limpar busca"
                                >
                                    <FaTimes />
                                </button>
                            )}
                        </div>

                        <div className={styles.cityField}>
                            <FaMapMarkerAlt className={styles.cityIcon} />
                            <select
                                value={selectedCity}
                                onChange={(e) => setSelectedCity(e.target.value)}
                            >
                                <option value="">Todas as cidades</option>
                                {availableCities.map((city) => (
                                    <option key={city} value={city}>
                                        {city}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>
            </section>

            <main className={styles.mainContent}>
                <div className={styles.categoryStrip}>
                    {CATEGORIES.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`${styles.categoryPill} ${
                                selectedCategory === cat ? styles.categoryPillActive : ''
                            }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                <div className={styles.toolbarRow}>
                    <div className={styles.quickFilters}>
                        {DATE_FILTERS.map((df) => (
                            <button
                                key={df.id}
                                type="button"
                                onClick={() => setSelectedDateFilter(df.id)}
                                className={`${styles.filterChip} ${
                                    selectedDateFilter === df.id ? styles.filterChipActive : ''
                                }`}
                            >
                                {df.label}
                            </button>
                        ))}

                        <button
                            type="button"
                            onClick={() => setOnlyFree((prev) => !prev)}
                            className={`${styles.filterChip} ${
                                onlyFree ? styles.filterChipFreeActive : ''
                            }`}
                        >
                            Grátis
                        </button>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearFilters}
                                className={styles.resetFiltersBtn}
                            >
                                <FaTimes /> Limpar filtros
                            </button>
                        )}
                    </div>

                    <div className={styles.resultsMeta}>
                        <span>
                            <strong>{filteredEvents.length}</strong>{' '}
                            {filteredEvents.length === 1 ? 'evento encontrado' : 'eventos encontrados'}
                        </span>
                        <select
                            className={styles.sortSelect}
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                        >
                            <option value="date_asc">Próximas datas</option>
                            <option value="recent">Recém-adicionados</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className={styles.eventsGrid}>
                        {Array.from({ length: 8 }).map((_, idx) => (
                            <div key={idx} className={styles.skeletonCard}>
                                <div className={styles.skeletonImage} />
                                <div className={styles.skeletonBody}>
                                    <div className={styles.skeletonLineShort} />
                                    <div className={styles.skeletonLineTitle} />
                                    <div className={styles.skeletonLineText} />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : filteredEvents.length === 0 ? (
                    <div className={styles.emptyState}>
                        <div className={styles.emptyIcon}>
                            <FaRegSadTear size={36} />
                        </div>
                        <h3>Nenhum evento encontrado</h3>
                        <p>
                            Não encontramos resultados para os filtros selecionados. Tente buscar por outro termo ou limpar os filtros ativos.
                        </p>
                        <button type="button" onClick={handleClearFilters} className={styles.primaryBtn}>
                            Ver todos os eventos
                        </button>
                    </div>
                ) : (
                    <div className={styles.eventsGrid}>
                        {filteredEvents.map((event) => {
                            const { day, month, weekday, time } = formatBadgeDate(event.date);
                            const minPrice = getEventMinPrice(event);
                            const eventSlug = event.slug || createEventSlug(event.title) || event.id;
                            const imageSrc =
                                event.imageUrl ||
                                event.image ||
                                'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80';

                            return (
                                <Link
                                    key={event.id}
                                    href={`/evento/${eventSlug}`}
                                    className={styles.eventCard}
                                >
                                    <div className={styles.cardImageWrapper}>
                                        <img
                                            src={imageSrc}
                                            alt={event.title}
                                            className={styles.cardImage}
                                            loading="lazy"
                                        />

                                        <div className={styles.dateBadge}>
                                            <span className={styles.dateDay}>{day}</span>
                                            <span className={styles.dateMonth}>{month}</span>
                                            {weekday && <span className={styles.dateWeekday}>{weekday}</span>}
                                            {time && <span className={styles.dateTime}>{time}</span>}
                                        </div>

                                        {event.isFeatured && (
                                            <span className={styles.featuredBadge}>
                                                <FaFire /> Destaque
                                            </span>
                                        )}
                                    </div>

                                    <div className={styles.cardContent}>
                                        <div className={styles.cardTopMeta}>
                                            <span className={styles.categoryTag}>{event.category || 'Evento'}</span>
                                            {minPrice === 0 ? (
                                                <span className={styles.freeTag}>Gratuito</span>
                                            ) : minPrice !== null ? (
                                                <span className={styles.priceTag}>
                                                    A partir de R$ {minPrice.toFixed(2).replace('.', ',')}
                                                </span>
                                            ) : (
                                                <span className={styles.infoTag}>Saiba mais</span>
                                            )}
                                        </div>

                                        <h3 className={styles.cardTitle}>{event.title}</h3>

                                        <div className={styles.cardLocation}>
                                            <FaMapMarkerAlt />
                                            <span>
                                                {event.location}
                                                {event.city ? ` • ${event.city}` : ''}
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </main>
        </div>
    );
}

export default function EventosPage() {
    return (
        <Suspense fallback={<div style={{ minHeight: '100vh', background: '#f8fafc' }} />}>
            <EventosCatalogContent />
        </Suspense>
    );
}
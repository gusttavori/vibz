'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import NotificationBell from '@/components/NotificationBell';
import './Header.css';
import {
    FaSignOutAlt,
    FaCalendarPlus,
    FaSearch,
    FaMapMarkerAlt,
    FaTimes,
    FaLayerGroup,
    FaTicketAlt,
    FaChevronDown,
    FaBars,
    FaHome,
    FaHeart,
    FaCalendarAlt,
    FaUser,
    FaPlusCircle,
    FaInfoCircle
} from 'react-icons/fa';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const SYSTEM_CATEGORIES = [
    'Festas e Shows',
    'Acadêmico',
    'Congressos e Convenções',
    'Cursos e Workshops',
    'Teatro e Cultura',
    'Esportes',
    'Gastronomia',
    'Religioso',
    'Bares e Entretenimento'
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

export default function Header() {
    const router = useRouter();
    const pathname = usePathname();

    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [user, setUser] = useState(null);

    // Menus Dropdown
    const [showUserDropdown, setShowUserDropdown] = useState(false);
    const [showEventsMenu, setShowEventsMenu] = useState(false);
    const [showCategoriesMenu, setShowCategoriesMenu] = useState(false);
    const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

    // Busca e Cidades
    const [searchTerm, setSearchTerm] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [matchedCategory, setMatchedCategory] = useState(null);
    const [showSuggestions, setShowSuggestions] = useState(false);

    const [showCityMenu, setShowCityMenu] = useState(false);
    const [cities, setCities] = useState([]);
    const [selectedCity, setSelectedCity] = useState('');

    // Refs para fechar menus ao clicar fora
    const userDropdownRef = useRef(null);
    const eventsMenuRef = useRef(null);
    const categoriesMenuRef = useRef(null);
    const searchWrapperRef = useRef(null);

    useEffect(() => {
        const checkLogin = async () => {
            const storedName = localStorage.getItem('userName');
            if (storedName) {
                setIsLoggedIn(true);
                setUser({ name: storedName });
            }

            try {
                const response = await fetch(`${API_BASE_URL}/auth/me`, {
                    method: 'GET',
                    credentials: 'include'
                });

                if (response.ok) {
                    const data = await response.json();

                    if (data && data.user) {
                        setIsLoggedIn(true);
                        setUser({
                            name: data.user.name || 'Produtor',
                            avatar: data.user.profilePicture || data.user.avatar || null
                        });
                        localStorage.setItem('userName', data.user.name);
                    } else {
                        setIsLoggedIn(false);
                        setUser(null);
                        localStorage.removeItem('userId');
                        localStorage.removeItem('userName');
                    }
                } else {
                    setIsLoggedIn(false);
                    setUser(null);
                    localStorage.removeItem('userId');
                    localStorage.removeItem('userName');
                }
            } catch (error) {
                setIsLoggedIn(false);
                setUser(null);
            }
        };

        checkLogin();
    }, []);

    useEffect(() => {
        const fetchCities = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/events/cities`);
                if (response.ok) {
                    const data = await response.json();
                    if (Array.isArray(data)) {
                        const uniqueCitiesMap = new Map();
                        data.forEach((city) => {
                            if (typeof city === 'string' && city.trim() !== '') {
                                const cleanCity = city.trim();
                                const lowerCity = cleanCity.toLowerCase();
                                if (!uniqueCitiesMap.has(lowerCity)) {
                                    uniqueCitiesMap.set(lowerCity, cleanCity);
                                }
                            }
                        });
                        setCities(Array.from(uniqueCitiesMap.values()));
                    }
                }
            } catch (error) {}
        };
        fetchCities();
    }, []);

    useEffect(() => {
        const delayDebounceFn = setTimeout(async () => {
            if (searchTerm.trim().length >= 1) {
                try {
                    const catFound = SYSTEM_CATEGORIES.find((cat) =>
                        cat.toLowerCase().includes(searchTerm.toLowerCase())
                    );
                    setMatchedCategory(catFound || null);

                    const params = new URLSearchParams();
                    params.append('query', searchTerm);
                    if (selectedCity) params.append('city', selectedCity);

                    const response = await fetch(`${API_BASE_URL}/events/search?${params.toString()}`);
                    if (response.ok) {
                        const data = await response.json();
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);

                        const validSuggestions = data.filter((event) => {
                            if (event.status && event.status !== 'approved') return false;
                            if (event.isHidden === true || event.hidden === true || event.isVisible === false) return false;

                            if (Array.isArray(event.sessions) && event.sessions.length > 0) {
                                return event.sessions.some((s) => {
                                    const raw = s.endDate || s.date;
                                    if (!raw) return true;
                                    const d = new Date(raw);
                                    if (isNaN(d.getTime())) return true;
                                    d.setHours(23, 59, 59, 999);
                                    return d >= today;
                                });
                            }

                            const eventDate = new Date(event.date);
                            eventDate.setHours(23, 59, 59, 999);
                            return eventDate >= today;
                        });

                        setSuggestions(validSuggestions.slice(0, 5));
                        setShowSuggestions(true);
                    }
                } catch (error) {}
            } else {
                setSuggestions([]);
                setMatchedCategory(null);
                setShowSuggestions(false);
            }
        }, 300);

        return () => clearTimeout(delayDebounceFn);
    }, [searchTerm, selectedCity]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (userDropdownRef.current && !userDropdownRef.current.contains(event.target)) {
                setShowUserDropdown(false);
            }
            if (eventsMenuRef.current && !eventsMenuRef.current.contains(event.target)) {
                setShowEventsMenu(false);
            }
            if (categoriesMenuRef.current && !categoriesMenuRef.current.contains(event.target)) {
                setShowCategoriesMenu(false);
            }
            if (searchWrapperRef.current && !searchWrapperRef.current.contains(event.target)) {
                setShowSuggestions(false);
                setShowCityMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Fecha drawer mobile ao trocar de rota
    useEffect(() => {
        setIsMobileDrawerOpen(false);
        setShowUserDropdown(false);
        setShowEventsMenu(false);
        setShowCategoriesMenu(false);
    }, [pathname]);

    const handleLogout = async () => {
        try {
            await fetch(`${API_BASE_URL}/auth/logout`, {
                method: 'POST',
                credentials: 'include'
            });
        } catch (error) {
        } finally {
            localStorage.removeItem('userId');
            localStorage.removeItem('userName');
            setIsLoggedIn(false);
            setUser(null);
            setShowUserDropdown(false);
            setIsMobileDrawerOpen(false);
            router.push('/');
        }
    };

    const handleSuggestionClick = (event) => {
        const eventSlug = event.slug || createEventSlug(event.title) || event._id || event.id;
        router.push(`/evento/${eventSlug}`);
        setShowSuggestions(false);
        setIsMobileDrawerOpen(false);
        setSearchTerm('');
    };

    const handleCategorySelect = (catName) => {
        setShowSuggestions(false);
        setShowCategoriesMenu(false);
        setIsMobileDrawerOpen(false);
        setSearchTerm('');

        if (pathname === '/') {
            window.dispatchEvent(new CustomEvent('vibz:scrollToCategory', { detail: catName }));
            return;
        }

        router.push(`/?category=${encodeURIComponent(catName)}`);
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        if (!searchTerm.trim() && !selectedCity) return;
        const params = new URLSearchParams();
        if (searchTerm.trim()) params.append('search', searchTerm.trim());
        if (selectedCity) params.append('city', selectedCity);
        setShowSuggestions(false);
        setIsMobileDrawerOpen(false);
        router.push(`/eventos?${params.toString()}`);
    };

    const getUserInitials = (name) => {
        if (!name) return 'V';
        const parts = name.trim().split(' ');
        if (parts.length === 1) return parts[0][0].toUpperCase();
        return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    };

    return (
        <>
            <header className="vibz-header-full" role="banner">
                <a href="#conteudo-principal" className="skip-to-content">
                    Pular para o conteúdo principal
                </a>

                <nav className="vibz-header-container" role="navigation" aria-label="Navegação principal">
                    {/* ESQUERDA: LOGO + LINKS DE NAVEGAÇÃO (DESKTOP) */}
                    <div className="vibz-left-group">
                        <Link href="/" className="vibz-logo-area" aria-label="Voltar para a página inicial da Vibz">
                            <img src="/img/vibe_site.png" alt="Vibz" />
                        </Link>

                        <ul className="vibz-nav-links">
                            <li>
                                <Link
                                    href="/"
                                    className={`vibz-nav-link ${pathname === '/' ? 'active' : ''}`}
                                >
                                    Início
                                </Link>
                            </li>

                            <li className="vibz-nav-dropdown-wrapper" ref={eventsMenuRef}>
                                <button
                                    type="button"
                                    className={`vibz-nav-link vibz-nav-btn ${pathname?.startsWith('/eventos') ? 'active' : ''}`}
                                    onClick={() => {
                                        setShowEventsMenu(!showEventsMenu);
                                        setShowCategoriesMenu(false);
                                    }}
                                    aria-expanded={showEventsMenu}
                                >
                                    Eventos <FaChevronDown className={`chevron ${showEventsMenu ? 'rotate' : ''}`} size={11} />
                                </button>

                                {showEventsMenu && (
                                    <div className="vibz-nav-popover" role="menu">
                                        <Link href="/eventos" className="popover-item" role="menuitem">
                                            Todos os eventos
                                        </Link>
                                        <Link href="/eventos?when=today" className="popover-item" role="menuitem">
                                            Acontecendo hoje
                                        </Link>
                                        <Link href="/eventos?when=week" className="popover-item" role="menuitem">
                                            Nesta semana
                                        </Link>
                                        <Link href="/eventos?free=true" className="popover-item" role="menuitem">
                                            Eventos gratuitos
                                        </Link>
                                    </div>
                                )}
                            </li>

                            <li className="vibz-nav-dropdown-wrapper" ref={categoriesMenuRef}>
                                <button
                                    type="button"
                                    className="vibz-nav-link vibz-nav-btn"
                                    onClick={() => {
                                        setShowCategoriesMenu(!showCategoriesMenu);
                                        setShowEventsMenu(false);
                                    }}
                                    aria-expanded={showCategoriesMenu}
                                >
                                    Categorias <FaChevronDown className={`chevron ${showCategoriesMenu ? 'rotate' : ''}`} size={11} />
                                </button>

                                {showCategoriesMenu && (
                                    <div className="vibz-nav-popover categories-popover" role="menu">
                                        {SYSTEM_CATEGORIES.map((cat) => (
                                            <button
                                                key={cat}
                                                type="button"
                                                className="popover-item"
                                                role="menuitem"
                                                onClick={() => handleCategorySelect(cat)}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </li>

                            <li>
                                <Link
                                    href="/sobre"
                                    className={`vibz-nav-link ${pathname === '/sobre' ? 'active' : ''}`}
                                >
                                    Sobre
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* CENTRO: BARRA DE BUSCA EM PÍLULA (DESKTOP) */}
                    <div className="vibz-search-desktop" ref={searchWrapperRef} role="search">
                        <form onSubmit={handleSearchSubmit} className="vibz-search-pill">
                            <FaSearch className="search-pill-icon" size={14} aria-hidden="true" />
                            <input
                                type="text"
                                placeholder="Buscar eventos..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onFocus={() => {
                                    if (suggestions.length > 0 || matchedCategory) setShowSuggestions(true);
                                }}
                                className="search-pill-input"
                                aria-label="Buscar eventos"
                            />

                            {searchTerm && (
                                <button
                                    type="button"
                                    className="search-clear-btn"
                                    onClick={() => {
                                        setSearchTerm('');
                                        setSuggestions([]);
                                        setShowSuggestions(false);
                                    }}
                                    aria-label="Limpar busca"
                                >
                                    <FaTimes size={12} />
                                </button>
                            )}

                            <div className="search-pill-divider" />

                            <button
                                type="button"
                                className="search-city-trigger"
                                onClick={() => setShowCityMenu(!showCityMenu)}
                                aria-haspopup="listbox"
                                aria-expanded={showCityMenu}
                                title={selectedCity || 'Todas as cidades'}
                            >
                                <FaMapMarkerAlt size={12} />
                                <span>{selectedCity || 'Cidade'}</span>
                            </button>
                        </form>

                        {/* Dropdown de Cidades */}
                        {showCityMenu && (
                            <div className="header-dropdown-menu city-dropdown" role="listbox">
                                <div
                                    className={`dropdown-item ${!selectedCity ? 'selected' : ''}`}
                                    role="option"
                                    aria-selected={!selectedCity}
                                    onClick={() => {
                                        setSelectedCity('');
                                        setShowCityMenu(false);
                                    }}
                                >
                                    <strong>Todas as cidades</strong>
                                </div>
                                {cities.length > 0 ? (
                                    cities.map((city, idx) => (
                                        <div
                                            key={idx}
                                            className={`dropdown-item ${selectedCity === city ? 'selected' : ''}`}
                                            role="option"
                                            aria-selected={selectedCity === city}
                                            onClick={() => {
                                                setSelectedCity(city);
                                                setShowCityMenu(false);
                                            }}
                                        >
                                            {city}
                                        </div>
                                    ))
                                ) : (
                                    <div className="dropdown-item muted">Nenhuma cidade listada</div>
                                )}
                            </div>
                        )}

                        {/* Dropdown de Sugestões */}
                        {showSuggestions && (suggestions.length > 0 || matchedCategory) && (
                            <div className="header-dropdown-menu suggestions-dropdown" role="listbox">
                                {matchedCategory && (
                                    <div
                                        className="suggestion-item category-highlight"
                                        role="option"
                                        onClick={() => handleCategorySelect(matchedCategory)}
                                    >
                                        <div className="suggestion-icon">
                                            <FaLayerGroup color="#6D00FF" aria-hidden="true" />
                                        </div>
                                        <div className="suggestion-info">
                                            <span className="suggestion-title">
                                                Ver tudo em <strong>{matchedCategory}</strong>
                                            </span>
                                            <span className="suggestion-date">Explorar categoria completa</span>
                                        </div>
                                    </div>
                                )}

                                {suggestions.map((event) => (
                                    <div
                                        key={event._id || event.id}
                                        className="suggestion-item"
                                        role="option"
                                        onClick={() => handleSuggestionClick(event)}
                                    >
                                        <Image
                                            src={event.imageUrl || 'https://placehold.co/40x40/png'}
                                            alt={event.title}
                                            width={38}
                                            height={38}
                                            className="suggestion-image"
                                        />
                                        <div className="suggestion-info">
                                            <span className="suggestion-title">{event.title}</span>
                                            <span className="suggestion-date">
                                                {new Date(event.date).toLocaleDateString('pt-BR')} • {event.city}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* DIREITA: NOTIFICAÇÕES, CTA DIVULGAR EVENTO, AVATAR E MENU MOBILE */}
                    <div className="vibz-right-area">
                        {/* Notificações Reais (Exibidas apenas quando logado) */}
                        <NotificationBell isLoggedIn={isLoggedIn} />

                        {/* Usuário Logado ou Entrar (Desktop) */}
                        <div className="desktop-only">
                            {isLoggedIn ? (
                                <div className="vibz-user-capsule" ref={userDropdownRef}>
                                    <button
                                        type="button"
                                        className={`vibz-avatar-btn ${showUserDropdown ? 'active' : ''}`}
                                        onClick={() => setShowUserDropdown(!showUserDropdown)}
                                        aria-haspopup="true"
                                        aria-expanded={showUserDropdown}
                                        aria-label="Menu do usuário"
                                    >
                                        {user?.avatar ? (
                                            <img src={user.avatar} alt={user.name} className="vibz-avatar-img" />
                                        ) : (
                                            <span className="vibz-avatar-initials">
                                                {getUserInitials(user?.name)}
                                            </span>
                                        )}
                                    </button>

                                    <div
                                        className={`vibz-dropdown ${showUserDropdown ? 'show' : ''}`}
                                        role="menu"
                                    >
                                        <div className="dropdown-user-info">
                                            <span className="greeting">Olá,</span>
                                            <strong>{user?.name?.split(' ')[0]}</strong>
                                        </div>
                                        <div className="dropdown-divider" />

                                        <button
                                            type="button"
                                            className="dropdown-item"
                                            role="menuitem"
                                            onClick={() => {
                                                setShowUserDropdown(false);
                                                router.push('/perfil');
                                            }}
                                        >
                                            <FaTicketAlt /> Meus Ingressos & Salvos
                                        </button>

                                        <button
                                            type="button"
                                            className="dropdown-item"
                                            role="menuitem"
                                            onClick={() => {
                                                setShowUserDropdown(false);
                                                router.push('/dashboard');
                                            }}
                                        >
                                            <FaCalendarPlus /> Meu Painel (Produtor)
                                        </button>

                                        <div className="dropdown-divider" />

                                        <button
                                            type="button"
                                            className="dropdown-item logout"
                                            role="menuitem"
                                            onClick={handleLogout}
                                        >
                                            <FaSignOutAlt /> Sair
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <Link href="/login" className="vibz-btn-ghost">
                                    Entrar
                                </Link>
                            )}
                        </div>

                        {/* Botão Hambúrguer (Apenas Mobile) */}
                        <button
                            type="button"
                            className="vibz-mobile-menu-btn mobile-only"
                            onClick={() => setIsMobileDrawerOpen(!isMobileDrawerOpen)}
                            aria-label={isMobileDrawerOpen ? 'Fechar menu' : 'Abrir menu'}
                            aria-expanded={isMobileDrawerOpen}
                        >
                            {isMobileDrawerOpen ? <FaTimes size={20} /> : <FaBars size={20} />}
                        </button>
                    </div>
                </nav>
            </header>

            {/* DRAWER LATERAL MOBILE */}
            {isMobileDrawerOpen && (
                <div className="vibz-mobile-overlay" onClick={() => setIsMobileDrawerOpen(false)}>
                    <aside
                        className="vibz-mobile-drawer"
                        onClick={(e) => e.stopPropagation()}
                        aria-label="Menu de navegação mobile"
                    >
                        <div className="drawer-header">
                            <img src="/img/vibe_site.png" alt="Vibz" className="drawer-logo" />
                            <button
                                type="button"
                                className="drawer-close-btn"
                                onClick={() => setIsMobileDrawerOpen(false)}
                                aria-label="Fechar menu"
                            >
                                <FaTimes size={18} />
                            </button>
                        </div>

                        {/* Busca no Drawer Mobile */}
                        <form onSubmit={handleSearchSubmit} className="drawer-search-box">
                            <FaSearch size={14} className="drawer-search-icon" />
                            <input
                                type="text"
                                placeholder="Buscar eventos, shows..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </form>

                        {/* Filtro de Cidade Mobile */}
                        <div className="drawer-city-select">
                            <FaMapMarkerAlt size={14} color="#6D00FF" />
                            <select
                                value={selectedCity}
                                onChange={(e) => setSelectedCity(e.target.value)}
                                aria-label="Selecionar cidade"
                            >
                                <option value="">Todas as cidades</option>
                                {cities.map((city, idx) => (
                                    <option key={idx} value={city}>
                                        {city}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="drawer-section">
                            <span className="drawer-section-title">Menu</span>
                            <Link href="/" className="drawer-link">
                                <FaHome /> Início
                            </Link>
                            <Link href="/eventos" className="drawer-link">
                                <FaCalendarAlt /> Todos os Eventos
                            </Link>
                            <Link href="/sobre" className="drawer-link">
                                <FaInfoCircle /> Sobre a Vibz
                            </Link>
                            <Link
                                href={isLoggedIn ? '/dashboard' : '/login'}
                                className="drawer-link highlight"
                            >
                                <FaPlusCircle /> Divulgar Evento
                            </Link>
                        </div>

                        <div className="drawer-section">
                            <span className="drawer-section-title">Categorias</span>
                            <div className="drawer-categories-grid">
                                {SYSTEM_CATEGORIES.map((cat) => (
                                    <button
                                        key={cat}
                                        type="button"
                                        className="drawer-cat-pill"
                                        onClick={() => handleCategorySelect(cat)}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="drawer-footer">
                            {isLoggedIn ? (
                                <button type="button" className="drawer-logout-btn" onClick={handleLogout}>
                                    <FaSignOutAlt /> Sair da conta ({user?.name?.split(' ')[0]})
                                </button>
                            ) : (
                                <Link href="/login" className="drawer-login-btn">
                                    Entrar ou Criar Conta
                                </Link>
                            )}
                        </div>
                    </aside>
                </div>
            )}

            {/* BARRA INFERIOR FIXA (MOBILE APP-LIKE NAVIGATION) */}
            <nav className="vibz-mobile-bottom-nav" aria-label="Navegação inferior mobile">
                <Link
                    href="/"
                    className={`bottom-nav-item ${pathname === '/' ? 'active' : ''}`}
                >
                    <FaHome size={19} />
                    <span>Início</span>
                </Link>

                <Link
                    href={isLoggedIn ? '/perfil' : '/login'}
                    className={`bottom-nav-item ${pathname === '/meus-ingressos' ? 'active' : ''}`}
                >
                    <FaHeart size={18} />
                    <span>Favoritos</span>
                </Link>

                <Link
                    href="/eventos"
                    className={`bottom-nav-item ${pathname?.startsWith('/eventos') ? 'active' : ''}`}
                >
                    <FaCalendarAlt size={18} />
                    <span>Eventos</span>
                </Link>

                <Link
                    href={isLoggedIn ? '/perfil' : '/login'}
                    className={`bottom-nav-item ${pathname === '/perfil' || pathname === '/dashboard' ? 'active' : ''}`}
                >
                    <FaUser size={18} />
                    <span>Perfil</span>
                </Link>
            </nav>
        </>
    );
}
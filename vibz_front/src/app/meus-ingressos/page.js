'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import toast, { Toaster } from 'react-hot-toast';
import { FaTicketAlt, FaCalendarDay, FaMapMarkerAlt, FaQrcode, FaHistory, FaTimes, FaDownload } from 'react-icons/fa';
import './MeusIngressos.css';

const getApiBaseUrl = () => {
    return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
};

const normalizeStatus = (status) => {
    const value = String(status || '').trim().toLowerCase();
    if (value === 'used') return 'used';
    if (value === 'cancelled' || value === 'canceled') return 'cancelled';
    return 'valid';
};

const getStatusLabel = (status) => {
    if (status === 'valid') return 'VÁLIDO PARA USO';
    if (status === 'cancelled') return 'CANCELADO';
    return 'JÁ UTILIZADO';
};

const TicketsSkeleton = () => (
    <div className="wallet-page">
        <Header />
        <main className="wallet-content">
            <div className="wallet-header">
                <div className="skeleton-text skeleton-pulse" style={{ width: '60%', height: '40px', margin: '0 auto 10px' }} />
                <div className="skeleton-text skeleton-pulse" style={{ width: '40%', height: '20px', margin: '0 auto' }} />
            </div>

            <div className="wallet-tabs" style={{ background: 'transparent', boxShadow: 'none' }}>
                <div className="skeleton-box skeleton-pulse" style={{ width: '280px', height: '45px', borderRadius: '12px', margin: '0 auto' }} />
            </div>

            <div className="tickets-grid">
                {[1, 2, 3].map((i) => (
                    <div key={i} className="ticket-card skeleton-card">
                        <div className="ticket-left" style={{ width: '100%', maxWidth: '130px' }}>
                            <div className="skeleton-box skeleton-pulse" style={{ width: '100%', height: '130px', borderRadius: '16px' }} />
                        </div>
                        <div className="ticket-center" style={{ flex: 1 }}>
                            <div className="skeleton-text skeleton-pulse" style={{ width: '80%', height: '22px', marginBottom: '8px' }} />
                            <div className="skeleton-text skeleton-pulse" style={{ width: '30%', height: '18px', marginBottom: '12px', borderRadius: '6px' }} />
                            <div className="skeleton-text skeleton-pulse" style={{ width: '60%', height: '14px', marginBottom: '6px' }} />
                            <div className="skeleton-text skeleton-pulse" style={{ width: '50%', height: '14px' }} />
                        </div>
                        <div className="ticket-right">
                            <div className="skeleton-box skeleton-pulse" style={{ width: '50px', height: '50px', borderRadius: '14px' }} />
                        </div>
                    </div>
                ))}
            </div>
        </main>
        <Footer />
    </div>
);

export default function MeusIngressos() {
    const router = useRouter();
    const API_BASE_URL = getApiBaseUrl();

    const [loading, setLoading] = useState(true);
    const [tickets, setTickets] = useState([]);
    const [activeTab, setActiveTab] = useState('valid');
    const [selectedTicket, setSelectedTicket] = useState(null);

    useEffect(() => {
        const fetchTickets = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/tickets/my-tickets`, {
                    credentials: 'include'
                });

                if (response.ok) {
                    const data = await response.json();
                    const normalized = Array.isArray(data)
                        ? data.map((t) => ({ ...t, status: normalizeStatus(t.status) }))
                        : [];
                    setTickets(normalized);
                } else {
                    if (response.status === 401) {
                        toast.error('Sua sessão expirou. Faça login novamente.');
                        router.push('/login');
                    } else {
                        toast.error('Erro ao carregar ingressos.');
                    }
                }
            } catch (error) {
                console.error(error);
                toast.error('Erro de conexão.');
            } finally {
                setLoading(false);
            }
        };
        fetchTickets();
    }, [router, API_BASE_URL]);

    const handleDownloadPDF = async (ticketId, eventTitle) => {
        const toastId = toast.loading('Baixando PDF...');

        try {
            const res = await fetch(`${API_BASE_URL}/tickets/${ticketId}/download`, {
                credentials: 'include'
            });

            if (res.ok) {
                const blob = await res.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                const safeTitle = String(eventTitle || 'evento').replace(/\s+/g, '_');
                a.download = `Ingresso_${safeTitle}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
                toast.success('Download concluído!', { id: toastId });
            } else {
                if (res.status === 401) router.push('/login');
                toast.error('Erro ao baixar.', { id: toastId });
            }
        } catch {
            toast.error('Erro de conexão.', { id: toastId });
        }
    };

    const formatText = (text) => {
        if (!text) return '';
        return text.toString()
            .replace(/(\d+)\s*[oO°]/g, '$1º')
            .replace(/(\d+)\s*[aAª]/g, '$1ª');
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'Data não definida';
        try {
            const cleanDate = dateString.toString().includes('T') ? dateString.split('T')[0] : dateString;
            const [year, month, day] = cleanDate.split('-');
            const date = new Date(year, month - 1, day);
            return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
        } catch {
            return 'Erro na data';
        }
    };

    const validTickets = tickets.filter((t) => t.status === 'valid');
    const historyTickets = tickets.filter((t) => t.status !== 'valid');

    const currentList = activeTab === 'valid' ? validTickets : historyTickets;

    const openTicket = (ticket) => setSelectedTicket(ticket);
    const closeTicket = () => setSelectedTicket(null);

    if (loading) return <TicketsSkeleton />;

    return (
        <div className="wallet-page">
            <Toaster position="top-center" />
            <Header />

            <main className="wallet-content">
                <div className="wallet-header">
                    <h1>Meus Ingressos</h1>
                    <p>Gerencie seus próximos eventos e histórico.</p>
                </div>

                <div className="wallet-tabs">
                    <button
                        className={`tab-btn ${activeTab === 'valid' ? 'active' : ''}`}
                        onClick={() => setActiveTab('valid')}
                    >
                        <FaTicketAlt /> Próximos
                    </button>
                    <button
                        className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
                        onClick={() => setActiveTab('history')}
                    >
                        <FaHistory /> Histórico
                    </button>
                </div>

                <div className="tickets-grid">
                    {currentList.length === 0 ? (
                        <div className="empty-wallet">
                            <FaTicketAlt className="empty-icon" />
                            <h3>Nenhum ingresso encontrado</h3>
                            <p>Você ainda não tem ingressos nesta categoria.</p>
                            <button className="btn-explore" onClick={() => router.push('/')}>Explorar Eventos</button>
                        </div>
                    ) : (
                        currentList.map((ticket) => {
                            const dateToShow = ticket.ticketType?.activityDate || ticket.event?.date;

                            return (
                                <div key={ticket.id || ticket._id} className="ticket-card" onClick={() => openTicket(ticket)}>
                                    <div className="ticket-left">
                                        <img
                                            src={ticket.event?.imageUrl || '/img/default-event.jpg'}
                                            alt={ticket.event?.title}
                                            className="ticket-thumb"
                                        />
                                    </div>

                                    <div className="ticket-center">
                                        <h3>{formatText(ticket.event?.title || 'Evento Desconhecido')}</h3>
                                        <span className="ticket-type">{formatText(ticket.ticketType?.name || 'Ingresso')}</span>

                                        <div className="ticket-meta">
                                            <span className="meta-item">
                                                <FaCalendarDay /> {formatDate(dateToShow)}
                                            </span>
                                            <span className="separator">•</span>
                                            <span className="meta-item">
                                                <FaMapMarkerAlt /> {ticket.event?.city || 'Local não informado'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="ticket-right">
                                        <button className="btn-qrTicket">
                                            <FaQrcode />
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </main>

            {selectedTicket && (
                <div className="modal-overlay" onClick={closeTicket}>
                    <div className="ticket-modal" onClick={(e) => e.stopPropagation()}>
                        <button className="close-modal" onClick={closeTicket}><FaTimes /></button>
                        <div className="modal-event-image" style={{ backgroundImage: `url(${selectedTicket.event?.imageUrl || '/img/default-event.jpg'})` }}>
                            <div className="modal-overlay-gradient" />
                            <h2>{formatText(selectedTicket.event?.title)}</h2>
                        </div>
                        <div className="modal-body">
                            <div className="qr-container">
                                {selectedTicket.qrCodeImage ? (
                                    <img
                                        src={selectedTicket.qrCodeImage}
                                        alt="QR Code Oficial"
                                        className="qr-image"
                                    />
                                ) : (
                                    <div className="qr-loading">Gerando QR...</div>
                                )}
                                <p className="qr-code-text">Apresente este código na entrada</p>
                            </div>

                            <div className="ticket-info-block">
                                <div className="info-row">
                                    <span>Titular</span>
                                    <strong>{selectedTicket.user?.name || 'Você'}</strong>
                                </div>
                                <div className="info-row">
                                    <span>Categoria</span>
                                    <strong>{formatText(selectedTicket.ticketType?.name)}</strong>
                                </div>
                                <div className="info-row">
                                    <span>Data</span>
                                    <strong>{formatDate(selectedTicket.ticketType?.activityDate || selectedTicket.event?.date)}</strong>
                                </div>

                                {selectedTicket.ticketType?.startTime && (
                                    <div className="info-row">
                                        <span>Horário</span>
                                        <strong>{selectedTicket.ticketType.startTime} - {selectedTicket.ticketType.endTime}</strong>
                                    </div>
                                )}

                                <div className="status-row">
                                    <span className={`status-pill ${selectedTicket.status}`}>
                                        {getStatusLabel(selectedTicket.status)}
                                    </span>
                                </div>

                                <button
                                    className="btn-download-pdf"
                                    onClick={() => handleDownloadPDF(selectedTicket.id || selectedTicket._id, selectedTicket.event?.title)}
                                >
                                    <FaDownload /> Baixar PDF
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
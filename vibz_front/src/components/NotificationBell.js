'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  FaBell,
  FaCheckDouble,
  FaTicketAlt,
  FaStar,
  FaCalendarCheck,
  FaInfoCircle
} from 'react-icons/fa';
import './NotificationBell.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const diffSeconds = Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000);

  if (diffSeconds < 60) return 'Agora';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Há ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ontem';
  if (diffDays < 7) return `Há ${diffDays} dias`;

  return new Date(dateInput).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit'
  });
}

function getNotificationIcon(type) {
  switch (type) {
    case 'ticket':
      return <FaTicketAlt size={13} aria-hidden="true" />;
    case 'highlight':
      return <FaStar size={13} aria-hidden="true" />;
    case 'event':
      return <FaCalendarCheck size={13} aria-hidden="true" />;
    default:
      return <FaInfoCircle size={13} aria-hidden="true" />;
  }
}

export default function NotificationBell({ isLoggedIn }) {
  const router = useRouter();
  const wrapperRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(
    async (silent = true) => {
      if (!isLoggedIn) {
        setNotifications([]);
        setIsOpen(false);
        return;
      }

      if (!silent) setLoading(true);

      try {
        const res = await fetch(`${API_BASE_URL}/notifications`, {
          credentials: 'include'
        });

        if (res.status === 401) {
          setNotifications([]);
          return;
        }

        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data.notifications || [];
          setNotifications(list);
        }
      } catch (err) {
        console.error('Erro ao carregar notificações:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isLoggedIn]
  );

  useEffect(() => {
    if (!isLoggedIn) {
      setNotifications([]);
      setIsOpen(false);
      return;
    }

    fetchNotifications(false);

    const handleFocus = () => fetchNotifications(true);
    window.addEventListener('focus', handleFocus);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(true);
      }
    }, 45000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [isLoggedIn, fetchNotifications]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!isLoggedIn) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleToggle = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState) {
      fetchNotifications(true);
    }
  };

  const handleItemClick = async (item) => {
    const notifId = item.id || item._id;

    if (!item.read) {
      setNotifications((prev) =>
        prev.map((n) => ((n.id || n._id) === notifId ? { ...n, read: true } : n))
      );

      fetch(`${API_BASE_URL}/notifications/${notifId}/read`, {
        method: 'PATCH',
        credentials: 'include'
      }).catch((err) => console.error('Erro ao marcar como lida:', err));
    }

    setIsOpen(false);

    if (item.link) {
      router.push(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;

    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

    try {
      await fetch(`${API_BASE_URL}/notifications/read-all`, {
        method: 'PATCH',
        credentials: 'include'
      });
    } catch (err) {
      console.error('Erro ao marcar todas como lidas:', err);
    }
  };

  return (
    <div className="vibz-notif-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className={`vibz-notif-trigger ${isOpen ? 'active' : ''}`}
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `Notificações (${unreadCount} não lidas)`
            : 'Notificações'
        }
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <FaBell size={16} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="vibz-notif-badge">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="vibz-notif-popover"
          role="dialog"
          aria-label="Central de notificações"
        >
          <div className="notif-popover-header">
            <div className="notif-header-title">
              <strong>Notificações</strong>
              {unreadCount > 0 && (
                <span className="notif-unread-pill">{unreadCount}</span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-mark-all-btn"
                onClick={handleMarkAllRead}
              >
                <FaCheckDouble size={11} aria-hidden="true" />
                <span>Ler todas</span>
              </button>
            )}
          </div>

          <div className="notif-popover-body">
            {loading && notifications.length === 0 ? (
              <div className="notif-empty-state">
                <p>Carregando...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="notif-empty-state">
                <div className="notif-empty-icon" aria-hidden="true">
                  <FaBell size={16} />
                </div>
                <strong>Tudo em dia</strong>
                <p>Você não tem novas notificações no momento.</p>
              </div>
            ) : (
              notifications.map((item) => {
                const notifId = item.id || item._id;
                return (
                  <button
                    key={notifId}
                    type="button"
                    className={`notif-item-row ${!item.read ? 'unread' : ''}`}
                    onClick={() => handleItemClick(item)}
                  >
                    <div className={`notif-type-icon type-${item.type || 'info'}`}>
                      {getNotificationIcon(item.type)}
                    </div>

                    <div className="notif-item-content">
                      <div className="notif-item-top">
                        <strong>{item.title}</strong>
                        <span className="notif-time">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p>{item.message}</p>
                    </div>

                    {!item.read && (
                      <span className="notif-unread-dot" aria-label="Não lida" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
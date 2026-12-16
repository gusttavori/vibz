'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import {
  FaCamera,
  FaLock,
  FaChevronDown,
  FaChevronUp,
  FaSave,
  FaArrowLeft,
  FaEye,
  FaEyeSlash
} from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import './EditProfile.css';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const EditProfileSkeleton = () => (
  <div className="page-wrapper" aria-busy="true" aria-label="Carregando edição de perfil">
    <Header />
    <main className="edit-profile-content">
      <div className="edit-card">
        <div className="skeleton-edit-cover skeleton-pulse" />
        <div className="skeleton-edit-avatar skeleton-pulse" />
        <div className="skeleton-edit-body">
          <div className="skeleton-edit-line short skeleton-pulse" />
          <div className="skeleton-edit-input skeleton-pulse" />
          <div className="skeleton-edit-line short skeleton-pulse" />
          <div className="skeleton-edit-textarea skeleton-pulse" />
        </div>
      </div>
    </main>
    <Footer />
  </div>
);

const EditProfile = () => {
  const router = useRouter();

  const [userData, setUserData] = useState({
    name: '',
    bio: '',
    profilePicture: '',
    coverPicture: ''
  });

  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passwords, setPasswords] = useState({ new: '', confirm: '' });

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [files, setFiles] = useState({ profile: null, cover: null });

  // --- CARREGAR DADOS ---
  useEffect(() => {
    const fetchUserData = async () => {
      if (typeof window === 'undefined') return;

      try {
        const response = await fetch(`${API_BASE_URL}/users/me`, {
          credentials: 'include',
          cache: 'no-store'
        });

        if (!response.ok) {
          if (response.status === 401) {
            localStorage.removeItem('userId');
            localStorage.removeItem('userName');
            router.push('/login');
            return;
          }
          throw new Error('Falha ao carregar perfil.');
        }

        const data = await response.json();
        const user = data.user || data;

        setUserData({
          name: user.name || '',
          bio: user.bio || '',
          profilePicture: user.profilePicture || '',
          coverPicture: user.coverPicture || ''
        });
      } catch (err) {
        toast.error('Erro ao carregar dados do usuário.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, [router]);

  // --- HANDLERS ---
  const handleChange = (e) => {
    const { name, value } = e.target;
    setUserData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswords((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (type === 'profile') {
        setFiles((prev) => ({ ...prev, profile: file }));
        setUserData((prev) => ({ ...prev, profilePicture: event.target.result }));
      } else {
        setFiles((prev) => ({ ...prev, cover: file }));
        setUserData((prev) => ({ ...prev, coverPicture: event.target.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    const formData = new FormData();
    formData.append('name', userData.name.trim());
    formData.append('bio', userData.bio);

    if (files.profile) formData.append('profilePicture', files.profile);
    if (files.cover) formData.append('coverPicture', files.cover);

    if (showPasswordSection && passwords.new) {
      if (passwords.new.length < 6) {
        toast.error('A nova senha deve ter no mínimo 6 caracteres.');
        setIsSubmitting(false);
        return;
      }
      if (passwords.new !== passwords.confirm) {
        toast.error('As senhas não coincidem.');
        setIsSubmitting(false);
        return;
      }
      formData.append('password', passwords.new);
    }

    try {
      const response = await fetch(`${API_BASE_URL}/users/me`, {
        method: 'PUT',
        credentials: 'include',
        body: formData
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.push('/login');
          return;
        }
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Falha ao atualizar.');
      }

      toast.success('Perfil atualizado com sucesso!');

      setPasswords({ new: '', confirm: '' });
      setShowPasswordSection(false);
      setFiles({ profile: null, cover: null });

      localStorage.setItem('userName', userData.name.trim());
      window.dispatchEvent(new Event('authChange'));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <EditProfileSkeleton />;

  const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    userData.name || 'Vibz'
  )}&background=6D00FF&color=fff`;

  return (
    <div className="page-wrapper">
      <Toaster position="top-center" />
      <Header />

      <main id="conteudo-principal" className="edit-profile-content" tabIndex="-1">
        <div className="edit-card">
          {/* Barra superior com retorno ao perfil */}
          <div className="edit-topbar">
            <Link href="/perfil" className="back-profile-link">
              <FaArrowLeft size={12} aria-hidden="true" />
              <span>Voltar ao perfil</span>
            </Link>
          </div>

          <div className="edit-header">
            <h1>Editar Perfil</h1>
            <p>Atualize sua foto, capa, biografia e dados de acesso.</p>
          </div>

          <form onSubmit={handleSubmit} className="edit-form">
            {/* ÁREA DE IMAGENS */}
            <div className="images-section">
              <div className="cover-wrapper">
                {userData.coverPicture ? (
                  <img
                    src={userData.coverPicture}
                    alt="Prévia da imagem de capa"
                    className="cover-img"
                  />
                ) : (
                  <div className="default-cover" aria-hidden="true">
                    <div className="cover-orb orb-left" />
                    <div className="cover-orb orb-right" />
                  </div>
                )}

                <label
                  className="upload-btn cover-btn"
                  tabIndex="0"
                  role="button"
                  aria-label="Alterar foto de capa"
                >
                  <FaCamera aria-hidden="true" />
                  <span>Alterar Capa</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileChange(e, 'cover')}
                    hidden
                  />
                </label>
              </div>

              <div className="avatar-wrapper">
                <img
                  src={userData.profilePicture || fallbackAvatar}
                  alt="Prévia da foto de perfil"
                  className="avatar-img"
                  onError={(e) => {
                    e.currentTarget.src = fallbackAvatar;
                  }}
                />
                <label
                  className="upload-btn avatar-btn"
                  tabIndex="0"
                  role="button"
                  title="Alterar foto de perfil"
                  aria-label="Alterar foto de perfil"
                >
                  <FaCamera size={14} aria-hidden="true" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileChange(e, 'profile')}
                    hidden
                  />
                </label>
              </div>
            </div>

            {/* CAMPOS DE TEXTO */}
            <div className="fields-container">
              <div className="input-group">
                <label htmlFor="edit-name">Nome Completo</label>
                <input
                  id="edit-name"
                  type="text"
                  name="name"
                  value={userData.name}
                  onChange={handleChange}
                  required
                  placeholder="Ex: Gustavo Ricardo"
                />
              </div>

              <div className="input-group">
                <div className="label-row">
                  <label htmlFor="edit-bio">Biografia</label>
                  <span className="char-counter">{userData.bio.length}/240</span>
                </div>
                <textarea
                  id="edit-bio"
                  name="bio"
                  value={userData.bio}
                  onChange={handleChange}
                  rows="4"
                  maxLength={240}
                  placeholder="Conte um pouco sobre você e os eventos que você curte..."
                />
              </div>

              {/* SEÇÃO DE SENHA */}
              <div className="password-section">
                <button
                  type="button"
                  className={`toggle-password ${showPasswordSection ? 'active' : ''}`}
                  onClick={() => setShowPasswordSection(!showPasswordSection)}
                  aria-expanded={showPasswordSection}
                >
                  <div className="toggle-left">
                    <div className="icon-box" aria-hidden="true">
                      <FaLock size={13} />
                    </div>
                    <div className="toggle-texts">
                      <span className="toggle-title">Alterar Senha</span>
                      <span className="toggle-subtitle">
                        Deixe em branco para manter a senha atual
                      </span>
                    </div>
                  </div>
                  {showPasswordSection ? (
                    <FaChevronUp size={13} aria-hidden="true" />
                  ) : (
                    <FaChevronDown size={13} aria-hidden="true" />
                  )}
                </button>

                <div className={`password-fields ${showPasswordSection ? 'open' : ''}`}>
                  <div className="password-grid">
                    <div className="input-group">
                      <label htmlFor="edit-new-password">Nova Senha</label>
                      <div className="password-input-wrap">
                        <input
                          id="edit-new-password"
                          type={showNewPass ? 'text' : 'password'}
                          name="new"
                          value={passwords.new}
                          onChange={handlePasswordChange}
                          placeholder="Mínimo 6 caracteres"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          className="eye-toggle-btn"
                          onClick={() => setShowNewPass((prev) => !prev)}
                          aria-label={showNewPass ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          {showNewPass ? <FaEyeSlash size={15} /> : <FaEye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="input-group">
                      <label htmlFor="edit-confirm-password">Confirmar Senha</label>
                      <div className="password-input-wrap">
                        <input
                          id="edit-confirm-password"
                          type={showConfirmPass ? 'text' : 'password'}
                          name="confirm"
                          value={passwords.confirm}
                          onChange={handlePasswordChange}
                          placeholder="Repita a nova senha"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          className="eye-toggle-btn"
                          onClick={() => setShowConfirmPass((prev) => !prev)}
                          aria-label={
                            showConfirmPass ? 'Ocultar confirmação' : 'Mostrar confirmação'
                          }
                        >
                          {showConfirmPass ? <FaEyeSlash size={15} /> : <FaEye size={15} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* AÇÕES */}
            <div className="form-actions">
              <button
                type="button"
                className="btn-cancel"
                onClick={() => router.back()}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-save" disabled={isSubmitting}>
                {isSubmitting ? (
                  'Salvando...'
                ) : (
                  <>
                    <FaSave aria-hidden="true" /> Salvar Alterações
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default EditProfile;
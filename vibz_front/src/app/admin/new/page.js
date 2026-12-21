'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import styles from './CadastroEvento.module.css';
import {
    FaImage, FaInstagram, FaPlus, FaTrashAlt, FaTicketAlt,
    FaStar, FaCalendarAlt, FaMapMarkerAlt, FaMusic,
    FaAlignLeft, FaArrowLeft, FaLink, FaCheckCircle, FaRegCircle,
    FaChevronDown, FaChevronUp, FaCopy, FaArrowRight, FaClipboardCheck
} from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const STEPS = ['Informações', 'Agenda e Local', 'Ingressos', 'Publicação'];

const safeParseJson = async (response) => {
    try {
        return await response.json();
    } catch {
        return {};
    }
};

const CadastroEvento = () => {
    const router = useRouter();

    const [currentStep, setCurrentStep] = useState(1);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('');
    const [ageRating, setAgeRating] = useState('Livre');
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState('');
    const [sellOnPlatform, setSellOnPlatform] = useState(true);
    const [externalUrl, setExternalUrl] = useState('');
    const [instagramImportUrl, setInstagramImportUrl] = useState('');
    const [isImportingInsta, setIsImportingInsta] = useState(false);

    const [tickets, setTickets] = useState([
        { name: '', price: '', quantity: '', isFree: false, hasSchedule: false, activityDate: '', startTime: '', endTime: '' }
    ]);
    const [expandedTicketIndex, setExpandedTicketIndex] = useState(0);

    const [requireCustomForm, setRequireCustomForm] = useState(false);
    const [formFields, setFormFields] = useState([
        { id: 1, label: '', type: 'text', required: true }
    ]);

    const [sessions, setSessions] = useState([
        { date: '', time: '', endDate: '', endTime: '', lineup: [] }
    ]);

    const [locationName, setLocationName] = useState('');
    const [addressStreet, setAddressStreet] = useState('');
    const [addressNumber, setAddressNumber] = useState('');
    const [addressDistrict, setAddressDistrict] = useState('');
    const [addressCity, setAddressCity] = useState('');
    const [addressState, setAddressState] = useState('');
    const [addressZipCode, setAddressZipCode] = useState('');

    const [organizers, setOrganizers] = useState([
        { name: '', instagram: '' }
    ]);

    const [isFeaturedRequested, setIsFeaturedRequested] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);
    const [loading, setLoading] = useState(false);

    const isBarCategory = category === 'Bares e Entretenimento';

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const imgParam = params.get('img');
            const descParam = params.get('desc');
            const orgParam = params.get('org');

            if (imgParam) setImagePreview(imgParam);
            if (descParam) setDescription(descParam);
            if (orgParam) {
                setTitle(orgParam);
                setOrganizers([{ name: orgParam, instagram: `@${orgParam.toLowerCase().replace(/\s+/g, '')}` }]);
                toast.success(`Dados de @${orgParam} importados com sucesso!`);
            }
        }
    }, []);

    useEffect(() => {
        if (isBarCategory) {
            setSellOnPlatform(false);
        }
    }, [isBarCategory]);

    useEffect(() => {
        const verifySession = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/auth/me`, {
                    method: 'GET',
                    credentials: 'include'
                });
                if (!res.ok) router.push('/login');
            } catch {
                router.push('/login');
            }
        };
        verifySession();
    }, [router]);

    const handleZipCodeChange = (value) => {
        const cleanValue = value.replace(/\D/g, '');
        const maskedValue = cleanValue.replace(/^(\d{5})(\d)/, '$1-$2').substring(0, 9);
        setAddressZipCode(maskedValue);
    };

    const handleImageUpload = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) return toast.error('Imagem muito grande (Máx: 5MB)');
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };

    const handleImportFromInstagram = async () => {
        if (!instagramImportUrl) return toast.error('Cole o link do post do Instagram.');
        setIsImportingInsta(true);
        try {
            const res = await fetch(`https://graph.facebook.com/v15.0/instagram_oembed?url=${encodeURIComponent(instagramImportUrl)}&omitscript=true`);
            const data = await safeParseJson(res);
            if (data && data.thumbnail_url) {
                setImagePreview(data.thumbnail_url);
                if (data.title) setDescription(data.title);
                toast.success('Flyer e legenda importados do Instagram!');
            } else {
                toast.error('Não foi possível extrair a imagem deste link. Verifique se o post é público.');
            }
        } catch {
            toast.error('Erro ao importar do Instagram.');
        } finally {
            setIsImportingInsta(false);
        }
    };

    const handleAddOrganizer = () => setOrganizers([...organizers, { name: '', instagram: '' }]);
    const handleRemoveOrganizer = (index) => {
        if (organizers.length === 1) return toast.error('Mínimo de 1 organizador.');
        setOrganizers(organizers.filter((_, i) => i !== index));
    };
    const handleChangeOrganizer = (index, field, value) => {
        const updated = [...organizers];
        updated[index][field] = value;
        setOrganizers(updated);
    };

    const handleAddSession = () => setSessions([...sessions, { date: '', time: '', endDate: '', endTime: '', lineup: [] }]);
    const handleRemoveSession = (index) => {
        if (sessions.length === 1) return toast.error('Mínimo de 1 data.');
        setSessions(sessions.filter((_, i) => i !== index));
    };
    const handleChangeSession = (index, field, value) => {
        const updated = [...sessions];
        updated[index][field] = value;
        setSessions(updated);
    };

    const handleAddLineup = (sessionIndex) => {
        const updated = [...sessions];
        if (!updated[sessionIndex].lineup) updated[sessionIndex].lineup = [];
        updated[sessionIndex].lineup.push({ name: '', time: '' });
        setSessions(updated);
    };
    const handleRemoveLineup = (sessionIndex, artistIndex) => {
        const updated = [...sessions];
        updated[sessionIndex].lineup.splice(artistIndex, 1);
        setSessions(updated);
    };
    const handleLineupChange = (sessionIndex, artistIndex, field, value) => {
        const updated = [...sessions];
        updated[sessionIndex].lineup[artistIndex][field] = value;
        setSessions(updated);
    };

    const handleAddTicket = () => {
        setTickets([...tickets, { name: '', price: '', quantity: '', isFree: false, hasSchedule: false, activityDate: '', startTime: '', endTime: '' }]);
        setExpandedTicketIndex(tickets.length);
    };
    const handleDuplicateTicket = (index) => {
        const ticketToCopy = tickets[index];
        const newTicket = { ...ticketToCopy, name: `${ticketToCopy.name} (Cópia)` };
        const updated = [...tickets];
        updated.splice(index + 1, 0, newTicket);
        setTickets(updated);
        setExpandedTicketIndex(index + 1);
        toast.success('Atividade clonada com sucesso!');
    };
    const handleRemoveTicket = (index) => {
        if (tickets.length === 1) return toast.error('Mínimo de 1 ingresso/atividade.');
        setTickets(tickets.filter((_, i) => i !== index));
        setExpandedTicketIndex(Math.max(0, index - 1));
    };
    const handleChangeTicket = (index, field, value) => {
        const updated = [...tickets];
        updated[index][field] = value;
        if (field === 'isFree' && value === true) updated[index].price = '0';
        if (field === 'hasSchedule' && value === false) {
            updated[index].activityDate = '';
            updated[index].startTime = '';
            updated[index].endTime = '';
        }
        setTickets(updated);
    };

    const handleNextStep = () => {
        if (currentStep === 1) {
            if (!imageFile && !imagePreview) return toast.error('Adicione uma capa ou importe do Instagram.');
            if (!title.trim() || !category || !description.trim()) return toast.error('Preencha as informações principais.');
            for (const org of organizers) {
                if (!org.name.trim()) return toast.error('Preencha o nome de todos os organizadores.');
            }
        }
        if (currentStep === 2) {
            if (!locationName.trim() || !addressCity.trim()) return toast.error('Preencha o local e a cidade.');
            for (let i = 0; i < sessions.length; i++) {
                if (!sessions[i].date || !sessions[i].time) return toast.error(`Preencha data e hora da sessão ${i + 1}`);
            }
        }
        if (currentStep === 3 && sellOnPlatform) {
            for (let i = 0; i < tickets.length; i++) {
                const t = tickets[i];
                if (!t.name.trim()) return toast.error(`Preencha o nome do ingresso ${i + 1}`);
                if (!t.isFree) {
                    const parsedPrice = parseFloat(String(t.price).replace(',', '.'));
                    if (t.price === '' || t.price === null || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
                        return toast.error(`Preencha um preço válido no ingresso ${i + 1}`);
                    }
                }
                const parsedQty = parseInt(t.quantity, 10);
                if (!t.quantity || !Number.isInteger(parsedQty) || parsedQty < 1) {
                    return toast.error(`Preencha uma quantidade válida no ingresso ${i + 1}`);
                }
                if (t.hasSchedule && (!t.activityDate || !t.startTime)) {
                    return toast.error(`Preencha a data e horário da atividade: ${t.name || i + 1}`);
                }
            }
            if (requireCustomForm) {
                for (const f of formFields) {
                    if (!f.label.trim()) return toast.error('Preencha a pergunta em todos os campos personalizados.');
                }
            }
        }
        setCurrentStep((prev) => Math.min(prev + 1, 4));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handlePrevStep = () => {
        setCurrentStep((prev) => Math.max(prev - 1, 1));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!termsAccepted) return toast.error('Você deve confirmar e aceitar os termos.');

        const formData = new FormData();
        formData.append('title', title.trim());
        formData.append('description', description.trim());
        formData.append('category', category);
        formData.append('ageRating', ageRating);

        if (imageFile) {
            formData.append('image', imageFile);
        } else if (imagePreview) {
            formData.append('imageUrl', imagePreview.trim());
        }

        formData.append('sellOnPlatform', sellOnPlatform ? 'true' : 'false');
        if (!sellOnPlatform) {
            formData.append('externalUrl', externalUrl.trim());
            formData.append('isInformational', 'true');
            formData.append('formSchema', '[]');
        } else {
            formData.append('externalUrl', '');
            formData.append('isInformational', 'false');

            const formattedTickets = tickets.map((t) => {
                const parsedPrice = parseFloat(String(t.price || 0).replace(',', '.'));
                const safePrice = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0;
                return {
                    name: t.name.trim(),
                    price: t.isFree ? 0 : Math.round(safePrice * 100), // Int em centavos
                    quantity: parseInt(t.quantity, 10) || 0,
                    isFree: Boolean(t.isFree),
                    hasSchedule: Boolean(t.hasSchedule),
                    activityDate: t.hasSchedule && t.activityDate ? t.activityDate : null,
                    startTime: t.hasSchedule ? t.startTime : null,
                    endTime: t.hasSchedule ? t.endTime : null,
                    batch: 'Lote Único',
                    category: 'Inteira',
                    maxPerUser: 4
                };
            });

            formData.append('tickets', JSON.stringify(formattedTickets));

            const finalSchema = requireCustomForm
                ? formFields.filter((f) => f.label.trim() !== '')
                : [];
            formData.append('formSchema', JSON.stringify(finalSchema));
        }

        const formattedSessions = sessions.map((s) => {
            let isoStart = null;
            let isoEnd = null;
            try { isoStart = new Date(`${s.date}T${s.time}:00`).toISOString(); } catch {}
            try { if (s.endDate) isoEnd = new Date(`${s.endDate}T${s.endTime || '00:00'}:00`).toISOString(); } catch {}

            return {
                date: isoStart || s.date,
                endDate: isoEnd || s.endDate,
                lineup: s.lineup || []
            };
        });

        if (formattedSessions.length > 0) formData.append('date', formattedSessions[0].date);
        formData.append('sessions', JSON.stringify(formattedSessions));

        formData.append('location', locationName.trim());
        formData.append('city', addressCity.trim());
        formData.append('address', JSON.stringify({
            street: addressStreet.trim(),
            number: addressNumber.trim(),
            district: addressDistrict.trim(),
            city: addressCity.trim(),
            state: addressState.trim(),
            zipCode: addressZipCode.trim()
        }));

        formData.append('organizerInfo', JSON.stringify(organizers));
        formData.append('isFeaturedRequested', isFeaturedRequested ? 'true' : 'false');

        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/events`, {
                method: 'POST',
                credentials: 'include',
                body: formData
            });

            if (res.status === 401) {
                toast.error('Sessão expirada. Faça login novamente.');
                router.push('/login');
                return;
            }

            const data = await safeParseJson(res);
            if (!res.ok) {
                throw new Error(data?.message || data?.msg || 'Erro ao criar evento.');
            }

            toast.success('Evento enviado para análise na Agenda Cultural!');
            setTimeout(() => router.push('/dashboard'), 1500);
        } catch (err) {
            toast.error(err?.message || 'Erro de conexão com o servidor.');
        } finally {
            setLoading(false);
        }
    };

    const progressPercent = ((currentStep - 1) / (STEPS.length - 1)) * 100;

    return (
        <div className={styles.pageWrapper}>
            <Toaster position="top-right" />
            <Header />

            <main className={styles.mainContent}>
                <div className={styles.pageHeader}>
                    <button type="button" className={styles.backBtn} onClick={() => router.back()}>
                        <FaArrowLeft /> Cancelar e voltar
                    </button>
                    <h1>{isBarCategory ? 'Cadastrar Programação de Bar' : 'Cadastrar Novo Evento'}</h1>
                    <p>
                        {isBarCategory
                            ? 'Publique o line-up ou flyer do seu estabelecimento na agenda da cidade.'
                            : 'Preencha as etapas abaixo para publicar seu evento na Vibz.'}
                    </p>
                </div>

                {/* STEPPER */}
                <div className={styles.stepperContainer}>
                    <div className={styles.stepperTrack} />
                    <div className={styles.stepperProgress} style={{ width: `${progressPercent}%` }} />

                    {STEPS.map((stepName, index) => {
                        const stepNumber = index + 1;
                        const isActive = currentStep === stepNumber;
                        const isCompleted = currentStep > stepNumber;

                        return (
                            <div key={stepName} className={styles.stepItem}>
                                <div
                                    className={`${styles.stepCircle} ${
                                        isActive ? styles.stepActive : isCompleted ? styles.stepCompleted : ''
                                    }`}
                                >
                                    {isCompleted ? <FaCheckCircle /> : stepNumber}
                                </div>
                                <span className={`${styles.stepLabel} ${isActive ? styles.stepLabelActive : ''}`}>
                                    {stepName}
                                </span>
                            </div>
                        );
                    })}
                </div>

                <div className={styles.formContainer}>
                    {/* ================= PASSO 1 ================= */}
                    {currentStep === 1 && (
                        <div className={styles.wizardStep}>
                            <section className={styles.card}>
                                <div className={styles.inputGroupFull}>
                                    <label className={styles.label}>Categoria Principal</label>
                                    <select
                                        className={styles.select}
                                        value={category || ''}
                                        onChange={(e) => setCategory(e.target.value)}
                                        required
                                    >
                                        <option value="">Selecione uma categoria...</option>
                                        <option>Festas e Shows</option>
                                        <option>Acadêmico</option>
                                        <option>Congressos e Convenções</option>
                                        <option>Cursos e Workshops</option>
                                        <option>Teatro e Cultura</option>
                                        <option>Esportes</option>
                                        <option>Gastronomia</option>
                                        <option>Religioso</option>
                                        <option>Bares e Entretenimento</option>
                                    </select>
                                </div>

                                {isBarCategory && (
                                    <div className={styles.instaImportBox}>
                                        <h4 className={styles.instaImportTitle}>
                                            <FaInstagram /> Importar Flyer Direto do Instagram
                                        </h4>
                                        <p className={styles.instaImportDesc}>
                                            Cole o link do post público do Instagram do seu bar para puxar a arte e a legenda automaticamente.
                                        </p>
                                        <div className={styles.instaImportRow}>
                                            <input
                                                className={styles.input}
                                                placeholder="https://www.instagram.com/p/..."
                                                value={instagramImportUrl}
                                                onChange={(e) => setInstagramImportUrl(e.target.value)}
                                            />
                                            <button
                                                type="button"
                                                onClick={handleImportFromInstagram}
                                                disabled={isImportingInsta}
                                                className={styles.instaImportBtn}
                                            >
                                                {isImportingInsta ? 'Puxando...' : 'Importar'}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <div className={styles.cardHeader}>
                                    <div className={styles.iconWrapper}><FaImage /></div>
                                    <div>
                                        <h3>Identidade Visual e Descrição</h3>
                                        <span className={styles.cardSubtitle}>Capa em alta resolução e detalhes do evento</span>
                                    </div>
                                </div>

                                <div className={styles.uploadSection}>
                                    <div
                                        className={styles.uploadBox}
                                        onClick={() => document.getElementById('imageUpload').click()}
                                    >
                                        {imagePreview ? (
                                            <>
                                                <img src={imagePreview} className={styles.imagePreview} alt="Capa do evento" />
                                                <div className={styles.imageOverlay}>Clique para alterar a imagem</div>
                                            </>
                                        ) : (
                                            <div className={styles.uploadPlaceholder}>
                                                <FaImage size={40} />
                                                <strong>Carregar Capa ou Flyer</strong>
                                                <span>PNG, JPG ou WEBP até 5MB</span>
                                            </div>
                                        )}
                                    </div>
                                    <input type="file" id="imageUpload" accept="image/*" onChange={handleImageUpload} hidden />
                                </div>

                                <div className={styles.gridTwo}>
                                    <div className={styles.spanTwo}>
                                        <div className={styles.inputGroup}>
                                            <label className={styles.label}>
                                                {isBarCategory ? 'Nome do Estabelecimento / Bar' : 'Título do Evento'}
                                            </label>
                                            <div className={styles.inputWrapper}>
                                                <FaAlignLeft className={styles.inputIcon} />
                                                <input
                                                    className={styles.input}
                                                    value={title || ''}
                                                    onChange={(e) => setTitle(e.target.value)}
                                                    required
                                                    placeholder={isBarCategory ? 'Ex: Bar do Zé' : 'Ex: Festival de Música'}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className={styles.spanTwo}>
                                        <div className={styles.inputGroup}>
                                            <label className={styles.label}>Descrição / Programação</label>
                                            <textarea
                                                className={styles.textarea}
                                                value={description || ''}
                                                onChange={(e) => setDescription(e.target.value)}
                                                required
                                                placeholder={
                                                    isBarCategory
                                                        ? 'Happy hour, atrações da semana, promoções...'
                                                        : 'Detalhes completos do evento, cronograma e informações importantes...'
                                                }
                                            />
                                        </div>
                                    </div>

                                    {!isBarCategory && (
                                        <div className={styles.inputGroup}>
                                            <label className={styles.label}>Classificação Etária</label>
                                            <select
                                                className={styles.select}
                                                value={ageRating || 'Livre'}
                                                onChange={(e) => setAgeRating(e.target.value)}
                                            >
                                                <option>Livre</option>
                                                <option>12+</option>
                                                <option>14+</option>
                                                <option>16+</option>
                                                <option>18+</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                            </section>

                            <section className={styles.card}>
                                <div className={styles.cardHeader}>
                                    <div className={styles.iconWrapper}><FaInstagram /></div>
                                    <div>
                                        <h3>{isBarCategory ? 'Responsável / Estabelecimento' : 'Produtor(es) Organizador(es)'}</h3>
                                        <span className={styles.cardSubtitle}>Perfis exibidos na página pública</span>
                                    </div>
                                </div>

                                {organizers.map((org, index) => (
                                    <div
                                        key={index}
                                        className={`${styles.organizerBlock} ${
                                            index < organizers.length - 1 ? styles.organizerDivider : ''
                                        }`}
                                    >
                                        <div className={styles.organizerHeader}>
                                            <h4>Organizador #{index + 1}</h4>
                                            {organizers.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveOrganizer(index)}
                                                    className={styles.trashBtn}
                                                    title="Remover organizador"
                                                >
                                                    <FaTrashAlt />
                                                </button>
                                            )}
                                        </div>
                                        <div className={styles.gridTwo}>
                                            <div className={styles.inputGroup}>
                                                <label className={styles.label}>Nome</label>
                                                <input
                                                    className={styles.input}
                                                    placeholder="Ex: Produtora Vibz"
                                                    value={org.name}
                                                    onChange={(e) => handleChangeOrganizer(index, 'name', e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className={styles.inputGroup}>
                                                <label className={styles.label}>Instagram (Opcional)</label>
                                                <div className={styles.inputWrapper}>
                                                    <FaInstagram className={styles.inputIcon} />
                                                    <input
                                                        className={styles.input}
                                                        placeholder="@instagram"
                                                        value={org.instagram}
                                                        onChange={(e) => handleChangeOrganizer(index, 'instagram', e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}

                                {!isBarCategory && (
                                    <button type="button" onClick={handleAddOrganizer} className={styles.addBtnSmall}>
                                        <FaPlus /> Adicionar outro organizador
                                    </button>
                                )}
                            </section>
                        </div>
                    )}

                    {/* ================= PASSO 2 ================= */}
                    {currentStep === 2 && (
                        <div className={styles.wizardStep}>
                            <section className={styles.card}>
                                <div className={styles.cardHeader}>
                                    <div className={styles.iconWrapper}><FaCalendarAlt /></div>
                                    <div>
                                        <h3>{isBarCategory ? 'Dias de Funcionamento / Atrações' : 'Agenda de Realização'}</h3>
                                        <span className={styles.cardSubtitle}>Datas e horários de abertura e encerramento</span>
                                    </div>
                                </div>

                                {sessions.map((s, i) => (
                                    <div key={i} className={styles.sessionCard}>
                                        <div className={styles.sessionHeader}>
                                            <h4>Sessão / Data #{i + 1}</h4>
                                            {sessions.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveSession(i)}
                                                    className={styles.trashBtn}
                                                >
                                                    <FaTrashAlt />
                                                </button>
                                            )}
                                        </div>
                                        <div className={styles.gridTwo}>
                                            <div className={styles.inputGroup}>
                                                <label className={styles.label}>Início (Abertura)</label>
                                                <div className={styles.gridDateTime}>
                                                    <input
                                                        type="date"
                                                        className={styles.input}
                                                        value={s.date || ''}
                                                        onChange={(e) => handleChangeSession(i, 'date', e.target.value)}
                                                        required
                                                    />
                                                    <input
                                                        type="time"
                                                        className={styles.input}
                                                        value={s.time || ''}
                                                        onChange={(e) => handleChangeSession(i, 'time', e.target.value)}
                                                        required
                                                    />
                                                </div>
                                            </div>
                                            <div className={styles.inputGroup}>
                                                <label className={styles.label}>Fim (Encerramento - Opcional)</label>
                                                <div className={styles.gridDateTime}>
                                                    <input
                                                        type="date"
                                                        className={styles.input}
                                                        value={s.endDate || ''}
                                                        onChange={(e) => handleChangeSession(i, 'endDate', e.target.value)}
                                                    />
                                                    <input
                                                        type="time"
                                                        className={styles.input}
                                                        value={s.endTime || ''}
                                                        onChange={(e) => handleChangeSession(i, 'endTime', e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}

                                <button type="button" onClick={handleAddSession} className={styles.addBtnSmall}>
                                    <FaPlus /> Adicionar nova data
                                </button>
                            </section>

                            <section className={styles.card}>
                                <div className={styles.cardHeader}>
                                    <div className={styles.iconWrapper}><FaMapMarkerAlt /></div>
                                    <div>
                                        <h3>Localização</h3>
                                        <span className={styles.cardSubtitle}>Endereço onde o público vai encontrar o evento</span>
                                    </div>
                                </div>

                                <div className={styles.inputGroupFull}>
                                    <label className={styles.label}>Nome do Local / Estabelecimento</label>
                                    <div className={styles.inputWrapper}>
                                        <FaMapMarkerAlt className={styles.inputIcon} />
                                        <input
                                            className={styles.input}
                                            value={locationName || ''}
                                            onChange={(e) => setLocationName(e.target.value)}
                                            required
                                            placeholder="Ex: Centro de Convenções / Bar do Zé"
                                        />
                                    </div>
                                </div>

                                <div className={styles.gridAddressTop}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>CEP</label>
                                        <input
                                            className={styles.input}
                                            value={addressZipCode || ''}
                                            onChange={(e) => handleZipCodeChange(e.target.value)}
                                            required
                                            placeholder="00000-000"
                                        />
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Cidade</label>
                                        <input
                                            className={styles.input}
                                            value={addressCity || ''}
                                            onChange={(e) => setAddressCity(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>UF</label>
                                        <input
                                            className={styles.input}
                                            value={addressState || ''}
                                            onChange={(e) => setAddressState(e.target.value)}
                                            maxLength={2}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className={styles.gridAddressStreet}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Rua / Logradouro</label>
                                        <input
                                            className={styles.input}
                                            value={addressStreet || ''}
                                            onChange={(e) => setAddressStreet(e.target.value)}
                                        />
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Nº</label>
                                        <input
                                            className={styles.input}
                                            value={addressNumber || ''}
                                            onChange={(e) => setAddressNumber(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className={styles.inputGroup}>
                                    <label className={styles.label}>Bairro</label>
                                    <input
                                        className={styles.input}
                                        value={addressDistrict || ''}
                                        onChange={(e) => setAddressDistrict(e.target.value)}
                                    />
                                </div>
                            </section>
                        </div>
                    )}

                    {/* ================= PASSO 3 ================= */}
                    {currentStep === 3 && (
                        <div className={styles.wizardStep}>
                            {isBarCategory && (
                                <section className={`${styles.card} ${styles.lineupSectionCard}`}>
                                    <div className={styles.cardHeader}>
                                        <div className={`${styles.iconWrapper} ${styles.iconWrapperSolid}`}>
                                            <FaMusic />
                                        </div>
                                        <div>
                                            <h3 className={styles.purpleTitle}>Programação de Atrações (Line-up)</h3>
                                            <span className={styles.cardSubtitle}>
                                                Defina quem toca em cada data para alimentar a vitrine de shows ao vivo
                                            </span>
                                        </div>
                                    </div>

                                    {sessions.map((session, sIndex) => (
                                        <div key={sIndex} className={styles.lineupSessionBox}>
                                            <h4 className={styles.lineupDateTitle}>
                                                <FaCalendarAlt />
                                                {session.date
                                                    ? new Date(`${session.date}T12:00:00`).toLocaleDateString('pt-BR')
                                                    : `Data ${sIndex + 1}`}
                                            </h4>

                                            {(session.lineup || []).map((artist, aIndex) => (
                                                <div key={aIndex} className={styles.lineupArtistRow}>
                                                    <input
                                                        className={styles.input}
                                                        placeholder="Nome da Atração (Ex: Banda X)"
                                                        value={artist.name}
                                                        onChange={(e) => handleLineupChange(sIndex, aIndex, 'name', e.target.value)}
                                                    />
                                                    <input
                                                        type="time"
                                                        className={`${styles.input} ${styles.lineupTimeInput}`}
                                                        value={artist.time}
                                                        onChange={(e) => handleLineupChange(sIndex, aIndex, 'time', e.target.value)}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveLineup(sIndex, aIndex)}
                                                        className={styles.trashBtn}
                                                        title="Remover Artista"
                                                    >
                                                        <FaTrashAlt />
                                                    </button>
                                                </div>
                                            ))}

                                            <button
                                                type="button"
                                                onClick={() => handleAddLineup(sIndex)}
                                                className={styles.addLineupBtn}
                                            >
                                                <FaPlus /> Adicionar Atração neste dia
                                            </button>
                                        </div>
                                    ))}
                                </section>
                            )}

                            <section className={styles.card}>
                                <div className={styles.cardHeader}>
                                    <div className={styles.iconWrapper}><FaTicketAlt /></div>
                                    <div>
                                        <h3>
                                            {isBarCategory
                                                ? 'Link de Reservas / Redirecionamento'
                                                : 'Gestão de Ingressos e Reservas'}
                                        </h3>
                                        <span className={styles.cardSubtitle}>
                                            Configure lotes, entradas gratuitas ou link externo
                                        </span>
                                    </div>
                                </div>

                                {!isBarCategory && (
                                    <div className={styles.infoSwitchContainer}>
                                        <label className={styles.switch}>
                                            <input
                                                className={styles.hiddenCheckbox}
                                                type="checkbox"
                                                checked={sellOnPlatform}
                                                onChange={(e) => setSellOnPlatform(e.target.checked)}
                                            />
                                            <span className={styles.slider} />
                                        </label>
                                        <div className={styles.switchText}>
                                            <strong>Gerar Ingressos / Lista VIP pela Vibz</strong>
                                            <span>
                                                Desmarque se for usar o evento apenas como vitrine informativa ou redirecionar para link externo.
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {!sellOnPlatform ? (
                                    <div className={styles.externalUrlBox}>
                                        <label className={styles.label}>
                                            {isBarCategory
                                                ? 'Link do Instagram, WhatsApp para Reservas ou Cardápio'
                                                : 'Link de Vendas, Reservas ou Instagram (Opcional)'}
                                        </label>
                                        <div className={styles.inputWrapper}>
                                            <FaLink className={styles.inputIcon} />
                                            <input
                                                className={styles.input}
                                                type="url"
                                                value={externalUrl || ''}
                                                onChange={(e) => setExternalUrl(e.target.value)}
                                                placeholder="https://..."
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className={styles.ticketAccordionList}>
                                        {tickets.map((t, index) => {
                                            const isExpanded = expandedTicketIndex === index;
                                            return (
                                                <div
                                                    key={index}
                                                    className={`${styles.ticketAccordionItem} ${
                                                        isExpanded ? styles.ticketAccordionExpanded : ''
                                                    }`}
                                                >
                                                    <div
                                                        onClick={() => setExpandedTicketIndex(isExpanded ? -1 : index)}
                                                        className={styles.ticketAccordionHeader}
                                                    >
                                                        <div className={styles.ticketAccordionMeta}>
                                                            <strong>
                                                                <FaTicketAlt /> {t.name || `Ingresso / Atividade #${index + 1}`}
                                                            </strong>
                                                            <span>
                                                                {t.isFree
                                                                    ? 'Gratuito'
                                                                    : t.price
                                                                        ? `R$ ${t.price}`
                                                                        : 'Preço não definido'}{' '}
                                                                - {t.quantity ? `${t.quantity} vagas` : 'Vagas não definidas'}
                                                            </span>
                                                        </div>
                                                        <span className={styles.chevronIcon}>
                                                            {isExpanded ? <FaChevronUp /> : <FaChevronDown />}
                                                        </span>
                                                    </div>

                                                    {isExpanded && (
                                                        <div className={styles.ticketAccordionBody}>
                                                            <div className={styles.gridTwo}>
                                                                <div className={styles.spanTwo}>
                                                                    <div className={styles.inputGroup}>
                                                                        <label className={styles.label}>Nome do Ingresso / Reserva</label>
                                                                        <input
                                                                            className={styles.input}
                                                                            value={t.name}
                                                                            onChange={(e) => handleChangeTicket(index, 'name', e.target.value)}
                                                                            placeholder="Ex: Entrada VIP ou Reserva de Mesa"
                                                                            required
                                                                        />
                                                                    </div>
                                                                </div>

                                                                <div className={styles.inputGroup}>
                                                                    <label className={styles.label}>Vagas / Quantidade</label>
                                                                    <input
                                                                        type="number"
                                                                        min="1"
                                                                        className={styles.input}
                                                                        value={t.quantity}
                                                                        onChange={(e) => handleChangeTicket(index, 'quantity', e.target.value)}
                                                                        required
                                                                        placeholder="Ex: 50"
                                                                    />
                                                                </div>

                                                                <div className={styles.inputGroup}>
                                                                    <div className={styles.priceLabelRow}>
                                                                        <label className={styles.label}>Valor</label>
                                                                        <label className={styles.freeToggleLabel}>
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={t.isFree}
                                                                                onChange={(e) => handleChangeTicket(index, 'isFree', e.target.checked)}
                                                                            />
                                                                            Gratuito / Lista Free
                                                                        </label>
                                                                    </div>
                                                                    {!t.isFree ? (
                                                                        <input
                                                                            type="number"
                                                                            step="0.01"
                                                                            min="0"
                                                                            className={styles.input}
                                                                            value={t.price}
                                                                            onChange={(e) => handleChangeTicket(index, 'price', e.target.value)}
                                                                            required
                                                                            placeholder="R$ 0,00"
                                                                        />
                                                                    ) : (
                                                                        <div className={styles.freeBadgeBox}>
                                                                            R$ 0,00 (Sem Custo)
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            <div className={styles.ticketScheduleSection}>
                                                                <label className={styles.scheduleCheckLabel}>
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={t.hasSchedule || false}
                                                                        onChange={(e) => handleChangeTicket(index, 'hasSchedule', e.target.checked)}
                                                                    />
                                                                    Esta venda possui data/horário exclusivo?
                                                                </label>

                                                                {t.hasSchedule && (
                                                                    <div className={styles.ticketScheduleGrid}>
                                                                        <div>
                                                                            <label className={styles.miniFieldLabel}>DATA EXATA</label>
                                                                            <input
                                                                                type="date"
                                                                                className={styles.input}
                                                                                value={t.activityDate || ''}
                                                                                onChange={(e) => handleChangeTicket(index, 'activityDate', e.target.value)}
                                                                                required
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className={styles.miniFieldLabel}>INÍCIO</label>
                                                                            <input
                                                                                type="time"
                                                                                className={styles.input}
                                                                                value={t.startTime || ''}
                                                                                onChange={(e) => handleChangeTicket(index, 'startTime', e.target.value)}
                                                                                required
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className={styles.miniFieldLabel}>TÉRMINO</label>
                                                                            <input
                                                                                type="time"
                                                                                className={styles.input}
                                                                                value={t.endTime || ''}
                                                                                onChange={(e) => handleChangeTicket(index, 'endTime', e.target.value)}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            <div className={styles.ticketActionsRow}>
                                                                {tickets.length > 1 && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRemoveTicket(index)}
                                                                        className={styles.ticketRemoveBtn}
                                                                    >
                                                                        <FaTrashAlt /> Remover
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDuplicateTicket(index)}
                                                                    className={styles.ticketDuplicateBtn}
                                                                >
                                                                    <FaCopy /> Duplicar e Alterar Horário
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}

                                        <button type="button" onClick={handleAddTicket} className={styles.addTicketDashedBtn}>
                                            <FaPlus /> Adicionar Novo Lote / Ingresso
                                        </button>
                                    </div>
                                )}
                            </section>
                        </div>
                    )}

                    {/* ================= PASSO 4 ================= */}
                    {currentStep === 4 && (
                        <div className={styles.wizardStep}>
                            <section className={styles.card}>
                                <div className={styles.cardHeader}>
                                    <div className={styles.iconWrapper}><FaStar /></div>
                                    <div>
                                        <h3>Destaque e Revisão</h3>
                                        <span className={styles.cardSubtitle}>Confira os dados antes de enviar para publicação</span>
                                    </div>
                                </div>

                                <div
                                    onClick={() => setIsFeaturedRequested(!isFeaturedRequested)}
                                    className={`${styles.featuredToggleCard} ${
                                        isFeaturedRequested ? styles.featuredToggleActive : ''
                                    }`}
                                >
                                    <div className={styles.featuredToggleTop}>
                                        <strong>Solicitar Selo de Evento / Bar Patrocinado</strong>
                                        {isFeaturedRequested ? (
                                            <FaCheckCircle size={22} className={styles.featuredIconOn} />
                                        ) : (
                                            <FaRegCircle size={22} className={styles.featuredIconOff} />
                                        )}
                                    </div>
                                    <p>
                                        Após aprovação da equipe e confirmação do pagamento, aparecerá nos banners em destaque no topo da agenda cultural da cidade.
                                    </p>
                                </div>

                                <div className={styles.summaryBox}>
                                    <h4>Resumo do Cadastro</h4>
                                    <ul className={styles.summaryList}>
                                        <li><strong>Título / Estabelecimento:</strong> {title || '-'}</li>
                                        <li><strong>Categoria:</strong> {category || '-'}</li>
                                        <li><strong>Local:</strong> {locationName || '-'}</li>
                                        <li><strong>Sessões cadastradas:</strong> {sessions.length}</li>
                                        <li>
                                            <strong>Modelo:</strong>{' '}
                                            {sellOnPlatform ? 'Com Ingressos / Reservas Vibz' : 'Vitrine / Link Externo'}
                                        </li>
                                    </ul>
                                </div>
                            </section>

                            <div className={styles.publishFooter}>
                                <div className={styles.termsBox}>
                                    <label className={styles.termsLabel}>
                                        <input
                                            className={styles.checkbox}
                                            type="checkbox"
                                            checked={termsAccepted}
                                            onChange={(e) => setTermsAccepted(e.target.checked)}
                                        />
                                        <span>
                                            Confirmo que as informações estão corretas e estou ciente das políticas de publicação da plataforma Vibz.
                                        </span>
                                    </label>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleSubmit}
                                    className={styles.submitButton}
                                    disabled={loading || !termsAccepted}
                                >
                                    {loading ? (
                                        'PUBLICANDO...'
                                    ) : (
                                        <>
                                            <FaClipboardCheck /> CONFIRMAR E PUBLICAR
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* --- CONTROLES DE NAVEGAÇÃO DO WIZARD --- */}
                    <div className={styles.wizardNavBar}>
                        {currentStep > 1 ? (
                            <button type="button" onClick={handlePrevStep} className={styles.prevStepBtn}>
                                <FaArrowLeft /> Passo Anterior
                            </button>
                        ) : (
                            <div />
                        )}

                        {currentStep < 4 && (
                            <button type="button" onClick={handleNextStep} className={styles.nextStepBtn}>
                                Próximo Passo <FaArrowRight />
                            </button>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
};

export default CadastroEvento;
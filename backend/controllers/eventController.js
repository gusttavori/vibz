const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const jwt = require('jsonwebtoken');
const cloudinary = require('../config/cloudinary');
const { z } = require('zod');
const { createNotification } = require('../utils/notify');

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// ==========================================
// HELPERS DE SEGURANÇA E PARSE
// ==========================================

const getFirstZodError = (error) =>
    error?.issues?.[0]?.message || error?.errors?.[0]?.message || 'Dados inválidos.';

const safeJsonParse = (value, fallback) => {
    if (value === null || value === undefined) return fallback;
    if (typeof value !== 'string') return value;
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};

const safeDecodeURIComponent = (value) => {
    if (typeof value !== 'string') return '';
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

const isValidHttpUrl = (url) => {
    if (!url || typeof url !== 'string') return false;
    try {
        const parsed = new URL(url.trim());
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
};

const parseEndOfDay = (rawDate) => {
    if (!rawDate) return null;
    if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
        const [year, month, day] = rawDate.trim().split('-').map(Number);
        return new Date(year, month - 1, day, 23, 59, 59, 999);
    }
    const parsed = new Date(rawDate);
    if (isNaN(parsed.getTime())) return null;
    parsed.setHours(23, 59, 59, 999);
    return parsed;
};

// Permite identificar organizador/admin em rota pública (ex.: preview de evento pendente) sem exigir login
const getOptionalUser = async (req) => {
    try {
        const authHeader = req.header('Authorization');
        let token =
            req.cookies?.vibz_token ||
            (authHeader && /^Bearer\s+/i.test(authHeader)
                ? authHeader.replace(/^Bearer\s+/i, '')
                : req.header('x-auth-token'));

        if (typeof token !== 'string' || !token.trim()) return null;
        token = token.replace(/"/g, '').trim();

        const secret = process.env.JWT_SECRET;
        if (!secret && process.env.NODE_ENV === 'production') return null;

        const decoded = jwt.verify(token, secret || 'secret_temporario_vibz');
        const userId = decoded.id || decoded.user?.id;
        if (!userId) return null;

        return await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, isAdmin: true }
        });
    } catch {
        return null;
    }
};

// ==========================================
// 🛡️ ESQUEMA DE VALIDAÇÃO ZOD PARA EVENTOS
// ==========================================
const eventSchema = z.object({
    title: z.string().trim().min(3, 'O título do evento precisa ter no mínimo 3 caracteres.').max(200),
    description: z.string().trim().min(10, 'A descrição do evento precisa ter no mínimo 10 caracteres.').max(10000),
    category: z.string().trim().min(2, 'A categoria do evento é obrigatória.').max(100)
});

// ==========================================
// 🔗 GERADOR DE SLUG AMIGÁVEL
// ==========================================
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

// ==========================================
// 👁️ FILTRO DE VISIBILIDADE PÚBLICA
// ==========================================
const isEventPubliclyVisible = (event) => {
    if (!event) return false;
    if (event.status !== 'approved') return false;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const parsedSessions = safeJsonParse(event.sessions, []);

    if (Array.isArray(parsedSessions) && parsedSessions.length > 0) {
        return parsedSessions.some((s) => {
            const rawDate = s?.endDate || s?.date;
            if (!rawDate) return true;
            const sessionEnd = parseEndOfDay(rawDate);
            if (!sessionEnd) return true;
            return sessionEnd >= startOfToday;
        });
    }

    if (event.eventDate) {
        const eventEnd = parseEndOfDay(event.eventDate);
        if (eventEnd) return eventEnd >= startOfToday;
    }

    return true;
};

// ==========================================
// 🛡️ TRAVA LGPD (MINIMIZAÇÃO DE DADOS)
// ==========================================
const validateFormSchemaLGPD = (schema) => {
    if (!schema || !Array.isArray(schema)) return;

    const forbiddenPatterns = [
        /\b(religião|religiao|raça|raca|etnia|política|politica|sindicato|saúde|saude|doença|doenca|sexual|genético|genetico|biometria|biométrico)\b/i,
        /\b(senha|cartão de crédito|cartao de credito|cvv|conta bancária|conta bancaria|chave pix)\b/i,
        /\b(foto|cópia|copia|digitalização)\b.*\b(rg|cnh|passaporte|documento)\b/i,
        /\b(rg|cnh|passaporte|documento)\b.*\b(foto|cópia|copia|digitalização)\b/i,
        /\b(gps|tempo real)\b/i
    ];

    for (const field of schema) {
        const label = String(field?.label || field?.question || field?.name || '').toLowerCase();
        for (const pattern of forbiddenPatterns) {
            if (pattern.test(label)) {
                throw new Error(`Alerta LGPD: O campo "${field.label || field.name}" contém solicitações restritas pelas Políticas da Vibz.`);
            }
        }
    }
};

// --- HELPER: Junta os ingressos ao evento ---
const attachTicketsToEvents = async (events) => {
    if (!events || events.length === 0) return events;
    const eventIds = events.map((e) => e.id);
    const allTickets = await prisma.ticketType.findMany({ where: { eventId: { in: eventIds } } });
    return events.map((e) => ({
        ...e,
        ticketTypes: allTickets.filter((t) => t.eventId === e.id)
    }));
};

// --- HELPER: Normaliza ticket enviado no body ---
const normalizeTicketInput = (t) => {
    const rawPrice = t.price !== undefined && t.price !== null && t.price !== '' ? Number(t.price) : 0;
    const rawQty = t.quantity !== undefined && t.quantity !== null && t.quantity !== '' ? Number(t.quantity) : 0;
    const rawMax = t.maxPerUser !== undefined && t.maxPerUser !== null && t.maxPerUser !== '' ? Number(t.maxPerUser) : 4;

    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
        throw new Error(`Preço inválido no ingresso "${t.name || ''}".`);
    }
    if (!Number.isInteger(rawQty) || rawQty < 0) {
        throw new Error(`Quantidade inválida no ingresso "${t.name || ''}".`);
    }

    const parsedActivityDate =
        t.activityDate && t.activityDate !== '' ? new Date(t.activityDate) : null;
    if (parsedActivityDate && isNaN(parsedActivityDate.getTime())) {
        throw new Error(`Data de atividade inválida no ingresso "${t.name || ''}".`);
    }

    return {
        name: String(t.name || 'Ingresso').trim(),
        category: t.category || 'Inteira',
        isHalfPrice: Boolean(t.isHalfPrice),
        maxPerUser: Number.isInteger(rawMax) && rawMax >= 1 ? rawMax : 4,
        batchName: t.batch || t.batchName || 'Lote Único',
        // schema.prisma armazena TicketType.price como Int em centavos (se o front enviar reais, trocar para Math.round(rawPrice * 100))
        price: Math.round(rawPrice),
        quantity: rawQty,
        activityDate: parsedActivityDate,
        startTime: t.startTime || null,
        endTime: t.endTime || null
    };
};

// --- MAPPER PARA O FRONTEND ---
const mapEventToFrontend = (event, { includePrivate = false } = {}) => {
    const safeDate = event.eventDate
        ? new Date(event.eventDate).toISOString()
        : new Date(event.createdAt).toISOString();

    const parsedSessions = event.sessions
        ? safeJsonParse(event.sessions, [{ date: safeDate, endDate: safeDate }])
        : [{ date: safeDate, endDate: safeDate }];

    let parsedTickets = [];
    if (event.ticketTypes) {
        parsedTickets = safeJsonParse(event.ticketTypes, []);
    } else if (event.tickets) {
        parsedTickets = safeJsonParse(event.tickets, []);
    }

    if (Array.isArray(parsedTickets)) {
        parsedTickets = parsedTickets.map((t) => ({
            ...t,
            hasSchedule: !!(t.activityDate || t.startTime)
        }));
    } else {
        parsedTickets = [];
    }

    let organizerData = [];
    if (event.organizerInfo) {
        const info = safeJsonParse(event.organizerInfo, null);
        if (Array.isArray(info)) {
            organizerData = info;
        } else if (info && info.name) {
            organizerData = [info];
        }
    }

    const firstOrganizerName =
        organizerData.length > 0 && organizerData[0].name
            ? organizerData[0].name
            : 'Organização do Evento';
    const firstOrganizerInsta =
        organizerData.length > 0 && organizerData[0].instagram
            ? organizerData[0].instagram
            : '';

    const base = {
        ...event,
        _id: event.id,
        slug: createEventSlug(event.title) || event.id,
        classificacaoEtaria: event.ageRating || 'Livre',
        address: { street: event.location || '', city: event.city || '', number: 'S/N', state: 'BA' },
        sessions: parsedSessions,
        date: safeDate,
        tickets: parsedTickets,
        formSchema: safeJsonParse(event.formSchema, []),
        organizerInfo: event.organizerInfo,
        organizer: { name: firstOrganizerName, instagram: firstOrganizerInsta },
        organizerName: firstOrganizerName,
        organizerInstagram: firstOrganizerInsta,
        isInformational: event.isInformational !== undefined ? event.isInformational : true
    };

    // 🛡️ Não vaza link de pagamento de destaque nem status interno em rotas públicas
    if (!includePrivate) {
        delete base.highlightPaymentLink;
        delete base.highlightFee;
        delete base.highlightStatus;
        delete base.isFeaturedRequested;
    }

    return base;
};

// --- CRIAÇÃO DE EVENTOS ---
const createEvent = async (req, res) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ message: 'Acesso negado. Usuário não autenticado.' });
        }

        const {
            title, description, category, ageRating, date, sessions,
            location, city, address, organizerInfo,
            isFeaturedRequested, formSchema, externalUrl,
            tickets, isInformational
        } = req.body;

        const validation = eventSchema.safeParse({ title, description, category });
        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        if (externalUrl && !isValidHttpUrl(externalUrl)) {
            return res.status(400).json({ message: 'Link externo inválido. Use http:// ou https://.' });
        }

        const isFormSchemaProvided = formSchema !== undefined && formSchema !== null && formSchema !== '';
        const parsedFormSchema = isFormSchemaProvided ? safeJsonParse(formSchema, null) : [];
        if (!Array.isArray(parsedFormSchema)) {
            return res.status(400).json({ message: 'formSchema inválido.' });
        }

        try {
            validateFormSchemaLGPD(parsedFormSchema);
        } catch (lgpdError) {
            return res.status(400).json({ message: lgpdError.message });
        }

        const userId = req.user.id;
        let finalOrganizerData = [];
        if (organizerInfo) {
            let parsedOrganizerInfo = safeJsonParse(organizerInfo, null);
            if (typeof parsedOrganizerInfo === 'string') {
                parsedOrganizerInfo = safeJsonParse(parsedOrganizerInfo, null);
            }
            if (parsedOrganizerInfo) {
                finalOrganizerData = Array.isArray(parsedOrganizerInfo)
                    ? parsedOrganizerInfo
                    : [parsedOrganizerInfo];
            }
        }

        const isFeaturedBool = isFeaturedRequested === 'true' || isFeaturedRequested === true;
        const isInfoBool = isInformational === 'true' || isInformational === true;

        const parsedAddress = safeJsonParse(address, {});
        const parsedSessions = safeJsonParse(sessions, []);

        const isTicketsProvided = tickets !== undefined && tickets !== null && tickets !== '';
        const parsedTickets = isTicketsProvided ? safeJsonParse(tickets, null) : [];
        if (!isInfoBool && isTicketsProvided && !Array.isArray(parsedTickets)) {
            return res.status(400).json({ message: 'Formato inválido para ingressos.' });
        }

        let normalizedTickets = [];
        if (!isInfoBool && Array.isArray(parsedTickets) && parsedTickets.length > 0) {
            try {
                normalizedTickets = parsedTickets.map(normalizeTicketInput);
            } catch (ticketErr) {
                return res.status(400).json({ message: ticketErr.message });
            }
        }

        let imageUrl = '';
        if (req.file) {
            if (!ALLOWED_IMAGE_TYPES.includes(req.file.mimetype)) {
                return res.status(400).json({ message: 'Formato de imagem inválido (use JPG, PNG ou WebP).' });
            }
            const dataURI = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
            const cloudinaryResponse = await cloudinary.uploader.upload(dataURI, { folder: 'vibz_events' });
            imageUrl = cloudinaryResponse.secure_url;
        } else if (req.body.imageUrl) {
            if (!isValidHttpUrl(req.body.imageUrl)) {
                return res.status(400).json({ message: 'URL de imagem inválida.' });
            }
            imageUrl = req.body.imageUrl.trim();
        } else {
            return res.status(400).json({ message: 'A imagem do evento é obrigatória.' });
        }

        const firstSessionDate =
            Array.isArray(parsedSessions) && parsedSessions.length > 0 ? parsedSessions[0]?.date : null;
        const rawMainDate = date || firstSessionDate;
        const mainEventDate = rawMainDate ? new Date(rawMainDate) : new Date();

        if (isNaN(mainEventDate.getTime())) {
            return res.status(400).json({ message: 'Data do evento inválida.' });
        }

        const safeCity = typeof city === 'string' ? city.trim() : '';
        const safeLocation =
            typeof location === 'string' && location.trim()
                ? location.trim()
                : (typeof parsedAddress?.street === 'string' ? parsedAddress.street.trim() : '');

        const event = await prisma.$transaction(async (tx) => {
            const created = await tx.event.create({
                data: {
                    title: validation.data.title,
                    description: validation.data.description,
                    imageUrl,
                    city: safeCity,
                    location: safeLocation,
                    category: validation.data.category,
                    ageRating: ageRating || null,
                    status: 'pending',
                    organizerId: userId,
                    // 🛡️ Destaque só vira true após aprovação do admin + pagamento no webhook
                    isFeaturedRequested: isFeaturedBool,
                    isFeatured: false,
                    highlightStatus: isFeaturedBool ? 'pending' : 'none',
                    externalUrl: typeof externalUrl === 'string' && externalUrl.trim() ? externalUrl.trim() : null,
                    eventDate: mainEventDate,
                    sessions: Array.isArray(parsedSessions) ? parsedSessions : [],
                    organizerInfo: finalOrganizerData,
                    formSchema: parsedFormSchema,
                    isInformational: isInfoBool
                }
            });

            if (normalizedTickets.length > 0) {
                await tx.ticketType.createMany({
                    data: normalizedTickets.map((t) => ({ ...t, eventId: created.id }))
                });
            }

            return created;
        });

        const eventWithTickets = await attachTicketsToEvents([event]);

        await createNotification({
            userId,
            title: 'Evento enviado para análise',
            message: `Recebemos "${event.title}". Nossa equipe fará a revisão em breve.`,
            type: 'event',
            link: '/dashboard/meus-eventos'
        }).catch(() => {});

        const admins = await prisma.user.findMany({ where: { isAdmin: true }, select: { id: true } });
        for (const admin of admins) {
            if (admin.id !== userId) {
                await createNotification({
                    userId: admin.id,
                    title: isFeaturedBool ? 'Novo evento + pedido de destaque' : 'Novo evento para aprovação',
                    message: `"${event.title}" (${safeCity || 'Cidade não informada'}) aguarda moderação.`,
                    type: 'event',
                    link: '/admin'
                }).catch(() => {});
            }
        }

        return res.status(201).json({
            message: 'Evento publicado com sucesso.',
            event: mapEventToFrontend(eventWithTickets[0], { includePrivate: true })
        });
    } catch (error) {
        console.error('Erro no createEvent:', error);
        if (!res.headersSent) {
            return res.status(500).json({ message: 'Erro interno ao criar evento.' });
        }
    }
};

// --- ATUALIZAÇÃO DE EVENTOS ---
const updateEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const existingEvent = await prisma.event.findUnique({ where: { id } });

        if (!existingEvent) return res.status(404).json({ message: 'Evento não encontrado.' });
        if (existingEvent.organizerId !== userId && !req.user.isAdmin) {
            return res.status(403).json({ message: 'Sem permissão.' });
        }

        const {
            title, description, category, ageRating, location, city,
            sessions, organizerInfo, formSchema, externalUrl,
            tickets, isInformational
        } = req.body;

        const validation = eventSchema.safeParse({ title, description, category });
        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        if (externalUrl && !isValidHttpUrl(externalUrl)) {
            return res.status(400).json({ message: 'Link externo inválido. Use http:// ou https://.' });
        }

        // Só valida/sobrescreve formSchema se vier na requisição
        const isFormSchemaProvided = formSchema !== undefined && formSchema !== null && formSchema !== '';
        const parsedFormSchema = isFormSchemaProvided
            ? safeJsonParse(formSchema, null)
            : safeJsonParse(existingEvent.formSchema, []);

        if (isFormSchemaProvided && !Array.isArray(parsedFormSchema)) {
            return res.status(400).json({ message: 'formSchema inválido.' });
        }

        if (isFormSchemaProvided) {
            try {
                validateFormSchemaLGPD(parsedFormSchema);
            } catch (lgpdError) {
                return res.status(400).json({ message: lgpdError.message });
            }
        }

        let imageUrl = existingEvent.imageUrl;
        if (req.file) {
            if (!ALLOWED_IMAGE_TYPES.includes(req.file.mimetype)) {
                return res.status(400).json({ message: 'Formato de imagem inválido (use JPG, PNG ou WebP).' });
            }
            const dataURI = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
            const cloudinaryResponse = await cloudinary.uploader.upload(dataURI, { folder: 'vibz_events' });
            imageUrl = cloudinaryResponse.secure_url;
        }

        const parsedSessions = safeJsonParse(sessions, existingEvent.sessions);
        let mainEventDate = existingEvent.eventDate;
        if (Array.isArray(parsedSessions) && parsedSessions.length > 0 && parsedSessions[0]?.date) {
            const candidateDate = new Date(parsedSessions[0].date);
            if (!isNaN(candidateDate.getTime())) mainEventDate = candidateDate;
        }

        let parsedOrgInfo = existingEvent.organizerInfo;
        if (organizerInfo) {
            let tempInfo = safeJsonParse(organizerInfo, null);
            if (typeof tempInfo === 'string') tempInfo = safeJsonParse(tempInfo, null);
            if (tempInfo) parsedOrgInfo = Array.isArray(tempInfo) ? tempInfo : [tempInfo];
        }

        const isInfoBool = isInformational !== undefined
            ? (isInformational === 'true' || isInformational === true)
            : existingEvent.isInformational;

        // Só sincroniza lotes se o campo tickets for explicitamente enviado na requisição
        const isTicketsProvided = tickets !== undefined && tickets !== null && tickets !== '';
        const parsedTickets = isTicketsProvided ? safeJsonParse(tickets, null) : null;
        if (!isInfoBool && isTicketsProvided && !Array.isArray(parsedTickets)) {
            return res.status(400).json({ message: 'Formato inválido para ingressos.' });
        }

        let normalizedTickets = [];
        if (!isInfoBool && isTicketsProvided) {
            try {
                normalizedTickets = parsedTickets.map((t) => ({
                    id: typeof t.id === 'string' && t.id.trim() ? t.id.trim() : null,
                    data: normalizeTicketInput(t)
                }));
            } catch (ticketErr) {
                return res.status(400).json({ message: ticketErr.message });
            }
        }

        const nextExternalUrl =
            externalUrl === undefined
                ? existingEvent.externalUrl
                : (typeof externalUrl === 'string' && externalUrl.trim() ? externalUrl.trim() : null);

        const updatedEvent = await prisma.$transaction(async (tx) => {
            const savedEvent = await tx.event.update({
                where: { id },
                data: {
                    title: validation.data.title,
                    description: validation.data.description,
                    category: validation.data.category,
                    ageRating: ageRating !== undefined ? (ageRating || null) : existingEvent.ageRating,
                    imageUrl,
                    location: typeof location === 'string' ? location.trim() : existingEvent.location,
                    city: typeof city === 'string' ? city.trim() : existingEvent.city,
                    eventDate: mainEventDate,
                    sessions: parsedSessions,
                    organizerInfo: parsedOrgInfo,
                    externalUrl: nextExternalUrl,
                    formSchema: parsedFormSchema,
                    isInformational: isInfoBool
                }
            });

            if (!isInfoBool && isTicketsProvided) {
                const incomingIds = normalizedTickets.map((t) => t.id).filter(Boolean);

                // 🛡️ Só apaga lotes sem vendas; lotes com vendas são ocultados para preservar histórico
                await tx.ticketType.deleteMany({
                    where: { eventId: id, sold: 0, id: { notIn: incomingIds } }
                });
                await tx.ticketType.updateMany({
                    where: { eventId: id, sold: { gt: 0 }, id: { notIn: incomingIds } },
                    data: { status: 'hidden' }
                });

                for (const item of normalizedTickets) {
                    if (item.id) {
                        // 🛡️ Fecha IDOR: garante que só altera lotes pertencentes a este evento
                        await tx.ticketType.updateMany({
                            where: { id: item.id, eventId: id },
                            data: item.data
                        });
                    } else {
                        await tx.ticketType.create({ data: { ...item.data, eventId: id } });
                    }
                }
            }

            return savedEvent;
        });

        const eventWithTickets = await attachTicketsToEvents([updatedEvent]);
        return res.json(mapEventToFrontend(eventWithTickets[0], { includePrivate: true }));
    } catch (error) {
        console.error('Erro updateEvent:', error);
        return res.status(500).json({ message: 'Erro ao atualizar evento.' });
    }
};

// --- BUSCAS DE EVENTOS ---
const getMyEvents = async (req, res) => {
    try {
        const events = await prisma.event.findMany({
            where: { organizerId: req.user.id },
            orderBy: { createdAt: 'desc' }
        });
        const withTickets = await attachTicketsToEvents(events);
        const formattedEvents = withTickets.map((e) => mapEventToFrontend(e, { includePrivate: true }));
        return res.json({
            myEvents: formattedEvents,
            metrics: { activeEvents: events.filter((e) => e.status === 'approved').length }
        });
    } catch (error) {
        console.error('Erro getMyEvents:', error);
        return res.status(500).json({ message: 'Erro ao buscar eventos do painel.' });
    }
};

const getEvents = async (req, res) => {
    try {
        const events = await prisma.event.findMany({
            where: { status: 'approved' },
            include: { organizer: { select: { name: true, id: true } } },
            orderBy: { eventDate: 'asc' }
        });

        const visibleEvents = events.filter(isEventPubliclyVisible);
        const withTickets = await attachTicketsToEvents(visibleEvents);
        return res.status(200).json(withTickets.map((e) => mapEventToFrontend(e)));
    } catch (error) {
        console.error('Erro getEvents:', error);
        return res.status(500).json({ message: 'Erro ao buscar eventos públicos.' });
    }
};

const getEventById = async (req, res) => {
    try {
        const param = safeDecodeURIComponent(req.params.id || '').trim();
        if (!param) return res.status(404).json({ message: 'Evento não encontrado' });

        let event = null;

        try {
            event = await prisma.event.findUnique({
                where: { id: param },
                include: { organizer: { select: { name: true, id: true } } }
            });
        } catch {}

        if (!event) {
            const normalizedParam = createEventSlug(param);
            const candidates = await prisma.event.findMany({
                where: { status: 'approved' },
                include: { organizer: { select: { name: true, id: true } } },
                orderBy: { createdAt: 'desc' }
            });

            const matching = candidates.filter((ev) => createEventSlug(ev.title) === normalizedParam);
            event = matching.find(isEventPubliclyVisible) || matching[0] || null;
        }

        if (!event) return res.status(404).json({ message: 'Evento não encontrado' });

        const optionalUser = await getOptionalUser(req);
        const canViewPrivate = Boolean(
            optionalUser && (optionalUser.isAdmin || optionalUser.id === event.organizerId)
        );

        // 🛡️ Eventos não aprovados (pendentes/rejeitados) só são visíveis para o organizador ou admin
        if (event.status !== 'approved' && !canViewPrivate) {
            return res.status(404).json({ message: 'Evento não encontrado' });
        }

        const withTickets = await attachTicketsToEvents([event]);
        return res.json(mapEventToFrontend(withTickets[0], { includePrivate: canViewPrivate }));
    } catch (err) {
        console.error('Erro getEventById:', err);
        return res.status(500).json({ message: 'Erro no servidor' });
    }
};

const getFeaturedEvents = async (req, res) => {
    try {
        const events = await prisma.event.findMany({
            where: { isFeatured: true, status: 'approved' },
            orderBy: { eventDate: 'asc' }
        });
        const visibleEvents = events.filter(isEventPubliclyVisible);
        const withTickets = await attachTicketsToEvents(visibleEvents);
        return res.json(withTickets.map((e) => mapEventToFrontend(e)));
    } catch (e) {
        console.error('Erro getFeaturedEvents:', e);
        return res.status(500).json({ message: 'Erro ao buscar destaques.' });
    }
};

const getEventsByCategory = async (req, res) => {
    try {
        const decoded = safeDecodeURIComponent(req.params.categoryName || '').trim();
        if (!decoded) return res.json([]);

        const events = await prisma.event.findMany({
            where: {
                category: { contains: decoded, mode: 'insensitive' },
                status: 'approved'
            },
            orderBy: { eventDate: 'asc' }
        });
        const visibleEvents = events.filter(isEventPubliclyVisible);
        const withTickets = await attachTicketsToEvents(visibleEvents);
        return res.json(withTickets.map((e) => mapEventToFrontend(e)));
    } catch (error) {
        console.error('Erro getEventsByCategory:', error);
        return res.status(500).json({ message: 'Erro ao buscar por categoria' });
    }
};

const searchEvents = async (req, res) => {
    const { query, city } = req.query;
    if (!query && !city) return res.json([]);

    try {
        const decodedQuery = query ? safeDecodeURIComponent(String(query)).trim().slice(0, 120) : '';
        const cleanCity = city ? safeDecodeURIComponent(String(city)).trim().slice(0, 120) : '';

        if (!decodedQuery && !cleanCity) return res.json([]);

        const events = await prisma.event.findMany({
            where: {
                status: 'approved',
                city: cleanCity ? { equals: cleanCity, mode: 'insensitive' } : undefined,
                OR: decodedQuery
                    ? [
                        { title: { contains: decodedQuery, mode: 'insensitive' } },
                        { category: { contains: decodedQuery, mode: 'insensitive' } },
                        { location: { contains: decodedQuery, mode: 'insensitive' } }
                    ]
                    : undefined
            },
            orderBy: { eventDate: 'asc' }
        });
        const visibleEvents = events.filter(isEventPubliclyVisible);
        const withTickets = await attachTicketsToEvents(visibleEvents);
        return res.json(withTickets.map((e) => mapEventToFrontend(e)));
    } catch (err) {
        console.error('Erro searchEvents:', err);
        return res.status(500).json([]);
    }
};

const getEventCities = async (req, res) => {
    try {
        const events = await prisma.event.findMany({
            where: { status: 'approved' },
            select: { city: true, status: true, eventDate: true, sessions: true }
        });
        const activeCities = [
            ...new Set(events.filter(isEventPubliclyVisible).map((e) => e.city).filter(Boolean))
        ];
        return res.json(activeCities);
    } catch (err) {
        console.error('Erro getEventCities:', err);
        return res.status(500).json([]);
    }
};

const approveEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const event = await prisma.event.update({ where: { id }, data: { status: 'approved' } });
        const slug = createEventSlug(event.title) || event.id;

        await createNotification({
            userId: event.organizerId,
            title: 'Evento aprovado! 🎉',
            message: `Seu evento "${event.title}" já está publicado na agenda da Vibz.`,
            type: 'event',
            link: `/evento/${slug}`
        }).catch(() => {});

        return res.json({ success: true, message: 'Evento aprovado!' });
    } catch (error) {
        if (error.code === 'P2025') return res.status(404).json({ message: 'Evento não encontrado.' });
        console.error('Erro approveEvent:', error);
        return res.status(500).json({ message: 'Erro interno.' });
    }
};

const rejectEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const event = await prisma.event.update({ where: { id }, data: { status: 'rejected' } });

        await createNotification({
            userId: event.organizerId,
            title: 'Evento não aprovado',
            message: `O evento "${event.title}" foi recusado ou ocultado pela moderação.`,
            type: 'event',
            link: '/dashboard/meus-eventos'
        }).catch(() => {});

        return res.json({ success: true, message: 'Evento ocultado.' });
    } catch (error) {
        if (error.code === 'P2025') return res.status(404).json({ message: 'Evento não encontrado.' });
        console.error('Erro rejectEvent:', error);
        return res.status(500).json({ message: 'Erro ao ocultar evento.' });
    }
};

const getEventParticipants = async (req, res) => {
    try {
        const eventId = req.params.id;

        const event = await prisma.event.findUnique({ where: { id: eventId } });
        if (!event) return res.status(404).json({ message: 'Evento não encontrado.' });

        // 🛡️ Fecha IDOR grave: só organizador do evento ou admin pode ver participantes e QR Codes
        if (event.organizerId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({ message: 'Acesso negado.' });
        }

        const tickets = await prisma.ticket.findMany({
            where: { eventId },
            orderBy: { createdAt: 'desc' }
        });

        const userIds = [...new Set(tickets.map((t) => t.userId))];
        const ticketTypeIds = [...new Set(tickets.map((t) => t.ticketTypeId).filter(Boolean))];

        const [users, ticketTypes] = await Promise.all([
            userIds.length > 0
                ? prisma.user.findMany({
                    where: { id: { in: userIds } },
                    select: { id: true, name: true, email: true }
                })
                : [],
            ticketTypeIds.length > 0
                ? prisma.ticketType.findMany({
                    where: { id: { in: ticketTypeIds } },
                    select: { id: true, name: true, batchName: true }
                })
                : []
        ]);

        const userMap = new Map(users.map((u) => [u.id, u]));
        const typeMap = new Map(ticketTypes.map((tt) => [tt.id, tt]));

        const participants = tickets.map((t) => {
            const user = userMap.get(t.userId);
            const tType = t.ticketTypeId ? typeMap.get(t.ticketTypeId) : null;
            const rawCustomData = safeJsonParse(t.participantData, {});
            const customData =
                rawCustomData && typeof rawCustomData === 'object' && !Array.isArray(rawCustomData)
                    ? rawCustomData
                    : {};

            // 🛡️ Espalha customData antes para que respostas do formulário nunca sobrescrevam campos oficiais do ingresso
            return {
                ...customData,
                id: t.id,
                status: t.status,
                buyerName: user?.name || 'Desconhecido',
                buyerEmail: user?.email || 'Não informado',
                code: t.qrCodeData,
                ticketType: tType?.name || 'Geral',
                batch: tType?.batchName || 'Lote Único',
                purchaseDate: t.createdAt
            };
        });

        return res.json({
            eventTitle: event.title,
            eventImageUrl: event.imageUrl,
            formSchema: safeJsonParse(event.formSchema, []),
            participants
        });
    } catch (error) {
        console.error('Erro ao buscar participantes:', error);
        return res.status(500).json({ message: 'Erro interno ao carregar a lista de participantes.' });
    }
};

const toggleTicketStatus = async (req, res) => {
    try {
        const ticketId = req.params.ticketId || req.params.id || req.body.ticketId;

        if (!ticketId) {
            return res.status(400).json({ message: 'ID do ingresso obrigatório.' });
        }

        // Ticket não possui @relation 'event' no schema.prisma -> buscar separadamente
        const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
        if (!ticket) return res.status(404).json({ message: 'Ingresso não encontrado.' });

        const event = await prisma.event.findUnique({
            where: { id: ticket.eventId },
            select: { organizerId: true }
        });
        if (!event) return res.status(404).json({ message: 'Evento não encontrado.' });

        if (event.organizerId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({ message: 'Sem permissão.' });
        }

        if (ticket.status !== 'VALID' && ticket.status !== 'USED') {
            return res.status(400).json({
                message: `Não é possível alternar um ingresso com status ${ticket.status}.`
            });
        }

        // Enum IssuedTicketStatus é MAIÚSCULO: VALID / USED
        const newStatus = ticket.status === 'VALID' ? 'USED' : 'VALID';

        const updated = await prisma.ticket.updateMany({
            where: { id: ticketId, status: ticket.status },
            data: {
                status: newStatus,
                usedAt: newStatus === 'USED' ? new Date() : null
            }
        });

        if (updated.count === 0) {
            return res.status(409).json({
                message: 'O status deste ingresso foi alterado por outra ação. Atualize a lista.'
            });
        }

        return res.json({ success: true, newStatus });
    } catch (error) {
        console.error('Erro toggleTicketStatus:', error);
        return res.status(500).json({ message: 'Erro ao alterar o status do ingresso.' });
    }
};

const toggleFavorite = async (req, res) => { return res.status(200).json({ success: true }); };
const getPendingEvents = async (req, res) => { return res.json([]); };
const getPendingHighlights = async (req, res) => { return res.json([]); };
const approveHighlight = async (req, res) => { return res.json({}); };
const rejectHighlight = async (req, res) => { return res.json({}); };

module.exports = {
    createEvent, updateEvent, getMyEvents, getEvents, getEventById,
    toggleFavorite, getEventsByCategory, getFeaturedEvents, getEventCities,
    searchEvents, getPendingEvents, approveEvent, rejectEvent,
    getPendingHighlights, approveHighlight, rejectHighlight,
    getEventParticipants, toggleTicketStatus
};
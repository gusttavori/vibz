const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const cloudinary = require('../config/cloudinary');
const { z } = require('zod');

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const safeUserSelect = {
    id: true,
    name: true,
    email: true,
    isAdmin: true,
    emailVerified: true,
    stripeOnboardingComplete: true,
    profilePicture: true,
    coverPicture: true,
    bio: true,
    createdAt: true,
    updatedAt: true
};

const publicEventSelect = {
    id: true,
    title: true,
    description: true,
    imageUrl: true,
    city: true,
    location: true,
    category: true,
    ageRating: true,
    status: true,
    externalUrl: true,
    isInformational: true,
    isFeatured: true,
    priceFrom: true,
    eventDate: true,
    createdAt: true
};

const getFirstZodError = (error) =>
    error?.issues?.[0]?.message || error?.errors?.[0]?.message || 'Dados inválidos.';

// ==========================================
// 🛡️ ESQUEMA DE VALIDAÇÃO ZOD PARA USUÁRIO
// ==========================================
const userProfileSchema = z.object({
    name: z.string().trim().min(2, 'O nome deve ter no mínimo 2 caracteres.').max(120).optional(),
    bio: z.string().trim().max(500, 'A biografia pode ter no máximo 500 caracteres.').optional()
});

// Retorna perfil do usuário logado + Seus Eventos (sem expor password/tokens/stripeAccountId)
const getLoggedInUserProfile = async (req, res) => {
    try {
        const userId = req.user.id;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                ...safeUserSelect,
                favoritedEvents: { select: publicEventSelect }
            }
        });

        if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });

        const { favoritedEvents, ...userWithoutFavorites } = user;

        const myEvents = await prisma.event.findMany({
            where: { organizerId: userId },
            orderBy: { createdAt: 'desc' }
        });

        return res.status(200).json({
            user: { ...userWithoutFavorites, favoritedEvents: favoritedEvents || [] },
            myEvents,
            favoritedEvents: favoritedEvents || []
        });
    } catch (error) {
        console.error('Erro perfil:', error);
        return res.status(500).json({ message: 'Erro interno.' });
    }
};

const getPublicUserProfile = async (req, res) => {
    try {
        const { userId } = req.params;
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { name: true, profilePicture: true, coverPicture: true, createdAt: true, bio: true }
        });
        if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });

        const userEvents = await prisma.event.findMany({
            where: { organizerId: userId, status: 'approved' },
            select: publicEventSelect,
            orderBy: { eventDate: 'asc' }
        });
        return res.status(200).json({ user, userEvents });
    } catch (error) {
        console.error('Erro getPublicUserProfile:', error);
        return res.status(500).json({ message: 'Erro interno.' });
    }
};

const editUserProfile = async (req, res) => {
    try {
        const userId = req.user.id;

        const validation = userProfileSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        const { name, bio } = validation.data;
        const updateData = {};

        if (name) updateData.name = name;
        if (bio !== undefined) updateData.bio = bio;

        if (req.files && req.files.profilePicture?.[0]) {
            const file = req.files.profilePicture[0];
            if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
                return res.status(400).json({ message: 'Formato de imagem inválido (use JPG, PNG ou WebP).' });
            }
            const dataURI = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
            const resCloud = await cloudinary.uploader.upload(dataURI, { folder: 'vibz_profiles' });
            updateData.profilePicture = resCloud.secure_url;
        }

        if (req.files && req.files.coverPicture?.[0]) {
            const file = req.files.coverPicture[0];
            if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
                return res.status(400).json({ message: 'Formato de imagem inválido (use JPG, PNG ou WebP).' });
            }
            const dataURI = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
            const resCloud = await cloudinary.uploader.upload(dataURI, { folder: 'vibz_covers' });
            updateData.coverPicture = resCloud.secure_url;
        }

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: updateData,
            select: {
                ...safeUserSelect,
                favoritedEvents: { select: publicEventSelect }
            }
        });

        return res.status(200).json({ message: 'Atualizado!', user: updatedUser });
    } catch (error) {
        console.error('Erro editUserProfile:', error);
        return res.status(500).json({ message: 'Erro interno.' });
    }
};

const getFavoritedEvents = async (req, res) => {
    try {
        const { id } = req.params;

        // 🛡️ Fecha IDOR: só o próprio usuário ou admin pode ler seus favoritos
        if (id !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({ message: 'Acesso negado.' });
        }

        const user = await prisma.user.findUnique({
            where: { id },
            select: { favoritedEvents: { select: publicEventSelect } }
        });
        if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });

        return res.status(200).json(user.favoritedEvents || []);
    } catch (error) {
        console.error('Erro getFavoritedEvents:', error);
        return res.status(500).json({ message: 'Erro interno.' });
    }
};

const toggleFavorite = async (req, res) => {
    try {
        const userId = req.user.id;
        const { eventId } = req.body;

        if (!eventId || typeof eventId !== 'string') {
            return res.status(400).json({ message: 'ID do evento obrigatório.' });
        }

        const eventExists = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
        if (!eventExists) return res.status(404).json({ message: 'Evento não encontrado.' });

        const userCheck = await prisma.user.findUnique({
            where: { id: userId },
            select: { favoritedEvents: { where: { id: eventId }, select: { id: true } } }
        });

        if (!userCheck) return res.status(404).json({ message: 'Usuário não encontrado.' });

        const isFavorited = userCheck.favoritedEvents.length > 0;

        if (isFavorited) {
            await prisma.user.update({
                where: { id: userId },
                data: { favoritedEvents: { disconnect: { id: eventId } } }
            });
            return res.status(200).json({ message: 'Removido.', isFavorited: false });
        }

        await prisma.user.update({
            where: { id: userId },
            data: { favoritedEvents: { connect: { id: eventId } } }
        });
        return res.status(200).json({ message: 'Adicionado.', isFavorited: true });
    } catch (error) {
        console.error('Erro toggleFavorite:', error);
        return res.status(500).json({ message: 'Erro ao favoritar.' });
    }
};

const getMyTickets = async (req, res) => {
    try {
        // Ticket não possui @relation no schema.prisma e o enum IssuedTicketStatus é MAIÚSCULO ('VALID')
        const tickets = await prisma.ticket.findMany({
            where: { userId: req.user.id, status: 'VALID' },
            orderBy: { createdAt: 'desc' }
        });

        if (tickets.length === 0) return res.json([]);

        const eventIds = [...new Set(tickets.map((t) => t.eventId))];
        const ticketTypeIds = [...new Set(tickets.map((t) => t.ticketTypeId).filter(Boolean))];

        const [events, ticketTypes] = await Promise.all([
            prisma.event.findMany({
                where: { id: { in: eventIds } },
                select: { id: true, title: true, imageUrl: true, eventDate: true, location: true, city: true }
            }),
            ticketTypeIds.length > 0
                ? prisma.ticketType.findMany({
                    where: { id: { in: ticketTypeIds } },
                    select: { id: true, name: true, batchName: true }
                })
                : []
        ]);

        const eventMap = new Map(events.map((e) => [e.id, e]));
        const typeMap = new Map(ticketTypes.map((tt) => [tt.id, { name: tt.name, batchName: tt.batchName }]));

        const formatted = tickets.map((t) => ({
            ...t,
            event: eventMap.get(t.eventId) || null,
            ticketType: t.ticketTypeId ? (typeMap.get(t.ticketTypeId) || null) : null
        }));

        return res.json(formatted);
    } catch (error) {
        console.error('Erro getMyTickets (user):', error);
        return res.status(500).json({ message: 'Erro ao buscar ingressos.' });
    }
};

module.exports = {
    getLoggedInUserProfile,
    getPublicUserProfile,
    editUserProfile,
    getFavoritedEvents,
    toggleFavorite,
    getMyTickets
};
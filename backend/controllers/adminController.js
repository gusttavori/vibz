const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Stripe = require('stripe');
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const { z } = require('zod');
const { createNotification } = require('../utils/notify');

const isProduction = process.env.NODE_ENV === 'production';

// ==========================================
// HELPERS
// ==========================================

const getFirstZodError = (error) =>
    error?.issues?.[0]?.message || error?.errors?.[0]?.message || 'Dados inválidos.';

const safeCompareSecret = (input, expected) => {
    if (typeof input !== 'string' || typeof expected !== 'string' || !input || !expected) {
        return false;
    }
    const hashA = crypto.createHash('sha256').update(input).digest();
    const hashB = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(hashA, hashB);
};

// ==========================================
// 🛡️ ESQUEMAS DE VALIDAÇÃO ZOD (ALINHADOS AO SCHEMA)
// ==========================================

const EVENT_STATUS_VALUES = ['pending', 'approved', 'rejected', 'finished', 'cancelled'];

const updateEventStatusSchema = z.object({
    status: z.enum(EVENT_STATUS_VALUES, { message: 'Status de evento inválido.' })
});

const updateHighlightStatusSchema = z.object({
    highlightStatus: z.enum(['approved', 'rejected'], { message: 'Status de destaque inválido.' })
});

const couponSchema = z.object({
    code: z.string().trim().min(3, 'O código deve ter pelo menos 3 caracteres.').max(20),
    discountType: z.enum(['PERCENTAGE', 'FIXED', 'PERCENTAGE_FEE']),
    discountValue: z.number().int('O valor deve ser inteiro (centavos ou pontos-base).').positive('O valor deve ser positivo.'),
    partner: z.string().trim().min(2, 'Nome do parceiro obrigatório.').optional(),
    description: z.string().trim().max(300).optional(),
    maxUses: z.number().int().positive().nullable().optional(),
    minPurchaseAmount: z.number().int().min(0).nullable().optional(),
    eventId: z.string().trim().min(1).nullable().optional()
});

// Valores em Int conforme schema.prisma:
// platformFee: 1000 = 10.00% (máx 10000 = 100%)
// premiumPrice: 10000 = R$ 100,00 | standardPrice: 200 = R$ 2,00 | minFee: 200 = R$ 2,00
const settingsSchema = z.object({
    platformFee: z.number().int().min(0, 'A taxa não pode ser negativa.').max(10000, 'A taxa não pode passar de 10000 (100%).'),
    premiumPrice: z.number().int().min(0, 'O preço Premium não pode ser negativo.'),
    standardPrice: z.number().int().min(0, 'O preço Standard não pode ser negativo.'),
    minFee: z.number().int().min(0, 'A taxa mínima não pode ser negativa.').optional()
});

// ==========================================
// CONTROLLERS
// ==========================================

const loginAdmin = async (req, res) => {
    try {
        const { adminCode } = req.body;
        const correctAdminCode = process.env.ADMIN_CODE;
        const jwtSecret = process.env.JWT_SECRET;

        if (!correctAdminCode || (isProduction && !jwtSecret)) {
            console.error('FATAL: ADMIN_CODE ou JWT_SECRET não configurado.');
            return res.status(500).json({ message: 'Configuração de autenticação admin ausente.' });
        }

        if (!adminCode || typeof adminCode !== 'string') {
            return res.status(400).json({ message: 'O código do administrador é obrigatório.' });
        }

        if (!safeCompareSecret(adminCode, correctAdminCode)) {
            return res.status(401).json({ message: 'Código do administrador inválido.' });
        }

        // Vincula a sessão a um usuário real com isAdmin = true no banco
        const adminUser = await prisma.user.findFirst({
            where: { isAdmin: true },
            select: { id: true, name: true, email: true, isAdmin: true }
        });

        if (!adminUser) {
            return res.status(403).json({
                message: 'Nenhum usuário com isAdmin = true encontrado no banco de dados.'
            });
        }

        const token = jwt.sign(
            { id: adminUser.id },
            jwtSecret || 'secret_temporario_vibz',
            { expiresIn: '8h' }
        );

        return res.status(200).json({
            message: 'Login bem-sucedido!',
            token
        });
    } catch (error) {
        console.error('Erro no login do admin:', error);
        return res.status(500).json({ message: 'Erro interno do servidor.' });
    }
};

const getAdminStats = async (req, res) => {
    try {
        const totalUsers = await prisma.user.count();
        const pendingEvents = await prisma.event.count({ where: { status: 'pending' } });
        const pendingHighlights = await prisma.event.count({ where: { highlightStatus: 'pending' } });

        const financials = await prisma.order.aggregate({
            where: { status: 'paid' },
            _sum: { platformFee: true }
        });

        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const recentOrders = await prisma.order.findMany({
            where: {
                status: 'paid',
                createdAt: { gte: sevenDaysAgo }
            },
            select: { createdAt: true, platformFee: true }
        });

        return res.json({
            users: totalUsers,
            pendingEvents,
            pendingHighlights,
            revenue: financials._sum.platformFee || 0, // Em centavos
            chartData: recentOrders
        });
    } catch (error) {
        console.error('Erro getAdminStats:', error);
        return res.status(500).json({ message: 'Erro ao buscar estatísticas.' });
    }
};

const getEventsList = async (req, res) => {
    try {
        const { status, highlightStatus } = req.query;
        const where = {};

        if (status) {
            if (!EVENT_STATUS_VALUES.includes(status)) {
                return res.status(400).json({ message: 'Filtro de status inválido.' });
            }
            where.status = status;
        }
        if (typeof highlightStatus === 'string' && highlightStatus.trim()) {
            where.highlightStatus = highlightStatus.trim();
        }

        const events = await prisma.event.findMany({
            where,
            include: { organizer: { select: { name: true, email: true } } },
            orderBy: { createdAt: 'desc' }
        });

        return res.json(events);
    } catch (error) {
        console.error('Erro getEventsList:', error);
        return res.status(500).json({ message: 'Erro ao listar eventos.' });
    }
};

const updateEventStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const validation = updateEventStatusSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        const { status } = validation.data;

        const event = await prisma.event.update({
            where: { id },
            data: { status }
        });

        if (status === 'approved') {
            await createNotification({
                userId: event.organizerId,
                title: 'Evento aprovado! 🎉',
                message: `Seu evento "${event.title}" já está visível para o público.`,
                type: 'event',
                link: `/evento/${event.id}`
            }).catch(() => {});
        } else if (status === 'rejected') {
            await createNotification({
                userId: event.organizerId,
                title: 'Evento recusado na moderação',
                message: `Seu evento "${event.title}" não foi aprovado. Revise as informações no painel.`,
                type: 'event',
                link: '/dashboard/meus-eventos'
            }).catch(() => {});
        }

        return res.json(event);
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ message: 'Evento não encontrado.' });
        }
        console.error('Erro updateEventStatus:', error);
        return res.status(500).json({ message: 'Erro ao atualizar status do evento.' });
    }
};

const updateHighlightStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const validation = updateHighlightStatusSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        const { highlightStatus } = validation.data;

        const event = await prisma.event.findUnique({ where: { id } });
        if (!event) return res.status(404).json({ message: 'Evento não encontrado' });

        if (highlightStatus === 'rejected') {
            const updated = await prisma.event.update({
                where: { id },
                data: {
                    highlightStatus: 'rejected',
                    isFeaturedRequested: false,
                    isFeatured: false
                }
            });

            await createNotification({
                userId: event.organizerId,
                title: 'Solicitação de destaque recusada',
                message: `O pedido de destaque para "${event.title}" não foi aprovado.`,
                type: 'highlight',
                link: '/dashboard/meus-eventos'
            }).catch(() => {});

            return res.json({ message: 'Destaque rejeitado.', event: updated });
        }

        // APROVAÇÃO -> GERA COBRANÇA (valores em CENTAVOS conforme schema.prisma)
        const config = await prisma.systemConfig.findFirst();
        const standardDailyRateCents = config?.standardPrice ?? 200;    // R$ 2,00/dia
        const premiumFixedPriceCents = config?.premiumPrice ?? 10000;   // R$ 100,00 fixo

        let finalPriceCents = 0;
        let description = '';
        const isPremium = String(event.highlightTier || '').toUpperCase() === 'PREMIUM';

        if (isPremium) {
            finalPriceCents = premiumFixedPriceCents;
            description = `Destaque Premium (Fixo até a data do evento) - ${event.title}`;
        } else {
            const days = Math.max(1, Number(event.highlightDuration) || 7);
            finalPriceCents = days * standardDailyRateCents;
            description = `Destaque Standard (${days} diárias a R$ ${(standardDailyRateCents / 100).toFixed(2)}/dia) - ${event.title}`;
        }

        if (finalPriceCents <= 0) {
            return res.status(400).json({ message: 'Valor de destaque inválido na configuração.' });
        }

        const frontendUrl = process.env.FRONTEND_URL || (isProduction ? 'https://vibzeventos.com.br' : 'http://localhost:3000');

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card', 'boleto'],
            line_items: [{
                price_data: {
                    currency: 'brl',
                    product_data: {
                        name: `Destaque ${event.highlightTier || 'Standard'} - Vibz`,
                        description
                    },
                    unit_amount: finalPriceCents
                },
                quantity: 1
            }],
            mode: 'payment',
            success_url: `${frontendUrl}/dashboard/meus-eventos?success=highlight&eventId=${event.id}`,
            cancel_url: `${frontendUrl}/dashboard/meus-eventos?canceled=true`,
            metadata: {
                type: 'EVENT_HIGHLIGHT',
                eventId: event.id,
                tier: event.highlightTier || 'STANDARD',
                duration: String(Math.max(1, Number(event.highlightDuration) || 7))
            }
        });

        const updated = await prisma.event.update({
            where: { id },
            data: {
                highlightStatus: 'approved_waiting_payment',
                highlightPaymentLink: session.url,
                highlightFee: finalPriceCents
            }
        });

        await createNotification({
            userId: event.organizerId,
            title: 'Destaque aprovado! Link liberado ⭐',
            message: `Conclua o pagamento de R$ ${(finalPriceCents / 100).toFixed(2)} para ativar o destaque de "${event.title}".`,
            type: 'highlight',
            link: '/dashboard/meus-eventos'
        }).catch(() => {});

        return res.json({
            message: 'Aprovado! Link de pagamento gerado.',
            event: updated,
            paymentLink: session.url
        });
    } catch (error) {
        console.error('Erro ao atualizar destaque:', error);
        return res.status(500).json({ message: 'Erro ao atualizar destaque.' });
    }
};

const getSystemSettings = async (req, res) => {
    try {
        let config = await prisma.systemConfig.findFirst();
        if (!config) {
            config = await prisma.systemConfig.create({ data: {} });
        }
        return res.json(config);
    } catch (error) {
        console.error('Erro getSystemSettings:', error);
        return res.status(500).json({ message: 'Erro ao buscar configurações.' });
    }
};

const updateSystemSettings = async (req, res) => {
    try {
        const { platformFee, premiumPrice, standardPrice, minFee } = req.body;

        const payload = {
            platformFee: Number(platformFee),
            premiumPrice: Number(premiumPrice),
            standardPrice: Number(standardPrice),
            ...(minFee !== undefined ? { minFee: Number(minFee) } : {})
        };

        const validation = settingsSchema.safeParse(payload);
        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        const config = await prisma.systemConfig.findFirst();
        const updated = config
            ? await prisma.systemConfig.update({ where: { id: config.id }, data: validation.data })
            : await prisma.systemConfig.create({ data: validation.data });

        return res.json(updated);
    } catch (error) {
        console.error('Erro updateSystemSettings:', error);
        return res.status(500).json({ message: 'Erro ao salvar configurações.' });
    }
};

const getAllEventsAdmin = async (req, res) => {
    try {
        const events = await prisma.event.findMany({
            include: { organizer: { select: { name: true, email: true } } },
            orderBy: { createdAt: 'desc' }
        });
        return res.status(200).json(events);
    } catch (error) {
        console.error('Erro ao buscar todos os eventos (Admin):', error);
        return res.status(500).json({ message: 'Erro ao buscar eventos.' });
    }
};

const deleteEventAdmin = async (req, res) => {
    try {
        const { id } = req.params;

        const existingEvent = await prisma.event.findUnique({ where: { id }, select: { id: true } });
        if (!existingEvent) {
            return res.status(404).json({ message: 'Evento não encontrado.' });
        }

        const [ticketsSold, ordersCount] = await Promise.all([
            prisma.ticket.count({ where: { eventId: id } }),
            prisma.order.count({ where: { eventId: id } })
        ]);

        if (ticketsSold > 0 || ordersCount > 0) {
            // Enum EventStatus não tem 'archived'; usa 'cancelled'
            await prisma.event.update({
                where: { id },
                data: { status: 'cancelled' }
            });
            return res.status(200).json({ message: 'Evento cancelado/arquivado com sucesso (possui histórico de pedidos).' });
        }

        await prisma.$transaction(async (tx) => {
            await tx.ticketReservation.deleteMany({ where: { eventId: id } });
            await tx.ticketType.deleteMany({ where: { eventId: id } });
            await tx.event.delete({ where: { id } });
        });

        return res.status(200).json({ message: 'Evento excluído permanentemente.' });
    } catch (error) {
        console.error('Erro ao excluir evento (Admin):', error);
        return res.status(500).json({ message: 'Erro interno ao excluir evento.' });
    }
};

// --- CUPONS ---

const listCoupons = async (req, res) => {
    try {
        const coupons = await prisma.coupon.findMany({
            orderBy: { createdAt: 'desc' }
        });
        return res.json(coupons);
    } catch (error) {
        console.error('Erro coupons:', error);
        return res.status(500).json({ message: 'Erro ao listar cupons.' });
    }
};

const createCoupon = async (req, res) => {
    try {
        const {
            code,
            discountType,
            discountValue,
            value,
            partner,
            description,
            maxUses,
            minPurchaseAmount,
            eventId,
            expiresAt
        } = req.body;

        const rawDiscountValue = discountValue !== undefined ? discountValue : value;
        const parsedMaxUses = maxUses !== undefined && maxUses !== null && maxUses !== '' ? Number(maxUses) : null;
        const parsedMinPurchase = minPurchaseAmount !== undefined && minPurchaseAmount !== null && minPurchaseAmount !== '' ? Number(minPurchaseAmount) : null;

        const validation = couponSchema.safeParse({
            code: typeof code === 'string' ? code.trim().toUpperCase() : '',
            discountType: typeof discountType === 'string' ? discountType.trim().toUpperCase() : '',
            discountValue: Number(rawDiscountValue),
            partner: typeof partner === 'string' && partner.trim() ? partner.trim() : undefined,
            description: typeof description === 'string' && description.trim() ? description.trim() : undefined,
            maxUses: parsedMaxUses,
            minPurchaseAmount: parsedMinPurchase,
            eventId: typeof eventId === 'string' && eventId.trim() ? eventId.trim() : null
        });

        if (!validation.success) {
            return res.status(400).json({ message: getFirstZodError(validation.error) });
        }

        const data = validation.data;

        if (
            (data.discountType === 'PERCENTAGE' || data.discountType === 'PERCENTAGE_FEE') &&
            data.discountValue >= 10000
        ) {
            return res.status(400).json({ message: 'O desconto percentual deve ser menor que 10000 (100%).' });
        }

        let parsedExpiresAt = null;
        if (expiresAt) {
            const d = new Date(expiresAt);
            if (isNaN(d.getTime())) {
                return res.status(400).json({ message: 'Data de expiração inválida.' });
            }
            parsedExpiresAt = d;
        }

        const existing = await prisma.coupon.findUnique({ where: { code: data.code } });
        if (existing) {
            return res.status(400).json({ message: 'Código de cupom já existe.' });
        }

        const coupon = await prisma.coupon.create({
            data: {
                code: data.code,
                discountType: data.discountType,
                discountValue: data.discountValue,
                partner: data.partner || null,
                description: data.description || null,
                maxUses: data.maxUses ?? null,
                minPurchaseAmount: data.minPurchaseAmount ?? null,
                eventId: data.eventId ?? null,
                expiresAt: parsedExpiresAt
            }
        });

        return res.status(201).json(coupon);
    } catch (error) {
        console.error('Erro create coupon:', error);
        return res.status(500).json({ message: 'Erro ao criar cupom.' });
    }
};

const deleteCoupon = async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.coupon.delete({ where: { id } });
        return res.json({ message: 'Cupom excluído.' });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ message: 'Cupom não encontrado.' });
        }
        console.error('Erro deleteCoupon:', error);
        return res.status(500).json({ message: 'Erro ao excluir cupom.' });
    }
};

module.exports = {
    loginAdmin,
    getAdminStats,
    getEventsList,
    updateEventStatus,
    updateHighlightStatus,
    getSystemSettings,
    updateSystemSettings,
    getAllEventsAdmin,
    deleteEventAdmin,
    listCoupons,
    createCoupon,
    deleteCoupon
};
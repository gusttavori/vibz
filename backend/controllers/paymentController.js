const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const crypto = require('crypto');
const { generateAndSendTickets } = require('./ticketController');
const { sendNewSaleEmail } = require('../services/emailService');

const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_ORIGINS = isProduction
    ? [
        'https://vibzeventos.vercel.app',
        'https://vibzeventos.com.br',
        'https://www.vibzeventos.com.br'
    ]
    : [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'https://vibzeventos.vercel.app',
        'https://vibzeventos.com.br',
        'https://www.vibzeventos.com.br'
    ];

const getSafeOrigin = (req) => {
    const reqOrigin = req.headers.origin;
    if (reqOrigin && ALLOWED_ORIGINS.includes(reqOrigin)) return reqOrigin;
    return process.env.CLIENT_URL || process.env.FRONTEND_URL || (isProduction ? 'https://vibzeventos.com.br' : 'http://localhost:3000');
};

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

const connectStripeAccount = async (req, res) => {
    try {
        const userId = req.user.id;
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, stripeAccountId: true }
        });

        if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });

        let accountId = user.stripeAccountId;

        if (!accountId) {
            const account = await stripe.accounts.create({
                type: 'standard',
                email: user.email,
            });
            accountId = account.id;

            await prisma.user.update({
                where: { id: userId },
                data: { stripeAccountId: accountId }
            });
        }

        const origin = getSafeOrigin(req);

        const accountLink = await stripe.accountLinks.create({
            account: accountId,
            refresh_url: `${origin}/dashboard?refresh_stripe=true`,
            return_url: `${origin}/dashboard?success_stripe=true`,
            type: 'account_onboarding',
        });

        return res.json({ url: accountLink.url });
    } catch (error) {
        console.error('Erro ao gerar link Stripe:', error);
        return res.status(500).json({ message: 'Erro ao conectar com o banco.' });
    }
};

const checkCouponEligibility = async (code, eventId, userId) => {
    const cleanCode = String(code || '').trim();
    const coupon = await prisma.coupon.findUnique({
        where: { code: cleanCode, isActive: true }
    });

    if (!coupon) return { error: 'Cupom inválido ou expirado.', status: 404 };

    const now = new Date();
    if (coupon.validFrom && now < coupon.validFrom) {
        return { error: 'Cupom ainda não disponível.', status: 400 };
    }
    if ((coupon.validUntil && now > coupon.validUntil) || (coupon.expiresAt && now > coupon.expiresAt)) {
        return { error: 'Cupom expirado.', status: 400 };
    }
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
        return { error: 'Limite de usos deste cupom atingido.', status: 400 };
    }
    if (coupon.eventId && coupon.eventId !== eventId) {
        return { error: 'Este cupom não é válido para este evento.', status: 400 };
    }

    const userUsage = await prisma.couponUsage.findFirst({
        where: { userId, couponId: coupon.id }
    });
    if (userUsage) {
        return { error: 'Você já utilizou este cupom em outra compra.', status: 400 };
    }

    if (
        (coupon.discountType === 'PERCENTAGE' || coupon.discountType === 'PERCENTAGE_FEE') &&
        coupon.discountValue >= 10000
    ) {
        return { error: 'Configuração de cupom inválida (desconto excede o limite permitido).', status: 400 };
    }

    return { coupon };
};

const validateCoupon = async (req, res) => {
    try {
        const userId = req.user?.id;
        const { code, eventId } = req.body;

        if (!code || !eventId || !userId) {
            return res.status(400).json({ message: 'Dados incompletos ou usuário não autenticado.' });
        }

        const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
        if (!event) return res.status(404).json({ message: 'Evento não encontrado.' });

        const result = await checkCouponEligibility(code, eventId, userId);
        if (result.error) {
            return res.status(result.status).json({ message: result.error });
        }

        const { coupon } = result;
        return res.json({
            valid: true,
            code: coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            message: 'Cupom aplicado com sucesso!'
        });
    } catch (error) {
        console.error('Erro validar cupom:', error);
        return res.status(500).json({ message: 'Erro interno ao validar cupom.' });
    }
};

const createCheckoutSession = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) return res.status(401).json({ message: 'Sessão expirada. Faça login novamente.' });

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, name: true, email: true, emailVerified: true }
        });

        if (!user || !user.emailVerified) {
            return res.status(403).json({ message: 'Confirme seu e-mail antes de adquirir ingressos.' });
        }

        const { eventId, tickets, couponCode, participantData } = req.body;

        if (!eventId || !tickets || typeof tickets !== 'object' || Array.isArray(tickets)) {
            return res.status(400).json({ message: 'Dados do pedido inválidos.' });
        }

        const ticketEntries = Object.entries(tickets)
            .map(([ticketTypeId, qty]) => [ticketTypeId, Number(qty)])
            .filter(([, qty]) => Number.isInteger(qty) && qty > 0);

        if (ticketEntries.length === 0) {
            return res.status(400).json({ message: 'Selecione ao menos 1 ingresso.' });
        }

        const event = await prisma.event.findUnique({
            where: { id: eventId },
            include: { organizer: { select: { name: true, email: true } } }
        });

        if (!event) return res.status(404).json({ message: 'Evento não encontrado.' });
        if (event.isInformational) {
            return res.status(400).json({ message: 'Este evento é apenas informativo e não possui vendas online.' });
        }

        // --- VALIDAÇÃO DE CONFLITO DE HORÁRIO ---
        const ticketIdsToCheck = ticketEntries.map(([tid]) => tid);
        if (ticketIdsToCheck.length > 1) {
            const dbTickets = await prisma.ticketType.findMany({ where: { id: { in: ticketIdsToCheck } } });
            const toMinutes = (t) => {
                if (!t) return 0;
                const [h, m] = t.split(':').map(Number);
                return h * 60 + m;
            };

            for (let i = 0; i < dbTickets.length; i++) {
                for (let j = i + 1; j < dbTickets.length; j++) {
                    const t1 = dbTickets[i];
                    const t2 = dbTickets[j];
                    if (t1.activityDate && t2.activityDate && t1.startTime && t2.startTime && t1.endTime && t2.endTime) {
                        const d1 = new Date(t1.activityDate).toISOString().split('T')[0];
                        const d2 = new Date(t2.activityDate).toISOString().split('T')[0];
                        if (d1 === d2) {
                            if (Math.max(toMinutes(t1.startTime), toMinutes(t2.startTime)) < Math.min(toMinutes(t1.endTime), toMinutes(t2.endTime))) {
                                return res.status(400).json({ message: `Conflito de horário: "${t1.name}" e "${t2.name}" ocorrem simultaneamente.` });
                            }
                        }
                    }
                }
            }
        }

        // --- VALIDAÇÃO COMPLETA DE CUPOM ---
        let validCoupon = null;
        if (couponCode) {
            const couponResult = await checkCouponEligibility(couponCode, eventId, userId);
            if (couponResult.error) {
                return res.status(couponResult.status).json({ message: couponResult.error });
            }
            validCoupon = couponResult.coupon;
        }

        // --- TRANSAÇÃO ATÔMICA E RESERVA DE ESTOQUE ---
        const reservationResult = await prisma.$transaction(async (tx) => {
            const reservations = [];
            const items = [];

            for (const [ticketTypeId, quantity] of ticketEntries) {
                const tType = await tx.ticketType.findUnique({ where: { id: ticketTypeId } });
                if (!tType || tType.eventId !== eventId || tType.status !== 'active') continue;

                const activeReservations = await tx.ticketReservation.aggregate({
                    _sum: { quantity: true },
                    where: { ticketTypeId, expiresAt: { gt: new Date() } }
                });

                const reservedCount = activeReservations._sum.quantity || 0;
                const available = tType.quantity - tType.sold - reservedCount;

                if (available < quantity) {
                    throw new Error(`Infelizmente, o ingresso "${tType.name}" esgotou as vagas neste exato segundo.`);
                }

                const userBoughtCount = await tx.ticket.count({
                    where: { userId, ticketTypeId, status: { in: ['VALID', 'USED'] } }
                });
                const userReservedCount = await tx.ticketReservation.aggregate({
                    _sum: { quantity: true },
                    where: { userId, ticketTypeId, expiresAt: { gt: new Date() } }
                });

                const totalUserHas = userBoughtCount + (userReservedCount._sum.quantity || 0);
                const maxAllowed = tType.maxPerUser || 4;

                if ((totalUserHas + quantity) > maxAllowed) {
                    throw new Error(`O limite para "${tType.name}" é de ${maxAllowed} ingresso(s) por pessoa.`);
                }

                const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
                const reservation = await tx.ticketReservation.create({
                    data: { userId, eventId, ticketTypeId, quantity, expiresAt }
                });

                reservations.push(reservation);
                items.push({
                    ticketTypeId: tType.id,
                    name: tType.name,
                    batchName: tType.batchName,
                    quantity,
                    unitPrice: tType.price
                });
            }

            if (items.length === 0) {
                throw new Error('Nenhum ingresso válido disponível para este evento.');
            }

            return { reservations, items };
        });

        // --- MATEMÁTICA FINANCEIRA (EM CENTAVOS) ---
        const itemsToProcess = reservationResult.items;
        const orderItemsData = [];

        let totalBaseAmount = 0;
        let totalTicketsQuantity = 0;

        for (const item of itemsToProcess) {
            totalBaseAmount += item.unitPrice * item.quantity;
            totalTicketsQuantity += item.quantity;
            orderItemsData.push({
                ticketTypeId: item.ticketTypeId,
                quantity: item.quantity,
                unitPrice: item.unitPrice
            });
        }

        const platformFee = Math.round(totalBaseAmount * 0.10);
        let discountAmount = 0;

        if (validCoupon && platformFee > 0) {
            if (validCoupon.discountType === 'PERCENTAGE' || validCoupon.discountType === 'PERCENTAGE_FEE') {
                discountAmount = Math.round(platformFee * (validCoupon.discountValue / 10000));
            } else if (validCoupon.discountType === 'FIXED') {
                discountAmount = validCoupon.discountValue;
            }
            if (discountAmount >= platformFee) discountAmount = platformFee - 1;
        }

        const totalPaid = totalBaseAmount + platformFee - discountAmount;
        const clientUrl = getSafeOrigin(req);

        // --- INGRESSOS 100% GRATUITOS ---
        if (totalPaid === 0) {
            const newOrder = await prisma.$transaction(async (tx) => {
                const order = await tx.order.create({
                    data: {
                        userId,
                        eventId,
                        couponId: validCoupon ? validCoupon.id : null,
                        subtotal: 0,
                        discountAmount: 0,
                        platformFee: 0,
                        totalAmount: 0,
                        status: 'paid',
                        paymentIntentId: `free_${crypto.randomUUID()}`
                    }
                });

                for (const item of itemsToProcess) {
                    await tx.ticketType.update({
                        where: { id: item.ticketTypeId },
                        data: { sold: { increment: item.quantity } }
                    });

                    for (let i = 0; i < item.quantity; i++) {
                        const pData = Array.isArray(participantData)
                            ? participantData.find((p) => p.ticketTypeId === item.ticketTypeId)
                            : null;
                        await tx.ticket.create({
                            data: {
                                ticketTypeId: item.ticketTypeId,
                                eventId,
                                userId,
                                orderId: order.id,
                                qrCodeData: crypto.randomUUID(),
                                status: 'VALID',
                                price: 0,
                                participantData: pData ? pData.data : {}
                            }
                        });
                    }
                }

                if (validCoupon) {
                    await tx.couponUsage.create({ data: { userId, couponId: validCoupon.id, orderId: order.id } });
                    await tx.coupon.update({ where: { id: validCoupon.id }, data: { usedCount: { increment: 1 } } });
                }

                await tx.ticketReservation.deleteMany({
                    where: { id: { in: reservationResult.reservations.map((r) => r.id) } }
                });

                return order;
            });

            generateAndSendTickets(newOrder, user.email, user.name).catch(() => {});
            if (event.organizer?.email) {
                sendNewSaleEmail(event.organizer.email, event.organizer.name, event.title, totalTicketsQuantity, 0).catch(() => {});
            }

            return res.json({ url: `${clientUrl}/sucesso?session_id=${newOrder.paymentIntentId}&is_free=true` });
        }

        // --- INGRESSOS PAGOS (STRIPE) ---
        const order = await prisma.order.create({
            data: {
                userId,
                eventId,
                couponId: validCoupon ? validCoupon.id : null,
                subtotal: totalBaseAmount,
                discountAmount,
                platformFee,
                totalAmount: totalPaid,
                status: 'pending',
                items: { create: orderItemsData }
            }
        });

        const line_items = [];

        for (const item of itemsToProcess) {
            if (item.unitPrice > 0) {
                line_items.push({
                    price_data: {
                        currency: 'brl',
                        product_data: { name: `${item.name} - ${item.batchName || 'Lote Único'}` },
                        unit_amount: item.unitPrice,
                    },
                    quantity: item.quantity,
                });
            }
        }

        const taxaLiquida = platformFee - discountAmount;
        if (taxaLiquida > 0) {
            const feeName = discountAmount > 0
                ? `Taxa de Conveniência (Cupom aplicado: -${(discountAmount / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})`
                : 'Taxa de Conveniência (10%)';

            line_items.push({
                price_data: {
                    currency: 'brl',
                    product_data: { name: feeName },
                    unit_amount: taxaLiquida,
                },
                quantity: 1,
            });
        }

        const participantsJSON = JSON.stringify(participantData || []).substring(0, 499);
        const reservationIds = reservationResult.reservations.map((r) => r.id);
        const eventSlug = event.slug || createEventSlug(event.title) || eventId;

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card', 'pix'],
            mode: 'payment',
            line_items,
            payment_intent_data: { transfer_group: order.id },
            success_url: `${clientUrl}/sucesso?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${clientUrl}/evento/${eventSlug}`,
            metadata: {
                type: 'TICKET_SALE',
                orderId: order.id,
                eventId,
                participantsPreview: participantsJSON,
                reservationIds: JSON.stringify(reservationIds)
            }
        });

        return res.json({ url: session.url });
    } catch (error) {
        console.error('Erro checkout:', error);
        return res.status(400).json({ message: error.message || 'Erro ao processar pedido.' });
    }
};

const createHighlightCheckoutSession = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) return res.status(401).json({ message: 'Não autorizado.' });

        const { eventId, highlightType } = req.body;
        if (!eventId || !['premium', 'standard'].includes(highlightType)) {
            return res.status(400).json({ message: 'Dados de destaque inválidos.' });
        }

        const event = await prisma.event.findUnique({ where: { id: eventId } });
        if (!event) return res.status(404).json({ message: 'Evento não encontrado.' });

        // 🛡️ Só o organizador do evento ou admin pode pagar destaque desse evento
        if (event.organizerId !== userId && !req.user.isAdmin) {
            return res.status(403).json({ message: 'Acesso negado.' });
        }

        const price = highlightType === 'premium' ? 10000 : 5000;
        const clientUrl = getSafeOrigin(req);

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card', 'pix'],
            mode: 'payment',
            line_items: [{
                price_data: {
                    currency: 'brl',
                    product_data: { name: `Destaque: ${event.title}` },
                    unit_amount: price,
                },
                quantity: 1,
            }],
            success_url: `${clientUrl}/dashboard`,
            cancel_url: `${clientUrl}/dashboard`,
            metadata: {
                type: 'EVENT_HIGHLIGHT',
                eventId,
                highlightType
            }
        });

        return res.json({ url: session.url });
    } catch (error) {
        console.error('Erro destaque:', error);
        return res.status(500).json({ message: 'Erro ao criar sessão de destaque.' });
    }
};

module.exports = {
    createCheckoutSession,
    createHighlightCheckoutSession,
    validateCoupon,
    connectStripeAccount
};
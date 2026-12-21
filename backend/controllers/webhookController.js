const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const crypto = require('crypto');
const { generateAndSendTickets } = require('./ticketController');
const { sendNewSaleEmail } = require('../services/emailService');
const { createNotification } = require('../utils/notify');

const processEventHighlight = async (session) => {
    const metadata = session.metadata;
    if (!metadata?.eventId) return;

    const highlightedEvent = await prisma.event.update({
        where: { id: metadata.eventId },
        data: {
            highlightStatus: 'paid',
            isFeaturedRequested: false,
            isFeatured: true,
            highlightPaymentLink: null
        }
    });

    await createNotification({
        userId: highlightedEvent.organizerId,
        title: 'Destaque ativado! 🚀',
        message: `"${highlightedEvent.title}" já está em exibição na vitrine patrocinada da Vibz.`,
        type: 'highlight',
        link: `/evento/${highlightedEvent.id}`
    }).catch(() => {});

    console.log('✅ Evento destacado com sucesso!');
};

const processTicketSale = async (session) => {
    const metadata = session.metadata;
    if (!metadata?.orderId) return { status: 400, body: { error: 'orderId ausente no metadata.' } };

    const stripeEmail = session.customer_details?.email;
    const stripeName = session.customer_details?.name;

    const existingOrder = await prisma.order.findUnique({
        where: { id: metadata.orderId },
        include: { items: true }
    });

    if (!existingOrder) {
        return { status: 404, body: { error: 'Pedido não encontrado' } };
    }

    if (existingOrder.status === 'paid' || existingOrder.status === 'refunded') {
        console.log('⚠️ Pedido já processado anteriormente. Ignorando duplicata.');
        return { status: 200, body: { received: true } };
    }

    // Validação de integridade do valor cobrado
    if (typeof session.amount_total === 'number' && session.amount_total !== existingOrder.totalAmount) {
        console.error(
            `❌ Divergência de valor no pedido ${existingOrder.id}: Stripe=${session.amount_total}, DB=${existingOrder.totalAmount}`
        );
        return { status: 400, body: { error: 'Divergência de valor no pedido.' } };
    }

    // Order não tem relação 'event' no schema.prisma -> buscar separadamente
    const eventData = await prisma.event.findUnique({
        where: { id: existingOrder.eventId },
        include: { organizer: { select: { id: true, name: true, email: true } } }
    });

    const paymentIntentId = typeof session.payment_intent === 'string'
        ? session.payment_intent
        : existingOrder.paymentIntentId;

    const processed = await prisma.$transaction(async (tx) => {
        // Claim atômico: impede duas entregas simultâneas do webhook gerarem ingressos duplicados
        const claimed = await tx.order.updateMany({
            where: {
                id: existingOrder.id,
                status: { in: ['pending', 'processing'] }
            },
            data: {
                status: 'paid',
                paymentIntentId
            }
        });

        if (claimed.count === 0) return false;

        let reservationIds = [];
        try { reservationIds = JSON.parse(metadata.reservationIds || '[]'); } catch {}
        if (Array.isArray(reservationIds) && reservationIds.length > 0) {
            await tx.ticketReservation.deleteMany({
                where: { id: { in: reservationIds } }
            });
        }

        let participantsData = [];
        try { participantsData = JSON.parse(metadata.participantsPreview || '[]'); } catch {}

        for (const item of existingOrder.items) {
            await tx.ticketType.update({
                where: { id: item.ticketTypeId },
                data: { sold: { increment: item.quantity } }
            });

            for (let i = 0; i < item.quantity; i++) {
                const pData = Array.isArray(participantsData)
                    ? participantsData.find((p) => p.ticketTypeId === item.ticketTypeId)
                    : null;

                await tx.ticket.create({
                    data: {
                        status: 'VALID',
                        qrCodeData: crypto.randomUUID(),
                        price: item.unitPrice,
                        userId: existingOrder.userId,
                        eventId: existingOrder.eventId,
                        ticketTypeId: item.ticketTypeId,
                        orderId: existingOrder.id,
                        participantData: pData ? pData.data : {}
                    }
                });
            }
        }

        if (eventData) {
            await tx.financialLedger.create({
                data: {
                    organizerId: eventData.organizerId,
                    eventId: existingOrder.eventId,
                    orderId: existingOrder.id,
                    type: 'SALE',
                    amount: existingOrder.subtotal,
                    description: `Venda (Pedido: ${existingOrder.id})`
                }
            });
        }

        if (existingOrder.couponId) {
            const usageExists = await tx.couponUsage.findFirst({
                where: { userId: existingOrder.userId, couponId: existingOrder.couponId }
            });

            if (!usageExists) {
                await tx.couponUsage.create({
                    data: {
                        userId: existingOrder.userId,
                        couponId: existingOrder.couponId,
                        orderId: existingOrder.id
                    }
                });
                await tx.coupon.update({
                    where: { id: existingOrder.couponId },
                    data: { usedCount: { increment: 1 } }
                });
            }
        }

        return true;
    });

    if (!processed) {
        return { status: 200, body: { received: true } };
    }

    console.log('🎟️ Ingressos gerados, estoque consolidado e Livro-Razão atualizado.');

    const totalTickets = existingOrder.items.reduce((acc, item) => acc + item.quantity, 0);

    const user = await prisma.user.findUnique({
        where: { id: existingOrder.userId },
        select: { name: true, email: true }
    });

    if (user) {
        await generateAndSendTickets(
            existingOrder,
            stripeEmail || user.email,
            stripeName || user.name
        ).catch(console.error);
    }

    await createNotification({
        userId: existingOrder.userId,
        title: 'Ingresso(s) confirmado(s)! 🎟️',
        message: `Sua compra de ${totalTickets} ingresso(s) para "${eventData?.title || 'o evento'}" foi aprovada.`,
        type: 'ticket',
        link: '/meus-ingressos'
    }).catch(() => {});

    if (eventData?.organizerId) {
        await createNotification({
            userId: eventData.organizerId,
            title: 'Nova venda realizada! 💰',
            message: `${totalTickets} ingresso(s) vendido(s) para "${eventData.title}".`,
            type: 'ticket',
            link: '/dashboard/meus-eventos'
        }).catch(() => {});
    }

    if (eventData?.organizer?.email) {
        const organizadorGanhoReal = existingOrder.subtotal / 100;
        await sendNewSaleEmail(
            eventData.organizer.email,
            eventData.organizer.name,
            eventData.title,
            totalTickets,
            organizadorGanhoReal
        ).catch(() => {});
    }

    return { status: 200, body: { received: true } };
};

const handleStripeWebhook = async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
        console.error('FATAL ERROR: STRIPE_WEBHOOK_SECRET não definido.');
        return res.status(500).send('Webhook não configurado.');
    }

    if (!sig) {
        return res.status(400).send('Assinatura Stripe ausente.');
    }

    let event;
    try {
        const payload = req.rawBody || req.body;
        event = stripe.webhooks.constructEvent(payload, sig, webhookSecret);
    } catch (err) {
        console.error(`❌ Webhook Error: ${err.message}`);
        return res.status(400).send('Webhook signature verification failed.');
    }

    try {
        if (
            event.type === 'checkout.session.completed' ||
            event.type === 'checkout.session.async_payment_succeeded'
        ) {
            const session = event.data.object;

            // Para Pix / métodos assíncronos, só libera após payment_status === 'paid'
            if (session.payment_status !== 'paid') {
                return res.status(200).json({ received: true, pendingPayment: true });
            }

            const metadata = session.metadata;
            console.log(`🔔 Webhook recebido (${event.type}). Tipo: ${metadata?.type}`);

            if (metadata?.type === 'EVENT_HIGHLIGHT') {
                await processEventHighlight(session);
            } else if (metadata?.type === 'TICKET_SALE') {
                const result = await processTicketSale(session);
                return res.status(result.status).json(result.body);
            }
        }

        if (event.type === 'checkout.session.async_payment_failed') {
            const session = event.data.object;
            const metadata = session.metadata;
            if (metadata?.type === 'TICKET_SALE' && metadata?.orderId) {
                await prisma.order.updateMany({
                    where: { id: metadata.orderId, status: { in: ['pending', 'processing'] } },
                    data: { status: 'failed' }
                });

                let reservationIds = [];
                try { reservationIds = JSON.parse(metadata.reservationIds || '[]'); } catch {}
                if (Array.isArray(reservationIds) && reservationIds.length > 0) {
                    await prisma.ticketReservation.deleteMany({
                        where: { id: { in: reservationIds } }
                    });
                }
            }
        }

        if (event.type === 'account.updated') {
            const account = event.data.object;
            await prisma.user.updateMany({
                where: { stripeAccountId: account.id },
                data: { stripeOnboardingComplete: Boolean(account.charges_enabled) }
            });
        }

        return res.status(200).json({ received: true });
    } catch (err) {
        console.error('❌ Erro crítico webhook:', err);
        return res.status(500).json({ error: 'Erro interno ao processar webhook.' });
    }
};

module.exports = { handleStripeWebhook };
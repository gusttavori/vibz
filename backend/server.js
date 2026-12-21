require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { handleStripeWebhook } = require('./controllers/webhookController');

// --- Importação das Rotas ---
const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const userRoutes = require('./routes/userRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const configRoutes = require('./routes/configRoutes');
const financeRoutes = require('./routes/financeRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

// --- Importação das Rotas do MVP (Música ao Vivo e Feeds) ---
const artistRoutes = require('./routes/artistRoutes');
const placeRoutes = require('./routes/placeRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const venueRoutes = require('./routes/venueRoutes');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

// 1. Cabeçalhos de segurança (Helmet)
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// 2. Webhook do Stripe (ANTES do express.json)
app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json' }),
    handleStripeWebhook
);

// 3. CORS separado por ambiente
const allowedOrigins = isProduction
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

app.use(cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true
}));

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 4. Rate limits
const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    message: { message: 'Muitas requisições recebidas deste IP. Por favor, aguarde alguns minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { msg: 'Muitas tentativas detectadas. Por segurança, aguarde 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === 'GET' && req.originalUrl.includes('/auth/me')
});

const registerAndOtpLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hora
    max: 8,
    message: { msg: 'Muitas solicitações deste IP. Aguarde antes de tentar novamente.' },
    standardHeaders: true,
    legacyHeaders: false,
});

app.use('/api/', generalLimiter);
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { dotfiles: 'ignore' }));

// Limites mais rígidos para barrar spam de cadastro e enumeração de códigos
app.use('/api/auth/register', registerAndOtpLimiter);
app.use('/api/auth/resend-verification', registerAndOtpLimiter);
app.use('/api/auth/forgot-password', registerAndOtpLimiter);
app.use('/api/auth', authLimiter, authRoutes);

app.use('/api/events', eventRoutes);
app.use('/api/users', userRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/config', configRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/notifications', notificationRoutes);

app.use('/api/artists', artistRoutes);
app.use('/api/places', placeRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/venues', venueRoutes);

app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'OK' });
});

app.get('/', (req, res) => {
    res.send('API Vibz Online');
});

app.use((req, res) => {
    res.status(404).json({ message: 'Rota não encontrada.' });
});

// 5. Handler global de erro (evita vazar stack trace ou mensagens internas em produção)
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'JSON inválido na requisição.' });
    }
    console.error('Erro não tratado:', err);
    return res.status(err.status || 500).json({
        message: isProduction ? 'Erro interno do servidor.' : (err.message || 'Erro interno do servidor.')
    });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando na porta ${PORT}`);
});
const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const protect = require('../middleware/authMiddleware');

const {
    registerUser,
    verifyEmail,
    resendVerificationCode,
    loginUser,
    googleLogin,
    forgotPassword,
    resetPassword,
    validateResetCode,
    getMe,
    logoutUser
} = require('../controllers/authController');

const authAttemptLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: { msg: 'Muitas tentativas de login. Aguarde 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});

const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { msg: 'Muitas tentativas de cadastro. Aguarde 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});

const otpVerifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: { msg: 'Muitas tentativas de verificação de código. Aguarde 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});

const otpEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { msg: 'Muitos envios de e-mail em pouco tempo. Aguarde 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});

router.post('/register', registerLimiter, registerUser);
router.post('/verify-email', otpVerifyLimiter, verifyEmail);
router.post('/resend-verification', otpEmailLimiter, resendVerificationCode);
router.post('/login', authAttemptLimiter, loginUser);
router.post('/google-login', authAttemptLimiter, googleLogin);
router.post('/logout', logoutUser);
router.post('/forgot-password', otpEmailLimiter, forgotPassword);
router.post('/validate-code', otpVerifyLimiter, validateResetCode);
router.post('/reset-password', otpVerifyLimiter, resetPassword);
router.get('/me', protect, getMe);

module.exports = router;
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const {
    getMyTickets,
    validateTicket,
    downloadTicketPDF,
    listLastTickets,
    exportEventTicketsExcel,
    cancelTicket
} = require('../controllers/ticketController');

router.get('/my-tickets', authMiddleware, getMyTickets);
router.get('/:ticketId/download', authMiddleware, downloadTicketPDF);
router.post('/validate', authMiddleware, validateTicket);
router.post('/:ticketId/cancel', authMiddleware, cancelTicket);
router.get('/:eventId/export-excel', authMiddleware, exportEventTicketsExcel);
router.get('/debug/last', authMiddleware, adminMiddleware, listLastTickets);

module.exports = router;
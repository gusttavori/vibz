const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/scheduleController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

// Leitura pública
router.get('/', scheduleController.getAllSchedules);

// Escrita protegida (somente admin)
router.post('/', authMiddleware, adminMiddleware, scheduleController.createSchedule);
router.put('/:id', authMiddleware, adminMiddleware, scheduleController.updateSchedule);
router.delete('/:id', authMiddleware, adminMiddleware, scheduleController.deleteSchedule);

module.exports = router;
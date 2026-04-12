'use strict';

const router = require('express').Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

router.post('/login',  authController.login);
router.post('/logout', authController.logout);
router.get('/me',      authenticate, authController.me);

module.exports = router;

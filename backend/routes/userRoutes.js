'use strict';

const router = require('express').Router();
const userController = require('../controllers/userController');
const { authenticate, requireAdmin } = require('../middleware/auth');

router.use(authenticate, requireAdmin);

router.get('/',       userController.list);
router.post('/',      userController.create);
router.patch('/:id',  userController.update);
router.delete('/:id', userController.remove);

module.exports = router;

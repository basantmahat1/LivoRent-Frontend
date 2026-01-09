const express = require('express');
const router = express.Router();
const ownerVerificationController = require('../controllers/ownerVerificationController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const upload = require('../middleware/uploadMiddleware');

// Phone OTP Routes
router.post(
  '/request-phone-otp',
  authMiddleware,
  ownerVerificationController.requestPhoneOTP
);

router.post(
  '/verify-phone-otp',
  authMiddleware,
  ownerVerificationController.verifyPhoneOTP
);

// Email OTP for Owner Form
router.post(
  '/request-email-otp',
  authMiddleware,
  ownerVerificationController.requestEmailOTP
);

router.post(
  '/verify-email-otp',
  authMiddleware,
  ownerVerificationController.verifyEmailOTP
);

// User routes - submit and check verification
router.post(
  '/verify',
  authMiddleware,
  // TODO: Temporarily commented out role check for testing — uncomment later
  // roleMiddleware('tenant', 'owner'),
  upload.fields([
    { name: 'profile_photo', maxCount: 1 },
    { name: 'national_id_photo', maxCount: 1 },
    { name: 'national_id_back_photo', maxCount: 1 }
  ]),
  ownerVerificationController.submitVerification
);

router.get(
  '/verification-status',
  authMiddleware,
  ownerVerificationController.getVerificationStatus
);

// Admin routes (Note: these will be at /owner/admin/... as defined in server.js app.use('/api/owner'))
router.get(
  '/admin/pending',
  authMiddleware,
  roleMiddleware('admin'),
  ownerVerificationController.getPendingVerifications
);

router.patch(
  '/admin/approve/:verificationId',
  authMiddleware,
  roleMiddleware('admin'),
  ownerVerificationController.approveVerification
);

router.patch(
  '/admin/reject/:verificationId',
  authMiddleware,
  roleMiddleware('admin'),
  ownerVerificationController.rejectVerification
);

module.exports = router;

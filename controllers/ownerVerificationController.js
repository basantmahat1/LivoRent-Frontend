const OwnerVerification = require('../models/ownerVerificationModel');
const cloudinaryService = require('../services/cloudnaryService');
const transporter = require('../config/mailer');
const notificationEmailTemplate = require('../templates/notificationEmailTamplete');
const otpService = require('../services/otpService');
const db = require('../config/db');

// Request Email OTP (for owner form)
exports.requestEmailOTP = async (req, res) => {
  try {
    const userId = req.user.id;
    const { email } = req.body;

    if (!email) return res.status(400).json({ message: 'Email आवश्यक छ' });

    const result = await otpService.requestEmailOTP(userId, email);
    // For dev, otpService may include `otp` in result — return it to the client for testing
    res.json(result);
  } catch (error) {
    console.error('Request email OTP error:', error);
    res.status(500).json({ message: 'OTP पठाउन सकिएन' });
  }
};

// Verify Email OTP
exports.verifyEmailOTP = async (req, res) => {
  try {
    const userId = req.user.id;
    const { email, otp } = req.body;

    const result = await otpService.verifyEmailOTP(userId, email, otp);
    if (!result.valid) return res.status(400).json({ message: result.message });

    // Mark email verified
    await db.query('UPDATE owner_account_settings SET email_verified = TRUE WHERE user_id = ?', [userId]);

    res.json({ success: true, message: 'Email OTP सफलतापूर्वक प्रमाणित भयो' });
  } catch (error) {
    console.error('Verify email OTP error:', error);
    res.status(500).json({ message: 'OTP प्रमाणीकरण विफल' });
  }
};

// 1. Request Phone OTP
exports.requestPhoneOTP = async (req, res) => {
  try {
    const userId = req.user.id;
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ message: 'फोन नम्बर आवश्यक छ' });
    }

    const result = await otpService.requestOTP(userId, phone);
    res.json(result);
  } catch (error) {
    console.error('OTP request error:', error);
    res.status(500).json({ message: 'OTP पठाउन सकिएन' });
  }
};

// 2. Verify Phone OTP
exports.verifyPhoneOTP = async (req, res) => {
  try {
    const userId = req.user.id;
    const { phone, otp } = req.body;

    const result = await otpService.verifyOTP(userId, phone, otp);
    
    if (!result.valid) {
      return res.status(400).json({ message: result.message });
    }

    // Mark phone as verified
    await db.query(
      'UPDATE owner_account_settings SET phone_verified = TRUE WHERE user_id = ?',
      [userId]
    );

    res.json({ 
      success: true, 
      message: 'फोन नम्बर सफलतापूर्वक प्रमाणित भयो' 
    });
  } catch (error) {
    res.status(500).json({ message: 'OTP प्रमाणीकरण विफल' });
  }
};

// 3. Submit owner verification (with OTP verification first)
exports.submitVerification = async (req, res) => {
  try {
    const userId = req.user.id;
    const { mobile, national_id_type, national_id_number } = req.body;
    const files = req.files || {};

    // Validate inputs
    if (!mobile || !national_id_type || !national_id_number) {
      return res.status(400).json({ message: 'आवश्यक क्षेत्र अनुपस्थित छ' });
    }

    if (!files.profile_photo || !files.national_id_photo || !files.national_id_back_photo) {
      return res.status(400).json({ message: 'सबै फोटो आवश्यक छ' });
    }

    // TODO: Phone verification check disabled for development
    // Uncomment below to require phone OTP verification before form submission
    // const [phoneVerified] = await db.query(
    //   'SELECT phone_verified FROM owner_account_settings WHERE user_id = ?',
    //   [userId]
    // );
    // if (!phoneVerified || phoneVerified.length === 0 || !phoneVerified[0].phone_verified) {
    //   return res.status(400).json({ message: 'कृपया पहिले फोन नम्बर प्रमाणित गर्नुहोस्' });
    // }

    // Check if already submitted
    const existing = await OwnerVerification.findByUserId(userId);
    if (existing && existing.verification_status !== 'rejected') {
      return res.status(400).json({ message: 'तपाइंले पहिले नै प्रमाणीकरण अनुरोध सबमिट गरिसकेको हुनुहुन्छ' });
    }

    // Upload photos to Cloudinary
    const profilePhotoUrl = (await cloudinaryService.uploadImage(files.profile_photo[0].path, 'owner-verification')).secure_url;
    const idPhotoUrl = (await cloudinaryService.uploadImage(files.national_id_photo[0].path, 'owner-verification')).secure_url;
    const idBackPhotoUrl = (await cloudinaryService.uploadImage(files.national_id_back_photo[0].path, 'owner-verification')).secure_url;

    // Create verification request
    const verificationId = await OwnerVerification.create({
      user_id: userId,
      mobile,
      national_id_type,
      national_id_number,
      profile_photo: profilePhotoUrl,
      national_id_photo: idPhotoUrl,
      national_id_back_photo: idBackPhotoUrl
    });

    // Send confirmation email
    const emailContent = notificationEmailTemplate(
      'मालिक प्रमाणीकरण सबमिट गरिएको',
      `तपाइंको मालिक प्रमाणीकरण सफलतापूर्वक सबमिट गरिएको छ। हामी आपनो कागजातहरु समीक्षा गरी २४ घण्टामा तपाइंसँग सम्पर्क गर्नेछौं।`,
      req.user.name
    );

    await transporter.sendMail({
      from: process.env.BREVO_SMTP_USER,
      to: req.user.email,
      subject: 'मालिक प्रमाणीकरण सबमिट गरिएको',
      html: emailContent
    });

    res.status(201).json({
      success: true,
      message: 'प्रमाणीकरण सफलतापूर्वक सबमिट गरिएको',
      verificationId
    });
  } catch (error) {
    console.error('Verification submission error:', error);
    res.status(500).json({ message: error.message || 'प्रमाणीकरण सबमिशन विफल' });
  }
};

// Get verification status (Daraz-like account status)
exports.getVerificationStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    console.log('[getVerificationStatus] Fetching for user:', userId);
    
    const verification = await OwnerVerification.findByUserId(userId);
    console.log('[getVerificationStatus] Verification data:', verification);

    // Get account settings
    const [accountSettings] = await db.query(
      'SELECT * FROM owner_account_settings WHERE user_id = ?',
      [userId]
    );

    // If no verification found, return a default response instead of 404
    if (!verification) {
      console.log('[getVerificationStatus] No verification found for user:', userId);
      return res.json({
        success: true,
        verification: null,
        message: 'No verification record found. Please start the verification process.'
      });
    }

    const responseData = {
      success: true,
      verification: {
        ...verification,
        accountStatus: accountSettings[0] || null,
        statusLabel: {
          pending: 'प्रलम्बित',
          approved: 'अनुमोदित',
          rejected: 'अस्वीकृत'
        }[verification.verification_status]
      }
    };
    
    console.log('[getVerificationStatus] Response:', responseData);
    res.json(responseData);
  } catch (error) {
    console.error('[getVerificationStatus] Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// Admin: Get pending verifications
exports.getPendingVerifications = async (req, res) => {
  try {
    const { limit = 50, offset = 0 } = req.query;
    const result = await OwnerVerification.findPending(parseInt(limit), parseInt(offset));

    res.json({
      success: true,
      verifications: result.verifications,
      total: result.total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Approve verification
exports.approveVerification = async (req, res) => {
  try {
    const { verificationId } = req.params;
    const adminId = req.user.id;

    // const verification = await OwnerVerification.findById(verificationId);
    // if (!verification) {
    //   return res.status(404).json({ message: 'प्रमाणीकरण फेला पडेन' });
    // }

    // await OwnerVerification.approve(verificationId, adminId);

    // Approve verification and update user flags
    const verification = await OwnerVerification.findById(verificationId);
    if (!verification) {
      return res.status(404).json({ message: 'Verification not found' });
    }

    const approved = await OwnerVerification.approve(verificationId, adminId);
    if (!approved) {
      return res.status(500).json({ message: 'Failed to approve verification' });
    }

    // Send approval email to user
    const [users] = await db.query('SELECT * FROM users WHERE id = ?', [verification.user_id]);

    if (!users || users.length === 0) {
      console.warn(`User not found for verification ID: ${verificationId}`);
      return res.json({
        success: true,
        message: 'प्रमाणीकरण अनुमोदित गरिएको'
      });
    }
    const user = users[0];

    const emailContent = notificationEmailTemplate(
      'मालिक प्रमाणीकरण अनुमोदित ✅',
      `बधाई छ! तपाइंको मालिक प्रमाणीकरण अनुमोदित भएको छ। तपाइं अब LivoRent मा गुण सूचीबद्ध गर्न सक्नुहुन्छ।`,
      user.name
    );

    await transporter.sendMail({
      from: process.env.BREVO_SMTP_USER,
      to: user.email,
      subject: 'मालिक प्रमाणीकरण अनुमोदित',
      html: emailContent
    });

    res.json({
      success: true,
      message: 'प्रमाणीकरण सफलतापूर्वक अनुमोदित गरिएको'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Reject verification
exports.rejectVerification = async (req, res) => {
  try {
    const { verificationId } = req.params;
    // Accept both 'reason' and 'rejectionReason' for flexibility
    const rejectionReason = req.body.reason || req.body.rejectionReason;
    const adminId = req.user.id;

    if (!rejectionReason) {
      return res.status(400).json({ message: 'अस्वीकारको कारण आवश्यक छ' });
    }

    const verification = await OwnerVerification.findById(verificationId);
    if (!verification) {
      return res.status(404).json({ message: 'प्रमाणीकरण फेला पडेन' });
    }

    await OwnerVerification.reject(verificationId, adminId, rejectionReason);

    // Send rejection email to user
    const [users] = await db.query('SELECT * FROM users WHERE id = ?', [verification.user_id]);
    
    if (!users || users.length === 0) {
      console.warn(`User not found for verification ID: ${verificationId}`);
      return res.json({
        success: true,
        message: 'Verification rejected, but failed to send notification email: User not found.'
      });
    }
    const user = users[0];

    const emailContent = notificationEmailTemplate(
      'Owner Verification - Action Required',
      `Your owner verification has been rejected for the following reason:<br/><br/><strong>${rejectionReason}</strong><br/><br/>Please submit again with corrected documents.`,
      user.name
    );

    await transporter.sendMail({
      from: process.env.BREVO_SMTP_USER,
      to: user.email,
      subject: 'Owner Verification - Action Required',
      html: emailContent
    });

    res.json({
      success: true,
      message: 'Verification rejected successfully'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

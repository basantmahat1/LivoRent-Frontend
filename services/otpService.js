// ========================================
// services/otpService.js (NEW)
// Phone OTP Generation & Verification
// ========================================
const db = require('../config/db');

const otpService = {
  // Generate OTP
  generateOTP: () => {
    return Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
  },

  // Send OTP (Simulated - uses console for dev)
  sendOTP: async (phone, otp) => {
    try {
      // In production, integrate with SMS provider (Twilio, Nexmo, etc)
      console.log(`\n📱 OTP for ${phone}: ${otp}\n`);
      
      // For development, log to file
      const fs = require('fs');
      fs.appendFileSync('otp-log.txt', `\n${new Date().toISOString()} | Phone: ${phone} | OTP: ${otp}`);
      
      return true;
    } catch (error) {
      console.error('OTP send error:', error);
      throw error;
    }
  },

  // Store OTP in database
  storeOTP: async (userId, phone, otp) => {
    const expiryTime = new Date(Date.now() + 10 * 60 * 1000); // 10 mins
    
    await db.query(
      `INSERT INTO phone_otp (user_id, phone, otp, expires_at) 
       VALUES (?, ?, ?, ?) 
       ON DUPLICATE KEY UPDATE otp = ?, expires_at = ?, created_at = NOW()`,
      [userId, phone, otp, expiryTime, otp, expiryTime]
    );
  },

  // Verify OTP
  verifyOTP: async (userId, phone, otp) => {
    const [rows] = await db.query(
      `SELECT * FROM phone_otp 
       WHERE user_id = ? AND phone = ? AND otp = ? AND expires_at > NOW()`,
      [userId, phone, otp]
    );

    if (rows.length === 0) {
      return { valid: false, message: 'Invalid or expired OTP' };
    }

    // Delete used OTP
    await db.query('DELETE FROM phone_otp WHERE user_id = ?', [userId]);

    return { valid: true, message: 'OTP verified successfully' };
  },

  // Request OTP (full flow)
  requestOTP: async (userId, phone) => {
    const otp = otpService.generateOTP();
    await otpService.storeOTP(userId, phone, otp);
    await otpService.sendOTP(phone, otp);
    
    return {
      success: true,
      message: 'OTP sent to your phone',
      phone: phone.slice(-4) // Show last 4 digits
    };
  }
,

  // ===== Email OTP support (Owner form OTP via email) =====
  sendEmailOTP: async (email, otp) => {
    try {
      // Use existing transporter for email (Brevo etc)
      const transporter = require('../config/mailer');
      const otpEmailTemplate = require('../templates/otpEmailTemplate');

      const mailOptions = {
        from: process.env.BREVO_SMTP_USER,
        to: email,
        subject: 'Your verification OTP',
        html: otpEmailTemplate(otp, 'User')
      };

      // Log mailOptions in dev to help debug OTP delivery
      console.log('Sending OTP email to:', email);
      console.log('Mail options preview:', { to: mailOptions.to, subject: mailOptions.subject });
      // In production this will actually send. In dev, our transporter logs.
      await transporter.sendMail(mailOptions);

      return true;
    } catch (error) {
      console.error('Email OTP send error:', error);
      throw error;
    }
  },

  storeEmailOTP: async (userId, email, otp) => {
    const expiryTime = new Date(Date.now() + 10 * 60 * 1000); // 10 mins
    await db.query(
      `INSERT INTO email_otp (user_id, email, otp, expires_at) VALUES (?, ?, ?, ?) 
       ON DUPLICATE KEY UPDATE otp = ?, expires_at = ?, created_at = NOW()`,
      [userId, email, otp, expiryTime, otp, expiryTime]
    );
  },

  verifyEmailOTP: async (userId, email, otp) => {
    const [rows] = await db.query(
      `SELECT * FROM email_otp WHERE user_id = ? AND email = ? AND otp = ? AND expires_at > NOW()`,
      [userId, email, otp]
    );

    if (rows.length === 0) {
      return { valid: false, message: 'Invalid or expired OTP' };
    }

    // Delete used OTP
    await db.query('DELETE FROM email_otp WHERE user_id = ?', [userId]);

    return { valid: true, message: 'OTP verified successfully' };
  },

  requestEmailOTP: async (userId, email) => {
    const otp = otpService.generateOTP();
    await otpService.storeEmailOTP(userId, email, otp);
    await otpService.sendEmailOTP(email, otp);

    const resp = {
      success: true,
      message: 'OTP sent to your email',
      email: email.replace(/(.+)@(.+)/, '****@$2')
    };

    // Include OTP in response for local development to aid testing (do not enable in production)
    if (process.env.NODE_ENV !== 'production') {
      resp.otp = otp;
    }

    return resp;
  }
};

module.exports = otpService;

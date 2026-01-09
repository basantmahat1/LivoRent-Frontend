const db = require('../config/db');

const OwnerVerification = {
  // Create verification request
  create: async (verificationData) => {
    try {
      const [result] = await db.query(
        `INSERT INTO owner_verifications (
          user_id, mobile, national_id_type, national_id_number, 
          profile_photo, national_id_photo, national_id_back_photo
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          verificationData.user_id,
          verificationData.mobile,
          verificationData.national_id_type,
          verificationData.national_id_number,
          verificationData.profile_photo,
          verificationData.national_id_photo,
          verificationData.national_id_back_photo
        ]
      );

      return result.insertId;
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new Error('You have already submitted a verification request');
      }
      throw error;
    }
  },

  // Get verification by user ID
  findByUserId: async (userId) => {
    const [rows] = await db.query(
      'SELECT * FROM owner_verifications WHERE user_id = ?',
      [userId]
    );
    console.log('[OwnerVerification.findByUserId] Query result for user', userId, ':', rows[0]);
    return rows[0];
  },

  // Get all pending verifications (for admin)
  findPending: async (limit = 50, offset = 0) => {
    const [rows] = await db.query(
      `SELECT ov.*, u.name as user_name, u.email as user_email
       FROM owner_verifications ov
       JOIN users u ON ov.user_id = u.id
       WHERE ov.verification_status = 'pending'
       ORDER BY ov.created_at ASC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [countResult] = await db.query(
      'SELECT COUNT(*) as total FROM owner_verifications WHERE verification_status = "pending"'
    );

    return { verifications: rows, total: countResult[0].total };
  },

  // Approve verification
  approve: async (verificationId, adminId) => {
    const [result] = await db.query(
      `UPDATE owner_verifications 
       SET verification_status = 'approved', verified_by = ?, verified_at = NOW()
       WHERE id = ?`,
      [adminId, verificationId]
    );

    if (result.affectedRows > 0) {
      // Get the user_id from this verification
      const verification = await OwnerVerification.findById(verificationId);
      
      // Update user's is_owner flag and owner_status (do not change permanent role here)
      await db.query(
        'UPDATE users SET is_owner = TRUE, owner_status = ? WHERE id = ?',
        ['approved', verification.user_id]
      );
    }

    return result.affectedRows > 0;
  },

  // Reject verification
  reject: async (verificationId, adminId, rejectionReason) => {
    const [result] = await db.query(
      `UPDATE owner_verifications 
       SET verification_status = 'rejected', verified_by = ?, verified_at = NOW(), rejection_reason = ?
       WHERE id = ?`,
      [adminId, rejectionReason, verificationId]
    );

    return result.affectedRows > 0;
  },

  // Find by ID
  findById: async (id) => {
    const [rows] = await db.query(
      'SELECT * FROM owner_verifications WHERE id = ?',
      [id]
    );
    return rows[0];
  },

  // Update verification
  update: async (id, data) => {
    const fields = [];
    const values = [];

    Object.keys(data).forEach(key => {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    });

    values.push(id);

    const [result] = await db.query(
      `UPDATE owner_verifications SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    return result.affectedRows > 0;
  }
};

module.exports = OwnerVerification;

// ========================================
// controllers/propertyController.js (COMPLETE)
// ========================================
const { Property, Booking, Wishlist } = require('../models/propertyModel');
const cloudinaryService = require('../services/cloudnaryService');

const propertyController = {
  getAll: async (req, res) => {
    try {
      const filters = {
        city: req.query.city,
        property_type: req.query.property_type,
        min_price: req.query.min_price,
        max_price: req.query.max_price,
        bedrooms: req.query.bedrooms,
        bathrooms: req.query.bathrooms,
        furnishing: req.query.furnishing,
        instant_booking: req.query.instant_booking === 'true',
        is_available: req.query.is_available !== 'false',
        is_verified: req.query.is_verified === 'true',
        sort_by: req.query.sort_by,
        limit: parseInt(req.query.limit) || 20,
        offset: parseInt(req.query.offset) || 0
      };
      
      if (req.user && req.user.role === 'admin' && req.query.admin === 'true') {
        filters.adminView = true;
      }

      let { properties, total } = await Property.findAllWithCount(filters);

      let filteredProperties = properties.filter(p => {
        if (p.booking_status === 'booked') {
          console.log(`[getAll] Filtering out booked property: ${p.id} - ${p.title}`);
          return false;
        }
        return true;
      });
      
      if (req.user && req.user.role === 'tenant') {
        try {
          const bookedByTenant = await Booking.findAll({
            tenant_id: req.user.id,
            status: 'accepted'
          });
          const tenantBookedIds = bookedByTenant.map(b => Number(b.property_id));
          console.log(`[getAll] Tenant ${req.user.id} booked properties:`, tenantBookedIds);
          
          filteredProperties = filteredProperties.filter(p => {
            const isBookedByTenant = tenantBookedIds.includes(Number(p.id));
            if (isBookedByTenant) {
              console.log(`[getAll] Filtering out tenant's own booking: ${p.id}`);
            }
            return !isBookedByTenant;
          });
          
          console.log(`[getAll] After tenant filter: ${filteredProperties.length} properties`);
        } catch (err) {
          console.error('[getAll] Error filtering tenant bookings:', err);
        }
      }

      if (req.user) {
        for (let prop of filteredProperties) {
          try {
            prop.inWishlist = await Wishlist.isInWishlist(req.user.id, prop.id);
          } catch (e) {
            console.error('Error checking wishlist:', e);
            prop.inWishlist = false;
          }
        }
      }

      const returnedTotal = filteredProperties.length;
      console.log(`[getAll] Returning ${returnedTotal} properties (filtered from ${properties.length})`);

      res.json({ properties: filteredProperties, total: returnedTotal });
    } catch (error) {
      console.error("Internal Server Error:", error.message);
      res.status(500).json({ message: error.message });
    }
  },

  getById: async (req, res) => {
    try {
      const property = await Property.findById(req.params.id, req.user?.id);
      
      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      await Property.incrementViewCount(req.params.id);

      res.json({ property });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  create: async (req, res) => {
    try {
      const propertyData = {
        owner_id: req.user.id,
        ...req.body,
        amenities: req.body.amenities
          ? req.body.amenities.split(',').map(a => a.trim())
          : [],
        nearby_places: req.body.nearby_places
          ? req.body.nearby_places.split(',').map(p => p.trim())
          : []
      };

      if (req.files && req.files.length > 0) {
        const uploadedImages = [];
        for (const file of req.files) {
          const result = await cloudinaryService.uploadImage(file.path, 'properties');
          uploadedImages.push(result.secure_url);
        }
        propertyData.images = uploadedImages;
        propertyData.primary_image = uploadedImages[0];
      }

      const propertyId = await Property.create(propertyData);
      const property = await Property.findById(propertyId);

      res.status(201).json({
        message: 'Property created successfully',
        property
      });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  },

  update: async (req, res) => {
    try {
      const propertyId = req.params.id;
      const property = await Property.findById(propertyId);

      if (!property) return res.status(404).json({ message: 'Property not found' });
      if (property.owner_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not authorized' });
      }

      const updateData = {
        ...req.body,
        amenities: req.body.amenities
          ? req.body.amenities.split(',').map(a => a.trim())
          : property.amenities,
        nearby_places: req.body.nearby_places
          ? req.body.nearby_places.split(',').map(p => p.trim())
          : property.nearby_places
      };

      if (req.files && req.files.length > 0) {
        const uploadedImages = [];
        for (const file of req.files) {
          const result = await cloudinaryService.uploadImage(file.path, 'properties');
          uploadedImages.push(result.secure_url);
        }
        updateData.images = [...(property.images || []), ...uploadedImages];
        if (!updateData.primary_image) updateData.primary_image = updateData.images[0];
      }

      await Property.update(propertyId, updateData);
      const updatedProperty = await Property.findById(propertyId);

      res.json({
        message: 'Property updated successfully',
        property: updatedProperty
      });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  },

  delete: async (req, res) => {
    try {
      const property = await Property.findById(req.params.id);

      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      if (property.owner_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not authorized' });
      }

      await Property.delete(req.params.id);

      res.json({ message: 'Property deleted successfully' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getOwnerProperties: async (req, res) => {
    try {
      const properties = await Property.findByOwner(req.user.id);
      res.json({ properties });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getFeatured: async (req, res) => {
    try {
      const properties = await Property.getFeatured(6);
      res.json({ properties });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  searchNearby: async (req, res) => {
    try {
      const { latitude, longitude, radius } = req.query;
      
      if (!latitude || !longitude) {
        return res.status(400).json({ message: 'Latitude and longitude required' });
      }

      const properties = await Property.findNearby(
        parseFloat(latitude),
        parseFloat(longitude),
        parseFloat(radius) || 10
      );

      res.json({ properties });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  verifyProperty: async (req, res) => {
    try {
      const { id } = req.params;
      const { is_verified } = req.body;

      await Property.update(id, { is_verified });

      res.json({
        message: `Property ${is_verified ? 'verified' : 'unverified'} successfully`
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  publish: async (req, res) => {
    try {
      const property = await Property.findById(req.params.id);

      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      if (property.owner_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not authorized' });
      }

      await Property.update(req.params.id, { status: 1 });

      res.json({ message: 'Property published successfully' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  updateStatus: async (req, res) => {
    try {
      const { status } = req.body;
      const property = await Property.findById(req.params.id);

      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      if (property.owner_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not authorized' });
      }

      if (![0, 1].includes(Number(status))) {
        return res.status(400).json({ message: 'Invalid status. Use 0 (Draft) or 1 (Active)' });
      }

      await Property.update(req.params.id, { status: Number(status) });

      res.json({
        message: `Property status updated to ${status === 1 ? 'Active' : 'Draft'}`,
        status: Number(status)
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getDeleted: async (req, res) => {
    try {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only admin can view deleted properties' });
      }

      const filters = {
        city: req.query.city,
        limit: parseInt(req.query.limit) || 20,
        offset: parseInt(req.query.offset) || 0
      };

      const { properties, total } = await Property.findDeleted(filters);
      res.json({ properties, total });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  restore: async (req, res) => {
    try {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only admin can restore properties' });
      }

      const property = await Property.findById(req.params.id);

      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      if (!property.deleted_at) {
        return res.status(400).json({ message: 'Property is not deleted' });
      }

      await Property.restore(req.params.id);

      res.json({ message: 'Property restored successfully' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  deletePermanently: async (req, res) => {
    try {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only admin can permanently delete properties' });
      }

      const property = await Property.findById(req.params.id);

      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      await Property.hardDelete(req.params.id);

      res.json({ message: 'Property permanently deleted' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },
};

// ========================================
// controllers/bookingController.js (COMPLETE)
// ========================================

const bookingController = {
  create: async (req, res) => {
    try {
      const { property_id, start_date, end_date, message } = req.body;

      console.log('[booking.create] user:', req.user);
      console.log('[booking.create] body:', req.body);

      if (!property_id || !start_date) {
        return res.status(400).json({ message: 'Property and start date are required' });
      }

      const property = await Property.findById(property_id);
      
      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }

      if (!property.is_available) {
        return res.status(400).json({ message: 'Property is not available' });
      }

      const User = require('../models/userModel');
      const owner = await User.findById(property.owner_id);
      
      const ownerIsApproved = owner && (
        owner.owner_status === 'approved' ||
        owner.is_owner === 1 || owner.is_owner === true ||
        owner.role === 'admin'
      );
      if (!ownerIsApproved) {
        console.warn('[booking.create] Owner approval missing or not owner:', owner);
        return res.status(400).json({ message: 'Property owner is not yet approved. Please try again later.' });
      }

      if (end_date) {
        const isAvailable = await Booking.checkAvailability(property_id, start_date, end_date);
        if (!isAvailable) {
          return res.status(400).json({ message: 'Property is not available for selected dates' });
        }
      }

      let total_amount = property.price;
      if (end_date) {
        const days = Math.ceil((new Date(end_date) - new Date(start_date)) / (1000 * 60 * 60 * 24));
        total_amount = property.price * (days / 30);
      }

      const bookingData = {
        property_id,
        tenant_id: req.user.id,
        owner_id: property.owner_id,
        start_date,
        end_date: end_date || null,
        message,
        total_amount,
        status: property.instant_booking ? 'accepted' : 'pending'
      };

      const bookingId = await Booking.create(bookingData);
      const booking = await Booking.findById(bookingId);

      res.status(201).json({
        message: 'Booking created successfully',
        booking
      });
    } catch (error) {
      console.error('Booking creation error:', error);
      res.status(400).json({ message: error.message });
    }
  },

  getAll: async (req, res) => {
    try {
      const filters = {};

      if (req.user.role === 'tenant') {
        filters.tenant_id = req.user.id;
      } else if (req.user.role === 'owner') {
        filters.owner_id = req.user.id;
      }

      if (req.query.status) {
        filters.status = req.query.status;
      }

      if (req.query.property_id) {
        filters.property_id = req.query.property_id;
      }

      const bookings = await Booking.findAll(filters);

      res.json({ bookings });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getById: async (req, res) => {
    try {
      const booking = await Booking.findById(req.params.id);
      
      if (!booking) {
        return res.status(404).json({ message: 'Booking not found' });
      }
      
      if (req.user.role === 'tenant' && booking.tenant_id !== req.user.id) {
        return res.status(403).json({ message: 'Unauthorized' });
      }
      
      if (req.user.role === 'owner' && booking.owner_id !== req.user.id) {
        return res.status(403).json({ message: 'Unauthorized' });
      }
      
      if (req.user.role === 'tenant' && booking.payment_status !== 'paid') {
        delete booking.owner_email;
        delete booking.owner_phone;
      }
      
      res.json({ success: true, booking });
    } catch (error) {
      console.error('Get booking error:', error);
      res.status(500).json({ message: 'Failed to get booking' });
    }
  },

  updateStatus: async (req, res) => {
    try {
      const { status } = req.body;
      const bookingId = req.params.id;
      
      console.log(`[updateStatus] Attempting to update booking ${bookingId} to status: ${status}`);
      console.log(`[updateStatus] User: ${req.user.id}, Role: ${req.user.role}`);

      const booking = await Booking.findById(bookingId);

      if (!booking) {
        console.error(`[updateStatus] Booking ${bookingId} not found`);
        return res.status(404).json({ message: 'Booking not found' });
      }

      console.log(`[updateStatus] Booking found. Owner ID: ${booking.owner_id}, Current status: ${booking.status}`);

      const isBookingOwner = booking.owner_id === Number(req.user.id);
      const isAdmin = req.user.role === 'admin';
      const isOwnerWithFlag = req.user.is_owner === 1 || req.user.is_owner === true;
      const hasOwnerRole = req.user.active_role === 'owner' || req.user.role === 'owner';
      
      const isAuthorized = isBookingOwner || isAdmin || (isOwnerWithFlag && hasOwnerRole);
      
      if (!isAuthorized) {
        console.error(`[updateStatus] Authorization failed. Booking owner: ${booking.owner_id}, User ID: ${req.user.id}, is_owner: ${req.user.is_owner}, active_role: ${req.user.active_role}`);
        return res.status(403).json({ message: 'Not authorized' });
      }

      await Booking.updateStatus(bookingId, status);
      const updatedBooking = await Booking.findById(bookingId);

      console.log(`[updateStatus] Booking ${bookingId} updated successfully to ${status}`);

      res.json({
        message: 'Booking status updated',
        booking: updatedBooking
      });
    } catch (error) {
      console.error(`[updateStatus] Error:`, error);
      res.status(400).json({ message: error.message });
    }
  },

  cancel: async (req, res) => {
    try {
      const booking = await Booking.findById(req.params.id);

      if (!booking) {
        return res.status(404).json({ message: 'Booking not found' });
      }

      if (
        booking.tenant_id !== req.user.id &&
        booking.owner_id !== req.user.id &&
        req.user.role !== 'admin'
      ) {
        return res.status(403).json({ message: 'Not authorized' });
      }

      await Booking.updateStatus(req.params.id, 'cancelled');

      res.json({ message: 'Booking cancelled successfully' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getBookedDates: async (req, res) => {
    try {
      const { propertyId } = req.params;
      const bookedDates = await Booking.getBookedDates(propertyId);
      res.json({ bookedDates });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

// ========================================
// controllers/wishlistController.js (COMPLETE)
// ========================================

const wishlistController = {
  getWishlist: async (req, res) => {
    try {
      const properties = await Wishlist.getUserWishlist(req.user.id);
      res.json({ properties });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  add: async (req, res) => {
    try {
      const { propertyId } = req.body;
      
      await Wishlist.add(req.user.id, propertyId);
      
      res.status(201).json({ message: 'Added to wishlist' });
    } catch (error) {
      if (error.message === 'Property already in wishlist') {
        return res.status(400).json({ message: error.message });
      }
      res.status(500).json({ message: error.message });
    }
  },

  remove: async (req, res) => {
    try {
      const { propertyId } = req.params;
      
      const removed = await Wishlist.remove(req.user.id, propertyId);
      
      if (!removed) {
        return res.status(404).json({ message: 'Property not in wishlist' });
      }

      res.json({ message: 'Removed from wishlist' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

// ========================================
// controllers/userController.js (COMPLETE)
// ========================================
const User = require('../models/userModel');

const userController = {
  getAll: async (req, res) => {
    try {
      const [users] = await require('../config/db').query(
        'SELECT id, name, email, role, is_active, is_verified, created_at FROM users ORDER BY created_at DESC'
      );
      res.json({ users });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getById: async (req, res) => {
    try {
      const user = await User.findById(req.params.id);
      
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      res.json({ user });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  updateUser: async (req, res) => {
    try {
      const { id } = req.params;
      const { name, phone, profile_image } = req.body;

      if (req.user.id !== parseInt(id) && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not authorized' });
      }

      const db = require('../config/db');
      await db.query(
        'UPDATE users SET name = ?, phone = ?, profile_image = ? WHERE id = ?',
        [name, phone, profile_image, id]
      );

      const user = await User.findById(id);
      res.json({ message: 'Profile updated', user });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  updatePassword: async (req, res) => {
    try {
      const { id } = req.params;
      const { password, confirmPassword } = req.body;

      if (req.user.id !== parseInt(id) && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not authorized' });
      }

      if (!password || !confirmPassword) {
        return res.status(400).json({ message: 'Password and confirm password are required' });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ message: 'Passwords do not match' });
      }
      if (password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' });
      }

      const bcrypt = require('bcrypt');
      const hashed = await bcrypt.hash(password, 10);

      const db = require('../config/db');
      await db.query('UPDATE users SET password = ? WHERE id = ?', [hashed, id]);

      res.json({ message: 'Password updated successfully' });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  updateActiveRole: async (req, res) => {
    try {
      const { id } = req.params;
      const { active_role } = req.body;

      if (req.user.id !== parseInt(id)) {
        return res.status(403).json({ message: 'Not authorized' });
      }

      const db = require('../config/db');
      const [users] = await db.query('SELECT * FROM users WHERE id = ?', [id]);
      
      if (!users || users.length === 0) {
        return res.status(404).json({ message: 'User not found' });
      }

      const user = users[0];

      if (active_role === 'owner') {
        if (!user.is_owner || user.owner_status !== 'approved') {
          return res.status(403).json({ message: 'Not approved as owner' });
        }
      }

      if (!['tenant', 'owner'].includes(active_role)) {
        return res.status(400).json({ message: 'Invalid active role' });
      }

      await db.query('UPDATE users SET active_role = ? WHERE id = ?', [active_role, id]);

      res.json({ message: `Active role switched to ${active_role}`, active_role });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  verifyUser: async (req, res) => {
    try {
      const { id } = req.params;
      const { is_verified } = req.body;

      const db = require('../config/db');
      await db.query('UPDATE users SET is_verified = ? WHERE id = ?', [is_verified, id]);

      res.json({ message: `User ${is_verified ? 'verified' : 'unverified'} successfully` });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  toggleStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;

      const db = require('../config/db');
      await db.query('UPDATE users SET is_active = ? WHERE id = ?', [is_active, id]);

      res.json({ message: `User ${is_active ? 'activated' : 'deactivated'} successfully` });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

module.exports = {
  propertyController,
  bookingController,
  wishlistController,
  userController
};
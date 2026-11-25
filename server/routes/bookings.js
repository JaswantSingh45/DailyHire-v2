const express = require('express');
const { Booking, Helper, Notification, isConnected, memoryStore } = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

const getUserId = (user) => String(user?._id || user?.id || '');
const getUserRole = (user) => user?.accountType || user?.role || '';

async function getHelperProfileIds(user) {
  const userId = getUserId(user);
  const ids = new Set([userId, `h_${userId}`]);

  if (isConnected()) {
    const profiles = await Helper.find({ userId }).select('_id customId');
    profiles.forEach((profile) => {
      ids.add(profile._id.toString());
      if (profile.customId) ids.add(profile.customId);
    });
  } else {
    memoryStore.helpers
      .filter((profile) => String(profile.userId) === userId)
      .forEach((profile) => {
        [profile._id, profile.id, profile.customId].filter(Boolean).forEach((id) => ids.add(String(id)));
      });
  }

  return [...ids].filter(Boolean);
}

async function findHelperById(id) {
  if (isConnected()) {
    const conditions = [{ customId: id }, { userId: id }];
    if (/^[0-9a-fA-F]{24}$/.test(id)) conditions.push({ _id: id });
    return Helper.findOne({ $or: conditions });
  }

  return memoryStore.helpers.find(
    (profile) => profile.customId === id || profile.id === id || profile._id === id || profile.userId === id
  );
}

// ─── GET /api/bookings ───────────────────────────────────────────────────────
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req.user);
    const role = getUserRole(req.user);
    let query = {};

    if (role === 'customer') {
      query.customerId = userId;
    } else if (role === 'helper') {
      if (req.user.verificationStatus !== 'verified') {
        return res.status(403).json({ message: 'Your worker account must be verified before viewing bookings.' });
      }
      query.helperId = { $in: await getHelperProfileIds(req.user) };
    } else if (role !== 'admin') {
      return res.status(403).json({ message: 'This account cannot view bookings.' });
    }

    if (isConnected()) {
      const bookingsList = await Booking.find(query).sort({ createdAt: -1 });

      const formatted = bookingsList.map((b) => ({
        id: b._id.toString(),
        _id: b._id.toString(),
        customerId: b.customerId,
        customerName: b.customerName,
        helperId: b.helperId,
        helperName: b.helperName,
        helperImage: b.helperImage,
        serviceName: b.serviceName,
        price: b.price,
        date: b.date,
        time: b.time,
        status: b.status,
        notes: b.notes,
        address: b.address,
        createdAt: b.createdAt,
      }));

      return res.json(formatted);
    }

    let list = [...memoryStore.bookings];
    if (role === 'customer') list = list.filter((booking) => booking.customerId === userId);
    if (role === 'helper') {
      const helperIds = new Set(await getHelperProfileIds(req.user));
      list = list.filter((booking) => helperIds.has(String(booking.helperId)));
    }
    return res.json(list);
  } catch (error) {
    console.error('Error fetching bookings:', error.message);
    return res.status(500).json({ message: 'Failed to load bookings.' });
  }
});

// ─── POST /api/bookings ──────────────────────────────────────────────────────
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      helperId,
      serviceName,
      price,
      date,
      time,
      notes,
      address,
    } = req.body;

    if (getUserRole(req.user) !== 'customer') {
      return res.status(403).json({ message: 'Only customers can create bookings.' });
    }

    const customerId = getUserId(req.user);
    const customerName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Customer';
    const normalizedPrice = Number(price);

    if (!helperId || typeof helperId !== 'string' || !serviceName || !Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
      return res.status(400).json({ message: 'Helper ID, service name, and price are required.' });
    }

    const targetHelper = await findHelperById(helperId);
    if (!targetHelper) {
      return res.status(404).json({ message: 'Worker profile not found.' });
    }
    if (targetHelper.verified !== true || (targetHelper.verificationStatus && targetHelper.verificationStatus !== 'verified')) {
      return res.status(403).json({ message: 'This worker is not approved for bookings yet.' });
    }

    if (String(targetHelper.userId) === customerId) {
      return res.status(400).json({ message: 'Self-booking error: You cannot book your own worker profile.' });
    }

    const imageToSave = targetHelper.image || '';
    const nameToSave = targetHelper.name || 'Helper';
    const helperUserId = targetHelper.userId || helperId;

    if (isConnected()) {
      const newBooking = await Booking.create({
        customerId,
        customerName,
        helperId,
        helperName: nameToSave,
        helperImage: imageToSave,
        serviceName,
        price: normalizedPrice,
        date: date || 'Today',
        time: time || '10:00 AM',
        notes: notes || '',
        address: address || '',
        status: 'pending',
      });

      // Targeted notification for Customer
      await Notification.create({
        userId: newBooking.customerId,
        title: 'Booking Requested 🎉',
        message: `Your booking request for ${serviceName} with ${nameToSave} has been submitted!`,
        type: 'booking',
        read: false,
        link: '/dashboard',
      }).catch(() => {});

      // Targeted notification for Helper
      await Notification.create({
        userId: helperUserId,
        title: 'New Job Opportunity! 💼',
        message: `You received a new booking request for ${serviceName} from ${customerName}.`,
        type: 'booking',
        read: false,
        link: '/dashboard',
      }).catch(() => {});

      return res.status(201).json({
        message: 'Booking created successfully',
        booking: {
          id: newBooking._id.toString(),
          _id: newBooking._id.toString(),
          customerId: newBooking.customerId,
          customerName: newBooking.customerName,
          helperId: newBooking.helperId,
          helperName: newBooking.helperName,
          helperImage: newBooking.helperImage,
          serviceName: newBooking.serviceName,
          price: newBooking.price,
          date: newBooking.date,
          time: newBooking.time,
          status: newBooking.status,
          notes: newBooking.notes,
          address: newBooking.address,
        },
      });
    }

    // Memory store fallback creation
    const fallbackBooking = {
      id: `b_${Date.now()}`,
      _id: `b_${Date.now()}`,
      customerId,
      customerName,
      helperId,
      helperName: nameToSave,
      helperImage: imageToSave,
      serviceName,
      price: normalizedPrice,
      date: date || 'Today',
      time: time || '10:00 AM',
      notes: notes || '',
      address: address || '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    memoryStore.bookings.unshift(fallbackBooking);

    if (!memoryStore.notifications) memoryStore.notifications = [];
    memoryStore.notifications.push(
      {
        _id: `n_c_${Date.now()}`,
        userId: fallbackBooking.customerId,
        title: 'Booking Requested 🎉',
        message: `Your booking request for ${serviceName} with ${nameToSave} has been submitted!`,
        type: 'booking',
        read: false,
        link: '/dashboard',
        createdAt: new Date(),
      },
      {
        _id: `n_h_${Date.now()}`,
        userId: helperUserId,
        title: 'New Job Opportunity! 💼',
        message: `You received a new booking request for ${serviceName} from ${customerName}.`,
        type: 'booking',
        read: false,
        link: '/dashboard',
        createdAt: new Date(),
      }
    );

    res.status(201).json({
      message: 'Booking created successfully',
      booking: fallbackBooking,
    });
  } catch (error) {
    console.error('Booking creation error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to create booking.' });
  }
});

// ─── PATCH /api/bookings/:id/status ─────────────────────────────────────────
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const role = getUserRole(req.user);
    const userId = getUserId(req.user);

    if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid booking status.' });
    }

    let bookingRecord = null;
    let bookingDocument = null;
    if (isConnected() && /^[0-9a-fA-F]{24}$/.test(id)) {
      bookingDocument = await Booking.findById(id);
      bookingRecord = bookingDocument;
    }
    if (!bookingRecord) {
      bookingRecord = memoryStore.bookings.find((booking) => booking.id === id || booking._id === id);
    }
    if (!bookingRecord) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    let isParticipant = role === 'admin';
    if (role === 'customer') isParticipant = bookingRecord.customerId === userId;
    if (role === 'helper') {
      if (req.user.verificationStatus !== 'verified') {
        return res.status(403).json({ message: 'Your worker account must be verified before managing bookings.' });
      }
      const helperIds = new Set(await getHelperProfileIds(req.user));
      isParticipant = helperIds.has(String(bookingRecord.helperId));
    }
    if (!isParticipant) {
      return res.status(403).json({ message: 'You are not a participant in this booking.' });
    }

    const canChangeStatus = role === 'admin' ||
      (role === 'customer' && ['pending', 'confirmed'].includes(bookingRecord.status) && status === 'cancelled') ||
      (role === 'helper' && (
        (bookingRecord.status === 'pending' && ['confirmed', 'cancelled'].includes(status)) ||
        (bookingRecord.status === 'confirmed' && ['completed', 'cancelled'].includes(status))
      ));
    if (!canChangeStatus) {
      return res.status(403).json({ message: 'This account cannot make that booking status change.' });
    }

    bookingRecord.status = status;
    if (bookingDocument) await bookingDocument.save();

    const createStatusNotifications = async (b) => {
      let custTitle = `Booking Status Updated: ${status.toUpperCase()}`;
      let custMsg = `Your booking status for ${b.serviceName} has been updated to ${status}.`;
      let helpTitle = `Booking Status Updated: ${status.toUpperCase()}`;
      let helpMsg = `The booking for ${b.serviceName} has been updated to ${status}.`;
      let helperUserId = b.helperId;

      if (isConnected()) {
        const conditions = [{ customId: b.helperId }, { userId: b.helperId }];
        if (/^[0-9a-fA-F]{24}$/.test(String(b.helperId))) conditions.push({ _id: b.helperId });
        const profile = await Helper.findOne({ $or: conditions }).select('userId');
        if (profile?.userId) helperUserId = profile.userId;
      } else {
        const profile = memoryStore.helpers.find(
          (helper) => helper.customId === b.helperId || helper.id === b.helperId || helper._id === b.helperId
        );
        if (profile?.userId) helperUserId = profile.userId;
      }

      if (status === 'confirmed') {
        custTitle = 'Booking Confirmed! ✅';
        custMsg = `${b.helperName || 'Worker'} has accepted your booking request for ${b.serviceName}.`;
        helpTitle = 'Booking Confirmed! 🚀';
        helpMsg = `You have confirmed the booking for ${b.serviceName} with ${b.customerName || 'customer'}.`;
      } else if (status === 'completed') {
        custTitle = 'Service Completed ✨';
        custMsg = `Your service for ${b.serviceName} by ${b.helperName || 'Worker'} is completed.`;
        helpTitle = 'Job Completed & Earnings Ready 💰';
        helpMsg = `Great work! Booking for ${b.serviceName} marked completed. Earnings added.`;
      } else if (status === 'cancelled') {
        custTitle = 'Booking Cancelled ℹ️';
        custMsg = `Your booking for ${b.serviceName} with ${b.helperName || 'Worker'} was cancelled.`;
        helpTitle = 'Booking Cancelled ℹ️';
        helpMsg = `The booking for ${b.serviceName} with ${b.customerName || 'customer'} was cancelled.`;
      }

      if (isConnected()) {
        await Notification.create({
          userId: b.customerId,
          title: custTitle,
          message: custMsg,
          type: 'booking',
          read: false,
          link: '/dashboard',
        }).catch(() => {});
        await Notification.create({
          userId: helperUserId,
          title: helpTitle,
          message: helpMsg,
          type: 'booking',
          read: false,
          link: '/dashboard',
        }).catch(() => {});
      } else {
        if (!memoryStore.notifications) memoryStore.notifications = [];
        memoryStore.notifications.push(
          {
            _id: `n_sc_${Date.now()}`,
            userId: b.customerId,
            title: custTitle,
            message: custMsg,
            type: 'booking',
            read: false,
            link: '/dashboard',
            createdAt: new Date(),
          },
          {
            _id: `n_sh_${Date.now()}`,
            userId: helperUserId,
            title: helpTitle,
            message: helpMsg,
            type: 'booking',
            read: false,
            link: '/dashboard',
            createdAt: new Date(),
          }
        );
      }
    };

    await createStatusNotifications(bookingRecord);
    return res.json({
      message: `Booking status updated to ${status}`,
      booking: { id, status: bookingRecord.status },
    });
  } catch (error) {
    console.error('Error updating booking status:', error.message);
    res.status(500).json({ message: 'Failed to update booking status.' });
  }
});

module.exports = router;

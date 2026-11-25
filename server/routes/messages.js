const express = require('express');
const router = express.Router();
const { Booking, Helper, Message, Notification, isConnected, memoryStore } = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

if (!memoryStore.messages) memoryStore.messages = [];
if (!memoryStore.notifications) memoryStore.notifications = [];

const getUserId = (user) => String(user?._id || user?.id || '');
const getUserRole = (user) => user?.accountType || user?.role || '';

async function findBooking(bookingId) {
  if (isConnected() && /^[0-9a-fA-F]{24}$/.test(bookingId)) {
    return Booking.findById(bookingId);
  }
  return memoryStore.bookings.find(
    (booking) => booking.id === bookingId || booking._id === bookingId
  );
}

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
      .forEach((profile) => [profile._id, profile.id, profile.customId]
        .filter(Boolean)
        .forEach((id) => ids.add(String(id))));
  }
  return ids;
}

async function resolveConversation(bookingId, user) {
  const booking = await findBooking(bookingId);
  if (!booking) return { error: { status: 404, message: 'Booking not found.' } };

  const userId = getUserId(user);
  const role = getUserRole(user);
  if (role === 'customer' && booking.customerId === userId) {
    let profiles;
    if (isConnected()) {
      const conditions = [{ customId: booking.helperId }, { userId: booking.helperId }];
      if (/^[0-9a-fA-F]{24}$/.test(String(booking.helperId))) conditions.push({ _id: booking.helperId });
      profiles = await Helper.find({ $or: conditions }).select('userId');
    } else {
      profiles = memoryStore.helpers.filter(
        (helper) => helper.customId === booking.helperId || helper.id === booking.helperId || helper._id === booking.helperId
      );
    }
    const helperUserId = profiles[0]?.userId || booking.helperId;
    return { booking, userId, role: 'customer', recipientId: helperUserId };
  }

  if (role === 'helper') {
    if (user.verificationStatus !== 'verified') {
      return { error: { status: 403, message: 'Your worker account must be verified before messaging.' } };
    }
    const helperIds = await getHelperProfileIds(user);
    if (helperIds.has(String(booking.helperId))) {
      return { booking, userId, role: 'helper', recipientId: booking.customerId };
    }
  }

  return { error: { status: 403, message: 'You are not a participant in this booking.' } };
}

router.get('/:bookingId', authMiddleware, async (req, res) => {
  try {
    const conversation = await resolveConversation(req.params.bookingId, req.user);
    if (conversation.error) {
      return res.status(conversation.error.status).json({ message: conversation.error.message });
    }

    const messages = isConnected()
      ? await Message.find({ bookingId: req.params.bookingId }).sort({ createdAt: 1 })
      : memoryStore.messages.filter((message) => message.bookingId === req.params.bookingId);
    return res.json({ success: true, messages });
  } catch (error) {
    console.error('Error fetching messages:', error.message);
    return res.status(500).json({ success: false, message: 'Server error fetching messages.' });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const { bookingId } = req.body;
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!bookingId || !content) {
      return res.status(400).json({ success: false, message: 'Booking and message text are required.' });
    }
    if (content.length > 2000) {
      return res.status(400).json({ success: false, message: 'Messages must be 2000 characters or fewer.' });
    }

    const conversation = await resolveConversation(bookingId, req.user);
    if (conversation.error) {
      return res.status(conversation.error.status).json({ message: conversation.error.message });
    }

    const newMessageData = {
      bookingId,
      senderId: conversation.userId,
      senderName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'User',
      senderRole: conversation.role,
      content,
      read: false,
      createdAt: new Date(),
    };

    let savedMessage;
    if (isConnected()) {
      savedMessage = await new Message(newMessageData).save();
      await Notification.create({
        userId: conversation.recipientId,
        title: `New message from ${newMessageData.senderName}`,
        message: content.slice(0, 50),
        type: 'chat',
        read: false,
        link: '/dashboard',
      }).catch((error) => console.error('Error creating message notification:', error.message));
    } else {
      savedMessage = { _id: Date.now().toString(), ...newMessageData };
      memoryStore.messages.push(savedMessage);
      memoryStore.notifications.push({
        _id: Date.now().toString(),
        userId: conversation.recipientId,
        title: `New message from ${newMessageData.senderName}`,
        message: content.slice(0, 50),
        type: 'chat',
        read: false,
        link: '/dashboard',
        createdAt: new Date(),
      });
    }

    return res.status(201).json({ success: true, message: savedMessage });
  } catch (error) {
    console.error('Error sending message:', error.message);
    return res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
});

module.exports = router;

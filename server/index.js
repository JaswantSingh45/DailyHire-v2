require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { connectDB, isConnected } = require('./db');

const authRoutes = require('./routes/auth');
const helpersRoutes = require('./routes/helpers');
const servicesRoutes = require('./routes/services');
const bookingsRoutes = require('./routes/bookings');
const reviewsRoutes = require('./routes/reviews');
const messagesRoutes = require('./routes/messages');
const paymentsRoutes = require('./routes/payments');
const notificationsRoutes = require('./routes/notifications');
const adminRoutes = require('./routes/admin');
const aiRoutes = require('./routes/ai');

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/helpers', helpersRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/reviews', reviewsRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);


// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', server: 'DailyHire Express & MongoDB Backend', time: new Date() });
});

const frontendPath = path.join(__dirname, '..', 'static-frontend');
app.use('/static-frontend', express.static(frontendPath));

app.get('/', (req, res) => {
  res.redirect('/static-frontend/index.html');
});

// Start Server if run directly
if (require.main === module) {
  const startServer = async () => {
    if (process.env.NODE_ENV === 'production' && !process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI must be configured in production.');
    }

    await connectDB();
    if (process.env.NODE_ENV === 'production' && !isConnected()) {
      throw new Error('MongoDB connection is required in production; refusing to start with temporary storage.');
    }

    app.listen(PORT, () => {
      console.log(`DailyHire server listening on port ${PORT}.`);
    });
  };

  startServer().catch((error) => {
    console.error('DailyHire startup failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = app;


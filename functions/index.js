const { onDocumentCreated, onDocumentWritten, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onObjectFinalized } = require('firebase-functions/v2/storage');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const sgMail = require('@sendgrid/mail');
const Filter = require('bad-words');
const sharp = require('sharp');
const path = require('path');
const os = require('os');
const fs = require('fs');

admin.initializeApp();
const db = admin.firestore();

// Initialize SendGrid
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || '';
if (SENDGRID_API_KEY) {
  sgMail.setApiKey(SENDGRID_API_KEY);
} else {
  logger.warn('SendGrid API key not set. Email sending will be skipped.');
}

// a) onBookingCreate
exports.onBookingCreate = onDocumentCreated('bookings/{bookingId}', async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;

  const booking = snapshot.data();
  const bookingId = event.params.bookingId;

  // 1. Validate required fields
  if (!booking.packageId || !booking.customer?.name || !booking.customer?.email || !booking.guests || !booking.travelDates) {
    logger.error(`Booking ${bookingId} missing required fields.`);
    return;
  }

  try {
    // 2. Look up the package document
    const packageDoc = await db.collection('packages').doc(booking.packageId).get();
    if (!packageDoc.exists) {
      logger.error(`Package ${booking.packageId} not found for booking ${bookingId}`);
      return;
    }
    const packageData = packageDoc.data();

    // 3. Calculate totalPrice if not set
    let totalPrice = booking.totalPrice;
    if (!totalPrice) {
      totalPrice = (packageData.priceFrom || 0) * booking.guests;
      
      // 4. Update the booking doc with calculated fields
      await snapshot.ref.update({
        totalPrice,
        packageTitle: packageData.title,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    // 5. Send confirmation email to customer
    if (SENDGRID_API_KEY) {
      const customerMsg = {
        to: booking.customer.email,
        from: 'no-reply@wildsafaritours.com', // Replace with verified sender
        subject: `Booking Confirmation: ${packageData.title}`,
        html: `
          <div style="font-family: Arial, sans-serif; color: #1A1A1A;">
            <h1 style="color: #2D5016;">Wild Safari Tours</h1>
            <h2>Booking Confirmation</h2>
            <p>Dear ${booking.customer.name},</p>
            <p>Thank you for booking with Wild Safari Tours! Your booking for <strong>${packageData.title}</strong> has been received.</p>
            <h3>Details:</h3>
            <ul>
              <li><strong>Guests:</strong> ${booking.guests}</li>
              <li><strong>Travel Dates:</strong> ${booking.travelDates}</li>
              <li><strong>Total Price:</strong> $${totalPrice}</li>
            </ul>
            <p>We will contact you shortly with further details.</p>
          </div>
        `
      };
      await sgMail.send(customerMsg);

      // 6. Send admin notification email
      const adminMsg = {
        to: 'admin@wildsafaritours.com',
        from: 'no-reply@wildsafaritours.com',
        subject: `New Booking: ${packageData.title}`,
        text: `New booking received from ${booking.customer.name} for ${packageData.title}. Guests: ${booking.guests}, Dates: ${booking.travelDates}, Total: $${totalPrice}.`
      };
      await sgMail.send(adminMsg);
    }

    // 7. Log the booking
    logger.info(`Successfully processed booking ${bookingId}`);

  } catch (error) {
    logger.error(`Error processing booking ${bookingId}:`, error);
  }
});

// b) onReviewCreate
exports.onReviewCreate = onDocumentCreated('reviews/{reviewId}', async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;

  const review = snapshot.data();
  const filter = new Filter();

  let status = 'pending';
  let moderationNote = '';

  // 1. Run profanity filter
  if (review.comment && filter.isProfane(review.comment)) {
    status = 'rejected';
    moderationNote = 'Profanity detected by automated filter.';
    logger.info(`Review ${event.params.reviewId} rejected for profanity.`);
  }

  // Update status
  await snapshot.ref.update({ status, moderationNote });

  // 4. Notify admin
  if (status === 'pending') {
    logger.info(`Review ${event.params.reviewId} pending approval.`);
  }
});

// g) onReviewUpdate
exports.onReviewUpdate = onDocumentUpdated('reviews/{reviewId}', async (event) => {
  const newValue = event.data.after.data();
  const previousValue = event.data.before.data();

  // If status changed to approved
  if (newValue.status === 'approved' && previousValue.status !== 'approved' && newValue.packageId) {
    const packageRef = db.collection('packages').doc(newValue.packageId);
    
    // Recalculate stats
    const reviewsSnapshot = await db.collection('reviews')
      .where('packageId', '==', newValue.packageId)
      .where('status', '==', 'approved')
      .get();
    
    let totalRating = 0;
    let reviewCount = 0;
    
    reviewsSnapshot.forEach(doc => {
      const data = doc.data();
      if (data.rating) {
        totalRating += data.rating;
        reviewCount++;
      }
    });

    const averageRating = reviewCount > 0 ? (totalRating / reviewCount).toFixed(1) : 0;

    await packageRef.update({
      rating: parseFloat(averageRating),
      reviewCount
    });
    
    logger.info(`Updated package ${newValue.packageId} ratings: count=${reviewCount}, avg=${averageRating}`);
  }
});

// c) setAdminRole
exports.setAdminRole = onCall(async (request) => {
  // 1. Validate caller is admin
  if (!request.auth || !request.auth.token.admin) {
    throw new HttpsError('permission-denied', 'Only admins can grant admin roles.');
  }

  const { email } = request.data;
  if (!email) {
    throw new HttpsError('invalid-argument', 'Email is required.');
  }

  try {
    const userRecord = await admin.auth().getUserByEmail(email);
    
    // Set custom claim
    await admin.auth().setCustomUserClaims(userRecord.uid, { admin: true });
    
    // Update user doc
    await db.collection('users').doc(userRecord.uid).set({
      role: 'admin',
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    logger.info(`Granted admin role to ${email}`);
    return { message: `Successfully granted admin role to ${email}` };
  } catch (error) {
    logger.error('Error setting admin role:', error);
    throw new HttpsError('internal', 'Error setting admin role.');
  }
});

// d) resizeImage
exports.resizeImage = onObjectFinalized(async (event) => {
  const fileBucket = event.data.bucket;
  const filePath = event.data.name;
  const contentType = event.data.contentType;

  // 1. Skip if already a variant
  if (filePath.includes('_thumb') || filePath.includes('_medium') || filePath.includes('_full')) {
    return logger.log('Already a resized image.');
  }

  // 2. Skip if not image
  if (!contentType.startsWith('image/')) {
    return logger.log('This is not an image.');
  }

  const fileName = path.basename(filePath);
  const dirName = path.dirname(filePath);
  const bucket = admin.storage().bucket(fileBucket);

  const tempFilePath = path.join(os.tmpdir(), fileName);
  const parsedPath = path.parse(fileName);

  // 3. Download image
  await bucket.file(filePath).download({ destination: tempFilePath });
  logger.log('Image downloaded locally to', tempFilePath);

  const sizes = [
    { suffix: '_thumb', width: 400, quality: 80 },
    { suffix: '_medium', width: 800, quality: 85 },
    { suffix: '_full', width: 1600, quality: 90 }
  ];

  for (const size of sizes) {
    const resizedFileName = `${parsedPath.name}${size.suffix}.webp`;
    const tempResizedPath = path.join(os.tmpdir(), resizedFileName);
    const storagePath = path.join(dirName, resizedFileName);

    // 4. Generate with sharp
    await sharp(tempFilePath)
      .resize(size.width)
      .webp({ quality: size.quality })
      .toFile(tempResizedPath);

    // 5. Upload
    await bucket.upload(tempResizedPath, {
      destination: storagePath,
      metadata: { contentType: 'image/webp' }
    });
    
    // Clean up variant temp file
    fs.unlinkSync(tempResizedPath);
  }

  // 6. Clean up original temp file
  fs.unlinkSync(tempFilePath);
  logger.log('Resized images uploaded successfully.');
});

// e) syncSearchIndex
exports.syncSearchIndex = onDocumentWritten('packages/{packageId}', (event) => {
  const packageId = event.params.packageId;
  const afterData = event.data.after.data();

  // Stub implementation for Algolia
  logger.info(`syncSearchIndex triggered for package ${packageId}`);
  logger.info('TODO: Implement Algolia integration for Phase 2');

  if (!event.data.after.exists) {
    logger.info(`Package ${packageId} was deleted.`);
  } else {
    logger.info(`Package ${packageId} created/updated. Fields:`, Object.keys(afterData).join(', '));
  }
});

// f) sendContactInquiry
exports.sendContactInquiry = onCall(async (request) => {
  const { name, email, subject, message } = request.data;

  if (!name || !email || !subject || !message) {
    throw new HttpsError('invalid-argument', 'All fields are required.');
  }
  
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new HttpsError('invalid-argument', 'Invalid email format.');
  }

  try {
    const inquiryRef = await db.collection('inquiries').add({
      name,
      email,
      subject,
      message,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'new'
    });

    if (SENDGRID_API_KEY) {
      // Send to admin
      await sgMail.send({
        to: 'admin@wildsafaritours.com',
        from: 'no-reply@wildsafaritours.com',
        subject: `New Inquiry: ${subject}`,
        text: `From: ${name} (${email})\n\nMessage:\n${message}`
      });

      // Auto-reply
      await sgMail.send({
        to: email,
        from: 'no-reply@wildsafaritours.com',
        subject: `We received your inquiry: ${subject}`,
        html: `<p>Dear ${name},</p><p>Thank you for reaching out. We have received your inquiry and will get back to you shortly.</p>`
      });
    }

    logger.info(`Inquiry ${inquiryRef.id} processed successfully.`);
    return { message: 'Inquiry sent successfully.' };
  } catch (error) {
    logger.error('Error processing inquiry:', error);
    throw new HttpsError('internal', 'Failed to send inquiry.');
  }
});

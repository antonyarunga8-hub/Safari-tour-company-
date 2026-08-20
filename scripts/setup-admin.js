const admin = require('firebase-admin');

// Initialize with Application Default Credentials
admin.initializeApp({
  credential: admin.credential.applicationDefault()
});

const db = admin.firestore();

async function setAdminClaim() {
  const identifier = process.argv[2];
  
  if (!identifier) {
    console.error('Please provide a user email or UID as an argument.');
    process.exit(1);
  }

  try {
    let userRecord;
    
    // Check if it's an email
    if (identifier.includes('@')) {
      userRecord = await admin.auth().getUserByEmail(identifier);
    } else {
      userRecord = await admin.auth().getUser(identifier);
    }

    // Set custom claim
    await admin.auth().setCustomUserClaims(userRecord.uid, { admin: true });
    
    // Update user document
    await db.collection('users').doc(userRecord.uid).set({
      role: 'admin',
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    console.log(`Successfully granted admin role to user: ${userRecord.email || userRecord.uid}`);
    process.exit(0);
  } catch (error) {
    console.error('Error setting admin claim:', error);
    process.exit(1);
  }
}

setAdminClaim();

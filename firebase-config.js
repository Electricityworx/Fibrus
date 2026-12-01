// Team sharing settings. See README.md, step 2.
//
// 1. In the Firebase console, open Project settings → General → Your apps → your web app,
//    and copy the values from its firebaseConfig into FIREBASE_CONFIG below.
//    (These values are not secret: access is controlled by the rules in firestore.rules.)
// 2. Put your own email address in OWNER_EMAIL. Only that address can create the team
//    and add or remove members. Use the same address in firestore.rules.
//
// Leave apiKey empty to run the site without team sharing.

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyD12v868o0Sj0KlWB_p5aCiTVyi1caQ4gM",
  authDomain: "electricityworx-cumbria.firebaseapp.com",
  projectId: "electricityworx-cumbria",
  appId: "1:179407411614:web:e616c457fe3df90ec95e8f"
};

export const OWNER_EMAIL = "shay.gormley@electricityworx.com";

// Name of the shared team space. Change it only if you want to start a fresh, empty team.
export const TEAM_ID = "planning";

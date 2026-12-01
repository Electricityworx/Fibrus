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
  apiKey: "",
  authDomain: "",
  projectId: "",
  appId: ""
};

export const OWNER_EMAIL = "";

// Name of the shared team space. Change it only if you want to start a fresh, empty team.
export const TEAM_ID = "planning";

/* 
  PANIC MODE — API CONFIGURATION
  Paste your keys here to enable live features.
*/

const PANIC_CONFIG = {
  // --- FIREBASE CONFIG (For Realtime GPS Sharing) ---
  // Get this from Firebase Console > Project Settings
  firebase: {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
  },

  // --- GOOGLE MAPS KEY (Optional) ---
  // If you want to use Google Maps instead of Leaflet
  googleMapsKey: "YOUR_GOOGLE_MAPS_KEY",

  // --- BACKEND / SMS CONFIG ---
  // URL for your Node.js orchestration server
  backendUrl: "https://your-panic-server.herokuapp.com",
  
  // Enable live mode (set to true when keys are added)
  isLive: false 
};

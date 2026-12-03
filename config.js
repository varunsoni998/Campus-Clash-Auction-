// ─────────────────────────────────────────────────────────────
//  Auction settings
//
//  To control the auction from your PHONE while the laptop runs
//  the projector, paste your Firebase settings below (see SETUP.md).
//
//  Leave firebase as null to run Host + Projector as two windows
//  on the same laptop (no internet sync needed).
// ─────────────────────────────────────────────────────────────
window.AUCTION_CONFIG = {

  firebase: {
    apiKey: "AIzaSyDeYiqOuspl0nLn3vBZdiPSynJTdTMZSyA",
    authDomain: "campus-clash-auction.firebaseapp.com",
    databaseURL: "https://campus-clash-auction-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "campus-clash-auction",
    storageBucket: "campus-clash-auction.firebasestorage.app",
    messagingSenderId: "1080417785711",
    appId: "1:1080417785711:web:3be995d5dc67f8161c3a9a"
  },

  // Example of what it looks like once filled in:
  // firebase: {
  //   apiKey: "AIza...",
  //   authDomain: "my-auction.firebaseapp.com",
  //   databaseURL: "https://my-auction-default-rtdb.asia-southeast1.firebasedatabase.app",
  //   projectId: "my-auction",
  //   appId: "1:123456:web:abc123"
  // },

  // Change this to start a completely separate auction (letters and numbers only)
  room: "main"
};

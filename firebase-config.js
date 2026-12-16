/* Firebase web config for the "Yağız'dan" notes. These values are public by design;
   access is controlled by Firestore security rules. Leave apiKey empty to turn the feature off. */
window.BLOOM_FIREBASE_CONFIG = {
  fromName: 'Yağız',
  apiKey: 'AIzaSyD5XsHd8aFMUnDFEBBQxccqRj3954MsJEY',
  authDomain: 'dilara-bloom-8bb96.firebaseapp.com',
  projectId: 'dilara-bloom-8bb96',
  storageBucket: 'dilara-bloom-8bb96.firebasestorage.app',
  messagingSenderId: '1044563464816',
  appId: '1:1044563464816:web:25ea0ecd41e4e48770dab5',
  // Bloom's assistant: the address of the small server that holds the Claude key (see ai-worker/README.md).
  // Empty = no Assistant tab. The "AI assistant" workflow fills it in after it deploys the server.
  aiUrl: '',
};

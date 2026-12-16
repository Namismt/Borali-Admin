import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
const app = initializeApp({
  apiKey: 'AIzaSyCeIyFBX_WaMURmvnEGTdbFE7aH1lel-2s',
  authDomain: 'borali-admin.firebaseapp.com',
  projectId: 'borali-admin',
  storageBucket: 'borali-admin.firebasestorage.app',
  messagingSenderId: '611363552776',
  appId: '1:611363552776:web:4d7502337c42af7da0dbbd',
})
export const auth = getAuth(app)
export const db = getFirestore(app)

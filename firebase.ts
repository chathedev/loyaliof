import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyAFZm1SCiMX6ER4pFXeyHf78bP3EZrOfEg',
  authDomain: 'loyalioco.firebaseapp.com',
  projectId: 'loyalioco'
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

export default app;
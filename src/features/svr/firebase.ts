import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

// Separate Firebase project from the Diganta site. User ids stored by the
// free-time API belong to this project, so sign-in has to stay here.
const svrFirebaseConfig = {
  apiKey: 'AIzaSyAhyDoEuve05Cvc1gRN9CuYSW2KLC5FSVc',
  authDomain: 'free-time-checker-49662.firebaseapp.com',
  projectId: 'free-time-checker-49662',
  storageBucket: 'free-time-checker-49662.firebasestorage.app',
  messagingSenderId: '617938773975',
  appId: '1:617938773975:web:ad9f75b87fc62f07368d92',
  measurementId: 'G-NN47B8YGYW',
};

const svrApp = initializeApp(svrFirebaseConfig, 'svr');

export const svrAuth = getAuth(svrApp);
export const svrProvider = new GoogleAuthProvider();

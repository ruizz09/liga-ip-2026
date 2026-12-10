
// ===========================================
// LIGA IP MX 2026
// CONFIGURACIÓN DE FIREBASE
// ===========================================

// Importar los servicios de Firebase

import { initializeApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getFirestore } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { getAuth } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";


// Configuración de nuestro proyecto

const firebaseConfig = {
  apiKey: "AIzaSyAsZl_njt4glbm4V_5FnCRyqRPSvEarqJU",
  authDomain: "liga-ip-mx-2026.firebaseapp.com",
  projectId: "liga-ip-mx-2026",
  storageBucket: "liga-ip-mx-2026.firebasestorage.app",
  messagingSenderId: "417806330096",
  appId: "1:417806330096:web:273c2a4bd5b3766a6fba35"
};


// Inicializar Firebase

const app = initializeApp(firebaseConfig);


// Inicializar la base de datos

const db = getFirestore(app);


// Inicializar autenticación

const auth = getAuth(app);


// Exportar servicios para las demás páginas

const appAdmin = initializeApp(firebaseConfig, "administracion-liga-ip");
const authAdmin = getAuth(appAdmin);
const dbAdmin = getFirestore(appAdmin);

export { app, db, auth, appAdmin, dbAdmin, authAdmin };

console.log("Firebase inicializado - Liga IP MX 2026");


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
  apiKey: "AIzaSyDGQpqe80v1-tKuXG0A9ADytnMSXzX-Dt4",
  authDomain: "liga-ip-mx-2026-demo.firebaseapp.com",
  projectId: "liga-ip-mx-2026-demo",
  storageBucket: "liga-ip-mx-2026-demo.firebasestorage.app",
  messagingSenderId: "637985468709",
  appId: "1:637985468709:web:72b9e4eb47252fcd382acc"
};


// Inicializar Firebase

const app = initializeApp(firebaseConfig);


// Inicializar la base de datos

const db = getFirestore(app);


// Inicializar autenticación

const auth = getAuth(app);


// Exportar servicios para las demás páginas

const appAdmin = initializeApp(firebaseConfig, "administracion-liga-ip-demo");
const authAdmin = getAuth(appAdmin);
const dbAdmin = getFirestore(appAdmin);

export { app, db, auth, appAdmin, dbAdmin, authAdmin };

console.log("Firebase inicializado - Liga IP MX 2026 DEMO");

// Identificación visible en las páginas que importan esta configuración.
function avisoDemo() {
  if (document.getElementById('avisoDemo')) return;
  const b = document.createElement('div');
  b.id = 'avisoDemo';
  b.textContent = 'MODO DEMOSTRACIÓN · DATOS DE PRUEBA';
  b.style.cssText = 'background:#9a650e;color:white;text-align:center;padding:10px;font: bold 14px Arial,sans-serif;position:sticky;top:0;z-index:9999';
  document.body.prepend(b);
  document.title = 'DEMO | ' + document.title;
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avisoDemo); else avisoDemo();

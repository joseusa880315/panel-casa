// Configuración de Firebase para sincronizar Chat y Lista de compras entre dispositivos.
// 1) Ve a https://console.firebase.google.com/ y crea un proyecto (gratis).
// 2) Agrega una app Web y copia la configuración aquí.
// 3) En Build > Realtime Database, crea una base de datos.
// 4) En Reglas (Rules) pon temporalmente:
//    { "rules": { ".read": true, ".write": true } }
//    (para uso familiar; luego puedes restringirlas).
//
// Cuando pegues tu config real, la sincronización se activará automáticamente.

window.FIREBASE_CONFIG = {
  apiKey: "PEGA_AQUI_TU_API_KEY",
  authDomain: "PEGA_AQUI_TU_AUTH_DOMAIN",
  databaseURL: "PEGA_AQUI_TU_DATABASE_URL",
  projectId: "PEGA_AQUI_TU_PROJECT_ID",
  storageBucket: "PEGA_AQUI_TU_STORAGE_BUCKET",
  messagingSenderId: "PEGA_AQUI_TU_MESSAGING_SENDER_ID",
  appId: "PEGA_AQUI_TU_APP_ID"
};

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
  apiKey: "AIzaSyB6p7xGgocIcniBDb_xZ-4ssBK7DlGVi-Q",
  authDomain: "panel-casa-8387f.firebaseapp.com",
  databaseURL: "https://panel-casa-8387f-default-rtdb.firebaseio.com",
  projectId: "panel-casa-8387f",
  storageBucket: "panel-casa-8387f.firebasestorage.app",
  messagingSenderId: "260330601288",
  appId: "1:233809610284:web:532bd575a35e83deb93389",
  measurementId: "G-MW7Q9BE49Z"
};

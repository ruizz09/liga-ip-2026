
// ==========================================
// LIGA IP MX 2026
// VOTACION EXTRAORDINARIA
// CONEXION REAL CON FIREBASE
// ==========================================

import { db, auth } from "./firebase-config.js";

import {
    signInAnonymously,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    doc,
    getDocFromServer,
    onSnapshot,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


const $ = id => document.getElementById(id);


// ==========================================
// 1. CONFIGURACION DE LAS FINALES
// ==========================================

const finales = {

    liguilla: {

        nombre: "FINAL DE LIGUILLA",

        acento: "#e9c575",

        equipos: {

            1: {
                nombre: "MAQUINADO",
                logo: "assets/equipos/maquinado.webp"
            },

            2: {
                nombre: "CNC 3X",
                logo: "assets/equipos/cnc-3x.webp"
            }

        }

    },

    recopa: {

        nombre: "FINAL DE RECOPA",

        acento: "#b9d1e8",

        equipos: {

            1: {
                nombre: "COMAC",
                logo: "assets/equipos/comac.webp"
            },

            2: {
                nombre: "BOEING",
                logo: "assets/equipos/boeing.webp"
            }

        }

    }

};


// ==========================================
// 2. IDENTIFICAR COMPETENCIA
// ==========================================

const parametros = new URLSearchParams(
    window.location.search
);

const competencia = parametros.get("final");

const finalActual = Object.hasOwn(
    finales,
    competencia
) ? finales[competencia] : null;


// ==========================================
// 3. VARIABLES DE CONTROL
// ==========================================

let usuario = null;

let equipoSeleccionado = null;

let enviando = false;

let confirmado = false;

let participacionPrevia = false;

let votoExistente = false;

let estadoCompetencia = null;

let estadoDesempate = null;

let escuchas = [];

let versionSesion = 0;

let sincronizacion = {
    competencia: false,
    desempate: false,
    voto: false
};


// ==========================================
// 4. CONTROLAR PANTALLAS
// ==========================================

function mostrarPanel(panel) {

    [
        "panelEstado",
        "panelVotacion",
        "panelConfirmacion"

    ].forEach(id => {

        $(id).hidden = id !== panel;

    });

}


function mostrarEstado(
    icono,
    titulo,
    mensaje,
    reintentar = false
) {

    $("iconoEstado").textContent = icono;

    $("tituloEstado").textContent = titulo;

    $("mensajeEstado").textContent = mensaje;

    $("detalleError").textContent = "";

    $("btnReintentar").hidden = !reintentar;

    mostrarPanel("panelEstado");

}


// ==========================================
// 5. CONFIGURAR EQUIPOS
// ==========================================

function configurarEquipos() {

    $("nombreCompetencia").textContent =
        finalActual.nombre;

    document.documentElement.style.setProperty(
        "--acento",
        finalActual.acento
    );

    [1, 2].forEach(numero => {

        const equipo =
            finalActual.equipos[numero];

        $("nombreEquipo" + numero).textContent =
            equipo.nombre;

        $("logoEquipo" + numero).src =
            equipo.logo;

        $("logoEquipo" + numero).alt =
            equipo.nombre;

    });

}


// ==========================================
// 6. ACTUALIZAR TEXTOS DEL MODO REAL
// ==========================================

function configurarTextos() {

    $("estadoVotacion").textContent =
        "● VOTACIÓN EXTRAORDINARIA ABIERTA";

    $("btnConfirmar").textContent =
        "CONFIRMAR VOTO";

    $("btnReiniciar").hidden = true;

    document.querySelector(
        "#panelConfirmacion h2"
    ).textContent = "¡Voto registrado!";

    document.querySelector(
        "#panelConfirmacion .aviso"
    ).textContent =
        "Tu respuesta fue registrada correctamente. " +
        "No es necesario volver a participar.";

}


// ==========================================
// 7. VALIDAR DISPONIBILIDAD
// ==========================================

function puedeVotar() {

    return Boolean(

        usuario

        && auth.currentUser?.uid === usuario.uid

        && usuario.isAnonymous

        && participacionPrevia

        && !votoExistente

        && !confirmado

        && sincronizacion.competencia

        && sincronizacion.desempate

        && sincronizacion.voto

        && estadoCompetencia?.abierta === false

        && estadoDesempate?.habilitado === true

        && estadoDesempate?.abierta === true

        && estadoDesempate?.finalizada === false

    );

}


// ==========================================
// 8. MOSTRAR CONFIRMACION
// ==========================================

function mostrarConfirmacion() {

    confirmado = true;

    votoExistente = true;

    $("mensajeConfirmacion").textContent =
        "Gracias por contribuir a una evaluación " +
        "justa e imparcial de la Liga IP MX 2026.";

    $("btnReiniciar").hidden = true;

    mostrarPanel("panelConfirmacion");

    window.scrollTo(0, 0);

}


// ==========================================
// 9. ACTUALIZAR PANTALLA
// ==========================================

function actualizarPantalla() {

    if (enviando) return;


    // ESPERAR DATOS CONFIRMADOS POR FIREBASE

    if (

        !sincronizacion.competencia

        || !sincronizacion.desempate

        || !sincronizacion.voto

    ) {

        mostrarEstado(
            "⏳",
            "Verificando disponibilidad",
            "Consultando el estado de la votación."
        );

        return;

    }


    // SI YA PARTICIPO EN EL DESEMPATE

    if (votoExistente || confirmado) {

        mostrarConfirmacion();

        return;

    }


    // VALIDAR DOCUMENTOS

    if (!estadoCompetencia || !estadoDesempate) {

        mostrarEstado(
            "⚠️",
            "Competencia no disponible",
            "No se encontró la configuración de la final."
        );

        return;

    }


    // DESEMPATE FINALIZADO

    if (estadoDesempate.finalizada === true) {

        mostrarEstado(
            "🏁",
            "Desempate finalizado",
            "La votación extraordinaria ha concluido."
        );

        return;

    }


    // DESEMPATE NO HABILITADO

    if (estadoDesempate.habilitado !== true) {

        mostrarEstado(
            "🔒",
            "Desempate no disponible",
            "La votación extraordinaria todavía " +
            "no ha sido habilitada."
        );

        return;

    }


    // VOTACION NORMAL ABIERTA

    if (estadoCompetencia.abierta !== false) {

        mostrarEstado(
            "🔒",
            "Evaluación en curso",
            "La evaluación normal debe finalizar " +
            "antes del desempate."
        );

        return;

    }


    // VALIDAR PARTICIPACION ANTERIOR

    if (!participacionPrevia) {

        mostrarEstado(
            "⚠️",
            "Participación no registrada",
            "Solo pueden participar quienes completaron " +
            "la evaluación de esta final."
        );

        return;

    }


    // DESEMPATE CERRADO

    if (estadoDesempate.abierta !== true) {

        mostrarEstado(
            "🔒",
            "Desempate cerrado",
            "La votación todavía no está abierta. " +
            "Sigue las indicaciones del equipo IP."
        );

        return;

    }


    // DESEMPATE DISPONIBLE

    if (puedeVotar()) {

        $("equipo1").disabled = false;

        $("equipo2").disabled = false;

        $("btnConfirmar").disabled =
            equipoSeleccionado === null;

        $("btnConfirmar").textContent =
            "CONFIRMAR VOTO";

        $("avisoVotacion").textContent =
            equipoSeleccionado === null

                ? "Selecciona una sola idea. " +
                  "Tu respuesta será definitiva."

                : "Seleccionaste a " +
                  finalActual.equipos[
                      equipoSeleccionado
                  ].nombre +
                  ". Confirma para registrar tu voto.";

        mostrarPanel("panelVotacion");

    }

}


// ==========================================
// 10. SELECCIONAR EQUIPO
// ==========================================

function seleccionarEquipo(numero) {

    if (enviando || !puedeVotar()) return;

    if (![1, 2].includes(numero)) return;

    equipoSeleccionado = numero;

    [1, 2].forEach(id => {

        const boton = $("equipo" + id);

        const seleccionado = id === numero;

        boton.classList.toggle(
            "seleccionado",
            seleccionado
        );

        boton.setAttribute(
            "aria-pressed",
            String(seleccionado)
        );

    });

    actualizarPantalla();

}


// ==========================================
// 11. GUARDAR VOTO EXTRAORDINARIO
// ==========================================

async function confirmarSeleccion() {

    if (

        enviando

        || !puedeVotar()

        || ![1, 2].includes(equipoSeleccionado)

    ) return;


    const equipo = equipoSeleccionado;

    const uid = usuario.uid;

    const sesion = versionSesion;

    const nombre =
        finalActual.equipos[equipo].nombre;


    const aceptar = confirm(

        "¿Confirmas tu voto por " +

        nombre +

        "?\n\nEsta respuesta será definitiva."

    );


    if (!aceptar) return;


    enviando = true;

    $("btnConfirmar").disabled = true;

    $("equipo1").disabled = true;

    $("equipo2").disabled = true;

    $("btnConfirmar").textContent =
        "REGISTRANDO VOTO...";


    const documentoId = uid + "_" + competencia;


    const referenciaVoto = doc(
        db,
        "votosDesempate",
        documentoId
    );

    const referenciaEvaluacion = doc(
        db,
        "evaluaciones",
        documentoId
    );

    const referenciaDesempate = doc(
        db,
        "desempates",
        competencia
    );

    const referenciaCompetencia = doc(
        db,
        "competencias",
        competencia
    );


    try {

        await runTransaction(db, async transaccion => {

            if (auth.currentUser?.uid !== uid) {

                throw new Error(
                    "La identidad del evaluador cambió."
                );

            }


            // CONSULTAR TODOS LOS DOCUMENTOS

            const voto = await transaccion.get(
                referenciaVoto
            );

            const evaluacion = await transaccion.get(
                referenciaEvaluacion
            );

            const desempate = await transaccion.get(
                referenciaDesempate
            );

            const normal = await transaccion.get(
                referenciaCompetencia
            );


            // VALIDAR VOTO DUPLICADO

            if (voto.exists()) return;


            // VALIDAR PARTICIPACION ANTERIOR

            if (

                !evaluacion.exists()

                || evaluacion.data().uid !== uid

                || evaluacion.data().competencia !==
                    competencia

            ) {

                throw new Error(
                    "No existe una evaluación previa válida."
                );

            }


            // VALIDAR VOTACION NORMAL

            if (

                !normal.exists()

                || normal.data().abierta !== false

            ) {

                throw new Error(
                    "La votación normal no está cerrada."
                );

            }


            // VALIDAR DESEMPATE

            if (!desempate.exists()) {

                throw new Error(
                    "El desempate no existe."
                );

            }

            const datos = desempate.data();


            if (

                datos.habilitado !== true

                || datos.abierta !== true

                || datos.finalizada !== false

            ) {

                throw new Error(
                    "El desempate no está disponible."
                );

            }


            // REGISTRAR RESPUESTA DEFINITIVA

            transaccion.set(

                referenciaVoto,

                {

                    uid: uid,

                    competencia: competencia,

                    equipoSeleccionado: equipo,

                    fechaRegistro: serverTimestamp()

                }

            );

        });


        if (sesion !== versionSesion) return;

        enviando = false;

        mostrarConfirmacion();


    } catch (error) {

        if (sesion !== versionSesion) return;

        enviando = false;

        console.error(error);


        // COMPROBAR SI EL VOTO YA FUE REGISTRADO

        try {

            const voto = await getDocFromServer(
                referenciaVoto
            );

            if (sesion !== versionSesion) return;

            if (voto.exists()) {

                mostrarConfirmacion();

                return;

            }

        } catch (errorConsulta) {

            console.error(errorConsulta);

        }


        if (sesion !== versionSesion) return;

        mostrarEstado(

            "⚠️",

            "No se pudo confirmar el voto",

            "Verifica tu conexión o la disponibilidad " +
            "del desempate e intenta nuevamente.",

            true

        );

        $("detalleError").textContent =
            error.message;

    }

}


// ==========================================
// 12. DETENER CONEXIONES ANTERIORES
// ==========================================

function detenerEscuchas() {

    escuchas.forEach(cancelar => cancelar());

    escuchas = [];

}


// ==========================================
// 13. CONSULTAR FIREBASE
// ==========================================

async function conectarEvaluador(
    usuarioActual,
    sesion
) {

    usuario = usuarioActual;

    const uid = usuario.uid;

    const documentoId = uid + "_" + competencia;


    const evaluacion = await getDocFromServer(

        doc(db, "evaluaciones", documentoId)

    );


    if (sesion !== versionSesion) return;


    participacionPrevia =

        evaluacion.exists()

        && evaluacion.data().uid === uid

        && evaluacion.data().competencia ===
            competencia;


    const opciones = {

        includeMetadataChanges: true

    };


    function escuchar(referencia, clave, asignar) {

        escuchas.push(

            onSnapshot(

                referencia,

                opciones,

                snapshot => {

                    if (sesion !== versionSesion) return;

                    sincronizacion[clave] =

                        !snapshot.metadata.fromCache

                        && !snapshot.metadata.hasPendingWrites;

                    asignar(snapshot);

                    actualizarPantalla();

                },

                error => {

                    if (sesion !== versionSesion) return;

                    sincronizacion[clave] = false;

                    console.error(error);

                    mostrarEstado(

                        "⚠️",

                        "Error de conexión",

                        "No fue posible consultar Firebase.",

                        true

                    );

                }

            )

        );

    }


    // ESCUCHAR VOTACION NORMAL

    escuchar(

        doc(db, "competencias", competencia),

        "competencia",

        snapshot => {

            estadoCompetencia = snapshot.exists()

                ? snapshot.data()

                : null;

        }

    );


    // ESCUCHAR DESEMPATE

    escuchar(

        doc(db, "desempates", competencia),

        "desempate",

        snapshot => {

            estadoDesempate = snapshot.exists()

                ? snapshot.data()

                : null;

        }

    );


    // ESCUCHAR VOTO PERSONAL

    escuchar(

        doc(db, "votosDesempate", documentoId),

        "voto",

        snapshot => {

            votoExistente = snapshot.exists();

        }

    );

}


// ==========================================
// 14. AUTENTICACION ANONIMA
// ==========================================

async function inicializarDesempate() {

    if (!finalActual) {

        mostrarEstado(

            "⚽",

            "Selecciona una competencia",

            "No se encontró una final válida."

        );

        return;

    }


    configurarEquipos();

    configurarTextos();


    mostrarEstado(

        "⏳",

        "Verificando identidad",

        "Conectando con Firebase..."

    );


    try {

        await auth.authStateReady();


        if (!auth.currentUser) {

            await signInAnonymously(auth);

        }


        onAuthStateChanged(

            auth,

            async usuarioActual => {

                const sesion = ++versionSesion;

                detenerEscuchas();

                usuario = null;

                participacionPrevia = false;

                votoExistente = false;

                confirmado = false;

                enviando = false;

                equipoSeleccionado = null;

                estadoCompetencia = null;

                estadoDesempate = null;

                sincronizacion = {

                    competencia: false,

                    desempate: false,

                    voto: false

                };


                [1, 2].forEach(numero => {

                    $("equipo" + numero)
                        .classList.remove("seleccionado");

                    $("equipo" + numero)
                        .setAttribute("aria-pressed", "false");

                });


                if (!usuarioActual?.isAnonymous) {

                    mostrarEstado(

                        "🔒",

                        "Acceso para evaluadores",

                        "Utiliza la misma sesión anónima " +
                        "con la que evaluaste las ideas.",

                        true

                    );

                    return;

                }


                mostrarEstado(

                    "⏳",

                    "Verificando participación",

                    "Consultando tu evaluación anterior."

                );


                try {

                    await conectarEvaluador(
                        usuarioActual,
                        sesion
                    );

                } catch (error) {

                    if (sesion !== versionSesion) return;

                    console.error(error);

                    mostrarEstado(

                        "⚠️",

                        "Error de verificación",

                        "No se pudo verificar tu participación.",

                        true

                    );

                }

            }

        );


    } catch (error) {

        console.error(error);

        mostrarEstado(

            "⚠️",

            "Error de conexión",

            "No se pudo establecer conexión con Firebase.",

            true

        );

    }

}


// ==========================================
// 15. EVENTOS
// ==========================================

$("equipo1").addEventListener(

    "click",

    () => seleccionarEquipo(1)

);

$("equipo2").addEventListener(

    "click",

    () => seleccionarEquipo(2)

);

$("btnConfirmar").addEventListener(

    "click",

    confirmarSeleccion

);

$("btnReintentar").addEventListener(

    "click",

    () => window.location.reload()

);


// ==========================================
// 16. INICIAR
// ==========================================

inicializarDesempate();

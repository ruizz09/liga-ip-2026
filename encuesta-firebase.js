
// ==========================================
// LIGA IP MX 2026
// CONEXION DE ENCUESTAS CON FIREBASE
// ==========================================

import { db, auth } from "./firebase-config.js";

import {
    signInAnonymously,
    setPersistence,
    browserLocalPersistence
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    doc,
    getDocFromServer,
    runTransaction,
    serverTimestamp,
    onSnapshot
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// ==========================================
// 1. IDENTIFICAR AL EVALUADOR
// ==========================================

async function identificarEvaluador() {

    await auth.authStateReady();

    if (
        auth.currentUser &&
        !auth.currentUser.isAnonymous
    ) {
        throw new Error(
            "Utiliza otro perfil del navegador para evaluar."
        );
    }

    await setPersistence(
        auth,
        browserLocalPersistence
    );

    let usuario = auth.currentUser;

    if (!usuario) {

        const credencial =
            await signInAnonymously(auth);

        usuario = credencial.user;

    }

    return usuario;
}


// ==========================================
// 2. REGISTRAR AL EVALUADOR
// ==========================================

async function registrarEvaluador(uid) {

    const referencia = doc(
        db,
        "evaluadores",
        uid
    );

    await runTransaction(db, async transaccion => {

        const registro =
            await transaccion.get(referencia);

        if (!registro.exists()) {

            transaccion.set(referencia, {
                fechaRegistro: serverTimestamp()
            });

        }

    });
}


// ==========================================
// 3. VALIDAR COMPETENCIA
// ==========================================

function validarCompetencia(competencia) {

    if (
        competencia !== "liguilla" &&
        competencia !== "recopa"
    ) {
        throw new Error(
            "Competencia no valida."
        );
    }
}


// ==========================================
// 4. CONSULTAR COMPETENCIA
// ==========================================

async function consultarCompetencia(competencia) {

    validarCompetencia(competencia);

    const referencia = doc(
        db,
        "competencias",
        competencia
    );

    const documento =
        await getDocFromServer(referencia);

    if (!documento.exists()) {

        throw new Error(
            "No se encontro la competencia."
        );

    }

    return documento.data();
}


// ==========================================
// 5. COMPROBAR VOTO PREVIO
// ==========================================

async function yaEvaluo(uid, competencia) {

    validarCompetencia(competencia);

    const referencia = doc(
        db,
        "evaluaciones",
        uid + "_" + competencia
    );

    const documento =
        await getDocFromServer(referencia);

    return documento.exists();
}


// ==========================================
// 6. PREPARAR LA ENCUESTA
// ==========================================

async function prepararEncuesta(competencia) {

    validarCompetencia(competencia);

    const usuario =
        await identificarEvaluador();

    const estado =
        await consultarCompetencia(competencia);

    await registrarEvaluador(usuario.uid);

    const evaluacionExistente = await yaEvaluo(
        usuario.uid,
        competencia
    );

    return {

        uid: usuario.uid,

        abierta: estado.abierta === true,

        yaEvaluo: evaluacionExistente,

        equipo1: estado.equipo1,

        equipo2: estado.equipo2

    };
}


// ==========================================
// 7. ESCUCHAR EL ESTADO DE LA VOTACION
// ==========================================

function escucharCompetencia(
    competencia,
    alCambiar,
    alError
) {

    validarCompetencia(competencia);

    const referencia = doc(
        db,
        "competencias",
        competencia
    );

    return onSnapshot(

        referencia,

        documento => {

            if (documento.exists()) {

                alCambiar(documento.data());

            } else {

                alError(
                    new Error("Competencia no encontrada.")
                );

            }

        },

        alError

    );
}


// ==========================================
// 8. VALIDAR RESPUESTAS
// ==========================================

function validarRespuestas(respuestas) {

    if (
        !Array.isArray(respuestas) ||
        respuestas.length !== 5
    ) {
        return false;
    }

    const metricos = [
        "S", "Q", "C", "D", "P", "I"
    ];

    for (let indice = 0; indice < 5; indice++) {

        const valor = respuestas[indice];

        if (indice === 1) {

            if (
                !Array.isArray(valor) ||
                valor.length > 6 ||
                new Set(valor).size !== valor.length ||
                !valor.every(
                    indicador => metricos.includes(indicador)
                )
            ) {
                return false;
            }

        } else {

            if (
                !Number.isInteger(valor) ||
                valor < 1 ||
                valor > 5
            ) {
                return false;
            }

        }

    }

    return true;
}


// ==========================================
// 9. CONVERTIR RESPUESTAS A FORMATO FIRESTORE
// ==========================================

function convertirRespuestas(respuestas) {

    return {

        p1: respuestas[0],

        p2: [...respuestas[1]],

        p3: respuestas[2],

        p4: respuestas[3],

        p5: respuestas[4]

    };
}


// ==========================================
// 10. GUARDAR EVALUACION COMPLETA
// ==========================================

async function guardarEvaluacion(
    competencia,
    respuestasEquipo1,
    respuestasEquipo2
) {

    validarCompetencia(competencia);

    if (
        !validarRespuestas(respuestasEquipo1) ||
        !validarRespuestas(respuestasEquipo2)
    ) {
        throw new Error(
            "Las respuestas estan incompletas o no son validas."
        );
    }

    const equipo1 =
        convertirRespuestas(respuestasEquipo1);

    const equipo2 =
        convertirRespuestas(respuestasEquipo2);

    const usuario =
        await identificarEvaluador();

    await registrarEvaluador(usuario.uid);

    const referenciaCompetencia = doc(
        db,
        "competencias",
        competencia
    );

    const referenciaEvaluacion = doc(
        db,
        "evaluaciones",
        usuario.uid + "_" + competencia
    );

    await runTransaction(db, async transaccion => {

        const evaluacion =
            await transaccion.get(referenciaEvaluacion);

        const estado =
            await transaccion.get(referenciaCompetencia);

        if (evaluacion.exists()) {

            throw new Error(
                "Ya registraste una evaluacion en esta final."
            );

        }

        if (
            !estado.exists() ||
            estado.data().abierta !== true
        ) {

            throw new Error(
                "La votacion se encuentra cerrada."
            );

        }

        transaccion.set(referenciaEvaluacion, {

            uid: usuario.uid,

            competencia: competencia,

            respuestasEquipo1: equipo1,

            respuestasEquipo2: equipo2,

            fechaRegistro: serverTimestamp()

        });

    });

    return {

        exitoso: true,

        competencia: competencia,

        uid: usuario.uid

    };
}


// ==========================================
// 11. EXPORTAR FUNCIONES
// ==========================================

export {

    prepararEncuesta,

    guardarEvaluacion,

    consultarCompetencia,

    escucharCompetencia,

    yaEvaluo

};

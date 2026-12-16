
// ==========================================
// LIGA IP MX 2026
// CENTRO DE CONTROL ADMINISTRATIVO
// VERSION CON CONTROL DE DESEMPATE
// ==========================================

const UID_ADMIN = "MkC5kmR2SNdVT0YbnNrNdsVidNl2";
const VERSION_FIREBASE = "13.4.0";

const $ = id => document.getElementById(id);

const competencias = ["liguilla", "recopa"];

const nombresEquipos = {
    liguilla: ["Maquinado", "CNC 3X"],
    recopa: ["COMAC", "Boeing"]
};


// ==========================================
// 1. VARIABLES GENERALES
// ==========================================

let db;
let auth;
let serviciosAuth;
let serviciosFirestore;

let administradorActivo = false;
let escuchas = [];

let evaluadores = [];
let evaluaciones = [];

let evaluadoresListos = false;
let evaluacionesListas = false;

let estados = {
    liguilla: null,
    recopa: null
};

let conexion = {
    liguilla: false,
    recopa: false,
    evaluadores: false,
    evaluaciones: false
};

let operaciones = {
    liguilla: false,
    recopa: false
};


// VARIABLES DE DESEMPATE

let dtEstados = {};
let dtListo = {};
let dtVotos = [];
let dtVotosListos = false;
let dtOcupado = {};
let dtRevision = 0;


// ==========================================
// 2. MENSAJES
// ==========================================

function mensajeLogin(texto, error = false) {

    $("mensajeLogin").textContent = texto;

    $("mensajeLogin").classList.toggle(
        "error", error
    );

}

function mensajeAdmin(texto, error = false) {

    $("mensajeAdmin").textContent = texto;

    $("mensajeAdmin").classList.toggle(
        "error", error
    );

}


// ==========================================
// 3. VALIDAR ADMINISTRADOR
// ==========================================

async function validarAdministrador(usuario) {

    if (!usuario || usuario.uid !== UID_ADMIN) {
        return false;
    }

    const token = await usuario.getIdTokenResult();

    return token.signInProvider === "password";

}


// ==========================================
// 4. INICIAR SESION
// ==========================================

async function iniciarSesion(evento) {

    evento.preventDefault();

    const correo = $("correo").value.trim();

    const contrasena = $("contrasena").value;

    $("btnLogin").disabled = true;

    mensajeLogin("Verificando credenciales...");

    try {

        await serviciosAuth.setPersistence(
            auth,
            serviciosAuth.browserLocalPersistence
        );

        const credencial =
            await serviciosAuth.signInWithEmailAndPassword(
                auth,
                correo,
                contrasena
            );

        $("contrasena").value = "";

        if (!await validarAdministrador(credencial.user)) {

            await serviciosAuth.signOut(auth);

            throw new Error(
                "Esta cuenta no tiene permisos de administrador."
            );

        }

        await mostrarPanel();

    } catch (error) {

        console.error(error);

        let mensaje = error.message;

        if ([
            "auth/invalid-credential",
            "auth/wrong-password",
            "auth/user-not-found"
        ].includes(error.code)) {

            mensaje = "Correo o contraseña incorrectos.";

        }

        if (error.code === "auth/too-many-requests") {

            mensaje = "Demasiados intentos. Intenta más tarde.";

        }

        mensajeLogin(mensaje, true);

    } finally {

        $("btnLogin").disabled = false;

    }

}


// ==========================================
// 5. CERRAR SESION
// ==========================================

async function cerrarSesion() {

    try {

        detenerEscuchas();

        await serviciosAuth.signOut(auth);

        administradorActivo = false;

        $("panelAdmin").hidden = true;

        $("seccionLogin").hidden = false;

        $("formLogin").reset();

        $("btnLogin").disabled = false;

        mensajeLogin("Sesión cerrada correctamente.");

    } catch (error) {

        mensajeAdmin(error.message, true);

    }

}


// ==========================================
// 6. MOSTRAR PANEL ADMINISTRATIVO
// ==========================================

async function mostrarPanel() {

    if (!await validarAdministrador(auth.currentUser)) {

        throw new Error("Acceso no autorizado.");

    }

    detenerEscuchas();

    administradorActivo = true;

    $("seccionLogin").hidden = true;

    $("panelAdmin").hidden = false;

    mensajeAdmin("Centro de control conectado.");

    iniciarEscuchas();

    iniciarDesempates();

}


// ==========================================
// 7. DETENER CONSULTAS
// ==========================================

function detenerEscuchas() {

    administradorActivo = false;

    dtRevision++;

    escuchas.forEach(cancelar => {

        try {

            cancelar();

        } catch (error) {

            console.error(error);

        }

    });

    escuchas = [];

    evaluadores = [];
    evaluaciones = [];

    evaluadoresListos = false;
    evaluacionesListas = false;

    estados = {
        liguilla: null,
        recopa: null
    };

    conexion = {
        liguilla: false,
        recopa: false,
        evaluadores: false,
        evaluaciones: false
    };

    operaciones = {
        liguilla: false,
        recopa: false
    };

    dtEstados = {};
    dtListo = {};
    dtVotos = [];
    dtVotosListos = false;
    dtOcupado = {};

    actualizarInterfaz();

}


// ==========================================
// 8. ESTADO DE CONEXION
// ==========================================

function actualizarConexion() {

    const conectado =
        Object.values(conexion).every(Boolean);

    $("estadoConexion").textContent = conectado

        ? "● Datos sincronizados con Firebase"

        : "● Sincronizando o sin conexión";

    $("estadoConexion").style.color = conectado

        ? "#45c98b"

        : "#e9c575";

}


function errorEscucha(clave, error) {

    if (!administradorActivo) return;

    conexion[clave] = false;

    if (clave === "evaluadores") {
        evaluadoresListos = false;
    }

    if (clave === "evaluaciones") {
        evaluacionesListas = false;
    }

    actualizarInterfaz();

    mensajeAdmin(
        "Error al consultar " + clave + ": " +
        error.message,
        true
    );

    console.error(error);

}


// ==========================================
// 9. ESCUCHAR FIREBASE EN TIEMPO REAL
// ==========================================

function iniciarEscuchas() {

    const {
        doc,
        collection,
        onSnapshot
    } = serviciosFirestore;

    const revision = dtRevision;

    const opciones = {
        includeMetadataChanges: true
    };


    // ESCUCHAR COMPETENCIAS

    competencias.forEach(id => {

        escuchas.push(

            onSnapshot(

                doc(db, "competencias", id),

                opciones,

                documento => {

                    if (
                        !administradorActivo ||
                        revision !== dtRevision
                    ) return;

                    conexion[id] =
                        !documento.metadata.fromCache &&
                        !documento.metadata.hasPendingWrites;

                    estados[id] = documento.exists()

                        ? documento.data()

                        : null;

                    actualizarInterfaz();

                },

                error => errorEscucha(id, error)

            )

        );

    });


    // ESCUCHAR EVALUADORES

    escuchas.push(

        onSnapshot(

            collection(db, "evaluadores"),

            opciones,

            documentos => {

                if (
                    !administradorActivo ||
                    revision !== dtRevision
                ) return;

                conexion.evaluadores =
                    !documentos.metadata.fromCache &&
                    !documentos.metadata.hasPendingWrites;

                evaluadores = documentos.docs.map(
                    documento => documento.id
                );

                evaluadoresListos = true;

                actualizarInterfaz();

            },

            error => errorEscucha(
                "evaluadores", error
            )

        )

    );


    // ESCUCHAR EVALUACIONES

    escuchas.push(

        onSnapshot(

            collection(db, "evaluaciones"),

            opciones,

            documentos => {

                if (
                    !administradorActivo ||
                    revision !== dtRevision
                ) return;

                conexion.evaluaciones =
                    !documentos.metadata.fromCache &&
                    !documentos.metadata.hasPendingWrites;

                evaluaciones = documentos.docs.map(

                    documento => ({
                        ...documento.data(),
                        id: documento.id
                    })

                );

                evaluacionesListas = true;

                actualizarInterfaz();

            },

            error => errorEscucha(
                "evaluaciones", error
            )

        )

    );

}


// ==========================================
// 10. CALCULAR PARTICIPACION
// ==========================================

function calcularParticipacion() {

    const registrados = new Set(evaluadores);

    const liguilla = new Set();

    const recopa = new Set();

    evaluaciones.forEach(evaluacion => {

        if (typeof evaluacion.uid !== "string") return;

        if (
            evaluacion.id !==
            evaluacion.uid + "_" + evaluacion.competencia
        ) return;

        if (!registrados.has(evaluacion.uid)) return;

        if (evaluacion.competencia === "liguilla") {

            liguilla.add(evaluacion.uid);

        }

        if (evaluacion.competencia === "recopa") {

            recopa.add(evaluacion.uid);

        }

    });

    const ambas = [...liguilla].filter(
        uid => recopa.has(uid)
    );

    return {

        total: registrados.size,

        liguilla: liguilla.size,

        recopa: recopa.size,

        ambas: ambas.length,

        soloLiguilla:
            liguilla.size - ambas.length,

        soloRecopa:
            recopa.size - ambas.length,

        ninguna:
            registrados.size -
            (
                liguilla.size +
                recopa.size -
                ambas.length
            )

    };

}


// ==========================================
// 11. ACTUALIZAR INTERFAZ GENERAL
// ==========================================

function actualizarInterfaz() {

    actualizarConexion();

    actualizarEstadoFinal("liguilla");

    actualizarEstadoFinal("recopa");

    renderDesempates();
    actualizarExportacion();


    if (!evaluadoresListos || !evaluacionesListas) {

        [

            "totalEvaluadores",
            "totalLiguilla",
            "totalRecopa",
            "totalCompletadas"

        ].forEach(id => {

            $(id).textContent = "—";

        });

        competencias.forEach(id => {

            $("contador-" + id).textContent = "—";

            $("pendientes-" + id).textContent = "—";

            $("avance-" + id).style.width = "0%";

        });

        $("resumenParticipacion").textContent =
            "Consultando información...";

        return;

    }


    const datos = calcularParticipacion();

    $("totalEvaluadores").textContent = datos.total;

    $("totalLiguilla").textContent = datos.liguilla;

    $("totalRecopa").textContent = datos.recopa;

    $("totalCompletadas").textContent = datos.ambas;

    actualizarParticipacion(
        "liguilla",
        datos.liguilla,
        datos.total
    );

    actualizarParticipacion(
        "recopa",
        datos.recopa,
        datos.total
    );


    const resumen = [

        datos.ambas +
        " evaluador(es) completaron ambas finales.",

        datos.soloLiguilla +
        " solamente Liguilla.",

        datos.soloRecopa +
        " solamente Recopa.",

        datos.ninguna +
        " todavía no completan ninguna final."

    ];

    if (!conexion.evaluadores || !conexion.evaluaciones) {

        resumen.push(
            "Información pendiente de sincronizar."
        );

    }

    $("resumenParticipacion").textContent =
        resumen.join(" ");

}


// ==========================================
// 12. CONTADORES Y BARRAS
// ==========================================

function actualizarParticipacion(
    competencia,
    recibidas,
    total
) {

    $("contador-" + competencia).textContent =
        recibidas + " / " + total;

    $("pendientes-" + competencia).textContent =
        Math.max(0, total - recibidas);

    const porcentaje = total > 0

        ? recibidas / total * 100

        : 0;

    $("avance-" + competencia).style.width =
        Math.min(100, porcentaje) + "%";

}


// ==========================================
// 13. ESTADO DE CADA FINAL
// ==========================================

function actualizarEstadoFinal(competencia) {

    const datos = estados[competencia];

    const etiqueta = $("estado-" + competencia);

    const boton = $("btn-" + competencia);

    if (!datos) {

        etiqueta.textContent = "SIN INFORMACIÓN";

        etiqueta.className = "estado";

        boton.disabled = true;

        return;

    }

    const abierta = datos.abierta === true;

    etiqueta.textContent = abierta

        ? "ABIERTA"

        : "CERRADA";

    etiqueta.className = abierta

        ? "estado estado-abierta"

        : "estado estado-cerrada";

    boton.textContent = abierta

        ? "CERRAR VOTACIÓN"

        : "ABRIR VOTACIÓN";

    boton.className = abierta

        ? "btn-rojo"

        : "btn-verde";


    const desempateHabilitado =
        dtEstados[competencia]?.habilitado === true;

    boton.disabled =

        !administradorActivo ||

        !conexion[competencia] ||

        operaciones[competencia] ||

        !!dtOcupado[competencia] ||

        (!abierta && desempateHabilitado);

    if (!abierta && desempateHabilitado) {

        boton.textContent =
            "VOTACIÓN NORMAL FINALIZADA";

    }

}


// ==========================================
// 14. ABRIR O CERRAR VOTACIONES
// ==========================================

async function cambiarEstado(competencia) {

    if (

        !administradorActivo ||

        !conexion[competencia] ||

        operaciones[competencia] ||

        dtOcupado[competencia]

    ) return;

    const datos = estados[competencia];

    if (!datos) return;

    const nuevaApertura = datos.abierta !== true;

    const nombre = competencia === "liguilla"

        ? "Liguilla"

        : "Recopa";

    if (
        nuevaApertura &&
        dtEstados[competencia]?.habilitado
    ) {

        mensajeAdmin(
            "No puedes reabrir una final con desempate habilitado.",
            true
        );

        return;

    }

    const accion = nuevaApertura ? "abrir" : "cerrar";

    if (!confirm(

        "¿Deseas " + accion +
        " la votación de " + nombre + "?"

    )) return;


    operaciones[competencia] = true;

    actualizarInterfaz();

    try {

        if (!await validarAdministrador(auth.currentUser)) {

            throw new Error(
                "Sesión administrativa no autorizada."
            );

        }

        const {
            doc,
            runTransaction
        } = serviciosFirestore;

        const referencia = doc(
            db, "competencias", competencia
        );

        const refDesempate = doc(
            db, "desempates", competencia
        );


        await runTransaction(db, async transaccion => {

            const documento =
                await transaccion.get(referencia);

            const desempate =
                await transaccion.get(refDesempate);

            if (!documento.exists()) {

                throw new Error(
                    "La competencia no existe."
                );

            }

            if (
                documento.data().abierta !== datos.abierta
            ) {

                throw new Error(
                    "El estado cambió. Intenta nuevamente."
                );

            }

            if (
                nuevaApertura &&
                desempate.exists() &&
                desempate.data().habilitado === true
            ) {

                throw new Error(
                    "El desempate ya está habilitado."
                );

            }

            transaccion.update(referencia, {

                abierta: nuevaApertura,

                mostrarResultados: false

            });

        });

        mensajeAdmin(

            "Votación de " + nombre +

            (
                nuevaApertura

                    ? " abierta correctamente."

                    : " cerrada correctamente."
            )

        );

    } catch (error) {

        console.error(error);

        mensajeAdmin(

            "No se pudo modificar la votación: " +
            error.message,

            true

        );

    } finally {

        operaciones[competencia] = false;

        actualizarInterfaz();

    }

}


// ==========================================
// 15. VALIDAR RESPUESTAS
// ==========================================

function dtRespuesta(r) {

    if (!r || typeof r !== "object") return false;

    const claves = Object.keys(r);

    if (
        claves.length !== 5 ||
        !["p1", "p2", "p3", "p4", "p5"].every(
            k => Object.hasOwn(r, k)
        )
    ) return false;


    return (

        [r.p1, r.p3, r.p4, r.p5].every(

            x => Number.isInteger(x) &&
                x >= 1 && x <= 5

        )

        && Array.isArray(r.p2)

        && r.p2.length <= 6

        && new Set(r.p2).size === r.p2.length

        && r.p2.every(

            x => ["S", "Q", "C", "D", "P", "I"]
                .includes(x)

        )

    );

}


// ==========================================
// 16. METODOLOGIA OFICIAL DE PUNTUACION
// ==========================================

function dtPuntos(r) {

    const escalaSQCDPI = [
        1, 2, 3, 4, 4, 5, 5
    ];

    return [

        r.p1,

        escalaSQCDPI[r.p2.length],

        r.p3,

        r.p4,

        r.p5

    ];

}


// ==========================================
// 17. CALCULAR RESULTADOS Y DESEMPATES
// ==========================================

function dtCalcular(

    id,

    registros = evaluadores,

    respuestas = evaluaciones,

    votos = dtVotos

) {

    const registrados = new Set(registros);

    const elegibles = new Set();

    const a = [0, 0, 0, 0, 0];

    const b = [0, 0, 0, 0, 0];

    let invalidos = 0;


    for (const e of respuestas) {

        if (e.competencia !== id) continue;

        if (

            !registrados.has(e.uid) ||

            e.id !== e.uid + "_" + id ||

            elegibles.has(e.uid) ||

            !dtRespuesta(e.respuestasEquipo1) ||

            !dtRespuesta(e.respuestasEquipo2)

        ) {

            invalidos++;

            continue;

        }

        elegibles.add(e.uid);

        dtPuntos(e.respuestasEquipo1).forEach(

            (x, i) => a[i] += x

        );

        dtPuntos(e.respuestasEquipo2).forEach(

            (x, i) => b[i] += x

        );

    }


    const suma = x => x.reduce(

        (s, v) => s + v, 0

    );

    const ta = suma(a);

    const tb = suma(b);

    const n = elegibles.size;


    let ganador = null;

    let motivo = "Sin evaluaciones";

    let empate = false;


    if (n > 0) {

        const criterios = [

            [
                ta,
                tb,
                "Calificación general"
            ],

            [
                a[2],
                b[2],
                "Rentabilidad"
            ],

            [
                a[1],
                b[1],
                "Impacto SQCDPI"
            ],

            [
                a[3],
                b[3],
                "Innovación y creatividad"
            ]

        ];


        const diferencia = criterios.find(

            ([x, y]) => x !== y

        );


        if (diferencia) {

            ganador = diferencia[0] > diferencia[1]

                ? 0

                : 1;

            motivo = diferencia[2];

        } else {

            empate = true;

            motivo =
                "Empate en todos los criterios automáticos";

        }

    }


    // CONTAR VOTOS EXTRAORDINARIOS

    const conteo = [0, 0];

    const usados = new Set();


    for (const v of votos) {

        if (v.competencia !== id) continue;

        if (

            !elegibles.has(v.uid) ||

            v.id !== v.uid + "_" + id ||

            usados.has(v.uid) ||

            ![1, 2].includes(v.equipoSeleccionado)

        ) {

            invalidos++;

            continue;

        }

        usados.add(v.uid);

        conteo[v.equipoSeleccionado - 1]++;

    }


    return {

        n,

        ta,

        tb,

        ganador,

        motivo,

        empate,

        conteo,

        invalidos,

        recibidos: usados.size

    };

}


// ==========================================
// 18. DISPONIBILIDAD DEL DESEMPATE
// ==========================================

function dtDisponible(id) {

    return (

        administradorActivo &&

        conexion[id] &&

        conexion.evaluadores &&

        conexion.evaluaciones &&

        dtListo[id] &&

        dtVotosListos &&

        estados[id] &&

        dtEstados[id]

    );

}


// ==========================================
// 19. MOSTRAR CONTROL DE DESEMPATES
// ==========================================

function renderDesempates() {

    for (const id of competencias) {

        const boton = $("dt-boton-" + id);

        const link = $("dt-link-" + id);

        if (!boton || !link) continue;

        boton.disabled = true;

        boton.textContent = "ACTIVAR DESEMPATE";

        boton.className = "btn-dorado";

        link.hidden = true;


        for (const campo of [

            "a",
            "b",
            "conteo",
            "motivo",
            "votos"

        ]) {

            $("dt-" + campo + "-" + id).textContent =
                "—";

        }


        const etiqueta = $("dt-estado-" + id);


        if (!dtDisponible(id)) {

            etiqueta.textContent =
                "Sincronizando o sin acceso";

            continue;

        }


        const d = dtEstados[id];

        const c = estados[id];

        const r = dtCalcular(id);

        const nombres = nombresEquipos[id];


        $("dt-a-" + id).textContent = r.n

            ? (r.ta / r.n / 25 * 100).toFixed(1) + "%"

            : "—";


        $("dt-b-" + id).textContent = r.n

            ? (r.tb / r.n / 25 * 100).toFixed(1) + "%"

            : "—";


        $("dt-conteo-" + id).textContent =
            `${r.recibidos} / ${r.n}`;


        $("dt-votos-" + id).textContent = d.habilitado

            ? `${nombres[0]}: ${r.conteo[0]} · ` +
              `${nombres[1]}: ${r.conteo[1]} · ` +
              `Pendientes: ${Math.max(0, r.n-r.recibidos)}`

            : "Sin desempate activo";


        $("dt-motivo-" + id).textContent = r.motivo;


        // REGISTROS INCONSISTENTES

        if (r.invalidos) {

            etiqueta.textContent =
                "Registros inconsistentes: revisar antes de continuar";

            continue;

        }


        // VOTACION NORMAL ABIERTA

        if (c.abierta) {

            etiqueta.textContent =
                "Cierra primero la votación normal";

            continue;

        }


        // DESEMPATE FINALIZADO

        if (d.finalizada) {

            etiqueta.textContent =
                "Desempate finalizado";

            if (

                !r.recibidos ||

                r.conteo[0] === r.conteo[1]

            ) {

                $("dt-motivo-" + id).textContent =

                    "Sin ganador automático. " +

                    "Requiere resolución documentada " +

                    "por ahorro anual validado comparable " +

                    "o jurado.";

            } else {

                const ganador = r.conteo[0] > r.conteo[1]

                    ? 0

                    : 1;

                $("dt-motivo-" + id).textContent =

                    "Ganador por voto extraordinario: " +

                    nombres[ganador];

            }

            boton.textContent =
                "DESEMPATE FINALIZADO";

            continue;

        }


        // DESEMPATE ABIERTO

        if (d.abierta && d.habilitado) {

            etiqueta.textContent =
                "Votación extraordinaria abierta";

            link.hidden = false;

            boton.textContent =
                "FINALIZAR DESEMPATE";

            boton.className = "btn-rojo";

            boton.disabled =

                !!dtOcupado[id] ||

                !!operaciones[id] ||

                !r.n ||

                r.recibidos !== r.n;

            continue;

        }


        // SIN EVALUACIONES

        if (!r.n) {

            etiqueta.textContent =
                "Sin evaluaciones";

            continue;

        }


        // NO EXISTE EMPATE

        if (!r.empate) {

            etiqueta.textContent =
                "Desempate no requerido";

            $("dt-motivo-" + id).textContent =

                "Resultado: " +

                nombres[r.ganador] +

                " · " + r.motivo;

            continue;

        }


        // EXISTE EMPATE REAL

        etiqueta.textContent =
            "Desempate requerido";

        boton.disabled =

            !!dtOcupado[id] ||

            !!operaciones[id] ||

            c.mostrarResultados !== false ||

            r.n !== new Set(evaluadores).size ||

            r.recibidos !== 0;


        if (r.n !== new Set(evaluadores).size) {

            $("dt-motivo-" + id).textContent +=

                ". Hay evaluadores registrados pendientes.";

        }

    }

}


// ==========================================
// 20. ESCUCHAR DESEMPATES EN FIREBASE
// ==========================================

function iniciarDesempates() {

    const {
        doc,
        collection,
        onSnapshot
    } = serviciosFirestore;

    const revision = dtRevision;


    function escuchar(ref, clave, asignar) {

        escuchas.push(

            onSnapshot(

                ref,

                { includeMetadataChanges: true },

                snapshot => {

                    if (

                        !administradorActivo ||

                        revision !== dtRevision

                    ) return;

                    const listo =

                        !snapshot.metadata.fromCache &&

                        !snapshot.metadata.hasPendingWrites;

                    asignar(snapshot, listo);

                    actualizarInterfaz();

                },

                error => {

                    if (revision !== dtRevision) return;

                    if (clave === "votos") {

                        dtVotosListos = false;

                    } else {

                        dtListo[clave] = false;

                    }

                    actualizarInterfaz();

                    mensajeAdmin(

                        "Error de desempate: " +

                        error.message,

                        true

                    );

                    console.error(error);

                }

            )

        );

    }


    for (const id of competencias) {

        escuchar(

            doc(db, "desempates", id),

            id,

            (snapshot, listo) => {

                dtEstados[id] = snapshot.exists()

                    ? snapshot.data()

                    : null;

                dtListo[id] = listo && snapshot.exists();

            }

        );

    }


    escuchar(

        collection(db, "votosDesempate"),

        "votos",

        (snapshot, listo) => {

            dtVotos = snapshot.docs.map(

                documento => ({

                    ...documento.data(),

                    id: documento.id

                })

            );

            dtVotosListos = listo;

        }

    );

}


// ==========================================
// 21. ACTIVAR O FINALIZAR DESEMPATE
// ==========================================

async function cambiarDesempate(id) {

    if (

        !dtDisponible(id) ||

        $("dt-boton-" + id).disabled ||

        dtOcupado[id] ||

        operaciones[id]

    ) return;


    const cerrar = dtEstados[id].abierta === true;

    const revision = dtRevision;


    const confirmar = confirm(

        cerrar

            ? "¿Finalizar el desempate? " +

              "No podrá reabrirse desde la aplicación."

            : "¿Activar el desempate? " +

              "La votación normal ya no podrá reabrirse."

    );

    if (!confirmar) return;


    dtOcupado[id] = true;

    actualizarInterfaz();


    try {

        if (!await validarAdministrador(auth.currentUser)) {

            throw new Error("Sesión no autorizada");

        }


        const {

            doc,

            collection,

            getDocsFromServer,

            runTransaction

        } = serviciosFirestore;


        // CONSULTAR DATOS ACTUALIZADOS

        const [regs, evals, votos] = await Promise.all(

            [

                "evaluadores",

                "evaluaciones",

                "votosDesempate"

            ].map(

                nombre => getDocsFromServer(

                    collection(db, nombre)

                )

            )

        );


        const registros = regs.docs.map(

            documento => documento.id

        );


        const convertir = snapshot => snapshot.docs.map(

            documento => ({

                ...documento.data(),

                id: documento.id

            })

        );


        const r = dtCalcular(

            id,

            registros,

            convertir(evals),

            convertir(votos)

        );


        // VALIDAR QUE EXISTA UN EMPATE REAL

        if (!r.empate || r.invalidos || !r.n) {

            throw new Error(

                "No existe un empate válido " +

                "o hay registros inconsistentes."

            );

        }


        // VALIDAR PARTICIPACION COMPLETA

        if (

            !cerrar &&

            (

                r.n !== registros.length ||

                r.recibidos !== 0

            )

        ) {

            throw new Error(

                "Participación incompleta o votos previos."

            );

        }


        // VALIDAR VOTOS EXTRAORDINARIOS

        if (cerrar && r.recibidos !== r.n) {

            throw new Error(

                "Todavía faltan votos extraordinarios."

            );

        }


        const referencia = doc(

            db,

            "desempates",

            id

        );


        const normal = doc(

            db,

            "competencias",

            id

        );


        await runTransaction(db, async transaccion => {

            if (

                revision !== dtRevision ||

                !administradorActivo

            ) {

                throw new Error(

                    "La sesión administrativa cambió."

                );

            }


            const c = await transaccion.get(normal);

            const d = await transaccion.get(referencia);


            if (

                !c.exists() ||

                !d.exists() ||

                c.data().abierta !== false ||

                c.data().mostrarResultados !== false

            ) {

                throw new Error(

                    "La final debe estar cerrada y privada."

                );

            }


            const x = d.data();


            if (

                x.finalizada !== false ||

                x.abierta !== cerrar ||

                (cerrar && x.habilitado !== true)

            ) {

                throw new Error(

                    "El estado del desempate cambió."

                );

            }


            transaccion.update(referencia, {

                habilitado: true,

                abierta: !cerrar,

                finalizada: cerrar

            });

        });


        if (revision === dtRevision) {

            mensajeAdmin(

                cerrar

                    ? "Desempate finalizado."

                    : "Desempate abierto. Comparte el enlace con los evaluadores."

            );

        }


    } catch (error) {

        if (revision === dtRevision) {

            mensajeAdmin(

                "No se pudo modificar el desempate: " +

                error.message,

                true

            );

        }

        console.error(error);


    } finally {

        if (revision === dtRevision) {

            dtOcupado[id] = false;

            actualizarInterfaz();

        }

    }

}


// ==========================================
// 22. INICIALIZAR FIREBASE
// ==========================================

async function inicializar() {

    try {

        const configuracion =

            await import("./firebase-config.js");

        db = configuracion.dbAdmin;
        if (db.app.options.projectId !== "liga-ip-mx-2026") throw new Error("Conexión no OFICIAL bloqueada");

        auth = configuracion.authAdmin;


        serviciosAuth = await import(

            "https://www.gstatic.com/firebasejs/" +

            VERSION_FIREBASE +

            "/firebase-auth.js"

        );


        serviciosFirestore = await import(

            "https://www.gstatic.com/firebasejs/" +

            VERSION_FIREBASE +

            "/firebase-firestore.js"

        );


        await auth.authStateReady();


        // PROTEGER IDENTIDAD ANONIMA

        if (

            auth.currentUser &&

            auth.currentUser.isAnonymous

        ) {

            mensajeLogin(

                "Existe una sesión de evaluador en este navegador. " +

                "Abre el panel en otro perfil o navegador.",

                true

            );

            $("btnLogin").disabled = true;

            return;

        }


        // RECUPERAR SESION ADMINISTRATIVA

        if (await validarAdministrador(auth.currentUser)) {

            await mostrarPanel();

        } else {

            $("btnLogin").disabled = false;

            mensajeLogin(

                "Ingresa tus credenciales de administrador."

            );

        }


        // VIGILAR AUTENTICACION

        serviciosAuth.onAuthStateChanged(

            auth,

            async usuario => {

                try {

                    if (

                        administradorActivo &&

                        !await validarAdministrador(usuario)

                    ) {

                        detenerEscuchas();

                        $("panelAdmin").hidden = true;

                        $("seccionLogin").hidden = false;

                        $("btnLogin").disabled = false;

                        mensajeLogin(

                            "La sesión administrativa terminó."

                        );

                    }

                } catch (error) {

                    detenerEscuchas();

                    $("panelAdmin").hidden = true;

                    $("seccionLogin").hidden = false;

                    mensajeLogin(error.message, true);

                }

            }

        );


    } catch (error) {

        console.error(error);

        mensajeLogin(

            "Error de conexión: " + error.message,

            true

        );

        $("btnLogin").disabled = true;

    }

}


// ==========================================
// 23. EVENTOS DE LOS BOTONES
// ==========================================

$("formLogin").addEventListener(

    "submit",

    iniciarSesion

);


$("btnSalir").addEventListener(

    "click",

    cerrarSesion

);


$("btn-liguilla").addEventListener(

    "click",

    () => cambiarEstado("liguilla")

);


$("btn-recopa").addEventListener(

    "click",

    () => cambiarEstado("recopa")

);


for (const id of competencias) {

    const boton = $("dt-boton-" + id);

    if (boton) {

        boton.addEventListener(

            "click",

            () => cambiarDesempate(id)

        );

    }

}


// ==========================================
// 24. INICIAR CENTRO DE CONTROL
// ==========================================


// 25. EXPORTACION PRIVADA A EXCEL (sin dependencias externas)
let exportando = false;
function exportacionLista() {
    return administradorActivo && competencias.every(id => dtDisponible(id) &&
        estados[id].abierta === false && dtEstados[id].abierta === false &&
        !operaciones[id] && !dtOcupado[id]);
}
function actualizarExportacion() {
    const b = $("btnExportar");
    if (!b) return;
    b.disabled = exportando || !exportacionLista();
}
function fechaExcel(t) { return t?.toDate ? t.toDate().toISOString() : ""; }
function crearReporte(regs, evals, votos, normales, extras) {
    const ids = regs.map(x=>x.id), conjunto = new Set(ids);
    const resumen = [["Final","Estado","Equipo 1","Equipo 2","Evaluaciones válidas","Registrados","Pendientes","Puntos acumulados 1","Puntos acumulados 2","Promedio 1 / 25","Promedio 2 / 25","Calificación 1 (%)","Calificación 2 (%)","Ganador","Motivo","Votos 1","Votos 2","Registros inconsistentes","Corte UTC"]];
    const detalle = {};
    const impacto = [["Final","Equipo","Indicador","Selecciones","Evaluaciones válidas","Porcentaje (%)"]];
    const extra = [["Final","UID anónimo","Equipo seleccionado","Fecha UTC","Validez"]];
    const participacion = [["UID anónimo","Registro UTC","Liguilla","Recopa","Ambas finales"]];
    const validos = {}, corte = new Date().toISOString();
    for (const id of competencias) {
        const nombre = id === "liguilla" ? "Liguilla" : "Recopa", eq = nombresEquipos[id];
        const r = dtCalcular(id, ids, evals, votos), c = normales[id], d = extras[id];
        const usados = new Set();
        validos[id] = evals.filter(e=>{
            if(e.competencia!==id || !conjunto.has(e.uid) || e.id!==e.uid+"_"+id || usados.has(e.uid) || !dtRespuesta(e.respuestasEquipo1) || !dtRespuesta(e.respuestasEquipo2)) return false;
            usados.add(e.uid); return true;
        });
        let ganador = "", motivo = r.motivo;
        if(r.invalidos) motivo="Revisar registros inconsistentes";
        else if(c.abierta) motivo="Votación abierta: resultado provisional";
        else if(r.n && !r.empate && !d.habilitado) ganador=eq[r.ganador];
        else if(r.empate && d.finalizada && d.habilitado && !d.abierta && r.recibidos===r.n && r.conteo[0]!==r.conteo[1]) {
            ganador=eq[r.conteo[0]>r.conteo[1]?0:1]; motivo="Voto extraordinario";
        } else if(r.empate) motivo=d.finalizada?"Empate pendiente de resolución documentada":"Desempate pendiente";
        resumen.push([nombre,c.abierta?"Abierta":"Cerrada",...eq,r.n,ids.length,Math.max(0,ids.length-r.n),r.ta,r.tb,r.n?r.ta/r.n:null,r.n?r.tb/r.n:null,r.n?r.ta/r.n/25*100:null,r.n?r.tb/r.n/25*100:null,ganador,motivo,...r.conteo,r.invalidos,corte]);
        const filas=[["UID anónimo","Fecha UTC","Equipo","Criticidad","Indicadores SQCDPI","Puntos SQCDPI","Rentabilidad","Innovación y creatividad","Sostenibilidad y replicabilidad","Total / 25","Calificación (%)","Validez"]];
        for(const e of evals.filter(x=>x.competencia===id)) {
            const valido=validos[id].includes(e);
            for(let i=0;i<2;i++) {
                const x=e["respuestasEquipo"+(i+1)] || {}, pts=dtRespuesta(x)?dtPuntos(x):null, total=pts?pts.reduce((a,b)=>a+b,0):null;
                filas.push([e.uid||"",fechaExcel(e.fechaRegistro),eq[i],x.p1??null,Array.isArray(x.p2)?x.p2.join(", "):"",pts?pts[1]:null,x.p3??null,x.p4??null,x.p5??null,total,total===null?null:total*4,valido?"Válida":"Excluir"]);
            }
        }
        detalle[nombre]=filas;
        for(let i=0;i<2;i++) for(const letra of ["S","Q","C","D","P","I"]) {
            const n=validos[id].filter(e=>e["respuestasEquipo"+(i+1)].p2.includes(letra)).length;
            impacto.push([nombre,eq[i],letra,n,r.n,r.n?n/r.n*100:null]);
        }
        const vistos=new Set();
        for(const v of votos.filter(x=>x.competencia===id)) {
            const ok=usados.has(v.uid)&&v.id===v.uid+"_"+id&&[1,2].includes(v.equipoSeleccionado)&&!vistos.has(v.uid);
            if(ok) vistos.add(v.uid);
            extra.push([nombre,v.uid||"",eq[v.equipoSeleccionado-1]||"Inválido",fechaExcel(v.fechaRegistro),ok?"Válido":"Excluir"]);
        }
    }
    const sets=competencias.map(id=>new Set(validos[id].map(e=>e.uid)));
    for(const reg of regs) { const a=sets[0].has(reg.id),b=sets[1].has(reg.id); participacion.push([reg.id,fechaExcel(reg.fechaRegistro),a?"Sí":"No",b?"Sí":"No",a&&b?"Sí":"No"]); }
    return {"Resumen general":resumen,...detalle,"SQCDPI":impacto,"Desempates":extra,"Participación":participacion};
}
// Genera un libro Office Open XML real, con celdas de texto explícitas.
function libroXlsx(hojas) {
    const enc=new TextEncoder(), esc=v=>String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const entries=Object.entries(hojas), files={};
    files['[Content_Types].xml']=xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+entries.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>';
    const rels=s=>xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+s+'</Relationships>';
    files['_rels/.rels']=rels(`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`);
    files['xl/workbook.xml']=xml+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>`+entries.map(([name],i)=>`<sheet name="${esc(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>';
    files['xl/_rels/workbook.xml.rels']=rels(entries.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+`<Relationship Id="rId${entries.length+1}" Type="${rel}/styles" Target="styles.xml"/>`);
    files['xl/styles.xml']=xml+`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14263C"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    function col(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
    entries.forEach(([name,rows],i)=>{
        const widths=rows[0].map((v,k)=>Math.min(55,Math.max(13,...rows.map(r=>String(r[k]??'').length+2))));
        const cols=widths.map((w,k)=>`<col min="${k+1}" max="${k+1}" width="${w}" customWidth="1"/>`).join('');
        const data=rows.map((row,r)=>`<row r="${r+1}">`+row.map((v,c)=>{if(v==null)return '';const ref=col(c)+(r+1);return typeof v==='number'&&Number.isFinite(v)?`<c r="${ref}" s="${Number.isInteger(v)?0:2}"><v>${v}</v></c>`:`<c r="${ref}" s="${r===0?1:0}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;}).join('')+'</row>').join('');
        files[`xl/worksheets/sheet${i+1}.xml`]=xml+`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data}</sheetData><autoFilter ref="A1:${col(rows[0].length-1)}${rows.length}"/></worksheet>`;
    });
    const chunks=[],central=[];let offset=0,cs=0;
    const crc=b=>{let c=-1;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^-1)>>>0;};
    const header=n=>{const b=new Uint8Array(n),v=new DataView(b.buffer);return {b,u:(p,x)=>v.setUint16(p,x,true),d:(p,x)=>v.setUint32(p,x,true)};};
    for(const [path,content] of Object.entries(files)) {
        const n=enc.encode(path),b=enc.encode(content),c=crc(b),l=header(30),z=header(46);
        l.d(0,0x04034b50);l.u(4,20);l.u(12,33);l.d(14,c);l.d(18,b.length);l.d(22,b.length);l.u(26,n.length);
        z.d(0,0x02014b50);z.u(4,20);z.u(6,20);z.u(14,33);z.d(16,c);z.d(20,b.length);z.d(24,b.length);z.u(28,n.length);z.d(42,offset);
        chunks.push(l.b,n,b);central.push(z.b,n);offset+=30+n.length+b.length;cs+=46+n.length;
    }
    const end=header(22);end.d(0,0x06054b50);end.u(8,Object.keys(files).length);end.u(10,Object.keys(files).length);end.d(12,cs);end.d(16,offset);
    return new Blob([...chunks,...central,end.b],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function exportarResultados() {
    if(exportando || !exportacionLista())return;
    exportando=true;actualizarExportacion();const revision=dtRevision;
    $("estadoExportacion").textContent="Consultando datos actuales de Firebase...";
    try {
        if(!await validarAdministrador(auth.currentUser))throw new Error("Sesión no autorizada");
        const {collection,doc,getDocsFromServer,getDocFromServer}=serviciosFirestore;
        const consultarEstados=async()=>Promise.all(competencias.flatMap(id=>[getDocFromServer(doc(db,"competencias",id)),getDocFromServer(doc(db,"desempates",id))]));
        const inicial=await consultarEstados();
        const snapshots=await Promise.all(["evaluadores","evaluaciones","votosDesempate"].map(n=>getDocsFromServer(collection(db,n))));
        const final=await consultarEstados();
        if(final.some((s,i)=>!s.exists()||s.data().abierta!==false||!inicial[i].exists()||JSON.stringify(s.data())!==JSON.stringify(inicial[i].data())))throw new Error("Los estados cambiaron o hay una votación abierta. Intenta de nuevo.");
        if(revision!==dtRevision||!administradorActivo||!await validarAdministrador(auth.currentUser))throw new Error("La sesión cambió");
        const [regs,evals,votos]=snapshots.map(s=>s.docs.map(d=>({...d.data(),id:d.id})));
        const normales={},extras={};competencias.forEach((id,i)=>{normales[id]=final[2*i].data();extras[id]=final[2*i+1].data();});
        const blob=libroXlsx(crearReporte(regs,evals,votos,normales,extras));
        const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Liga_IP_MX_2026_Resultados.xlsx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        $("estadoExportacion").textContent="Reporte generado. Contiene datos privados; conserva el archivo en un lugar autorizado.";
    }catch(e){console.error(e);$("estadoExportacion").textContent="No se pudo exportar: "+e.message;}
    finally{exportando=false;actualizarExportacion();}
}
$("btnExportar").addEventListener("click",exportarResultados);


// Reinicio oficial: conservar evaluadores al reiniciar solo una final.
let reiniciandoOficial = false;
function instalarReinicioOficial() {
    const caja = document.createElement('section');
    caja.style.cssText = 'margin:24px 0;padding:24px;border:1px solid #ff7777;border-radius:16px;background:#14263c;color:white';
    caja.innerHTML = `<h2>Reinicio seguro de votaciones</h2>
      <p>OFICIAL · Operación irreversible. Cierra ambas votaciones y desempates, reserva ambos resultados y cierra las páginas de evaluadores y otras ventanas administrativas. Usa solo antes del evento o con autorización expresa.</p>
      <p>Al reiniciar una final se conservan los evaluadores registrados y la otra final. El reinicio total elimina también el registro de evaluadores. Se solicitará descargar un respaldo JSON privado antes de borrar.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
      <button type="button" class="btn-rojo" data-reinicio="liguilla">REINICIAR LIGUILLA</button>
      <button type="button" class="btn-rojo" data-reinicio="recopa">REINICIAR RECOPA</button>
      <button type="button" class="btn-rojo" data-reinicio="total">REINICIAR TODA LA PREMIACIÓN</button></div>
      <p id="estadoReinicioOficial" role="status" aria-live="polite"></p>`;
    $('panelAdmin').append(caja);
    caja.querySelectorAll('[data-reinicio]').forEach(b=>b.onclick=()=>reiniciarOficial(b.dataset.reinicio));
}
async function reiniciarOficial(tipo) {
    if (reiniciandoOficial || !administradorActivo || !['liguilla','recopa','total'].includes(tipo)) return;
    const estado = $('estadoReinicioOficial');
    const botones = [...document.querySelectorAll('[data-reinicio]')];
    const destinos = tipo==='total' ? [...competencias] : [tipo];
    const frase = 'REINICIAR OFICIAL '+tipo.toUpperCase();
    reiniciandoOficial=true; botones.forEach(b=>b.disabled=true);
    try {
        const autorizado = async()=> db.app.options.projectId==='liga-ip-mx-2026' && auth.app.options.projectId==='liga-ip-mx-2026' && administradorActivo && await validarAdministrador(auth.currentUser);
        if(!await autorizado()) throw Error('Proyecto o sesión no autorizados');
        const {doc,collection,getDocFromServer,getDocsFromServer,writeBatch}=serviciosFirestore;
        const refs=competencias.flatMap(id=>[doc(db,'competencias',id),doc(db,'desempates',id)]);
        const consultar=()=>Promise.all(refs.map(r=>getDocFromServer(r)));
        const estadosIniciales=await consultar();
        const seguros=ss=>ss.every((s,i)=>s.exists() && s.data().abierta===false && (i%2===1 || s.data().mostrarResultados===false));
        if(!seguros(estadosIniciales)) throw Error('Cierra ambas votaciones y desempates y reserva ambos resultados primero.');
        const nombres=['evaluaciones','votosDesempate','evaluadores'];
        const leer=()=>Promise.all(nombres.map(n=>getDocsFromServer(collection(db,n))));
        const listas=await leer();
        const publicados=await Promise.all(competencias.map(id=>getDocFromServer(doc(db,'resultados',id))));
        const seleccionar=ss=>ss.flatMap((s,i)=>s.docs.filter(d=>i===2 ? tipo==='total' : tipo==='total' || destinos.includes(d.data().competencia)));
        const borrar=seleccionar(listas);
        if(borrar.length>450) throw Error('Más de 450 registros: no se modificó nada. Solicita soporte.');
        if(!confirm(`OFICIAL: se eliminarán ${borrar.length} documentos de ${tipo.toUpperCase()} y se restablecerán sus resultados. ¿Descargar respaldo privado y continuar?`)) return;
        const todos=[...estadosIniciales,...listas.flatMap(s=>s.docs),...publicados.filter(s=>s.exists())];
        const respaldo={proyecto:'liga-ip-mx-2026',fecha:new Date().toISOString(),alcance:tipo,documentos:todos.map(d=>({ruta:d.ref.path,datos:d.data()}))};
        const blob=new Blob([JSON.stringify(respaldo,null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob),a=document.createElement('a');
        a.href=url;a.download='Respaldo_IP_OFICIAL_'+tipo+'_'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        if(prompt('Comprueba que descargaste el respaldo y guárdalo en un lugar autorizado. El borrado es irreversible desde este panel. Escribe '+frase+' para confirmar.')!==frase) return;
        const [actual,actualListas,actualPublicados]=await Promise.all([consultar(),leer(),Promise.all(competencias.map(id=>getDocFromServer(doc(db,'resultados',id))))]);
        const firma=docs=>JSON.stringify(docs.map(d=>[d.ref.path,d.exists()?d.data():null]).sort((a,b)=>a[0].localeCompare(b[0])));
        if(!seguros(actual)||firma(estadosIniciales)!==firma(actual)||firma(listas.flatMap(s=>s.docs))!==firma(actualListas.flatMap(s=>s.docs))||firma(publicados)!==firma(actualPublicados)) throw Error('Los datos cambiaron durante la confirmación. No se borró nada; vuelve a comenzar.');
        if(!await autorizado()) throw Error('La sesión cambió.');
        const lote=writeBatch(db);
        borrar.forEach(d=>lote.delete(d.ref));
        for(const id of destinos){
            lote.update(doc(db,'competencias',id),{abierta:false,mostrarResultados:false});
            lote.update(doc(db,'desempates',id),{habilitado:false,abierta:false,finalizada:false});
            lote.delete(doc(db,'resultados',id));
        }
        await lote.commit();
        estado.textContent='Reinicio aplicado. Verificando datos...';
        const [restantes,fin,resultadoFin]=await Promise.all([leer(),consultar(),Promise.all(destinos.map(id=>getDocFromServer(doc(db,'resultados',id))))]);
        const reinicioVerificado=seleccionar(restantes).length===0 && seguros(fin) && destinos.every(id=>{const d=fin[competencias.indexOf(id)*2+1].data();return !d.habilitado&&!d.abierta&&!d.finalizada;}) && resultadoFin.every(d=>!d.exists());
        estado.textContent=reinicioVerificado?'Reinicio OFICIAL verificado. '+(tipo==='total'?'Registros en cero.':'La otra final y los evaluadores registrados se conservaron.'):'Reinicio aplicado, pero la verificación detectó cambios. Revisa antes de abrir votaciones.';
    }catch(e){console.error(e);estado.textContent='No se pudo confirmar el reinicio: '+e.message+' Revisa el estado antes de repetir.';}
    finally{reiniciandoOficial=false;botones.forEach(b=>b.disabled=false);}
}
instalarReinicioOficial();
 inicializar();

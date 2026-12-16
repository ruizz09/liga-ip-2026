
// ==========================================
// LIGA IP MX 2026
// DASHBOARD DE RESULTADOS EN TIEMPO REAL
// ==========================================

const UID_ADMIN = "WoWat48RjqbEKFosmxZYxrJRaKj2";

const VERSION_FIREBASE = "13.4.0";

const $ = id => document.getElementById(id);


// ==========================================
// 1. CONFIGURACION DE LAS FINALES
// ==========================================

const finales = {

    liguilla: {

        titulo: "FINAL DE LIGUILLA",

        acento: "#e9c575",

        equipo1: {
            nombre: "MAQUINADO",
            logo: "assets/equipos/maquinado.webp"
        },

        equipo2: {
            nombre: "CNC 3X",
            logo: "assets/equipos/cnc-3x.webp"
        }

    },

    recopa: {

        titulo: "FINAL DE RECOPA",

        acento: "#b9d1e8",

        equipo1: {
            nombre: "COMAC",
            logo: "assets/equipos/comac.webp"
        },

        equipo2: {
            nombre: "BOEING",
            logo: "assets/equipos/boeing.webp"
        }

    }

};


// ==========================================
// 2. CRITERIOS E INDICADORES
// ==========================================

const criterios = [

    "Criticidad de la problemática",

    "Impacto en indicadores SQCDPI",

    "Rentabilidad de la idea",

    "Innovación y creatividad",

    "Sostenibilidad y replicabilidad"

];


const indicadores = [

    { letra: "S", nombre: "Seguridad" },

    { letra: "Q", nombre: "Calidad" },

    { letra: "C", nombre: "Costos" },

    { letra: "D", nombre: "Entregas" },

    { letra: "P", nombre: "Personas" },

    { letra: "I", nombre: "Innovación" }

];


// ==========================================
// 3. VARIABLES GENERALES
// ==========================================

let db;
let auth;

let finalActual = "liguilla";

let administradorActivo = false;

let evaluadores = [];

let evaluaciones = [];

let estados = {

    liguilla: null,

    recopa: null

};

let sincronizacion = {

    evaluadores: false,

    evaluaciones: false,

    liguilla: false,

    recopa: false

};

let escuchas = [];


// ==========================================
// 4. PUNTUACION OFICIAL SQCDPI
// ==========================================

function calcularPuntosSQCDPI(lista) {

    const cantidad = lista.length;

    if (cantidad === 0) return 1;

    if (cantidad === 1) return 2;

    if (cantidad === 2) return 3;

    if (cantidad <= 4) return 4;

    return 5;

}


// ==========================================
// 5. VALIDAR RESPUESTAS ALMACENADAS
// ==========================================

function respuestasValidas(r) {

    if (!r || typeof r !== "object") {
        return false;
    }

    const valores = [

        r.p1,

        r.p3,

        r.p4,

        r.p5

    ];

    const escalaValida = valores.every(

        valor => Number.isInteger(valor)

            && valor >= 1

            && valor <= 5

    );

    if (!escalaValida) return false;

    if (!Array.isArray(r.p2)) return false;

    if (r.p2.length > 6) return false;

    if (
        new Set(r.p2).size !== r.p2.length
    ) return false;

    return r.p2.every(

        letra => ["S", "Q", "C", "D", "P", "I"]
            .includes(letra)

    );

}


// ==========================================
// 6. FILTRAR EVALUACIONES VALIDAS
// ==========================================

function obtenerEvaluaciones(competencia) {

    const registrados = new Set(evaluadores);

    const utilizados = new Set();

    return evaluaciones.filter(evaluacion => {

        if (
            evaluacion.competencia !== competencia
        ) return false;

        if (
            typeof evaluacion.uid !== "string"
        ) return false;

        if (
            !registrados.has(evaluacion.uid)
        ) return false;

        if (
            evaluacion.id !==
            evaluacion.uid + "_" + competencia
        ) return false;

        if (
            utilizados.has(evaluacion.uid)
        ) return false;

        if (
            !respuestasValidas(
                evaluacion.respuestasEquipo1
            )
        ) return false;

        if (
            !respuestasValidas(
                evaluacion.respuestasEquipo2
            )
        ) return false;

        utilizados.add(evaluacion.uid);

        return true;

    });

}


// ==========================================
// 7. CALCULAR RESULTADOS DE UN EQUIPO
// ==========================================

function calcularEquipo(lista, campo) {

    const cantidad = lista.length;

    const acumulados = [0, 0, 0, 0, 0];

    const conteoIndicadores = {

        S: 0,

        Q: 0,

        C: 0,

        D: 0,

        P: 0,

        I: 0

    };

    lista.forEach(evaluacion => {

        const r = evaluacion[campo];

        acumulados[0] += r.p1;

        acumulados[1] += calcularPuntosSQCDPI(r.p2);

        acumulados[2] += r.p3;

        acumulados[3] += r.p4;

        acumulados[4] += r.p5;


        r.p2.forEach(letra => {

            conteoIndicadores[letra]++;

        });

    });


    const totalPuntos = acumulados.reduce(

        (total, valor) => total + valor,

        0

    );


    const promedios = acumulados.map(

        valor => cantidad > 0

            ? valor / cantidad

            : 0

    );


    const promedioGeneral = cantidad > 0

        ? totalPuntos / cantidad

        : 0;


    const porcentaje = cantidad > 0

        ? totalPuntos / (cantidad * 25) * 100

        : 0;


    const porcentajesIndicadores = indicadores.map(

        indicador => cantidad > 0

            ? conteoIndicadores[indicador.letra]
                / cantidad * 100

            : 0

    );


    return {

        cantidad,

        acumulados,

        totalPuntos,

        promedios,

        promedioGeneral,

        porcentaje,

        conteoIndicadores,

        porcentajesIndicadores

    };

}


// ==========================================
// 8. DETERMINAR GANADOR O EMPATE
// ==========================================

function determinarResultado(equipo1, equipo2) {

    if (equipo1.cantidad === 0) {

        return {

            ganador: null,

            motivo: "SIN EVALUACIONES",

            empate: false

        };

    }


    // CRITERIO PRINCIPAL:
    // PUNTUACION GENERAL ACUMULADA

    if (
        equipo1.totalPuntos !== equipo2.totalPuntos
    ) {

        return {

            ganador:
                equipo1.totalPuntos >
                equipo2.totalPuntos ? 1 : 2,

            motivo: "Calificación general",

            empate: false

        };

    }


    // CRITERIOS DE DESEMPATE

    const desempates = [

        {
            indice: 2,
            nombre: "Rentabilidad de la idea"
        },

        {
            indice: 1,
            nombre: "Impacto SQCDPI"
        },

        {
            indice: 3,
            nombre: "Innovación y creatividad"
        }

    ];


    for (const criterio of desempates) {

        const a = equipo1.acumulados[
            criterio.indice
        ];

        const b = equipo2.acumulados[
            criterio.indice
        ];


        if (a !== b) {

            return {

                ganador: a > b ? 1 : 2,

                motivo:
                    "Desempate por " + criterio.nombre,

                empate: false

            };

        }

    }


    // SI TODOS LOS CRITERIOS SIGUEN EMPATADOS

    return {

        ganador: null,

        motivo: "Requiere votación extraordinaria",

        empate: true

    };

}


// ==========================================
// 9. GENERAR GRAFICAS
// ==========================================

function crearGrafica(

    nombre,

    valor1,

    valor2,

    maximo,

    etiqueta1,

    etiqueta2

) {

    const bloque = document.createElement("div");

    bloque.className = "grafica-item";


    const ancho1 = Math.max(

        0,

        Math.min(100, valor1 / maximo * 100)

    );


    const ancho2 = Math.max(

        0,

        Math.min(100, valor2 / maximo * 100)

    );


    bloque.innerHTML = `

        <div class="nombre-criterio">
            ${nombre}
        </div>

        <div class="fila-barra">

            <div class="barra">

                <div
                    class="relleno1"
                    style="width:${ancho1}%"
                ></div>

            </div>

            <div class="valor-barra">

                ${etiqueta1}

            </div>

        </div>

        <div class="fila-barra">

            <div class="barra">

                <div
                    class="relleno2"
                    style="width:${ancho2}%"
                ></div>

            </div>

            <div class="valor-barra">

                ${etiqueta2}

            </div>

        </div>

    `;

    return bloque;

}


// ==========================================
// 10. MOSTRAR COMPARATIVA POR CRITERIO
// ==========================================

function renderCriterios(equipo1, equipo2) {

    const contenedor = $("criteriosContainer");

    contenedor.innerHTML = "";


    criterios.forEach((nombre, i) => {

        const a = equipo1.promedios[i];

        const b = equipo2.promedios[i];

        const hayDatos = equipo1.cantidad > 0;


        contenedor.appendChild(

            crearGrafica(

                nombre,

                a,

                b,

                5,

                hayDatos ? a.toFixed(2) + " / 5" : "—",

                hayDatos ? b.toFixed(2) + " / 5" : "—"

            )

        );

    });

}


// ==========================================
// 11. MOSTRAR INDICADORES SQCDPI
// ==========================================

function renderIndicadores(equipo1, equipo2) {

    const contenedor = $("sqcdpiContainer");

    contenedor.innerHTML = "";


    indicadores.forEach((indicador, i) => {

        const a =
            equipo1.porcentajesIndicadores[i];

        const b =
            equipo2.porcentajesIndicadores[i];

        const hayDatos = equipo1.cantidad > 0;


        contenedor.appendChild(

            crearGrafica(

                indicador.letra +
                " — " +
                indicador.nombre,

                a,

                b,

                100,

                hayDatos ? a.toFixed(1) + "%" : "—",

                hayDatos ? b.toFixed(1) + "%" : "—"

            )

        );

    });

}


// ==========================================
// 12. ESTADO DE CONEXION
// ==========================================

function mostrarEstado(texto, color) {

    const elemento = document.querySelector(
        ".estado-demo"
    );

    if (elemento) {

        elemento.textContent = texto;

        elemento.style.color = color;

    }

}


function datosSincronizados() {

    return sincronizacion.evaluadores

        && sincronizacion.evaluaciones

        && sincronizacion[finalActual];

}


// ==========================================
// 13. LIMPIAR RESULTADOS VISIBLES
// ==========================================

function limpiarResultados() {

    [

        "score1",

        "score2",

        "puntos1",

        "puntos2",

        "totalEvaluaciones",

        "totalEvaluadores",

        "avanceCaptura",

        "totalPendientes",

        "liderActual"

    ].forEach(id => {

        $(id).textContent = "—";

    });


    $("barraEquipo1").style.width = "0%";

    $("barraEquipo2").style.width = "0%";


    $("criteriosContainer").innerHTML = "";

    $("sqcdpiContainer").innerHTML = "";

}


// ==========================================
// 14. CONFIGURAR ENCABEZADO DEL MARCADOR
// ==========================================

function configurarEquipos() {

    const datos = finales[finalActual];

    document.documentElement.style.setProperty(

        "--acento",

        datos.acento

    );


    $("tituloFinal").textContent = datos.titulo;

    $("nombreEquipo1").textContent =
        datos.equipo1.nombre;

    $("nombreEquipo2").textContent =
        datos.equipo2.nombre;


    $("logoEquipo1").src = datos.equipo1.logo;

    $("logoEquipo2").src = datos.equipo2.logo;

    $("logoEquipo1").alt = datos.equipo1.nombre;

    $("logoEquipo2").alt = datos.equipo2.nombre;


    $("leyenda1").textContent = datos.equipo1.nombre;

    $("leyenda2").textContent = datos.equipo2.nombre;

    $("leyendaSq1").textContent = datos.equipo1.nombre;

    $("leyendaSq2").textContent = datos.equipo2.nombre;


    $("btnLiguilla").classList.toggle(

        "activo",

        finalActual === "liguilla"

    );


    $("btnRecopa").classList.toggle(

        "activo",

        finalActual === "recopa"

    );

}


// 15. PREMIACION Y PUBLICACION
const parametrosVista = new URLSearchParams(location.search);
const proyeccion = parametrosVista.get('vista') === 'publica';
const seguirAdministrador = proyeccion && parametrosVista.get('seguir') === '1';
const canalProyeccion = typeof BroadcastChannel === 'function' ? new BroadcastChannel('liga-ip-mx-2026-demo:proyeccion-v2') : null;
let ventanaProyeccion = null;
const claveFinalProyeccion = "liga-ip-mx-2026-demo:final-proyeccion-v2";
function seleccionarFinal(id, transmitir = false) {
    if (!['liguilla','recopa'].includes(id)) return;
    if (transmitir && administradorActivo && !proyeccion) {
        try { localStorage.setItem(claveFinalProyeccion, id); } catch {}
        canalProyeccion?.postMessage({tipo:'final', final:id});
        if (ventanaProyeccion && !ventanaProyeccion.closed) ventanaProyeccion.postMessage({tipo:'liga-demo-final',final:id}, location.origin);
    }
    if (id === finalActual) return;
    finalActual = id;
    configurarEquipos();
    if (proyeccion) { if(db && auth?.currentUser) escucharPublico(); else reserva(); } else if(administradorActivo) renderDashboard();
}
if (seguirAdministrador) {
    window.addEventListener("storage", e => { if(e.key===claveFinalProyeccion) seleccionarFinal(e.newValue); });
    if (canalProyeccion) canalProyeccion.onmessage = e => { if(e.data?.tipo==='final') seleccionarFinal(e.data.final); };
    window.addEventListener('message',e=>{if(e.origin===location.origin && e.source===window.opener && e.data?.tipo==='liga-demo-final') seleccionarFinal(e.data.final);});
}

let fs, sdkAuth, desempates = {}, votos = [], publicados = {}, listo = {}, ocupado = false;
let generacion = 0, cancelPublico = null, estadoPublico = null, resultadoPublico = null;
let firmaCelebracion = '', intervalo = null;
const secciones = ['.marcador','.metricos','.analisis'];
function mostrarDatos(visible) {
    secciones.forEach(s => document.querySelector(s).hidden = !visible);
    if (!visible) { limpiarResultados(); $('detalleDesempate').hidden = true; }
}
function detenerAnimacion() {
    clearInterval(intervalo); intervalo = null; firmaCelebracion = '';
    $('confeti').replaceChildren(); $('cuentaRegresiva').textContent = '';
}
function reserva(mensaje = 'En breve conoceremos al campeón.') {
    detenerAnimacion(); mostrarDatos(false);
    $('pantallaPremiacion').hidden = false;
    $('tituloPremiacion').textContent = 'RESULTADOS RESERVADOS';
    $('imagenesCampeon').hidden = true; $('nombreCampeon').hidden = true;
    $('motivoCampeon').textContent = mensaje;
}
function celebrar(r) {
    const firma = finalActual + ':' + r.ganador + ':' + (r.revelacion || '');
    if (firma === firmaCelebracion) return;
    detenerAnimacion(); firmaCelebracion = firma;
    mostrarDatos(false);
    $('pantallaPremiacion').hidden = false;
    $('imagenesCampeon').hidden = true; $('nombreCampeon').hidden = true;
    $('motivoCampeon').textContent = '';
    $('tituloPremiacion').textContent = 'EL CAMPEÓN ES…';
    const equipo = finales[finalActual]['equipo' + r.ganador];
    let n = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3;
    function revelar() {
        clearInterval(intervalo); intervalo = null;
        $('cuentaRegresiva').textContent = '';
        $('tituloPremiacion').textContent = '¡CAMPEÓN 2026!';
        $('escudoCampeon').src = equipo.logo; $('escudoCampeon').alt = equipo.nombre;
        $('imagenesCampeon').hidden = false; $('nombreCampeon').hidden = false;
        $('nombreCampeon').textContent = equipo.nombre;
        $('motivoCampeon').textContent = finales[finalActual].titulo + ' · ' + r.motivo;
        // El campeón se mantiene arriba y las calificaciones aparecen debajo.
        pintar(r);
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            for(let i=0;i<85;i++) {
                const x=document.createElement('i');
                x.style.left=Math.random()*100+'%';
                x.style.background=['#e9c575','#fff','#75a8ea','#45c98b'][i%4];
                x.style.animationDelay=Math.random()*1.5+'s';
                x.style.setProperty('--dx',(Math.random()*180-90)+'px');
                $('confeti').append(x);
                x.addEventListener('animationend',()=>x.remove(),{once:true});
            }
        }
    }
    if (!n) { revelar(); return; }
    $('cuentaRegresiva').textContent = n;
    intervalo=setInterval(()=>{if(--n===0) revelar(); else $('cuentaRegresiva').textContent=n;},1000);
}
function resumen(id, regs, evals, vs, d, c) {
    // Reutiliza la metodología del dashboard original.
    const antiguos=[evaluadores,evaluaciones];
    let lista;
    try { evaluadores=regs; evaluaciones=evals; lista=obtenerEvaluaciones(id); }
    finally { [evaluadores,evaluaciones]=antiguos; }
    const a=calcularEquipo(lista,'respuestasEquipo1'), b=calcularEquipo(lista,'respuestasEquipo2');
    let r=determinarResultado(a,b);
    const elegibles=new Set(lista.map(e=>e.uid)), usados=new Set(), conteo=[0,0];
    let invalidos=evals.filter(e=>e.competencia===id).length!==lista.length;
    for(const v of vs.filter(x=>x.competencia===id)) {
        if(!elegibles.has(v.uid)||v.id!==v.uid+'_'+id||usados.has(v.uid)||![1,2].includes(v.equipoSeleccionado)){invalidos=true;continue;}
        usados.add(v.uid); conteo[v.equipoSeleccionado-1]++;
    }
    if(d?.habilitado) {
        if(!r.empate || (d.finalizada && usados.size!==lista.length)) invalidos=true;
        r = d.finalizada && usados.size>0 && conteo[0]!==conteo[1] && !invalidos
            ? {ganador:conteo[0]>conteo[1]?1:2,motivo:'Voto extraordinario',empate:false}
            : {ganador:null,motivo:d.finalizada?'Empate extraordinario sin resolver':'Desempate pendiente',empate:true};
    }
    return {equipo1:a,equipo2:b,totalEvaluadores:new Set(regs).size,totalEvaluaciones:lista.length,
        ganador:r.ganador,motivo:r.motivo,empate:r.empate,conteo,extraordinario:!!d?.habilitado,
        finalizado:!!d?.finalizada,invalidos,publicable:!!c&&!c.abierta&&!!d&&lista.length>0&&!!r.ganador&&!invalidos&&(!d.habilitado||d.finalizada)};
}
function pintar(r, privado=false, c=null) {
    mostrarDatos(true);
    const a=r.equipo1,b=r.equipo2,n=r.totalEvaluaciones,t=r.totalEvaluadores;
    $('totalEvaluaciones').textContent=n; $('totalEvaluadores').textContent=t;
    $('avanceCaptura').textContent=(t?n/t*100:0).toFixed(1)+'%';
    $('totalPendientes').textContent=Math.max(0,t-n);
    for(const [i,e] of [[1,a],[2,b]]) {
        $('score'+i).textContent=n?e.porcentaje.toFixed(1)+'%':'—';
        $('puntos'+i).textContent=n?e.promedioGeneral.toFixed(2)+' / 25 puntos':'Sin evaluaciones';
        $('barraEquipo'+i).style.width=(a.totalPuntos+b.totalPuntos?e.totalPuntos/(a.totalPuntos+b.totalPuntos)*100:0)+'%';
    }
    $('etiquetaLider').textContent=privado&&c?.abierta?'LÍDER PROVISIONAL':'RESULTADO';
    $('liderActual').textContent=r.invalidos?'REVISAR REGISTROS':r.ganador?finales[finalActual]['equipo'+r.ganador].nombre+' · '+r.motivo:n?r.motivo:'SIN EVALUACIONES';
    $('detalleDesempate').hidden=!r.extraordinario;
    $('detalleDesempate').textContent='DESEMPATE EXTRAORDINARIO · '+r.conteo.join(' — ')+' · '+r.motivo;
    renderCriterios(a,b);renderIndicadores(a,b);
}
function renderDashboard() {
    configurarEquipos();
    if(proyeccion) { renderPublico(); return; }
    if(!administradorActivo) { mostrarDatos(false); return; }
    const id=finalActual,c=estados[id],d=desempates[id];
    const ok=['evaluadores','evaluaciones','votos',id,'d'+id,'r'+id].every(k=>listo[k])&&c&&d;
    $('controlPublicacion').hidden=false;
    let r=null;
    if(ok) r=resumen(id,evaluadores,evaluaciones,votos,d,c);
    const revelado=!!c?.mostrarResultados&&publicados[id]?.fase==='campeon';
    $('btnPublicar').disabled=ocupado||!r?.publicable||revelado;
    $('btnReservar').disabled=ocupado||!ok||!c.mostrarResultados;
    if(!ok){reserva('Sincronizando datos privados…');mostrarEstado('● SINCRONIZANDO CON FIREBASE','#e9c575');return;}
    detenerAnimacion();$('pantallaPremiacion').hidden=true;
    pintar(r,true,c);
    mostrarEstado(c.abierta?'● VOTACIÓN ABIERTA · VISTA PRIVADA':'● VOTACIÓN CERRADA · VISTA PRIVADA','#b9d1e8');
    if(!ocupado) $('mensajePublicacion').textContent=c.mostrarResultados?'Proyección: '+(publicados[id]?.fase==='campeon'?'campeón revelado':'resultados publicados'):r.publicable?'Listo para mostrar resultados y campeón. Verifica que sean los datos finales.':'Publicación bloqueada: cierra la votación y resuelve el resultado.';
}
function renderPublico(){
    if(!estadoPublico || estadoPublico.abierta!==false || estadoPublico.mostrarResultados!==true || !resultadoPublico){reserva();mostrarEstado('● RESULTADOS RESERVADOS','#e9c575');return;}
    const r=resultadoPublico;
    if(r.version!==1||!['resultados','campeon'].includes(r.fase)||![1,2].includes(r.ganador)){reserva('Resultado todavía no disponible.');return;}
    mostrarEstado('● RESULTADOS PUBLICADOS','#45c98b');
    if(r.fase==='campeon') { celebrar(r); } else {
        detenerAnimacion(); $('pantallaPremiacion').hidden=true; pintar(r);
        $('etiquetaLider').textContent='PREMIACIÓN'; $('liderActual').textContent='REVELACIÓN PENDIENTE';
        if(r.extraordinario) $('detalleDesempate').textContent='DESEMPATE EXTRAORDINARIO · '+r.conteo.join(' — ');
    }
}
function cancelar(){generacion++;escuchas.forEach(f=>f());escuchas=[];if(cancelPublico)cancelPublico();cancelPublico=null;administradorActivo=false;listo={};estadoPublico=null;resultadoPublico=null;publicados={};desempates={};votos=[];evaluadores=[];evaluaciones=[];estados={};detenerAnimacion();}
function escucharPrivado(){
    const g=generacion;
    function ver(ref,k,fn){escuchas.push(fs.onSnapshot(ref,{includeMetadataChanges:true},s=>{if(g!==generacion)return;listo[k]=!s.metadata.fromCache&&!s.metadata.hasPendingWrites;fn(s);renderDashboard();},e=>{if(g!==generacion)return;listo[k]=false;renderDashboard();mostrarEstado('● ERROR DE CONEXIÓN','#ff7777');console.error(e);}));}
    const filas=s=>s.docs.map(x=>({...x.data(),id:x.id}));
    ver(fs.collection(db,'evaluadores'),'evaluadores',s=>evaluadores=s.docs.map(x=>x.id));
    ver(fs.collection(db,'evaluaciones'),'evaluaciones',s=>evaluaciones=filas(s));
    ver(fs.collection(db,'votosDesempate'),'votos',s=>votos=filas(s));
    for(const id of ['liguilla','recopa']){
        ver(fs.doc(db,'competencias',id),id,s=>estados[id]=s.data());
        ver(fs.doc(db,'desempates',id),'d'+id,s=>desempates[id]=s.data());
        ver(fs.doc(db,'resultados',id),'r'+id,s=>publicados[id]=s.data());
    }
}
function escucharPublico(){
    cancelar();const g=generacion,id=finalActual;reserva();
    escuchas.push(fs.onSnapshot(fs.doc(db,'competencias',id),{includeMetadataChanges:true},s=>{
        if(g!==generacion)return;
        estadoPublico=!s.metadata.fromCache&&!s.metadata.hasPendingWrites?s.data():null;
        if(!estadoPublico||estadoPublico.abierta!==false||estadoPublico.mostrarResultados!==true){if(cancelPublico)cancelPublico();cancelPublico=null;resultadoPublico=null;renderPublico();return;}
        if(!cancelPublico){cancelPublico=fs.onSnapshot(fs.doc(db,'resultados',id),{includeMetadataChanges:true},r=>{if(g!==generacion)return;resultadoPublico=!r.metadata.fromCache&&!r.metadata.hasPendingWrites?r.data():null;renderPublico();},e=>{if(g!==generacion)return;resultadoPublico=null;cancelPublico=null;renderPublico();console.error(e);});}
        renderPublico();
    },e=>{if(g!==generacion)return;estadoPublico=null;resultadoPublico=null;reserva('No se pudo conectar con Firebase.');console.error(e);}));
}
async function publicar(fase){
    if(ocupado||!administradorActivo||!['campeon','reservar'].includes(fase))return;
    const id=finalActual,g=generacion;
    if(!confirm(fase==='reservar'?'¿Ocultar los resultados de '+id+'?':'¿Mostrar los resultados y revelar al campeón de '+id+' en la proyección pública?'))return;
    ocupado=true;renderDashboard();
    try{
        const cRef=fs.doc(db,'competencias',id),dRef=fs.doc(db,'desempates',id),rRef=fs.doc(db,'resultados',id);
        if(fase==='reservar'){await fs.updateDoc(cRef,{mostrarResultados:false});return;}
        const [regs,ev,vo]=await Promise.all(['evaluadores','evaluaciones','votosDesempate'].map(x=>fs.getDocsFromServer(fs.collection(db,x))));
        const filas=s=>s.docs.map(x=>({...x.data(),id:x.id}));
        await fs.runTransaction(db,async tx=>{
            const c=await tx.get(cRef),d=await tx.get(dRef),prev=await tx.get(rRef);
            if(g!==generacion||!administradorActivo)throw Error('Sesión modificada');
            const r=resumen(id,regs.docs.map(x=>x.id),filas(ev),filas(vo),d.data(),c.data());
            if(!r.publicable)throw Error('Resultado no resuelto o votación abierta');
            // Publicación y revelación en una sola transacción, sin fase intermedia.
            if(c.data().mostrarResultados && prev.data()?.fase==='campeon') return;
            // Solo agregados, nunca UID ni respuestas individuales.
            tx.set(rRef,{...r,version:1,fase,revelacion:Date.now()});
            tx.update(cRef,{mostrarResultados:true});
        });
    }catch(e){alert('No se pudo completar: '+e.message);console.error(e);}
    finally{ocupado=false;renderDashboard();}
}
async function iniciar(){
    configurarEquipos();reserva('Conectando con Firebase…');
    try{
        const cfg=await import('./firebase-config.js');
        if(cfg.app.options.projectId!=='liga-ip-mx-2026-demo') throw Error('Conexión no DEMO bloqueada');
        fs=await import('https://www.gstatic.com/firebasejs/'+VERSION_FIREBASE+'/firebase-firestore.js');
        sdkAuth=await import('https://www.gstatic.com/firebasejs/'+VERSION_FIREBASE+'/firebase-auth.js');
        if(proyeccion){
            const apps=await import('https://www.gstatic.com/firebasejs/'+VERSION_FIREBASE+'/firebase-app.js');
            const app=apps.initializeApp(cfg.auth.app.options,'proyeccion');
            auth=sdkAuth.initializeAuth(app,{persistence:sdkAuth.inMemoryPersistence});db=fs.getFirestore(app);
            await sdkAuth.signInAnonymously(auth);escucharPublico();return;
        }
        db=cfg.dbAdmin;auth=cfg.authAdmin;await auth.authStateReady();
        sdkAuth.onAuthStateChanged(auth,async u=>{
            cancelar();const g=generacion; $('controlPublicacion').hidden=true; $('btnSalirMarcador').hidden=true; reserva('Verificando sesión…');
            try{const ok=u?.uid===UID_ADMIN&&(await u.getIdTokenResult()).signInProvider==='password';if(g!==generacion)return;
                if(!ok){reserva('Inicia sesión en el Centro de Control o abre la proyección pública.');mostrarEstado('● ACCESO RESTRINGIDO','#ff7777');return;}
                administradorActivo=true;$('btnSalirMarcador').hidden=false;escucharPrivado();renderDashboard();seleccionarFinal(finalActual,true);
            }catch(e){reserva('No se pudo verificar la sesión.');console.error(e);}
        });
    }catch(e){reserva('Error de conexión: '+e.message);mostrarEstado('● ERROR DE CONEXIÓN','#ff7777');console.error(e);}
}
$('btnCentro').hidden=proyeccion;
$('btnCentro').onclick=()=>location.href='admin.html';
$('btnSalirMarcador').onclick=async()=>{if(!administradorActivo || proyeccion)return;try{await sdkAuth.signOut(auth);location.href='admin.html';}catch(e){alert('No se pudo cerrar sesión: '+e.message);}};
for(const [id,boton] of [['liguilla','btnLiguilla'],['recopa','btnRecopa']]) {
    $(boton).hidden=seguirAdministrador;
    $(boton).onclick=()=>seleccionarFinal(id,!proyeccion);
}
$('btnPantalla').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{alert('Utiliza F11 para pantalla completa.');}};
$('btnPublicar').onclick=()=>publicar('campeon');$('btnReservar').onclick=()=>publicar('reservar');
$('btnProyeccion').onclick=()=>{
    if(!administradorActivo || proyeccion) return;
    if(ventanaProyeccion && !ventanaProyeccion.closed) {
        seleccionarFinal(finalActual,true);
        ventanaProyeccion.focus(); return;
    }
    seleccionarFinal(finalActual,true);
    ventanaProyeccion=window.open('dashboard.html?vista=publica&seguir=1&final='+finalActual,'proyeccionLigaDemoUnica');
    if(!ventanaProyeccion) { alert('Permite las ventanas emergentes para abrir la proyección.'); return; }
    ventanaProyeccion.focus();
};
let inicial=parametrosVista.get('final');
if(!proyeccion && !inicial) { try { inicial=localStorage.getItem(claveFinalProyeccion); } catch {} }
if(['liguilla','recopa'].includes(inicial))finalActual=inicial;
iniciar();

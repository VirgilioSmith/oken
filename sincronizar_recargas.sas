/*==============================================================
    VALIDACION DE FUENTES | RECARGAS PREPAGO  (VERSION OPTIMIZADA)

    OBJETIVO:
    SINCRONIZAR NEON Y EDW CON UNA HORA DE SEGURIDAD.

    EJEMPLO:
    HORA ACTUAL:          10:00 AM
    ULTIMA HORA COMPLETA: 09:00 AM
    HORA DE CORTE:        08:00 AM

    NEON: HASTA 08:59:59
    EDW:  BLOQUE DE LAS 08:00 AM

    CAMBIOS PRINCIPALES VS. LA VERSION ANTERIOR:
    - NEON se lee UNA sola vez, ya filtrado (sin copia completa a WORK).
    - Las "ultimas horas" se buscan con MAX() sobre columnas limpias
      (sin funciones SAS dentro del WHERE) para permitir pushdown.
    - El WHERE del EDW usa solo comparaciones de columnas (pushdown).
    - FC_HORA_RECARGA se calcula en el mismo SELECT (se elimina un DATA).
    - La validacion final se hace sobre WORK, no releyendo BIDB.
    - Fecha de inicio parametrizada (una sola vez).
==============================================================*/

/* OPCIONAL PARA DIAGNOSTICO (descomentar para ver tiempos y pushdown)
OPTIONS FULLSTIMER;
OPTIONS SASTRACE=',,,d' SASTRACELOC=SASLOG NOSTSUFFIX;
*/

%MACRO SINCRONIZAR_RECARGAS(FECHA_INICIO='27NOV2026:00:00:00'DT);

    %LOCAL ULTIMA_FECHA_NEON
           ULTIMA_FECHA_EDW
           DIA_EDW
           DIA_SIG_EDW
           HORA_NUM_EDW
           HORA_CORTE
           HORA_CORTE_EXCLUSIVA
           DIA_CORTE
           DIA_SIG_CORTE
           H_CORTE
           HORA_FINAL_REAL
           HORA_FINAL_EDW;

    %LET ULTIMA_FECHA_NEON = .;
    %LET ULTIMA_FECHA_EDW  = .;
    %LET HORA_NUM_EDW      = .;
    %LET HORA_FINAL_REAL   = .;
    %LET HORA_FINAL_EDW    = .;


/*==============================================================
    1. ULTIMO REGISTRO DE NEON (CONSULTA LIVIANA)

    MAX() SOBRE LA COLUMNA CRUDA PARA QUE SE EJECUTE EN LA BD.
    LA NORMALIZACION A INICIO DE HORA SE HACE DESPUES.
==============================================================*/

PROC SQL NOPRINT;

    SELECT MAX(FECHA_HORA) FORMAT=BEST32.
    INTO :ULTIMA_FECHA_NEON TRIMMED
    FROM BIDB.SAS_TMP_RECARG_FREC_TIEMPO_REAL
    WHERE FECHA_HORA >= &FECHA_INICIO.;

QUIT;

%IF &SQLRC. > 4 %THEN %RETURN;


/*==============================================================
    2. ULTIMA FECHA Y ULTIMA HORA DEL EDW (DOS CONSULTAS LIVIANAS)

    PRIMERO LA ULTIMA FECHA; LUEGO LA MAYOR HORA DE ESE DIA.
    SOLO COMPARACIONES SOBRE COLUMNAS (SIN DHMS / DATEPART).
==============================================================*/

PROC SQL NOPRINT;

    SELECT MAX(t1.FC_RECARGA) FORMAT=BEST32.
    INTO :ULTIMA_FECHA_EDW TRIMMED
    FROM EDW.RB_VW_RECARGA_HORA t1
    WHERE t1.FC_RECARGA >= &FECHA_INICIO.;

QUIT;

%IF &SQLRC. > 4 %THEN %RETURN;

%IF "&ULTIMA_FECHA_NEON." = "." OR "&ULTIMA_FECHA_EDW." = "." %THEN %DO;

    %PUT ERROR: UNA DE LAS FUENTES NO CONTIENE INFORMACION.;

    %RETURN;

%END;

%LET DIA_EDW     = %SYSFUNC(INTNX(DTDAY, &ULTIMA_FECHA_EDW., 0, B), BEST32.);
%LET DIA_SIG_EDW = %SYSFUNC(INTNX(DTDAY, &ULTIMA_FECHA_EDW., 1, B), BEST32.);

PROC SQL NOPRINT;

    SELECT MAX(t1.HORA_RECARGA)
    INTO :HORA_NUM_EDW TRIMMED
    FROM EDW.RB_VW_RECARGA_HORA t1
    WHERE t1.FC_RECARGA >= &DIA_EDW.
          AND t1.FC_RECARGA <  &DIA_SIG_EDW.
          AND t1.HORA_RECARGA BETWEEN 0 AND 23;

QUIT;

%IF &SQLRC. > 4 %THEN %RETURN;

%IF "&HORA_NUM_EDW." = "." %THEN %DO;

    %PUT ERROR: EL EDW NO TIENE HORAS VALIDAS EN SU ULTIMO DIA.;

    %RETURN;

%END;


/*==============================================================
    3. CALCULAR HORA DE CORTE DEFINITIVA

    EJEMPLO:
    HORA ACTUAL:           10:00
    ULTIMA HORA COMPLETA:  09:00
    HORA DE CORTE:         08:00
    CORTE EXCLUSIVO NEON:  09:00
==============================================================*/

DATA _NULL_;

    HORA_ACTUAL = INTNX('DTHOUR', DATETIME(), 0, 'B');

    ULTIMA_HORA_COMPLETA = INTNX('DTHOUR', HORA_ACTUAL, -1, 'B');

    ULTIMA_HORA_REAL = INTNX('DTHOUR', &ULTIMA_FECHA_NEON., 0, 'B');

    ULTIMA_HORA_EDW = &DIA_EDW. + 3600 * &HORA_NUM_EDW.;

    HORA_DISPONIBLE = MIN(
        ULTIMA_HORA_COMPLETA,
        ULTIMA_HORA_REAL,
        ULTIMA_HORA_EDW
    );

    HORA_CORTE = INTNX('DTHOUR', HORA_DISPONIBLE, -1, 'B');

    HORA_CORTE_EXCLUSIVA = INTNX('DTHOUR', HORA_CORTE, 1, 'B');

    /* DESGLOSE DEL CORTE PARA FILTRAR EL EDW SIN FUNCIONES EN EL WHERE */
    DIA_CORTE     = INTNX('DTDAY', HORA_CORTE, 0, 'B');
    DIA_SIG_CORTE = INTNX('DTDAY', HORA_CORTE, 1, 'B');
    H_CORTE       = HOUR(HORA_CORTE);

    CALL SYMPUTX('HORA_CORTE',           PUT(HORA_CORTE,           BEST32.), 'L');
    CALL SYMPUTX('HORA_CORTE_EXCLUSIVA', PUT(HORA_CORTE_EXCLUSIVA, BEST32.), 'L');
    CALL SYMPUTX('DIA_CORTE',            PUT(DIA_CORTE,            BEST32.), 'L');
    CALL SYMPUTX('DIA_SIG_CORTE',        PUT(DIA_SIG_CORTE,        BEST32.), 'L');
    CALL SYMPUTX('H_CORTE',              H_CORTE,                            'L');

    FORMAT HORA_ACTUAL
           ULTIMA_HORA_COMPLETA
           ULTIMA_HORA_REAL
           ULTIMA_HORA_EDW
           HORA_DISPONIBLE
           HORA_CORTE
           HORA_CORTE_EXCLUSIVA DATETIME20.;

    PUT HORA_ACTUAL=;
    PUT ULTIMA_HORA_COMPLETA=;
    PUT ULTIMA_HORA_REAL=;
    PUT ULTIMA_HORA_EDW=;
    PUT HORA_DISPONIBLE=;
    PUT HORA_CORTE=;
    PUT HORA_CORTE_EXCLUSIVA=;

RUN;

%IF &SYSERR. > 4 %THEN %RETURN;


/*==============================================================
    4. CARGAR NEON YA FILTRADO (UNA SOLA LECTURA)

    EL WHERE= SE ENVIA A LA BASE DE DATOS: SOLO VIAJAN A WORK LAS
    FILAS DENTRO DE LA VENTANA. YA NO HAY SEGUNDA PASADA.
    (SI SOLO SE USAN ALGUNAS COLUMNAS, AGREGAR KEEP=(...))
==============================================================*/

DATA WORK.SAS_TMP_RECARG_FREC_PRUEBA;

    SET BIDB.SAS_TMP_RECARG_FREC_TIEMPO_REAL(
        WHERE=(
            FECHA_HORA >= &FECHA_INICIO.
            AND FECHA_HORA < &HORA_CORTE_EXCLUSIVA.
        )
    );

RUN;

%IF &SYSERR. > 4 %THEN %RETURN;


/*==============================================================
    5. SUMARIZAR FUENTE EDW

    - WHERE SOLO CON COMPARACIONES DE COLUMNAS.
    - CORTE: DIAS ANTERIORES COMPLETOS; EL DIA DE CORTE HASTA
      LA HORA DE CORTE.
    - FC_HORA_RECARGA SE CALCULA AQUI (SE ELIMINA EL DATA DEL
      PASO 8 ANTERIOR).
    - GROUP BY POSICIONAL (EVITA CALCULATED).
==============================================================*/

PROC SQL;

    CREATE TABLE WORK.RB_VW_RECARGA AS

    SELECT

        /* 1: FECHA NORMALIZADA */
        DHMS(DATEPART(t1.FC_RECARGA), 0, 0, 0)
            AS FC_RECARGA FORMAT=DATETIME20.,

        /* 2 */
        t1.HORA_RECARGA,

        /* 3: FECHA + HORA */
        DHMS(DATEPART(t1.FC_RECARGA), t1.HORA_RECARGA, 0, 0)
            AS FC_HORA_RECARGA FORMAT=DATETIME20.,

        /* 4 */
        t1.FC_ACTIVACION_LINEA,

        /* 5: RANGO DE RECARGA */
        CASE
            WHEN t1.MONTO_RECARGA IS MISSING THEN 'Sin monto'
            WHEN t1.MONTO_RECARGA <= 100     THEN '1.Menor o igual a 100'
            WHEN t1.MONTO_RECARGA <= 250     THEN '2.Entre 100 y 250'
            WHEN t1.MONTO_RECARGA <= 500     THEN '3.Entre 250 y 500'
            WHEN t1.MONTO_RECARGA <= 750     THEN '4.Entre 500 y 750'
            WHEN t1.MONTO_RECARGA <= 1000    THEN '5.Entre 750 y 1,000'
            WHEN t1.MONTO_RECARGA <= 1250    THEN '6.Entre 1,000 y 1,250'
            WHEN t1.MONTO_RECARGA <= 1500    THEN '7.Entre 1,250 y 1,500'
            WHEN t1.MONTO_RECARGA <= 1750    THEN '8.Entre 1,500 y 1,750'
            ELSE '9.Mayor a 1,750'
        END AS RANGO_RECARGA LENGTH=25,

        /* 6 A 9: DIMENSIONES */
        t1.AGRUPACION_FINANZAS_LINEA,
        t1.AGRUPACION_VENTAS_LINEA,
        t1.DESC_PROVINCIA_CELDA,
        t1.IND_ORIGEN_CELDA,

        /* METRICAS */
        COUNT(t1.ID_CLNT)           AS RECARGAS,
        COUNT(DISTINCT t1.ID_CLNT)  AS CLIENTES,
        SUM(t1.MONTO_RECARGA)       AS MONTO_RECARGA,
        SUM(t1.MONTO_BONO)          AS MONTO_BONO,
        SUM(t1.MONTO_REVERSO)       AS MONTO_REVERSO

    FROM EDW.RB_VW_RECARGA_HORA t1

    WHERE t1.FC_RECARGA >= &FECHA_INICIO.
          AND t1.FC_RECARGA <  &DIA_SIG_CORTE.
          AND t1.HORA_RECARGA BETWEEN 0 AND 23
          AND (
                 t1.FC_RECARGA < &DIA_CORTE.
              OR t1.HORA_RECARGA <= &H_CORTE.
          )

    GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9;

QUIT;

%IF &SQLRC. > 4 %THEN %RETURN;


/*==============================================================
    6. ULTIMA HORA DE CADA FUENTE (DESDE WORK, YA EN LOCAL)
==============================================================*/

PROC SQL NOPRINT;

    SELECT MAX(INTNX('DTHOUR', FECHA_HORA, 0, 'B')) FORMAT=BEST32.
    INTO :HORA_FINAL_REAL TRIMMED
    FROM WORK.SAS_TMP_RECARG_FREC_PRUEBA;

    SELECT MAX(FC_HORA_RECARGA) FORMAT=BEST32.
    INTO :HORA_FINAL_EDW TRIMMED
    FROM WORK.RB_VW_RECARGA;

QUIT;

%IF &SQLRC. > 4 %THEN %RETURN;


/*==============================================================
    7. VALIDAR SINCRONIZACION DE AMBAS FUENTES
==============================================================*/

%IF "&HORA_FINAL_REAL." = "."
    OR "&HORA_FINAL_EDW." = "."
    OR "&HORA_FINAL_REAL." NE "&HORA_CORTE."
    OR "&HORA_FINAL_EDW."  NE "&HORA_CORTE."
%THEN %DO;

    %PUT ERROR: LAS FUENTES NO FINALIZAN EN LA HORA DE CORTE.;
    %PUT ERROR: NEON=&HORA_FINAL_REAL. EDW=&HORA_FINAL_EDW. CORTE=&HORA_CORTE..;
    %PUT ERROR: NO SE MODIFICARAN LAS TABLAS BIDB.;

    %RETURN;

%END;

%PUT NOTE: AMBAS FUENTES ESTAN SINCRONIZADAS.;


/*==============================================================
    8. PUBLICAR NEON EN BIDB

    SI EL MOTOR LO SOPORTA, USAR CARGA MASIVA, POR EJEMPLO:
      DATA BIDB.X(BULKLOAD=YES); ...   (ORACLE / SQL SERVER)
      DATA BIDB.X(FASTLOAD=YES); ...   (TERADATA)
==============================================================*/

%IF %SYSFUNC(EXIST(BIDB.SAS_TMP_RECARG_FREC_PRUEBA)) %THEN %DO;

    PROC SQL;
        DROP TABLE BIDB.SAS_TMP_RECARG_FREC_PRUEBA;
    QUIT;

    %IF &SQLRC. > 4 %THEN %RETURN;

%END;

DATA BIDB.SAS_TMP_RECARG_FREC_PRUEBA;

    SET WORK.SAS_TMP_RECARG_FREC_PRUEBA;

RUN;

%IF &SYSERR. > 4 %THEN %RETURN;


/*==============================================================
    9. PUBLICAR EDW EN BIDB
==============================================================*/

%IF %SYSFUNC(EXIST(BIDB.RB_VW_RECARGA_HORA_PRUEBA)) %THEN %DO;

    PROC SQL;
        DROP TABLE BIDB.RB_VW_RECARGA_HORA_PRUEBA;
    QUIT;

    %IF &SQLRC. > 4 %THEN %RETURN;

%END;

DATA BIDB.RB_VW_RECARGA_HORA_PRUEBA;

    SET WORK.RB_VW_RECARGA;

RUN;

%IF &SYSERR. > 4 %THEN %RETURN;


/*==============================================================
    10. VALIDACION FINAL (SOBRE WORK, SIN RELEER BIDB)
==============================================================*/

PROC SQL;

    SELECT
        'NEON' AS FUENTE LENGTH=20,
        MIN(FECHA_HORA) AS PRIMER_REGISTRO FORMAT=DATETIME20.,
        MAX(FECHA_HORA) AS ULTIMO_REGISTRO FORMAT=DATETIME20.,
        MAX(INTNX('DTHOUR', FECHA_HORA, 0, 'B'))
            AS HORA_ALINEADA FORMAT=DATETIME20.,
        COUNT(*) AS REGISTROS
    FROM WORK.SAS_TMP_RECARG_FREC_PRUEBA

    UNION ALL

    SELECT
        'EDW' AS FUENTE,
        MIN(FC_HORA_RECARGA) AS PRIMER_REGISTRO FORMAT=DATETIME20.,
        MAX(FC_HORA_RECARGA) AS ULTIMO_REGISTRO FORMAT=DATETIME20.,
        MAX(FC_HORA_RECARGA) AS HORA_ALINEADA   FORMAT=DATETIME20.,
        COUNT(*) AS REGISTROS
    FROM WORK.RB_VW_RECARGA;

QUIT;

%MEND SINCRONIZAR_RECARGAS;


/*==============================================================
    11. EJECUTAR PROCESO

    LA FECHA DE INICIO SE CAMBIA EN UN SOLO LUGAR.
    EJEMPLO DE VENTANA MOVIL DE 14 DIAS:
    %SINCRONIZAR_RECARGAS(
        FECHA_INICIO=%SYSFUNC(INTNX(DTDAY, %SYSFUNC(DATETIME()), -14, B))
    );
==============================================================*/

%SINCRONIZAR_RECARGAS;

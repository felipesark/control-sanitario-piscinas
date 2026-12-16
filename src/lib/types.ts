export type Frecuencia = "diaria" | "semanal" | "mensual" | "trimestral" | "anual" | "eventual";

export type ValorAceptable = "aceptable" | "no_aceptable";

export type AptitudEstanque = "apto" | "no_apto";

/** Primera medicion (inicio), segunda (cierre) y tercera opcional de verificacion (Anexo A). */
export type MomentoDia = "inicio" | "cierre" | "verificacion";

/** Flujo operativo del día (no es un formulario de una sola vez). */
export type FaseOperacion = "inicio" | "cierre";

export type EstadoRegistroDia = "en_progreso" | "cerrado";

/** IA = Instalacion Acuatica (piscina). ES = Estructura Similar (spa/jacuzzi). */
export type TipoEstructura = "IA" | "ES";

/**
 * Categoria normativa (Especial / 1° / 2° / 3°).
 * Indexa el motor de rangos junto con IA/ES.
 * Los valores numericos del Anexo I deben confirmarse visualmente antes de activarlos.
 */
export type CategoriaInstalacion = "especial" | "primera" | "segunda" | "tercera";

export type PresentacionEstanque = "cubierta" | "descubierta";

export interface ProgresoDia {
  inicio: boolean;
  cierre: boolean;
}

export interface HorasFase {
  inicio: string;
  cierre: string;
}

export interface Operador {
  id: string;
  nombre: string;
  identificacion: string;
  /** PIN de 4 numeros para firmar: solo se guarda su hash (SHA-256 con sal). */
  pinHash?: string;
  pinSalt?: string;
}

/** Quien firmo un momento del dia con su PIN. */
export interface FirmaPin {
  personaId: string;
  nombre: string;
  rol: "Piscinero" | "Salvavidas";
  fecha: string;
}

export type TipoEvento =
  | "contaminacion"
  | "accidente"
  | "derrame"
  | "averia"
  | "cierre_temporal"
  | "vaciado"
  | "retrolavado"
  | "plaguicidas"
  | "observacion";

/** Evento del libro: hora, persona y estanque se anotan solos. */
export interface EventoEstanque {
  id: string;
  tipo: TipoEvento;
  hora: string;
  nota: string;
  firma: FirmaPin;
}

/** Datos del establecimiento (administracion). */
export interface Establecimiento {
  id: string;
  razonSocial: string;
  representanteLegal: string;
  administrador: string;
  operadores: Operador[];
  direccion: string;
  municipio: string;
  localidad: string;
  telefonoFijo: string;
  telefonoMovil: string;
  nit: string;
  email: string;
  salvavidas: Operador[];
}

/** Zona humeda: varias instalaciones pueden compartir el conteo de banistas. */
export interface ZonaHumeda {
  id: string;
  nombre: string;
}

export type Desinfectante = "cloro_liquido" | "cloro_pastillas" | "cloracion_salina";
export type TipoFiltro = "arena_vidrio" | "cartucho";
export type MetodoReposicion = "medidor" | "minutos" | "centimetros" | "m3";
export type UnidadProducto = "kg" | "g" | "L" | "mL" | "pastillas";
export type FuncionProducto =
  | "desinfectante"
  | "elevador_ph"
  | "reductor_ph"
  | "neutralizador"
  | "elevador_alcalinidad"
  | "reductor_alcalinidad"
  | "elevador_calcio"
  | "otro";
export type TipoEquipo =
  | "motobomba"
  | "clorador"
  | "dosificador"
  | "filtro"
  | "flujometro"
  | "manometro"
  | "calentador"
  | "otro";
export type RevisionEquipo = "semanal" | "mensual" | "trimestral" | "ninguna";

export interface ProductoQuimico {
  id: string;
  nombre: string;
  funcion: FuncionProducto;
  unidad: UnidadProducto;
  /** Concentracion del producto en %. */
  concentracion: number | null;
}

export interface Equipo {
  id: string;
  tipo: TipoEquipo;
  nombre: string;
  marcaModelo: string;
  potencia: number | null;
  potenciaUnidad: "HP" | "kW";
  registraHoras: boolean;
  revision: RevisionEquipo;
}

export interface FranjaOcupacion {
  inicio: string;
  fin: string;
}

/** Configuracion operativa del estanque (documento del operador, v2). */
export interface OperacionEstanque {
  desinfectante: Desinfectante | null;
  tipoFiltro: TipoFiltro | null;
  presionNormalPsi: number | null;
  caudalLmin: number | null;
  profundidadMin: number | null;
  profundidadMedia: number | null;
  profundidadMax: number | null;
  franjaSemana: FranjaOcupacion;
  franjaFinDeSemana: FranjaOcupacion;
  metodoReposicion: MetodoReposicion | null;
  productos: ProductoQuimico[];
  /** Ids de DISPOSITIVOS_SEGURIDAD instalados; solo esos salen en la revision diaria. */
  dispositivosInstalados: string[];
  tieneLavapies: boolean;
  tieneAtracciones: boolean;
  equipos: Equipo[];
  /** Horario que define el operador. Indice 0 = domingo ... 6 = sabado. */
  diasAbiertos: boolean[];
  horaApertura: string;
}

export interface Instalacion {
  id: string;
  operacion: OperacionEstanque;
  zonaHumedaId: string;
  nombre: string;
  tipoEstructura: TipoEstructura;
  /** Pendiente de reglas de rangos por categoria — no inventar. */
  categoria: CategoriaInstalacion | null;
  presentacion: PresentacionEstanque;
  usoColectiva: boolean;
  usoPublico: boolean;
  usoParticular: boolean;
  largo: number | null;
  ancho: number | null;
  diametro: number | null;
  profundidad: number | null;
  volumen: number | null;
  areaSuperficial: number | null;
  maximoBanistas: number | null;
  fuenteAguaPotable: boolean;
  fuenteAguaNatural: boolean;
  sistemaRecirculacion: boolean;
  sistemaRenovacionContinua: boolean;
  sistemaDesalojo: boolean;
  sistemaRestringido: boolean;
  sistemaEspecial: boolean;
}

export interface ConteoBanistasZona {
  zonaHumedaId: string;
  fecha: string;
  numeroBanistas: number;
}

/**
 * Vista plana legado (establecimiento + instalacion activa).
 * Se mantiene para sync/PDF y migracion.
 */
export interface ConfiguracionInstalacion {
  razonSocial: string;
  representanteLegal: string;
  administrador: string;
  operadores: Operador[];
  direccion: string;
  municipio: string;
  localidad: string;
  telefonoFijo: string;
  telefonoMovil: string;
  nit: string;
  email: string;
  salvavidas: Operador[];
  nombreEstanque: string;
  tipoEstructura: TipoEstructura;
  categoria: CategoriaInstalacion | null;
  usoColectiva: boolean;
  usoPublico: boolean;
  usoParticular: boolean;
  presentacionDescubierta: boolean;
  presentacionCubierta: boolean;
  largo: number | null;
  ancho: number | null;
  diametro: number | null;
  profundidad: number | null;
  volumen: number | null;
  areaSuperficial: number | null;
  maximoBanistas: number | null;
  fuenteAguaPotable: boolean;
  fuenteAguaNatural: boolean;
  sistemaRecirculacion: boolean;
  sistemaRenovacionContinua: boolean;
  sistemaDesalojo: boolean;
  sistemaRestringido: boolean;
  sistemaEspecial: boolean;
  zonaHumedaId: string;
  zonaHumedaNombre: string;
  operacion: OperacionEstanque;
}

export interface CondicionesOperacion {
  horaInicio: string;
  horaFinal: string;
  temperaturaAire: number | null;
  humedadRelativa: number | null;
  numeroBanistas: number | null;
  horasFiltracion: number | null;
  presionTrabajo: number | null;
  volumenRecirculado: number | null;
  nivelAguaProfundidad: number | null;
  volumenAguaSuministrada: number | null;
  velocidadFlujo: number | null;
  periodoRecirculacion: number | null;
  co2: number | null;
  caudalFlujometro: number | null;
  cloradorFuncionando: boolean | null;
}

export interface CalidadFisica {
  color: ValorAceptable | null;
  materiaFlotante: ValorAceptable | null;
  olor: ValorAceptable | null;
  transparencia: ValorAceptable | null;
}

export interface ValoresPorMomento {
  inicio: number | null;
  cierre: number | null;
  verificacion: number | null;
}

export interface CalidadQuimica {
  potencialOxidacion: ValoresPorMomento;
  turbidez: number | null;
  ph: ValoresPorMomento;
  temperatura: number | null;
  conductividad: number | null;
  cloroLibre: ValoresPorMomento;
  /** Calculado: total menos libre. */
  cloroCombinado: ValoresPorMomento;
  cloroTotal: ValoresPorMomento;
  cloruros: number | null;
  acidoCianurico: number | null;
  alcalinidadTotal: number | null;
  durezaCalcica: number | null;
  aluminio: number | null;
  bromoLibre: number | null;
  bromoTotal: number | null;
  amonioIon: number | null;
  cobre: number | null;
  hierro: number | null;
  plata: number | null;
}

export interface CalidadMicrobiologica {
  heterotrofos: number | null;
  coliformesTermotolerantes: number | null;
  escherichiaColi: number | null;
  pseudomonaAeruginosa: number | null;
  cryptosporidium: number | null;
  giardia: number | null;
}

export interface IndicesAgua {
  indiceLangelier: number | null;
  indiceRiesgo: number | null;
}

export interface AjustesAgua {
  huboDosificacion: boolean;
  cloroResidualDosificado: number | null;
  cloroResidualUnidad: "kg" | "L";
  phAlto: number | null;
  phAltoUnidad: "kg" | "L";
  phBajo: number | null;
  phBajoUnidad: "kg" | "L";
  cloraminasDosificado: number | null;
  cloraminasUnidad: "kg" | "L";
  acidoCianuricoReposicion: number | null;
  durezaReposicion: number | null;
  turbidezCoagulante: number | null;
  conductividadReposicion: number | null;
  accidenteContaminacion: boolean;
  colorDosificado: number | null;
  colorUnidad: "kg" | "L";
  tiempoContactoMinimo: number | null;
  tiempoRestablecimientoMin: number | null;
  aptitudPostAccidente: AptitudEstanque | null;
}

/** Instantanea firmada; las correcciones posteriores no la alteran. */
export interface CorreccionRegistro {
  id: string;
  creadoEn: string;
  motivo: string;
  /** Copia inmutable del registro tal como estaba firmado antes de la correccion. */
  snapshotFirmado: RegistroDiario;
}

export type MotivoFalla = "danado" | "sucio" | "no_funciona" | "hongos" | "otro";

export interface ProductoAplicado {
  productoId: string;
  cantidad: number;
  fase: FaseOperacion;
}

export interface RegistroDiario {
  id: string;
  /** Resuelto al guardar el inicio: horario del operador o "Hoy no abrimos / Hoy si abrimos". */
  abiertoAlPublico: boolean | null;
  tardio: { inicio: boolean; cierre: boolean };
  motivoFueraFranja: string;
  productosAplicados: ProductoAplicado[];
  noAplicoProductos: boolean;
  otrosElementos: Record<string, ValorAceptable | null>;
  /** Que pasa con un dispositivo u otro elemento "No aceptable". */
  fallas: Record<string, MotivoFalla>;
  horasEquipos: Record<string, number | null>;
  reposicion: { hubo: boolean | null; valor: number | null; m3: number | null };
  lavadoFiltroHora: string;
  mantenimientoPor: Record<string, "operador" | "proveedor">;
  instalacionId: string;
  fecha: string;
  estadoDia: EstadoRegistroDia;
  progreso: ProgresoDia;
  horasFase: HorasFase;
  operadorId: string;
  salvavidasId: string;
  condiciones: CondicionesOperacion;
  calidadFisica: CalidadFisica;
  calidadQuimica: CalidadQuimica;
  calidadMicrobiologica: CalidadMicrobiologica;
  indices: IndicesAgua;
  ajustes: AjustesAgua;
  dispositivosSeguridad: Record<string, ValorAceptable | null>;
  evaluacionEstanque: AptitudEstanque | null;
  labores: Record<string, boolean>;
  mantenimiento: Record<string, boolean>;
  incidencias: string;
  observaciones: string;
  firmaOperador: string | null;
  firmaFecha: string | null;
  /** Firmas con PIN por momento (inicio, cierre y medicion de verificacion). */
  firmas: Partial<Record<MomentoDia, FirmaPin>>;
  /** Hora de la medicion de verificacion ("Nueva medicion"); vacia si no hubo. */
  horaVerificacion: string;
  eventos: EventoEstanque[];
  bloqueado: boolean;
  /** Rastro de correcciones posteriores a firmas previas. */
  correcciones: CorreccionRegistro[];
  actualizadoEn: string;
}

export interface VisitaInspeccion {
  id: string;
  fecha: string;
  hora: string;
  autoridadSanitaria: string;
  conceptoEmitido: string;
  funcionarioNombre: string;
  funcionarioCargo: string;
}

export interface AppData {
  /** Alias de instalacionActivaId (compat sync/billing). */
  instalacionId: string;
  instalacionActivaId: string;
  establecimiento: Establecimiento;
  zonasHumedas: ZonaHumeda[];
  instalaciones: Instalacion[];
  conteosBanistas: ConteoBanistasZona[];
  /** Vista plana de la instalacion activa + establecimiento. */
  configuracion: ConfiguracionInstalacion;
  /**
   * Tabla configurable de rangos (tipo x categoria).
   * Produccion deshabilitada hasta confirmacion visual del Anexo I.
   */
  rangosCatalogo: import("./rangos/types").CatalogoRangos;
  ultimaSincronizacion: string | null;
  registros: RegistroDiario[];
  visitas: VisitaInspeccion[];
}

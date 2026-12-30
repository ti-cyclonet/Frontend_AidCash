export type IncomeFrequency = 'quincenal' | 'mensual';
export type ExtraIncomeTemporality = 'una_vez' | 'definido' | 'indefinido';

// ─── Phase 3: Social ──────────────────────────────────────────────────────────

export type ConnectionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';
export type ConnectionRole = 'FRIEND' | 'FAMILY' | 'PARTNER';
export type LoanStatus = 'PENDING_APPROVAL' | 'PENDING_BORROWER_CONFIRMATION' | 'ACTIVE' | 'REJECTED' | 'PAID';
export type LoanPaymentStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';

export interface SocialUser {
  id: string;
  nombre: string;
  correo?: string; // el buscador de usuarios nunca lo devuelve — opcional a propósito
  username?: string;
  avatarUrl?: string | null;
}

export interface Connection {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: ConnectionStatus;
  role: ConnectionRole;
  /** Rol propuesto por roleChangeRequestedBy, esperando que la OTRA persona
   * lo apruebe — null cuando no hay ninguna solicitud de cambio pendiente. */
  pendingRole?: ConnectionRole | null;
  roleChangeRequestedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  requester?: SocialUser;
  addressee?: SocialUser;
}

// ─── Fase 4: Social gamificado (racha entre amigos, jardines vecinos, riego) ──

export interface FriendGardenEntry {
  connectionId: string;
  peer: SocialUser;
  streak: number;
  streakMejor: number;
  badgesCount: number;
  health: number;
  /** Nivel del árbol (1-6) para la vista previa en Jardines vecinos */
  nivel?: number;
  wateredByMeToday: boolean;
}

export interface FriendsGardenResponse {
  friends: FriendGardenEntry[];
  friendsWhoWateredYouToday: number;
  you: { streak: number; streakMejor: number; badgesCount: number; health: number };
}

export interface SharedPocketContribution {
  [userId: string]: number;
}

export interface ConnectionSharedPocket {
  id: string;
  nombre: string;
  balance: number;
  meta: number;
  deadline: string | null;
  members: { id: string; nombre: string; role: string }[];
  recentDeposits: SharedDeposit[];
  contributions: SharedPocketContribution;
}

export interface ConnectionSharedLoan {
  id: string;
  amount: number;
  remainingAmount: number;
  status: LoanStatus;
  descripcion?: string | null;
  lenderId: string;
  borrowerId: string;
  createdAt: string;
  recentPayments: LoanPayment[];
}

export interface ConnectionSharedResponse {
  /** Insignias que la otra persona muestra en su tarjeta (máximo 3) */
  insignias?: string[]
  connection: {
    id: string; role: ConnectionRole; createdAt: string;
    pendingRole?: ConnectionRole | null; roleChangeRequestedBy?: string | null;
  };
  peer: SocialUser;
  pockets: ConnectionSharedPocket[];
  loans: ConnectionSharedLoan[];
}

export interface SharedDeposit {
  id: string;
  sharedPocketId: string;
  userId: string;
  monto: number;
  nota?: string;
  createdAt: string;
}

export interface MiembroBolsillo {
  id: string;
  nombre: string;
  role?: string;
  /** Lo que ha puesto en total (aportes menos retiros aprobados) */
  aportado?: number;
}

export interface SharedPocket {
  id: string;
  nombre: string;
  /** Entre amigos, familiar o en pareja (decide quién puede estar) */
  tipoGrupo?: "AMIGOS" | "FAMILIA" | "PAREJA";
  balance: number;
  meta: number;
  createdAt: string;
  members?: MiembroBolsillo[];
  deposits?: SharedDeposit[];
}

export interface LoanPayment {
  id: string;
  loanId: string;
  userId: string;
  monto: number;
  nota?: string;
  status: LoanPaymentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Loan {
  id: string;
  lenderId: string;
  borrowerId: string;
  amount: number;
  remainingAmount: number;
  descripcion?: string;
  dueDate?: string;
  /** Fecha en que se paga ("YYYY-MM-DD") y días que faltan (negativo = atrasado). */
  fechaCompromiso?: string | null;
  diasParaCompromiso?: number | null;
  /** A cuotas: fechaCompromiso es la primera y las demás siguen cada quincena o mes. */
  cuotas?: number;
  frecuenciaCuotas?: "quincenal" | "mensual";
  /** Lo que se repartió en cuotas (saldo al armar el plan); null = el monto */
  baseCuotas?: number | null;
  cuotasPagadas?: number;
  /** Préstamo grupal: el mismo id en el préstamo de cada prestamista */
  grupoId?: string | null;
  grupoTipo?: 'AMIGOS' | 'FAMILIA' | 'PAREJA' | null;
  /** La próxima cuota por pagar (fecha "YYYY-MM-DD") */
  proximaCuota?: { numero: number; fecha: string | null; monto: number } | null;
  status: LoanStatus;
  /** Tasa de interés que el prestamista propuso (0-100). Solo tiene sentido
   * junto con montoOriginal mientras el préstamo espera confirmación del
   * deudor (PENDING_BORROWER_CONFIRMATION). */
  tasaInteres?: number | null;
  /** Monto original solicitado, antes de sumarle el interés propuesto. */
  montoOriginal?: number | null;
  /** Préstamo que ya existía antes de Kiri: se confirma sin mover plata. */
  sinDesembolso?: boolean;
  /** Quién lo registró (el otro lo confirma). */
  creadoPorId?: string | null;
  createdAt: string;
  updatedAt: string;
  lender?: SocialUser;
  borrower?: SocialUser;
  payments?: LoanPayment[];
}

export interface User {
  id: string;
  nombre: string;
  correo: string;
  frecuencia_ingreso: IncomeFrequency;
  saldo_ahorro_total: number;
  /** Ingreso fijo por periodo. Migrado desde localStorage. */
  ingreso_base: number;
  /** true cuando el usuario completó el wizard de onboarding. */
  onboarding_done: boolean;
  /** Meta de ahorro total que el usuario quiere alcanzar. Default 5000. */
  meta_ahorro_global: number;
}

export interface ExtraIncome {
  id: string;
  userId: string;
  nombre: string;
  monto: number;
  temporalidad: ExtraIncomeTemporality;
  mesesRestantes: number | null; // null = indefinido o una_vez ya registrado
  fechaRecepcion?: string | null;
}

export type DebtPriority = 'alta' | 'media' | 'baja';
export type DebtStatus = 'activa' | 'saldada' | 'vencida';
export type DebtFrequency = 'mensual' | 'quincenal';
export type FixedExpenseCategory = 'vivienda' | 'servicios' | 'internet' | 'transporte' | 'educacion' | 'salud' | 'suscripciones' | 'otro';
export type FixedExpenseFrequency = 'mensual' | 'quincenal' | 'semanal' | 'anual';

/** PRESTAMO se termina; TARJETA_CREDITO y CREDITO_COMPRAS (Addi, Sistecrédito…) son cupos que se reutilizan. */
export type DebtType = 'PRESTAMO' | 'TARJETA_CREDITO' | 'CREDITO_COMPRAS';

export interface Debt {
  id: string;
  userId: string;
  nombre: string;
  tipoDeuda: DebtType;
  montoTotal: number;
  saldoRestante: number;
  cuotaPeriodo: number;
  /** Plata que de verdad se pagó este periodo (puede ser distinta de la cuota); null si nada */
  montoPagadoEstePeriodo?: number | null;
  /** Falta por pagar de la cuota de este periodo (0 = resuelta) */
  faltaEstePeriodo?: number;
  /** La cuota que viene (puede ser otra si la editó con la de ahora ya pagada) */
  cuotaSiguiente?: number;
  faltaSiguiente?: number;
  /** Dijo "ya la pagué": está resuelta pero no salió plata de la billetera */
  pagadoPorFuera?: boolean;
  /** Nada que cobrar este periodo (tarjeta sin saldo facturado) */
  sinCobro?: boolean;
  /** "Pago total": saldo + interés pendiente del periodo (lo que la deja en $0) */
  pagoTotal?: number;
  tasaInteres?: number | null;
  acreedor: string;
  frecuenciaPago: DebtFrequency;
  diasPago: string; // "15" o "15,30"
  pagadoEstePeriodo: boolean;
  estado: DebtStatus;
  prioridad: DebtPriority;
  pagoAutomatico?: boolean;
  budgetCategoryId?: string | null;
  // Deuda compartida (Social > Deudas, solo pareja/familia) — informativo,
  // no cambia cómo se paga esta deuda.
  esCompartida?: boolean;
  connectionId?: string | null;
  montoParticipanteA?: number | null;
  montoParticipanteB?: number | null;
  nombreParticipanteB?: string | null;
  /** true si se creó como "obligación nueva, empieza el próximo periodo" y ese
   * periodo todavía no llega — ver activoDesdePeriodo en el backend. */
  pendienteProximoPeriodo?: boolean;
  /** Pagos registrados en el periodo actual — si hay más de uno (cuota +
   * abonos), "Deshacer pago" pregunta si deshacer solo el último o todos. */
  pagosPeriodo?: PagosPeriodo;
  /** Cuota normal, sin el ajuste "solo este periodo" (cuotaPeriodo ya trae el ajuste si aplica). */
  cuotaBase?: number;
  /** La cambió "solo este periodo": la próxima vuelve a ser la normal */
  cuotaSoloEstePeriodo?: boolean;
  /** Periodo con que se etiquetan sus pagos ahora ("2026-11", "2026-11-Q2") */
  periodoActual?: string;
  activoDesdePeriodo?: string | null;
  periodoSiguiente?: string;
  montoAdelantado?: number | null;
  proximaCuotaCubierta?: boolean;
  /** Cuotas de periodos ya cerrados que quedaron sin cubrir, de la más antigua a la más reciente. */
  atrasos?: CuotaAtrasada[];
  montoAtrasado?: number;
  /** Tarjeta o crédito de compras (Addi, Sistecrédito…): cupo que se reutiliza, nunca "se termina". */
  esLineaCredito?: boolean;
  /** Cupo total (null si es préstamo o aún no se registró). Ocupado = saldoRestante. */
  cupoTotal?: number | null;
  /** cupo − ocupado (negativo si se pasó del cupo). */
  cupoDisponible?: number | null;
  cupoUsoPct?: number | null;
  /** Tasa mensual que Kiri aprendió de los pagos con el saldo del banco. */
  tasaInteresAplicada?: number | null;
  /** Último mes con intereses y cargos detectados. */
  ultimoInteres?: { periodo: string; monto: number } | null;
}

/** Aviso tras usar una línea de crédito (solo avisa, no bloquea). */
export interface AvisoCupo {
  nivel: 'alto' | 'excedido';
  usoPct: number;
  disponible: number;
  mensaje: string;
}

export interface CuotaAtrasada {
  periodo: string;
  cuota: number;
  pagado: number;
  falta: number;
}

// Fila de Social > Deudas — visible tanto para el dueño de la deuda como
// para su pareja/familiar, siempre relativa a quién la está viendo.
/** Obligación compartida (Social > Obligaciones): deuda o gasto fijo repartido en %. */
export interface MiembroObligacion {
  userId: string;
  nombre: string;
  avatarUrl?: string | null;
  porcentaje: number;
  /** Lo que le toca este periodo */
  parte: number;
  esDueno: boolean;
  pagado: number;
  porConfirmar: number;
  falta: number;
}

export interface ObligacionCompartida {
  id: string;
  tipo: 'deuda' | 'gasto_fijo';
  itemId: string;
  nombre: string;
  dueno: { id: string; nombre: string; avatarUrl?: string | null };
  soyDueno: boolean;
  rol: 'PARTNER' | 'FAMILY';
  /** Entre amigos, familiar o en pareja */
  tipoGrupo?: 'AMIGOS' | 'FAMILIA' | 'PAREJA';
  /** Mis abonos se confirman solos (soy la pareja del dueño) */
  meConfirmaSolo?: boolean;
  periodo: string;
  frecuencia: string;
  /** "YYYY-MM-DD" en que se paga en este periodo */
  fechaVence: string | null;
  cuota: number;
  saldo: number | null;
  total: number | null;
  itemPagado: boolean;
  miembros: MiembroObligacion[];
  miParte: number;
  miFalta: number;
  miPorConfirmar: number;
  porConfirmar: { id: string; userId: string; nombre: string; monto: number; periodo: string; nota?: string | null; createdAt: string }[];
  createdAt: string;
}

export interface SharedDebt {
  id: string;
  nombre: string;
  montoTotal: number;
  saldoRestante: number;
  cuotaPeriodo: number;
  frecuenciaPago?: string;
  diasPago?: string;
  tipoDeuda: DebtType;
  tasaInteres: number | null;
  estado: DebtStatus;
  connectionRole: 'PARTNER' | 'FAMILY';
  isOwner: boolean;
  ownerName: string;
  peerName: string;
  ownerShare: number;
  peerShare: number;
  myShare: number;
  createdAt: string;
}

export interface FixedExpense {
  id: string;
  userId: string;
  nombre: string;
  monto: number;
  categoria: FixedExpenseCategory;
  fechaCorte: string;
  frecuencia: FixedExpenseFrequency;
  metodoPago?: string | null;
  renovacionAuto: boolean;
  /** 'plan_kiri' = su suscripción de Kiri, la anota el servidor */
  origen?: string | null;
  pagadoEstePeriodo: boolean;
  /** Lo que toca en este periodo (la mitad del monto en una quincenal) */
  cuotaPeriodo?: number;
  /** Plata que de verdad se pagó este periodo; null si nada */
  montoPagadoEstePeriodo?: number | null;
  /** Falta por pagar de la cuota de este periodo (0 = resuelta) */
  faltaEstePeriodo?: number;
  /** La cuota que viene (puede ser otra si la editó con la de ahora ya pagada) */
  cuotaSiguiente?: number;
  faltaSiguiente?: number;
  /** Dijo "ya la pagué": está resuelta pero no salió plata de la billetera */
  pagadoPorFuera?: boolean;
  pagoAutomatico?: boolean;
  tarjetaVinculadaId?: string | null;
  budgetCategoryId?: string | null;
  /** true si se creó como "obligación nueva, empieza el próximo periodo" y ese
   * periodo todavía no llega — ver activoDesdePeriodo en el backend. */
  pendienteProximoPeriodo?: boolean;
  /** Pagos registrados en el periodo actual — si hay más de uno (cuota +
   * abonos), "Deshacer pago" pregunta si deshacer solo el último o todos. */
  pagosPeriodo?: PagosPeriodo;
  /** Periodo con que se etiquetan sus pagos ahora ("2026-11", "2026-11-Q2") */
  periodoActual?: string;
  activoDesdePeriodo?: string | null;
  periodoSiguiente?: string;
  montoAdelantado?: number | null;
  proximaCuotaCubierta?: boolean;
  /** Cuotas de periodos ya cerrados sin cubrir (máx. las 6 más recientes). */
  atrasos?: CuotaAtrasada[];
  montoAtrasado?: number;
}

export interface PagosPeriodo {
  cantidad: number;
  ultimoMonto: number | null;
  /** El último "pago" es solo la marca de "ya la había pagado por fuera de Kiri" (no devuelve dinero al deshacerlo). */
  ultimoEsMarcador: boolean;
}

export type ImpulseCategory = 'cafe' | 'comida' | 'transporte' | 'antojo' | 'salida' | 'otro';

export interface ImpulseExpense {
  id: string;
  userId: string;
  nombre: string;
  monto: number;
  categoria: ImpulseCategory;
  periodo: string;
  createdAt: string;
  tarjetaId?: string | null;
  /** Esta tabla guarda todos los gastos variables — solo los marcados acá son hormiga. */
  esHormiga: boolean;
  /** Categoría de presupuesto (FK real; antes era una etiqueta "[Cat]" dentro del nombre). */
  budgetCategoryId?: string | null;
}

export interface BudgetAllocation {
  // Bloque 1: Deudas y Gastos Fijos
  obligationsAmount: number;
  obligationsPct: number;

  // Bloque 2: Ahorro
  savingsAmount: number;
  savingsPct: number;

  // Bloque 3: Libre Inversión (total)
  freeInvestmentAmount: number;
  freeInvestmentPct: number;

  // Bloque 3a: Gasto Libre (blindado, mínimo vital)
  dailyFreeAmount: number;
  dailyFreePct: number;

  // Bloque 3b: Capacidad de Endeudamiento (remanente)
  debtCapacityAmount: number;
  debtCapacityPct: number;

  // Meta
  totalIncome: number;
  isOverloaded: boolean;   // obligaciones > ingreso
  isTight: boolean;        // obligaciones > 70% del ingreso
}

// ─── Fase 3: Misiones diarias/semanales ────────────────────────────────────────

export type MissionKey =
  | 'gasto_hormiga' | 'pagar_obligacion' | 'categorizar' | 'racha_semanal'
  | 'regar_arbol' | 'sacudir_50' | 'regar_amigo' | 'regalar_cofre' | 'nueva_conexion'
  | 'registrar_obligacion' | 'registrar_ingreso_real' | 'registrar_ahorro' | 'invitar_amigo'
  | 'primer_gasto' | 'primer_riego' | 'primera_conexion';
export type RewardType = 'xp' | 'boost';

export interface Mission {
  key: MissionKey;
  title: string;
  desc: string;
  icon: string;
  target: number;
  progress: number;
  claimed: boolean;
  /** Monedas que da al reclamarla */
  monedas?: number;
  /** A dónde ir para hacerla */
  href?: string;
}

export interface MissionsResponse {
  daily: Mission[];
  weekly: Mission;
  /** "Racha perfecta" + regalar un cofre + conexión nueva */
  semanales?: Mission[];
  onboarding: Mission[];
}

export interface RewardResult {
  type: RewardType;
  amount: number;
  label: string;
  icon: string;
  /** Monedas ganadas, con el extra del día incluido */
  monedas?: number;
  /** Extra por reclamar todas las del día (0 si no fue la última) */
  bonoDia?: number;
}

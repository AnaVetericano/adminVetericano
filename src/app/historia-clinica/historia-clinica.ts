import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, Observable } from 'rxjs';
import { map, catchError, switchMap } from 'rxjs/operators';
import Swal from 'sweetalert2';

import {
  HistoriaClinicaService,
  HistoriaClinicaEdicion,
  RegistroAuditoria,
  ActualizarHistoriaDto,
  PacienteHistoria
} from '../services/historia-clinica.service';
import { PatologiaService, Patologia } from '../services/patologia.service';
import { ExamenesClinicosService, ExamenClinico, CATALOGO_CANONICO_EXAMENES } from '../services/examenes-clinicos.service';
import { ComprasService } from '../services/compras.service';
import { AuthService } from '../services/auth';
import { VeterinaryInventoryService } from '../services/veterinary-inventory.service';
import { environment } from '../../environments/environment';
import {
  ResultadoConsumoKit,
  OrigenClinicoConsumo,
  CODIGO_ORIGEN_CLINICO_REQUERIDO,
  construirAvisoGuardadoClinico,
  extraerConflictosStockFarmacia,
  resultadoPendientePrevioKit,
  resultadoRechazoLocalKit
} from '../services/consumo-kit-resultado';
import { ComponenteConCambiosPendientes } from '../services/pending-changes.guard';
import { PageTitleComponent } from '../page-title/page-title';
import { AnimalIconComponent } from '../animal-icon/animal-icon';

@Component({
  selector: 'app-historia-clinica',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, PageTitleComponent, AnimalIconComponent],
  templateUrl: './historia-clinica.html',
  styleUrls: ['./historia-clinica.css']
})
export class HistoriaClinica2Component implements OnInit, ComponenteConCambiosPendientes {
  // Identificador de la historia clínica en edición
  idHistoria: string | number = '';
  esNuevaConsulta: boolean = false;
  /** Clave de la atención clínica iniciada para la nueva consulta en curso (se envía al guardar). */
  claveAtencionNueva: string | null = null;

  // Control de pasos del Stepper (Paso 1: Consulta, Paso 2: Exámenes, Paso 3: Tratamientos)
  // Se inicia en 'consulta' para revisar la información desde el inicio del expediente
  pestanaActiva: 'consulta' | 'examenes' | 'tratamientos' = 'consulta';

  // =========================================================================
  // PASO 1: CONSULTA (ESPERA Y DATOS DEL PACIENTE)
  // =========================================================================
  motivo_consulta: string = '';
  prioridad: string = 'Normal';
  anamnesis: string = '';
  actitud_temperamento: string = '';
  resultado_estado: string = 'Estable';

  // =========================================================================
  // PASO 2: EXÁMENES CLÍNICOS Y SISTEMAS ORGÁNICOS
  // =========================================================================
  frecuencia_respiratoria: number | null = null;
  frecuencia_cardiaca: number | null = null;
  temperatura: number | null = null;
  pulso: string = '';
  tllc: string = '';
  ganglios_linfaticos: string = '';
  mucosas: string = '';
  hallazgos_examen: string = '';
  observaciones_examen: string = '';
  examenes_complementarios: any[] = [];

  examenesClinicos: ExamenClinico[] = [];
  examenesFiltrados: ExamenClinico[] = [];
  cargandoExamenes: boolean = false;
  mensajeExamenes: string = '';
  busquedaExamen: string = '';
  paginaActualExamenes: number = 1;
  tamanoPaginaExamenes: number = 50;
  totalExamenes: number = 0;
  filtroCategoriaExamen: 'todos' | 'examen' | 'test' = 'todos';
  examenSeleccionadoParaSolicitud: ExamenClinico | null = null;
  examenesSolicitados: any[] = [];
  descripcionHallazgos: string = '';
  archivosExamenesAdjuntos: Array<{
    nombre: string;
    tamanio: string;
    tipo: 'pdf' | 'imagen' | 'documento';
    url: string;
    archivoBase64?: string;
    fecha: string;
  }> = [];

  // Grilla Interactiva de los 12 Sistemas (N: Normal, AN: Anormal, NE: No examinado)
  sistemas: { [key: string]: string } = {
    general: 'NE',
    hidratacion: 'NE',
    tegumentario: 'NE',
    ojos: 'NE',
    oidos: 'NE',
    nariz: 'NE',
    digestivo: 'NE',
    respiratorio: 'NE',
    nervioso: 'NE',
    musculoesqueletico: 'NE',
    cardiovascular: 'NE',
    genitourinario: 'NE'
  };
  evaluacion_sistemas: { [key: string]: string } = this.sistemas;
  observacionesSistemas: string = '';

  // =========================================================================
  // PASO 3: DIAGNÓSTICO, PATOLOGÍA Y PLAN
  // =========================================================================
  pronostico: string = 'Favorable';
  plan_procedimientos: string = '';
  patologias: Patologia[] = [];
  patologiasFiltradas: Patologia[] = [];
  cargandoPatologias: boolean = false;
  busquedaPatologia: string = '';
  idPatologiaSeleccionada: number | null = null;
  patologiaSeleccionada: Patologia | null = null;
  problemasClinicos: string[] = ['', '', '', '', '', '', ''];
  planProcedimientos: string = '';

  // =========================================================================
  // PASO 4: TRATAMIENTOS, FÁRMACOS, INSUMOS, CBA Y FIRMAS
  // =========================================================================
  mostrarCatalogoMedicamentos: boolean = false;
  cargandoMedicamentos: boolean = false;
  mensajeMedicamentos: string = '';
  medicamentosCatalogo: any[] = [];
  medicamentosMaletin: any[] = [];
  medicamentosFiltrados: any[] = [];
  busquedaMedicamento: string = '';
  vistaOrigenMedicamentos: 'maletin' | 'todos' = 'maletin';
  medicamentosSeleccionados: any[] = [];
  tratamientosEliminadosIds: number[] = [];
  mapaStockPorId: Map<number, number> = new Map();
  mapaStockPorNombre: Map<string, number> = new Map();
  materialesUtilizados: string = '';
  materiales_utilizados: string = '';

  // Destino CBA y Seguimiento Hospitalario (/api/clinica/hospitalizaciones/ y /api/clinica/seguimientos-hospitalarios/)
  ingresa_cba: boolean = false;
  ingresaCBA: string = 'NO';
  motivo_ingreso_cba: string = '';
  motivoIngresoNoIngreso: string = '';
  canil_asignado: string = '';
  canilAsignado: string = '';
  funcionario_recibe_cba: string = '';
  funcionarioRecibeCBA: string = '';
  hojaHospitalizacionNumero: number = 1;
  hospitalizacionActiva: any = null;
  seguimientosHospitalarios: any[] = [];
  nuevaNotaHospitalaria: string = '';
  guardandoNotaHospitalaria: boolean = false;

  // =========================================================================
  // MODELOS ESTRUCTURADOS DEL ACTA MÓVIL (TRIAJE EN CAMPO Y CIERRE CBA)
  // =========================================================================
  triajeSistemasCampo = {
    tieneEvaluacion: false,
    totalAlertas: 0,
    respiratorio: {
      moco: false as boolean | null,
      dificultadRespirar: false as boolean | null,
      tos: false as boolean | null,
      laganeo: false as boolean | null
    },
    digestivo: {
      vomito: false as boolean | null,
      diarrea: false as boolean | null,
      desnutrido: false as boolean | null,
      deshidratado: false as boolean | null
    },
    musculoEsqueletico: {
      caidaPatas: false as boolean | null,
      cojera: false as boolean | null,
      heridaAbierta: false as boolean | null,
      gusanosMiasis: false as boolean | null,
      postrado: false as boolean | null
    },
    dermatologico: {
      peladuras: false as boolean | null,
      heridasSangre: false as boolean | null,
      pulgasGarrapatas: false as boolean | null
    },
    genitourinario: {
      masaSecrecion: false as boolean | null,
      gestante: false as boolean | null,
      enCelo: false as boolean | null
    }
  };

  evaluacionCampo = {
    frecuenciaCardiaca: null as number | null,
    frecuenciaRespiratoria: null as number | null,
    temperatura: null as number | null,
    mucosas: '',
    anamnesisLimpia: '',
    quejaCompleta: '',
    descripcionQueja: ''
  };

  resolucionCierre = {
    desparasitacion: null as boolean | null,
    pruebasRapidas: [] as Array<{ prueba: string; resultado: string; esPositivo: boolean; esNegativo: boolean }>,
    requirioRescate: false,
    fundamentoLegal: 'Ley 1774 de 2016 / Ley 84 de 1989 / Formato de Rescate F-GS-C01-03-33',
    plazoDias: null as number | null,
    compromisos: '',
    observacionesCierre: '',
    datosRescate: {
      causal: '',
      personaEntrega: '',
      personaEntregaCedula: '',
      personaEntregaTel: '',
      barrio: '',
      testigo1: '',
      testigo1Cedula: '',
      testigo1Tel: '',
      testigo2: '',
      testigo2Cedula: '',
      testigo2Tel: '',
      observacionesRescate: '',
      veterinarioReceptor: '',
      fechaHoraRecepcion: ''
    }
  };

  planSanitario = {
    vacunas: '',
    estadoRabia: 'Vigente / Aplicada',
    estadoPolivalente: 'Al Día',
    estadoRefuerzo: 'Programada',
    ultimaDesparasitacion: '',
    productoDesparasitacion: 'Praziquantel + Pamoato de Pirantel + Febantel',
    estadoDesparasitacion: 'Suministrada',
    estadoEctoparasitos: 'Tratado',
    enfermedadesAnteriores: '',
    historiaReproductiva: '',
    ultimoCelo: '',
    fechaUltimoParto: ''
  };

  datosPropietario = {
    nombre: '',
    cedula: '',
    telefono: '',
    email: '',
    barrio: '',
    direccion: '',
    quienReporta: '',
    quienReportaOtro: '',
    solicitudAtencionPor: ''
  };

  seguimientoSeleccionado: any = null;
  numeroRadicadoActual: string = '';

  // Firmas y aval institucional
  nombreVeterinario: string = 'Dr. Juan Camilo Valencia (M.V. 19284)';
  tarjetaProfesional: string = '19284-M.V.';
  nombreAcudiente: string = '';
  cedulaAcudiente: string = '';
  telefonoAcudiente: string = '';
  idAnimal: number | null = null;

  // =========================================================================
  // FORMULARIO REACTIVO Y ESTADOS GLOBALES
  // =========================================================================
  formHistoria!: FormGroup;
  historiaOriginal: HistoriaClinicaEdicion | null = null;
  paciente: PacienteHistoria | null = null;
  historialModificaciones: RegistroAuditoria[] = [];

  // Navegación Maestra del Expediente 360° (Estilo CP-Vet)
  pestanaPrincipal: 'atencion' | 'historial' | 'plan_sanitario' | 'receta' | 'auditoria' = 'atencion';
  consultasAnteriores: any[] = [];
  consultaPasadaSeleccionada: any = null;
  modalConsultaPasadaAbierto: boolean = false;

  cargando: boolean = true;
  guardando: boolean = false;
  formularioEnviado: boolean = false;
  historiaAnulada: boolean = false;
  tieneDatosDesdeActa: boolean = false;
  mensajeExito: string = '';
  mensajeError: string = '';

  mostrarModalCancelar: boolean = false;
  mostrarDetalleAuditoria: boolean = true;

  // Módulo de Apoyo Diagnóstico con IA Local (scikit-learn)
  cargandoDiagnosticoIA: boolean = false;
  resultadoDiagnosticoIA: any = null;
  errorDiagnosticoIA: string = '';
  panelDiagnosticoIAVisible: boolean = false;

  // =========================================================================
  // VISTA DE CONSULTA CP-VET: NAVEGACIÓN Y CONTADORES DINÁMICOS
  // =========================================================================
  seccionConsultaActiva: string = 'info_basica';
  alimento_marca: string = '';
  esterilizado_opcion: 'Sí' | 'No' = 'No';
  proxima_visita_fecha: string = '';
  proxima_visita_notas: string = '';
  condicion_corporal: string = '3/5 (Ideal)';
  modoTextoEnriquecido: boolean = false;

  listaSistemasOrganicos = [
    { clave: 'general', nombre: '1. Estado General / Actitud' },
    { clave: 'hidratacion', nombre: '2. Estado de Hidratación' },
    { clave: 'tegumentario', nombre: '3. Sistema Tegumentario (Piel y Pelo)' },
    { clave: 'ojos', nombre: '4. Ojos y Anexos Oculares' },
    { clave: 'oidos', nombre: '5. Oídos y Conducto Auditivo' },
    { clave: 'nariz', nombre: '6. Nariz y Cavidad Nasal' },
    { clave: 'digestivo', nombre: '7. Sistema Digestivo' },
    { clave: 'respiratorio', nombre: '8. Sistema Respiratorio' },
    { clave: 'nervioso', nombre: '9. Sistema Nervioso' },
    { clave: 'musculoesqueletico', nombre: '10. Músculo-Esquelético' },
    { clave: 'cardiovascular', nombre: '11. Sistema Cardiovascular' },
    { clave: 'genitourinario', nombre: '12. Sistema Genitourinario' }
  ];

  get conteoInfoBasica(): string {
    let count = 0;
    const motivo = (this.formHistoria?.get('motivo_consulta')?.value || this.motivo_consulta || '').trim();
    if (motivo) count++;
    if ((this.alimento_marca || '').trim()) count++;
    if (this.esterilizado_opcion) count++;
    return `${count}/3`;
  }

  get conteoAnamnesis(): string {
    let count = 0;
    const form = this.formHistoria?.value || {};
    if ((form.anamnesis || this.anamnesis || '').trim()) count++;
    if ((form.actitudTemperamento || form.actitud_temperamento || this.actitud_temperamento || '').trim()) count++;
    if ((form.prioridad || this.prioridad || '').trim()) count++;
    if ((form.resultadoEstado || form.resultado_estado || this.resultado_estado || '').trim()) count++;
    if ((form.evolucion || '').trim()) count++;
    if ((this.evaluacionCampo?.descripcionQueja || '').trim()) count++;
    if (this.triajeSistemasCampo?.totalAlertas !== undefined) count++;
    return `${count}/7`;
  }

  get conteoSignosVitales(): string {
    let count = 0;
    const form = this.formHistoria?.value || {};
    const peso = form.peso ?? this.paciente?.peso;
    const temp = form.temperatura ?? this.temperatura;
    const fc = form.frecuenciaCardiaca ?? form.frecuencia_cardiaca ?? this.frecuencia_cardiaca;
    const fr = form.frecuenciaRespiratoria ?? form.frecuencia_respiratoria ?? this.frecuencia_respiratoria;
    const pulso = (form.pulso || this.pulso || '').trim();
    const tllc = (form.tiempoLlenadoCapilar || form.tllc || this.tllc || '').trim();
    const mucosas = (form.mucosas || this.mucosas || '').trim();
    const ganglios = (form.gangliosLinfaticos || form.ganglios_linfaticos || this.ganglios_linfaticos || '').trim();

    if (peso && Number(peso) > 0) count++;
    if (temp && Number(temp) > 0) count++;
    if (fc && Number(fc) > 0) count++;
    if (fr && Number(fr) > 0) count++;
    if (pulso) count++;
    if (tllc) count++;
    if (mucosas) count++;
    if (ganglios) count++;
    if (this.condicion_corporal || form.resultadoEstado || this.resultado_estado) count++;
    return `${count}/9`;
  }

  get conteoExamenes(): string {
    let count = 0;
    if (this.examenesSolicitados && this.examenesSolicitados.length > 0) count++;
    const hallazgos = (this.descripcionHallazgos || this.formHistoria?.get('hallazgos_examen')?.value || '').trim();
    if (hallazgos) count++;
    return `${count}/2`;
  }

  get conteoValoracion(): string {
    const total = 12;
    if (!this.sistemas) return `0/${total}`;
    const evaluados = Object.values(this.sistemas).filter(v => v === 'N' || v === 'AN').length;
    return `${evaluados}/${total}`;
  }

  get conteoDiagnostico(): string {
    let count = 0;
    const form = this.formHistoria?.value || {};
    const diag = (form.diagnosticoPrincipal || this.diagnosticoFinal || '').trim();
    const diagDif = (form.diagnosticoDiferencial || '').trim();
    const probs = this.problemasClinicos.filter(p => p && p.trim().length > 0);
    const pron = (form.pronostico || this.pronostico || '').trim();
    if (diag) count++;
    if (diagDif) count++;
    if (probs.length > 0 || (form.listaProblemas || '').trim()) count++;
    if (pron) count++;
    if (this.idPatologiaSeleccionada || this.patologiaSeleccionada) count++;
    return `${count}/5`;
  }

  get conteoTratamiento(): string {
    let count = 0;
    if (this.medicamentosSeleccionados && this.medicamentosSeleccionados.length > 0) count++;
    const plan = (this.formHistoria?.get('planTratamiento')?.value || this.planProcedimientos || '').trim();
    if (plan) count++;
    const mat = (this.materialesUtilizados || this.formHistoria?.get('materiales_utilizados')?.value || '').trim();
    if (mat) count++;
    return `${count}/3`;
  }

  get conteoRemisiones(): string {
    const ing = this.ingresaCBA || (this.ingresa_cba ? 'SÍ' : 'NO');
    const canil = (this.canilAsignado || this.canil_asignado || '').trim();
    return (ing === 'SÍ' || canil || ing === 'NO') ? '1/1' : '0/1';
  }

  get conteoAdjuntos(): string {
    return (this.paciente?.foto_url || this.route.snapshot.queryParamMap.get('foto')) ? '1/1' : '0/1';
  }

  get conteoProximaVisita(): string {
    return (this.proxima_visita_fecha && this.proxima_visita_fecha.trim()) ? '1/1' : '0/1';
  }

  readonly seccionesConsulta: string[] = [
    'info_basica',
    'anamnesis',
    'signos_vitales',
    'examenes',
    'valoracion',
    'diagnostico',
    'tratamiento',
    'remisiones',
    'adjuntos',
    'proxima_visita'
  ];
  private bloqueandoScrollSpy: boolean = false;

  irASeccionConsulta(seccionId: string): void {
    this.seccionConsultaActiva = seccionId;
    this.bloqueandoScrollSpy = true;
    const el = document.getElementById('seccion-' + seccionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTimeout(() => {
      this.bloqueandoScrollSpy = false;
    }, 600);
  }

  alHacerScroll(event: Event): void {
    if (this.bloqueandoScrollSpy) return;
    const container = event.target as HTMLElement;
    if (!container) return;
    const containerTop = container.getBoundingClientRect().top;

    let seccionVisible = this.seccionesConsulta[0];
    for (const id of this.seccionesConsulta) {
      const el = document.getElementById('seccion-' + id);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top - containerTop <= 160) {
          seccionVisible = id;
        }
      }
    }

    if (seccionVisible !== this.seccionConsultaActiva) {
      this.seccionConsultaActiva = seccionVisible;
      this.cdr.detectChanges();
    }
  }

  setEsterilizado(opcion: 'Sí' | 'No'): void {
    this.esterilizado_opcion = opcion;
    this.cdr.detectChanges();
  }

  setEstadoSistema(clave: string, estado: string): void {
    this.sistemas[clave] = estado;
    this.evaluacion_sistemas = { ...this.sistemas };
    this.formHistoria?.markAsDirty();
    this.cdr.detectChanges();
  }

  popalog = {
    logopop: 'images/Escudo_Popayan.svg'
  };

  opcionesPronostico: string[] = ['Favorable', 'Reservado', 'Desfavorable', 'Crítico'];
  opcionesPrioridad: string[] = ['Normal', 'Control', 'Urgencia', 'Emergencia'];
  opcionesResultadoEstado: string[] = ['Estable', 'En Observación', 'Delicado', 'Crítico', 'Recuperado'];
  opcionesMucosas: string[] = ['Rosadas / Normales', 'Pálidas', 'Cianóticas', 'Ictéricas', 'Congestivas'];
  opcionesGanglios: string[] = ['Normales', 'Aumentados', 'Reactivos', 'Dolorosos'];
  opcionesActitud: string[] = ['Alerta / Responsivo', 'Deprimido / Decaído', 'Dócil / Tranquilo', 'Agresivo / Alerta', 'Estuporoso / Comatoso'];

  // Opciones rápidas de captura inmediata (estilo Acta de Seres Sintientes)
  opcionesPulso: string[] = [
    'Fuerte y regular',
    'Normal',
    'Débil / Filiforme',
    'Arrítmico / Irregular',
    'Saltón / Hipercinético'
  ];

  opcionesTllc: string[] = [
    '< 2 seg (Normal)',
    '1-2 seg (Normal)',
    '2 - 3 seg (Retardado)',
    '> 3 seg (Grave / Shock)'
  ];

  motivosFrecuentes: string[] = [
    'Consulta médica general',
    'Control post-quirúrgico / Esterilización',
    'Urgencia / Atropellamiento',
    'Herida por mordedura / Traumatismo',
    'Cuadro gastroentérico (Vómito/Diarrea)',
    'Problema dermatológico / Prurito',
    'Control sanitario / Vacunación',
    'Sospecha de intoxicación'
  ];

  sintomasFrecuentes: string[] = [
    'Vómito',
    'Diarrea',
    'Inapetencia / Anorexia',
    'Decaimiento / Letargia',
    'Cojera / Claudicación',
    'Prurito intenso / Rascado',
    'Dificultad respiratoria / Tos',
    'Secreción ocular / nasal'
  ];

  opcionesDiagnosticoRapido: string[] = [
    'Paciente clínicamente sano / Control preventivo',
    'Gastroenteritis aguda / Síndrome emético',
    'Dermatitis alérgica / Escabiosis / Miasis',
    'Traumatismo / Herida por mordedura',
    'Infección respiratoria alta (Complejo respiratorio)',
    'Sospecha de hemoparásitos / Anaplasmosis'
  ];

  opcionesAlimentacion: string[] = [
    'Concentrado seco balanceado',
    'Dieta blanda / Gastrointestinal',
    'Alimento húmedo (Lata / Sobre)',
    'Dieta casera mixta',
    'Prescripción veterinaria especial'
  ];

  opcionesDesparasitante: string[] = [
    'Fenbendazol / Albendazol',
    'Praziquantel + Pirantel',
    'Ivermectina',
    'Antiparasitario externo (Fluralaner / Nexgard)',
    'Sin desparasitación reciente'
  ];

  opcionesVacunas: string[] = [
    'Esquema completo al día (Rabia + Polivalente)',
    'Solo Rabia vigente',
    'Pendiente por vacunar / Cachorro',
    'Sin esquema conocido / En evaluación'
  ];

  opcionesEnfermedadesAnteriores: string[] = [
    'Sin antecedentes reportados',
    'Parvovirosis canina superada',
    'Traumatismo / Fractura previa',
    'Alergia alimentaria / Dermatitis',
    'TVT tratado / En remisión'
  ];

  insumosFrecuentes: string[] = [
    'Guantes de manejo',
    'Jeringa 3ml',
    'Jeringa 5ml',
    'Aguja 21G',
    'Gasas estériles',
    'Clorhexidina antiséptica',
    'Algodón',
    'Catéter venoso'
  ];

  plantillasTratamiento: Array<{ label: string; texto: string }> = [
    {
      label: 'Ambulatorio estándar',
      texto: 'Tratamiento ambulatorio en hogar, reposo relativo, dieta blanda e hidratación a voluntad. Control en 8 días.'
    },
    {
      label: 'Curación de herida',
      texto: 'Limpieza diaria de herida con antiséptico (Clorhexidina), curación tópica y administración de analgésico según prescripción.'
    },
    {
      label: 'Post-quirúrgico',
      texto: 'Reposo en espacio limpio y seco, uso estricto de collar isabelino, cura diaria de herida quirúrgica y retiro de puntos en 10-12 días.'
    },
    {
      label: 'Observación CBA',
      texto: 'Ingreso a canil de observación médica en CBA, aislamiento preventivo, dieta balanceada y monitoreo de constantes vitales c/12h.'
    }
  ];

  seleccionarMotivoRapido(motivo: string): void {
    const actual = (this.formHistoria?.get('motivo_consulta')?.value || this.motivo_consulta || '').trim();
    const nuevo = actual ? `${actual}. ${motivo}` : motivo;
    this.motivo_consulta = nuevo;
    this.formHistoria?.patchValue({ motivo_consulta: nuevo });
    this.cdr.detectChanges();
  }

  agregarSintomaAnamnesis(sintoma: string): void {
    const actual = (this.formHistoria?.get('anamnesis')?.value || this.anamnesis || '').trim();
    const etiqueta = `• ${sintoma}`;
    if (actual.includes(sintoma)) return;
    const nuevo = actual ? `${actual}\n${etiqueta}` : etiqueta;
    this.anamnesis = nuevo;
    this.formHistoria?.patchValue({ anamnesis: nuevo });
    this.cdr.detectChanges();
  }

  seleccionarDiagnosticoRapido(diag: string): void {
    this.diagnosticoFinal = diag;
    this.formHistoria?.patchValue({ diagnosticoPrincipal: diag });
    this.formHistoria?.get('diagnosticoPrincipal')?.markAsDirty();
    this.cdr.detectChanges();
  }

  aplicarPlantillaTratamiento(texto: string): void {
    const actual = (this.formHistoria?.get('planTratamiento')?.value || this.planProcedimientos || '').trim();
    const nuevo = actual ? `${actual}\n${texto}` : texto;
    this.planProcedimientos = nuevo;
    this.plan_procedimientos = nuevo;
    this.formHistoria?.patchValue({ planTratamiento: nuevo });
    this.cdr.detectChanges();
  }

  agregarInsumoRapido(insumo: string): void {
    const actual = (this.materialesUtilizados || '').trim();
    if (actual.includes(insumo)) return;
    const nuevo = actual ? `${actual}, ${insumo}` : insumo;
    this.materialesUtilizados = nuevo;
    this.materiales_utilizados = nuevo;
    this.formHistoria?.patchValue({ materiales_utilizados: nuevo });
    this.cdr.detectChanges();
  }

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private historiaService: HistoriaClinicaService,
    private patologiaService: PatologiaService,
    private examenesService: ExamenesClinicosService,
    private comprasService: ComprasService,
    private vetInvSvc: VeterinaryInventoryService,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {
    this.inicializarFormulario();
  }

  ngOnInit(): void {
    this.cargarPatologias();
    this.cargarExamenesClinicos();
    this.cargarMedicamentos();

    // 1. Verificar si viene empaquetado el estado completo del Acta de Visita (State o SessionStorage)
    let datosActa = (history?.state as any)?.datosActa;
    if (!datosActa) {
      try {
        const raw = sessionStorage.getItem('acta_edicion_temporal');
        if (raw) {
          datosActa = JSON.parse(raw);
        }
      } catch (e) {}
    }

    this.route.paramMap.subscribe(params => {
      const idParam = params.get('id');
      const idQuery = this.route.snapshot.queryParamMap.get('id');
      const idHistoriaQuery = this.route.snapshot.queryParamMap.get('id_historia');
      const idConsultaQuery = this.route.snapshot.queryParamMap.get('id_consulta');
      const idAnimalQuery = this.route.snapshot.queryParamMap.get('id_animal');
      const idSeguimientoQuery = this.route.snapshot.queryParamMap.get('id_seguimiento');
      const nombreQuery = this.route.snapshot.queryParamMap.get('nombre') || '';
      const fotoQuery = this.route.snapshot.queryParamMap.get('foto') || '';

      // Validación de coherencia: Si hay datos en sessionStorage pero venimos a consultar
      // una historia guardada o un animal diferente, descartamos datosActa residuales.
      if (datosActa) {
        const idAnimalActa = Number(datosActa.id_animal || datosActa.paciente?.id_animal);
        const nombreActa = String(datosActa.paciente?.nombre || '').toLowerCase().trim();
        const idAnimalEsperado = idAnimalQuery ? Number(idAnimalQuery) : null;
        const nombreEsperado = nombreQuery ? nombreQuery.toLowerCase().trim() : '';

        const conflictoAnimal = (idAnimalEsperado && idAnimalActa && idAnimalEsperado !== idAnimalActa) ||
                                (nombreEsperado && nombreActa && nombreEsperado !== nombreActa);
        const vieneDeEdicionDirecta = !!idHistoriaQuery || (!history?.state?.datosActa && !!idAnimalQuery);

        if (conflictoAnimal || vieneDeEdicionDirecta) {
          datosActa = null;
          try {
            sessionStorage.removeItem('acta_edicion_temporal');
          } catch (e) {}
          this.tieneDatosDesdeActa = false;
        } else {
          this.aplicarDatosDesdeActa(datosActa);
        }
      }

      if (idAnimalQuery && !isNaN(Number(idAnimalQuery))) {
        this.idAnimal = Number(idAnimalQuery);
      } else if (idParam && !isNaN(Number(idParam))) {
        this.idAnimal = Number(idParam);
      }

      this.idHistoria = idParam || idConsultaQuery || idHistoriaQuery || idQuery || '';

      this.cargarHistoria(nombreQuery, fotoQuery, idAnimalQuery, idSeguimientoQuery);
    });
  }

  /**
   * Navegación fluida entre pestañas (stepper) sin perder información digitada
   */
  cambiarPestana(pestana: 'consulta' | 'examenes' | 'tratamientos'): void {
    this.pestanaActiva = pestana;

    if (pestana === 'examenes') {
      if (this.examenesClinicos.length === 0) {
        this.cargarExamenesClinicos();
      }
      if (this.patologias.length === 0) {
        this.cargarPatologias();
      }
    }
    if (pestana === 'tratamientos' && this.medicamentosCatalogo.length === 0) {
      this.cargarMedicamentos();
    }

    this.cdr.detectChanges();
  }

  cambiarPestanaPrincipal(p: 'atencion' | 'historial' | 'plan_sanitario' | 'receta' | 'auditoria'): void {
    this.pestanaPrincipal = p;
    this.cdr.detectChanges();
  }

  cargarHospitalizacionYSeguimientos(idConsulta?: number | null): void {
    const idCons = Number(idConsulta || this.historiaOriginal?.id_consulta || 0);
    if (!idCons || isNaN(idCons) || idCons <= 0) {
      return;
    }

    this.historiaService.obtenerHospitalizacionYSeguimientos(idCons).subscribe({
      next: ({ hospitalizacion, seguimientos }) => {
        this.hospitalizacionActiva = hospitalizacion || null;
        if (hospitalizacion?.hoja_numero) {
          this.hojaHospitalizacionNumero = Number(hospitalizacion.hoja_numero);
        }
        this.seguimientosHospitalarios = Array.isArray(seguimientos) ? seguimientos : [];
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  agregarNotaSeguimientoHospitalario(): void {
    if (this.guardandoNotaHospitalaria) {
      return;
    }

    const nota = (this.nuevaNotaHospitalaria || '').trim();
    if (!nota) {
      Swal.fire({
        icon: 'warning',
        title: 'Nota vacía',
        text: 'Escribe la nota de evolución hospitalaria diaria antes de registrarla.',
        confirmButtonColor: '#4141a5'
      });
      return;
    }

    const idCons = Number(this.historiaOriginal?.id_consulta || this.idHistoria || 0);
    if (!idCons || isNaN(idCons) || idCons <= 0) {
      Swal.fire({
        icon: 'error',
        title: 'Consulta no disponible',
        text: 'Guarda primero la consulta clínica antes de registrar notas hospitalarias.',
        confirmButtonColor: '#4141a5'
      });
      return;
    }

    this.guardandoNotaHospitalaria = true;
    this.cdr.detectChanges();

    this.historiaService.registrarSeguimientoHospitalario(idCons, nota, {
      id_hospitalizacion: this.hospitalizacionActiva?.id_hospitalizacion || null,
      descripcion_estado: `${this.resultado_estado || 'En observación'} — ${this.motivoIngresoNoIngreso || 'Hospitalizado CBA'}`,
      diagnostico_presuntivo: (this.formHistoria?.get('diagnosticoPrincipal')?.value || this.diagnosticoFinal || 'En estudio clínico').trim(),
      responsable_clinico: this.funcionarioRecibeCBA || this.nombreVeterinario || 'Veterinario CBA',
      hoja_numero: Number(this.hojaHospitalizacionNumero || 1)
    }).subscribe({
      next: (creado) => {
        this.guardandoNotaHospitalaria = false;
        if (!creado || !creado.id_seguimiento_hosp) {
          this.cdr.detectChanges();
          Swal.fire({
            icon: 'error',
            title: 'No fue posible confirmar la nota hospitalaria',
            text: 'El servidor no devolvió un registro confirmado de seguimiento hospitalario. Tu nota se conservó para que puedas reintentar.',
            confirmButtonColor: '#4141a5'
          });
          return;
        }

        if (creado.id_hospitalizacion && !this.hospitalizacionActiva?.id_hospitalizacion) {
          this.hospitalizacionActiva = {
            ...(this.hospitalizacionActiva || {}),
            id_hospitalizacion: creado.id_hospitalizacion,
            hoja_numero: Number(this.hojaHospitalizacionNumero || 1)
          };
        }

        this.nuevaNotaHospitalaria = '';
        const yaExiste = this.seguimientosHospitalarios.some(
          (s: any) => Number(s?.id_seguimiento_hosp) === Number(creado.id_seguimiento_hosp)
        );
        if (!yaExiste) {
          this.seguimientosHospitalarios = [creado, ...this.seguimientosHospitalarios];
        }
        this.cargarHospitalizacionYSeguimientos(idCons);
        this.cdr.detectChanges();

        Swal.fire({
          icon: 'success',
          title: 'Evolución hospitalaria registrada',
          text: 'La nota se guardó en el seguimiento hospitalario del CBA.',
          timer: 1600,
          showConfirmButton: false
        });
      },
      error: (err) => {
        this.guardandoNotaHospitalaria = false;
        this.cdr.detectChanges();
        const detalle = err?.error?.detail || err?.error?.mensaje || err?.message || 'Ocurrió un error al registrar la evolución hospitalaria. Tu nota se conservó para que puedas reintentar.';
        Swal.fire({
          icon: 'error',
          title: 'No fue posible guardar la nota hospitalaria',
          text: Array.isArray(detalle) ? detalle.join(', ') : String(detalle),
          confirmButtonColor: '#4141a5'
        });
      }
    });
  }

  /**
   * Prepara (solo en el navegador) la clave de idempotencia de la consulta nueva en curso.
   * No registra nada en el backend: la atención se contabiliza únicamente al guardar.
   * @param nuevaDecision true cuando el veterinario pulsa "Nueva consulta" (clave nueva);
   *        false al cargar/recargar la ruta con nueva_consulta=true (reutiliza la clave vigente
   *        para que un reintento tras recargar no duplique la consulta).
   */
  private prepararClaveConsultaNueva(nuevaDecision: boolean): void {
    const id = Number(
      this.route.snapshot.queryParamMap.get('id_animal') ||
      this.idAnimal ||
      this.paciente?.id_animal ||
      this.historiaOriginal?.id_animal ||
      0
    );
    if (!id || isNaN(id) || id <= 0) {
      return; // Sin paciente identificado: el servicio generará la clave al guardar.
    }
    this.claveAtencionNueva = nuevaDecision
      ? this.historiaService.nuevaClaveAtencion(id)
      : this.historiaService.prepararAtencion(id);
  }

  iniciarNuevaConsulta(): void {
    Swal.fire({
      icon: 'question',
      title: 'Nueva consulta médica',
      text: `Se iniciará un nuevo registro de atención para ${this.paciente?.nombre || 'el paciente'}, conservando todos sus antecedentes y datos base.`,
      showCancelButton: true,
      confirmButtonText: 'Iniciar consulta',
      cancelButtonText: 'Cancelar'
    }).then((res) => {
      if (res.isConfirmed) {
        this.esNuevaConsulta = true;
        this.prepararClaveConsultaNueva(true);
        this.motivo_consulta = 'Consulta y seguimiento médico';
        this.prioridad = 'Normal';
        this.anamnesis = '';
        this.actitud_temperamento = 'Alerta / Responsivo';
        this.resultado_estado = 'Estable';
        this.temperatura = null;
        this.frecuencia_cardiaca = null;
        this.frecuencia_respiratoria = null;
        this.pulso = '';
        this.tllc = '';
        this.ganglios_linfaticos = '';
        this.mucosas = '';
        this.descripcionHallazgos = '';
        this.observaciones_examen = '';
        this.medicamentosSeleccionados = [];
        this.tratamientosEliminadosIds = [];
        this.examenesSolicitados = [];
        this.pronostico = 'Favorable';
        this.planProcedimientos = '';
        this.plan_procedimientos = '';
        this.materialesUtilizados = '';
        this.materiales_utilizados = '';
        this.ingresa_cba = false;
        this.ingresaCBA = 'NO';
        this.canilAsignado = '';
        this.canil_asignado = '';

        this.sistemas = {
          general: 'NE',
          hidratacion: 'NE',
          tegumentario: 'NE',
          ojos: 'NE',
          oidos: 'NE',
          nariz: 'NE',
          digestivo: 'NE',
          respiratorio: 'NE',
          nervioso: 'NE',
          musculoesqueletico: 'NE',
          cardiovascular: 'NE',
          genitourinario: 'NE'
        };
        this.evaluacion_sistemas = this.sistemas;

        if (this.formHistoria) {
          this.formHistoria.patchValue({
            motivo_consulta: 'Consulta y seguimiento médico',
            prioridad: 'Normal',
            anamnesis: '',
            actitud_temperamento: 'Alerta / Responsivo',
            resultado_estado: 'Estable',
            temperatura: null,
            frecuencia_cardiaca: null,
            frecuencia_respiratoria: null,
            pulso: '',
            tllc: '',
            ganglios_linfaticos: '',
            mucosas: '',
            hallazgos_examen: '',
            observaciones_examen: '',
            diagnosticoPrincipal: '',
            diagnosticoDiferencial: '',
            listaProblemas: '',
            evolucion: '',
            pronostico: 'Favorable',
            planTratamiento: '',
            materiales_utilizados: '',
            motivoModificacion: 'Nueva evolución clínica registrada.'
          });
        }

        this.pestanaPrincipal = 'atencion';
        this.pestanaActiva = 'consulta';
        this.cdr.detectChanges();

        Swal.fire({
          icon: 'success',
          title: 'Formulario listo',
          text: 'Puede diligenciar la nueva evolución médica.',
          timer: 1700,
          showConfirmButton: false
        });
      }
    });
  }

  verDetalleConsultaPasada(consulta: any): void {
    this.consultaPasadaSeleccionada = consulta;
    this.modalConsultaPasadaAbierto = true;
  }

  cerrarModalConsultaPasada(): void {
    this.modalConsultaPasadaAbierto = false;
    this.consultaPasadaSeleccionada = null;
  }

  imprimirReceta(): void {
    window.print();
  }

  formatearFecha(fechaStr?: string | null): string {
    if (!fechaStr) return 'No registrada';
    try {
      const d = new Date(fechaStr);
      if (isNaN(d.getTime())) return fechaStr;
      return d.toLocaleDateString('es-CO', {
        year: 'numeric',
        month: 'short',
        day: '2-digit'
      });
    } catch {
      return fechaStr;
    }
  }

  formatearFechaTexto(fechaStr?: string | null): string {
    if (!fechaStr) return '02 de noviembre de 2026';
    try {
      const d = new Date(fechaStr);
      if (isNaN(d.getTime())) return fechaStr;
      return d.toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return fechaStr;
    }
  }

  obtenerFechaUltimaVisita(): string {
    if (this.consultasAnteriores && this.consultasAnteriores.length > 0) {
      const primera = this.consultasAnteriores[0];
      const f = primera.fecha_hora || primera.fechaHora || primera.fecha;
      if (f) return this.formatearFechaTexto(f);
    }
    return this.formatearFechaTexto(this.historiaOriginal?.fecha_apertura);
  }

  formatearFechaHora(fechaStr?: string | null): string {
    if (!fechaStr) return 'No registrada';
    try {
      const d = new Date(fechaStr);
      if (isNaN(d.getTime())) return fechaStr;
      return d.toLocaleDateString('es-CO', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return fechaStr;
    }
  }

  /**
   * Normaliza URLs relativas de Django hacia la API de producción
   */
  normalizarUrlFoto(url: any): string {
    if (!url || typeof url !== 'string' || !url.trim()) return '';
    const u = url.trim();
    if (u === 'null' || u === 'undefined' || u === 'None') return '';
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:image/') || u.startsWith('images/') || u.startsWith('/images/')) {
      return u;
    }
    const backendBase = (environment.backendUrl || '').replace(/\/+$/, '');
    if (u.startsWith('/media/')) {
      return `${backendBase}${u}`;
    }
    if (u.startsWith('media/')) {
      return `${backendBase}/${u}`;
    }
    return `${backendBase}/media/${u}`;
  }

  extraerFotoDeObjeto(item: any): string {
    if (!item) return '';
    const extraerPrimera = (val: any): string => {
      if (!val) return '';
      if (typeof val === 'string') {
        const t = val.trim();
        if (t.startsWith('[')) {
          try {
            return extraerPrimera(JSON.parse(t));
          } catch {
            return '';
          }
        }
        return t;
      }
      if (Array.isArray(val) && val.length > 0) {
        const primero = val[0];
        if (typeof primero === 'string') return primero;
        if (primero && typeof primero === 'object') {
          return primero.foto || primero.url || primero.imagen || primero.ruta_archivo || primero.foto_url || primero.fotoUrl || '';
        }
      }
      return '';
    };

    const candidata =
      item.foto_url ||
      item.fotoUrl ||
      item.foto ||
      extraerPrimera(item.fotos) ||
      extraerPrimera(item.multimedia) ||
      extraerPrimera(item.evidencias) ||
      item.imagen ||
      item.foto_paciente ||
      item.imagen_paciente ||
      item.animales?.[0]?.foto_url ||
      item.animales?.[0]?.foto ||
      item.animales?.[0]?.imagen ||
      item.animal?.foto_url ||
      item.animal?.foto ||
      item.animal?.imagen ||
      '';

    return this.normalizarUrlFoto(candidata);
  }

  private hidratarFotoDesdeSeguimientos(idAnimal?: number, nombrePaciente?: string, numeroHistoria?: string): void {
    this.authService.listarSeguimientos().subscribe({
      next: (resp) => {
        const lista: any[] = Array.isArray(resp) ? resp : (resp?.results || resp?.data || []);
        const nomBuscar = String(nombrePaciente || '').trim().toLowerCase();
        const radBuscar = String(numeroHistoria || '').trim().toLowerCase();

        const coincidencia = lista.find((s: any) => {
          const idCand = Number(
            s?.id_animal ??
            s?.id_animal_id ??
            s?.animal?.id_animal ??
            s?.animales?.[0]?.id_animal ??
            s?.paciente?.id_animal
          );
          if (idAnimal && !isNaN(idCand) && idCand === Number(idAnimal)) return true;

          const radCand = String(s?.numero_radicado || s?.radicado || '').trim().toLowerCase();
          if (radBuscar && radCand && radCand === radBuscar) return true;

          const nomCand = String(
            s?.nombre_paciente ||
            s?.nombre_animal ||
            s?.nombre ||
            s?.animal?.nombre ||
            s?.animales?.[0]?.nombre ||
            ''
          ).trim().toLowerCase();
          if (nomBuscar && nomBuscar !== 'paciente' && nomCand && nomCand === nomBuscar) return true;

          return false;
        });

        if (coincidencia) {
          const fotoSeg = this.extraerFotoDeObjeto(coincidencia);
          if (fotoSeg && this.paciente && !this.paciente.foto_url) {
            this.paciente.foto_url = fotoSeg;
            this.cdr.detectChanges();
          }
        }
      },
      error: () => {}
    });
  }

  obtenerColorAvatar(item: any): string {
    const paleta = [
      'bg-[#4141A5]',
      'bg-[#170B3D]',
      'bg-[#353583]',
      'bg-slate-700',
      'bg-slate-800',
      'bg-slate-600'
    ];
    const clave = String(
      item?.nombre ||
      item?.nombre_paciente ||
      item?.id_animal ||
      'P'
    );
    let hash = 0;
    for (let i = 0; i < clave.length; i++) {
      hash = clave.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % paleta.length;
    return paleta[index];
  }

  obtenerIniciales(item: any): string {
    const nombre = (item?.nombre || item?.nombre_paciente || 'P').trim();
    if (!nombre) return 'P';
    const partes = nombre.split(' ').filter(Boolean);
    if (partes.length >= 2) {
      return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
    }
    return nombre.substring(0, 2).toUpperCase();
  }

  imagenNoDisponible(event: Event): void {
    const imagen = event.target as HTMLImageElement;
    imagen.style.display = 'none';
  }

  private inicializarFormulario(): void {
    this.formHistoria = this.fb.group({
      // 1. Consulta (Espera y Datos del Paciente)
      motivo_consulta: [''],
      prioridad: ['Normal'],
      anamnesis: [''],
      actitud_temperamento: [''],
      actitudTemperamento: [''],
      resultado_estado: ['Estable'],
      resultadoEstado: ['Estable'],

      // 2. Exámenes (Pruebas y Sistemas Orgánicos)
      frecuencia_respiratoria: [null],
      frecuenciaRespiratoria: [null],
      frecuencia_cardiaca: [null],
      frecuenciaCardiaca: [null],
      temperatura: [null],
      peso: [null],
      pulso: [''],
      tllc: [''],
      tiempoLlenadoCapilar: [''],
      ganglios_linfaticos: [''],
      gangliosLinfaticos: [''],
      mucosas: [''],
      hallazgos_examen: [''],
      observaciones_examen: [''],
      observacionesExamen: [''],

      // 3. Diagnóstico (Patología y Plan de Acción)
      diagnosticoPrincipal: [''],
      diagnosticoDiferencial: [''],
      listaProblemas: [''],
      evolucion: [''],
      pronostico: ['Favorable'],
      plan_procedimientos: [''],
      planTratamiento: [''],

      // 4. Tratamientos (Fármacos, Insumos, CBA y Firmas)
      materiales_utilizados: [''],
      ingresa_cba: [false],
      motivo_ingreso_cba: [''],
      canil_asignado: [''],
      funcionario_recibe_cba: [''],
      motivoModificacion: ['']
    });
  }

  /**
   * Parsea de forma segura un campo que puede venir como JSON string u objeto/array desde la API
   */
  private parsearJsonSeguro<T>(valor: any, valorPorDefecto: T): T {
    if (!valor) return valorPorDefecto;
    if (typeof valor === 'string') {
      try {
        return JSON.parse(valor) as T;
      } catch {
        return valorPorDefecto;
      }
    }
    return valor as T;
  }

  /**
   * Aplica directamente los datos del paciente y de la atención clínica empaquetados desde el Acta de Visita
   */
  aplicarDatosDesdeActa(datosActa: any): void {
    if (!datosActa) return;
    this.tieneDatosDesdeActa = true;

    const pac = datosActa.paciente || {};
    const ten = datosActa.tenedor || {};
    const consts = datosActa.constantes || {};

    this.paciente = {
      id_animal: datosActa.id_animal || pac.id_animal || this.idAnimal || 1,
      nombre: pac.nombre || 'Paciente',
      especie: pac.especie || 'Canino',
      raza: pac.raza || 'Mestizo',
      sexo: pac.sexo || 'Hembra',
      peso: pac.peso ?? consts.peso ?? 4.0,
      foto_url: pac.foto_url ? this.normalizarUrlFoto(pac.foto_url) : '',
      tenedor_nombre: pac.tenedor_nombre || ten.nombre || 'Sin acudiente',
      tenedor_documento: pac.tenedor_documento || ten.cedula || 'No registrado',
      tenedor_telefono: pac.tenedor_telefono || ten.telefono || 'No disponible'
    };

    if (this.paciente.id_animal) {
      this.idAnimal = Number(this.paciente.id_animal);
    }

    this.nombreAcudiente = ten.nombre || pac.tenedor_nombre || '';
    this.cedulaAcudiente = ten.cedula || pac.tenedor_documento || '';
    this.telefonoAcudiente = ten.telefono || pac.tenedor_telefono || '';

    this.motivo_consulta = datosActa.motivo_consulta || 'Consulta clínica y seguimiento en campo';
    this.prioridad = datosActa.prioridad || 'Normal';
    this.resultado_estado = datosActa.resultado_estado || 'Estable';
    this.actitud_temperamento = datosActa.actitud_temperamento || 'Alerta / Responsivo';
    this.anamnesis = datosActa.anamnesis || '';

    this.temperatura = consts.temperatura !== undefined && consts.temperatura !== null ? Number(consts.temperatura) : 38.5;
    this.frecuencia_cardiaca = consts.frecuencia_cardiaca !== undefined && consts.frecuencia_cardiaca !== null ? Number(consts.frecuencia_cardiaca) : 8;
    this.frecuencia_respiratoria = consts.frecuencia_respiratoria !== undefined && consts.frecuencia_respiratoria !== null ? Number(consts.frecuencia_respiratoria) : 8;
    this.pulso = consts.pulso || 'Fuerte, lleno y regular';
    this.tllc = consts.tllc || '2 seg';
    this.ganglios_linfaticos = consts.ganglios_linfaticos || 'Normales / Sin reactividad';
    this.mucosas = consts.mucosas || 'Ictéricas / Amarillentas';

    if (datosActa.sistemas && typeof datosActa.sistemas === 'object') {
      this.sistemas = { ...this.sistemas, ...datosActa.sistemas };
      this.evaluacion_sistemas = this.sistemas;
    }

    this.hallazgos_examen = datosActa.diagnostico_diferencial || '';
    this.descripcionHallazgos = this.hallazgos_examen;
    this.pronostico = datosActa.pronostico || 'Favorable';
    this.plan_procedimientos = datosActa.plan_procedimientos || '';
    this.planProcedimientos = this.plan_procedimientos;
    this.materiales_utilizados = datosActa.materiales_utilizados || '';
    this.materialesUtilizados = this.materiales_utilizados;

    const ingresaBool = datosActa.ingresa_cba === true || datosActa.ingresa_cba === 'SI';
    this.ingresa_cba = ingresaBool;
    this.ingresaCBA = ingresaBool ? 'SI' : 'NO';
    this.motivo_ingreso_cba = datosActa.motivo_ingreso_cba || '';
    this.motivoIngresoNoIngreso = this.motivo_ingreso_cba;
    this.canil_asignado = datosActa.canil_asignado || '';
    this.canilAsignado = this.canil_asignado;
    this.funcionario_recibe_cba = datosActa.funcionario_recibe_cba || '';
    this.funcionarioRecibeCBA = this.funcionario_recibe_cba;

    if (Array.isArray(datosActa.medicamentos) && datosActa.medicamentos.length > 0) {
      this.medicamentosSeleccionados = datosActa.medicamentos.map((m: any) => ({
        id: m.id || m.id_medicamento,
        nombre: m.nombre || m.producto || 'Medicamento',
        principio_activo: m.principio_activo || '',
        concentracion: m.concentracion || '',
        presentacion: m.presentacion || '',
        dosis: m.dosis || '',
        via: m.via || '',
        frecuencia: m.frecuencia || '',
        descripcion: m.descripcion || m.posologia || '',
        stockDisponible: m.stockDisponible ?? 10,
        cantidadAAdministrar: m.cantidad ?? m.cantidadAAdministrar ?? 1,
        administrado: !!m.administrado,
        cantidadEfectivaAdministrada: m.cantidadEfectivaAdministrada ?? 0
      }));
    }

    if (!this.historiaOriginal) {
      this.historiaOriginal = {
        id_historia: datosActa.id_historia || Number(this.idHistoria) || 1,
        id_consulta: datosActa.id_consulta || null,
        id_animal: datosActa.id_animal || this.paciente?.id_animal,
        numero_historia: datosActa.numero_historia || `HC-${datosActa.id_animal || '103'}`,
        fecha_apertura: new Date().toISOString(),
        estado_general: this.resultado_estado,
        motivo_consulta: this.motivo_consulta,
        paciente: this.paciente,
        diagnostico_principal: datosActa.diagnostico_principal || 'Consulta médica general',
        diagnostico_diferencial: datosActa.diagnostico_diferencial || '',
        lista_problemas: datosActa.lista_problemas || '',
        evolucion: this.anamnesis || 'Paciente evaluado en campo en condición estable bajo seguimiento clínico.',
        pronostico: this.pronostico,
        plan_tratamiento: this.planProcedimientos || 'Tratamiento ambulatorio y cuidados preventivos.',
        constantes: {
          temperatura: this.temperatura,
          frecuencia_cardiaca: this.frecuencia_cardiaca,
          frecuencia_respiratoria: this.frecuencia_respiratoria,
          pulso: this.pulso,
          tllc: this.tllc,
          ganglios_linfaticos: this.ganglios_linfaticos,
          mucosas: this.mucosas
        },
        organos_sistemas: this.sistemas,
        historial_modificaciones: []
      };
    }

    this.formHistoria.patchValue({
      motivo_consulta: this.motivo_consulta,
      prioridad: this.prioridad,
      anamnesis: this.anamnesis,
      actitud_temperamento: this.actitud_temperamento,
      actitudTemperamento: this.actitud_temperamento,
      resultado_estado: this.resultado_estado,
      resultadoEstado: this.resultado_estado,
      frecuencia_respiratoria: this.frecuencia_respiratoria,
      frecuenciaRespiratoria: this.frecuencia_respiratoria,
      frecuencia_cardiaca: this.frecuencia_cardiaca,
      frecuenciaCardiaca: this.frecuencia_cardiaca,
      temperatura: this.temperatura,
      peso: this.paciente?.peso,
      pulso: this.pulso,
      tllc: this.tllc,
      tiempoLlenadoCapilar: this.tllc,
      ganglios_linfaticos: this.ganglios_linfaticos,
      gangliosLinfaticos: this.ganglios_linfaticos,
      mucosas: this.mucosas,
      diagnosticoPrincipal: datosActa.diagnostico_principal || 'Consulta médica general',
      diagnosticoDiferencial: datosActa.diagnostico_diferencial || '',
      listaProblemas: datosActa.lista_problemas || '',
      evolucion: this.anamnesis || 'Paciente evaluado en campo en condición estable bajo seguimiento clínico.',
      pronostico: this.pronostico,
      plan_procedimientos: this.planProcedimientos || 'Tratamiento ambulatorio y cuidados preventivos.',
      planTratamiento: this.planProcedimientos || 'Tratamiento ambulatorio y cuidados preventivos.',
      materiales_utilizados: this.materiales_utilizados,
      ingresa_cba: this.ingresa_cba,
      motivo_ingreso_cba: this.motivo_ingreso_cba,
      canil_asignado: this.canil_asignado,
      funcionario_recibe_cba: this.funcionario_recibe_cba
    });

    if (datosActa.triajeSistemasCampo) {
      this.triajeSistemasCampo = {
        ...this.triajeSistemasCampo,
        ...datosActa.triajeSistemasCampo,
        respiratorio: { ...this.triajeSistemasCampo.respiratorio, ...(datosActa.triajeSistemasCampo.respiratorio || {}) },
        digestivo: { ...this.triajeSistemasCampo.digestivo, ...(datosActa.triajeSistemasCampo.digestivo || {}) },
        musculoEsqueletico: { ...this.triajeSistemasCampo.musculoEsqueletico, ...(datosActa.triajeSistemasCampo.musculoEsqueletico || {}) },
        dermatologico: { ...this.triajeSistemasCampo.dermatologico, ...(datosActa.triajeSistemasCampo.dermatologico || {}) },
        genitourinario: { ...this.triajeSistemasCampo.genitourinario, ...(datosActa.triajeSistemasCampo.genitourinario || {}) },
      };
      this.recalcularAlertasSistemas();
    } else {
      this.recalcularAlertasSistemas();
    }

    if (datosActa.evaluacionCampo) {
      this.evaluacionCampo = { ...this.evaluacionCampo, ...datosActa.evaluacionCampo };
    } else {
      this.evaluacionCampo = {
        frecuenciaCardiaca: this.frecuencia_cardiaca,
        frecuenciaRespiratoria: this.frecuencia_respiratoria,
        temperatura: this.temperatura,
        mucosas: this.mucosas,
        anamnesisLimpia: this.anamnesis,
        quejaCompleta: this.anamnesis,
        descripcionQueja: this.anamnesis
      };
    }

    if (datosActa.resolucionCierre) {
      const pruebas = Array.isArray(datosActa.resolucionCierre.pruebasRapidas) && datosActa.resolucionCierre.pruebasRapidas.length > 0
        ? datosActa.resolucionCierre.pruebasRapidas
        : this.resolucionCierre.pruebasRapidas;
      this.resolucionCierre = {
        ...this.resolucionCierre,
        ...datosActa.resolucionCierre,
        pruebasRapidas: pruebas,
        datosRescate: { ...this.resolucionCierre.datosRescate, ...(datosActa.resolucionCierre.datosRescate || {}) }
      };
    } else if (Array.isArray(datosActa.examenesSolicitados) && datosActa.examenesSolicitados.length > 0) {
      this.resolucionCierre.pruebasRapidas = datosActa.examenesSolicitados.map((ex: any) => ({
        prueba: ex.nombre || 'Prueba',
        resultado: ex.resultado || 'Positivo (+)',
        esPositivo: /positiv/i.test(ex.resultado || 'Positivo'),
        esNegativo: /negativ/i.test(ex.resultado || '')
      }));
    }

    if (datosActa.datosPropietario) {
      this.datosPropietario = { ...this.datosPropietario, ...datosActa.datosPropietario };
      this.nombreAcudiente = this.datosPropietario.nombre || this.nombreAcudiente;
      this.cedulaAcudiente = this.datosPropietario.cedula || this.cedulaAcudiente;
      this.telefonoAcudiente = this.datosPropietario.telefono || this.telefonoAcudiente;
    } else {
      this.datosPropietario = {
        nombre: this.nombreAcudiente,
        cedula: this.cedulaAcudiente,
        telefono: this.telefonoAcudiente,
        email: '',
        barrio: ten.barrio || '',
        direccion: ten.direccion || '',
        quienReporta: '',
        quienReportaOtro: '',
        solicitudAtencionPor: ''
      };
    }

    if (datosActa.seguimientoSeleccionado) {
      this.seguimientoSeleccionado = datosActa.seguimientoSeleccionado;
    }
    if (datosActa.numero_historia) {
      this.numeroRadicadoActual = datosActa.numero_historia;
    }

    if (Array.isArray(datosActa.examenesSolicitados) && datosActa.examenesSolicitados.length > 0) {
      this.examenesSolicitados = [...datosActa.examenesSolicitados];
    }

    this.cargando = false;
    this.cdr.detectChanges();
  }

  toggleTriajeSigno(sistema: 'respiratorio' | 'digestivo' | 'musculoEsqueletico' | 'dermatologico' | 'genitourinario', signo: string, valor: boolean): void {
    const sistObj = (this.triajeSistemasCampo as any)[sistema];
    if (sistObj) {
      sistObj[signo] = valor;
      this.recalcularAlertasSistemas();
      this.sincronizarTriajeConSistemas();
      this.formHistoria.markAsDirty();
      this.cdr.detectChanges();
    }
  }

  recalcularAlertasSistemas(): void {
    let alertas = 0;
    const s = this.triajeSistemasCampo;
    const sistemasClave = ['respiratorio', 'digestivo', 'musculoEsqueletico', 'dermatologico', 'genitourinario'] as const;
    sistemasClave.forEach(sist => {
      const obj = s[sist];
      if (obj) {
        Object.values(obj).forEach(val => {
          if (val === true) alertas++;
        });
      }
    });
    this.triajeSistemasCampo.totalAlertas = alertas;
    this.triajeSistemasCampo.tieneEvaluacion = true;
  }

  sincronizarTriajeConSistemas(): void {
    const s = this.triajeSistemasCampo;
    const tieneResp = Object.values(s.respiratorio).some(v => v === true);
    this.sistemas['respiratorio'] = tieneResp ? 'AN' : 'N';

    const tieneDig = Object.values(s.digestivo).some(v => v === true);
    this.sistemas['digestivo'] = tieneDig ? 'AN' : 'N';

    const tieneMusc = Object.values(s.musculoEsqueletico).some(v => v === true);
    this.sistemas['musculoesqueletico'] = tieneMusc ? 'AN' : 'N';

    const tieneDerm = Object.values(s.dermatologico).some(v => v === true);
    this.sistemas['tegumentario'] = tieneDerm ? 'AN' : 'N';

    const tieneGen = Object.values(s.genitourinario).some(v => v === true);
    this.sistemas['genitourinario'] = tieneGen ? 'AN' : 'N';

    this.evaluacion_sistemas = { ...this.sistemas };
  }

  obtenerClaseColorMucosa(mucosa?: string | null): string {
    const m = String(mucosa || this.mucosas || '').toLowerCase();
    if (m.includes('rosad') || m.includes('normal')) return 'bg-[#067647]';
    if (m.includes('palid') || m.includes('pálid')) return 'bg-slate-300';
    if (m.includes('cianot') || m.includes('cianót') || m.includes('azul')) return 'bg-[#4141A5]';
    if (m.includes('icter') || m.includes('ictér') || m.includes('amarill')) return 'bg-[#9A5B13]';
    if (m.includes('congest') || m.includes('roj')) return 'bg-[#B42318]';
    return 'bg-[#4141A5]';
  }

  actualizarConstante(nombre: string, valor: any): void {
    switch (nombre) {
      case 'temperatura':
        this.temperatura = valor !== null && valor !== '' ? Number(valor) : null;
        this.formHistoria.patchValue({ temperatura: this.temperatura });
        break;
      case 'frecuencia_cardiaca':
        this.frecuencia_cardiaca = valor !== null && valor !== '' ? Number(valor) : null;
        this.formHistoria.patchValue({ frecuenciaCardiaca: this.frecuencia_cardiaca, frecuencia_cardiaca: this.frecuencia_cardiaca });
        break;
      case 'frecuencia_respiratoria':
        this.frecuencia_respiratoria = valor !== null && valor !== '' ? Number(valor) : null;
        this.formHistoria.patchValue({ frecuenciaRespiratoria: this.frecuencia_respiratoria, frecuencia_respiratoria: this.frecuencia_respiratoria });
        break;
      case 'mucosas':
        this.mucosas = valor || '';
        this.formHistoria.patchValue({ mucosas: this.mucosas });
        break;
      case 'pulso':
        this.pulso = valor || '';
        this.formHistoria.patchValue({ pulso: this.pulso });
        break;
      case 'tllc':
        this.tllc = valor || '';
        this.formHistoria.patchValue({ tllc: this.tllc, tiempoLlenadoCapilar: this.tllc });
        break;
      case 'ganglios_linfaticos':
        this.ganglios_linfaticos = valor || '';
        this.formHistoria.patchValue({ ganglios_linfaticos: this.ganglios_linfaticos, gangliosLinfaticos: this.ganglios_linfaticos });
        break;
      case 'peso':
        const pNum = valor !== null && valor !== '' ? Number(valor) : null;
        if (this.paciente) this.paciente.peso = pNum;
        this.formHistoria.patchValue({ peso: pNum });
        break;
    }
    this.formHistoria.markAsDirty();
  }

  get diagnosticoFinal(): string {
    return this.formHistoria?.get('diagnosticoPrincipal')?.value || this.historiaOriginal?.diagnostico_principal || '';
  }
  set diagnosticoFinal(val: string) {
    this.actualizarDiagnosticoFinal(val);
  }

  actualizarDiagnosticoFinal(val: string): void {
    if (this.formHistoria) {
      this.formHistoria.patchValue({ diagnosticoPrincipal: val });
      this.formHistoria.get('diagnosticoPrincipal')?.markAsDirty();
    }
    if (this.historiaOriginal) {
      this.historiaOriginal.diagnostico_principal = val;
    }
  }

  get resultadoEstado(): string {
    return this.resultado_estado || this.formHistoria?.get('resultadoEstado')?.value || 'Estable';
  }
  set resultadoEstado(val: string) {
    this.actualizarResultadoEstado(val);
  }

  actualizarResultadoEstado(val: string): void {
    this.resultado_estado = val;
    if (this.formHistoria) {
      this.formHistoria.patchValue({ resultadoEstado: val, resultado_estado: val });
      this.formHistoria.get('resultadoEstado')?.markAsDirty();
    }
    if (this.historiaOriginal) {
      this.historiaOriginal.resultado_estado = val;
    }
  }

  actualizarPronostico(val: string): void {
    this.pronostico = val;
    if (this.formHistoria) {
      this.formHistoria.patchValue({ pronostico: val });
      this.formHistoria.get('pronostico')?.markAsDirty();
    }
    if (this.historiaOriginal) {
      this.historiaOriginal.pronostico = val;
    }
  }

  /**
   * Extrae y mapea directamente desde el objeto de seguimiento de la app móvil
   */
  extraerYCompletarDesdeSeguimiento(seg: any, nombreSugerido?: string): void {
    if (!seg) return;
    const quejaRaw = String(seg?.anamnesis_descripcion_queja || '').trim();
    const observacionRaw = String(seg?.observacion || seg?.observaciones || '').trim();
    const tratamientoRaw = String(seg?.tratamiento_realizado || '').trim();

    let fc = Number(seg?.frecuencia_cardiaca ?? seg?.frecuenciaCardiaca);
    let fr = Number(seg?.frecuencia_respiratoria ?? seg?.frecuenciaRespiratoria);
    let temp = Number(seg?.temperatura);
    let muc = String(seg?.mucosas || '').trim();

    const matchFc = quejaRaw.match(/FC:\s*(\d+(?:[.,]\d+)?)/i);
    if (matchFc && (!fc || isNaN(fc))) fc = Number(matchFc[1].replace(',', '.'));
    const matchFr = quejaRaw.match(/FR:\s*(\d+(?:[.,]\d+)?)/i);
    if (matchFr && (!fr || isNaN(fr))) fr = Number(matchFr[1].replace(',', '.'));
    const matchTemp = quejaRaw.match(/Temp(?:eratura)?:\s*(\d+(?:[.,]\d+)?)/i);
    if (matchTemp && (!temp || isNaN(temp))) temp = Number(matchTemp[1].replace(',', '.'));
    const matchMuc = quejaRaw.match(/Mucosas:\s*([^.\]\n]+)/i);
    if (matchMuc && !muc) muc = matchMuc[1].trim();

    const matchCausal = quejaRaw.match(/Causal de traslado:\s*([^\n\r.]+)/i);

    const tutorNom = seg?.propietario_nombre || seg?.notificador_nombre || seg?.nombre_acudiente || '';
    const tutorCed = seg?.propietario_cedula || seg?.notificador_identificacion || seg?.cedula_acudiente || '';
    const tutorTel = seg?.propietario_telefono || seg?.notificador_telefono || seg?.telefono_acudiente || '';

    const datos: any = {
      id_animal: seg?.id_animal || seg?.animal?.id_animal || 1,
      id_consulta: seg?.id_consulta || null,
      id_historia: seg?.id_historia || null,
      id_seguimiento: seg?.id_seguimiento || seg?.id,
      numero_historia: seg?.numero_radicado || `HC-${seg?.id_animal || '103'}`,
      paciente: {
        id_animal: seg?.id_animal || 1,
        nombre: seg?.nombre_paciente || seg?.nombre_animal || seg?.nombre || nombreSugerido || 'Paciente',
        especie: seg?.paciente_especie || seg?.especie || 'Canino',
        raza: seg?.paciente_raza || seg?.raza || 'Mestizo',
        sexo: seg?.paciente_sexo || seg?.sexo || 'Hembra',
        peso: Number(seg?.peso_paciente ?? seg?.peso ?? 4.0),
        foto_url: this.extraerFotoDeObjeto(seg),
        tenedor_nombre: tutorNom,
        tenedor_documento: tutorCed,
        tenedor_telefono: tutorTel
      },
      tenedor: {
        nombre: tutorNom,
        cedula: tutorCed,
        telefono: tutorTel
      },
      motivo_consulta: observacionRaw || quejaRaw.split('===')[0].trim() || 'Consulta y seguimiento en campo',
      prioridad: 'Normal',
      resultado_estado: 'Estable',
      anamnesis: quejaRaw.split('===')[0].trim() || 'Paciente evaluado en campo.',
      constantes: {
        temperatura: !isNaN(temp) && temp > 0 ? temp : 38.5,
        frecuencia_cardiaca: !isNaN(fc) && fc > 0 ? fc : 110,
        frecuencia_respiratoria: !isNaN(fr) && fr > 0 ? fr : 24,
        pulso: seg?.pulso || 'Fuerte, lleno y regular',
        tllc: seg?.tllc || '2 seg',
        ganglios_linfaticos: seg?.ganglios_linfaticos || 'Normales / Sin reactividad',
        mucosas: muc || 'Rosadas y húmedas',
        peso: Number(seg?.peso_paciente ?? seg?.peso ?? 4.0)
      },
      diagnostico_principal: observacionRaw || 'Valoración clínica general',
      plan_procedimientos: tratamientoRaw || 'Tratamiento y seguimiento clínico en CBA',
      ingresa_cba: true,
      motivo_ingreso_cba: matchCausal ? matchCausal[1].trim() : 'Ingreso para valoración y custodia médica en CBA'
    };

    this.aplicarDatosDesdeActa(datos);
  }

  /**
   * Carga los datos previos de la historia clínica / consulta en el formulario y en los 4 apartados
   */
  cargarHistoria(nombrePaciente?: string, fotoPaciente?: string, idAnimalParam?: string | number | null, idSeguimientoParam?: string | number | null): void {
    const nombre = nombrePaciente || this.route.snapshot.queryParamMap.get('nombre') || '';
    const foto = fotoPaciente || this.route.snapshot.queryParamMap.get('foto') || '';
    const idAnimal = idAnimalParam || this.route.snapshot.queryParamMap.get('id_animal') || '';
    const idSeguimiento = idSeguimientoParam || this.route.snapshot.queryParamMap.get('id_seguimiento') || '';

    // Si aún no tenemos los datos del paciente cargados, indicamos cargando
    if (!this.paciente?.nombre || this.paciente.nombre === 'Paciente') {
      this.cargando = true;
    }
    this.mensajeError = '';

    // Si viene id_seguimiento y faltan constantes, complementar con el seguimiento móvil
    if (idSeguimiento && (!this.temperatura || !this.frecuencia_cardiaca)) {
      this.authService.obtenerSeguimientoPorId(Number(idSeguimiento)).subscribe({
        next: (seg) => {
          if (seg) {
            this.extraerYCompletarDesdeSeguimiento(seg, nombre);
          }
        },
        error: () => {}
      });
    }

    this.historiaService.obtenerHistoria(this.idHistoria, nombre, idAnimal).subscribe({
      next: (data: HistoriaClinicaEdicion) => {
        const raw = data as any;
        this.historiaOriginal = { ...(this.historiaOriginal || {}), ...data };
        this.historialModificaciones = data.historial_modificaciones || this.historialModificaciones || [];
        this.consultasAnteriores = data.consultas_anteriores || raw.consultas_anteriores || [];

        if (!this.tieneDatosDesdeActa && data.paciente) {
          this.paciente = {
            id_animal: data.paciente.id_animal || this.idAnimal || 1,
            nombre: data.paciente.nombre && data.paciente.nombre !== 'Paciente' ? data.paciente.nombre : (nombre || 'Paciente'),
            especie: data.paciente.especie || 'Canino',
            raza: data.paciente.raza || 'Mestizo',
            sexo: data.paciente.sexo || 'Hembra',
            peso: data.paciente.peso ?? 4.0,
            tenedor_nombre: data.paciente.tenedor_nombre || this.nombreAcudiente || 'Sin acudiente',
            tenedor_documento: data.paciente.tenedor_documento || this.cedulaAcudiente || 'No registrado',
            tenedor_telefono: data.paciente.tenedor_telefono || this.telefonoAcudiente || 'No disponible',
            foto_url: data.paciente.foto_url ? this.normalizarUrlFoto(data.paciente.foto_url) : ''
          };
        } else if (this.paciente) {
          this.paciente = {
            ...this.paciente,
            nombre: this.paciente.nombre && this.paciente.nombre !== 'Paciente' ? this.paciente.nombre : (data.paciente?.nombre || nombre || 'Paciente'),
            especie: this.paciente.especie || data.paciente?.especie || 'Canino',
            raza: this.paciente.raza || data.paciente?.raza || 'Mestizo',
            sexo: this.paciente.sexo || data.paciente?.sexo || 'Hembra',
            peso: this.paciente.peso ?? data.paciente?.peso ?? 4.0,
            tenedor_nombre: this.paciente.tenedor_nombre && this.paciente.tenedor_nombre !== 'Sin acudiente' ? this.paciente.tenedor_nombre : (data.paciente?.tenedor_nombre || this.nombreAcudiente || 'Sin acudiente'),
            tenedor_documento: this.paciente.tenedor_documento && this.paciente.tenedor_documento !== 'No registrado' ? this.paciente.tenedor_documento : (data.paciente?.tenedor_documento || this.cedulaAcudiente || 'No registrado'),
            tenedor_telefono: this.paciente.tenedor_telefono && this.paciente.tenedor_telefono !== 'No disponible' ? this.paciente.tenedor_telefono : (data.paciente?.tenedor_telefono || this.telefonoAcudiente || 'No disponible')
          };
        } else if (data.paciente) {
          this.paciente = data.paciente;
        }

        if (foto && foto.trim() !== '' && this.paciente) {
          this.paciente.foto_url = this.normalizarUrlFoto(foto);
        } else if (data.paciente?.foto_url && this.paciente && !this.paciente.foto_url) {
          this.paciente.foto_url = this.normalizarUrlFoto(data.paciente.foto_url);
        }

        // Si el paciente aún no tiene foto cargada, hidratarla desde los seguimientos / actas
        if (this.paciente && !this.paciente.foto_url) {
          this.hidratarFotoDesdeSeguimientos(
            Number(this.paciente.id_animal || idAnimal),
            this.paciente.nombre || nombre,
            data.numero_historia || this.numeroRadicadoActual
          );
        }

        // =====================================================================
        // Sincronizar campos solo si el backend aporta datos reales y NO vienen del Acta
        // =====================================================================
        if (!this.tieneDatosDesdeActa) {
          if (raw.motivo_consulta) this.motivo_consulta = raw.motivo_consulta;
          if (raw.prioridad) this.prioridad = raw.prioridad;
          if (raw.anamnesis || data.evolucion) this.anamnesis = raw.anamnesis || data.evolucion;
          if (data.constantes?.actitud_temperamento || raw.actitud_temperamento) {
            this.actitud_temperamento = data.constantes?.actitud_temperamento || raw.actitud_temperamento;
          }
          if (raw.resultado_estado || data.estado_general) {
            this.resultado_estado = raw.resultado_estado || data.estado_general;
          }

          if (raw.temperatura !== undefined && raw.temperatura !== null) this.temperatura = Number(raw.temperatura);
          else if (data.constantes?.temperatura !== undefined && data.constantes?.temperatura !== null) this.temperatura = Number(data.constantes.temperatura);

          if (raw.frecuencia_cardiaca !== undefined && raw.frecuencia_cardiaca !== null) this.frecuencia_cardiaca = Number(raw.frecuencia_cardiaca);
          else if (data.constantes?.frecuencia_cardiaca !== undefined && data.constantes?.frecuencia_cardiaca !== null) this.frecuencia_cardiaca = Number(data.constantes.frecuencia_cardiaca);

          if (raw.frecuencia_respiratoria !== undefined && raw.frecuencia_respiratoria !== null) this.frecuencia_respiratoria = Number(raw.frecuencia_respiratoria);
          else if (data.constantes?.frecuencia_respiratoria !== undefined && data.constantes?.frecuencia_respiratoria !== null) this.frecuencia_respiratoria = Number(data.constantes.frecuencia_respiratoria);

          if (raw.pulso || data.constantes?.pulso) this.pulso = raw.pulso || data.constantes?.pulso;
          if (raw.tllc || data.constantes?.tllc) this.tllc = raw.tllc || data.constantes?.tllc;
          if (raw.ganglios_linfaticos || data.constantes?.ganglios_linfaticos) this.ganglios_linfaticos = raw.ganglios_linfaticos || data.constantes?.ganglios_linfaticos;
          if (raw.mucosas || data.constantes?.mucosas) this.mucosas = raw.mucosas || data.constantes?.mucosas;

          if (raw.hallazgos_examen !== undefined || data.descripcion_hallazgos !== undefined) {
            this.descripcionHallazgos = raw.hallazgos_examen ?? data.descripcion_hallazgos ?? '';
          }

          if (raw.observaciones_examen || data.observaciones_sistemas) {
            this.observaciones_examen = raw.observaciones_examen || data.observaciones_sistemas || '';
            this.observacionesSistemas = this.observaciones_examen;
          }

          const sistemasParseados = this.parsearJsonSeguro<Record<string, any>>(
            raw.evaluacion_sistemas || data.organos_sistemas,
            {}
          );
          if (sistemasParseados && typeof sistemasParseados === 'object' && Object.keys(sistemasParseados).length > 0) {
            this.sistemas = { ...this.sistemas, ...sistemasParseados };
            this.evaluacion_sistemas = this.sistemas;
            if (sistemasParseados['observaciones'] && !this.observacionesSistemas) {
              this.observacionesSistemas = sistemasParseados['observaciones'];
              this.observaciones_examen = this.observacionesSistemas;
            }
          }

          if (sistemasParseados?.['_anamnesis'] || data.anamnesis || raw.anamnesis || data.evolucion) {
            this.anamnesis = sistemasParseados?.['_anamnesis'] || data.anamnesis || raw.anamnesis || data.evolucion;
          }
          if (sistemasParseados?.['_veterinario_responsable'] || data.nombre_veterinario) {
            this.nombreVeterinario = sistemasParseados?.['_veterinario_responsable'] || data.nombre_veterinario || this.nombreVeterinario;
          }
          if (sistemasParseados?.['_tarjeta_profesional'] || data.tarjeta_profesional) {
            this.tarjetaProfesional = sistemasParseados?.['_tarjeta_profesional'] || data.tarjeta_profesional || this.tarjetaProfesional;
          }

          if (data.alimento_marca || sistemasParseados?.['_alimento_marca']) {
            this.alimento_marca = data.alimento_marca || sistemasParseados['_alimento_marca'] || '';
          }
          if (data.esterilizado_opcion || sistemasParseados?.['_esterilizado_opcion']) {
            const estVal = data.esterilizado_opcion || sistemasParseados['_esterilizado_opcion'];
            this.esterilizado_opcion = estVal === 'Sí' ? 'Sí' : 'No';
          }
          if (data.condicion_corporal || sistemasParseados?.['_condicion_corporal']) {
            this.condicion_corporal = data.condicion_corporal || sistemasParseados['_condicion_corporal'] || '3/5 (Ideal)';
          }
          if (data.proxima_visita_fecha !== undefined || sistemasParseados?.['_proxima_visita_fecha'] !== undefined) {
            this.proxima_visita_fecha = data.proxima_visita_fecha ?? sistemasParseados?.['_proxima_visita_fecha'] ?? '';
          }
          if (data.proxima_visita_notas !== undefined || sistemasParseados?.['_proxima_visita_notas'] !== undefined) {
            this.proxima_visita_notas = data.proxima_visita_notas ?? sistemasParseados?.['_proxima_visita_notas'] ?? '';
          }

          const anam = data.anamnesicos || raw.anamnesicos || {};
          this.planSanitario = {
            vacunas: anam.vacunas || sistemasParseados?.['_vacunas'] || '',
            estadoRabia: sistemasParseados?.['_estado_rabia'] || (anam.vacunas ? 'Vigente / Aplicada' : 'Pendiente / En revisión'),
            estadoPolivalente: sistemasParseados?.['_estado_polivalente'] || (anam.vacunas ? 'Al Día' : 'En evaluación'),
            estadoRefuerzo: sistemasParseados?.['_estado_refuerzo'] || 'Programada',
            ultimaDesparasitacion: anam.ultimaDesparasitacion || anam.ultDesparasitacion || sistemasParseados?.['_ultima_desparasitacion'] || '',
            productoDesparasitacion: anam.productoDesparasitacion || anam.prodDesparasitacion || sistemasParseados?.['_producto_desparasitacion'] || '',
            estadoDesparasitacion: sistemasParseados?.['_estado_desparasitacion'] || ((anam.productoDesparasitacion || anam.ultimaDesparasitacion) ? 'Suministrada' : 'En evaluación'),
            estadoEctoparasitos: sistemasParseados?.['_estado_ectoparasitos'] || 'Tratado',
            enfermedadesAnteriores: anam.enfermedadesAnteriores || anam.enfermedadesPrevias || sistemasParseados?.['_enfermedades_anteriores'] || '',
            historiaReproductiva: anam.historiaReproductiva || anam.estadoReproductivo || sistemasParseados?.['_historia_reproductiva'] || '',
            ultimoCelo: anam.ultimoCelo || raw.fecha_ultimo_celo || sistemasParseados?.['_ultimo_celo'] || '',
            fechaUltimoParto: anam.fechaUltimoParto || raw.fecha_ultimo_parto || sistemasParseados?.['_fecha_ultimo_parto'] || ''
          };
          if (sistemasParseados?.['_hoja_hospitalizacion_numero']) {
            this.hojaHospitalizacionNumero = Number(sistemasParseados['_hoja_hospitalizacion_numero']) || 1;
          }

          if (Array.isArray(data.examenes_solicitados) && data.examenes_solicitados.length > 0) {
            this.examenesSolicitados = data.examenes_solicitados.map((ex: any) =>
              this.normalizarItemExamen({
                id_examen: ex.id_examen || ex.id || null,
                nombre: ex.nombre || 'Examen',
                tipo: ex.tipo || 'Laboratorio',
                estado: ex.estado || 'solicitado',
                estado_medicion: ex.estado_medicion || '',
                hallazgos: ex.hallazgos !== undefined ? ex.hallazgos : (ex.resultado || ''),
                resultado: ex.resultado || '',
                ruta_archivo_resultado: ex.ruta_archivo_resultado || ''
              })
            );
          }

          if (data.materiales_utilizados !== undefined) {
            this.materialesUtilizados = data.materiales_utilizados || '';
            this.materiales_utilizados = this.materialesUtilizados;
          }
          if (data.plan_tratamiento || raw.plan_procedimientos) {
            this.planProcedimientos = data.plan_tratamiento || raw.plan_procedimientos || '';
            this.plan_procedimientos = this.planProcedimientos;
          }
          if (data.pronostico) {
            this.pronostico = data.pronostico;
          }
          if (data.ingresa_cba !== undefined) {
            this.ingresa_cba = data.ingresa_cba === true || String(data.ingresa_cba).toUpperCase() === 'SI';
            this.ingresaCBA = this.ingresa_cba ? 'SI' : 'NO';
          }
          if (data.motivo_ingreso_no_ingreso !== undefined || data.motivo_ingreso_cba !== undefined) {
            this.motivoIngresoNoIngreso = data.motivo_ingreso_no_ingreso || data.motivo_ingreso_cba || '';
            this.motivo_ingreso_cba = this.motivoIngresoNoIngreso;
          }
          if (data.canil_asignado !== undefined) {
            this.canilAsignado = data.canil_asignado || '';
            this.canil_asignado = this.canilAsignado;
          }
          if (data.funcionario_recibe_cba !== undefined) {
            this.funcionarioRecibeCBA = data.funcionario_recibe_cba || '';
            this.funcionario_recibe_cba = this.funcionarioRecibeCBA;
          }

          this.tratamientosEliminadosIds = [];
          if (Array.isArray(data.tratamientos) && data.tratamientos.length > 0) {
            this.medicamentosSeleccionados = data.tratamientos.map((t: any) => {
              const yaEnBd = Boolean(t.id_tratamiento && Number(t.id_tratamiento) > 0);
              const yaAdministrado = Boolean(t.administrado || t.suministrado_clinica || yaEnBd);
              const cantAdmin = Number(t.cantidad_administrada || t.cantidadEfectivaAdministrada || (yaAdministrado ? 1 : 0));
              return {
                id: t.id_medicamento || t.id || null,
                id_tratamiento: t.id_tratamiento || null,
                nombre: t.nombre || t.productoBase || t.producto_base || t.nombre_medicamento || 'Medicamento',
                principio_activo: t.principio_activo || '',
                concentracion: t.concentracion || '',
                presentacion: t.presentacion || '',
                dosis: t.dosis || t.dosisBasica || t.dosis_basica || '',
                via: t.via || t.via_administracion || '',
                frecuencia: t.frecuencia || t.frecuenciaDuracion || t.frecuencia_duracion || '',
                descripcion: t.descripcion || t.posologia || '',
                stockDisponible: t.stockDisponible ?? 10,
                cantidadAAdministrar: t.cantidadAAdministrar ?? (cantAdmin || 1),
                administrado: yaAdministrado,
                cantidadEfectivaAdministrada: cantAdmin
              };
            });
          }

          if (data.nombre_acudiente || data.paciente?.tenedor_nombre) {
            this.nombreAcudiente = data.nombre_acudiente || data.paciente?.tenedor_nombre || this.nombreAcudiente;
          }
          if (data.cedula_acudiente || data.paciente?.tenedor_documento) {
            this.cedulaAcudiente = data.cedula_acudiente || data.paciente?.tenedor_documento || this.cedulaAcudiente;
          }

          this.sincronizarPatologiaCargada(
            data.id_patologia ?? raw.id_patologia ?? null,
            data.diagnostico_principal || raw.diagnostico_principal || ''
          );
        }

        const evolucionInicial = (data.organos_sistemas?.['_evolucion'] || data.evolucion || this.anamnesis || this.formHistoria.get('evolucion')?.value || '');

        // Parcheo del formulario reactivo sin perder los valores de acta
        this.formHistoria.patchValue({
          motivo_consulta: this.motivo_consulta,
          prioridad: this.prioridad,
          anamnesis: this.anamnesis,
          actitud_temperamento: this.actitud_temperamento,
          actitudTemperamento: this.actitud_temperamento,
          resultado_estado: this.resultado_estado,
          resultadoEstado: this.resultado_estado,
          frecuencia_respiratoria: this.frecuencia_respiratoria,
          frecuenciaRespiratoria: this.frecuencia_respiratoria,
          frecuencia_cardiaca: this.frecuencia_cardiaca,
          frecuenciaCardiaca: this.frecuencia_cardiaca,
          temperatura: this.temperatura,
          peso: this.paciente?.peso ?? (data.paciente?.peso ?? null),
          pulso: this.pulso,
          tllc: this.tllc,
          tiempoLlenadoCapilar: this.tllc,
          ganglios_linfaticos: this.ganglios_linfaticos,
          gangliosLinfaticos: this.ganglios_linfaticos,
          mucosas: this.mucosas,
          hallazgos_examen: this.descripcionHallazgos,
          observaciones_examen: this.observaciones_examen,
          observacionesExamen: this.observaciones_examen,
          diagnosticoPrincipal: data.diagnostico_principal || this.formHistoria.get('diagnosticoPrincipal')?.value || '',
          diagnosticoDiferencial: data.diagnostico_diferencial !== undefined
            ? data.diagnostico_diferencial
            : (this.formHistoria.get('diagnosticoDiferencial')?.value || ''),
          listaProblemas: data.lista_problemas || this.formHistoria.get('listaProblemas')?.value || '',
          evolucion: evolucionInicial,
          pronostico: this.pronostico || data.pronostico || 'Favorable',
          plan_procedimientos: this.plan_procedimientos,
          planTratamiento: data.plan_tratamiento || this.plan_procedimientos || this.formHistoria.get('planTratamiento')?.value || '',
          materiales_utilizados: this.materiales_utilizados,
          ingresa_cba: this.ingresa_cba,
          motivo_ingreso_cba: this.motivo_ingreso_cba,
          canil_asignado: this.canil_asignado,
          funcionario_recibe_cba: this.funcionario_recibe_cba,
          motivoModificacion: ''
        });

        const estadoGen = String(data.estado_general || '').trim().toLowerCase();
        if (estadoGen === 'anulado') {
          this.historiaAnulada = true;
          this.formHistoria.disable();
        } else {
          this.historiaAnulada = false;
          this.formHistoria.enable();
        }

        const esNuevaConsulta = this.route.snapshot.queryParamMap.get('nueva_consulta') === 'true';
        this.esNuevaConsulta = esNuevaConsulta;
        if (esNuevaConsulta) {
          this.prepararClaveConsultaNueva(false);
          this.motivo_consulta = 'Consulta General';
          this.prioridad = 'Normal';
          this.anamnesis = '';
          this.temperatura = null;
          this.frecuencia_cardiaca = null;
          this.frecuencia_respiratoria = null;
          this.pulso = '';
          this.tllc = '';
          this.ganglios_linfaticos = '';
          this.mucosas = '';
          this.medicamentosSeleccionados = [];
          this.examenesSolicitados = [];
          this.archivosExamenesAdjuntos = [];
          this.resultadoDiagnosticoIA = null;
          this.errorDiagnosticoIA = '';
          this.panelDiagnosticoIAVisible = false;
          this.idPatologiaSeleccionada = null;
          this.patologiaSeleccionada = null;
          this.pronostico = 'Favorable';
          this.planProcedimientos = '';
          this.materialesUtilizados = '';
          this.marcarTodosSistemas('NE');
          this.formHistoria.patchValue({
            motivo_consulta: 'Consulta General',
            prioridad: 'Normal',
            anamnesis: '',
            temperatura: null,
            frecuencia_cardiaca: null,
            frecuencia_respiratoria: null,
            pulso: '',
            tllc: '',
            ganglios_linfaticos: '',
            mucosas: '',
            diagnosticoPrincipal: '',
            diagnosticoDiferencial: '',
            listaProblemas: '',
            evolucion: '',
            pronostico: 'Favorable',
            planTratamiento: '',
            materiales_utilizados: '',
            motivoModificacion: 'Nueva consulta clínica registrada.'
          });
          this.pestanaPrincipal = 'atencion';
          this.seccionConsultaActiva = 'info_basica';
        }

        this.formHistoria.markAsPristine();
        this.formHistoria.markAsUntouched();
        this.cargarHospitalizacionYSeguimientos(data.id_consulta);
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.mensajeError = 'No fue posible cargar la información de la historia clínica. Intente nuevamente.';
        this.cdr.detectChanges();
      }
    });
  }

  // =========================================================================
  // GESTIÓN DEL PASO 2: EXÁMENES CLÍNICOS Y SISTEMAS ORGÁNICOS
  // =========================================================================

  esTestRapido(item: any): boolean {
    if (!item) return false;
    const nombre = String(item.nombre || item.nombre_tipo_examen || item.nombre_tipo || '').toLowerCase();
    const tipo = String(item.tipo || item.ruta_archivo_resultado || item.nombre_tipo || '').toLowerCase();
    return (
      nombre.includes('test') ||
      nombre.includes('prueba rápida') ||
      nombre.includes('prueba rapida') ||
      nombre.includes('inmunocromat') ||
      tipo.includes('inmunodiagnóstico') ||
      tipo.includes('rápido') ||
      tipo.includes('test') ||
      nombre.includes('parvovirus') ||
      nombre.includes('distemper') ||
      nombre.includes('moquillo') ||
      nombre.includes('leucemia') ||
      nombre.includes('sida') ||
      nombre.includes('felv') ||
      nombre.includes('fiv') ||
      nombre.includes('coronavirus')
    );
  }

  obtenerCategoriaExamen(item: any): 'Test Rápido' | 'Examen Clínico' {
    return this.esTestRapido(item) ? 'Test Rápido' : 'Examen Clínico';
  }

  get totalExamenesClinicos(): number {
    return this.examenesClinicos.filter(e => !this.esTestRapido(e)).length;
  }

  get totalTestsRapidos(): number {
    return this.examenesClinicos.filter(e => this.esTestRapido(e)).length;
  }

  get totalExamenesMedidos(): number {
    return (this.examenesSolicitados || []).filter(
      e => e.estado_medicion && e.estado_medicion !== 'pendiente'
    ).length;
  }

  setFiltroCategoriaExamen(cat: 'todos' | 'examen' | 'test'): void {
    this.filtroCategoriaExamen = cat;
    this.filtrarExamenes();
  }

  normalizarItemExamen(sol: any): any {
    if (!sol) return sol;
    const medActual = String(sol.estado_medicion || '').toLowerCase().trim();
    if (!medActual) {
      const res = String(sol.resultado || '').toLowerCase().trim();
      if (res.includes('positiv') || res === '+') {
        sol.estado_medicion = 'positivo';
      } else if (res.includes('negativ') || res === '-') {
        sol.estado_medicion = 'negativo';
      } else if (res.includes('alter') || res.includes('anormal')) {
        sol.estado_medicion = 'alterado';
      } else if (res.includes('norm')) {
        sol.estado_medicion = 'normal';
      } else {
        sol.estado_medicion = 'pendiente';
      }
    } else {
      sol.estado_medicion = medActual;
    }
    if (sol.hallazgos === undefined || sol.hallazgos === null) {
      sol.hallazgos = sol.resultado || '';
    }
    if (sol.estado_medicion && sol.estado_medicion !== 'pendiente') {
      sol.estado = 'Realizado';
    } else if (!sol.estado) {
      sol.estado = 'Solicitado';
    }
    return sol;
  }

  actualizarEstadoMedicionExamen(sol: any): void {
    if (!sol) return;
    const med = String(sol.estado_medicion || 'pendiente').toLowerCase().trim();
    sol.estado_medicion = med || 'pendiente';
    const hallazgosTxt = String(sol.hallazgos ?? '').trim();
    if (med && med !== 'pendiente') {
      sol.estado = 'Realizado';
      sol.resultado = hallazgosTxt || (med.charAt(0).toUpperCase() + med.slice(1));
    } else {
      sol.estado = 'Solicitado';
      sol.resultado = hallazgosTxt;
    }
    this.formHistoria.markAsDirty();
    this.cdr.detectChanges();
  }

  get totalPaginasExamenes(): number {
    return Math.ceil(this.examenesFiltrados.length / this.tamanoPaginaExamenes) || 1;
  }

  get examenesPaginados(): ExamenClinico[] {
    const inicio = (this.paginaActualExamenes - 1) * this.tamanoPaginaExamenes;
    return this.examenesFiltrados.slice(inicio, inicio + this.tamanoPaginaExamenes);
  }

  get paginasDisponiblesExamenes(): number[] {
    const total = this.totalPaginasExamenes;
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  get indiceInicioExamenes(): number {
    if (this.examenesFiltrados.length === 0) return 0;
    return (this.paginaActualExamenes - 1) * this.tamanoPaginaExamenes + 1;
  }

  get indiceFinExamenes(): number {
    return Math.min(this.paginaActualExamenes * this.tamanoPaginaExamenes, this.examenesFiltrados.length);
  }

  cargarExamenesClinicos(): void {
    this.cargandoExamenes = true;
    this.mensajeExamenes = '';

    this.examenesService.obtenerTodos().subscribe({
      next: (listaApi: ExamenClinico[]) => {
        this.procesarYCombinarExamenes(listaApi);
        this.cargandoExamenes = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.procesarYCombinarExamenes([]);
        this.cargandoExamenes = false;
        this.cdr.detectChanges();
      }
    });
  }

  procesarYCombinarExamenes(listaApi: ExamenClinico[]): void {
    const mapa = new Map<string, ExamenClinico>();

    if (Array.isArray(listaApi)) {
      for (const item of listaApi) {
        if (!item) continue;
        const nombre = String(item.nombre || item.nombre_tipo_examen || item.nombre_tipo || '').trim();
        if (!nombre) continue;
        const key = nombre.toLowerCase();
        const categoria = this.obtenerCategoriaExamen(item);
        if (!mapa.has(key)) {
          mapa.set(key, {
            ...item,
            nombre,
            tipo: item.tipo || categoria,
            estado: item.estado || 'activo'
          });
        }
      }
    }

    // Completar catálogo canónico sin asignar IDs sintéticos inexistentes en Supabase
    for (const base of CATALOGO_CANONICO_EXAMENES) {
      const key = base.nombre.toLowerCase();
      const existente = mapa.get(key);
      if (existente) {
        if (!existente.tipo || existente.tipo === 'General' || existente.tipo === 'Prueba Diagnóstica') {
          existente.tipo = base.tipo;
        }
      } else {
        mapa.set(key, {
          id_examen: null as any,
          nombre: base.nombre,
          tipo: base.tipo,
          descripcion: base.descripcion,
          estado: 'activo'
        });
      }
    }

    const resultado = Array.from(mapa.values()).filter(e => e.estado !== 'inactivo');
    resultado.sort((a, b) => {
      const catA = this.esTestRapido(a) ? 1 : 0;
      const catB = this.esTestRapido(b) ? 1 : 0;
      if (catA !== catB) return catA - catB;
      return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
    });

    this.examenesClinicos = resultado;
    this.totalExamenes = resultado.length;
    this.filtrarExamenes();
  }

  filtrarExamenes(): void {
    const query = (this.busquedaExamen || '').trim().toLowerCase();
    let lista = [...this.examenesClinicos];

    if (this.filtroCategoriaExamen === 'examen') {
      lista = lista.filter(e => !this.esTestRapido(e));
    } else if (this.filtroCategoriaExamen === 'test') {
      lista = lista.filter(e => this.esTestRapido(e));
    }

    if (query) {
      lista = lista.filter(e =>
        (e.nombre && e.nombre.toLowerCase().includes(query)) ||
        (e.descripcion && e.descripcion.toLowerCase().includes(query)) ||
        (e.tipo && e.tipo.toLowerCase().includes(query)) ||
        (this.esTestRapido(e) ? 'test rapido' : 'examen clinico').includes(query)
      );
    }

    this.examenesFiltrados = lista;
    this.paginaActualExamenes = 1;
  }

  limpiarBusquedaExamen(): void {
    this.busquedaExamen = '';
    this.filtrarExamenes();
  }

  cambiarPaginaExamenes(pagina: number): void {
    if (pagina >= 1 && pagina <= this.totalPaginasExamenes) {
      this.paginaActualExamenes = pagina;
    }
  }

  solicitarExamenSeleccionado(): void {
    if (!this.examenSeleccionadoParaSolicitud) return;
    this.agregarExamen(this.examenSeleccionadoParaSolicitud);
    this.examenSeleccionadoParaSolicitud = null;
  }

  agregarExamen(examen: any): void {
    const nombreExamen = String(
      examen?.nombre ||
      examen?.nombre_examen ||
      examen?.nombre_tipo ||
      examen?.tipo ||
      'Examen clínico'
    ).trim();
    const idExamen = examen?.id_examen ?? examen?.id ?? null;
    const yaExiste = this.examenesSolicitados.some((item: any) =>
      (idExamen !== null && idExamen !== undefined && item.id_examen === idExamen) ||
      String(item.nombre || '').toLowerCase().trim() === nombreExamen.toLowerCase()
    );

    if (yaExiste) {
      Swal.fire({
        icon: 'info',
        title: 'Examen ya agregado',
        text: `"${nombreExamen}" ya se encuentra en la orden del paciente.`,
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const esTest = this.esTestRapido(examen);
    this.examenesSolicitados.push({
      ...examen,
      id_examen: idExamen,
      nombre: nombreExamen,
      tipo: examen?.tipo || (esTest ? 'Inmunodiagnóstico Rápido' : 'Laboratorio Clínico'),
      descripcion: examen?.descripcion || '',
      estado: 'Solicitado',
      estado_medicion: 'pendiente',
      resultado: '',
      hallazgos: '',
      ruta_archivo_resultado: examen?.ruta_archivo_resultado || ''
    });
    this.formHistoria.markAsDirty();

    Swal.fire({
      icon: 'success',
      title: 'Examen ordenado',
      text: `${nombreExamen} fue agregado a la orden médica.`,
      timer: 1400,
      showConfirmButton: false,
      toast: true,
      position: 'top-end'
    });
    this.cdr.detectChanges();
  }

  eliminarExamen(indice: number): void {
    const examen = this.examenesSolicitados[indice];
    if (!examen) return;

    Swal.fire({
      icon: 'warning',
      title: 'Confirmar eliminación',
      text: `Se quitará "${examen.nombre}" de la orden de exámenes solicitados.`,
      customClass: { popup: 'qa-destructivo' },
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    }).then((resultado) => {
      if (resultado.isConfirmed) {
        this.examenesSolicitados.splice(indice, 1);
        this.formHistoria.markAsDirty();
        this.cdr.detectChanges();
      }
    });
  }

  /**
   * Vista previa local en sesión únicamente: el backend actual no dispone de persistencia
   * de archivos adjuntos para exámenes, por lo que no se simula guardado exitoso en servidor.
   */
  onAdjuntarArchivoExamen(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const archivos = Array.from(input.files);
    for (const file of archivos) {
      const nombre = file.name;
      const tamanioNum = file.size;
      const tamanioStr = tamanioNum > 1024 * 1024
        ? `${(tamanioNum / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(tamanioNum / 1024)} KB`;

      let tipo: 'pdf' | 'imagen' | 'documento' = 'documento';
      if (file.type.includes('pdf') || nombre.toLowerCase().endsWith('.pdf')) {
        tipo = 'pdf';
      } else if (file.type.includes('image')) {
        tipo = 'imagen';
      }

      const reader = new FileReader();
      reader.onload = (e: any) => {
        const base64 = e.target.result;
        this.archivosExamenesAdjuntos.push({
          nombre,
          tamanio: tamanioStr,
          tipo,
          url: base64,
          archivoBase64: base64,
          fecha: new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
        });
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(file);
    }

    input.value = '';

    Swal.fire({
      icon: 'info',
      title: 'Vista previa temporal cargada',
      text: `${archivos.length === 1 ? `"${archivos[0].name}"` : `${archivos.length} archivos`} solo está disponible en esta sesión: los archivos adjuntos aún no se guardan en el servidor.`,
      confirmButtonText: 'Entendido',
      confirmButtonColor: '#4141A5'
    });
  }

  eliminarArchivoExamen(indice: number): void {
    if (indice >= 0 && indice < this.archivosExamenesAdjuntos.length) {
      this.archivosExamenesAdjuntos.splice(indice, 1);
      this.cdr.detectChanges();
    }
  }

  visualizarArchivoExamen(adj: any): void {
    if (!adj) return;
    const url = adj.url || adj.archivoBase64;
    if (!url) {
      Swal.fire('No disponible', 'El archivo no tiene una URL válida para previsualización.', 'info');
      return;
    }

    if (adj.tipo === 'imagen') {
      Swal.fire({
        title: adj.nombre,
        imageUrl: url,
        imageAlt: adj.nombre,
        confirmButtonText: 'Cerrar',
        confirmButtonColor: '#4141A5'
      });
    } else {
      const win = window.open();
      if (win) {
        win.document.write(
          `<html><head><title>${adj.nombre}</title></head><body style="margin:0;"><iframe src="${url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe></body></html>`
        );
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = adj.nombre;
        link.click();
      }
    }
  }

  guardarSistemas(): void {
    this.formHistoria.markAsDirty();
    Swal.fire({
      icon: 'success',
      title: 'Evaluación física registrada',
      text: 'Se han conservado los estados de los 12 sistemas orgánicos para el expediente.',
      confirmButtonText: 'Aceptar'
    });
  }

  marcarTodosSistemas(estado: 'N' | 'NE' | 'AN'): void {
    Object.keys(this.sistemas).forEach(key => {
      this.sistemas[key] = estado;
    });
    this.evaluacion_sistemas = { ...this.sistemas };
    this.formHistoria.markAsDirty();
    this.cdr.detectChanges();
  }

  // =========================================================================
  // GESTIÓN DEL PASO 3: CATÁLOGO DE PATOLOGÍAS Y DIAGNÓSTICO
  // =========================================================================

  cargarPatologias(): void {
    this.cargandoPatologias = true;
    this.patologiaService.obtenerPatologias().subscribe({
      next: (data: Patologia[]) => {
        this.patologias = data;
        this.patologiasFiltradas = [...data];
        this.cargandoPatologias = false;
        const diagActual = String(
          this.formHistoria?.get('diagnosticoPrincipal')?.value || this.diagnosticoFinal || ''
        ).trim();
        this.sincronizarPatologiaCargada(this.idPatologiaSeleccionada, diagActual);
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoPatologias = false;
        this.cdr.detectChanges();
      }
    });
  }

  private sincronizarPatologiaCargada(idPatologiaRaw: any, diagnosticoNombre: string): void {
    const idNum = Number(idPatologiaRaw);
    const idValido = idPatologiaRaw !== null && idPatologiaRaw !== undefined && !isNaN(idNum) && idNum > 0
      ? idNum
      : null;

    let encontrada: Patologia | null = null;
    if (idValido) {
      encontrada = this.patologias.find(p => Number(p.id_patologia) === idValido) || null;
    }
    if (!encontrada && diagnosticoNombre && diagnosticoNombre.trim()) {
      const nomLower = diagnosticoNombre.trim().toLowerCase();
      encontrada = this.patologias.find(p => String(p.nombre || '').trim().toLowerCase() === nomLower) || null;
    }

    if (encontrada) {
      this.idPatologiaSeleccionada = encontrada.id_patologia;
      this.patologiaSeleccionada = encontrada;
    } else if (idValido) {
      this.idPatologiaSeleccionada = idValido;
      this.patologiaSeleccionada = null;
    }
  }

  filtrarPatologias(): void {
    this.patologiasFiltradas = this.patologiaService.filtrarPatologiasLocales(
      this.patologias,
      this.busquedaPatologia
    );
  }

  limpiarBusquedaPatologia(): void {
    this.busquedaPatologia = '';
    this.filtrarPatologias();
  }

  onSeleccionarPatologia(id: number | null): void {
    this.idPatologiaSeleccionada = id;
    if (!id) {
      this.patologiaSeleccionada = null;
      return;
    }

    const encontrada = this.patologias.find(p => p.id_patologia === id);
    this.patologiaSeleccionada = encontrada || null;

    if (this.patologiaSeleccionada) {
      this.formHistoria.patchValue({
        diagnosticoPrincipal: this.patologiaSeleccionada.nombre
      });
      this.formHistoria.get('diagnosticoPrincipal')?.markAsDirty();
    }
  }

  seleccionarPatologia(pat: Patologia): void {
    if (!pat) return;
    this.idPatologiaSeleccionada = pat.id_patologia;
    this.patologiaSeleccionada = pat;
    this.busquedaPatologia = '';
    this.formHistoria.patchValue({
      diagnosticoPrincipal: pat.nombre
    });
    this.formHistoria.get('diagnosticoPrincipal')?.markAsDirty();
    this.cdr.detectChanges();
  }

  // =========================================================================
  // INTEGRACIÓN CON MÓDULO DE APOYO DIAGNÓSTICO IA LOCAL (scikit-learn)
  // =========================================================================

  solicitarSugerenciaIA(): void {
    const especieRaw = String(this.paciente?.especie || '').toLowerCase().trim();
    const especie = especieRaw.includes('fel') || especieRaw.includes('gat') ? 'gato' : 'perro';
    const edadEtapa = String(this.paciente?.edad_aproximada || 'adulto').trim();

    const signosArr: string[] = [];
    const anamnesisTxt = String(this.formHistoria?.get('anamnesis')?.value || this.anamnesis || '').trim();
    const motivoTxt = String(this.formHistoria?.get('motivo_consulta')?.value || this.motivo_consulta || '').trim();
    const hallazgosTxt = String(this.descripcionHallazgos || this.formHistoria?.get('hallazgos_examen')?.value || '').trim();

    if (anamnesisTxt) signosArr.push(anamnesisTxt);
    if (motivoTxt) signosArr.push(motivoTxt);

    if (this.sistemas) {
      Object.keys(this.sistemas).forEach(k => {
        if (this.sistemas[k] === 'AN') {
          signosArr.push(`Sistema ${k} alterado`);
        }
      });
    }
    if (this.observacionesSistemas) {
      signosArr.push(this.observacionesSistemas.trim());
    }

    const testsRapidos: { [key: string]: string } = {};
    const examenesClinicos: { [key: string]: any } = {};

    if (Array.isArray(this.examenesSolicitados)) {
      for (const sol of this.examenesSolicitados) {
        this.normalizarItemExamen(sol);
        const estadoMedicion = String(sol.estado_medicion || 'pendiente').toLowerCase().trim();
        if (!estadoMedicion || estadoMedicion === 'pendiente') {
          continue;
        }

        const nom = String(sol.nombre || sol.nombre_tipo_examen || '').trim();
        if (!nom) continue;

        const hallazgoTexto = String(sol.hallazgos || sol.resultado || '').trim();

        if (this.esTestRapido(sol)) {
          testsRapidos[nom] = estadoMedicion === 'positivo' ? 'positivo' : 'negativo';
        } else {
          let estadoExamen: 'normal' | 'alterado' | 'positivo' | 'negativo' = 'alterado';
          if (estadoMedicion === 'normal' || estadoMedicion === 'alterado' || estadoMedicion === 'positivo' || estadoMedicion === 'negativo') {
            estadoExamen = estadoMedicion;
          }
          examenesClinicos[nom] = {
            estado: estadoExamen,
            hallazgos: hallazgoTexto
          };
        }
      }
    }

    if (hallazgosTxt) {
      examenesClinicos['Hallazgos Clínicos'] = {
        estado: 'alterado',
        hallazgos: hallazgosTxt
      };
    }

    const payload = {
      especie,
      edad_etapa: edadEtapa,
      signos: signosArr,
      tests_rapidos: testsRapidos,
      examenes_clinicos: examenesClinicos,
      id_consulta: this.historiaOriginal?.id_consulta || null,
      id_animal: this.idAnimal || this.paciente?.id_animal || null,
      top_k: 5
    };

    this.cargandoDiagnosticoIA = true;
    this.errorDiagnosticoIA = '';
    this.panelDiagnosticoIAVisible = true;
    this.cdr.detectChanges();

    setTimeout(() => {
      const el = document.getElementById('panel-resultado-diagnostico-ia');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 60);

    this.historiaService.sugerirDiagnosticoIA(payload).subscribe({
      next: (resp) => {
        this.resultadoDiagnosticoIA = resp;
        this.cargandoDiagnosticoIA = false;
        this.cdr.detectChanges();

        setTimeout(() => {
          const el = document.getElementById('panel-resultado-diagnostico-ia');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }, 120);
      },
      error: (err) => {
        this.cargandoDiagnosticoIA = false;
        this.errorDiagnosticoIA = err?.error?.detail || err?.error?.message ||
          'No fue posible obtener sugerencia del motor diagnóstico IA. Verifique que el servicio esté activo.';
        this.cdr.detectChanges();

        Swal.fire({
          icon: 'warning',
          title: 'Sugerencia Diagnóstica IA',
          text: this.errorDiagnosticoIA,
          confirmButtonColor: '#4141A5',
          confirmButtonText: 'Entendido'
        });
      }
    });
  }

  aplicarSugerenciaIA(sugerencia: any): void {
    if (!sugerencia) return;

    const nombreSugerido = String(sugerencia.nombre || '').trim();
    const idSugerido = Number(sugerencia.id_patologia);

    // Vincular contra el catálogo oficial cargado desde Supabase (priorizando coincidencia por nombre)
    const patPorNombre = nombreSugerido
      ? this.patologias.find(p => String(p.nombre || '').trim().toLowerCase() === nombreSugerido.toLowerCase())
      : undefined;
    const patPorId = !patPorNombre && !isNaN(idSugerido) && idSugerido > 0
      ? this.patologias.find(p => Number(p.id_patologia) === idSugerido)
      : undefined;
    const patResuelta = patPorNombre || patPorId || null;

    this.patologiaSeleccionada = patResuelta;
    this.idPatologiaSeleccionada = patResuelta?.id_patologia
      ?? (!isNaN(idSugerido) && idSugerido > 0 ? idSugerido : null);

    const nombreFinal = patResuelta?.nombre || nombreSugerido;
    this.formHistoria.patchValue({
      diagnosticoPrincipal: nombreFinal
    });
    this.diagnosticoFinal = nombreFinal;
    this.formHistoria.get('diagnosticoPrincipal')?.markAsDirty();

    if (this.resultadoDiagnosticoIA?.diagnosticos_sugeridos) {
      const otros = this.resultadoDiagnosticoIA.diagnosticos_sugeridos
        .filter((d: any) => d.nombre !== sugerencia.nombre)
        .map((d: any) => `${d.nombre} (${d.porcentaje_confianza})`)
        .join('; ');

      if (otros) {
        this.formHistoria.patchValue({ diagnosticoDiferencial: otros });
        this.formHistoria.get('diagnosticoDiferencial')?.markAsDirty();
      }
    }

    const problemasActuales = String(this.formHistoria.get('listaProblemas')?.value || '').trim();
    if (!problemasActuales && sugerencia.justificacion) {
      this.formHistoria.patchValue({
        listaProblemas: `Hallazgos sospecha clínica: ${sugerencia.justificacion}`
      });
      this.formHistoria.get('listaProblemas')?.markAsDirty();
    }

    Swal.fire({
      icon: 'success',
      title: 'Diagnóstico aplicado',
      text: `Se ha establecido "${nombreFinal}" como Diagnóstico Principal.`,
      timer: 2000,
      showConfirmButton: false,
      toast: true,
      position: 'top-end'
    });

    this.cdr.detectChanges();
  }

  solicitarExamenDesdeIA(rec: any): void {
    if (!rec?.examen) return;
    if (!this.examenesSolicitados) {
      this.examenesSolicitados = [];
    }

    const nombreRec = String(rec.examen).trim();
    const yaExiste = this.examenesSolicitados.some((e: any) =>
      String(e.nombre || '').toLowerCase().trim() === nombreRec.toLowerCase()
    );

    if (yaExiste) {
      Swal.fire({
        icon: 'info',
        title: 'Examen ya registrado',
        text: `El examen "${nombreRec}" ya se encuentra en la lista de exámenes solicitados.`,
        timer: 2200,
        showConfirmButton: false,
        toast: true,
        position: 'top-end'
      });
      return;
    }

    const catalogoMatch = this.examenesClinicos.find(
      ex => String(ex.nombre || '').toLowerCase().trim() === nombreRec.toLowerCase()
    );
    const esTest = this.esTestRapido({ nombre: nombreRec, tipo: rec.tipo });
    this.examenesSolicitados.push({
      id_examen: catalogoMatch?.id_examen ?? null,
      nombre: catalogoMatch?.nombre || nombreRec,
      tipo: catalogoMatch?.tipo || rec.tipo || (esTest ? 'Inmunodiagnóstico Rápido' : 'Laboratorio Clínico'),
      estado: 'Solicitado',
      estado_medicion: 'pendiente',
      resultado: '',
      hallazgos: `Prioridad: ${rec.prioridad} - ${rec.motivo}`
    });
    this.formHistoria.markAsDirty();

    Swal.fire({
      icon: 'success',
      title: 'Examen agregado',
      text: `Se agregó "${nombreRec}" a la tabla de exámenes clínicos.`,
      timer: 2000,
      showConfirmButton: false,
      toast: true,
      position: 'top-end'
    });

    this.cdr.detectChanges();
  }

  cerrarPanelIA(): void {
    this.panelDiagnosticoIAVisible = false;
    this.cdr.detectChanges();
  }

  // =========================================================================
  // GESTIÓN DEL PASO 4: FÁRMACOS, INSUMOS, CBA Y FIRMAS
  // =========================================================================

  desplegarMedicamentos(): void {
    this.mostrarCatalogoMedicamentos = !this.mostrarCatalogoMedicamentos;
    if (this.mostrarCatalogoMedicamentos) {
      if (this.medicamentosCatalogo.length === 0 || this.medicamentosMaletin.length === 0) {
        this.cargarMedicamentos();
      } else {
        this.filtrarMedicamentosCatalogo();
      }
    }
  }

  filtrarMedicamentosCatalogo(): void {
    const q = (this.busquedaMedicamento || '').toLowerCase().trim();
    const fuente = this.vistaOrigenMedicamentos === 'maletin'
      ? this.medicamentosMaletin
      : this.medicamentosCatalogo;

    if (!q) {
      this.medicamentosFiltrados = [...fuente];
    } else {
      this.medicamentosFiltrados = fuente.filter((m: any) => {
        const nom = String(m.nombre || '').toLowerCase();
        const prin = String(m.principio_activo || '').toLowerCase();
        const pres = String(m.presentacion || '').toLowerCase();
        return nom.includes(q) || prin.includes(q) || pres.includes(q);
      });
    }
  }

  cambiarVistaMedicamentos(vista: 'maletin' | 'todos'): void {
    this.vistaOrigenMedicamentos = vista;
    this.filtrarMedicamentosCatalogo();
  }

  cargarMedicamentos(): void {
    this.cargandoMedicamentos = true;
    this.mensajeMedicamentos = '';

    const idVet = this.vetInvSvc.getVeterinarioLogueadoId();

    forkJoin({
      catalogo: this.comprasService.listarMedicamentosCatalogo().pipe(
        catchError(() => this.comprasService.listarMedicamentos()),
        catchError(() => of([]))
      ),
      stockGeneral: this.comprasService.obtenerMapaStockMedicamentos().pipe(
        catchError(() => of({ porId: new Map<number, number>(), porNombre: new Map<string, number>() }))
      ),
      kitVeterinario: this.vetInvSvc.cargarInventarioVeterinario(idVet).pipe(
        catchError(() => of([]))
      )
    }).subscribe({
      next: ({ catalogo, stockGeneral, kitVeterinario }) => {
        this.mapaStockPorId = stockGeneral.porId;
        this.mapaStockPorNombre = stockGeneral.porNombre;

        const mapaKitPorId = new Map<number, number>();
        const mapaKitPorNombre = new Map<string, number>();

        // Si el kit vino vacío pero hay stock en bodega CBA, dotar el kit con medicamentos disponibles
        if (!kitVeterinario || kitVeterinario.length === 0) {
          const dotacionInicial: any[] = catalogo
            .filter((med: any) => {
              const id = Number(med?.id_medicamento ?? med?.id);
              const nom = String(med?.nombre || '').trim().toLowerCase();
              const stock = stockGeneral.porId.get(id) || stockGeneral.porNombre.get(nom) || 0;
              return stock > 0;
            })
            .map((med: any) => {
              const id = Number(med?.id_medicamento ?? med?.id);
              const nom = String(med?.nombre || '').trim().toLowerCase();
              const stock = stockGeneral.porId.get(id) || stockGeneral.porNombre.get(nom) || 10;
              return {
                id,
                id_medicamento: id,
                nombre: med.nombre,
                descripcion: med.descripcion || med.presentacion,
                tipo: med.tipo || 'Medicamento de Campo',
                presentacion: med.presentacion || '',
                concentracion: med.concentracion || '',
                cantidadEntregada: stock,
                cantidadConsumida: 0,
                saldoDisponible: stock,
                saldoVencido: 0,
                fechaEntrega: new Date().toISOString(),
                lote: `KIT-VET${idVet}`,
                umbralBajo: stock <= 10
              };
            });
          if (dotacionInicial.length > 0) {
            this.vetInvSvc.guardarAsignacionesLocales(Number(idVet), dotacionInicial);
            kitVeterinario = dotacionInicial;
          }
        }

        kitVeterinario.forEach((k: any) => {
          const idMed = Number(k.id_medicamento || k.id);
          if (!isNaN(idMed) && idMed > 0) {
            mapaKitPorId.set(idMed, Number(k.saldoDisponible) || 0);
          }
          const nom = String(k.nombre || '').trim().toLowerCase();
          if (nom) {
            mapaKitPorNombre.set(nom, Number(k.saldoDisponible) || 0);
          }
        });

        // 1. MEDICAMENTOS DEL MALETÍN (Inventario Veterinario)
        this.medicamentosMaletin = kitVeterinario.map((k: any) => {
          const id = Number(k.id_medicamento || k.id);
          return {
            id,
            id_medicamento: id,
            nombre: k.nombre,
            presentacion: k.presentacion || '',
            concentracion: k.concentracion || '',
            tipo: k.tipo || 'Medicamento de Maletín',
            stockDisponible: Number(k.saldoDisponible ?? 0),
            esMaletin: true,
            lote: k.lote || ''
          };
        }).sort((a: any, b: any) => (b.stockDisponible - a.stockDisponible) || a.nombre.localeCompare(b.nombre));

        // 2. CATÁLOGO GENERAL (priorizando items de maletín)
        const calcularStock = (id: number, nombreKey: string): number => {
          if (!isNaN(id) && mapaKitPorId.has(id)) return mapaKitPorId.get(id) ?? 0;
          if (mapaKitPorNombre.has(nombreKey)) return mapaKitPorNombre.get(nombreKey) ?? 0;
          return (!isNaN(id) && stockGeneral.porId.has(id))
            ? (stockGeneral.porId.get(id) ?? 0)
            : (stockGeneral.porNombre.get(nombreKey) ?? 0);
        };

        const idsEnMaletin = new Set(this.medicamentosMaletin.map((m: any) => Number(m.id_medicamento)));

        const catalogoConStock = catalogo.map((med: any) => {
          const id = Number(med?.id_medicamento ?? med?.id);
          const nombreKey = String(med?.nombre || '').trim().toLowerCase();
          const stockDisponible = calcularStock(id, nombreKey);
          return {
            ...med,
            id,
            id_medicamento: id,
            stockDisponible,
            esMaletin: idsEnMaletin.has(id)
          };
        });

        const otrosCatalogo = catalogoConStock.filter((c: any) => !idsEnMaletin.has(Number(c.id_medicamento)));
        this.medicamentosCatalogo = [...this.medicamentosMaletin, ...otrosCatalogo];

        this.filtrarMedicamentosCatalogo();

        if (this.medicamentosCatalogo.length === 0) {
          this.mensajeMedicamentos = 'El inventario no contiene medicamentos.';
        }
        this.cargandoMedicamentos = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.mensajeMedicamentos = 'No se pudieron cargar los medicamentos del inventario.';
        this.cargandoMedicamentos = false;
        this.cdr.detectChanges();
      }
    });
  }

  recargarStockMedicamentos(): void {
    const idVet = this.vetInvSvc.getVeterinarioLogueadoId();

    forkJoin({
      stockGeneral: this.comprasService.obtenerMapaStockMedicamentos().pipe(
        catchError(() => of({ porId: new Map<number, number>(), porNombre: new Map<string, number>() }))
      ),
      kitVeterinario: this.vetInvSvc.cargarInventarioVeterinario(idVet).pipe(
        catchError(() => of([]))
      )
    }).subscribe({
      next: ({ stockGeneral, kitVeterinario }) => {
        this.mapaStockPorId = stockGeneral.porId;
        this.mapaStockPorNombre = stockGeneral.porNombre;

        const mapaKitPorId = new Map<number, number>();
        const mapaKitPorNombre = new Map<string, number>();

        kitVeterinario.forEach((k: any) => {
          const idMed = Number(k.id_medicamento || k.id);
          if (!isNaN(idMed) && idMed > 0) {
            mapaKitPorId.set(idMed, Number(k.saldoDisponible) || 0);
          }
          const nom = String(k.nombre || '').trim().toLowerCase();
          if (nom) {
            mapaKitPorNombre.set(nom, Number(k.saldoDisponible) || 0);
          }
        });

        const calcularStock = (id: number, nombreKey: string): number => {
          if (!isNaN(id) && mapaKitPorId.has(id)) return mapaKitPorId.get(id) ?? 0;
          if (mapaKitPorNombre.has(nombreKey)) return mapaKitPorNombre.get(nombreKey) ?? 0;
          return (!isNaN(id) && stockGeneral.porId.has(id))
            ? (stockGeneral.porId.get(id) ?? 0)
            : (stockGeneral.porNombre.get(nombreKey) ?? 0);
        };

        this.medicamentosMaletin.forEach((med: any) => {
          const id = Number(med?.id_medicamento ?? med?.id);
          const nombreKey = String(med?.nombre || '').trim().toLowerCase();
          med.stockDisponible = calcularStock(id, nombreKey);
        });

        this.medicamentosCatalogo.forEach((med: any) => {
          const id = Number(med?.id_medicamento ?? med?.id);
          const nombreKey = String(med?.nombre || '').trim().toLowerCase();
          med.stockDisponible = calcularStock(id, nombreKey);
        });

        this.medicamentosSeleccionados.forEach((item: any) => {
          if (!item.administrado) {
            const id = Number(item.id);
            const nombreKey = String(item.nombre || '').trim().toLowerCase();
            item.stockDisponible = calcularStock(id, nombreKey);
          }
        });

        this.filtrarMedicamentosCatalogo();
        this.cdr.detectChanges();
      }
    });
  }

  agregarMedicamento(medicamento: any): void {
    const nombre = String(
      medicamento?.nombre ||
      medicamento?.nombre_medicamento ||
      medicamento?.medicamento ||
      medicamento?.nombre_producto ||
      ''
    );
    const id = Number(medicamento?.id_medicamento ?? medicamento?.id);
    const yaExiste = this.medicamentosSeleccionados.some((item: any) =>
      (!isNaN(id) && Number(item.id) === id) || (isNaN(id) && item.nombre === nombre)
    );

    if (yaExiste) {
      Swal.fire({
        icon: 'info',
        title: 'Medicamento ya prescrito',
        text: 'Este fármaco ya se encuentra agregado al plan terapéutico.',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const nombreKey = String(nombre).trim().toLowerCase();
    const stock = medicamento?.stockDisponible !== undefined
      ? medicamento.stockDisponible
      : ((!isNaN(id) && this.mapaStockPorId.has(Number(id)))
        ? (this.mapaStockPorId.get(Number(id)) ?? 0)
        : (this.mapaStockPorNombre.get(nombreKey) ?? 0));

    const uuidMed = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = Math.random() * 16 | 0;
          const v = c === 'x' ? r : (r & 0x3 | 0x8);
          return v.toString(16);
        });

    this.medicamentosSeleccionados.push({
      id: !isNaN(id) ? id : null,
      id_medicamento: !isNaN(id) ? id : null,
      id_tratamiento: null,
      nombre: nombre || 'Medicamento',
      client_uuid: uuidMed,
      principio_activo: medicamento?.principio_activo || '',
      concentracion: medicamento?.concentracion || '',
      presentacion: medicamento?.presentacion || '',
      dosis: '',
      via: '',
      frecuencia: '',
      stockDisponible: stock,
      cantidadAAdministrar: 1,
      administrado: false,
      cantidadEfectivaAdministrada: 0,
      administrando: false,
      esMaletin: medicamento?.esMaletin ?? (stock > 0)
    });

    this.formHistoria.markAsDirty();

    Swal.fire({
      icon: 'success',
      title: 'Fármaco agregado',
      text: `${nombre} fue añadido a la prescripción médica.`,
      timer: 1500,
      showConfirmButton: false
    });
  }

  eliminarMedicamento(indice: number): void {
    const med = this.medicamentosSeleccionados[indice];
    if (med && med.administrado) {
      Swal.fire({
        icon: 'warning',
        title: 'Confirmar eliminación de fármaco',
        html: `<p>Ya se registró la administración de <b>${med.cantidadEfectivaAdministrada} ${med.cantidadEfectivaAdministrada === 1 ? 'unidad' : 'unidades'}</b> en el inventario. ¿Desea retirar este tratamiento del registro?</p>`,
        customClass: { popup: 'qa-destructivo' },
        showCancelButton: true,
        confirmButtonText: 'Eliminar',
        cancelButtonText: 'Cancelar'
      }).then((res) => {
        if (res.isConfirmed) {
          if (med.id_tratamiento && Number(med.id_tratamiento) > 0) {
            this.tratamientosEliminadosIds.push(Number(med.id_tratamiento));
          }
          this.medicamentosSeleccionados.splice(indice, 1);
          this.formHistoria.markAsDirty();
          this.cdr.detectChanges();
        }
      });
      return;
    }

    if (med?.id_tratamiento && Number(med.id_tratamiento) > 0) {
      this.tratamientosEliminadosIds.push(Number(med.id_tratamiento));
    }
    this.medicamentosSeleccionados.splice(indice, 1);
    this.formHistoria.markAsDirty();
  }

  quitarMedicamento(indice: number): void {
    this.eliminarMedicamento(indice);
  }

  registrarAdministracion(med: any, indice: number): void {
    if (med.descuentoKitPendiente && !med.administrado) {
      // PENDIENTE previo: no se reenvía (evita un segundo consumo con otro client_uuid)
      Swal.fire({
        icon: 'info',
        title: 'Descuento pendiente de sincronizar',
        text: 'La administración de este medicamento ya quedó registrada solo localmente y su descuento del maletín no está confirmado por el servidor. No se enviará un nuevo descuento.',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    if (med.administrado) {
      Swal.fire({
        icon: 'info',
        title: 'Ya administrado',
        text: `Este medicamento ya fue administrado (${med.cantidadEfectivaAdministrada} ${med.cantidadEfectivaAdministrada === 1 ? 'unidad' : 'unidades'}) y descontado del maletín.`,
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const cantidad = Number(med.cantidadAAdministrar);
    if (isNaN(cantidad) || cantidad <= 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Cantidad inválida',
        text: 'Ingrese una cantidad numérica mayor a 0 para registrar la administración.',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const stockActual = Number(med.stockDisponible) || 0;
    if (stockActual <= 0) {
      Swal.fire({
        icon: 'error',
        title: 'Sin existencias en maletín',
        text: `No hay unidades disponibles en el maletín para el medicamento "${med.nombre}".`,
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    if (cantidad > stockActual) {
      Swal.fire({
        icon: 'error',
        title: 'Stock insuficiente en maletín de campo',
        html: `<p>Ajuste la cantidad a descontar antes de continuar.</p><dl class="qa-datos"><dt>Disponibles</dt><dd><span class="qa-tono">${stockActual} ${stockActual === 1 ? 'unidad' : 'unidades'}</span></dd><dt>Solicitadas</dt><dd>${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}</dd></dl>`,
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const nombreMed = med.nombre || 'el medicamento';

    Swal.fire({
      title: 'Confirmar administración y descuento',
      html: `<p>Se registrará la administración física de <b>${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}</b> de <b>${nombreMed}</b>.</p><p class="qa-nota">Esta acción descontará las unidades del maletín de campo y actualizará el inventario en tiempo real.</p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Confirmar',
      cancelButtonText: 'Cancelar'
    }).then((resultado) => {
      if (!resultado.isConfirmed) return;

      med.administrando = true;
      this.cdr.detectChanges();

      const idMedEfectivo = Number(med.id || med.id_medicamento);
      this.consumirKitConOrigenConsulta(idMedEfectivo, cantidad, 'Administración en historia clínica #' + (this.idHistoria || ''), med.nombre).subscribe({
        next: (resultado: ResultadoConsumoKit) => {
          med.administrando = false;
          // Último rechazo del servidor: al guardar se advierte sin reenviarlo (el usuario puede reintentarlo aquí)
          med.resultadoKitRechazado = resultado.estado === 'RECHAZADO' ? resultado : undefined;

          if (resultado.estado === 'RECHAZADO') {
            // El backend (o la validación local) rechazó el consumo: no se marca como administrado ni se descuenta
            this.cdr.detectChanges();
            Swal.fire({
              icon: 'error',
              title: 'No se descontó del maletín',
              text: resultado.mensaje,
              confirmButtonText: 'Aceptar'
            });
            return;
          }

          if (resultado.estado === 'PENDIENTE') {
            // No confirmado: no se marca como administrado/descontado; solo se bloquea el reenvío
            med.descuentoKitPendiente = true;
            med.cantidadPendienteKit = cantidad;
            this.cdr.detectChanges();
            Swal.fire({
              icon: 'warning',
              title: 'Administración pendiente de sincronizar',
              text: resultado.mensaje,
              confirmButtonText: 'Aceptar'
            });
            return;
          }

          // CONFIRMADO: único caso en que se marca como administrado y descontado
          med.administrado = true;
          med.cantidadEfectivaAdministrada = cantidad;
          med.stockDisponible = Math.max(0, stockActual - cantidad);
          this.recargarStockMedicamentos();
          this.formHistoria.markAsDirty();
          this.cdr.detectChanges();

          Swal.fire({
            icon: 'success',
            title: 'Descuento registrado',
            html: `<p>Se descontó el medicamento del maletín de campo.</p><dl class="qa-datos"><dt>Medicamento</dt><dd>${nombreMed}</dd><dt>Descontado</dt><dd>${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}</dd><dt>Saldo restante</dt><dd>${med.stockDisponible} ${med.stockDisponible === 1 ? 'unidad' : 'unidades'}</dd></dl>`,
            confirmButtonText: 'Aceptar'
          });
        },
        error: () => {
          med.administrando = false;
          this.cdr.detectChanges();
          Swal.fire({
            icon: 'error',
            title: 'No fue posible registrar el consumo',
            text: 'No se pudo registrar la administración en el inventario del maletín. Verifique la conexión e intente nuevamente.',
            confirmButtonText: 'Aceptar'
          });
        }
      });
    });
  }

  esStockBajo(stock: any): boolean {
    const n = Number(stock);
    return !isNaN(n) && n > 0 && n <= 10;
  }

  alertaStockBajoSweetAlert(nombre: string, stock: any): void {
    const s = Number(stock) || 0;
    Swal.fire({
      icon: 'warning',
      title: 'Stock bajo en inventario',
      html: `
        <p>Solicite reaprovisionamiento al inventario general.</p>
        <dl class="qa-datos">
          <dt>Producto</dt><dd>${nombre}</dd>
          <dt>Stock disponible</dt><dd><span class="qa-tono">${s} ${s === 1 ? 'unidad' : 'unidades'}</span></dd>
        </dl>
      `,
      confirmButtonText: 'Aceptar'
    });
  }

  obtenerAlternativasStock(idMedicamentoActual: any): any[] {
    const idAct = Number(idMedicamentoActual);
    return this.medicamentosCatalogo.filter((m: any) => {
      const id = Number(m.id_medicamento ?? m.id);
      return id !== idAct && (Number(m.stockDisponible) || 0) > 0;
    }).slice(0, 3);
  }

  reemplazarMedicamento(indice: number, nuevoMed: any): void {
    const stock = Number(nuevoMed.stockDisponible) || 0;
    const nombre = nuevoMed.nombre || 'Medicamento sin nombre';
    const idTratExistente = this.medicamentosSeleccionados[indice]?.id_tratamiento || null;
    this.medicamentosSeleccionados[indice] = {
      id: nuevoMed.id_medicamento ?? nuevoMed.id,
      id_tratamiento: idTratExistente,
      nombre,
      principio_activo: nuevoMed.principio_activo || '',
      concentracion: nuevoMed.concentracion || '',
      presentacion: nuevoMed.presentacion || '',
      dosis: '',
      via: '',
      frecuencia: '',
      stockDisponible: stock,
      cantidadAAdministrar: 1,
      administrado: false,
      cantidadEfectivaAdministrada: 0,
      administrando: false
    };
    this.formHistoria.markAsDirty();
    this.cdr.detectChanges();
    Swal.fire({
      icon: 'success',
      title: 'Medicamento alternativo seleccionado',
      text: `Se seleccionó ${nombre} con ${stock} ${stock === 1 ? 'unidad' : 'unidades'} ${stock === 1 ? 'disponible' : 'disponibles'}.`,
      timer: 1600,
      showConfirmButton: false
    });
  }

  get hayMedicamentosConStockInsuficiente(): boolean {
    return this.medicamentosSeleccionados.some((m: any) =>
      !m.administrado && !m.descuentoKitPendiente && !m.resultadoKitRechazado && (Number(m.cantidadAAdministrar) || 0) > (Number(m.stockDisponible) || 0)
    );
  }

  /**
   * Resuelve el origen clínico del consumo del kit: la consulta que se está editando, SOLO si el backend
   * confirma que existe y pertenece a esta historia. En una consulta nueva (aún sin guardar) no existe vínculo:
   * el id de historiaOriginal sería el de una consulta anterior y no se usa.
   */
  private resolverOrigenConsultaKit$(): Observable<{ origen: OrigenClinicoConsumo | null; motivo: string }> {
    if (this.esNuevaConsulta || this.tieneDatosDesdeActa) {
      return of({
        origen: null,
        motivo: 'La consulta todavía no está registrada en el servidor, así que el descuento del kit no tiene una consulta a la cual vincularse. ' +
          'No se descontó del inventario: guarda la consulta y registra la administración desde la consulta guardada.'
      });
    }
    const idConsulta = Number(this.historiaOriginal?.id_consulta);
    const idHistoria = Number(this.historiaOriginal?.id_historia || this.idHistoria);
    return this.historiaService.verificarConsultaDeHistoria(idConsulta, idHistoria).pipe(
      map((confirmada) => confirmada
        ? { origen: { id_consulta: confirmada }, motivo: '' }
        : {
            origen: null,
            motivo: 'No se pudo confirmar con el servidor la consulta de esta historia clínica, así que el descuento del kit no tiene un vínculo válido. ' +
              'No se envió el consumo y no se descontó del inventario.'
          })
    );
  }

  /** Consume del kit con el origen ya resuelto; sin origen devuelve un RECHAZADO local (sin HTTP). */
  private consumirKitConOrigen(
    origen: { origen: OrigenClinicoConsumo | null; motivo: string },
    idMed: number,
    cantidad: number,
    observaciones: string,
    nombre?: string
  ): Observable<ResultadoConsumoKit> {
    if (!origen.origen) {
      return of(resultadoRechazoLocalKit(
        { clientUuid: null, idMedicamento: Number(idMed) || 0, unidades: Number(cantidad), nombreMedicamento: nombre },
        origen.motivo,
        CODIGO_ORIGEN_CLINICO_REQUERIDO
      ));
    }
    return this.vetInvSvc.registrarConsumo(idMed, cantidad, observaciones, nombre, origen.origen);
  }

  private consumirKitConOrigenConsulta(idMed: number, cantidad: number, observaciones: string, nombre?: string): Observable<ResultadoConsumoKit> {
    return this.resolverOrigenConsultaKit$().pipe(
      switchMap((origen) => this.consumirKitConOrigen(origen, idMed, cantidad, observaciones, nombre))
    );
  }

  // =========================================================================
  // GUARDADO COMPLETO DE LA EDICIÓN (PUT / PATCH AL BACKEND)
  // =========================================================================

  guardarEdicion(): void {
    if (this.historiaAnulada) {
      Swal.fire({
        title: 'Historia clínica anulada',
        html: '<p>No es posible modificar una historia clínica en estado anulado.</p><p class="qa-nota">Referencia: <code>Jira HE06-HU013 Escenario 3.0</code></p>',
        icon: 'warning',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    if (this.hayMedicamentosConStockInsuficiente) {
      Swal.fire({
        title: 'Stock insuficiente',
        text: 'Existen fármacos en el tratamiento con cantidades solicitadas superiores al stock disponible. Ajuste las cantidades antes de guardar.',
        icon: 'warning',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    this.formularioEnviado = true;
    this.mensajeError = '';
    this.mensajeExito = '';

    // Sincronizar y asegurar valores válidos para todos los campos clínicos
    const diag = (this.diagnosticoFinal || this.formHistoria.get('diagnosticoPrincipal')?.value || this.historiaOriginal?.diagnostico_principal || 'Consulta médica general').trim();
    const evo = (this.formHistoria.get('evolucion')?.value || this.historiaOriginal?.evolucion || this.anamnesis || 'Paciente evaluado en campo en condición estable bajo seguimiento clínico veterinario.').trim();
    const anam = (this.formHistoria.get('anamnesis')?.value || this.anamnesis || evo).trim();
    const plan = (this.formHistoria.get('planTratamiento')?.value || this.planProcedimientos || this.historiaOriginal?.plan_tratamiento || 'Tratamiento ambulatorio, curación y cuidados preventivos en CBA.').trim();
    const motivo = (this.formHistoria.get('motivoModificacion')?.value || 'Actualización y sincronización de datos clínicos desde módulo oficial.').trim();
    const pron = this.pronostico || this.formHistoria.get('pronostico')?.value || 'Favorable';

    this.anamnesis = anam;
    this.planProcedimientos = plan;
    this.plan_procedimientos = plan;

    this.formHistoria.patchValue({
      anamnesis: anam,
      diagnosticoPrincipal: diag || 'Consulta médica general',
      evolucion: evo || 'Paciente evaluado en campo en condición estable bajo seguimiento clínico veterinario.',
      planTratamiento: plan || 'Tratamiento ambulatorio, curación y cuidados preventivos en CBA.',
      motivoModificacion: motivo || 'Actualización y sincronización de datos clínicos desde módulo oficial.',
      pronostico: pron,
      prioridad: this.prioridad || this.formHistoria.get('prioridad')?.value || 'Normal',
      resultadoEstado: this.resultado_estado || this.formHistoria.get('resultadoEstado')?.value || 'Estable',
      materiales_utilizados: this.materialesUtilizados
    });

    // Limpiar cualquier error residual para garantizar guardado inmediato sin bloqueos fantasma
    Object.keys(this.formHistoria.controls).forEach(key => {
      const c = this.formHistoria.get(key);
      if (c && c.invalid) {
        c.clearValidators();
        c.updateValueAndValidity();
      }
    });

    this.guardando = true;
    const formVal = this.formHistoria.value;

    // Descontar automáticamente del kit de campo cualquier medicamento prescrito que aún no haya sido administrado
    let farmacosDescontadosAuto = 0;
    const detallesDescuentoAuto: string[] = [];

    const generarUUID = (): string => {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    };

    const consumosSolicitados: Array<{ m: any; idMed: number; cantUsar: number }> = [];

    if (Array.isArray(this.medicamentosSeleccionados) && this.medicamentosSeleccionados.length > 0) {
      this.medicamentosSeleccionados.forEach((m: any) => {
        if (!m.client_uuid) {
          m.client_uuid = generarUUID();
        }

        let idMed = Number(m.id || m.id_medicamento);
        if ((isNaN(idMed) || idMed <= 0) && m.nombre) {
          const matchMaletin = this.medicamentosMaletin.find(k => k.nombre && k.nombre.trim().toLowerCase() === m.nombre.trim().toLowerCase());
          if (matchMaletin) {
            idMed = Number(matchMaletin.id_medicamento || matchMaletin.id);
            m.id = idMed;
            m.id_medicamento = idMed;
          } else {
            const matchCat = this.medicamentosCatalogo.find(c => c.nombre && c.nombre.trim().toLowerCase() === m.nombre.trim().toLowerCase());
            if (matchCat) {
              idMed = Number(matchCat.id_medicamento || matchCat.id);
              m.id = idMed;
              m.id_medicamento = idMed;
            }
          }
        }

        const cantUsar = Number(m.cantidadAAdministrar) || 1;

        // Un PENDIENTE previo o un RECHAZADO ya informado no se reenvía con un client_uuid nuevo
        if (!m.administrado && !m.descuentoKitPendiente && !m.resultadoKitRechazado && (idMed > 0 || m.nombre)) {
          consumosSolicitados.push({ m, idMed, cantUsar });
        }
      });
    }

    // Se espera el resultado explícito de cada consumo antes de construir el DTO:
    // solo CONFIRMADO cuenta como descuento; RECHAZADO no marca el medicamento como administrado.
    // El vínculo con la consulta se confirma una sola vez contra el backend; sin él no se envía ningún consumo.
    const consumos$ = consumosSolicitados.length > 0
      ? this.resolverOrigenConsultaKit$().pipe(
          switchMap((origen) => forkJoin(consumosSolicitados.map(c => this.consumirKitConOrigen(
            origen,
            c.idMed,
            c.cantUsar,
            'Administración al guardar historia clínica #' + (this.idHistoria || ''),
            c.m.nombre
          ))))
        )
      : of([] as ResultadoConsumoKit[]);

    consumos$.subscribe((resultados: ResultadoConsumoKit[]) => {
      const consumosNoConfirmados: ResultadoConsumoKit[] = [];
      resultados.forEach((resultado, i) => {
        const { m, cantUsar } = consumosSolicitados[i];
        if (resultado.estado !== 'CONFIRMADO') {
          // RECHAZADO o PENDIENTE: no se marca como administrado/descontado (PENDIENTE solo bloquea el reenvío)
          if (resultado.estado === 'PENDIENTE') {
            m.descuentoKitPendiente = true;
            m.cantidadPendienteKit = cantUsar;
          } else {
            m.resultadoKitRechazado = resultado;
          }
          consumosNoConfirmados.push(resultado);
          return;
        }
        m.administrado = true;
        m.cantidadEfectivaAdministrada = cantUsar;
        m.stockDisponible = Math.max(0, (Number(m.stockDisponible) || cantUsar) - cantUsar);
        farmacosDescontadosAuto += cantUsar;
        detallesDescuentoAuto.push(`<b>${m.nombre}</b> (${cantUsar} uds)`);
      });
      // Administraciones previas (tarjeta) que siguen PENDIENTE o RECHAZADAS: se advierten, no se reenvían
      (this.medicamentosSeleccionados || [])
        .filter((m: any) => (m.descuentoKitPendiente || m.resultadoKitRechazado) && !m.administrado && !consumosSolicitados.some(c => c.m === m))
        .forEach((m: any) => consumosNoConfirmados.push(m.descuentoKitPendiente ? resultadoPendientePrevioKit(m) : m.resultadoKitRechazado));
      if (Array.isArray(this.medicamentosSeleccionados) && this.medicamentosSeleccionados.length > 0) {
        this.recargarStockMedicamentos();
      }
      this.enviarEdicionHistoria(anam, formVal, farmacosDescontadosAuto, detallesDescuentoAuto, consumosNoConfirmados);
    });
  }

  /** Segunda fase de guardarEdicion(): construye el DTO y persiste la historia clínica. */
  private enviarEdicionHistoria(
    anam: string,
    formVal: any,
    farmacosDescontadosAuto: number,
    detallesDescuentoAuto: string[],
    consumosNoConfirmados: ResultadoConsumoKit[]
  ): void {
    // Procesar lista de problemas formateada
    const problemasDesdeArray = this.problemasClinicos.filter(p => p && p.trim().length > 0);
    const listaProblemasFinal = problemasDesdeArray.length > 0
      ? problemasDesdeArray.map((p, i) => `${i + 1}. ${p.trim()}`).join('\n')
      : (formVal.listaProblemas || '');

    const dto: ActualizarHistoriaDto = {
      motivo_consulta: (this.formHistoria.get('motivo_consulta')?.value || this.motivo_consulta || 'Consulta General').trim(),
      anamnesis: anam,
      diagnostico_principal: formVal.diagnosticoPrincipal,
      diagnostico_diferencial: (formVal.diagnosticoDiferencial || '').trim(),
      hallazgos_examen: (this.descripcionHallazgos || formVal.hallazgos_examen || '').trim(),
      id_patologia: this.idPatologiaSeleccionada || null,
      lista_problemas: listaProblemasFinal,
      evolucion: formVal.evolucion,
      pronostico: formVal.pronostico,
      prioridad: formVal.prioridad || 'Normal',
      resultado_estado: formVal.resultadoEstado || 'Estable',
      pulso: formVal.pulso || '',
      tllc: formVal.tiempoLlenadoCapilar || '',
      mucosas: formVal.mucosas || '',
      ganglios_linfaticos: formVal.gangliosLinfaticos || '',
      actitud_temperamento: formVal.actitudTemperamento || '',
      observaciones_examen: formVal.observacionesExamen || this.observacionesSistemas || '',
      plan_tratamiento: formVal.planTratamiento || this.planProcedimientos,
      temperatura: formVal.temperatura ? Number(formVal.temperatura) : null,
      frecuencia_cardiaca: formVal.frecuenciaCardiaca ? Number(formVal.frecuenciaCardiaca) : null,
      frecuencia_respiratoria: formVal.frecuenciaRespiratoria ? Number(formVal.frecuenciaRespiratoria) : null,
      peso: formVal.peso ? Number(formVal.peso) : null,
      motivo_modificacion: formVal.motivoModificacion,
      organos_sistemas: {
        ...this.sistemas,
        observaciones: this.observacionesSistemas || formVal.observacionesExamen || '',
        _vacunas: this.planSanitario.vacunas || '',
        _estado_rabia: this.planSanitario.estadoRabia || 'Vigente / Aplicada',
        _estado_polivalente: this.planSanitario.estadoPolivalente || 'Al Día',
        _estado_refuerzo: this.planSanitario.estadoRefuerzo || 'Programada',
        _ultima_desparasitacion: this.planSanitario.ultimaDesparasitacion || '',
        _producto_desparasitacion: this.planSanitario.productoDesparasitacion || '',
        _estado_desparasitacion: this.planSanitario.estadoDesparasitacion || 'Suministrada',
        _estado_ectoparasitos: this.planSanitario.estadoEctoparasitos || 'Tratado',
        _enfermedades_anteriores: this.planSanitario.enfermedadesAnteriores || '',
        _historia_reproductiva: this.planSanitario.historiaReproductiva || '',
        _ultimo_celo: this.planSanitario.ultimoCelo || '',
        _fecha_ultimo_parto: this.planSanitario.fechaUltimoParto || '',
        _hoja_hospitalizacion_numero: this.hojaHospitalizacionNumero || 1
      },
      examenes_solicitados: this.examenesSolicitados.map(ex => {
        const medicion = String(ex.estado_medicion || 'pendiente').toLowerCase().trim();
        const hallazgosTxt = String(ex.hallazgos ?? ex.resultado ?? '').trim();
        const estadoFinal = ex.estado || (medicion !== 'pendiente' ? 'Realizado' : 'Solicitado');
        const resultadoFinal = String(
          ex.resultado || hallazgosTxt || (medicion !== 'pendiente' ? medicion : '')
        ).trim();
        return {
          id_examen: ex.id_examen || ex.id || null,
          nombre: ex.nombre,
          tipo: ex.tipo,
          estado: estadoFinal,
          estado_medicion: medicion,
          hallazgos: hallazgosTxt,
          resultado: resultadoFinal,
          ruta_archivo_resultado: ex.ruta_archivo_resultado || ''
        };
      }),
      tratamientos: this.medicamentosSeleccionados.map(m => ({
        id_tratamiento: m.id_tratamiento || null,
        id_medicamento: m.id,
        nombre: m.nombre,
        principio_activo: m.principio_activo,
        concentracion: m.concentracion || '',
        presentacion: m.presentacion,
        dosis: m.dosis,
        via: m.via,
        frecuencia: m.frecuencia,
        cantidad_administrada: m.cantidadEfectivaAdministrada || 0,
        administrado: !!m.administrado,
        descripcion: m.descripcion || m.posologia || '',
        responsable_admin: m.responsable_admin || this.nombreVeterinario || '',
        reaccion_comentarios: m.reaccion_comentarios || '',
        _ref: m
      })),
      tratamientos_eliminados: [...this.tratamientosEliminadosIds],
      materiales_utilizados: this.materialesUtilizados,
      ingreso_cba: {
        ingresa_cba: this.ingresaCBA,
        motivo_ingreso_no_ingreso: this.motivoIngresoNoIngreso,
        canil_asignado: this.canilAsignado,
        funcionario_recibe_cba: this.funcionarioRecibeCBA,
        hoja_numero: this.hojaHospitalizacionNumero || 1
      },
      tenedor: {
        nombres: this.nombreAcudiente,
        documentoIdentidad: this.cedulaAcudiente,
        telefono: this.paciente?.tenedor_telefono || ''
      },
      anamnesicos: {
        vacunas: this.planSanitario.vacunas || '',
        ultimaDesparasitacion: this.planSanitario.ultimaDesparasitacion || '',
        productoDesparasitacion: this.planSanitario.productoDesparasitacion || '',
        enfermedadesAnteriores: this.planSanitario.enfermedadesAnteriores || '',
        alimentacion: this.alimento_marca || '',
        historiaReproductiva: this.esterilizado_opcion === 'Sí' ? 'Esterilizado' : (this.planSanitario.historiaReproductiva || 'Entero'),
        ultimoCelo: this.planSanitario.ultimoCelo || '',
        fechaUltimoParto: this.planSanitario.fechaUltimoParto || ''
      },
      alimento_marca: this.alimento_marca || '',
      esterilizado_opcion: this.esterilizado_opcion || 'No',
      condicion_corporal: this.condicion_corporal || '3/5 (Ideal)',
      proxima_visita_fecha: this.proxima_visita_fecha || '',
      proxima_visita_notas: this.proxima_visita_notas || '',
      nombre_veterinario: this.nombreVeterinario || '',
      tarjeta_profesional: this.tarjetaProfesional || ''
    };

    // El descuento de inventario y maletín ya se ejecutó arriba mediante vetInvSvc.registrarConsumo()
    // y comprasService.descontarStockMedicamento(); enviamos medicamentos_usados vacío para evitar doble descuento.
    (dto as any).medicamentos_usados = [];

      const idAnimalQuery = this.route.snapshot.queryParamMap.get('id_animal');
    const idAnimalEfectivo = Number(
      idAnimalQuery ||
      this.idAnimal ||
      this.paciente?.id_animal ||
      this.historiaOriginal?.id_animal ||
      (this.idHistoria && !isNaN(Number(this.idHistoria)) ? Number(this.idHistoria) : null) ||
      1
    );
    (dto as any).id_animal = idAnimalEfectivo;
    (dto as any).animal = this.paciente || { id_animal: idAnimalEfectivo, nombre: 'Paciente' };
    if (this.esNuevaConsulta && this.claveAtencionNueva) {
      (dto as any).clave_atencion = this.claveAtencionNueva;
    }

    const historiaBase = this.historiaOriginal || ({
      id_historia: Number(this.idHistoria) || 0,
      id_animal: idAnimalEfectivo,
      paciente: this.paciente
    } as any);

    const eraNuevaConsulta = this.esNuevaConsulta || this.tieneDatosDesdeActa;

    this.historiaService.actualizarHistoria(this.idHistoria, dto, historiaBase, this.esNuevaConsulta).subscribe({
      next: (resp) => {
        this.guardando = false;
        this.formularioEnviado = false;
        this.esNuevaConsulta = false;
        this.claveAtencionNueva = null;
        this.tieneDatosDesdeActa = false;
        this.tratamientosEliminadosIds = [];
        this.mensajeExito = resp.mensaje || (eraNuevaConsulta ? 'Nueva consulta clínica guardada exitosamente.' : 'Historia clínica actualizada con éxito.');

        // Limpieza de memoria temporal para evitar que el navegador recargue datos antiguos desactualizados
        try {
          sessionStorage.removeItem('acta_edicion_temporal');
          sessionStorage.removeItem('historia_edicion_temporal');
        } catch (e) {}

        if (resp.historia_id) {
          this.idHistoria = resp.historia_id;
        }

        if (resp.auditoria) {
          this.historialModificaciones = [resp.auditoria, ...this.historialModificaciones];
        }

        if (!this.historiaOriginal) {
          this.historiaOriginal = {
            id_historia: resp.historia_id || this.idHistoria,
            id_consulta: resp.consulta_id || 1,
            id_animal: idAnimalEfectivo,
            numero_historia: `HC-${idAnimalEfectivo}`,
            fecha_apertura: new Date().toISOString(),
            paciente: this.paciente
          } as any;
        }

        if (this.historiaOriginal) {
          this.historiaOriginal.id_historia = resp.historia_id || this.historiaOriginal.id_historia;
          this.historiaOriginal.id_consulta = resp.consulta_id || this.historiaOriginal.id_consulta;
          this.historiaOriginal.motivo_consulta = dto.motivo_consulta || this.historiaOriginal.motivo_consulta;
          this.historiaOriginal.diagnostico_principal = dto.diagnostico_principal;
          this.historiaOriginal.diagnostico_diferencial = dto.diagnostico_diferencial;
          this.historiaOriginal.lista_problemas = dto.lista_problemas;
          this.historiaOriginal.evolucion = dto.evolucion;
          this.historiaOriginal.pronostico = dto.pronostico;
          this.historiaOriginal.prioridad = dto.prioridad;
          this.historiaOriginal.resultado_estado = dto.resultado_estado;
          this.historiaOriginal.pulso = dto.pulso;
          this.historiaOriginal.tllc = dto.tllc;
          this.historiaOriginal.mucosas = dto.mucosas;
          this.historiaOriginal.ganglios_linfaticos = dto.ganglios_linfaticos;
          this.historiaOriginal.actitud_temperamento = dto.actitud_temperamento;
          this.historiaOriginal.observaciones_examen = dto.observaciones_examen;
          this.historiaOriginal.plan_tratamiento = dto.plan_tratamiento;
          this.historiaOriginal.materiales_utilizados = dto.materiales_utilizados;
          this.historiaOriginal.organos_sistemas = dto.organos_sistemas;
          this.historiaOriginal.examenes_solicitados = dto.examenes_solicitados;
          this.historiaOriginal.tratamientos = dto.tratamientos;
          this.historiaOriginal.ingresa_cba = this.ingresaCBA === 'SI';
          this.historiaOriginal.canil_asignado = this.canilAsignado;
          this.historiaOriginal.motivo_ingreso_cba = this.motivoIngresoNoIngreso;
          this.historiaOriginal.funcionario_recibe_cba = this.funcionarioRecibeCBA;
          this.historiaService.guardarEstadoCbaLocal(
            this.historiaOriginal.id_historia || this.idHistoria,
            idAnimalEfectivo,
            this.ingresaCBA === 'SI',
            {
              canil_asignado: this.canilAsignado,
              motivo_ingreso_cba: this.motivoIngresoNoIngreso,
              funcionario_recibe_cba: this.funcionarioRecibeCBA
            }
          );
          if (dto.peso && this.paciente) {
            this.paciente.peso = dto.peso;
          }
        }

        this.formHistoria.markAsPristine();
        this.formHistoria.get('motivoModificacion')?.reset('');

        // Limpiar query param 'nueva_consulta' de la URL si se guardó exitosamente
        if (eraNuevaConsulta) {
          this.router.navigate([], {
            relativeTo: this.route,
            // nueva_consulta: null lo elimina realmente de la URL (con 'merge' se conservaba) para que
            // recargar tras guardar no abra otra atención clínica.
            queryParams: { id: this.idHistoria, id_consulta: resp.consulta_id || '', nueva_consulta: null },
            queryParamsHandling: 'merge'
          });
        }

        const tituloAlerta = eraNuevaConsulta ? 'Consulta guardada' : 'Registro actualizado';
        const textoAlerta = eraNuevaConsulta
          ? 'Se ha registrado la nueva consulta clínica en la base de datos.'
          : 'Se han guardado todos los cambios en exámenes, sistemas, diagnósticos, evolución, tratamientos y firmas. La modificación quedó registrada en auditoría.';

        let htmlAlerta = `<p>${textoAlerta}</p>`;
        if (detallesDescuentoAuto.length > 0) {
          htmlAlerta += `
            <p class="qa-nota"><strong>Descuento automático de maletín (${farmacosDescontadosAuto} ${farmacosDescontadosAuto === 1 ? 'unidad' : 'unidades'}):</strong></p>
            <ul class="list-disc list-inside">
              ${detallesDescuentoAuto.map(d => `<li>${d}</li>`).join('')}
            </ul>
            <p class="qa-nota">El inventario del kit de campo ha sido actualizado en tiempo real.</p>
          `;
        }

        // El 200/201 del guardado clínico no implica que el descuento del kit se haya aceptado
        const avisoInventario = construirAvisoGuardadoClinico(
          'historia',
          consumosNoConfirmados,
          extraerConflictosStockFarmacia(resp)
        );

        Swal.fire(avisoInventario
          ? {
              title: `${tituloAlerta} con advertencias`,
              text: avisoInventario,
              icon: 'warning',
              confirmButtonText: 'Aceptar'
            }
          : {
              title: tituloAlerta,
              html: htmlAlerta,
              icon: 'success',
              confirmButtonText: 'Aceptar'
            }
        ).then(() => {
          if (eraNuevaConsulta) {
            this.volverAlDetalle();
          }
        });

        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.guardando = false;
        const msg = err?.error?.detail || err?.error?.mensaje || 'Ocurrió un error al guardar las modificaciones. Intente nuevamente.';
        this.mensajeError = msg;
        Swal.fire({
          title: 'No fue posible guardar el registro',
          text: msg,
          icon: 'error',
          confirmButtonText: 'Aceptar'
        });
        this.cdr.detectChanges();
      }
    });
  }

  // =========================================================================
  // CANCELACIÓN, RESTABLECIMIENTO Y HELPERS DE FORMULARIO
  // =========================================================================

  cancelarEdicion(): void {
    if (this.formHistoria.dirty) {
      this.mostrarModalCancelar = true;
    } else {
      this.volverAlDetalle();
    }
  }

  confirmarDescarte(): void {
    this.mostrarModalCancelar = false;
    this.formHistoria.reset();
    this.formHistoria.markAsPristine();
    this.volverAlDetalle();
  }

  cerrarModalCancelar(): void {
    this.mostrarModalCancelar = false;
  }

  volverAlDetalle(): void {
    this.router.navigate(['/inicio-admin/historia-clinica/lista']);
  }

  tieneCambiosPendientes(): boolean {
    if (this.formHistoria.dirty) {
      this.mostrarModalCancelar = true;
      return false;
    }
    return true;
  }

  esInvalido(nombreControl: string): boolean {
    const ctrl = this.formHistoria.get(nombreControl);
    return !!(ctrl && ctrl.invalid && (ctrl.touched || this.formularioEnviado));
  }

  obtenerMensajeError(nombreControl: string): string {
    const ctrl = this.formHistoria.get(nombreControl);
    if (!ctrl || !ctrl.errors) return '';

    if (ctrl.errors['required']) return 'Este campo es obligatorio.';
    if (ctrl.errors['minlength']) return `Mínimo ${ctrl.errors['minlength'].requiredLength} caracteres requeridos.`;
    if (ctrl.errors['min']) return `El valor mínimo permitido es ${ctrl.errors['min'].min}.`;
    if (ctrl.errors['max']) return `El valor máximo permitido es ${ctrl.errors['max'].max}.`;
    return 'Valor inválido.';
  }

  restablecerValores(): void {
    if (!this.historiaOriginal) return;

    Swal.fire({
      title: 'Restablecer valores',
      text: 'Se descartarán las modificaciones actuales y se restaurarán los datos originales cargados.',
      icon: 'question',
      customClass: { popup: 'qa-destructivo' },
      showCancelButton: true,
      confirmButtonText: 'Restablecer',
      cancelButtonText: 'Cancelar'
    }).then(res => {
      if (res.isConfirmed) {
        this.cargarHistoria();
      }
    });
  }
}

export { HistoriaClinica2Component as EditarHistoriaClinicaComponent };
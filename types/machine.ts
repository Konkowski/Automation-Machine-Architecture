// ============================================================
// AMA — Core Type Definitions (ISA-88 Physical Model)
// ============================================================

// --- Enums ---
export type DataType = 'BOOL' | 'INT' | 'DINT' | 'REAL' | 'LREAL' | 'STRING' | 'TIME' | 'WORD' | 'DWORD' | 'System' | 'UINT' | 'ARRAY OF' | 'Union OF' | 'Other';
export type VariableScope = 'Input' | 'Output' | 'InOut' | 'Local';
export type AlarmLevel = 'Warning' | 'Alarm' | 'Fault' | 'Safety';
export type AlarmAction = 'Stop' | 'AutoReset' | 'EmergencyStop' | 'Log';
export type SignalType = 'DI' | 'DO' | 'AI' | 'AO' | 'Frequency';
export type DFMEAStatus = 'To Do' | 'In Progress' | 'Implemented' | 'Verified';
export type EntityLevel = 'UN' | 'EM' | 'CM' | 'FB';
// Library lifecycle (governance): Released blocks are locked from edits.
export type EntityStatus = 'Draft' | 'In Review' | 'Released' | 'Deprecated';
export type FBCategory = 'Motion' | 'Valve' | 'Sensor' | 'Communication' | 'Safety' | 'Logic' | 'HMI' | 'Other';

export type BomItemType = 'Hardware' | 'Software' | 'Network' | 'Service' | 'Security';

export interface HardwareItem {
  id: string;
  type: BomItemType;
  hardware: string; // Used for name/model/software name
  firmware: string; // Used for version
  quantity: number;
  notes: string;
  ipAddress?: string;
  macAddress?: string;
  config?: string;
  securityZone?: string; // IEC 62443 Security Zone
  vlanId?: string;       // VLAN Identification
  // — fields synced from the Architecture entity BOMs —
  internalCode?: string;   // codice interno aziendale
  supplierCode?: string;   // codice fornitore / part number
  manufacturer?: string;
  unit?: string;
  sourcePartId?: string;   // BomPart id: row is derived from Architecture
  sourceEntity?: string;   // which assembled entities require it (display)
  /** Imported from TIA Portal: the station exactly as it was (type identifiers, modules, addresses, IP). */
  tia?: any;
  /** Machine-specific changes to a row derived from the code base (customer requests). */
  overrides?: HardwareOverrides;
  /** Machine projects: the row came from the code base reference hardware… */
  fromCodebase?: boolean;
  /** …and looked like this then (hardwareKey: type, name, code, IP). */
  codebaseKey?: string;
  /** IEC 62443 capabilities of the device (SL-C). */
  sec?: DeviceSecurity;
  /** CPE 2.3 or package URL of its firmware / software: how vulnerability scanners recognise it. */
  softwareId?: string;
  /** Left out of the CRA SBOM: no firmware or software inside (motor, sensor), or not delivered (service laptop, customer network). */
  notInSbom?: boolean;
}

/** Who makes the machine (creator of the CRA SBOM). */
export interface MachineMaker { name?: string; email?: string; url?: string }

export interface HardwareOverrides {
  quantity?: number;
  hardware?: string;
  supplierCode?: string;
  internalCode?: string;
  manufacturer?: string;
}

/** A code base part the customer does not want on this machine. */
export interface RemovedPart { partId: string; label: string }

// --- BOM (per-entity parts for procurement) ---
export interface BomPart {
    id: string;
    internalCode?: string;  // codice interno aziendale
    code: string;           // codice fornitore / part number
    description: string;
    manufacturer: string;   // costruttore / fornitore
    type?: BomItemType;     // Hardware | Software | Network | Service | Security
    quantity: number;       // per ONE instance of the entity
    unit?: string;          // pz, m, kg…
    notes?: string;
    /** Ranked alternatives (first = preferred fallback) the assembler may pick instead. */
    alternatives?: BomAlternative[];
}

export interface BomAlternative {
    id: string;
    code: string;           // supplier part number
    manufacturer: string;
    description: string;
    notes?: string;         // why / when to prefer it
}

// --- Sub-types ---
export interface Variable {
  id: string;
  name: string;
  description: string;
  dataType: DataType;
  customDataType?: string;
  scope: VariableScope;
  address?: string;
}

export interface Alarm {
  id: string;
  alarmId: string;
  message: string;
  level: AlarmLevel;
  triggerVariable: string;
  action: AlarmAction;
  linkedModules: string[];
  possibleCauses?: string;
  possibleSolutions?: string;
}

export interface IOSignal {
  id: string;
  signalId: string;
  signalType: SignalType;
  address: string;
  variable: string;
  description: string;
  dataType: DataType;
  customDataType?: string;
}

export interface DFMEAEntry {
  id: string;
  failureMode: string;
  effect: string;
  cause: string;
  severity: number;
  occurrence: number;
  detection: number;
  rpn: number;
  controls: string;
  actions: string;
  status: DFMEAStatus;
  /** BomPart (component) of the same block this failure is about. */
  componentId?: string;
  /** Alarm of the same block that detects / reports this failure. */
  alarmId?: string;
}

export interface Revision {
  version: string;
  date: string;
  author: string;
  notes: string;
}

export interface ChecklistPoint {
  id: string;
  punto: string;
  quando: string;
  reparto: string;
  group: string;
}

export interface DevTimes {
  plcHours: number;
  hmiHours: number;
  commissioningHours: number;
}

/**
 * Update payload accepted by entity mutations: base fields plus the
 * level-specific assignment lists (present only on UN/EM/CM).
 */
export type EntityPatch = Partial<BlockBase> & Partial<{
  assignedFBs: string[];
  assignedEMs: string[];
  assignedCMs: string[];
  checklist: ChecklistPoint[];
  devTimes: DevTimes;
}>;

// --- Imported from TIA Portal: the original objects travel with the block ---
/** One TIA object (OB / FC / FB / DB or PLC data type) exactly as TIA exported it (SimaticML). */
export interface TiaObject {
  kind: 'block' | 'type' | 'technology';   // technology = technology object (counter, axis...)
  blockKind?: string;      // OB | FC | FB | GlobalDB | InstanceDB | ArrayDB
  name: string;
  folders: string[];       // program folder path in TIA
  system?: boolean;        // lived in "System blocks" (instance DB of a timer, counter or instruction)
  xml: string;
}
/** A PLC tag exactly as it was in TIA (the type is not reduced to the AMA data types). */
export interface TiaTag { name: string; type: string; address: string; comment: string; table: string }
export interface TiaOrigin { plc: string; version: string; objects: TiaObject[]; tags: TiaTag[] }

// --- Core Entity (shared base for UN, EM, CM, FB) ---
export interface BlockBase {
  id: string;
  name: string;
  description: string;
  category: FBCategory;
  level: EntityLevel;
  variables: Variable[];
  alarms: Alarm[];
  io: IOSignal[];
  dfmea: DFMEAEntry[];
  revisions: Revision[];
  code: string;
  currentVersion: string;
  lastModifiedBy: string;
  status?: EntityStatus;  // library lifecycle (default Draft)
  /** Release checks the Product Owner accepted (with the reason): the block was released anyway. */
  waivers?: { text: string; reason: string; by: string; date: string }[];
  /** Machine projects: 'codebase' = taken from the code base, 'machine' = exists only on this machine. */
  origin?: 'codebase' | 'machine';
  /** Machine projects: fingerprint of the block as it came from the code base (see lib/deviation.ts). */
  baseline?: string;
  /** Machine projects: the block's content as the code base has it, kept when the machine first changes it. */
  baseSnapshot?: Record<string, any>;
  /** GAMP 5 classification of the block (FDS). */
  gamp?: BlockGamp;
  hardware?: string;
  bom?: BomPart[];        // hardware parts of one instance (UN/EM/CM)
  /** Imported from TIA Portal: its original objects and tags, re-imported as they are on export. */
  tia?: TiaOrigin;
}

// --- Architecture Database Entities (flat, independent) ---
export interface FunctionBlock extends BlockBase {
  level: 'FB';
}

export interface ControlModule extends BlockBase {
  level: 'CM';
  assignedFBs: string[];  // FB IDs
  checklist: ChecklistPoint[];
  devTimes: DevTimes;
}

export interface EquipmentModule extends BlockBase {
  level: 'EM';
  assignedFBs: string[];
  assignedCMs: string[];
  checklist: ChecklistPoint[];
  devTimes: DevTimes;
}

export interface Unit extends BlockBase {
  level: 'UN';
  assignedFBs: string[];
  assignedEMs: string[];
  checklist: ChecklistPoint[];
  devTimes: DevTimes;
}

// --- Code base (the reusable library, kept in its own Git repository) ---
export type WorkspaceKind = 'machine' | 'codebase';

export interface CodebaseInfo {
  name: string;
  version: string;
  description: string;
  /** Folder of the code base repository (where it is opened from / saved to). */
  path: string;
  /** Machine projects: when the library snapshot was last taken from the code base. */
  syncedAt?: string;
  /** Machine projects: Git commit of the code base when the snapshot was taken (if known). */
  commit?: string;
  /** Machine projects: the code base folder had uncommitted changes when linked. */
  dirty?: boolean;
}

// --- Assembly Project (reference tree) ---
export interface AssemblyNode {
  id: string;         // unique instance ID within assembly
  refId: string;      // ID of the Architecture entity
  level: EntityLevel;
  children: AssemblyNode[];
  /** Instance name, e.g. "Capping head 3". Defaults to the block name. */
  label?: string;
  /** Per-instance parameters (setpoints, addresses, options). */
  params?: InstanceParam[];
  /** BomPart id -> alternative id chosen for this instance. */
  componentChoice?: Record<string, string>;
}

export interface InstanceParam { id: string; name: string; value: string; unit?: string }

export interface AssemblyProject {
  id: string;
  name: string;
  secondaryDescription?: string;
  description: string;
  version: string;
  tree: AssemblyNode[];  // top-level UNs with nested EMs/CMs
  sbom: HardwareItem[];
  /** Derived parts taken off this machine on purpose (they do not come back on re-sync). */
  sbomRemoved?: RemovedPart[];
  networkNodes?: any[];
  networkEdges?: any[];
  /** IEC 62443 zones of the machine network (SBOM rows join a zone by its name in securityZone). */
  securityZones?: SecurityZone[];
  /** Data of the conduits between zones (the conduits themselves come from the topology links). */
  conduits?: ConduitInfo[];
  /** IEC 62443-3-3 checklist and Machinery Regulation cyber items. */
  security?: SecurityAssessment;
  /** GAMP 5 document data of the machine (FDS). */
  gamp?: MachineGamp;
  /** Manufacturer of the machine, written in the CRA SBOM. */
  maker?: MachineMaker;
  /** Machine deviations from the code base that were approved: key → approval. */
  approvals?: Record<string, DeviationApproval>;
}

/** An approved machine-specific change. It holds while the content is still the one approved (hash). */
export interface DeviationApproval { hash: string; by: string; date: string; reason: string }

// --- IEC 62443 ---
/** Security level per foundational requirement FR1..FR7 (0..4). */
export type FRVector = number[];
/** Purdue model level. */
export type PurdueLevel = '0' | '1' | '2' | '3' | '3.5' | '4' | '5';

export interface SecurityDecision {
  /** Target security level, one value per FR (FR1..FR7). */
  slt?: FRVector;
  /** Why this target (risk assessment, customer URS…). */
  sltReason?: string;
  sltBy?: string;
  sltDate?: string;
}

export interface SecurityZone extends SecurityDecision {
  id: string;
  name: string;
  color: string;
  description?: string;
  /** Answers of the risk questionnaire (IEC 62443-3-2 ZCR 5), from which an SL-T is proposed. */
  risk?: ZoneRisk;
}

/** Consequences 0..5 (0 = not assessed), exposure, attacker. */
export interface ZoneRisk {
  safety?: number; environment?: number; production?: number; quality?: number; data?: number;
  plant?: boolean; remote?: boolean; internet?: boolean; usb?: boolean; wireless?: boolean; vendor?: boolean;
  /** 1 casual, 2 simple means / insider, 3 sophisticated (criminal, hacktivist), 4 extended (state) */
  actor?: number;
}

/** What a networked device can do for security (IEC 62443-4-2 component capabilities). */
export interface DeviceSecurity {
  /** Capability level declared by a 62443-4-2 certificate, per FR; replaces the capabilities below. */
  cert?: FRVector;
  caps?: Record<string, boolean>;
  /** Preset the capabilities came from (to show that they still need checking against the datasheet). */
  preset?: string;
}

export interface ConduitInfo extends SecurityDecision {
  /** The two zone ids, sorted, joined by '|'. */
  key: string;
  description?: string;
}

export type ChecklistStatus = 'yes' | 'no' | 'check' | 'na';
export interface ChecklistAnswer { status: ChecklistStatus; note?: string; by?: string; date?: string }

export interface SecurityAssessment {
  /** Target level of the whole machine per FR; empty = the highest zone target. */
  systemSlt?: FRVector;
  systemSltReason?: string;
  /** Answers by requirement id ('SR 1.1', 'SR 1.1 RE(1)'). */
  answers?: Record<string, ChecklistAnswer>;
  /** Machinery Regulation cyber items by id. */
  machinery?: Record<string, ChecklistAnswer>;
}

// --- GAMP 5 ---
export type GampCategory = 1 | 3 | 4 | 5;
export type GxpImpact = 'Direct' | 'Indirect' | 'None';

/** Per block: how GAMP 5 classifies it. */
export interface BlockGamp {
  category?: GampCategory;
  gxp?: GxpImpact;
  /** URS requirement ids this block fulfils, comma separated. */
  urs?: string;
  /** GxP data the block creates or changes (records, audit trail, e-signatures). */
  dataIntegrity?: string;
}

export interface DocApproval { role: string; name: string; date?: string }
export interface DocRevision { rev: string; date: string; author: string; description: string }

/** Per machine: document control and the GAMP assessment of the system. */
export interface MachineGamp {
  documentNumber?: string;
  customer?: string;
  ursReference?: string;
  intendedUse?: string;
  gxpAssessment?: GxpImpact;
  /** Category of the system as a whole (usually 5 for a custom machine application, 4 if configured). */
  systemCategory?: GampCategory;
  riskApproach?: string;
  approvals?: DocApproval[];
  revisions?: DocRevision[];
}

// --- Tree Node (for sidebar rendering) ---
export interface TreeNode {
  id: string;
  name: string;
  level: EntityLevel;
  children?: TreeNode[];
}

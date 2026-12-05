import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function createSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

const SAMPLE_ENGINEERING_JOBS = [
  {
    suffix: 'senior-fullstack',
    title: 'Senior Full-Stack Software Engineer',
    company: 'Northstar Systems',
    minExperience: 4,
    requiredSkills: [
      'TypeScript',
      'React',
      'Node.js',
      'PostgreSQL',
      'REST APIs',
      'Docker',
      'Automated Testing',
    ],
    interviewLink: 'https://cal.com/northstar-engineering/fullstack-technical',
    description:
      'We are looking for a Senior Full-Stack Software Engineer to architect and ship core customer-facing workflow applications and high-throughput Node.js services. You will partner closely with product designers and backend engineers to build responsive React interfaces, design normalized PostgreSQL schemas, optimize API latency, and uphold strong automated testing practices across CI/CD pipelines. Ideal candidates have 4+ years of production experience shipping TypeScript applications at scale and mentoring engineers through pragmatic code reviews.',
  },
  {
    suffix: 'backend-distributed',
    title: 'Staff Backend & Distributed Systems Engineer',
    company: 'Vektor Cloud',
    minExperience: 6,
    requiredSkills: [
      'Go',
      'Kubernetes',
      'Distributed Systems',
      'gRPC',
      'Redis',
      'PostgreSQL',
      'Observability',
    ],
    interviewLink: 'https://meet.google.com/vek-tor-eng-loop',
    description:
      'Join Vektor Cloud to lead the design and reliability of our multi-region event ingestion and real-time analytics control plane. You will build fault-tolerant Go microservices communicating over gRPC, operate stateful workloads on Kubernetes, tune Redis caching layers and PostgreSQL storage engines, and establish deep OpenTelemetry observability across critical paths. Candidates should bring 6+ years of production backend engineering experience with deep fluency in distributed consensus, backpressure handling, and zero-downtime migrations.',
  },
] as const;

/**
 * Seeds 2 realistic software engineering jobs once per authenticated user,
 * guarded by a persisted sentinel document at /userStates/{uid}.
 */
export async function seedSampleJobsIfNeeded(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const statePath = `userStates/${user.uid}`;
  const stateRef = doc(db, 'userStates', user.uid);

  let stateSnap;
  try {
    stateSnap = await getDoc(stateRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, statePath);
  }

  if (stateSnap.exists() && stateSnap.data()?.seededSampleJobs === true) {
    return;
  }

  const batch = writeBatch(db);
  const uidPrefix = user.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);

  for (const job of SAMPLE_ENGINEERING_JOBS) {
    const jobId = `sample_${job.suffix}_${uidPrefix}`;
    const jobRef = doc(db, 'jobs', jobId);
    batch.set(jobRef, {
      title: job.title,
      company: job.company,
      minExperience: job.minExperience,
      requiredSkills: [...job.requiredSkills],
      description: job.description,
      interviewLink: job.interviewLink,
      status: 'open',
      recruiterId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(stateRef, {
    userId: user.uid,
    seededSampleJobs: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'jobs');
  }
}

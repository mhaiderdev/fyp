import type { EnvConfig } from '../config/env.js';

export type RagChunk = {
  id: string;
  title: string;
  text: string;
  score: number;
  tags?: string[];
};

export type RagRetrieveResult = {
  results: RagChunk[];
  retriever: string;
  ready: boolean;
  source: 'ml' | 'local_fallback';
};

/** Local lexical fallback when the ML RAG endpoint is offline. */
const LOCAL_CORPUS: RagChunk[] = [
  {
    id: 'tracking',
    title: 'Live bus tracking',
    text: 'Live Tracking shows campus buses when the driver started the trip and shares GPS. Students only see their registered route.',
    score: 0,
    tags: ['tracking', 'gps', 'map', 'live'],
  },
  {
    id: 'boarding-qr',
    title: 'Boarding QR scan',
    text: 'Drivers show the trip QR. Students scan on Boarding. First scan counts a seat; re-scans notify without adding seats.',
    score: 0,
    tags: ['boarding', 'qr', 'scan', 'pass'],
  },
  {
    id: 'fees',
    title: 'Fees and boarding pass',
    text: 'Students apply and pay via My fees challan. Admin marks Paid, then the student generates a boarding pass. No online gateway is configured.',
    score: 0,
    tags: ['fees', 'challan', 'voucher', 'payment', 'pass'],
  },
  {
    id: 'emergency',
    title: 'Emergency backup bus',
    text: 'Admin creates an emergency, assigns a different backup bus and driver, then approves. Students are alerted and can track the backup trip.',
    score: 0,
    tags: ['emergency', 'breakdown', 'accident', 'backup'],
  },
  {
    id: 'whatsapp-guardian',
    title: 'Guardian WhatsApp location alerts',
    text: 'After boarding QR scan, guardian gets student/driver locations. Auto-send needs Admin WhatsApp link; otherwise student WhatsApp opens pre-filled.',
    score: 0,
    tags: ['whatsapp', 'guardian', 'parent', 'location', 'alert'],
  },
  {
    id: 'eta',
    title: 'ETA predictions',
    text: 'ETA uses the ML service sklearn model, with a documented distance heuristic fallback when the model is unavailable.',
    score: 0,
    tags: ['eta', 'arrival', 'when', 'delay'],
  },
  {
    id: 'assistant-privacy',
    title: 'Assistant privacy rules',
    text: 'The assistant uses RAG over approved docs plus role-scoped MongoDB data. Students only see their own records.',
    score: 0,
    tags: ['assistant', 'chat', 'privacy', 'rag'],
  },
];

function tokenize(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function localRetrieve(query: string, topK: number): RagChunk[] {
  const qTokens = new Set(tokenize(query));
  if (!qTokens.size) return [];
  const scored = LOCAL_CORPUS.map((doc) => {
    const hay = tokenize(`${doc.title} ${doc.text} ${(doc.tags || []).join(' ')}`);
    let overlap = 0;
    for (const t of hay) if (qTokens.has(t)) overlap += 1;
    const score = overlap / Math.sqrt(hay.length || 1);
    return { ...doc, score: Number(score.toFixed(4)) };
  })
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
  return scored;
}

export async function retrieveRagChunks(
  env: EnvConfig,
  query: string,
  opts?: { topK?: number; role?: string },
): Promise<RagRetrieveResult> {
  const topK = opts?.topK ?? 3;
  try {
    const response = await fetch(`${env.ML_SERVICE_URL}/rag/retrieve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        top_k: topK,
        role: opts?.role || null,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) {
      const data = (await response.json()) as {
        results?: RagChunk[];
        retriever?: string;
        ready?: boolean;
      };
      const results = Array.isArray(data.results) ? data.results : [];
      if (results.length) {
        return {
          results,
          retriever: data.retriever || 'tfidf_cosine',
          ready: Boolean(data.ready),
          source: 'ml',
        };
      }
    }
  } catch {
    // fall through
  }

  return {
    results: localRetrieve(query, topK),
    retriever: 'local_lexical_fallback',
    ready: true,
    source: 'local_fallback',
  };
}

export function synthesizeRagAnswer(chunks: RagChunk[]): string {
  if (!chunks.length) return '';
  if (chunks.length === 1) {
    return `${chunks[0].title}: ${chunks[0].text}`;
  }
  return chunks
    .map((c, i) => `${i + 1}) ${c.title}\n${c.text}`)
    .join('\n\n');
}

import { execFile } from "child_process";
import { writeFileSync, unlinkSync, readFileSync, existsSync } from "fs";
import { promisify } from "util";
import { invokeLLM, type MessageContent } from "./_core/llm";

const execFileAsync = promisify(execFile);

export interface TechnicalChallenge {
  title: string;
  icon: string;
  location: string;
  description: string;
  tip: string;
}

export interface HanonExercise {
  number: string;
  focus: string;
  application: string;
}

export interface CompositionAnalysis {
  title: string;
  composer: string;
  key: string;
  tempo: string;
  difficulty: string;
  estimatedDuration: string;
  overview: string;
  historicalContext: string;
  technicalChallenges: TechnicalChallenge[];
  hanonExercises: HanonExercise[];
}

export interface DaySchedule {
  day: number;
  focus: string;
  goal: string;
}

export interface WeekSchedule {
  week: number;
  title: string;
  goal: string;
  milestone: string;
  hanon: string;
  days: DaySchedule[];
}

export interface Milestone {
  date: string;
  label: string;
  benchmark: string;
}

export interface SessionBlock {
  block: string;
  duration: string;
  purpose: string;
}

export interface CompositionFramework {
  sessionBlocks: SessionBlock[];
  milestones: Milestone[];
  weeks: WeekSchedule[];
  practiceNotes: string[];
}

/**
 * Extract text from a PDF buffer using the system pdftotext utility.
 * Writes to a temp file, runs pdftotext, then cleans up.
 * Returns empty string on failure (graceful degradation).
 */
async function extractPdfText(buffer: Buffer): Promise<string> {
  const tmpPath = `/tmp/piano_score_${Date.now()}_${Math.random().toString(36).slice(2)}.pdf`;
  try {
    writeFileSync(tmpPath, buffer);
    const { stdout } = await execFileAsync("pdftotext", [tmpPath, "-"], {
      maxBuffer: 10 * 1024 * 1024,
      timeout: 15000,
    });
    const text = stdout.trim();
    console.log(`[Analysis] pdftotext extracted ${text.length} chars`);
    return text;
  } catch (err) {
    console.warn("[Analysis] pdftotext extraction failed:", err instanceof Error ? err.message : err);
    return "";
  } finally {
    try { unlinkSync(tmpPath); } catch { /* ignore cleanup errors */ }
  }
}

/**
 * Render the first pages of a PDF to PNG (pdftoppm, from poppler-utils) so the
 * model can read the printed title/composer on scanned scores.
 * Returns base64 data URLs; empty array on failure (graceful degradation).
 */
async function renderPdfPages(buffer: Buffer, maxPages = 2): Promise<string[]> {
  const base = `/tmp/piano_page_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const pdfPath = `${base}.pdf`;
  const pngPaths: string[] = [];
  try {
    writeFileSync(pdfPath, buffer);
    await execFileAsync("pdftoppm", ["-png", "-r", "80", "-f", "1", "-l", String(maxPages), pdfPath, base], {
      timeout: 30000,
    });
    const urls: string[] = [];
    for (let i = 1; i <= maxPages; i++) {
      // pdftoppm pads the page number based on page count (e.g. -1, -01, -001)
      const candidates = [`${base}-${i}.png`, `${base}-0${i}.png`, `${base}-00${i}.png`];
      const found = candidates.find(f => existsSync(f));
      if (!found) continue;
      pngPaths.push(found);
      urls.push(`data:image/png;base64,${readFileSync(found).toString("base64")}`);
    }
    console.log(`[Analysis] Rendered ${urls.length} page image(s) for the model`);
    return urls;
  } catch (err) {
    console.warn("[Analysis] pdftoppm render failed:", err instanceof Error ? err.message : err);
    return [];
  } finally {
    for (const f of [pdfPath, ...pngPaths]) {
      try { unlinkSync(f); } catch { /* ignore */ }
    }
  }
}

const JSON_SCHEMA = `{
  "analysis": {
    "title": "string — the full title of the composition",
    "composer": "string — composer full name",
    "key": "string — e.g. G-sharp minor",
    "tempo": "string — e.g. Allegretto or ♩=120",
    "difficulty": "string — e.g. Advanced, Intermediate-Advanced",
    "estimatedDuration": "string — e.g. 4–5 minutes",
    "overview": "string — 2-3 sentences summarizing the piece",
    "historicalContext": "string — 2-3 paragraphs separated by \\n\\n",
    "technicalChallenges": [
      {
        "title": "string",
        "icon": "single character or symbol",
        "location": "string — measure numbers or section name",
        "description": "string — 2-3 sentences",
        "tip": "string — 1-2 sentences"
      }
    ],
    "hanonExercises": [
      {
        "number": "string — e.g. 46 or 1-5",
        "focus": "string",
        "application": "string"
      }
    ]
  },
  "framework": {
    "sessionBlocks": [
      { "block": "string", "duration": "string", "purpose": "string" }
    ],
    "milestones": [
      { "date": "Day 7", "label": "string", "benchmark": "string" },
      { "date": "Day 14", "label": "string", "benchmark": "string" },
      { "date": "Day 21", "label": "string", "benchmark": "string" },
      { "date": "Day 30", "label": "string", "benchmark": "string" }
    ],
    "weeks": [
      {
        "week": 1, "title": "string", "goal": "string", "milestone": "string", "hanon": "string",
        "days": [
          {"day":1,"focus":"string","goal":"string"},{"day":2,"focus":"string","goal":"string"},
          {"day":3,"focus":"string","goal":"string"},{"day":4,"focus":"string","goal":"string"},
          {"day":5,"focus":"string","goal":"string"},{"day":6,"focus":"string","goal":"string"},
          {"day":7,"focus":"string","goal":"string"}
        ]
      },
      {
        "week": 2, "title": "string", "goal": "string", "milestone": "string", "hanon": "string",
        "days": [
          {"day":8,"focus":"string","goal":"string"},{"day":9,"focus":"string","goal":"string"},
          {"day":10,"focus":"string","goal":"string"},{"day":11,"focus":"string","goal":"string"},
          {"day":12,"focus":"string","goal":"string"},{"day":13,"focus":"string","goal":"string"},
          {"day":14,"focus":"string","goal":"string"}
        ]
      },
      {
        "week": 3, "title": "string", "goal": "string", "milestone": "string", "hanon": "string",
        "days": [
          {"day":15,"focus":"string","goal":"string"},{"day":16,"focus":"string","goal":"string"},
          {"day":17,"focus":"string","goal":"string"},{"day":18,"focus":"string","goal":"string"},
          {"day":19,"focus":"string","goal":"string"},{"day":20,"focus":"string","goal":"string"},
          {"day":21,"focus":"string","goal":"string"}
        ]
      },
      {
        "week": 4, "title": "string", "goal": "string", "milestone": "string", "hanon": "string",
        "days": [
          {"day":22,"focus":"string","goal":"string"},{"day":23,"focus":"string","goal":"string"},
          {"day":24,"focus":"string","goal":"string"},{"day":25,"focus":"string","goal":"string"},
          {"day":26,"focus":"string","goal":"string"},{"day":27,"focus":"string","goal":"string"},
          {"day":28,"focus":"string","goal":"string"},{"day":29,"focus":"string","goal":"string"},
          {"day":30,"focus":"string","goal":"string"}
        ]
      }
    ],
    "practiceNotes": ["string","string","string","string"]
  }
}`;

/**
 * Analyze a piano composition.
 * Accepts the raw file buffer so we can extract text server-side.
 * Falls back to filename-based knowledge analysis if extraction yields little text.
 */
export async function analyzeComposition(
  fileName: string,
  fileBuffer: Buffer,
  mimeType: string
): Promise<{ analysis: CompositionAnalysis; framework: CompositionFramework }> {

  // 1. Extract text from the file server-side
  let extractedText = "";
  if (mimeType === "application/pdf") {
    console.log(`[Analysis] Extracting text from PDF: ${fileName}`);
    extractedText = await extractPdfText(fileBuffer);
    console.log(`[Analysis] Extracted ${extractedText.length} chars from PDF`);
  } else if (mimeType === "text/html" || mimeType === "text/plain") {
    // Strip HTML tags and decode entities for plain text extraction
    const raw = fileBuffer.toString("utf-8");
    extractedText = raw
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/\s{2,}/g, " ")
      .trim();
    console.log(`[Analysis] Extracted ${extractedText.length} chars from HTML/text`);
  }

  // 1b. Render the first pages so the model can SEE the score (title, composer, key, tempo)
  const pageImages = mimeType === "application/pdf" ? await renderPdfPages(fileBuffer) : [];

  // 2. Clean up the filename to use as a hint
  const fileNameHint = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]/g, " ")
    .trim();

  // 3. Determine what we know
  const hasUsefulText = extractedText.length > 100;
  const textSnippet = hasUsefulText
    ? extractedText.slice(0, 4000)
    : "";

  const systemPrompt = `You are an expert piano pedagogue and musicologist with encyclopedic knowledge of the piano repertoire — classical, romantic, jazz, film, and contemporary/modern/independent composers (for example Ludovico Einaudi, Yiruma, Riopy, Joep Beving, Nils Frahm, Max Richter, Fabrizio Paterlini, SYML, Gibran Alcocer, and many others). You create detailed, accurate, and personalized 30-day practice frameworks for pianists.

CRITICAL RULES YOU MUST FOLLOW WITHOUT EXCEPTION:
1. You ALWAYS respond with a valid JSON object. You NEVER write prose, explanations, apologies, or refusals.
2. You NEVER begin your response with "I appreciate", "I cannot", "I don't have", "I need to be transparent", or any similar phrase. These responses are STRICTLY FORBIDDEN and will cause system failure.
3. You ALWAYS provide a complete expert analysis of the piece, even when the composer is uncertain.
4. COMPOSER ACCURACY: if the file name or extracted text names the composer, use exactly that composer. Never assume a composer just because the style sounds similar to another — many contemporary composers write in a similar minimalist style. If you do not actually recognize the piece or the composer from the file name or text, set "composer" to an empty string "" (do NOT guess, and do NOT add notes like "(Contemporary Artist)" to the composer field).
5. Your response MUST begin with the character '{' and end with the character '}'. Absolutely nothing else before or after.`;

  const userPrompt = `A student has uploaded a piano score for study.

FILE NAME: "${fileNameHint}"
MIME TYPE: ${mimeType}
${hasUsefulText
    ? `\nEXTRACTED TEXT FROM THE SCORE (first 4000 chars):\n${textSnippet}\n\nUse the extracted text above to identify the composition. Look for the title, composer name, key signature, tempo markings, and any other identifying information.`
    : `\nThe file did not yield machine-readable text (likely a scanned image PDF).`
  }
${pageImages.length > 0
    ? `\nIMAGES OF THE FIRST ${pageImages.length} PAGE(S) OF THE SCORE ARE ATTACHED. Read the printed title, composer/arranger credit, key signature, time signature and tempo marking directly from them — they are the most reliable source. Prefer what is printed on the page over guesses from the file name.`
    : ""}
NOTE ON FILE NAMES: file names are often abbreviated or contain a film/show/game name (e.g. "Main Theme Up" = the main theme from the Pixar film "Up" by Michael Giacchino). Interpret words in the file name as possible proper names of films, shows, games or albums before treating them as musical descriptions.

MANDATORY: You MUST provide a COMPLETE JSON analysis. Do NOT write any text outside the JSON object. Do NOT say you cannot identify the piece. Do NOT apologize or explain limitations. Simply identify the piece from the filename, use your encyclopedic knowledge of the repertoire, and produce the full JSON analysis. Remember: only name a composer you actually recognize for this specific piece — otherwise leave "composer" as an empty string.

Your task:
1. Identify the composition (title, composer, key, tempo, difficulty, estimated performance duration).
2. Write 2–3 paragraphs of historical and compositional context.
3. Identify the 4–6 most significant technical challenges with specific measure locations, descriptions, and practice tips.
4. Select 8–12 Hanon exercises (from the 60 Exercises) that directly address those technical challenges.
5. Generate a complete 30-day practice framework with 4 weeks (weeks 1–3: 7 days each; week 4: 9 days for days 22–30).
6. Provide a daily session structure (blocks with durations and purposes).
7. Provide 4 essential practice principles specific to this piece.

Respond ONLY with a valid JSON object — no markdown, no code fences, no explanation — matching this exact schema:
${JSON_SCHEMA}`;

  const MAX_ATTEMPTS = 3;
  let lastError: Error = new Error("Analysis failed after all retries.");

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      const delayMs = attempt === 2 ? 3000 : 6000; // 3s then 6s backoff
      console.log(`[Analysis] Retry attempt ${attempt}/${MAX_ATTEMPTS} for: ${fileNameHint} (waiting ${delayMs}ms)`);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    } else {
      console.log(`[Analysis] Calling LLM for: ${fileNameHint}`);
    }

    try {
      const response = await invokeLLM({
        model: "claude-haiku-4-5",
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: pageImages.length > 0
              ? [
                  { type: "text", text: userPrompt } as MessageContent,
                  ...pageImages.map(url => ({ type: "image_url", image_url: { url, detail: "low" } }) as MessageContent),
                ]
              : userPrompt,
          },
        ],
        max_tokens: 8000,
      });

      const rawContent = response.choices[0]?.message?.content;
      const content = typeof rawContent === "string" ? rawContent
        : Array.isArray(rawContent)
          ? (rawContent as Array<{type:string;text?:string}>)
              .filter(b => b.type === "text")
              .map(b => b.text ?? "")
              .join("")
          : undefined;

      if (!content || content.trim().length === 0) {
        lastError = new Error("AI returned an empty response.");
        console.warn(`[Analysis] Empty response on attempt ${attempt}/${MAX_ATTEMPTS}`);
        continue;
      }

      // Strip markdown code fences if present, then extract the JSON object
      // Claude sometimes prefixes with a thinking sentence before the JSON block.
      let cleaned = content
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```\s*$/i, "")
        .trim();

      // Find the outermost JSON object by locating the first '{' and last '}'
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.slice(firstBrace, lastBrace + 1);
      }

      let parsed: { analysis: CompositionAnalysis; framework: CompositionFramework };
      try {
        parsed = JSON.parse(cleaned);
      } catch (parseErr) {
        lastError = new Error(`AI response was not valid JSON: ${parseErr instanceof Error ? parseErr.message : parseErr}`);
        console.warn(`[Analysis] JSON parse failed on attempt ${attempt}/${MAX_ATTEMPTS}. Raw (first 300):`, cleaned.slice(0, 300));
        continue; // retry
      }

      if (!parsed.analysis || !parsed.framework) {
        lastError = new Error("AI response was missing required 'analysis' or 'framework' fields.");
        console.warn(`[Analysis] Missing fields on attempt ${attempt}/${MAX_ATTEMPTS}`);
        continue; // retry
      }

      console.log(`[Analysis] Complete (attempt ${attempt}): "${parsed.analysis.title}" by ${parsed.analysis.composer}`);
      return { analysis: parsed.analysis, framework: parsed.framework };

    } catch (err) {
      // Network or LLM API error — retry
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(`[Analysis] LLM call failed on attempt ${attempt}/${MAX_ATTEMPTS}:`, lastError.message);
    }
  }

  // All attempts exhausted
  console.error(`[Analysis] All ${MAX_ATTEMPTS} attempts failed for: ${fileNameHint}. Last error:`, lastError.message);
  throw lastError;
}

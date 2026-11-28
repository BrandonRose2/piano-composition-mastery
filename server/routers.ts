import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import {
  createComposition,
  getCompositionById,
  listCompositions,
  updateCompositionStatus,
  deleteComposition,
  getProgressForComposition,
  toggleDayProgress,
  getDb,
  listImportedFiles,
  upsertScribdSavedDocs,
  listScribdSavedDocs,
  searchScribdSavedDocs,
  resolveLibraryOwnerId,
  findDuplicateComposition,
} from "./db";
import { storagePut } from "./storage";
import { analyzeComposition } from "./analyzeComposition";
import { findSheetMusicFromYouTube, findSheetMusicFromSpotify, findSheetMusicFromText, isSpotifyUrl, extractVideoId } from "./sheetMusicFinder";
import { ENV } from "./_core/env";
import { parseScribdLink, downloadScribdPdf, titleFromSlug } from "./scribdImport";
import { sdk } from "./_core/sdk";
import { getImportedFilenames, recordImportedFile } from "./db";
import * as fs from "fs";
import * as path from "path";
import * as bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { assignCompositionToComposerFolder } from "./composerFolderService";
import { describeAcquisitionAvailability, selectAutoAcquireCandidate } from "@shared/sheetMusicAcquisition";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  compositions: router({
    /** List only the current user's compositions */
    list: protectedProcedure.query(async ({ ctx }) => {
      return listCompositions(await resolveLibraryOwnerId(ctx.user.id));
    }),

    /** Get a single composition — only if it belongs to the current user */
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        return getCompositionById(input.id, await resolveLibraryOwnerId(ctx.user.id));
      }),

    /** Upload a new composition score and kick off AI analysis */
    upload: protectedProcedure
      .input(
        z.object({
          fileName: z.string(),
          mimeType: z.string(),
          base64Data: z.string(),
          extractedText: z.string().optional().default(""),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        const buffer = Buffer.from(input.base64Data, "base64");
        const contentHash = createHash("sha256").update(buffer).digest("hex");
        const existing = await findDuplicateComposition(userId, { fileName: input.fileName, contentHash });
        if (existing) return { ...existing, duplicate: true };
        const key = `compositions/${userId}/${Date.now()}-${input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { url: fileUrl } = await storagePut(key, buffer, input.mimeType);

        const composition = await createComposition({
          userId,
          title: input.fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "),
          fileName: input.fileName,
          fileKey: key,
          fileUrl,
          contentHash,
          mimeType: input.mimeType,
          status: "pending",
        });

        if (!composition) throw new Error("Failed to create composition record");

        const compositionId = composition.id;
        const fileName = input.fileName;
        const mimeType = input.mimeType;
        const fileBuffer = buffer;

        setTimeout(async () => {
          try {
            console.log(`[Analysis] Starting analysis for composition ${compositionId}: ${fileName}`);
            await updateCompositionStatus(compositionId, "analyzing");
            const { analysis, framework } = await analyzeComposition(
              fileName,
              fileBuffer,
              mimeType
            );
            await updateCompositionStatus(compositionId, "complete", { analysis, framework });
            console.log(`[Analysis] Completed for composition ${compositionId}`);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error(`[Analysis] Failed for composition ${compositionId}:`, errMsg);
            await updateCompositionStatus(compositionId, "error", {
              errorMessage: errMsg,
            }).catch(dbErr => console.error("[Analysis] Failed to update error status:", dbErr));
          }
        }, 0);

        return composition;
      }),

    /** Poll the status of an in-progress composition */
    status: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const comp = await getCompositionById(input.id, await resolveLibraryOwnerId(ctx.user.id));
        if (!comp) throw new Error("Composition not found");
        return { status: comp.status, errorMessage: comp.errorMessage };
      }),

    /** Rename a composition title */
    rename: protectedProcedure
      .input(z.object({ id: z.number(), title: z.string().min(1).max(200) }))
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        const db = await (await import("./db")).getDb();
        if (!db) throw new Error("Database unavailable");
        const { compositions } = await import("../drizzle/schema");
        const { eq, and } = await import("drizzle-orm");
        await db
          .update(compositions)
          .set({ title: input.title })
          .where(and(eq(compositions.id, input.id), eq(compositions.userId, userId)));
        return { success: true };
      }),

    /** Move a composition into a composer folder without changing its AI analysis. */
    moveToComposer: protectedProcedure
      .input(z.object({
        id: z.number(),
        composer: z.string().trim().min(1, "Choose a composer folder").max(256),
      }))
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        return assignCompositionToComposerFolder({ id: input.id, userId, composer: input.composer });
      }),

    /** Delete a composition and all its progress records */
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await deleteComposition(input.id, await resolveLibraryOwnerId(ctx.user.id));
        return { success: true };
      }),

    /**
     * Retry AI analysis for a composition that previously errored.
     * Re-fetches the file from S3 using a presigned URL and re-runs analyzeComposition.
     */
    retryAnalysis: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const comp = await getCompositionById(input.id, await resolveLibraryOwnerId(ctx.user.id));
        if (!comp) throw new Error("Composition not found or access denied");
        if (!comp.fileKey) throw new Error("No file stored for this composition — please re-upload.");
        if (comp.status === "analyzing") throw new Error("Analysis is already in progress.");

        // Mark as analyzing immediately so the UI updates
        await updateCompositionStatus(comp.id, "analyzing");

        const compositionId = comp.id;
        const fileName = comp.fileName ?? comp.title;
        const mimeType = comp.mimeType ?? "application/pdf";
        const fileKey = comp.fileKey;

        // Re-fetch file from S3 and re-run analysis in the background
        setTimeout(async () => {
          try {
            const { storageGetBuffer } = await import("./storage");
            const fileBuffer = await storageGetBuffer(fileKey);

            const { analysis, framework } = await analyzeComposition(fileName, fileBuffer, mimeType);
            await updateCompositionStatus(compositionId, "complete", { analysis, framework });
            console.log(`[RetryAnalysis] Completed for composition ${compositionId}`);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error(`[RetryAnalysis] Failed for composition ${compositionId}:`, errMsg);
            await updateCompositionStatus(compositionId, "error", { errorMessage: errMsg })
              .catch(dbErr => console.error("[RetryAnalysis] Failed to update error status:", dbErr));
          }
        }, 0);

        return { success: true, id: compositionId };
      }),
  }),

  youtube: router({
    /** Search YouTube for the best performance video of a given piece */
    searchPerformance: publicProcedure
      .input(z.object({
        title: z.string(),
        composer: z.string(),
        key: z.string().optional().default(""),
        tempo: z.string().optional().default(""),
        catalogue: z.string().optional().default(""),
      }))
      .query(async ({ input }) => {
        // Build a specific query using all available metadata
        // Drop placeholder values the analysis uses when it can't identify something —
        // e.g. "Unknown" turned "Main Theme Up" into a search for "Into the Unknown".
        const isPlaceholder = (v: string) =>
          !v || /^(unknown|n\/?a|none|various|unspecified|not specified)$/i.test(v.trim()) ||
          /unknown|unidentified|uncertain/i.test(v);
        const clean = (v: string) => (isPlaceholder(v) ? "" : v.trim());
        const parts = [clean(input.composer), input.title.trim()];
        if (clean(input.catalogue)) parts.push(clean(input.catalogue));
        if (clean(input.key)) parts.push(clean(input.key));
        parts.push("piano performance");
        const query = parts.filter(Boolean).join(" ");

        const apiKey = process.env.YOUTUBE_API_KEY;
        if (!apiKey) {
          console.error("[YouTube] YOUTUBE_API_KEY is not configured");
          return [];
        }

        const formatViewCount = (count: number): string => {
          if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(1)}B views`;
          if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M views`;
          if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K views`;
          return `${count} views`;
        };

        const formatDuration = (iso: string): string => {
          const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || "");
          if (!match) return "";
          const hours = parseInt(match[1] || "0", 10);
          const minutes = parseInt(match[2] || "0", 10);
          const seconds = parseInt(match[3] || "0", 10);
          const mm = hours > 0 ? String(minutes).padStart(2, "0") : String(minutes || 0);
          const ss = String(seconds || 0).padStart(2, "0");
          return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
        };

        const formatPublishedTime = (iso: string): string => {
          const published = new Date(iso).getTime();
          if (Number.isNaN(published)) return "";
          const diffMs = Date.now() - published;
          const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
          if (days < 1) return "today";
          if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
          const months = Math.floor(days / 30);
          if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
          const years = Math.floor(days / 365);
          return `${years} year${years === 1 ? "" : "s"} ago`;
        };

        try {
          // Step 1: search for candidate videos (search.list doesn't return stats)
          const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
          searchUrl.searchParams.set("part", "snippet");
          searchUrl.searchParams.set("q", query);
          searchUrl.searchParams.set("type", "video");
          searchUrl.searchParams.set("videoEmbeddable", "true");
          searchUrl.searchParams.set("maxResults", "25");
          searchUrl.searchParams.set("regionCode", "US");
          searchUrl.searchParams.set("relevanceLanguage", "en");
          searchUrl.searchParams.set("key", apiKey);

          const searchRes = await fetch(searchUrl.toString());
          if (!searchRes.ok) {
            const detail = await searchRes.text().catch(() => "");
            throw new Error(`YouTube search failed: ${searchRes.status} ${detail}`);
          }
          const searchData = (await searchRes.json()) as any;
          const videoIds: string[] = (searchData?.items ?? [])
            .map((item: any) => item?.id?.videoId)
            .filter((id: unknown): id is string => Boolean(id));

          if (videoIds.length === 0) return [];

          // Step 2: fetch view counts / duration for those candidates
          const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
          videosUrl.searchParams.set("part", "snippet,statistics,contentDetails");
          videosUrl.searchParams.set("id", videoIds.join(","));
          videosUrl.searchParams.set("key", apiKey);

          const videosRes = await fetch(videosUrl.toString());
          if (!videosRes.ok) {
            const detail = await videosRes.text().catch(() => "");
            throw new Error(`YouTube videos lookup failed: ${videosRes.status} ${detail}`);
          }
          const videosData = (await videosRes.json()) as any;

          const videos = ((videosData?.items ?? []) as any[]).map((v) => {
            const viewCount = parseInt(v?.statistics?.viewCount ?? "0", 10) || 0;
            return {
              videoId: v.id as string,
              title: (v?.snippet?.title ?? "") as string,
              channelTitle: (v?.snippet?.channelTitle ?? "") as string,
              viewCountText: formatViewCount(viewCount),
              viewCount,
              lengthText: formatDuration(v?.contentDetails?.duration ?? ""),
              publishedTimeText: formatPublishedTime(v?.snippet?.publishedAt ?? ""),
              thumbnailUrl: (v?.snippet?.thumbnails?.high?.url ?? v?.snippet?.thumbnails?.default?.url ?? "") as string,
            };
          });

          if (videos.length === 0) return [];

          // Rank by how well the video matches the piece, then by popularity.
          const stop = new Set(["the", "and", "for", "in", "of", "no", "op", "major", "minor", "piano", "sheet", "music"]);
          const tok = (t: string) =>
            t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !stop.has(w));
          const titleToks = tok(input.title);
          const composerToks = tok(input.composer).slice(-1); // last name
          const bad = /tutorial|lesson|how to|learn|reaction|karaoke|backing track|slowed|reverb|8d|nightcore|cover by|vocal|lyrics/i;
          const scored = videos.map((v) => {
            const hay = new Set(tok(`${v.title} ${v.channelTitle}`));
            const tHit = titleToks.length ? titleToks.filter((w) => hay.has(w)).length / titleToks.length : 1;
            const cHit = composerToks.length ? (composerToks.every((w) => hay.has(w)) ? 1 : 0) : 1;
            const pen = bad.test(v.title) ? 1 : 0;
            const score = tHit * 3 + cHit * 1.5 - pen * 1.5 + Math.log10(v.viewCount + 1) / 4;
            return { v, score, tHit };
          });
          scored.sort((a, b) => b.score - a.score);
          const good = scored.filter((x) => x.tHit >= 0.5);
          return (good.length ? good : scored).slice(0, 5).map((x) => x.v);
        } catch (err) {
          console.error("[YouTube] Search failed:", err);
          return [];
        }
      }),
  }),

  sheetMusic: router({
    /**
     * Search IMSLP for free piano sheet music PDFs.
     * Uses the IMSLP MediaWiki API to find works matching the query,
     * then returns structured results with direct IMSLP page links.
     */
    search: publicProcedure
      .input(z.object({ query: z.string().min(1).max(200) }))
      .query(async ({ input }) => {
        try {
          const query = encodeURIComponent(input.query);
          // Use IMSLP's MediaWiki search API
          const url = `https://imslp.org/api.php?action=query&list=search&srsearch=${query}+piano&srnamespace=0&srlimit=10&format=json&origin=*`;
          const res = await fetch(url, {
            headers: { "User-Agent": "PianoMasteryPortal/1.0 (educational tool)" },
          });
          if (!res.ok) throw new Error(`IMSLP API error: ${res.status}`);
          const data = await res.json() as any;
          const hits: any[] = data?.query?.search ?? [];

          // Filter to piano-relevant results and build structured output
          const results = hits
            .filter((h: any) => {
              const t = (h.title ?? "").toLowerCase();
              return !t.startsWith("category:") && !t.startsWith("imslp:") && !t.startsWith("template:");
            })
            .map((h: any) => {
              const title: string = h.title ?? "";
              // Build the IMSLP page URL
              const pageUrl = `https://imslp.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
              // Strip HTML snippet
              const snippet = (h.snippet ?? "").replace(/<[^>]+>/g, "").trim();
              return {
                title,
                pageUrl,
                snippet,
                wordCount: h.wordcount ?? 0,
              };
            });

          return results;
        } catch (err) {
          console.error("[SheetMusic] IMSLP search failed:", err);
          return [];
        }
      }),
  }),

  sheetMusicImport: router({
    /**
     * Fetch a PDF from a given URL, store it in S3, and kick off AI analysis.
     * Used for importing sheet music directly from a URL (e.g. IMSLP direct PDF link).
     */
    importFromUrl: protectedProcedure
      .input(
        z.object({
          pdfUrl: z.string().url(),
          titleHint: z.string().optional().default(""),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);

        // Fetch the PDF from the provided URL
        const response = await fetch(input.pdfUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; PianoMasteryPortal/1.0; educational use)",
            "Accept": "application/pdf,*/*",
          },
          redirect: "follow",
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch PDF: HTTP ${response.status} from ${input.pdfUrl}`);
        }

        const contentType = response.headers.get("content-type") ?? "application/pdf";
        if (!contentType.includes("pdf") && !contentType.includes("octet-stream")) {
          throw new Error(`URL does not appear to be a PDF (content-type: ${contentType}). Please provide a direct PDF download link.`);
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        if (buffer.length < 100) {
          throw new Error("Downloaded file is too small to be a valid PDF.");
        }

        // Derive a filename from the URL or the title hint
        const urlPath = new URL(input.pdfUrl).pathname;
        const rawName = decodeURIComponent(urlPath.split("/").pop() ?? "score.pdf");
        const fileName = rawName.endsWith(".pdf") ? rawName : `${rawName}.pdf`;
        const title = input.titleHint || fileName.replace(/\.pdf$/i, "").replace(/[-_]/g, " ");
        const contentHash = createHash("sha256").update(buffer).digest("hex");
        const existing = await findDuplicateComposition(userId, { fileName, contentHash });
        if (existing) return { id: existing.id, title: existing.title, duplicate: true };

        const key = `compositions/${userId}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { url: fileUrl } = await storagePut(key, buffer, "application/pdf");

        const composition = await createComposition({
          userId,
          title,
          fileName,
          fileKey: key,
          fileUrl,
          contentHash,
          mimeType: "application/pdf",
          status: "pending",
        });

        if (!composition) throw new Error("Failed to create composition record");

        const compositionId = composition.id;
        const fileBuffer = buffer;

        setTimeout(async () => {
          try {
            console.log(`[Analysis] Starting import analysis for composition ${compositionId}: ${title}`);
            await updateCompositionStatus(compositionId, "analyzing");
            const { analysis, framework } = await analyzeComposition(fileName, fileBuffer, "application/pdf");
            await updateCompositionStatus(compositionId, "complete", { analysis, framework });
            console.log(`[Analysis] Import analysis completed for composition ${compositionId}`);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error(`[Analysis] Import analysis failed for composition ${compositionId}:`, errMsg);
            await updateCompositionStatus(compositionId, "error", { errorMessage: errMsg }).catch(() => {});
          }
        }, 0);

        return { id: composition.id, title };
      }),
  }),

  localAuth: router({
    /**
     * Register a new account with username + password (no email required).
     * Returns a session cookie on success.
     */
    register: publicProcedure
      .input(
        z.object({
          username: z
            .string()
            .min(3, "Username must be at least 3 characters")
            .max(32, "Username must be 32 characters or fewer")
            .regex(/^[a-zA-Z0-9_-]+$/, "Username may only contain letters, numbers, _ and -"),
          password: z
            .string()
            .min(6, "Password must be at least 6 characters")
            .max(128),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new Error("Database unavailable");

        // Check username is not taken
        const existing = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.username, input.username))
          .limit(1);
        if (existing.length > 0) {
          throw new Error("Username is already taken");
        }

        const passwordHash = await bcrypt.hash(input.password, 12);
        const openId = `local:${input.username}`;

        await db.insert(users).values({
          openId,
          username: input.username,
          passwordHash,
          name: input.username,
          loginMethod: "local",
          lastSignedIn: new Date(),
        });

        const newUser = await db
          .select()
          .from(users)
          .where(eq(users.username, input.username))
          .limit(1);
        if (!newUser[0]) throw new Error("Failed to create account");

        const token = await sdk.createSessionToken(openId, { name: input.username });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, {
          ...cookieOptions,
          maxAge: 365 * 24 * 60 * 60 * 1000,
        });

        return { success: true, username: input.username };
      }),

    /**
     * Login with username + password.
     * Returns a session cookie on success.
     */
    login: publicProcedure
      .input(
        z.object({
          username: z.string().min(1),
          password: z.string().min(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new Error("Database unavailable");

        const rows = await db
          .select()
          .from(users)
          .where(eq(users.username, input.username))
          .limit(1);

        const user = rows[0];
        if (!user || !user.passwordHash) {
          throw new Error("Invalid username or password");
        }

        const valid = await bcrypt.compare(input.password, user.passwordHash);
        if (!valid) {
          throw new Error("Invalid username or password");
        }

        // Update lastSignedIn
        await db
          .update(users)
          .set({ lastSignedIn: new Date() })
          .where(eq(users.id, user.id));

        const token = await sdk.createSessionToken(user.openId, { name: user.name ?? user.username ?? "" });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, {
          ...cookieOptions,
          maxAge: 365 * 24 * 60 * 60 * 1000,
        });

        return { success: true, username: user.username ?? input.username };
      }),
  }),

  /**
   * YouTube or Spotify → Sheet Music finder.
   * Given a YouTube URL or Spotify track/album/playlist URL, identifies the
   * composition and searches Scribd, IMSLP, and MuseScore for free PDF sheet music.
   * For YouTube URLs, also scans the video description and top comments.
   */
  findSheetMusic: protectedProcedure
    .input(z.object({ url: z.string().min(1) }))
      .mutation(async ({ input, ctx }) => {
      // A browser-friendly catalog link is still returned when the server session
      // cannot scrape Scribd. This keeps Scribd first instead of blocking the finder.
      const cookie = ENV.scribdSessionCookie ?? "";
      const url = input.url.trim();
      let result;
      // Detect input type: Spotify link, YouTube link, or plain text query
      const isUrl = /^https?:\/\//i.test(url);
      if (isSpotifyUrl(url)) {
        result = await findSheetMusicFromSpotify(url, cookie);
      } else if (isUrl && extractVideoId(url)) {
        result = await findSheetMusicFromYouTube(url, cookie);
      } else if (isUrl) {
        // Generic URL — treat the URL itself as a text query
        result = await findSheetMusicFromText(url, cookie);
      } else {
        // Plain text: composition name, composer, etc.
        result = await findSheetMusicFromText(url, cookie);
      }
      if (result.error) throw new Error(result.error);

      // Inject cached Scribd saved docs as top results if they match the identified composition
      try {
        const compositionName = result.compositionName ?? "";
        const composer = result.composer ?? "";
        const searchQuery = `${composer} ${compositionName}`.trim();
        if (searchQuery.length > 3) {
          const savedMatches = await searchScribdSavedDocs(searchQuery, await resolveLibraryOwnerId(ctx.user.id));
          if (savedMatches.length > 0) {
            const savedResults = savedMatches.map(doc => ({
              source: "scribd_saved" as const,
              title: doc.title,
              url: doc.url,
              previewUrl: doc.url,
              canImportDirectly: false,
              confidence: "high" as const,
              notes: "From your Scribd library",
            }));
            // Prepend saved results before the first-position Scribd catalog result and all free sources.
            result = {
              ...result,
              sources: [
                ...savedResults,
                ...(result.sources ?? []),
              ],
            };
          }
        }
      } catch (_e) {
        // Non-fatal — continue with original results
      }

      const autoAcquireCandidate = selectAutoAcquireCandidate(result.sources ?? []);
      return {
        ...result,
        acquisition: {
          status: autoAcquireCandidate ? "available" : "manual_source_required",
          message: describeAcquisitionAvailability(autoAcquireCandidate),
          candidate: autoAcquireCandidate
            ? {
                pdfUrl: autoAcquireCandidate.pdfUrl!,
                title: autoAcquireCandidate.title,
                source: autoAcquireCandidate.source,
              }
            : null,
        },
      };
    }),

  /**
   * Import a sheet music result (from findSheetMusic) into the user's library.
   * Fetches the PDF from the given URL and kicks off AI analysis.
   */
  importSheetMusicResult: protectedProcedure
      .input(z.object({
        pdfUrl: z.string().url(),
        titleHint: z.string().optional().default(""),
        isScribd: z.boolean().optional().default(false),
        sourceLabel: z.string().trim().max(128).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const userId = await resolveLibraryOwnerId(ctx.user.id);
      const headers: Record<string, string> = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/pdf,*/*",
      };
      if (input.isScribd && ENV.scribdSessionCookie) {
        headers["Cookie"] = `_scribd_session=${ENV.scribdSessionCookie}`;
        headers["Referer"] = "https://www.scribd.com/";
      }

      const response = await fetch(input.pdfUrl, { headers, redirect: "follow", signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`Could not download PDF: HTTP ${response.status}`);

      // Validate that the response is actually a PDF, not an HTML page
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("text/html")) {
        throw new Error(
          "This link opens a webpage, not a direct PDF file. Please open it in your browser and download the PDF manually, then drag it into the upload zone."
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length < 100) throw new Error("Downloaded file is too small to be a valid PDF.");

      // Check PDF magic bytes (%PDF-)
      const header = buffer.slice(0, 5).toString("ascii");
      if (!header.startsWith("%PDF")) {
        throw new Error(
          "The downloaded file does not appear to be a PDF. Please open the link in your browser and download the PDF manually."
        );
      }

      const urlPath = new URL(input.pdfUrl).pathname;
      const rawName = decodeURIComponent(urlPath.split("/").pop() ?? "score.pdf");
      const fileName = rawName.endsWith(".pdf") ? rawName : `${rawName}.pdf`;
      const title = input.titleHint || fileName.replace(/\.pdf$/i, "").replace(/[-_]/g, " ");
      const contentHash = createHash("sha256").update(buffer).digest("hex");
      const existing = await findDuplicateComposition(userId, { fileName, contentHash });
      if (existing) return { id: existing.id, title: existing.title, duplicate: true };

      const key = `compositions/${userId}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { url: fileUrl } = await storagePut(key, buffer, "application/pdf");

      const composition = await createComposition({
        userId,
        title,
        fileName,
        fileKey: key,
        fileUrl,
        contentHash,
        mimeType: "application/pdf",
        sourceUrl: input.pdfUrl,
        sourceLabel: input.sourceLabel ?? null,
        status: "pending",
      });
      if (!composition) throw new Error("Failed to create composition record");

      const compositionId = composition.id;
      const fileBuffer = buffer;
      setTimeout(async () => {
        try {
          await updateCompositionStatus(compositionId, "analyzing");
          const { analysis, framework } = await analyzeComposition(fileName, fileBuffer, "application/pdf");
          await updateCompositionStatus(compositionId, "complete", { analysis, framework });
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          await updateCompositionStatus(compositionId, "error", { errorMessage: errMsg }).catch(() => {});
        }
      }, 0);

      return { id: composition.id, title };
    }),

  /**
   * Fetch a webpage URL server-side, extract its text content, and kick off AI analysis.
   * Used when the user pastes a URL into the upload zone instead of uploading a file.
   */
  fetchFromUrl: protectedProcedure
    .input(
      z.object({
        url: z.string().url("Please enter a valid URL (e.g. https://example.com)"),
        titleHint: z.string().optional().default(""),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const userId = await resolveLibraryOwnerId(ctx.user.id);

      // Fetch the page
      const response = await fetch(input.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PianoMasteryPortal/1.0; educational use)",
          "Accept": "text/html,application/xhtml+xml,*/*",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        throw new Error(`Could not fetch URL (HTTP ${response.status}). Make sure the link is publicly accessible.`);
      }

      const rawText = await response.text();

      // Determine filename from URL path
      let urlPath = "";
      try { urlPath = new URL(input.url).hostname; } catch { urlPath = "webpage"; }
      const fileName = `${urlPath}.html`;
      const title = input.titleHint || urlPath.replace(/^www\./, "").replace(/[-_.]/g, " ");

      // Store the raw HTML as a file in S3 so the composition record has a fileUrl
      const buffer = Buffer.from(rawText, "utf-8");
      const contentHash = createHash("sha256").update(buffer).digest("hex");
      const existing = await findDuplicateComposition(userId, { fileName, contentHash });
      if (existing) return { id: existing.id, title: existing.title, duplicate: true };
      const key = `compositions/${userId}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { url: fileUrl } = await storagePut(key, buffer, "text/html");

      const composition = await createComposition({
        userId,
        title,
        fileName,
        fileKey: key,
        fileUrl,
        contentHash,
        mimeType: "text/html",
        status: "pending",
      });

      if (!composition) throw new Error("Failed to create composition record");

      const compositionId = composition.id;
      const fileBuffer = buffer;

      setTimeout(async () => {
        try {
          console.log(`[Analysis] Starting URL analysis for composition ${compositionId}: ${input.url}`);
          await updateCompositionStatus(compositionId, "analyzing");
          const { analysis, framework } = await analyzeComposition(fileName, fileBuffer, "text/html");
          await updateCompositionStatus(compositionId, "complete", { analysis, framework });
          console.log(`[Analysis] URL analysis completed for composition ${compositionId}`);
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          console.error(`[Analysis] URL analysis failed for composition ${compositionId}:`, errMsg);
          await updateCompositionStatus(compositionId, "error", { errorMessage: errMsg }).catch(() => {});
        }
      }, 0);

      return { id: composition.id, title };
    }),

  progress: router({
    /** Summarise progress for ALL of the current user's compositions in one call */
    summaryAll: protectedProcedure.query(async ({ ctx }) => {
      const userId = await resolveLibraryOwnerId(ctx.user.id);
      const db = await (await import("./db")).getDb();
      if (!db) return [];
      const { practiceProgress } = await import("../drizzle/schema");
      const { eq, and } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(practiceProgress)
        .where(eq(practiceProgress.userId, userId));
      // Group by compositionId and count completed days
      const map: Record<number, { completed: number; total: number }> = {};
      for (const row of rows) {
        if (!map[row.compositionId]) map[row.compositionId] = { completed: 0, total: 0 };
        map[row.compositionId].total += 1;
        if (row.completed) map[row.compositionId].completed += 1;
      }
      return Object.entries(map).map(([id, counts]) => ({
        compositionId: Number(id),
        completedDays: counts.completed,
        totalDays: 30,
        percentage: Math.round((counts.completed / 30) * 100),
      }));
    }),

    /** Get all progress records for a composition, scoped to the current user */
    get: protectedProcedure
      .input(z.object({ compositionId: z.number() }))
      .query(async ({ input, ctx }) => {
        return getProgressForComposition(input.compositionId, await resolveLibraryOwnerId(ctx.user.id));
      }),

    /** Toggle a day's completion status */
    toggle: protectedProcedure
      .input(
        z.object({
          compositionId: z.number(),
          dayNumber: z.number(),
          completed: z.boolean(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        await toggleDayProgress(
          input.compositionId,
          input.dayNumber,
          input.completed,
          userId,
          input.notes
        );
        return { success: true };
      }),
  }),
  autoImport: router({
    /** List recent auto-import history */
    list: protectedProcedure.query(async () => {
      return listImportedFiles(100);
    }),

    /**
     * Upload a single PDF from the browser for batch import.
     * The frontend reads files locally and sends them as base64.
     * Returns the composition id so the UI can track per-file status.
     */
    uploadFile: protectedProcedure
      .input(z.object({
        fileName: z.string(),
        base64Data: z.string(),
        fileSize: z.number(),
      }))
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        const MAX_SIZE = 50 * 1024 * 1024; // 50MB

        if (input.fileSize > MAX_SIZE) {
          await recordImportedFile({ filename: input.fileName, filePath: "", compositionId: null, status: "skipped", errorMessage: "File too large (max 50MB)" });
          return { status: "skipped", reason: "File too large (max 50MB)", compositionId: null };
        }

        // Check for duplicate by filename scoped to this user's compositions
        const db = await getDb();
        if (db) {
          const { compositions: compsTable } = await import("../drizzle/schema");
          const { eq, and } = await import("drizzle-orm");
          const existing = await db
            .select({ id: compsTable.id })
            .from(compsTable)
            .where(and(eq(compsTable.userId, userId), eq(compsTable.fileName, input.fileName)))
            .limit(1);
          if (existing.length > 0) {
            await recordImportedFile({ filename: input.fileName, filePath: "", compositionId: existing[0].id, status: "skipped", errorMessage: "Already in library" });
            return { status: "skipped", reason: "Already in library", compositionId: existing[0].id };
          }
        }

        try {
          const buffer = Buffer.from(input.base64Data, "base64");
          const contentHash = createHash("sha256").update(buffer).digest("hex");
          const existingByContent = await findDuplicateComposition(userId, { fileName: input.fileName, contentHash });
          if (existingByContent) {
            await recordImportedFile({ filename: input.fileName, filePath: "", compositionId: existingByContent.id, status: "skipped", errorMessage: "Already in library" });
            return { status: "skipped", reason: "Already in library", compositionId: existingByContent.id };
          }
          const fileKey = `auto-import/${userId}/${Date.now()}-${input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
          const { url: fileUrl } = await storagePut(fileKey, buffer, "application/pdf");

          const titleFromFilename = input.fileName
            .replace(/^\d+-/, "")
            .replace(/\.[^.]+$/, "")
            .replace(/[-_]/g, " ")
            .replace(/\s+\(\d+\)$/, "")
            .trim();

          const comp = await createComposition({
            userId,
            title: titleFromFilename,
            fileKey,
            fileUrl,
            fileName: input.fileName,
            contentHash,
            mimeType: "application/pdf",
          });

          await recordImportedFile({ filename: input.fileName, filePath: fileKey, compositionId: comp.id, status: "imported" });

          // Set to analyzing, then kick off AI analysis in background
          await updateCompositionStatus(comp.id, "analyzing");
          analyzeComposition(input.fileName, buffer, "application/pdf")
            .then(result => updateCompositionStatus(comp.id, "complete", { analysis: result?.analysis, framework: result?.framework }))
            .catch(err => updateCompositionStatus(comp.id, "error", { errorMessage: err.message }));

          return { status: "imported", reason: "", compositionId: comp.id };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await recordImportedFile({ filename: input.fileName, filePath: "", compositionId: null, status: "error", errorMessage: msg });
          throw new Error(msg);
        }
      }),
  }),

  /** Scribd saved library cache — sync from pasted HTML or single URL, search locally */
  scribd: router({

    /**
     * Bulk sync: user pastes the raw HTML of their Scribd saved list page.
     * Server parses it, extracts all document links, and upserts them into the cache.
     */
    syncFromHtml: protectedProcedure
      .input(z.object({ html: z.string().min(10) }))
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        const { html } = input;
        const docs: { userId: number; docId: string; title: string; url: string; slug: string }[] = [];
        const seen = new Set<string>();

        // Pattern: href="/document/123/slug-title" or href="/doc/123/slug"
        const docPattern = /href="\/(document|doc)\/(\d+)\/([^"?#\s]+)"/g;
        let m;
        while ((m = docPattern.exec(html)) !== null) {
          const docId = m[2];
          const slug = m[3];
          if (seen.has(docId)) continue;
          seen.add(docId);
          // Convert slug to title: "my-sheet-music" → "My Sheet Music"
          const title = slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
          docs.push({
            userId,
            docId,
            title,
            url: `https://www.scribd.com/document/${docId}/${slug}`,
            slug,
          });
        }

        if (docs.length === 0) {
          throw new Error("No Scribd document links found in the pasted HTML. Make sure you copied the full page source from your Scribd saved list.");
        }

        await upsertScribdSavedDocs(docs);
        return { synced: docs.length };
      }),

    /**
     * Single URL add: user pastes one Scribd document URL.
     * Server extracts docId/slug/title and upserts it.
     */
    addByUrl: protectedProcedure
      .input(z.object({ url: z.string().url() }))
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        // Accepts https://www.scribd.com/document/123/slug, /doc/123, or a bare share link
        const link = parseScribdLink(input.url);
        if (!link) {
          throw new Error("Invalid Scribd URL. Expected something like https://www.scribd.com/document/123");
        }
        const slug = link.slug ?? link.docId;
        const title = link.slug ? titleFromSlug(link.slug) : `Scribd document ${link.docId}`;
        await upsertScribdSavedDocs([{ userId, docId: link.docId, title, url: link.url, slug }]);
        return { title, docId: link.docId };
      }),

    /**
     * Paste a Scribd link (or Scribd's share text) → download the PDF with the
     * owner's Scribd sign-in → add it to the library and run AI analysis.
     */
    importByUrl: protectedProcedure
      .input(z.object({ text: z.string().min(1).max(2000) }))
      .mutation(async ({ input, ctx }) => {
        const userId = await resolveLibraryOwnerId(ctx.user.id);
        const link = parseScribdLink(input.text);
        if (!link) {
          throw new Error("That doesn't look like a Scribd document link. It should contain scribd.com/document/<number>.");
        }

        const { buffer, title, fileName } = await downloadScribdPdf(link, ENV.scribdSessionCookie);

        const contentHash = createHash("sha256").update(buffer).digest("hex");
        const existing = await findDuplicateComposition(userId, { fileName, contentHash });
        if (existing) return { id: existing.id, title: existing.title, duplicate: true };

        const key = `compositions/${userId}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { url: fileUrl } = await storagePut(key, buffer, "application/pdf");
        const composition = await createComposition({
          userId,
          title,
          fileName,
          fileKey: key,
          fileUrl,
          contentHash,
          mimeType: "application/pdf",
          sourceUrl: link.url,
          sourceLabel: "Scribd",
          status: "pending",
        });
        if (!composition) throw new Error("Failed to create composition record");

        // Remember it in the Scribd library list too (best effort)
        upsertScribdSavedDocs([{ userId, docId: link.docId, title, url: link.url, slug: link.slug ?? link.docId }]).catch(() => {});

        const compositionId = composition.id;
        setTimeout(async () => {
          try {
            await updateCompositionStatus(compositionId, "analyzing");
            const { analysis, framework } = await analyzeComposition(fileName, buffer, "application/pdf");
            await updateCompositionStatus(compositionId, "complete", { analysis, framework });
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            await updateCompositionStatus(compositionId, "error", { errorMessage: errMsg }).catch(() => {});
          }
        }, 0);

        return { id: composition.id, title, duplicate: false };
      }),

    /** Return all cached saved docs for the current user, newest first */
    getSavedDocs: protectedProcedure
      .query(async ({ ctx }) => {
        return listScribdSavedDocs(await resolveLibraryOwnerId(ctx.user.id));
      }),

    /** Fuzzy-search cached saved docs by composition/composer name */
    searchSaved: protectedProcedure
      .input(z.object({ query: z.string() }))
      .query(async ({ input, ctx }) => {
        return searchScribdSavedDocs(input.query, await resolveLibraryOwnerId(ctx.user.id));
      }),
  }),
});
export type AppRouter = typeof appRouter;

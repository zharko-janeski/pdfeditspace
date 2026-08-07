import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set limits higher since base64 encoded PDFs can be multi-megabyte files
  app.use(express.json({ limit: "40mb" }));
  app.use(express.urlencoded({ extended: true, limit: "40mb" }));

  // PDF-to-Word visual and physical layout restructuring API route
  app.post("/api/pdf-to-word", async (req: express.Request, res: express.Response) => {
    try {
      const { pdfBase64, originalName } = req.body;
      if (!pdfBase64) {
        return res.status(400).json({ error: "Missing pdfBase64 parameter" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is missing on the server" });
      }

      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          }
        }
      });

      console.log(`Processing file "${originalName}" with Gemini multimodal structural analysis...`);

      const prompt = `You are a professional grade layout parsing and PDF-to-Word reconstruction engine. 
Your goal is to parse the attached PDF document and output a highly structured layout tree.

CRITICAL ARCHITECTURAL CONSTRAINTS FOR PERFECT CONVERSION FIDELITY:
1. CONTENT ACCURACY (100% MANDATORY):
   Do not lose, skip, summarize, or alter any text, identifiers, currency codes, invoice or item numbers, names, email addresses, phone lines, quantities, unit prices, taxation/VAT percentages, net/gross totals, or calendar dates. Reconstruct everything exactly as printed.

2. SIDEBY-SIDE LAYOUT RESOLUTION:
   If there are side-by-side text blocks (like sender block and invoice-to recipient block, or billing details listed in parallel columns), you MUST represent them as a single cohesive 'table' element where 'hasBorder' is FALSE. Specify correct columns and appropriate 'columnWidths' sharing the 100% space.
   Why? This is the only way Microsoft Word can render side-by-side columns cleanly without overlap or layout shifting.

3. TABULAR DATA PARSING:
   Visible tables (like invoice items list, pricing breakdowns, tax logs) must be represented as a 'table' block with:
   - 'hasBorder' set to TRUE.
   - Headers correctly flagged ('isHeader': true) with clean background shades if present ('shadingFill': '#F2F2F7').
   - Aligned texts matching columns.
   - Balanced 'columnWidths' summing to 100 representing relative column proportions.

4. ACCURATE HEADING & PARAGRAPH DETECTIONS:
   - Identify main titles (set 'type': 'heading', 'level': 1).
   - Identify main section headings (set 'type': 'heading', 'level': 2).
   - Identify bullet/numbered list entries and set 'listType': 'bullet' or 'number' on paragraph blocks.

Analyze the PDF and produce a clean, valid JSON output strictly following the schema requested.`;

      // Helper function to generate content with multiple models and robust retry rules
      const generateWithFallbackAndRetry = async (aiConfig: any, contentsPayload: any, responseSchemaPayload: any) => {
        // Try gemini-3.5-flash first as it is highly stable, high-performance, and has excellent availability,
        // then fall back to gemini-3.1-flash-lite, gemini-flash-latest, and gemini-3.1-pro-preview
        const models = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-3.1-pro-preview"];
        let lastError: any = null;

        for (const model of models) {
          console.log(`[SYS] Initiating layout reconstruction with model: ${model}`);
          const retries = 2; // For other errors like timeout or generic 500, retry once
          const baseDelay = 1000;

          for (let attempt = 1; attempt <= retries; attempt++) {
            try {
              const resObj = await aiConfig.models.generateContent({
                model: model,
                contents: contentsPayload,
                config: {
                  responseMimeType: "application/json",
                  responseSchema: responseSchemaPayload,
                }
              });
              return resObj;
            } catch (err: any) {
              lastError = err;
              
              const errStr = typeof err === "object" ? JSON.stringify(err) : String(err);
              const errMessage = err.message || "";
              const fullDetails = `${errMessage} ${errStr}`;

              const isOverloadedOrUnavailable = err.status === 503 || 
                                                err.statusCode === 503 ||
                                                err.code === 503 ||
                                                fullDetails.includes("503") || 
                                                fullDetails.includes("high demand") || 
                                                fullDetails.includes("UNAVAILABLE") || 
                                                fullDetails.includes("overloaded") ||
                                                fullDetails.includes("temporary");

              const isQuotaExceeded = err.status === 429 || 
                                      err.statusCode === 429 ||
                                      err.code === 429 ||
                                      fullDetails.includes("429") || 
                                      fullDetails.includes("RESOURCE_EXHAUSTED") ||
                                      fullDetails.includes("Quota exceeded") ||
                                      fullDetails.includes("quota") ||
                                      fullDetails.includes("limit");

              if (isOverloadedOrUnavailable) {
                console.log(`[SYS] Model ${model} is temporarily busy. Routing request to next fallback option...`);
                break; // Skip further attempts on this overloaded model, proceed to the next model immediately
              }

              if (isQuotaExceeded) {
                console.log(`[SYS] Quota limits reached for ${model}. Routing request to next available model fallback...`);
                break; // Break the attempt loop to move to the next model immediately
              }

              const isTransientAndRetryable = err.status === 500 || err.status === 504 ||
                                              err.statusCode === 500 || err.statusCode === 504 ||
                                              fullDetails.includes("500") || 
                                              fullDetails.includes("504") ||
                                              fullDetails.includes("timeout") ||
                                              fullDetails.includes("deadline");

              if (isTransientAndRetryable && attempt < retries) {
                const delayMs = baseDelay * Math.pow(2, attempt - 1);
                console.log(`[SYS] Model ${model} returned temporary status. Retrying in ${delayMs}ms...`);
                await new Promise((resolve) => setTimeout(resolve, delayMs));
              } else {
                console.log(`[SYS] Model ${model} is not available under current conditions.`);
                break;
              }
            }
          }
        }
        throw lastError || new Error("All layout parser models failed or are currently overloaded.");
      };

      const responseSchema = {
        type: "OBJECT",
        properties: {
          pages: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                pageNumber: { type: "INTEGER" },
                blocks: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      type: { 
                        type: "STRING", 
                        description: "The block layout type: 'heading', 'paragraph', 'table', or 'pageBreak'" 
                      },
                      level: { type: "INTEGER", description: "For headings: 1 (top title), 2 (main header), or 3 (sub-header)" },
                      text: { type: "STRING" },
                      isBold: { type: "BOOLEAN" },
                      isItalic: { type: "BOOLEAN" },
                      fontSize: { type: "INTEGER", description: "Accurate font size in points (e.g. 10, 11, 12, 14, 18, 24)" },
                      color: { type: "STRING", description: "RGB hex color like '#111111' or '#1F497D'" },
                      alignment: { type: "STRING", description: "Left, right, center, or justify" },
                      listType: { type: "STRING", description: "Set to 'bullet' or 'number' or null if it's a typical text" },
                      hasBorder: { type: "BOOLEAN", description: "true if this is a standard visible grid table, false if it is a side-by-side invisible structural column table" },
                      columnWidths: { 
                        type: "ARRAY", 
                        description: "Relative percentage values of the table column widths, summing exactly to 100",
                        items: { type: "INTEGER" }
                      },
                      rows: {
                        type: "ARRAY",
                        description: "The matrix rows data array of table cells for layout alignment",
                        items: {
                          type: "ARRAY",
                          items: {
                            type: "OBJECT",
                            properties: {
                              text: { type: "STRING" },
                              isBold: { type: "BOOLEAN" },
                              isItalic: { type: "BOOLEAN" },
                              isHeader: { type: "BOOLEAN" },
                              shadingFill: { type: "STRING", description: "Shading color hex value like '#F2F2F7', or empty" },
                              align: { type: "STRING", description: "Left, right, or center text alignment inside table cell" }
                            },
                            required: ["text"]
                          }
                        }
                      }
                    },
                    required: ["type"]
                  }
                }
              }
            }
          }
        },
        required: ["pages"]
      };

      const contents = [
        {
          inlineData: {
            data: pdfBase64,
            mimeType: "application/pdf"
          }
        },
        { text: prompt }
      ];

      const response = await generateWithFallbackAndRetry(ai, contents, responseSchema);

      const text = response.text;
      if (!text) {
        throw new Error("Zero-length string output was received from the layout analyzer model.");
      }

      console.log(`Document outline layout parsed successfully for: ${originalName}`);
      
      let cleanText = text.trim();
      if (cleanText.startsWith("```")) {
        // Remove leading block
        cleanText = cleanText.replace(/^```(?:json)?\n?/, "");
        // Remove trailing block
        cleanText = cleanText.replace(/```$/, "");
        cleanText = cleanText.trim();
      }

      try {
        const parsedLayout = JSON.parse(cleanText);
        res.json(parsedLayout);
      } catch (parseErr: any) {
        console.error("[ERROR] Failed to parse structured JSON from layout model:", cleanText);
        throw new Error(`Invalid layout syntax returned by the parsing model: ${parseErr.message}`);
      }
    } catch (err: any) {
      console.error("[ERROR] backend convert layout service failed:", err);
      res.status(500).json({ error: err.message || "Failed to analyze document structure." });
    }
  });

  // Hot module reloading setup and assets hosting
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SYS] Full-stack development environment active on port ${PORT}`);
  });
}

startServer();

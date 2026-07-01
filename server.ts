import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Silakan hubungkan API Key di panel Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Define the response schema using Type from @google/genai
const roadmapResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { 
      type: Type.STRING, 
      description: "Nama jurusan atau pekerjaan impian yang dianalisis secara lengkap dan resmi (e.g., Teknik Informatika, Data Scientist)." 
    },
    category: { 
      type: Type.STRING, 
      description: "Kategori industri utama (e.g., Teknologi Informasi, Keuangan, Desain & Kreatif, Kesehatan, Bisnis)." 
    },
    description: { 
      type: Type.STRING, 
      description: "Pembahasan mendalam secara profesional, mendalam, dan komprehensif mengenai karier atau jurusan ini dalam Bahasa Indonesia. Bahas tren industri saat ini, tingkat kebutuhan tenaga kerja, prospek jangka panjang, dan gambaran umum perannya." 
    },
    salary: {
      type: Type.OBJECT,
      properties: {
        entryLevel: { type: Type.STRING, description: "Estimasi rentang gaji bulanan untuk pemula/fresh graduate di Indonesia (e.g., Rp 5.000.000 - Rp 8.000.000)" },
        midLevel: { type: Type.STRING, description: "Estimasi rentang gaji bulanan tingkat menengah (e.g., Rp 10.000.000 - Rp 18.000.000)" },
        seniorLevel: { type: Type.STRING, description: "Estimasi rentang gaji bulanan tingkat senior (e.g., Rp 20.000.000 - Rp 35.000.000)" },
        currency: { type: Type.STRING, description: "Simbol mata uang atau nama (e.g., Rp / IDR)" },
        outlook: { type: Type.STRING, description: "Tingkat pertumbuhan karier ini di masa depan (e.g., Sangat Tinggi, Tinggi, Cukup Baik, Stabil, dll.)" },
        details: { type: Type.STRING, description: "Penjelasan mendalam mengenai faktor yang memengaruhi gaji di industri ini (sertifikasi, lokasi kerja, spesialisasi)." }
      },
      required: ["entryLevel", "midLevel", "seniorLevel", "currency", "outlook", "details"]
    },
    skills: {
      type: Type.OBJECT,
      properties: {
        technical: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: "Nama keahlian teknis (hard skill, e.g., Pemrograman Python, Figma, Analisis Data)" },
              description: { type: Type.STRING, description: "Penjelasan singkat fungsi keahlian tersebut dan cara memulainya" },
              importance: { type: Type.STRING, description: "Tingkat kepentingan: Tinggi, Sedang, atau Rendah" }
            },
            required: ["name", "description", "importance"]
          }
        },
        softSkills: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: "Nama keahlian interpersonal (soft skill, e.g., Komunikasi, Kerja Sama Tim, Pemecahan Masalah)" },
              description: { type: Type.STRING, description: "Mengapa skill ini penting dalam pekerjaan tersebut" },
              importance: { type: Type.STRING, description: "Tingkat kepentingan: Tinggi, Sedang, atau Rendah" }
            },
            required: ["name", "description", "importance"]
          }
        }
      },
      required: ["technical", "softSkills"]
    },
    certifications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Nama sertifikasi profesional yang diakui industri (e.g. Google Data Analytics, AWS Certified, CCNA, dll.)" },
          issuer: { type: Type.STRING, description: "Lembaga penyelenggara atau penerbit resmi (e.g., Google, Cisco, AWS, BNSP Indonesia)" },
          description: { type: Type.STRING, description: "Deskripsi singkat mengenai cakupan materi ujian atau manfaat sertifikat ini bagi karier" },
          level: { type: Type.STRING, description: "Tingkat sertifikasi: Pemula, Menengah, atau Ahli" },
          urlPlaceholder: { type: Type.STRING, description: "Situs atau platform rekomendasi untuk mengambil sertifikasi ini (e.g., Coursera, Dicoding, Udemy, EdX)" }
        },
        required: ["name", "issuer", "description", "level", "urlPlaceholder"]
      }
    },
    roadmapStages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stageNumber: { type: Type.INTEGER, description: "Nomor urut tahap belajar (mulai dari 1)" },
          title: { type: Type.STRING, description: "Judul fase belajar (e.g., Tahap 1: Pengenalan Konsep & Dasar)" },
          duration: { type: Type.STRING, description: "Rekomendasi durasi (e.g., Bulan 1-2, 3 Minggu, dll.)" },
          description: { type: Type.STRING, description: "Penjelasan tujuan utama yang harus dicapai pada fase belajar ini" },
          topics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Daftar topik detail yang harus dipelajari pada fase ini"
          },
          projects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING, description: "Nama proyek praktik portofolio" },
                description: { type: Type.STRING, description: "Detail proyek portofolio yang disarankan untuk dikerjakan demi membuktikan skill" }
              },
              required: ["name", "description"]
            },
            description: "Rekomendasi proyek latihan mandiri untuk membangun portofolio pada fase ini"
          }
        },
        required: ["stageNumber", "title", "duration", "description", "topics", "projects"]
      }
    },
    universities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Nama perguruan tinggi yang terkenal memiliki reputasi sangat baik di bidang ini" },
          location: { type: Type.STRING, description: "Kota atau negara lokasi universitas" },
          type: { type: Type.STRING, description: "Kategori: Dalam Negeri atau Luar Negeri" },
          accreditation: { type: Type.STRING, description: "Akreditasi program studi terkait (e.g., Unggul, A, B, atau akreditasi internasional)" },
          highlights: { type: Type.STRING, description: "Keunggulan khusus jurusan ini di kampus tersebut (e.g., kerja sama industri, lab canggih, alumni terkemuka)" }
        },
        required: ["name", "location", "type", "accreditation", "highlights"]
      }
    },
    pros: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Daftar 3-4 keunggulan atau prospek positif utama berkarier di bidang ini"
    },
    cons: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Daftar 3-4 tantangan, kesulitan, atau duka umum berkarier di bidang ini"
    }
  },
  required: ["title", "category", "description", "salary", "skills", "certifications", "roadmapStages", "universities", "pros", "cons"]
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Health Check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // API Roadmap Generator using Gemini
  app.post("/api/generate-roadmap", async (req, res) => {
    try {
      const { query } = req.body;

      if (!query || typeof query !== "string" || query.trim().length === 0) {
        return res.status(400).json({ error: "Permintaan tidak valid. Masukkan jurusan atau pekerjaan impian." });
      }

      console.log(`Menerima permintaan pembuatan roadmap untuk: "${query}"`);

      let ai;
      try {
        ai = getGeminiClient();
      } catch (keyError: any) {
        console.error("Gemini Key Error:", keyError.message);
        return res.status(500).json({ 
          error: "API Key belum terkonfigurasi. Sila hubungi pengembang atau atur kunci GEMINI_API_KEY di pengaturan Secrets.",
          setupRequired: true
        });
      }

      const prompt = `Sebagai konselor akademik dan spesialis karier terkemuka di Indonesia, buatlah analisis mendalam dan peta jalan (learning roadmap) profesional terlengkap dalam Bahasa Indonesia untuk masukan berikut: "${query}".

Masukan tersebut dapat berupa JURUSAN PERGURUAN TINGGI (misalnya: Teknik Informatika, Ilmu Komunikasi, Psikologi) atau PEKERJAAN IMPIAN (misalnya: Data Scientist, Digital Marketer, Front-End Developer).

Berikan analisis mendalam yang realistis dengan tren lapangan kerja di Indonesia saat ini (tahun 2026), termasuk universitas terbaik baik di dalam negeri maupun luar negeri untuk mendalami bidang tersebut, sertifikasi relevan, estimasi gaji nyata dalam Rupiah (IDR), serta roadmap terstruktur dari tahap pemula hingga ahli.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction: "Anda adalah pakar bimbingan karier, konselor akademik, dan analis pasar tenaga kerja terkemuka di Indonesia. Tugas Anda adalah memberikan saran karier dan akademik yang akurat, realistis, mendalam, terperinci, dan sangat memotivasi bagi siswa atau profesional muda di Indonesia.",
          responseMimeType: "application/json",
          responseSchema: roadmapResponseSchema,
          temperature: 0.7,
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("Gemini API mengembalikan respons kosong.");
      }

      const roadmapData = JSON.parse(responseText.trim());
      // Add id and timestamp
      const completeRoadmap = {
        ...roadmapData,
        id: `rm-${Date.now()}`,
        createdAt: new Date().toISOString()
      };

      res.json(completeRoadmap);
    } catch (error: any) {
      console.error("Gagal membuat roadmap:", error);
      res.status(500).json({ 
        error: error.message || "Terjadi kesalahan internal saat menghubungi layanan AI. Silakan coba beberapa saat lagi." 
      });
    }
  });

  // Vite development vs production server setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server berjalan di port ${PORT} (Mode: ${process.env.NODE_ENV || "development"})`);
  });
}

startServer().catch((err) => {
  console.error("Gagal memulai server:", err);
});

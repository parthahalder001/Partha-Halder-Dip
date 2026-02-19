
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { Message } from "../types";

const API_KEY = process.env.API_KEY || "";

export const getGeminiClient = () => {
  if (!API_KEY) {
    console.error("API_KEY is missing. Ensure it's provided via environment variables.");
  }
  return new GoogleGenAI({ apiKey: API_KEY });
};

export async function generateImage(prompt: string) {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      imageConfig: {
        aspectRatio: "1:1"
      }
    }
  });

  // Extract the image part from the response
  for (const part of response.candidates[0].content.parts) {
    if (part.inlineData) {
      return {
        data: part.inlineData.data,
        mimeType: part.inlineData.mimeType,
        text: part.text || ""
      };
    }
  }
  throw new Error("No image was generated");
}

export async function* sendMessageStream(
  history: Message[],
  message: string,
  image?: { data: string; mimeType: string }
) {
  const ai = getGeminiClient();
  const modelName = 'gemini-3-flash-preview';
  
  const chat = ai.chats.create({
    model: modelName,
    config: {
      systemInstruction: "You are Univerce, a highly intelligent and helpful AI assistant. You provide accurate, concise, and helpful answers. You have a broad perspective on the world. When asked to respond in a specific language (like Bengali), ensure you follow that request naturally.",
    },
  });

  if (image) {
    const responseStream = await ai.models.generateContentStream({
      model: modelName,
      contents: [
        ...history.map(m => ({
          role: m.role,
          parts: m.parts.map(p => {
             if (p.text) return { text: p.text };
             if (p.inlineData) return { inlineData: p.inlineData };
             return {};
          })
        })),
        {
          role: 'user',
          parts: [
            { inlineData: { data: image.data, mimeType: image.mimeType } },
            { text: message }
          ]
        }
      ]
    });

    for await (const chunk of responseStream) {
      yield (chunk as GenerateContentResponse).text || "";
    }
  } else {
    const responseStream = await chat.sendMessageStream({ message });
    for await (const chunk of responseStream) {
      yield (chunk as GenerateContentResponse).text || "";
    }
  }
}

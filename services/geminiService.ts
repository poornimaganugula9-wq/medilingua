import { GoogleGenAI, Type } from "@google/genai";
import type { AnalysisResult, Hospital } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: "A brief, easy-to-understand summary of the medical document."
    },
    condition: {
        type: Type.STRING,
        description: "The primary medical condition or reason for the prescription/report."
    },
    medications: {
      type: Type.ARRAY,
      description: "A list of all medications mentioned.",
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "The name of the medication." },
          dosage: { type: Type.STRING, description: "The dosage, e.g., '500mg' or '1 tablet'." },
          frequency: { type: Type.STRING, description: "How often to take it, e.g., 'Twice a day'." },
        },
        required: ["name", "dosage", "frequency"]
      },
    },
    tips: {
        type: Type.ARRAY,
        description: "A list of 3-5 actionable health tips based on the document.",
        items: {
            type: Type.STRING
        }
    }
  },
  required: ["summary", "condition", "medications", "tips"],
};


export const analyzePrescription = async (imageDataBase64: string, mimeType: string, ocrText: string): Promise<AnalysisResult> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              data: imageDataBase64,
              mimeType: mimeType,
            },
          },
          { text: `Analyze this medical document. Here is the text extracted via OCR: "${ocrText}". Use this text as the primary source of information, but refer to the original image to correct any potential OCR errors in medication names, dosages, or instructions. Extract key information like medications, dosages, frequency, the main condition, and a simple summary. Also, provide 3-5 actionable health tips *specifically related to the prescribed medications or the diagnosed condition*. Return the data strictly as a JSON object matching the provided schema. Do not include any markdown formatting or explanatory text outside the JSON.` }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema,
      }
    });

    const jsonText = response.text;
    const result = JSON.parse(jsonText);
    return result as AnalysisResult;

  } catch (error) {
    console.error("Error analyzing prescription:", error);
    throw new Error("Failed to analyze the document. Please try again.");
  }
};

export const translateText = async (
    result: AnalysisResult, 
    targetLanguage: string
): Promise<AnalysisResult> => {
    if (targetLanguage.toLowerCase() === 'english') return result;
    
    try {
        const textToTranslate = JSON.stringify(result);
        
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Translate ONLY the string values in the following JSON object to ${targetLanguage}. Maintain the exact JSON structure, keys, and data types. Do not translate keys. Return only the raw JSON object without any markdown formatting.\n\nJSON to translate:\n${textToTranslate}`,
            config: {
                // By removing the strict schema and relying on a strong prompt, we increase the chances
                // of a successful translation, as the model's output doesn't need to pass a rigid backend validation that might cause a generic 500 error.
                responseMimeType: "application/json",
            }
        });
        
        let jsonText = response.text.trim();
        
        // Clean up potential markdown fences, which the model might add despite instructions.
        if (jsonText.startsWith('```json')) {
            jsonText = jsonText.substring(7, jsonText.length - 3).trim();
        } else if (jsonText.startsWith('```')) {
             jsonText = jsonText.substring(3, jsonText.length - 3).trim();
        }

        return JSON.parse(jsonText);
    } catch (error) {
        console.error("Error translating text:", error);
        throw new Error("Failed to translate the information. The AI model could not process the translation request.");
    }
};

export const findHospitals = async (city: string): Promise<Hospital[]> => {
    try {
         const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `List 3 well-known hospitals in ${city}. For each, provide the name, address, and a phone number.`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            name: { type: Type.STRING },
                            address: { type: Type.STRING },
                            phone: { type: Type.STRING }
                        },
                        required: ['name', 'address', 'phone']
                    }
                }
            }
        });

        const jsonText = response.text;
        return JSON.parse(jsonText) as Hospital[];
    } catch(error) {
        console.error("Error finding hospitals:", error);
        throw new Error("Could not find hospitals in the specified city.");
    }
}

const suggestionsSchema = {
    type: Type.OBJECT,
    properties: {
        suggestions: {
            type: Type.ARRAY,
            description: "A list of 3-5 actionable, general wellness tips.",
            items: { type: Type.STRING }
        }
    },
    required: ["suggestions"]
};

export const getPersonalizedSuggestions = async (goals: string): Promise<string[]> => {
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `A user wants personalized health suggestions. Their goal is: "${goals}". 
            Generate a list of 3-5 actionable, general wellness tips based on this goal.
            Focus on common areas like diet, exercise, or stress management.
            CRITICAL: Do not provide any medical advice, diagnoses, or prescriptions. Keep suggestions safe and general.
            Return the suggestions as a JSON object matching the schema.`,
            config: {
                responseMimeType: "application/json",
                responseSchema: suggestionsSchema
            }
        });

        const jsonText = response.text;
        const result = JSON.parse(jsonText);
        
        return result.suggestions as string[];

    } catch (error) {
        console.error("Error getting personalized suggestions:", error);
        throw new Error("Failed to generate personalized suggestions.");
    }
};
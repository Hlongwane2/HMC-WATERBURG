import { GoogleGenerativeAI } from '@google/generative-ai'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function sendJson(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.end(JSON.stringify(body))
}

function createGeminiQuizHandler(apiKey) {
  return async (request, response, next) => {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'Method not allowed.' })
      return
    }

    if (!apiKey) {
      sendJson(response, 503, { error: 'Add GEMINI_API_KEY to your local .env file to generate AI quizzes.' })
      return
    }

    try {
      const genAI = new GoogleGenerativeAI(apiKey)
      const model = genAI.getGenerativeModel({ model: 'gemini-flash-latest' })
      const randomSeed = Math.floor(Math.random() * 999999)
      const prompt = `Generate a 10-question multiple choice quiz based strictly on the following biblical church topics taught at HMCI Waterberg: The Holy Bible guidelines, End Times, Book of Revelation, Junior Youth teachings, Kingdom Kids, and Anagkazo by Dag Heward-Mills.
      CRITICAL INSTRUCTION: Ensure the questions are highly varied and completely different from standard basic questions. Focus on deep details, specific biblical parables, historical contexts, practical daily examples, and advanced nuances of the teachings. Do not simply ask definitions. Random execution seed: ${randomSeed}.
      Output ONLY a valid JSON array of objects, with no markdown formatting or extra text. Each object should have:
      - "question" (string)
      - "options" (array of 4 strings)
      - "answer" (string, must exactly match one of the options)
      Example: [{"question": "What is Anagkazo?", "options": ["Compel", "Leave", "Pray", "Sing"], "answer": "Compel"}]`

      let result
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          result = await model.generateContent(prompt)
          break
        } catch (error) {
          if (!String(error.message).includes('503') || attempt === 2) {
            throw error
          }
          await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)))
        }
      }

      const responseText = result.response.text().replace(/```json|```/g, '').trim()
      const questions = JSON.parse(responseText)
      const validQuestions = Array.isArray(questions)
        && questions.length === 10
        && questions.every(question =>
          typeof question.question === 'string'
          && Array.isArray(question.options)
          && question.options.length === 4
          && question.options.every(option => typeof option === 'string')
          && question.options.includes(question.answer)
        )

      if (!validQuestions) {
        sendJson(response, 502, { error: 'Gemini returned an invalid quiz format. Please try again.' })
        return
      }

      sendJson(response, 200, questions)
    } catch (error) {
      const message = String(error.message || '')
      const quotaExceeded = message.includes('429') || message.includes('Quota')
      console.error('Gemini quiz generation failed:', message)
      sendJson(response, quotaExceeded ? 429 : 502, {
        error: quotaExceeded ? 'Gemini quota exceeded. Using the offline quiz instead.' : 'Gemini could not generate a quiz. Please try again.',
      })
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const { GEMINI_API_KEY: apiKey } = loadEnv(mode, process.cwd(), '')
  const geminiQuizHandler = createGeminiQuizHandler(apiKey)

  return {
    plugins: [
      react(),
      {
        name: 'gemini-quiz-api',
        configureServer(server) {
          server.middlewares.use('/api/gemini-quiz', geminiQuizHandler)
        },
        configurePreviewServer(server) {
          server.middlewares.use('/api/gemini-quiz', geminiQuizHandler)
        },
      },
    ],
  }
})

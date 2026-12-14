function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function isValidQuiz(questions) {
  return Array.isArray(questions)
    && questions.length === 10
    && questions.every(question =>
      typeof question.question === 'string'
      && Array.isArray(question.options)
      && question.options.length === 4
      && question.options.every(option => typeof option === 'string')
      && question.options.includes(question.answer)
    )
}

export async function onRequestPost({ env }) {
  if (!env.GEMINI_API_KEY) {
    return jsonResponse({ error: 'AI quiz generation is not configured.' }, 503)
  }

  const prompt = `Generate a 10-question multiple choice quiz based strictly on the following biblical church topics taught at HMCI Waterberg: The Holy Bible guidelines, End Times, Book of Revelation, Junior Youth teachings, Kingdom Kids, and Anagkazo by Dag Heward-Mills.
Ensure the questions are varied and focus on details, biblical parables, historical contexts, practical examples, and nuances of the teachings. Do not simply ask definitions.
Output only a valid JSON array of objects. Each object must have "question" (string), "options" (array of 4 strings), and "answer" (string matching one option).`

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    )

    if (!response.ok) {
      const status = response.status === 429 ? 429 : 502
      return jsonResponse({
        error: status === 429
          ? 'Gemini quota exceeded. Using the offline quiz instead.'
          : 'Gemini could not generate a quiz. Please try again.',
      }, status)
    }

    const result = await response.json()
    const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text
    const questions = JSON.parse(responseText || 'null')

    if (!isValidQuiz(questions)) {
      return jsonResponse({ error: 'Gemini returned an invalid quiz format. Please try again.' }, 502)
    }

    return jsonResponse(questions)
  } catch (error) {
    console.error('Gemini quiz generation failed:', error.message)
    return jsonResponse({ error: 'Gemini could not generate a quiz. Please try again.' }, 502)
  }
}
